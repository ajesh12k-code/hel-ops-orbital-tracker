export interface LaunchSite {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  maxInclinationDeg: number;
  note: string;
}

export const LAUNCH_SITES: LaunchSite[] = [
  {
    id: 'HEL-SEA',
    name: 'Helsinki Sea-Launch Platform (Gulf of Finland)',
    country: 'Finland',
    lat: 60.1699,
    lon: 24.9384,
    maxInclinationDeg: 97.7,
    note: 'Conceptual Baltic polar corridor; direct line-of-sight to Espoo HQ.',
  },
  {
    id: 'ANDOYA',
    name: 'Andøya Spaceport',
    country: 'Norway',
    lat: 69.2943,
    lon: 16.0207,
    maxInclinationDeg: 98.0,
    note: 'Operational European orbital spaceport for Sun-Synchronous (SSO) payloads.',
  },
  {
    id: 'ESRANGE',
    name: 'Esrange Space Center (Kiruna)',
    country: 'Sweden',
    lat: 67.8938,
    lon: 21.1069,
    maxInclinationDeg: 97.8,
    note: 'Arctic inland range with established sounding & orbital test infrastructure.',
  },
  {
    id: 'VSFB',
    name: 'Vandenberg SFB (SLC-4E)',
    country: 'USA',
    lat: 34.6321,
    lon: -120.6106,
    maxInclinationDeg: 97.7,
    note: 'Primary heritage launch site for ICEYE X-band SAR rideshare missions.',
  },
  {
    id: 'CCAFS',
    name: 'Cape Canaveral SFS (SLC-40)',
    country: 'USA',
    lat: 28.5618,
    lon: -80.5772,
    maxInclinationDeg: 57.0,
    note: 'Mid-inclination & polar dogleg corridor for Transporter missions.',
  },
];
