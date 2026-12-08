"""Unified Closed-Loop Live State Synchronization Service.

Keeps SQLite database state, in-memory route caches, and semantic AI caches
synchronized across the full operational lifecycle:
1. Citizen report + Operator `VERIFY_AND_CREATE_INCIDENT` -> creates/updates
   `Incident` + `SensorTelemetry`, surfacing alerts across Live Map, Priority Queue,
   Public Advisories, and AI Copilot.
2. Pump dewatering / condition simulation / Incident resolution -> updates
   `SensorTelemetry`, resolves active `Incident`s and `PublicReport` road blocks,
   turning Live Map green (`Normal`), Public Advisories `Open`, and Copilot clear.
"""

from __future__ import annotations

import logging
import time
from typing import Any

from sqlalchemy.orm import Session

from backend.app.models import (
    CriticalInfrastructure,
    Incident,
    Location,
    PublicReport,
    SensorTelemetry,
)

logger = logging.getLogger(__name__)


def _classify_surface_depth(depth_cm: float, has_critical_infra: bool) -> dict[str, Any]:
    """Map surface flood depth (cm) to severity, road passability, and MCDA priority."""
    d = max(0.0, round(float(depth_cm), 2))
    if d < 4.5:
        return {
            "depth_cm": d,
            "severity": "Normal",
            "passability": "Open",
            "priority_class": "P4",
            "priority_score": 10.0,
            "pump_required": False,
            "lifecycle_state": "Resolved",
        }
    if d < 10.0:
        return {
            "depth_cm": d,
            "severity": "Watch",
            "passability": "Caution",
            "priority_class": "P3",
            "priority_score": 38.0,
            "pump_required": False,
            "lifecycle_state": "Multi-source Confirmed",
        }
    if d < 25.0:
        return {
            "depth_cm": d,
            "severity": "Waterlogged",
            "passability": "Restricted",
            "priority_class": "P1" if has_critical_infra else "P2",
            "priority_score": 82.0 if has_critical_infra else 68.0,
            "pump_required": True,
            "lifecycle_state": "Prioritized",
        }
    return {
        "depth_cm": d,
        "severity": "Severe",
        "passability": "Closed",
        "priority_class": "P1",
        "priority_score": 95.0 if has_critical_infra else 88.0,
        "pump_required": True,
        "lifecycle_state": "Prioritized",
    }


def _default_depth_for_severity(severity: str, road_blocked: bool) -> tuple[str, float]:
    """Normalize severity label and derive a representative water depth (cm)."""
    sev = (severity or "Waterlogged").strip().capitalize()
    mapping = {
        "Severe": ("Severe", 32.5),
        "Waterlogged": ("Waterlogged", 19.5),
        "Watch": ("Watch", 8.5),
        "Normal": ("Waterlogged", 18.0) if road_blocked else ("Normal", 1.8),
    }
    return mapping.get(sev, ("Severe" if road_blocked else "Waterlogged", 28.0 if road_blocked else 18.5))


