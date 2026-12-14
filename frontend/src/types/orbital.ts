export interface SatelliteState {
  norad_cat_id: number;
  object_name: string;
  object_type: string;
  epoch: string;
  lat_deg: number;
  lon_deg: number;
  alt_km: number;
  eci_x_km: number;
  eci_y_km: number;
  eci_z_km: number;
  vel_kms: number;
  origin_event?: string;
  telemetry_note?: string;
}

export interface ConjunctionAlert {
  norad_cat_id: number;
  object_name: string;
  miss_distance_km: number;
  collision_probability: number;
  severity: 'RED-MANEUVER' | 'AMBER-WATCH' | 'GREEN-NOMINAL';
}

export interface LaunchWindowOption {
  id: string;
  label: string;
  ltanHour: number;
  sunSubLonDeg: number;
  targetIncDeg: number;
  description: string;
}

export interface LaunchStageMilestone {
  id: string;
  code: string;
  name: string;
  tSec: number;
  altitudeKm: number;
  downrangeKm: number;
  velocityKms: number;
  dynamicPressureKpa: number;
  separatedHardware: string | null;
  engineeringNote: string;
}

export interface RangeWeatherImpact {
  source: 'LIVE_OPEN_METEO' | 'CLIMATOLOGY_MODEL';
  surfaceTempC: number;
  surfaceWindMs: number;
  windGustMs: number;
  upperShearWindMs: number;
  waveHeightM: number;
  capeJkg: number;
  maxQPenaltyPct: number;
  ascentDvPenaltyMs: number;
  rangeStatus: 'GO - NOMINAL' | 'CAUTION - WIND SHEAR' | 'HOLD - RANGE VIOLATION';
  violatedRules: string[];
}
