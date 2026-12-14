"""Automated V&V verification tests for SGP4 OMM propagation and WGS84 bounds."""

from datetime import datetime, timezone
from app.celestrak_client import FALLBACK_OMM_RECORDS
from app.propagator import propagate_omm_records


def test_sgp4_propagation_bounds():
    states = propagate_omm_records(FALLBACK_OMM_RECORDS, datetime(2026, 12, 14, 2, 0, tzinfo=timezone.utc))
    assert len(states) == 2
    for s in states:
        assert -90.0 <= s.lat_deg <= 90.0
        assert -180.0 <= s.lon_deg <= 180.0
        assert 400.0 <= s.alt_km <= 900.0
        assert 7.0 <= s.vel_kms <= 8.0