class LiveStateSyncService:
    """Single source of truth sync for citizen triage, pump dewatering, and caches."""

    @staticmethod
    def invalidate_live_caches() -> None:
        """Clear all short-TTL API, sensor, and Copilot caches after DB state mutations."""
        try:
            from backend.app.api.v1 import routes_incidents, routes_operator, routes_public, routes_pumps

            routes_incidents._incidents_cache.clear()
            routes_operator._notifs_cache.clear()
            routes_pumps._pumps_list_cache.clear()
            routes_public._advisories_cache["data"] = []
            routes_public._advisories_cache["timestamp"] = 0.0
        except Exception as exc:
            logger.debug("Route cache invalidation partial skip: %s", exc)

        try:
            from backend.app.services.weather_and_forecast_service import _LATEST_DEPTH_CACHE

            _LATEST_DEPTH_CACHE["timestamp"] = 0.0
            _LATEST_DEPTH_CACHE["depths"] = {}
        except Exception as exc:
            logger.debug("Depth cache invalidation skipped: %s", exc)

        try:
            from backend.app.services.copilot_token_optimizer import SemanticQueryCache

            SemanticQueryCache._cache.clear()
        except Exception as exc:
            logger.debug("Copilot semantic cache invalidation skipped: %s", exc)

    @classmethod
    def _append_sensor_reading(
        cls,
        db: Session,
        location_id: str,
        water_level_cm: float,
        event_id: str,
    ) -> None:
        """Append a fresh WLS telemetry point so Copilot and pump readers pick up new depth."""
        now_ts = time.strftime("%Y-%m-%d %H:%M:%S+06:00")
        loc_num = location_id.split("_")[-1] if "_" in location_id else "001"
        reading = SensorTelemetry(
            timestamp=now_ts,
            event_id=event_id,
            split="live",
            location_id=location_id,
            sensor_id=f"WLS_{loc_num}",
            water_level_cm=round(max(0.0, float(water_level_cm)), 2),
            rainfall_mm_5min=3.2 if water_level_cm >= 10.0 else 0.0,
            battery_percent=94.0,
            signal_quality_percent=96.0,
            data_freshness_seconds=5,
            sensor_status="ACTIVE",
            anomaly_type="NONE",
            missing_flag=False,
            synthetic_data=True,
        )
        db.add(reading)

    @classmethod
    def sync_incident_from_verified_report(
        cls,
        db: Session,
        rep: PublicReport,
        loc: Location | None,
        actor_name: str,
        severity: str,
        debris_detected: bool,
    ) -> Incident:
        """Create a verified Incident + Telemetry point so Map, Queue, and Copilot update."""
        norm_sev, depth_cm = _default_depth_for_severity(severity, bool(rep.road_blocked))
        infra = (
            db.query(CriticalInfrastructure)
            .filter(CriticalInfrastructure.location_id == rep.location_id)
            .first()
        )
        metrics = _classify_surface_depth(depth_cm, has_critical_infra=infra is not None)
        # Preserve explicit Severe/Waterlogged classification when chosen by operator
        metrics["severity"] = norm_sev
        if norm_sev == "Severe":
            metrics["passability"] = "Closed"
            metrics["priority_class"] = "P1"
            metrics["priority_score"] = max(metrics["priority_score"], 95.0 if infra else 88.0)
            metrics["pump_required"] = True

        now_ts = time.strftime("%Y-%m-%d %H:%M:%S+06:00")
        inc_id = f"INC_CIT_{int(time.time() * 1000) % 10000000:07d}"

        inc = Incident(
            incident_id=inc_id,
            event_id=f"EVT_{rep.report_id}",
            split="live",
            location_id=rep.location_id,
            start_timestamp=now_ts,
            end_timestamp=now_ts,
            duration_minutes=15,
            max_water_depth_cm=metrics["depth_cm"],
            max_severity=metrics["severity"],
            max_rise_rate_cm_5min=2.4 if metrics["depth_cm"] >= 15.0 else 0.8,
            road_passability_at_peak=metrics["passability"],
            debris_observed=bool(debris_detected or rep.debris_mentioned),
            minimum_destination_capacity_percent=35.0,
            pump_required=metrics["pump_required"],
            pump_available=bool(loc.pump_available) if loc else False,
            infrastructure_id=infra.infrastructure_id if infra else None,
            infrastructure_type=infra.infrastructure_type if infra else None,
            priority_score=metrics["priority_score"],
            priority_class=metrics["priority_class"],
            verification_method=f"Citizen + Operator Verified ({actor_name})",
            lifecycle_state=metrics["lifecycle_state"],
            synthetic_data=True,
        )
        db.add(inc)
        rep.incident_id = inc_id

        cls._append_sensor_reading(db, rep.location_id, metrics["depth_cm"], event_id=f"EVT_{rep.report_id}")

        # Refresh any cached runtime pump depth for this zone
        try:
            from backend.app.api.v1.routes_pumps import RUNTIME_PUMP_STATES

            for st in RUNTIME_PUMP_STATES.values():
                if st.get("location_id") == rep.location_id:
                    st["source_water_depth_cm"] = round(metrics["depth_cm"] + 12.0, 1)
                    st["is_simulated_override"] = False
        except Exception as exc:
            logger.debug("Pump runtime sync skipped: %s", exc)

        return inc

    @classmethod
    def sync_dewatering_progress_for_location(
        cls,
        db: Session,
        location_id: str,
        reported_depth_cm: float,
        pump_id: str,
        actor: str,
        is_completed: bool = False,
    ) -> dict[str, Any]:
        """Synchronize dewatering completion or depth change into Incidents, Telemetry & Advisories."""
        if not location_id or location_id == "UNKNOWN":
            return {"updated_incidents": 0, "new_severity": "Normal"}

        # Dewatering sump states <= 12.0 cm represent drained surface road (< 4.0 cm)
        surface_depth = min(float(reported_depth_cm), 3.2) if (is_completed or reported_depth_cm <= 12.0) else float(reported_depth_cm)
        if is_completed:
            surface_depth = min(surface_depth, 2.5)

        infra = (
            db.query(CriticalInfrastructure)
            .filter(CriticalInfrastructure.location_id == location_id)
            .first()
        )
        metrics = _classify_surface_depth(surface_depth, has_critical_infra=infra is not None)
        now_ts = time.strftime("%Y-%m-%d %H:%M:%S+06:00")

        cls._append_sensor_reading(db, location_id, metrics["depth_cm"], event_id=f"EVT_PUMP_{pump_id}")

        loc_incidents = (
            db.query(Incident)
            .filter(Incident.location_id == location_id)
            .order_by(Incident.start_timestamp.desc(), Incident.incident_id.desc())
            .all()
        )

        updated_count = 0
        if metrics["severity"] == "Normal":
            # Clear all non-Normal incidents for this drained zone so Map, Priority Queue & Copilot turn green
            for inc in loc_incidents:
                if inc.max_severity != "Normal" or inc.lifecycle_state not in {"Resolved", "Audited"}:
                    inc.max_water_depth_cm = metrics["depth_cm"]
                    inc.max_severity = "Normal"
                    inc.road_passability_at_peak = "Open"
                    inc.priority_score = 10.0
                    inc.priority_class = "P4"
                    inc.pump_required = False
                    inc.lifecycle_state = "Resolved"
                    inc.end_timestamp = now_ts
                    updated_count += 1

            # Also clear verified citizen road blocks in this drained zone so Road Advisories turn Open
            active_blocks = (
                db.query(PublicReport)
                .filter(PublicReport.location_id == location_id, PublicReport.road_blocked.is_(True))
                .all()
            )
            for rep in active_blocks:
                rep.road_blocked = False
                if rep.triage_status in {"VERIFIED", "PENDING_OPERATOR_REVIEW"}:
                    rep.triage_status = "RESOLVED_DEWATERED"
        else:
            if loc_incidents:
                latest = loc_incidents[0]
                latest.max_water_depth_cm = metrics["depth_cm"]
                latest.max_severity = metrics["severity"]
                latest.road_passability_at_peak = metrics["passability"]
                latest.priority_score = metrics["priority_score"]
                latest.priority_class = metrics["priority_class"]
                latest.pump_required = metrics["pump_required"]
                latest.end_timestamp = now_ts
                updated_count = 1
            else:
                loc = db.query(Location).filter(Location.location_id == location_id).first()
                new_inc = Incident(
                    incident_id=f"INC_SIM_{int(time.time() * 1000) % 10000000:07d}",
                    event_id=f"EVT_SIM_{pump_id}",
                    split="live",
                    location_id=location_id,
                    start_timestamp=now_ts,
                    end_timestamp=now_ts,
                    duration_minutes=5,
                    max_water_depth_cm=metrics["depth_cm"],
                    max_severity=metrics["severity"],
                    max_rise_rate_cm_5min=1.5,
                    road_passability_at_peak=metrics["passability"],
                    debris_observed=False,
                    minimum_destination_capacity_percent=40.0,
                    pump_required=metrics["pump_required"],
                    pump_available=bool(loc.pump_available) if loc else True,
                    infrastructure_id=infra.infrastructure_id if infra else None,
                    infrastructure_type=infra.infrastructure_type if infra else None,
                    priority_score=metrics["priority_score"],
                    priority_class=metrics["priority_class"],
                    verification_method=f"Telemetry Simulation ({actor})",
                    lifecycle_state=metrics["lifecycle_state"],
                    synthetic_data=True,
                )
                db.add(new_inc)
                updated_count = 1

        return {
            "location_id": location_id,
            "surface_depth_cm": metrics["depth_cm"],
            "new_severity": metrics["severity"],
            "updated_incidents": updated_count,
        }
