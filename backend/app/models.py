"""Pydantic data models for Orbital Mean-Elements Messages (OMM) and propagated states."""

from pydantic import BaseModel, Field


class SatelliteState(BaseModel):
    """Propagated position and velocity of a cataloged space object at a target timestamp."""
    norad_cat_id: int = Field(..., description="NORAD Catalog Number (supports 6-digit IDs)")
    object_name: str = Field(..., description="Official catalog name (e.g., COSMOS 1408 DEB)")
    object_type: str = Field(..., description="DEBRIS, ROCKET BODY, or PAYLOAD")
    epoch: str = Field(..., description="Orbital element epoch in UTC ISO-8601 format")
    lat_deg: float = Field(..., description="Geodetic sub-satellite latitude in degrees")
    lon_deg: float = Field(..., description="Geodetic sub-satellite longitude in degrees")
    alt_km: float = Field(..., description="Altitude above WGS84 sphere in kilometers")
    eci_x_km: float = Field(..., description="TEME/ECI X coordinate in km (used by WASM screener)")
    eci_y_km: float = Field(..., description="TEME/ECI Y coordinate in km (used by WASM screener)")
    eci_z_km: float = Field(..., description="TEME/ECI Z coordinate in km (used by WASM screener)")
    vel_kms: float = Field(..., description="Orbital speed magnitude in km/s")
