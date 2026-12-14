"""SGP4 orbital propagator converting CelesTrak OMM JSON records into ECI & Geodetic states."""

from datetime import datetime, timezone
import math
import numpy as np
from sgp4.api import Satrec, jday
from sgp4 import omm

from app.models import SatelliteState

EARTH_RADIUS_KM = 6378.137


def _gmst_rad(jd_ut1: float) -> float:
    """Compute Greenwich Mean Sidereal Time (radians) from Julian Date to rotate ECI -> ECEF."""
    t_ut1 = (jd_ut1 - 2451545.0) / 36525.0
    gmst_sec = (
        67310.54841
        + (876600.0 * 3600.0 + 8640184.812866) * t_ut1
        + 0.093104 * (t_ut1 ** 2)
        - 6.2e-6 * (t_ut1 ** 3)
    )
    return math.radians((gmst_sec % 86400.0) / 240.0)


def propagate_omm_records(records: list[dict], target_dt: datetime | None = None) -> list[SatelliteState]:
    """Propagate a batch of OMM dictionaries to `target_dt` (defaults to current UTC time)."""
    dt = target_dt or datetime.now(timezone.utc)
    jd, fr = jday(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second + dt.microsecond * 1e-6)
    theta_gmst = _gmst_rad(jd + fr)

    results: list[SatelliteState] = []
    for rec in records:
        try:
            sat = Satrec()
            omm.initialize(sat, rec)
            err, r_eci, v_eci = sat.sgp4(jd, fr)
            if err != 0:
                continue  # Skip decayed or invalid element sets

            x, y, z = r_eci
            # Rotate TEME/ECI position into Earth-Fixed (ECEF) frame for map plotting
            x_ecef = x * math.cos(theta_gmst) + y * math.sin(theta_gmst)
            y_ecef = -x * math.sin(theta_gmst) + y * math.cos(theta_gmst)

            lon_deg = math.degrees(math.atan2(y_ecef, x_ecef))
            hyp = math.hypot(x_ecef, y_ecef)
            lat_deg = math.degrees(math.atan2(z, hyp))
            alt_km = math.sqrt(x * x + y * y + z * z) - EARTH_RADIUS_KM
            speed_kms = float(np.linalg.norm(v_eci))

            name = str(rec.get("OBJECT_NAME", "UNKNOWN"))
            obj_type = "DEBRIS" if "DEB" in name else ("ROCKET BODY" if "R/B" in name else "PAYLOAD")

            results.append(
                SatelliteState(
                    norad_cat_id=int(rec.get("NORAD_CAT_ID", 0)),
                    object_name=name,
                    object_type=obj_type,
                    epoch=str(rec.get("EPOCH", "")),
                    lat_deg=round(lat_deg, 4),
                    lon_deg=round(lon_deg, 4),
                    alt_km=round(alt_km, 2),
                    eci_x_km=round(x, 3),
                    eci_y_km=round(y, 3),
                    eci_z_km=round(z, 3),
                    vel_kms=round(speed_kms, 3),
                )
            )
        except Exception:
            continue

    return results
