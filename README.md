# ICEYE DEMO: Orbital Debris, Ascent Staging & Range Meteorology Mission Control

An end-to-end aerospace systems engineering demonstrator for planning Low Earth Orbit (LEO) X-band SAR satellite launches, real-time space debris conjunction screening, stage-separation modeling, and range meteorology impact analysis.

Built with a hybrid **Python (FastAPI + SGP4)** backend, a **Rust + WebAssembly (`wasm-pack`)** numerical conjunction engine, and a **React + TypeScript (Vite)** Mission Control frontend with automatic static fallback for **GitHub Pages**.

---

## System Architecture

![ICEYE DEMO System Architecture](docs/architecture.svg)

### Core Subsystems

| Component | Stack | Engineering Responsibility |
| :--- | :--- | :--- |
| **`backend/`** | Python 3, FastAPI, `sgp4`, `httpx` | Ingests live CelesTrak GP Orbital Mean-Elements Messages (OMM JSON supporting 6-digit NORAD IDs) with a 2-hour TTL disk cache and propagates TEME/ECI state vectors to WGS84 coordinates. |
| **`wasm-conjunction/`** | Rust, `wasm-bindgen`, `serde` | Compiles to `wasm32-unknown-unknown` to execute deterministic 3D Euclidean miss-distance screening and isotropic Gaussian Collision Probability ($P_c$) calculations inside the browser. |
| **`frontend/`** | React 19, TypeScript, Vite, HTML5 Canvas | Renders a 2D WGS84 ground-track & solar-terminator map, an interactive 3D rotatable orbital globe, launch ascent staging timelines, Open-Meteo wind/sea-state impact models, and live V&V compliance checks. |
| **`.github/workflows/`** | GitHub Actions | Compiles the Rust crate via `wasm-pack`, builds the TypeScript production bundle, and deploys directly to GitHub Pages. |

---

## Key Capabilities

* **Multi-Catalog Space Debris Tracking:** Screens payloads against active LEO fragmentation clouds (`COSMOS-1408`, `FENGYUN-1C`, `IRIDIUM-33`, `COSMOS-2251`) plus dynamic corridor debris injection.
* **Nordic & Global Launch Complexes:** Evaluates polar and Sun-Synchronous (SSO) corridors from **Helsinki Sea-Launch (Gulf of Finland)**, **Andøya Spaceport**, **Esrange (Kiruna)**, **Vandenberg SLC-4E**, **Cape Canaveral**, **Kourou**, and **Mahia**, including dogleg $\Delta v$ penalties and Espoo HQ 5° elevation Acquisition-of-Signal (AOS) ground-station visibility cones.
* **Ascent & Hardware Separation Sequence:** Models **Liftoff**, **Max-Q**, **MECO / Stage-1 Separation**, **Payload Fairing Jettison**, **SECO-1 Parking Orbit**, and **SSO Circularization & Payload Deployment** along the ground track.
* **Range Meteorology & Sea-State Coupling:** Queries live **Open-Meteo** atmospheric and marine telemetry (surface wind, 80 m wind shear, convective CAPE, and offshore wave height) to calculate Max-Q structural load margins, ascent $\Delta v$ drag losses, and automated Go/No-Go commit criteria.
* **Systems Engineering V&V & CCSDS Export:** Continuously verifies orbital parameters against IADC 25-year deorbit rules and collision thresholds ($P_c < 10^{-4}$), exporting CCSDS-structured Conjunction Data Message (CDM) JSON snapshots.

---

## Repository Structure

```text
hel-ops-orbital-tracker/
├── .github/workflows/deploy.yml   # Automated Rust-WASM + Vite build & GitHub Pages deployment
├── docs/architecture.svg          # System block & data-flow diagram
├── backend/
│   ├── requirements.txt
│   └── app/
│       ├── models.py              # Pydantic schemas for OMM & propagated satellite states
│       ├── celestrak_client.py    # Rate-limit-safe CelesTrak OMM JSON client (2h disk cache)
│       ├── propagator.py          # SGP4 orbital propagator & GMST ECI-to-ECEF transformation
│       └── main.py                # FastAPI REST endpoints (/api/debris, /api/health)
├── wasm-conjunction/
│   ├── Cargo.toml
│   └── src/lib.rs                 # Rust 3D Euclidean screening & Collision Probability (Pc)
└── frontend/
    ├── vite.config.ts
    └── src/
        ├── types/orbital.ts       # Shared TypeScript interfaces
        ├── data/                  # High-res WGS84 coastlines, launch sites, LTAN windows & stages
        ├── services/              # FastAPI client + Open-Meteo range weather impact service
        ├── components/            # 2D/3D GroundTrackMap with interactive hover telemetry cards
        └── App.tsx                # Mission Control & Architecture Portfolio views

