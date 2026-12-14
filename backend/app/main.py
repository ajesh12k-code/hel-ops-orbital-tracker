"""FastAPI server exposing live CelesTrak SGP4 debris propagation to the React + WASM frontend."""

from datetime import datetime, timedelta, timezone
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from app.celestrak_client import fetch_gp_group
from app.models import SatelliteState
from app.propagator import propagate_omm_records

app = FastAPI(
    title="HEL-OPS Orbital Debris & Launch Telemetry API",
    description="SGP4 propagation & CelesTrak GP OMM ingestion service.",
    version="2.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health_check() -> dict:
    return {"status": "nominal", "utc": datetime.now(timezone.utc).isoformat()}


@app.get("/api/debris", response_model=list[SatelliteState])
async def get_propagated_debris(
    group: str = Query("cosmos-1408-debris", description="CelesTrak GP catalog group"),
    offset_minutes: float = Query(0.0, ge=-1440.0, le=1440.0, description="Propagation offset in minutes"),
    limit: int = Query(85, ge=1, le=200),
) -> list[SatelliteState]:
    """Fetch CelesTrak orbital elements and propagate objects to T + offset_minutes."""
    records = await fetch_gp_group(group=group, limit=limit)
    target_time = datetime.now(timezone.utc) + timedelta(minutes=offset_minutes)
    return propagate_omm_records(records, target_dt=target_time)
