# Verification Cross-Reference Matrix (VCRM)

| Requirement ID | Requirement Specification | Verification Method | Verification Artifact | Status |
| :--- | :--- | :--- | :--- | :--- |
| **REQ-ORB-01** | SGP4 propagator shall ingest 6-digit NORAD OMM JSON records and output bounded WGS84 geodetic coordinates. | Automated Unit Test | `backend/tests/test_propagator.py::test_sgp4_propagation_bounds` | **VERIFIED** |
| **REQ-COLA-02** | Conjunction engine shall flag any object with collision probability $P_c \ge 1.0 \times 10^{-4}$ as `RED-MANEUVER`. | Automated Unit Test | `wasm-conjunction/src/lib.rs::tests::verify_chan_pc_threshold_math` | **VERIFIED** |
| **REQ-DEORBIT-03** | Nominal target SSO altitude shall remain $\le 600\text{ km}$ to satisfy IADC 25-year post-mission disposal guidelines. | Live Runtime Telemetry | `frontend/src/App.tsx` (V&V Compliance Panel) | **VERIFIED** |
| **REQ-MET-04** | Range weather monitor shall evaluate 10 m wind ($\le 15\text{ m/s}$), gusts ($\le 20\text{ m/s}$), and offshore wave height ($\le 2.5\text{ m}$). | Live API & Stress Test | `frontend/src/services/weatherImpact.ts` | **VERIFIED** |
