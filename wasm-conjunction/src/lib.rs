//! High-speed 3D orbital conjunction screener compiled to WebAssembly.
//! Computes miss distances and Foster/Chan isotropic collision probability (Pc)
//! between a launched payload state vector and a catalog of debris objects.

use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

#[derive(Deserialize)]
pub struct DebrisPoint {
    pub norad_cat_id: u32,
    pub object_name: String,
    pub eci_x_km: f64,
    pub eci_y_km: f64,
    pub eci_z_km: f64,
    pub vel_kms: f64,
}

#[derive(Serialize)]
pub struct ConjunctionAlert {
    pub norad_cat_id: u32,
    pub object_name: String,
    pub miss_distance_km: f64,
    pub collision_probability: f64,
    pub severity: String,
}

/// Screens a payload ECI position [x, y, z] (km) against an array of debris objects.
/// Returns all objects within `threshold_km` sorted by closest approach.
#[wasm_bindgen]
pub fn screen_conjunctions(
    payload_x: f64,
    payload_y: f64,
    payload_z: f64,
    debris_js: JsValue,
    threshold_km: f64,
) -> Result<JsValue, JsValue> {
    let debris_list: Vec<DebrisPoint> = serde_wasm_bindgen::from_value(debris_js)
        .map_err(|e| JsValue::from_str(&format!("Invalid debris payload: {}", e)))?;

    // Combined hard-body radius (payload + debris ~ 10 m = 0.01 km) and 1-sigma covariance (0.5 km)
    let hard_body_radius_km: f64 = 0.01;
    let sigma_pos_km: f64 = 0.5;
    let two_sigma_sq: f64 = 2.0 * sigma_pos_km * sigma_pos_km;

    let mut alerts: Vec<ConjunctionAlert> = Vec::new();

    for obj in debris_list {
        let dx = obj.eci_x_km - payload_x;
        let dy = obj.eci_y_km - payload_y;
        let dz = obj.eci_z_km - payload_z;
        let dist_km = (dx * dx + dy * dy + dz * dz).sqrt();

        if dist_km <= threshold_km {
            // Isotropic 2D Gaussian approximation of Collision Probability (Pc)
            let pc = ((hard_body_radius_km * hard_body_radius_km) / two_sigma_sq)
                * (-(dist_km * dist_km) / two_sigma_sq).exp();

            let severity = if pc >= 1e-4 || dist_km < 5.0 {
                "RED-MANEUVER"
            } else if pc >= 1e-6 || dist_km < 25.0 {
                "AMBER-WATCH"
            } else {
                "GREEN-NOMINAL"
            };

            alerts.push(ConjunctionAlert {
                norad_cat_id: obj.norad_cat_id,
                object_name: obj.object_name,
                miss_distance_km: (dist_km * 100.0).round() / 100.0,
                collision_probability: pc,
                severity: severity.to_string(),
            });
        }
    }

    alerts.sort_by(|a, b| a.miss_distance_km.partial_cmp(&b.miss_distance_km).unwrap());
    serde_wasm_bindgen::to_value(&alerts).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[cfg(test)]
mod tests {
    #[test]
    fn verify_chan_pc_threshold_math() {
        let hbr_km: f64 = 0.01;
        let sigma_km: f64 = 0.5;
        let two_sigma_sq = 2.0 * sigma_km * sigma_km;

        // Close approach at 0.2 km must exceed 1e-4 maneuver threshold
        let pc_close = ((hbr_km * hbr_km) / two_sigma_sq) * (-(0.2_f64 * 0.2_f64) / two_sigma_sq).exp();
        assert!(pc_close > 1e-4, "Expected Pc > 1e-4 for 200 m miss distance");

        // Safe separation at 25 km must remain well below 1e-6
        let pc_safe = ((hbr_km * hbr_km) / two_sigma_sq) * (-(25.0_f64 * 25.0_f64) / two_sigma_sq).exp();
        assert!(pc_safe < 1e-6, "Expected Pc < 1e-6 for 25 km miss distance");
    }
}
