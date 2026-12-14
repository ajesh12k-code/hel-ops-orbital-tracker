import type { RangeWeatherImpact } from '../types/orbital';

export async function evaluateLaunchClimateImpact(
  lat: number,
  lon: number,
  isOffshore: boolean,
  simWindOverrideMs?: number
): Promise<RangeWeatherImpact> {
  let tempC = 2.0;
  let wind10m = 8.5;
  let gusts10m = 13.0;
  let wind80m = 14.2;
  let cape = 45.0;
  let waveHeight = isOffshore ? 1.4 : 0.0;
  let source: 'LIVE_OPEN_METEO' | 'CLIMATOLOGY_MODEL' = 'CLIMATOLOGY_MODEL';

  try {
    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `¤t=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_speed_80m,cape&wind_speed_unit=ms`;
    const wRes = await fetch(weatherUrl);
    if (wRes.ok) {
      const wJson = await wRes.json();
      const cur = wJson.current || {};
      tempC = Number(cur.temperature_2m ?? tempC);
      wind10m = Number(cur.wind_speed_10m ?? wind10m);
      gusts10m = Number(cur.wind_gusts_10m ?? gusts10m);
      wind80m = Number(cur.wind_speed_80m ?? wind80m);
      cape = Number(cur.cape ?? cape);
      source = 'LIVE_OPEN_METEO';
    }

    if (isOffshore) {
      const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}¤t=wave_height`;
      const mRes = await fetch(marineUrl);
      if (mRes.ok) {
        const mJson = await mRes.json();
        if (mJson.current?.wave_height != null) {
          waveHeight = Number(mJson.current.wave_height);
        }
      }
    }
  } catch {
    // Retain deterministic regional meteorology fallback if offline
  }

  // Apply user climate stress-test slider if provided
  if (typeof simWindOverrideMs === 'number') {
    const scale = simWindOverrideMs / Math.max(wind10m, 1);
    wind10m = simWindOverrideMs;
    gusts10m = Number((gusts10m * scale).toFixed(1));
    wind80m = Number((wind80m * scale).toFixed(1));
    if (isOffshore) waveHeight = Number((0.18 * simWindOverrideMs).toFixed(2));
  }

  const shearMs = Math.max(0, wind80m - wind10m);
  const maxQPenaltyPct = Number((shearMs * 1.45 + Math.max(0, gusts10m - 10) * 0.6).toFixed(1));
  const ascentDvPenaltyMs = Number((wind10m * 1.8 + shearMs * 2.4 + (tempC < -10 ? 12 : 0)).toFixed(1));

  const violatedRules: string[] = [];
  if (wind10m > 15.0) violatedRules.push(`Surface wind ${wind10m.toFixed(1)} m/s exceeds 15.0 m/s pad limit`);
  if (gusts10m > 20.0) violatedRules.push(`Peak gusts ${gusts10m.toFixed(1)} m/s exceed 20.0 m/s structural limit`);
  if (cape > 1000.0) violatedRules.push(`Convective CAPE ${cape.toFixed(0)} J/kg violates lightning Commit Criteria`);
  if (isOffshore && waveHeight > 2.5) violatedRules.push(`Significant wave height ${waveHeight.toFixed(1)} m exceeds 2.5 m sea-launch deck limit`);

  const rangeStatus: RangeWeatherImpact['rangeStatus'] =
    violatedRules.length > 0
      ? 'HOLD - RANGE VIOLATION'
      : maxQPenaltyPct > 12.0
        ? 'CAUTION - WIND SHEAR'
        : 'GO - NOMINAL';

  return {
    source,
    surfaceTempC: Number(tempC.toFixed(1)),
    surfaceWindMs: Number(wind10m.toFixed(1)),
    windGustMs: Number(gusts10m.toFixed(1)),
    upperShearWindMs: Number(wind80m.toFixed(1)),
    waveHeightM: Number(waveHeight.toFixed(2)),
    capeJkg: Math.round(cape),
    maxQPenaltyPct,
    ascentDvPenaltyMs,
    rangeStatus,
    violatedRules,
  };
}
