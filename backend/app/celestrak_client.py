"""Multi-group CelesTrak GP JSON client with 2-hour TTL disk cache and offline fallback."""

import json
import time
from pathlib import Path
import httpx

CACHE_DIR = Path(__file__).resolve().parent.parent / "cache"
CACHE_TTL_SECONDS = 7200  # 2 hours — strictly complies with CelesTrak GP update cadence

ALLOWED_GROUPS = {
    "cosmos-1408-debris",
    "fengyun-1c-debris",
    "iridium-33-debris",
    "cosmos-2251-debris",
    "last-30-days",
    "active",
}

FALLBACK_OMM_RECORDS = [
    {
        "OBJECT_NAME": "COSMOS 1408 DEB",
        "OBJECT_ID": "1982-092A",
        "EPOCH": "2026-12-14T02:00:00.000000",
        "MEAN_MOTION": 15.0581201,
        "ECCENTRICITY": 0.00214,
        "INCLINATION": 82.561,
        "RA_OF_ASC_NODE": 112.45,
        "ARG_OF_PERICENTER": 45.12,
        "MEAN_ANOMALY": 210.88,
        "EPHEMERIS_TYPE": 0,
        "CLASSIFICATION_TYPE": "U",
        "NORAD_CAT_ID": 49863,
        "ELEMENT_SET_NO": 999,
        "REV_AT_EPOCH": 24102,
        "BSTAR": 0.00018,
        "MEAN_MOTION_DOT": 0.000012,
        "MEAN_MOTION_DDOT": 0.0,
    },
    {
        "OBJECT_NAME": "FENGYUN 1C DEB",
        "OBJECT_ID": "1999-025A",
        "EPOCH": "2026-12-14T02:00:00.000000",
        "MEAN_MOTION": 14.312045,
        "ECCENTRICITY": 0.00481,
        "INCLINATION": 98.642,
        "RA_OF_ASC_NODE": 284.10,
        "ARG_OF_PERICENTER": 130.40,
        "MEAN_ANOMALY": 95.20,
        "EPHEMERIS_TYPE": 0,
        "CLASSIFICATION_TYPE": "U",
        "NORAD_CAT_ID": 30774,
        "ELEMENT_SET_NO": 999,
        "REV_AT_EPOCH": 89120,
        "BSTAR": 0.00024,
        "MEAN_MOTION_DOT": 0.000008,
        "MEAN_MOTION_DDOT": 0.0,
    },
]


async def fetch_gp_group(group: str = "cosmos-1408-debris", limit: int = 80) -> list[dict]:
    """Fetch OMM JSON records from CelesTrak or serve from the 2-hour local cache."""
    safe_group = group if group in ALLOWED_GROUPS else "cosmos-1408-debris"
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / f"{safe_group}.json"

    if cache_file.exists():
        age = time.time() - cache_file.stat().st_mtime
        if age < CACHE_TTL_SECONDS:
            data = json.loads(cache_file.read_text(encoding="utf-8"))
            return data[:limit]

    url = f"https://celestrak.org/NORAD/elements/gp.php?GROUP={safe_group}&FORMAT=json"
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers={"User-Agent": "HEL-OPS-Systems-Sim/2.1"})
            resp.raise_for_status()
            records = resp.json()
            if isinstance(records, list) and len(records) > 0:
                cache_file.write_text(json.dumps(records), encoding="utf-8")
                return records[:limit]
    except Exception:
        if cache_file.exists():
            return json.loads(cache_file.read_text(encoding="utf-8"))[:limit]

    return FALLBACK_OMM_RECORDS[:limit]
