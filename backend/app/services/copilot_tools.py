"""Live DB-backed MCP & RAG Tool Implementations for Agentic Copilot."""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.app.models.audit import AuditLedger
from backend.app.models.incidents import Incident
from backend.app.models.operations import DebrisCleanupTask
from backend.app.models.spatial import CriticalInfrastructure, Location
from backend.app.models.telemetry import CameraObservation, SensorTelemetry
from backend.app.services.anomaly_detector import SensorAnomalyDetector
from backend.app.services.audit_service import AuditLedgerService
from backend.app.services.dewatering_asset_service import DewateringAssetService
from backend.app.services.ml_inference_service import MLInferenceService
from backend.app.services.pump_safety import PumpSafetyEngine
from backend.app.services.sensor_vision_fusion_service import SensorVisionFusionService
from backend.app.services.sop_rag_service import MunicipalSOPRagService
from backend.app.services.weather_and_forecast_service import (
    WeatherAndForecastService,
    get_batched_latest_depths,
)

ROLE_ALLOWED_TOOLS: dict[str, set[str]] = {
    "civic": {"get_dhaka_flood_hotspots", "retrieve_municipal_sop", "predict_rainfall_impact"},
    "analyst": {
        "get_dhaka_flood_hotspots",
        "evaluate_pump_safety_interlocks",
        "verify_tamper_evident_ledger",
        "retrieve_municipal_sop",
        "detect_sensor_vision_anomalies",
        "predict_rainfall_impact",
    },
    "operator": {
        "get_dhaka_flood_hotspots",
        "evaluate_pump_safety_interlocks",
        "verify_tamper_evident_ledger",
        "retrieve_municipal_sop",
        "detect_sensor_vision_anomalies",
        "predict_rainfall_impact",
    },
    "admin": {
        "get_dhaka_flood_hotspots",
        "evaluate_pump_safety_interlocks",
        "verify_tamper_evident_ledger",
        "retrieve_municipal_sop",
        "detect_sensor_vision_anomalies",
        "predict_rainfall_impact",
    },
}

