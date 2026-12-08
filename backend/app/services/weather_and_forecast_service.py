"""Live Dhaka Weather Integration & Predictive What-If Monsoon Impact Forecaster.

Optimized for sub-50ms forecast computation and non-blocking weather caching:
1. Open-Meteo real-time Dhaka weather with 10m TTL cache + 2.0s tight timeout.
2. Single batched SensorTelemetry latest-depth cache (eliminates 50x queries on 432k rows).
3. What-If Rainfall Impact Simulator powered by trained HistGradientBoosting.
"""

from __future__ import annotations

import logging
import re
import time
from typing import Any

import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.models.operations import DebrisCleanupTask
from backend.app.models.spatial import CriticalInfrastructure, Location
from backend.app.models.telemetry import SensorTelemetry
from backend.app.services.ml_inference_service import MLInferenceService

logger = logging.getLogger(__name__)

DHAKA_LAT = 23.7808
DHAKA_LON = 90.3842

_WEATHER_CACHE: dict[str, Any] = {"timestamp": 0.0, "data": None}
_WEATHER_TTL_SECONDS = 600.0

_LATEST_DEPTH_CACHE: dict[str, Any] = {"timestamp": 0.0, "depths": {}}
_DEPTH_CACHE_TTL_SECONDS = 15.0


def _wmo_weather_label(code: int) -> tuple[str, str]:
    if code == 0:
        return ("Clear sky", "পরিষ্কার আকাশ")
    if code in {1, 2, 3}:
        return ("Partly cloudy", "আংশিক মেঘলা")
    if code in {45, 48}:
        return ("Foggy / haze", "কুয়াশা")
    if code in {51, 53, 55, 61, 80}:
        return ("Light-to-moderate rain", "হালকা থেকে মাঝারি বৃষ্টি")
    if code in {63, 65, 81, 82}:
        return ("Heavy monsoon rainfall", "ভারী বৃষ্টিপাত")
    if code in {95, 96, 99}:
        return ("Thunderstorm & squall", "বজ্রসহ ভারী বৃষ্টি")
    return ("Cloudy humid conditions", "মেঘলা ও আর্দ্র আবহাওয়া")


def get_batched_latest_depths(db: Session) -> dict[str, tuple[float, float]]:
    """Fetch latest (water_level_cm, rainfall_mm_5min) for all 50 locations in 1 indexed query + 15s cache."""
    now = time.time()
    if _LATEST_DEPTH_CACHE["depths"] and (now - _LATEST_DEPTH_CACHE["timestamp"] < _DEPTH_CACHE_TTL_SECONDS):
        return _LATEST_DEPTH_CACHE["depths"]

    subq = (
        db.query(
            SensorTelemetry.location_id,
            func.max(SensorTelemetry.id).label("max_id"),
        )
        .group_by(SensorTelemetry.location_id)
        .subquery()
    )
    rows = (
        db.query(
            SensorTelemetry.location_id,
            SensorTelemetry.water_level_cm,
            SensorTelemetry.rainfall_mm_5min,
        )
        .join(subq, SensorTelemetry.id == subq.c.max_id)
        .all()
    )
    depth_map = {
        loc_id: (float(wl) if wl is not None else 1.5, float(rf or 0.0))
        for loc_id, wl, rf in rows
    }
    _LATEST_DEPTH_CACHE["timestamp"] = now
    _LATEST_DEPTH_CACHE["depths"] = depth_map
    return depth_map


