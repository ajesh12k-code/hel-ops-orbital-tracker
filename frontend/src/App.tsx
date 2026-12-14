import { useEffect, useState } from 'react';
import initWasm, { screen_conjunctions } from './wasm_pkg/wasm_conjunction';
import { DEBRIS_CATALOG_GROUPS, fetchDebrisCatalog } from './services/orbitalApi';
import { evaluateLaunchClimateImpact } from './services/weatherImpact';
import type {
  ConjunctionAlert,
  LaunchStageMilestone,
  LaunchWindowOption,
  RangeWeatherImpact,
  SatelliteState,
} from './types/orbital';
import { LAUNCH_SITES, LAUNCH_WINDOWS, type LaunchSite } from './data/missionPresets';
import { LAUNCH_STAGES } from './data/launchStages';
import { GroundTrackMap } from './components/GroundTrackMap';

export default function App() {
  const [wasmStatus, setWasmStatus] = useState<'LOADING' | 'ACTIVE' | 'ERROR'>('LOADING');
  const [dataSource, setDataSource] = useState<'LIVE_FASTAPI_CELESTRAK' | 'PROPAGATED_SNAPSHOT'>('PROPAGATED_SNAPSHOT');
  const [catalogGroup, setCatalogGroup] = useState<string>(DEBRIS_CATALOG_GROUPS[0].id);
  const [debris, setDebris] = useState<SatelliteState[]>([]);
  const [alerts, setAlerts] = useState<ConjunctionAlert[]>([]);

  const [site, setSite] = useState<LaunchSite>(LAUNCH_SITES[0]);
  const [windowOpt, setWindowOpt] = useState<LaunchWindowOption>(LAUNCH_WINDOWS[0]);
  const [activeStage, setActiveStage] = useState<LaunchStageMilestone>(LAUNCH_STAGES[2]);
  const [altitudeKm, setAltitudeKm] = useState<number>(570);
  const [offsetMin, setOffsetMin] = useState<number>(0);

  // Climate & Meteorology Simulation State
  const [climate, setClimate] = useState<RangeWeatherImpact | null>(null);
  const [windStressMs, setWindStressMs] = useState<number | undefined>(undefined);
  const [tab, setTab] = useState<'OPS' | 'ABOUT'>('OPS');

  useEffect(() => {
    initWasm()
      .then(() => setWasmStatus('ACTIVE'))
      .catch(() => setWasmStatus('ERROR'));
  }, []);

  useEffect(() => {
    fetchDebrisCatalog(catalogGroup, offsetMin).then(({ data, source }) => {
      setDebris(data);
      setDataSource(source);
    });
  }, [catalogGroup, offsetMin]);

  // Fetch live Open-Meteo atmospheric/marine conditions for selected launch pad
  useEffect(() => {
    const isOffshore = site.id === 'HEL-SEA';
    evaluateLaunchClimateImpact(site.lat, site.lon, isOffshore, windStressMs).then(setClimate);
  }, [site, windStressMs]);

  useEffect(() => {
    if (wasmStatus !== 'ACTIVE' || debris.length === 0) return;
    const rKm = 6378.137 + altitudeKm;
    const latRad = (site.lat * Math.PI) / 180;
    const lonRad = ((site.lon + offsetMin * 0.25) * Math.PI) / 180;
    const px = rKm * Math.cos(latRad) * Math.cos(lonRad);
    const py = rKm * Math.cos(latRad) * Math.sin(lonRad);
    const pz = rKm * Math.sin(latRad);

    const results = screen_conjunctions(px, py, pz, debris, 6500.0) as ConjunctionAlert[];
    setAlerts(results);
  }, [wasmStatus, debris, site, altitudeKm, offsetMin]);

  const injectFlightPathDebris = () => {
    const id = 91000 + Math.floor(Math.random() * 899);
    const rKm = 6378.137 + altitudeKm + (Math.random() * 6 - 3);
    const lat = site.lat + (Math.random() * 3 - 1.5);
    const lon = site.lon + offsetMin * 0.25 + (Math.random() * 3 - 1.5);
    const latRad = (lat * Math.PI) / 180;
    const lonRad = (lon * Math.PI) / 180;

    const synthetic: SatelliteState = {
      norad_cat_id: id,
      object_name: `SIM-FRAG-${id}`,
      object_type: 'DEBRIS',
      epoch: new Date().toISOString(),
      lat_deg: Number(lat.toFixed(2)),
      lon_deg: Number(lon.toFixed(2)),
      alt_km: Number((rKm - 6378.137).toFixed(1)),
      eci_x_km: Number((rKm * Math.cos(latRad) * Math.cos(lonRad)).toFixed(2)),
      eci_y_km: Number((rKm * Math.cos(latRad) * Math.sin(lonRad)).toFixed(2)),
      eci_z_km: Number((rKm * Math.sin(latRad)).toFixed(2)),
      vel_kms: 7.58,
      telemetry_note:
        'Simulated launch corridor fragment intersecting the ascending orbital plane; triggers RED-MANEUVER when miss distance < 5 km.',
    };
    setDebris((prev) => [synthetic, ...prev]);
  };

  const downloadCdmSnapshot = () => {
    const payload = {
      message_id: `HEL-OPS-CDM-${Date.now()}`,
      launch_site: site,
      launch_window: windowOpt,
      active_stage: activeStage,
      range_meteorology: climate,
      target_altitude_km: altitudeKm,
      wasm_screening_alerts: alerts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hel-ops-cdm-${site.id.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasRedAlert = alerts.some((a) => a.severity === 'RED-MANEUVER');
  const totalDvPenalty = site.doglegDvMs + (climate?.ascentDvPenaltyMs || 0);

  return (
    <div style={{ background: '#070b12', color: '#e2e8f0', minHeight: '100vh', fontFamily: 'system-ui, sans-serif', padding: '1.25rem' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #1e293b', paddingBottom: '0.9rem', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.18rem', color: '#38bdf8' }}>HEL-OPS v2.1 — Orbital Debris, Ascent Staging & Range Meteorology Control</h1>
          <small style={{ color: '#94a3b8' }}>
            Catalog Feed: <strong style={{ color: '#34d399' }}>{dataSource} ({debris.length} objects)</strong>  | 
            Rust/WASM Screener: <strong style={{ color: wasmStatus === 'ACTIVE' ? '#34d399' : '#fbbf24' }}>{wasmStatus}</strong>  | 
            Total Δv Loss (Dogleg + Weather): <strong style={{ color: '#fbbf24' }}>{totalDvPenalty.toFixed(1)} m/s</strong>
          </small>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button onClick={() => setTab('OPS')} style={{ padding: '0.45rem 0.9rem', background: tab === 'OPS' ? '#0284c7' : '#1e293b', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
            Mission Control
          </button>
          <button onClick={() => setTab('ABOUT')} style={{ padding: '0.45rem 0.9rem', background: tab === 'ABOUT' ? '#0284c7' : '#1e293b', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
            About Architecture
          </button>
        </div>
      </header>

      {tab === 'OPS' ? (
        <main style={{ marginTop: '1.25rem', display: 'grid', gridTemplateColumns: '345px 1fr', gap: '1.25rem' }}>
          {/* Left Mission Control Sidebar */}
          <aside style={{ background: '#0f172a', padding: '1rem', borderRadius: 8, border: '1px solid #1e293b', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.25rem' }}>1. Launch Complex</label>
              <select
                value={site.id}
                onChange={(e) => {
                  setWindStressMs(undefined);
                  setSite(LAUNCH_SITES.find((s) => s.id === e.target.value) || LAUNCH_SITES[0]);
                }}
                style={{ width: '100%', padding: '0.45rem', background: '#1e293b', color: '#f8fafc', border: '1px solid #334155', borderRadius: 6 }}
              >
                {LAUNCH_SITES.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <p style={{ fontSize: '0.76rem', color: '#94a3b8', margin: '0.3rem 0 0' }}>{site.note}</p>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.25rem' }}>2. Active CelesTrak Debris Constellation</label>
              <select
                value={catalogGroup}
                onChange={(e) => setCatalogGroup(e.target.value)}
                style={{ width: '100%', padding: '0.45rem', background: '#1e293b', color: '#f8fafc', border: '1px solid #334155', borderRadius: 6 }}
              >
                {DEBRIS_CATALOG_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>{g.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.25rem' }}>3. Launch Window (LTAN Plane)</label>
              <select
                value={windowOpt.id}
                onChange={(e) => setWindowOpt(LAUNCH_WINDOWS.find((w) => w.id === e.target.value) || LAUNCH_WINDOWS[0])}
                style={{ width: '100%', padding: '0.45rem', background: '#1e293b', color: '#f8fafc', border: '1px solid #334155', borderRadius: 6 }}
              >
                {LAUNCH_WINDOWS.map((w) => (
                  <option key={w.id} value={w.id}>{w.label}</option>
                ))}
              </select>
            </div>

            {/* Climate & Meteorology Impact Simulator */}
            <div style={{ background: '#1e293b', padding: '0.75rem', borderRadius: 6, border: '1px solid #334155' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <strong style={{ fontSize: '0.8rem', color: '#38bdf8' }}>4. Range Meteorology & Climate Impact</strong>
                <span style={{ fontSize: '0.66rem', color: '#94a3b8' }}>{climate?.source === 'LIVE_OPEN_METEO' ? 'LIVE OPEN-METEO' : 'MODEL'}</span>
              </div>
              {climate && (
                <div style={{ fontSize: '0.76rem', lineHeight: 1.5, color: '#cbd5e1' }}>
                  <div>
                    Range Status:{' '}
                    <strong style={{ color: climate.rangeStatus.startsWith('GO') ? '#34d399' : climate.rangeStatus.startsWith('CAUTION') ? '#fbbf24' : '#f87171' }}>
                      {climate.rangeStatus}
                    </strong>
                  </div>
                  <div>Temp: <strong>{climate.surfaceTempC}°C</strong> | 10m Wind: <strong>{climate.surfaceWindMs} m/s</strong> (Gusts {climate.windGustMs} m/s)</div>
                  <div>80m Wind Shear: <strong>{climate.upperShearWindMs} m/s</strong> | Sea Wave: <strong>{climate.waveHeightM} m</strong></div>
                  <div>Max-Q Structural Load Increase: <strong>+{climate.maxQPenaltyPct}%</strong> | Ascent Δv Loss: <strong>+{climate.ascentDvPenaltyMs} m/s</strong></div>
                  {climate.violatedRules.map((r, idx) => (
                    <div key={idx} style={{ color: '#fca5a5', marginTop: '0.2rem' }}>• {r}</div>
                  ))}
                  <div style={{ marginTop: '0.45rem' }}>
                    <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: '#94a3b8' }}>
                      <span>Simulate Surface Wind Stress:</span>
                      <button
                        onClick={() => setWindStressMs(undefined)}
                        style={{ background: 'transparent', border: 'none', color: '#38bdf8', cursor: 'pointer', fontSize: '0.72rem', padding: 0 }}
                      >
                        Reset Live
                      </button>
                    </label>
                    <input
                      type="range"
                      min={2}
                      max={26}
                      step={0.5}
                      value={windStressMs ?? climate.surfaceWindMs}
                      onChange={(e) => setWindStressMs(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8' }}>
                5. Target SAR Altitude: <strong style={{ color: '#38bdf8' }}>{altitudeKm} km</strong>
              </label>
              <input type="range" min={450} max={650} value={altitudeKm} onChange={(e) => setAltitudeKm(Number(e.target.value))} style={{ width: '100%' }} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8' }}>
                6. Orbit Propagation Time: <strong style={{ color: '#fbbf24' }}>T + {offsetMin} min</strong>
              </label>
              <input type="range" min={-60} max={180} value={offsetMin} onChange={(e) => setOffsetMin(Number(e.target.value))} style={{ width: '100%' }} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <button onClick={injectFlightPathDebris} style={{ padding: '0.5rem', background: '#b91c1c', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 'bold', fontSize: '0.8rem' }}>
                + Inject Flight-Path Debris Fragment
              </button>
              <button onClick={downloadCdmSnapshot} style={{ padding: '0.45rem', background: '#1e293b', color: '#38bdf8', border: '1px solid #334155', borderRadius: 6, cursor: 'pointer', fontSize: '0.8rem' }}>
                Export CCSDS CDM JSON Snapshot
              </button>
            </div>

            <div style={{ background: '#1e293b', padding: '0.7rem', borderRadius: 6, fontSize: '0.76rem', lineHeight: 1.5 }}>
              <div style={{ fontWeight: 'bold', color: '#f8fafc', marginBottom: '0.2rem' }}>Live V&V Requirements Verification</div>
              <div style={{ color: altitudeKm <= 600 ? '#34d399' : '#fbbf24' }}>
                {altitudeKm <= 600 ? '✓' : '⚠'} REQ-DEORBIT-01: &lt;25 yr atmospheric decay ({altitudeKm} km)
              </div>
              <div style={{ color: !hasRedAlert ? '#34d399' : '#f87171' }}>
                {!hasRedAlert ? '✓' : '✖'} REQ-COLA-02: Collision Prob Pc &lt; 1.0e-4
              </div>
              <div style={{ color: climate?.rangeStatus.startsWith('GO') ? '#34d399' : '#fbbf24' }}>
                {climate?.rangeStatus.startsWith('GO') ? '✓' : '⚠'} REQ-MET-04: Range Weather Commit Criteria
              </div>
            </div>
          </aside>

          {/* Right Map + Staging Timeline + Conjunction Table */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            <GroundTrackMap
              site={site}
              windowOpt={windowOpt}
              altitudeKm={altitudeKm}
              offsetMin={offsetMin}
              activeStage={activeStage}
              debris={debris}
            />

            {/* Interactive Launch & Stage Separation Timeline */}
            <section style={{ background: '#0f172a', padding: '0.9rem', borderRadius: 8, border: '1px solid #1e293b' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem' }}>
                <strong style={{ fontSize: '0.92rem', color: '#38bdf8' }}>Launch Ascent & Hardware Separation Sequence</strong>
                <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Select a flight phase to highlight separation telemetry on the ground track</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.5rem' }}>
                {LAUNCH_STAGES.map((st) => {
                  const selected = st.id === activeStage.id;
                  return (
                    <button
                      key={st.id}
                      onClick={() => setActiveStage(st)}
                      style={{
                        textAlign: 'left',
                        padding: '0.55rem',
                        background: selected ? '#1e3a8a' : '#1e293b',
                        border: selected ? '1px solid #38bdf8' : '1px solid #334155',
                        borderRadius: 6,
                        color: '#f8fafc',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '0.72rem', color: '#fbbf24', fontWeight: 'bold' }}>{st.code}</div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 'bold', margin: '0.15rem 0' }}>{st.id}</div>
                      <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Alt: {st.altitudeKm} km | {st.velocityKms} km/s</div>
                      {st.separatedHardware && (
                        <div style={{ fontSize: '0.66rem', color: '#d8b4fe', marginTop: '0.2rem' }}>Sep: {st.separatedHardware}</div>
                      )}
                    </button>
                  );
                })}
              </div>
              <div style={{ marginTop: '0.6rem', padding: '0.6rem', background: '#1e293b', borderRadius: 6, fontSize: '0.8rem', color: '#cbd5e1' }}>
                <strong style={{ color: '#fde047' }}>{activeStage.code} — {activeStage.name}:</strong> {activeStage.engineeringNote}
              </div>
            </section>

            {/* Conjunction Screening Table */}
            <section style={{ background: '#0f172a', padding: '1rem', borderRadius: 8, border: '1px solid #1e293b' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '0.96rem', color: '#fbbf24' }}>
                  Rust/WASM Conjunction Screening Table ({alerts.length} cataloged objects within 6,500 km screening volume)
                </h2>
              </div>
              <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid #334155', color: '#94a3b8' }}>
                      <th style={{ padding: '0.45rem' }}>NORAD ID</th>
                      <th>Object Designation</th>
                      <th>Altitude / Velocity</th>
                      <th>Miss Distance</th>
                      <th>Collision Prob (Pc)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alerts.map((a) => {
                      const meta = debris.find((d) => d.norad_cat_id === a.norad_cat_id);
                      return (
                        <tr key={a.norad_cat_id} style={{ borderBottom: '1px solid #1e293b' }}>
                          <td style={{ padding: '0.45rem' }}>{a.norad_cat_id}</td>
                          <td>
                            <strong>{a.object_name}</strong>
                            <div style={{ fontSize: '0.73rem', color: '#94a3b8' }}>{meta?.telemetry_note}</div>
                          </td>
                          <td>{meta ? `${meta.alt_km.toFixed(1)} km / ${meta.vel_kms.toFixed(2)} km/s` : '—'}</td>
                          <td>{a.miss_distance_km.toFixed(2)} km</td>
                          <td>{a.collision_probability.toExponential(2)}</td>
                          <td
                            style={{
                              color: a.severity === 'RED-MANEUVER' ? '#f87171' : a.severity === 'AMBER-WATCH' ? '#fbbf24' : '#34d399',
                              fontWeight: 'bold',
                            }}
                          >
                            {a.severity}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </main>
      ) : (
        <section style={{ marginTop: '1.25rem', background: '#0f172a', padding: '1.5rem', borderRadius: 8, border: '1px solid #1e293b', lineHeight: 1.65 }}>
          <h2 style={{ marginTop: 0, color: '#38bdf8' }}>Systems Engineering Portfolio Architecture (HEL-OPS v2.1)</h2>
          <p>
            End-to-end aerospace systems engineering demonstrator integrating <strong>Python FastAPI + SGP4</strong> orbital propagation, a <strong>Rust WebAssembly</strong> 3D conjunction risk screener, live <strong>Open-Meteo</strong> range meteorology impact analysis, and an interactive <strong>React + TypeScript</strong> Mission Control interface.
          </p>
          <ul>
            <li><strong>Multi-Catalog Space Debris Tracking:</strong> Ingests CelesTrak GP JSON element sets across major LEO breakup clouds (COSMOS-1408, FENGYUN-1C, IRIDIUM-33, COSMOS-2251) with 6-digit NORAD catalog ID support.</li>
            <li><strong>Ascent & Stage Separation Modeling:</strong> Tracks Max-Q aerodynamic loading, Stage-1 MECO separation, payload fairing jettison, and SSO circularization burn milestones along the ground track.</li>
            <li><strong>Meteorology & Sea-State Coupling:</strong> Evaluates real-time boundary-layer wind shear, convective CAPE lightning criteria, and offshore significant wave height against pad commit limits and Δv margins.</li>
          </ul>
        </section>
      )}
    </div>
  );
}