BENGALI_BANGLISH_LOCATION_MAP: dict[str, str] = {
    "mirpur": "LOC_001", "মিরপুর": "LOC_001",
    "kazipara": "LOC_002", "কাজীপাড়া": "LOC_002", "কাজিপাড়া": "LOC_002",
    "shewrapara": "LOC_003", "শেওড়াপাড়া": "LOC_003",
    "kallyanpur": "LOC_004", "কল্যাণপুর": "LOC_004", "কল্যানপুর": "LOC_004",
    "shyamoli": "LOC_005", "শ্যামলী": "LOC_005",
    "asad gate": "LOC_006", "আসাদ গেট": "LOC_006",
    "mohammadpur": "LOC_007", "মোহাম্মদপুর": "LOC_007",
    "dhanmondi 27": "LOC_008", "dhanmondi": "LOC_008", "ধানমন্ডি": "LOC_008",
    "dhanmondi 32": "LOC_009", "ধানমন্ডি ৩২": "LOC_009",
    "kalabagan": "LOC_010", "কলাবাগান": "LOC_010",
    "green road": "LOC_011", "গ্রিন রোড": "LOC_011",
    "panthapath": "LOC_012", "পান্থপথ": "LOC_012",
    "karwan": "LOC_013", "কারওয়ান": "LOC_013",
    "farmgate": "LOC_014", "ফার্মগেট": "LOC_014",
    "bijoy sarani": "LOC_015", "বিজয় সরণি": "LOC_015",
    "jahangir gate": "LOC_016", "জাহাঙ্গীর গেট": "LOC_016",
    "wireless gate": "LOC_017", "ওয়্যারলেস": "LOC_017",
    "mohakhali": "LOC_018", "মহাখালী": "LOC_018",
    "banani": "LOC_019", "বনানী": "LOC_019",
    "gulshan 1": "LOC_020", "gulshan": "LOC_020", "গুলশান": "LOC_020",
    "gulshan 2": "LOC_021", "গুলশান ২": "LOC_021",
    "badda": "LOC_022", "বাড্ডা": "LOC_022",
    "rampura": "LOC_023", "রামপুরা": "LOC_023",
    "malibagh": "LOC_024", "মালিবাগ": "LOC_024",
    "shantinagar": "LOC_025", "শান্তিনগর": "LOC_025",
    "kakrail": "LOC_026", "কাকরাইল": "LOC_026",
    "moghbazar": "LOC_027", "মগবাজার": "LOC_027",
    "banglamotor": "LOC_028", "বাংলামোটর": "LOC_028",
    "shahbagh": "LOC_029", "শাহবাগ": "LOC_029",
    "nilkhet": "LOC_030", "নীলক্ষেত": "LOC_030",
    "azimpur": "LOC_031", "আজিমপুর": "LOC_031",
    "new market": "LOC_032", "নিউ মার্কেট": "LOC_032",
    "elephant road": "LOC_033", "এলিফ্যান্ট রোড": "LOC_033",
    "science lab": "LOC_034", "সায়েন্স ল্যাব": "LOC_034",
    "chawkbazar": "LOC_035", "চকবাজার": "LOC_035",
    "lalbagh": "LOC_036", "লালবাগ": "LOC_036",
    "nazimuddin": "LOC_037", "নাজিমুদ্দিন": "LOC_037",
    "sadarghat": "LOC_038", "সদরঘাট": "LOC_038",
    "motijheel": "LOC_039", "মতিঝিল": "LOC_039",
    "paltan": "LOC_040", "পল্টন": "LOC_040",
    "sayedabad": "LOC_041", "সায়েদাবাদ": "LOC_041",
    "jatrabari": "LOC_042", "যাত্রাবাড়ী": "LOC_042",
    "jurain": "LOC_043", "জুরাইন": "LOC_043",
    "postogola": "LOC_044", "পোস্তগোলা": "LOC_044",
    "kamrangirchar": "LOC_045", "কামরাঙ্গীরচর": "LOC_045",
    "hazaribagh": "LOC_046", "হাজারীবাগ": "LOC_046",
    "rayerbazar": "LOC_047", "রায়েরবাজার": "LOC_047",
    "gabtoli": "LOC_048", "গাবতলী": "LOC_048",
    "kuril": "LOC_049", "কুড়িল": "LOC_049",
    "uttara": "LOC_050", "উত্তরা": "LOC_050",
}

TOOL_METADATA: list[dict[str, Any]] = [
    {
        "name": "get_dhaka_flood_hotspots",
        "description": (
            "Query live Dhaka waterlogging hotspots, depths, ML severity & XAI drivers, "
            "and P1 hospital routes. Sanitizes internals for civic users."
        ),
        "allowed_roles": ["civic", "analyst", "operator", "admin"],
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "location_query": {"type": "STRING", "description": "Zone name, ID (LOC_014), or 'hospital'/'P1'."},
                "severity_filter": {"type": "STRING", "description": "all, Severe, Waterlogged, Watch, or Normal."},
            },
        },
    },
    {
        "name": "evaluate_pump_safety_interlocks",
        "description": "Evaluate all 12 hardware safety interlocks for a pump/location ID (advisory pre-check only).",
        "allowed_roles": ["analyst", "operator", "admin"],
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "pump_id": {"type": "STRING", "description": "Pump ID (M-PUMP_014, PUMP_001) or location/zone."},
            },
            "required": ["pump_id"],
        },
    },
    {
        "name": "verify_tamper_evident_ledger",
        "description": "Verify SHA-256 cryptographic hash-chain integrity across audit ledger blocks.",
        "allowed_roles": ["analyst", "operator", "admin"],
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "retrieve_municipal_sop",
        "description": "Retrieve relevant DNCC/DSCC/DWASA SOP directives via TF-IDF RAG.",
        "allowed_roles": ["civic", "analyst", "operator", "admin"],
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Query in English, Bangla, or Banglish."},
                "top_k": {"type": "INTEGER", "description": "Number of SOP chunks (1-5)."},
            },
            "required": ["query"],
        },
    },
    {
        "name": "detect_sensor_vision_anomalies",
        "description": "Run cross-modal Sensor-Vision Fusion and CCTV debris/blockage anomaly detection.",
        "allowed_roles": ["analyst", "operator", "admin"],
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "location_query": {"type": "STRING", "description": "Optional zone/ID filter or empty for fleet-wide."},
            },
        },
    },
    {
        "name": "predict_rainfall_impact",
        "description": "Run What-If monsoon storm forecast using HistGradientBoosting + runoff balance.",
        "allowed_roles": ["civic", "analyst", "operator", "admin"],
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "rainfall_mm_per_hour": {"type": "NUMBER", "description": "Rainfall intensity (mm/h)."},
                "duration_hours": {"type": "NUMBER", "description": "Duration in hours (default 1.0)."},
                "location_query": {"type": "STRING", "description": "Optional zone/ID filter."},
            },
            "required": ["rainfall_mm_per_hour"],
        },
    },
]


