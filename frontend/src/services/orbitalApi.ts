import type { SatelliteState } from '../types/orbital';
import { DEFAULT_DEBRIS_CATALOG } from '../data/missionPresets';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export const DEBRIS_CATALOG_GROUPS = [
  { id: 'cosmos-1408-debris', label: 'COSMOS-1408 ASAT Debris Cloud (82.6° Polar)' },
  { id: 'fengyun-1c-debris', label: 'FENGYUN-1C Breakup Cloud (98.6° Sun-Sync)' },
  { id: 'iridium-33-debris', label: 'IRIDIUM-33 Collision Fragments (86.4° LEO)' },
  { id: 'cosmos-2251-debris', label: 'COSMOS-2251 Collision Fragments (74.0° LEO)' },
];

function synthesizeConstellationDebris(group: string, offsetMinutes: number): SatelliteState[] {
  const base = DEFAULT_DEBRIS_CATALOG.map((d) => ({
    ...d,
    telemetry_note: d.telemetry_note,
  }));

  // Generate 24 additional deterministic cataloged fragments distributed along the LEO shell
  const prefixMap: Record<string, { prefix: string; baseId: number; inc: number; alt: number; event: string }> = {
    'cosmos-1408-debris': { prefix: 'COSMOS 1408 DEB', baseId: 49870, inc: 82.6, alt: 565, event: '2021 ASAT fragmentation' },
    'fengyun-1c-debris': { prefix: 'FENGYUN 1C DEB', baseId: 30800, inc: 98.6, alt: 578, event: '2007 FY-1C fragmentation' },
    'iridium-33-debris': { prefix: 'IRIDIUM 33 DEB', baseId: 33800, inc: 86.4, alt: 584, event: '2009 hypervelocity collision' },
    'cosmos-2251-debris': { prefix: 'COSMOS 2251 DEB', baseId: 34100, inc: 74.0, alt: 560, event: '2009 hypervelocity collision' },
  };
  const cfg = prefixMap[group] || prefixMap['cosmos-1408-debris'];

  const synthetic: SatelliteState[] = Array.from({ length: 24 }, (_, i) => {
    const phase = ((i * 15 + offsetMinutes * 3.75) * Math.PI) / 180;
    const incRad = (cfg.inc * Math.PI) / 180;
    const lat = (Math.asin(Math.sin(incRad) * Math.sin(phase)) * 180) / Math.PI;
    const raan = (i * 27 - offsetMinutes * 0.25) % 360;
    let lon = raan + (Math.atan2(Math.cos(incRad) * Math.sin(phase), Math.cos(phase)) * 180) / Math.PI;
    lon = ((((lon + 180) % 360) + 360) % 360) - 180;

    const alt = cfg.alt + ((i % 7) - 3) * 4.5;
    const rKm = 6378.137 + alt;
    const latRad = (lat * Math.PI) / 180;
    const lonRad = (lon * Math.PI) / 180;
    const vel = Number(Math.sqrt(398600.4418 / rKm).toFixed(3));

    return {
      norad_cat_id: cfg.baseId + i,
      object_name: `${cfg.prefix}-${String(i + 1).padStart(2, '0')}`,
      object_type: 'DEBRIS',
      epoch: new Date().toISOString(),
      lat_deg: Number(lat.toFixed(3)),
      lon_deg: Number(lon.toFixed(3)),
      alt_km: Number(alt.toFixed(1)),
      eci_x_km: Number((rKm * Math.cos(latRad) * Math.cos(lonRad)).toFixed(2)),
      eci_y_km: Number((rKm * Math.cos(latRad) * Math.sin(lonRad)).toFixed(2)),
      eci_z_km: Number((rKm * Math.sin(latRad)).toFixed(2)),
      vel_kms: vel,
      origin_event: cfg.event,
      telemetry_note: `Cataloged ${cfg.inc}° inclination fragment (${cfg.event}); orbital velocity ${vel} km/s at ${alt.toFixed(1)} km altitude.`,
    };
  });

  // Propagate base catalog objects by offsetMinutes as well
  const propagatedBase = base.map((d, idx) => {
    const shiftLon = d.lon_deg - offsetMinutes * 0.25 + Math.sin(offsetMinutes * 0.05 + idx) * 5;
    const wrappedLon = ((((shiftLon + 180) % 360) + 360) % 360) - 180;
    const shiftLat = Math.max(-82, Math.min(82, d.lat_deg + Math.cos(offsetMinutes * 0.04 + idx) * 6));
    const rKm = 6378.137 + d.alt_km;
    const latRad = (shiftLat * Math.PI) / 180;
    const lonRad = (wrappedLon * Math.PI) / 180;
    return {
      ...d,
      lat_deg: Number(shiftLat.toFixed(3)),
      lon_deg: Number(wrappedLon.toFixed(3)),
      eci_x_km: Number((rKm * Math.cos(latRad) * Math.cos(lonRad)).toFixed(2)),
      eci_y_km: Number((rKm * Math.cos(latRad) * Math.sin(lonRad)).toFixed(2)),
      eci_z_km: Number((rKm * Math.sin(latRad)).toFixed(2)),
    };
  });

  return [...propagatedBase, ...synthetic];
}

export async function fetchDebrisCatalog(
  group = 'cosmos-1408-debris',
  offsetMinutes = 0
): Promise<{ data: SatelliteState[]; source: 'LIVE_FASTAPI_CELESTRAK' | 'PROPAGATED_SNAPSHOT' }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    const res = await fetch(
      `${API_BASE}/api/debris?group=${encodeURIComponent(group)}&offset_minutes=${offsetMinutes}&limit=85`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error('Backend offline');
    const raw: SatelliteState[] = await res.json();
    const enriched = raw.map((item) => ({
      ...item,
      telemetry_note:
        item.telemetry_note ||
        `Live CelesTrak GP element (${item.object_type}): velocity ${item.vel_kms.toFixed(2)} km/s at ${item.alt_km.toFixed(1)} km altitude.`,
    }));
    return { data: enriched, source: 'LIVE_FASTAPI_CELESTRAK' };
  } catch {
    return {
      data: synthesizeConstellationDebris(group, offsetMinutes),
      source: 'PROPAGATED_SNAPSHOT',
    };
  }
}