class WeatherAndForecastService:
    """Combines live Dhaka meteorology with fast batched ML flood risk forecasting."""

    @classmethod
    def get_live_dhaka_weather(cls) -> dict[str, Any]:
        """Fetch live Dhaka weather (10m cache; tight 2.0s timeout on cache miss)."""
        now = time.time()
        if _WEATHER_CACHE["data"] is not None and (now - _WEATHER_CACHE["timestamp"] < _WEATHER_TTL_SECONDS):
            cached = dict(_WEATHER_CACHE["data"])
            cached["cached"] = True
            return cached

        url = (
            f"https://api.open-meteo.com/v1/forecast"
            f"?latitude={DHAKA_LAT}&longitude={DHAKA_LON}"
            f"&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m"
            f"&hourly=precipitation,precipitation_probability"
            f"&forecast_days=1&timezone=Asia%2FDhaka"
        )
        try:
            with httpx.Client(timeout=2.0) as client:
                resp = client.get(url)
                if resp.status_code == 200:
                    raw = resp.json()
                    cur = raw.get("current", {})
                    hourly = raw.get("hourly", {})
                    precips = hourly.get("precipitation") or []
                    probs = hourly.get("precipitation_probability") or []
                    next_6h_mm = round(float(sum(float(x or 0.0) for x in precips[:6])), 1)
                    max_prob = int(max((int(x or 0) for x in probs[:6]), default=0))
                    w_code = int(cur.get("weather_code", 0) or 0)
                    cond_en, cond_bn = _wmo_weather_label(w_code)
                    result = {
                        "live_weather_available": True,
                        "source": "Open-Meteo Live Dhaka Weather",
                        "location": "Dhaka (23.78°N, 90.38°E)",
                        "temperature_c": round(float(cur.get("temperature_2m", 28.0) or 28.0), 1),
                        "humidity_percent": int(cur.get("relative_humidity_2m", 75) or 75),
                        "current_precipitation_mm_h": round(float(cur.get("precipitation", 0.0) or 0.0), 2),
                        "wind_speed_kmh": round(float(cur.get("wind_speed_10m", 8.0) or 8.0), 1),
                        "next_6h_rainfall_mm": next_6h_mm,
                        "rain_probability_pct": max_prob,
                        "condition_en": cond_en,
                        "condition_bn": cond_bn,
                        "fetched_at": cur.get("time") or time.strftime("%Y-%m-%dT%H:%M+06:00"),
                        "cached": False,
                    }
                    _WEATHER_CACHE["timestamp"] = now
                    _WEATHER_CACHE["data"] = result
                    return result
        except Exception as exc:
            logger.info("Open-Meteo live weather fetch skipped (%s); using baseline.", exc)

        fallback = {
            "live_weather_available": False,
            "source": "Offline Seasonal Baseline (Live feed unreachable)",
            "location": "Dhaka (23.78°N, 90.38°E)",
            "temperature_c": 29.0,
            "humidity_percent": 78,
            "current_precipitation_mm_h": 0.0,
            "wind_speed_kmh": 7.5,
            "next_6h_rainfall_mm": 0.0,
            "rain_probability_pct": 20,
            "condition_en": "Baseline monitoring (live weather offline)",
            "condition_bn": "বেসলাইন পর্যবেক্ষণ (লাইভ আবহাওয়া সংযোগ বিচ্ছিন্ন)",
            "fetched_at": time.strftime("%Y-%m-%dT%H:%M+06:00"),
            "cached": False,
        }
        # Briefly cache offline fallback for 60s so UI doesn't stall repeatedly when offline
        _WEATHER_CACHE["timestamp"] = now - (_WEATHER_TTL_SECONDS - 60.0)
        _WEATHER_CACHE["data"] = fallback
        return fallback

    @classmethod
    def predict_rainfall_impact(
        cls,
        db: Session,
        rainfall_mm_per_hour: float,
        duration_hours: float = 1.0,
        location_query: str = "",
        sanitize_public: bool = False,
    ) -> dict[str, Any]:
        """Run fast What-If rainfall simulation across Dhaka hotspots using batched DB + HistGradientBoosting."""
        rain_h = max(0.0, min(150.0, float(rainfall_mm_per_hour)))
        dur_h = max(0.25, min(6.0, float(duration_hours)))
        rain_5min = round(rain_h / 12.0, 2)

        locations = db.query(Location).order_by(Location.location_id).all()
        infras = db.query(CriticalInfrastructure).all()
        hosp_locs = {i.location_id for i in infras if i.infrastructure_type == "hospital"}
        depth_map = get_batched_latest_depths(db)

        q_low = (location_query or "").strip().lower()
        selected_locs = locations
        if q_low:
            tokens = [t for t in re.findall(r"[\w\-]+", q_low) if len(t) >= 3]
            filtered = [
                loc
                for loc in locations
                if q_low in loc.location_id.lower()
                or q_low in loc.zone_name.lower()
                or any(t in loc.zone_name.lower() or t in loc.location_id.lower() for t in tokens)
            ]
            if filtered:
                selected_locs = filtered

        ml_svc = MLInferenceService.get_instance()
        projections: list[dict[str, Any]] = []

        for loc in selected_locs:
            current_depth, _ = depth_map.get(loc.location_id, (1.5, 0.0))

            effective_drain = max(0.5, float(loc.drainage_capacity_mm_5min) * (1.0 - min(0.8, float(loc.base_blockage_ratio))))
            inflow_mm_5min = rain_5min * float(loc.runoff_coefficient) * float(loc.impervious_ratio)
            net_surplus_mm_5min = max(0.0, inflow_mm_5min - effective_drain * 0.65)
            added_cm = (net_surplus_mm_5min / 10.0) * (dur_h * 12.0) * (0.45 + 0.30 * float(loc.ponding_factor))
            projected_depth = min(75.0, round(max(current_depth * 0.85, current_depth + added_cm), 1))

            ml_pred = ml_svc.predict_severity(
                {
                    "water_level_cm": projected_depth,
                    "rainfall_mm_5min": rain_5min,
                    "battery_percent": 94.0,
                    "signal_quality_percent": 90.0,
                    "data_freshness_seconds": 5.0,
                    "elevation_m": loc.elevation_m,
                    "slope_percent": loc.slope_percent,
                    "impervious_ratio": loc.impervious_ratio,
                    "runoff_coefficient": loc.runoff_coefficient,
                    "drainage_capacity_mm_5min": loc.drainage_capacity_mm_5min,
                    "base_blockage_ratio": loc.base_blockage_ratio,
                    "ponding_factor": loc.ponding_factor,
                }
            )
            pred_sev = ml_pred["predicted_severity"]
            pump_prefix = "PUMP" if loc.pump_available else "M-PUMP"
            loc_num = int(loc.location_id.split("_")[1]) if "_" in loc.location_id else 1

            item: dict[str, Any] = {
                "location_id": loc.location_id,
                "zone_name": loc.zone_name,
                "current_depth_cm": round(current_depth, 1),
                "projected_depth_cm": projected_depth,
                "depth_delta_cm": round(projected_depth - current_depth, 1),
                "predicted_severity": pred_sev,
                "ml_confidence_percent": ml_pred["confidence_percent"],
                "hospital_corridor": loc.location_id in hosp_locs,
            }
            if not sanitize_public:
                item["recommended_pump_id"] = f"{pump_prefix}_{loc_num:03d}"
                item["pre_stage_action"] = (
                    "PRE_STAGE_PUMP_AND_CREW"
                    if pred_sev in {"Severe", "Waterlogged"}
                    else ("WATCH_READINESS" if pred_sev == "Watch" else "NORMAL")
                )
            projections.append(item)

        sev_rank = {"Severe": 3, "Waterlogged": 2, "Watch": 1, "Normal": 0}
        projections.sort(
            key=lambda x: (sev_rank.get(x["predicted_severity"], 0), x["projected_depth_cm"]),
            reverse=True,
        )

        return {
            "simulation_benchmark": True,
            "scenario": {
                "rainfall_mm_per_hour": rain_h,
                "duration_hours": dur_h,
                "rainfall_mm_5min_equivalent": rain_5min,
            },
            "summary": {
                "zones_evaluated": len(projections),
                "projected_severe_count": sum(1 for p in projections if p["predicted_severity"] == "Severe"),
                "projected_waterlogged_count": sum(1 for p in projections if p["predicted_severity"] == "Waterlogged"),
                "projected_watch_count": sum(1 for p in projections if p["predicted_severity"] == "Watch"),
            },
            "top_at_risk_zones": projections[:8],
        }

    @classmethod
    def get_preventive_readiness(cls, db: Session) -> list[dict[str, Any]]:
        """Rank zones needing preventive drain clearance BEFORE heavy monsoon rainfall arrives."""
        locations = db.query(Location).all()
        open_tasks = (
            db.query(DebrisCleanupTask)
            .filter(DebrisCleanupTask.status.in_(["PENDING_DISPATCH", "CREW_ASSIGNED"]))
            .all()
        )
        task_by_loc = {t.location_id: t for t in open_tasks}

        ranked: list[dict[str, Any]] = []
        for loc in locations:
            has_task = loc.location_id in task_by_loc
            risk_score = round(
                min(
                    100.0,
                    loc.base_blockage_ratio * 55.0
                    + max(0.0, (4.0 - loc.drainage_capacity_mm_5min) * 8.0)
                    + (loc.ponding_factor * 12.0)
                    + (15.0 if has_task else 0.0),
                ),
                1,
            )
            ranked.append(
                {
                    "location_id": loc.location_id,
                    "zone_name": loc.zone_name,
                    "preventive_risk_score": risk_score,
                    "base_blockage_percent": round(loc.base_blockage_ratio * 100.0, 1),
                    "drainage_capacity_mm_5min": round(loc.drainage_capacity_mm_5min, 2),
                    "open_debris_task": task_by_loc[loc.location_id].task_id if has_task else None,
                }
            )

        ranked.sort(key=lambda r: r["preventive_risk_score"], reverse=True)
        return ranked[:6]