def _public_passability(depth_cm: float) -> str:
    if depth_cm >= 25.0:
        return "Closed"
    if depth_cm >= 10.0:
        return "Restricted"
    if depth_cm >= 2.0:
        return "Caution"
    return "Open"


def resolve_alias_query(query: str) -> str:
    q_low = (query or "").strip().lower()
    for alias, loc_id in BENGALI_BANGLISH_LOCATION_MAP.items():
        if alias in q_low:
            return loc_id
    return query


def tool_get_dhaka_flood_hotspots(
    db: Session,
    role: str,
    location_query: str = "",
    severity_filter: str = "all",
) -> dict[str, Any]:
    is_civic = role == "civic"
    resolved_q = resolve_alias_query(location_query)
    q_norm = resolved_q.strip().lower()
    raw_q_norm = (location_query or "").strip().lower()
    sev_norm = (severity_filter or "all").strip()

    locations = db.query(Location).order_by(Location.location_id).all()
    incidents = db.query(Incident).order_by(Incident.priority_score.desc()).all()
    infras = db.query(CriticalInfrastructure).all()

    infra_by_loc: dict[str, list[CriticalInfrastructure]] = {}
    for inf in infras:
        infra_by_loc.setdefault(inf.location_id, []).append(inf)

    top_inc_by_loc: dict[str, Incident] = {}
    for inc in incidents:
        if inc.location_id not in top_inc_by_loc:
            top_inc_by_loc[inc.location_id] = inc

    hospital_focus = any(
        k in raw_q_norm for k in ("hospital", "p1", "dmch", "bsmmu", "square", "suhrawardy", "medical", "হাসপাতাল", "hashpatal")
    )
    matched_locs: list[Location] = []
    for loc in locations:
        loc_infras = infra_by_loc.get(loc.location_id, [])
        inc = top_inc_by_loc.get(loc.location_id)
        if not q_norm:
            matched_locs.append(loc)
            continue
        if hospital_focus:
            if any(i.infrastructure_type == "hospital" for i in loc_infras) or (inc and inc.priority_class == "P1"):
                matched_locs.append(loc)
                continue
        haystack = " ".join([loc.location_id.lower(), loc.zone_name.lower(), *(i.name.lower() for i in loc_infras)])
        tokens = [tok for tok in re.findall(r"[\w\-]+", q_norm) if len(tok) >= 3]
        if q_norm in haystack or any(tok in haystack for tok in tokens):
            matched_locs.append(loc)

    if not matched_locs:
        matched_locs = locations

    matched_locs.sort(key=lambda loc: (float(top_inc_by_loc[loc.location_id].priority_score) if loc.location_id in top_inc_by_loc else 0.0), reverse=True)
    candidates = matched_locs[:12] if q_norm else matched_locs[:8]

    ml_svc = MLInferenceService.get_instance()
    depth_map = get_batched_latest_depths(db)
    results: list[dict[str, Any]] = []

    for loc in candidates:
        inc = top_inc_by_loc.get(loc.location_id)
        if loc.location_id in depth_map:
            depth_cm, rain_5m = depth_map[loc.location_id]
        else:
            depth_cm = float(inc.max_water_depth_cm) if inc else 2.5
            rain_5m = 0.0

        ml_pred = ml_svc.predict_severity(
            {
                "water_level_cm": depth_cm,
                "rainfall_mm_5min": rain_5m,
                "battery_percent": 94.0,
                "signal_quality_percent": 90.0,
                "data_freshness_seconds": 12.0,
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
        if sev_norm.lower() != "all" and pred_sev.lower() != sev_norm.lower():
            continue

        loc_infras = infra_by_loc.get(loc.location_id, [])
        hosp_names = [i.name for i in loc_infras if i.infrastructure_type == "hospital"]

        if is_civic:
            results.append(
                {
                    "location_id": loc.location_id,
                    "zone_name": loc.zone_name,
                    "public_severity": pred_sev,
                    "road_passability": _public_passability(depth_cm),
                    "water_depth_band": (
                        "Severe (>25cm)" if depth_cm >= 25
                        else "Knee/Ankle (10-25cm)" if depth_cm >= 10
                        else "Shallow (2-10cm)" if depth_cm >= 2
                        else "Clear"
                    ),
                    "nearby_critical_facilities": hosp_names[:2],
                }
            )
        else:
            pump_prefix = "PUMP" if loc.pump_available else "M-PUMP"
            loc_num = loc.location_id.split("_")[1] if "_" in loc.location_id else "001"
            results.append(
                {
                    "location_id": loc.location_id,
                    "zone_name": loc.zone_name,
                    "sensor_depth_cm": round(depth_cm, 1),
                    "rainfall_mm_5min": round(rain_5m, 1),
                    "ml_predicted_severity": pred_sev,
                    "ml_confidence_percent": ml_pred["confidence_percent"],
                    "xai_key_drivers": ml_pred.get("key_drivers", [])[:3],
                    "xai_explanation_en": ml_pred.get("explanation_en", ""),
                    "xai_explanation_bn": ml_pred.get("explanation_bn", ""),
                    "priority_class": inc.priority_class if inc else "P4",
                    "priority_score": round(float(inc.priority_score), 1) if inc else 20.0,
                    "road_passability": _public_passability(depth_cm),
                    "assigned_pump_id": f"{pump_prefix}_{int(loc_num):03d}",
                    "hospitals_near_route": hosp_names,
                }
            )

    return {
        "simulation_benchmark": True,
        "role_view": "public_sanitized" if is_civic else "operations_full",
        "matched_count": len(results),
        "hotspots": results[:6],
    }


def tool_evaluate_pump_safety_interlocks(db: Session, role: str, pump_id: str) -> dict[str, Any]:
    if role == "civic":
        return {"access_denied": True, "reason": "RBAC policy prohibits civic role from querying pump interlocks."}

    target = resolve_alias_query((pump_id or "").strip())
    all_assets = DewateringAssetService.get_all_assets(db)
    asset = DewateringAssetService.get_asset_by_pump_id(target, db)

    if asset is None and target:
        t_low = target.lower()
        for candidate in all_assets:
            if candidate["location_id"].lower() == t_low or t_low in candidate["zone_name"].lower() or t_low in candidate["pump_id"].lower():
                asset = candidate
                break

    if asset is None:
        return {"found": False, "error": f"No dewatering pump asset matched '{pump_id}'. Example: M-PUMP_014."}

    resolved_pump_id = asset["pump_id"]
    loc_id = asset["location_id"]

    from backend.app.api.v1.routes_pumps import get_live_sensor_telemetry, get_pump_runtime_state

    tele = get_live_sensor_telemetry(loc_id, db)
    state = get_pump_runtime_state(resolved_pump_id, loc_id, db)

    depth = float(state.get("source_water_depth_cm", tele.get("source_water_depth_cm", 0.0)))
    drain = float(state.get("destination_drain_level_percent", tele.get("destination_drain_level_percent", 0.0)))
    temp = float(state.get("motor_temperature_c", tele.get("motor_temperature_c", 45.0)))
    current = float(state.get("motor_current_a", tele.get("motor_current_a", 16.5)))
    pipe_blocked = bool(state.get("pipe_blocked", tele.get("pipe_blocked", False)))
    dry_run = bool(state.get("dry_run_detected", tele.get("dry_run_detected", False)))
    e_stop = bool(state.get("emergency_stop", False))
    power_avail = bool(state.get("power_available", True))
    op_mode = str(state.get("operating_mode", "Operator Permission"))
    is_anomalous = str(tele.get("sensor_anomaly", "none")).lower() not in {"none", "normal", ""}

    feasibility_preview = PumpSafetyEngine.evaluate_pump_feasibility(
        source_water_depth_cm=depth,
        destination_drain_level_percent=drain,
        pipe_blocked=pipe_blocked,
        dry_run_detected=dry_run,
        motor_temperature_c=temp,
        motor_current_a=current,
        power_available=power_avail,
        emergency_stop_active=e_stop,
        operating_mode=op_mode,
        is_sensor_anomalous=is_anomalous,
        operator_confirmed=True,
    )

    gates: dict[str, bool] = feasibility_preview["gate_statuses"]
    passed_count = sum(1 for v in gates.values() if v)
    return {
        "found": True,
        "pump_id": resolved_pump_id,
        "location_id": loc_id,
        "zone_name": asset["zone_name"],
        "asset_type": asset["asset_type"],
        "flow_rate_lps": asset["flow_rate_lps"],
        "target_drain_route": asset["target_drain_route"],
        "live_telemetry": {
            "source_water_depth_cm": round(depth, 1),
            "destination_drain_level_percent": round(drain, 1),
            "motor_temperature_c": round(temp, 1),
            "pipe_blocked": pipe_blocked,
            "dry_run_detected": dry_run,
            "emergency_stop_active": e_stop,
            "power_available": power_avail,
            "operating_mode": op_mode,
            "is_sensor_anomalous": is_anomalous,
        },
        "hardware_gates_passed": f"{passed_count}/{len(gates)}",
        "safe_if_operator_confirms": bool(feasibility_preview["can_pump"]),
        "blocked_reasons": feasibility_preview["blocked_reasons"],
        "gate_statuses": gates,
        "advisory_only": True,
        "requires_human_operator_confirmation": True,
    }


def tool_verify_tamper_evident_ledger(db: Session, role: str) -> dict[str, Any]:
    if role == "civic":
        return {"access_denied": True, "reason": "RBAC policy prohibits civic role from inspecting audit ledgers."}
    records = db.query(AuditLedger).order_by(AuditLedger.record_id.asc()).all()
    dicts = [
        {
            "record_id": r.record_id,
            "incident_id": r.incident_id,
            "timestamp": r.timestamp,
            "event_type": r.event_type,
            "actor": r.actor,
            "payload_json": r.payload_json,
            "previous_hash": r.previous_hash,
            "current_hash": r.current_hash,
            "model_version": r.model_version,
        }
        for r in records
    ]
    result = AuditLedgerService.verify_ledger_integrity(dicts)
    latest = dicts[-1] if dicts else None
    return {
        "total_records": len(dicts),
        "valid": bool(result.get("valid", False)),
        "verified_blocks": result.get("verified_blocks", 0),
        "tampered_record_id": result.get("tampered_record_id"),
        "tampered_index": result.get("tampered_index"),
        "head_hash": result.get("head_hash") or (latest["current_hash"] if latest else None),
        "latest_record_id": latest["record_id"] if latest else None,
        "latest_event_type": latest["event_type"] if latest else None,
        "message": result.get("message") or result.get("reason", ""),
    }


def tool_detect_sensor_vision_anomalies(db: Session, role: str, location_query: str = "") -> dict[str, Any]:
    if role == "civic":
        return {"access_denied": True, "reason": "RBAC policy prohibits civic role from camera diagnostics."}

    resolved_q = resolve_alias_query(location_query)
    q_norm = resolved_q.strip().lower()
    locations = {loc.location_id: loc for loc in db.query(Location).all()}

    cam_query = db.query(CameraObservation).order_by(desc(CameraObservation.timestamp))
    if q_norm:
        matched_ids = [lid for lid, loc in locations.items() if q_norm in lid.lower() or q_norm in loc.zone_name.lower()]
        if matched_ids:
            cam_query = cam_query.filter(CameraObservation.location_id.in_(matched_ids))

    recent_cams = cam_query.limit(80).all()
    if not recent_cams and q_norm:
        recent_cams = db.query(CameraObservation).order_by(desc(CameraObservation.timestamp)).limit(80).all()

    seen_locs: set[str] = set()
    anomaly_detector = SensorAnomalyDetector()
    fusion_alerts: list[dict[str, Any]] = []
    corroborated_count = 0

    for cam in recent_cams:
        if cam.location_id in seen_locs:
            continue
        seen_locs.add(cam.location_id)
        loc = locations.get(cam.location_id)
        zone = loc.zone_name if loc else cam.location_id

        sensor_rows = (
            db.query(SensorTelemetry)
            .filter(SensorTelemetry.location_id == cam.location_id)
            .order_by(desc(SensorTelemetry.timestamp), desc(SensorTelemetry.id))
            .limit(6)
            .all()
        )
        latest_s = sensor_rows[0] if sensor_rows else None
        depth_cm = float(latest_s.water_level_cm) if (latest_s and latest_s.water_level_cm is not None) else 0.0
        freshness = int(latest_s.data_freshness_seconds) if latest_s else 15
        rain = float(latest_s.rainfall_mm_5min) if latest_s else 0.0
        history = [float(r.water_level_cm) for r in reversed(sensor_rows[1:]) if r.water_level_cm is not None]

        anom = anomaly_detector.evaluate_reading(
            current_depth_cm=depth_cm,
            recent_history=history,
            rainfall_rate_mm_h=rain * 12.0,
            freshness_seconds=freshness,
        )
        band_map = {"none": "normal", "shallow": "shallow", "moderate": "knee", "deep": "severe"}
        norm_vis_band = band_map.get(
            cam.estimated_depth_band,
            cam.estimated_depth_band if cam.estimated_depth_band in {"normal", "shallow", "knee", "severe"} else "normal",
        )

        fusion = SensorVisionFusionService.fuse_telemetry(
            location_id=cam.location_id,
            camera_id=cam.camera_id,
            vision_result={
                "estimated_depth_band": norm_vis_band,
                "confidence": max(0.55, float(cam.water_probability)),
                "debris_detected": float(cam.debris_probability) >= 0.45,
                "drain_inlet_blockage_detected": float(cam.debris_probability) >= 0.60,
                "road_obstruction_detected": float(cam.road_block_probability) >= 0.55,
            },
            sensor_depth_cm=depth_cm,
            sensor_freshness_seconds=float(freshness),
            sensor_health=latest_s.sensor_status if latest_s else "HEALTHY",
        )

        debris_prob = float(cam.debris_probability)
        is_interesting = fusion["fusion_status"] != "CORROBORATED" or anom["is_anomaly"] or debris_prob >= 0.45
        if fusion["fusion_status"] == "CORROBORATED" and not anom["is_anomaly"]:
            corroborated_count += 1
        if is_interesting:
            fusion_alerts.append(
                {
                    "location_id": cam.location_id,
                    "zone_name": zone,
                    "camera_id": cam.camera_id,
                    "frame_id": cam.frame_id,
                    "fusion_status": fusion["fusion_status"],
                    "anomaly_flag": fusion.get("anomaly_type", "NONE"),
                    "anomaly_detail": fusion.get("anomaly_description", ""),
                    "sensor_depth_cm": round(depth_cm, 1),
                    "sensor_statistical_anomaly": anom["anomaly_type"] if anom["is_anomaly"] else "none",
                    "debris_probability": round(debris_prob, 2),
                    "recommended_action": fusion.get("recommended_operational_action", "MONITOR"),
                }
            )
        if len(seen_locs) >= 18:
            break

    open_debris_tasks = (
        db.query(DebrisCleanupTask)
        .filter(DebrisCleanupTask.status.in_(["PENDING_DISPATCH", "CREW_ASSIGNED"]))
        .limit(5)
        .all()
    )

    return {
        "locations_scanned": len(seen_locs),
        "corroborated_count": corroborated_count,
        "alerts_count": len(fusion_alerts),
        "alerts": fusion_alerts[:6],
        "open_debris_cleanup_tasks": [
            {"task_id": t.task_id, "location_id": t.location_id, "zone_name": t.zone_name, "debris_type": t.debris_type, "status": t.status}
            for t in open_debris_tasks
        ],
    }


def execute_copilot_tool(db: Session, role: str, tool_name: str, tool_args: dict[str, Any]) -> dict[str, Any]:
    allowed = ROLE_ALLOWED_TOOLS.get(role, ROLE_ALLOWED_TOOLS["civic"])
    if tool_name not in allowed:
        return {"access_denied": True, "error": f"Role '{role}' is not authorized to execute '{tool_name}'."}

    if tool_name == "get_dhaka_flood_hotspots":
        return tool_get_dhaka_flood_hotspots(
            db=db,
            role=role,
            location_query=str(tool_args.get("location_query", "")),
            severity_filter=str(tool_args.get("severity_filter", "all")),
        )
    if tool_name == "evaluate_pump_safety_interlocks":
        return tool_evaluate_pump_safety_interlocks(db=db, role=role, pump_id=str(tool_args.get("pump_id", "")))
    if tool_name == "verify_tamper_evident_ledger":
        return tool_verify_tamper_evident_ledger(db=db, role=role)
    if tool_name == "retrieve_municipal_sop":
        hits = MunicipalSOPRagService.get_instance().retrieve(
            query=str(tool_args.get("query", "")),
            top_k=int(tool_args.get("top_k", 3) or 3),
        )
        return {"retrieval_engine": "TF-IDF Hybrid Word+Char Cosine Similarity", "query": tool_args.get("query", ""), "hits_count": len(hits), "sops": hits}
    if tool_name == "detect_sensor_vision_anomalies":
        return tool_detect_sensor_vision_anomalies(db=db, role=role, location_query=str(tool_args.get("location_query", "")))
    if tool_name == "predict_rainfall_impact":
        return WeatherAndForecastService.predict_rainfall_impact(
            db=db,
            rainfall_mm_per_hour=float(tool_args.get("rainfall_mm_per_hour", 40.0) or 40.0),
            duration_hours=float(tool_args.get("duration_hours", 1.0) or 1.0),
            location_query=resolve_alias_query(str(tool_args.get("location_query", ""))),
            sanitize_public=(role == "civic"),
        )
    return {"error": f"Unknown tool '{tool_name}'"}


def summarize_tool_result(tool_name: str, res: dict[str, Any]) -> str:
    if res.get("access_denied"):
        return f"RBAC denied: {res.get('reason') or res.get('error')}"
    if tool_name == "get_dhaka_flood_hotspots":
        spots = res.get("hotspots", [])
        names = ", ".join(f"{s['zone_name']} ({s.get('ml_predicted_severity') or s.get('public_severity')})" for s in spots[:3])
        return f"Matched {res.get('matched_count', 0)} hotspots: {names or 'none'}"
    if tool_name == "evaluate_pump_safety_interlocks":
        if not res.get("found"):
            return str(res.get("error", "Asset not found"))
        status = "SAFE WITH OPERATOR CONFIRMATION" if res.get("safe_if_operator_confirms") else "VETOED BY SAFETY GATES"
        return f"{res['pump_id']} ({res['zone_name']}): {res['hardware_gates_passed']} gates -> {status}"
    if tool_name == "verify_tamper_evident_ledger":
        verdict = "INTACT" if res.get("valid") else f"ALERT at {res.get('tampered_record_id')}"
        return f"Scanned {res.get('total_records', 0)} ledger blocks -> {verdict}"
    if tool_name == "retrieve_municipal_sop":
        sops = res.get("sops", [])
        ids = ", ".join(f"{s['sop_id']} ({s['relevance_score']})" for s in sops)
        return f"Retrieved {len(sops)} SOPs via TF-IDF RAG: {ids}"
    if tool_name == "detect_sensor_vision_anomalies":
        return f"Scanned {res.get('locations_scanned', 0)} camera/sensor pairs -> {res.get('alerts_count', 0)} alerts"
    if tool_name == "predict_rainfall_impact":
        summ = res.get("summary", {})
        scen = res.get("scenario", {})
        return f"Forecasted {scen.get('rainfall_mm_per_hour')} mm/h -> {summ.get('projected_severe_count', 0)} Severe, {summ.get('projected_waterlogged_count', 0)} Waterlogged"
    return "Completed"


def build_visual_cards(tool_outputs: dict[str, dict[str, Any]]) -> dict[str, Any]:
    cards: dict[str, Any] = {}
    hs = tool_outputs.get("get_dhaka_flood_hotspots")
    if hs and hs.get("hotspots"):
        cards["hotspots"] = [
            {
                "location_id": s["location_id"],
                "zone_name": s["zone_name"],
                "severity": s.get("ml_predicted_severity") or s.get("public_severity"),
                "depth_cm": s.get("sensor_depth_cm"),
                "road_passability": s.get("road_passability"),
                "confidence_percent": s.get("ml_confidence_percent"),
            }
            for s in hs["hotspots"][:3]
        ]

    pump = tool_outputs.get("evaluate_pump_safety_interlocks")
    if pump and pump.get("found"):
        tele = pump["live_telemetry"]
        cards["pump_safety"] = {
            "pump_id": pump["pump_id"],
            "zone_name": pump["zone_name"],
            "gates_passed": pump["hardware_gates_passed"],
            "safe_if_operator_confirms": pump["safe_if_operator_confirms"],
            "blocked_reasons": pump["blocked_reasons"],
            "depth_cm": tele["source_water_depth_cm"],
            "drain_pct": tele["destination_drain_level_percent"],
            "temp_c": tele["motor_temperature_c"],
            "route": pump["target_drain_route"],
        }

    ledger = tool_outputs.get("verify_tamper_evident_ledger")
    if ledger and not ledger.get("access_denied"):
        cards["ledger"] = {
            "valid": ledger["valid"],
            "verified_blocks": ledger["verified_blocks"],
            "total_records": ledger["total_records"],
            "tampered_record_id": ledger.get("tampered_record_id"),
            "head_hash": ledger.get("head_hash"),
        }

    fc = tool_outputs.get("predict_rainfall_impact")
    if fc and fc.get("top_at_risk_zones"):
        cards["forecast"] = {
            "scenario": fc["scenario"],
            "summary": fc["summary"],
            "top_zones": fc["top_at_risk_zones"][:4],
        }
    return cards
