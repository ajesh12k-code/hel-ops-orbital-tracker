import { useEffect, useRef, useState } from 'react';
import type { LaunchSite } from '../data/missionPresets';
import type { LaunchStageMilestone, LaunchWindowOption, SatelliteState } from '../types/orbital';
import { WORLD_COASTLINES } from '../data/coastlines';
import { LAUNCH_STAGES } from '../data/launchStages';

interface Props {
  site: LaunchSite;
  windowOpt: LaunchWindowOption;
  altitudeKm: number;
  offsetMin: number;
  activeStage: LaunchStageMilestone;
  debris: SatelliteState[];
}

interface HoverInfo {
  x: number;
  y: number;
  title: string;
  badge: string;
  badgeColor: string;
  metrics: string[];
  explanation: string;
}

interface TrackSample {
  x: number;
  y: number;
  tMin: number;
  lat: number;
  lon: number;
}

interface StagePixel {
  x: number;
  y: number;
  stage: LaunchStageMilestone;
}

function toXY(lat: number, lon: number, width: number, height: number) {
  return {
    x: ((lon + 180) / 360) * width,
    y: ((90 - lat) / 180) * height,
  };
}

export function GroundTrackMap({ site, windowOpt, altitudeKm, offsetMin, activeStage, debris }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackSamplesRef = useRef<TrackSample[]>([]);
  const debrisPixelsRef = useRef<{ x: number; y: number; item: SatelliteState }[]>([]);
  const stagePixelsRef = useRef<StagePixel[]>([]);
  const payloadPixelRef = useRef<{ x: number; y: number; lat: number; lon: number }>({ x: 0, y: 0, lat: site.lat, lon: site.lon });

  const [viewMode, setViewMode] = useState<'2D' | '3D'>('2D');
  const [globeYaw, setGlobeYaw] = useState<number>(22);
  const [dragging, setDragging] = useState<boolean>(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const orbitalSpeedKms = Math.sqrt(398600.4418 / (6378.137 + altitudeKm));
  const periodMin = (2 * Math.PI * (6378.137 + altitudeKm)) / orbitalSpeedKms / 60;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    if (viewMode === '2D') {
      // 1. Ocean background & WGS84 graticule
      ctx.fillStyle = '#060d18';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = '#122136';
      ctx.lineWidth = 1;
      for (let lon = -180; lon <= 180; lon += 30) {
        const { x } = toXY(0, lon, W, H);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        const { y } = toXY(lat, 0, W, H);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // 2. High-Resolution WGS84 Coastlines
      ctx.fillStyle = '#13263d';
      ctx.strokeStyle = '#2d527c';
      ctx.lineWidth = 1.2;
      for (const poly of WORLD_COASTLINES) {
        ctx.beginPath();
        poly.forEach(([lat, lon], idx) => {
          const pt = toXY(lat, lon, W, H);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 3. Solar Terminator Night Shading
      const sunLon = windowOpt.sunSubLonDeg - offsetMin * 0.25;
      ctx.fillStyle = 'rgba(2, 6, 15, 0.42)';
      for (let px = 0; px < W; px += 6) {
        const lon = (px / W) * 360 - 180;
        const deltaLonRad = ((lon - sunLon) * Math.PI) / 180;
        if (Math.cos(deltaLonRad) < 0) {
          ctx.fillRect(px, 0, 6, H);
        }
      }

      // 4. Espoo HQ Ground Station 5° Elevation AOS Cone
      const espoo = toXY(60.17, 24.94, W, H);
      ctx.beginPath();
      ctx.arc(espoo.x, espoo.y, 44, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(espoo.x, espoo.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '9.5px monospace';
      ctx.fillText('ESPOO HQ', espoo.x + 6, espoo.y + 12);

      // 5. Propagated Ground Track (2 orbital revolutions)
      const incRad = (windowOpt.targetIncDeg * Math.PI) / 180;
      const samples: TrackSample[] = [];
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();

      let prevX = -1;
      for (let t = 0; t <= 190; t += 1) {
        const totalMin = t + offsetMin;
        const phase = (totalMin / periodMin) * 2 * Math.PI;
        const lat = (Math.asin(Math.sin(incRad) * Math.sin(phase)) * 180) / Math.PI;
        const earthRotDeg = totalMin * 0.25068;
        let lon = site.lon + (Math.atan2(Math.cos(incRad) * Math.sin(phase), Math.cos(phase)) * 180) / Math.PI - earthRotDeg;
        lon = ((((lon + 180) % 360) + 360) % 360) - 180;

        const pt = toXY(lat, lon, W, H);
        samples.push({ x: pt.x, y: pt.y, tMin: totalMin, lat, lon });

        if (t === 0) {
          payloadPixelRef.current = { x: pt.x, y: pt.y, lat, lon };
          ctx.moveTo(pt.x, pt.y);
        } else if (prevX !== -1 && Math.abs(pt.x - prevX) > W * 0.5) {
          ctx.moveTo(pt.x, pt.y);
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
        prevX = pt.x;
      }
      ctx.stroke();
      trackSamplesRef.current = samples;

      // 6. Ascent & Stage Separation Milestones along the Initial Launch Arc
      const stagePixels: StagePixel[] = [];
      LAUNCH_STAGES.forEach((st, idx) => {
        const frac = st.tSec / 3260;
        const phase = frac * 0.62 * Math.PI;
        const lat = Math.max(-85, Math.min(85, site.lat + (Math.asin(Math.sin(incRad) * Math.sin(phase)) * 180) / Math.PI * 0.55));
        const lon = ((((site.lon - frac * 14 + 180) % 360) + 360) % 360) - 180;
        const pt = toXY(lat, lon, W, H);
        stagePixels.push({ x: pt.x, y: pt.y, stage: st });

        const isSelected = st.id === activeStage.id;
        ctx.fillStyle = isSelected ? '#fbbf24' : st.separatedHardware ? '#a855f7' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isSelected ? 6.5 : 4, 0, Math.PI * 2);
        ctx.fill();

        if (isSelected || st.separatedHardware) {
          ctx.fillStyle = isSelected ? '#fde047' : '#d8b4fe';
          ctx.font = '10px monospace';
          const dy = idx % 2 === 0 ? -9 : 14;
          ctx.fillText(`${st.code} ${st.id}`, pt.x + 8, pt.y + dy);
        }
      });
      stagePixelsRef.current = stagePixels;

      // 7. Active Payload Marker
      const pay = payloadPixelRef.current;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(pay.x, pay.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '11px monospace';
      ctx.fillText('PAYLOAD-HEL-01', pay.x + 10, pay.y + 4);

      // 8. Live Cataloged Space Debris Markers (label only nearest 6 to avoid clutter; all 29+ hoverable)
      const debrisPixels: { x: number; y: number; item: SatelliteState }[] = [];
      debris.forEach((d, idx) => {
        const pt = toXY(d.lat_deg, d.lon_deg, W, H);
        debrisPixels.push({ x: pt.x, y: pt.y, item: d });

        ctx.fillStyle = '#f87171';
        ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);

        if (idx < 6) {
          const yOffset = idx % 2 === 0 ? -7 : 13;
          ctx.fillStyle = '#fca5a5';
          ctx.font = '9.5px monospace';
          ctx.fillText(`#${d.norad_cat_id}`, pt.x + 6, pt.y + yOffset);
        }
      });
      debrisPixelsRef.current = debrisPixels;
    } else {
      // 3D Orthographic Earth Globe View
      ctx.fillStyle = '#050a14';
      ctx.fillRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H / 2;
      const R = Math.min(W, H) * 0.41;

      const project3D = (lat: number, lon: number, altScale = 1.0) => {
        const phi = (lat * Math.PI) / 180;
        const lam = ((lon - globeYaw) * Math.PI) / 180;
        const r = R * altScale;
        const x = cx + r * Math.cos(phi) * Math.sin(lam);
        const y = cy - r * Math.sin(phi);
        const z = Math.cos(phi) * Math.cos(lam);
        return { x, y, z, visible: z > 0 };
      };

      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = '#0b192c';
      ctx.fill();
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      for (const poly of WORLD_COASTLINES) {
        ctx.beginPath();
        let penDown = false;
        for (const [lat, lon] of poly) {
          const p = project3D(lat, lon, 1.0);
          if (p.visible) {
            if (!penDown) {
              ctx.moveTo(p.x, p.y);
              penDown = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            penDown = false;
          }
        }
        ctx.stroke();
      }

      const incRad = (windowOpt.targetIncDeg * Math.PI) / 180;
      const altScale = 1 + altitudeKm / 6378.137;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      let started = false;
      for (let deg = 0; deg <= 360; deg += 4) {
        const phase = (deg * Math.PI) / 180;
        const lat = (Math.asin(Math.sin(incRad) * Math.sin(phase)) * 180) / Math.PI;
        const lon = site.lon + (Math.atan2(Math.cos(incRad) * Math.sin(phase), Math.cos(phase)) * 180) / Math.PI;
        const p = project3D(lat, lon, altScale);
        if (p.visible) {
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();

      for (const d of debris) {
        const p = project3D(d.lat_deg, d.lon_deg, 1 + d.alt_km / 6378.137);
        if (p.visible) {
          ctx.fillStyle = '#f87171';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, [site, windowOpt, altitudeKm, offsetMin, activeStage, debris, viewMode, globeYaw, periodMin]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (viewMode === '3D') {
      if (dragging) setGlobeYaw((prev) => prev - e.movementX * 0.5);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    // 1. Inspect Debris Object
    for (const dp of debrisPixelsRef.current) {
      if (Math.hypot(mx - dp.x, my - dp.y) <= 12) {
        const d = dp.item;
        const altDiff = Math.abs(d.alt_km - altitudeKm).toFixed(1);
        setHoverInfo({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          title: `${d.object_name} (NORAD #${d.norad_cat_id})`,
          badge: d.object_type,
          badgeColor: '#ef4444',
          metrics: [
            `Altitude: ${d.alt_km.toFixed(1)} km (Δh = ${altDiff} km vs. payload)`,
            `Orbital Velocity: ${d.vel_kms.toFixed(2)} km/s (${Math.round(d.vel_kms * 3600).toLocaleString()} km/h)`,
            `Geodetic Coordinates: ${d.lat_deg.toFixed(2)}°, ${d.lon_deg.toFixed(2)}°`,
          ],
          explanation:
            d.telemetry_note ||
            `Cataloged orbital fragment intersecting the ${windowOpt.targetIncDeg}° mission corridor; hypervelocity closure rates require continuous conjunction screening.`,
        });
        return;
      }
    }

    // 2. Inspect Launch Stage / Separation Event
    for (const sp of stagePixelsRef.current) {
      if (Math.hypot(mx - sp.x, my - sp.y) <= 12) {
        const st = sp.stage;
        setHoverInfo({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          title: `${st.code} — ${st.name}`,
          badge: st.separatedHardware ? 'SEPARATION EVENT' : 'ASCENT MILESTONE',
          badgeColor: st.separatedHardware ? '#9333ea' : '#0284c7',
          metrics: [
            `Altitude: ${st.altitudeKm} km | Downrange: ${st.downrangeKm} km`,
            `Inertial Velocity: ${st.velocityKms} km/s | Max-Q: ${st.dynamicPressureKpa} kPa`,
            `Separated Hardware: ${st.separatedHardware || 'None (Integrated Stack)'}`,
          ],
          explanation: st.engineeringNote,
        });
        return;
      }
    }

    // 3. Inspect Active Payload
    const pay = payloadPixelRef.current;
    if (Math.hypot(mx - pay.x, my - pay.y) <= 14) {
      setHoverInfo({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        title: 'PAYLOAD-HEL-01 (X-Band SAR Spacecraft)',
        badge: 'ACTIVE SPACECRAFT',
        badgeColor: '#0284c7',
        metrics: [
          `Orbit: ${altitudeKm} km Sun-Synchronous (${windowOpt.targetIncDeg}° inc)`,
          `Velocity: ${orbitalSpeedKms.toFixed(2)} km/s | Period: ${periodMin.toFixed(1)} min`,
          `Nadir Point: ${pay.lat.toFixed(2)}°, ${pay.lon.toFixed(2)}°`,
        ],
        explanation:
          'Primary X-band phased-array SAR satellite. Earth rotation (15°/hr) beneath the near-polar orbital plane provides global strip-map revisit coverage.',
      });
      return;
    }

    // 4. Inspect Ground Track Trajectory Vector
    let closest: TrackSample | null = null;
    let bestDist = 9;
    for (const pt of trackSamplesRef.current) {
      const dist = Math.hypot(mx - pt.x, my - pt.y);
      if (dist < bestDist) {
        bestDist = dist;
        closest = pt;
      }
    }

    if (closest) {
      const distToEspooKm = Math.hypot((closest.lat - 60.17) * 111, (closest.lon - 24.94) * 55);
      const inAOS = distToEspooKm <= 2200;
      setHoverInfo({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        title: `Ground Track Vector @ T + ${Math.round(closest.tMin)} min`,
        badge: inAOS ? 'ESPOO X-BAND AOS' : 'SSR BUFFER COAST',
        badgeColor: inAOS ? '#10b981' : '#64748b',
        metrics: [
          `Sub-Satellite Coordinates: ${closest.lat.toFixed(2)}°N, ${closest.lon.toFixed(2)}°E`,
          `Slant Range to Espoo Ground Station: ${Math.round(distToEspooKm).toLocaleString()} km`,
        ],
        explanation: inAOS
          ? 'Within the 5° elevation Acquisition-of-Signal (AOS) mask for Espoo HQ: high-rate X-band SAR telemetry downlink is active.'
          : 'Outside local ground station visibility: acquired radar frames are buffered in onboard Solid-State Recorder (SSR) memory.',
      });
      return;
    }

    setHoverInfo(null);
  };

  return (
    <div style={{ position: 'relative', background: '#0f172a', borderRadius: 8, border: '1px solid #1e293b', padding: '0.75rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', gap: '0.5rem' }}>
        <div style={{ fontSize: '0.84rem', color: '#cbd5e1' }}>
          <strong>{viewMode === '2D' ? 'WGS84 Ground Track, Stage Separation & Solar Terminator' : '3D Orbital Globe (Drag to Rotate)'}</strong>
          <span style={{ color: '#94a3b8', marginLeft: '0.65rem', fontSize: '0.77rem' }}>
            Inspect any tracked debris object, staging event, active payload, or ground-track vector for real-time orbital mechanics and conjunction risk telemetry.
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            onClick={() => setViewMode('2D')}
            style={{ padding: '0.25rem 0.6rem', fontSize: '0.78rem', background: viewMode === '2D' ? '#0284c7' : '#1e293b', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}
          >
            2D WGS84 Map
          </button>
          <button
            onClick={() => setViewMode('3D')}
            style={{ padding: '0.25rem 0.6rem', fontSize: '0.78rem', background: viewMode === '3D' ? '#0284c7' : '#1e293b', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}
          >
            3D Orbital Globe
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={980}
        height={440}
        onMouseMove={handleMouseMove}
        onMouseDown={() => setDragging(true)}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => {
          setDragging(false);
          setHoverInfo(null);
        }}
        style={{ width: '100%', height: 'auto', borderRadius: 6, display: 'block', cursor: viewMode === '3D' ? 'grab' : 'crosshair' }}
      />

      {hoverInfo && (
        <div
          style={{
            position: 'absolute',
            left: Math.min(hoverInfo.x + 14, 620),
            top: Math.max(hoverInfo.y - 10, 44),
            width: 320,
            background: 'rgba(15, 23, 42, 0.96)',
            border: '1px solid #38bdf8',
            borderRadius: 8,
            padding: '0.75rem',
            pointerEvents: 'none',
            boxShadow: '0 10px 25px rgba(0,0,0,0.65)',
            zIndex: 20,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.35rem' }}>
            <strong style={{ fontSize: '0.83rem', color: '#f8fafc' }}>{hoverInfo.title}</strong>
            <span style={{ fontSize: '0.67rem', padding: '0.15rem 0.4rem', borderRadius: 4, background: hoverInfo.badgeColor, color: '#fff', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
              {hoverInfo.badge}
            </span>
          </div>
          <ul style={{ margin: '0.3rem 0', paddingLeft: '1rem', fontSize: '0.76rem', color: '#cbd5e1', lineHeight: 1.45 }}>
            {hoverInfo.metrics.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
          <p style={{ margin: '0.4rem 0 0', fontSize: '0.76rem', color: '#93c5fd', lineHeight: 1.4, borderTop: '1px solid #1e293b', paddingTop: '0.35rem' }}>
            {hoverInfo.explanation}
          </p>
        </div>
      )}
    </div>
  );
}
