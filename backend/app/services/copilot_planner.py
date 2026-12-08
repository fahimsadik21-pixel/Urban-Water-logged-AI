"""Language Mirroring, Deterministic Intent Planning, and Human-Friendly Answer Synthesis."""

from __future__ import annotations

import re
from typing import Any

from backend.app.services.copilot_tools import BENGALI_BANGLISH_LOCATION_MAP, ROLE_ALLOWED_TOOLS

_BANGLISH_CUES = {
    "obostha", "koro", "kore", "ache", "kina", "chalano", "rasta", "pani", "panni",
    "jol", "kemon", "jawa", "jabe", "hobe", "hobee", "koto", "kothay", "kono",
    "bristi", "brishti", "ajke", "ekhn", "ekhon", "bolo", "bolen", "bhalo",
    "kharap", "gari", "hashpatal", "moyla", "amake", "tumi", "bangla", "shuru",
    "off", "chalu", "jodi", "tahole", "lagbe", "parbe", "parbo", "keno",
}


def detect_effective_language(message: str, ui_language: str) -> str:
    """Detect Bengali script or Banglish cues so responses mirror user phrasing naturally."""
    if re.search(r"[\u0980-\u09ff]", message):
        return "bn"
    tokens = set(re.findall(r"[a-z]+", message.lower()))
    if len(tokens & _BANGLISH_CUES) >= 1:
        return "bn"
    return "bn" if ui_language == "bn" else "en"


def extract_location_token(msg_lower: str) -> str:
    loc_match = re.search(r"\bloc[_\-\s]?0*(\d{1,2})\b", msg_lower)
    if loc_match:
        return f"LOC_{int(loc_match.group(1)):03d}"
    pump_match = re.search(r"\b(?:m\-?pump|pump)[_\-\s]?0*(\d{1,2})\b", msg_lower)
    if pump_match:
        return f"LOC_{int(pump_match.group(1)):03d}"
    for alias, loc_id in BENGALI_BANGLISH_LOCATION_MAP.items():
        if alias in msg_lower:
            return loc_id
    for kw in ["hospital", "p1", "dmch", "bsmmu", "square", "suhrawardy", "হাসপাতাল", "hashpatal"]:
        if kw in msg_lower:
            return kw
    return ""


def extract_pump_token(msg_lower: str) -> str:
    pump_match = re.search(r"\b(m\-?pump|pump)[_\-\s]?0*(\d{1,2})\b", msg_lower)
    if pump_match:
        prefix = "M-PUMP" if "m" in pump_match.group(1) else "PUMP"
        return f"{prefix}_{int(pump_match.group(2)):03d}"
    loc_match = re.search(r"\bloc[_\-\s]?0*(\d{1,2})\b", msg_lower)
    if loc_match:
        return f"LOC_{int(loc_match.group(1)):03d}"
    for alias, loc_id in BENGALI_BANGLISH_LOCATION_MAP.items():
        if alias in msg_lower:
            return loc_id
    return "M-PUMP_014"


def extract_rainfall_mm(msg_lower: str) -> float:
    m = re.search(r"(\d+(?:\.\d+)?)\s*(?:mm|মিমি|millimeter)", msg_lower)
    return float(m.group(1)) if m else 40.0


def infer_suggested_tab(role: str, tools_called: list[str]) -> str | None:
    if role == "civic":
        return "public_sim"
    if "evaluate_pump_safety_interlocks" in tools_called and role in {"operator", "admin"}:
        return "pumps"
    if "detect_sensor_vision_anomalies" in tools_called:
        return "fleet"
    if "verify_tamper_evident_ledger" in tools_called and role in {"analyst", "operator", "admin"}:
        return "public_sim"
    if "predict_rainfall_impact" in tools_called or "get_dhaka_flood_hotspots" in tools_called:
        return "priority"
    return None


def plan_fallback_tools(combined: str, role: str) -> list[tuple[str, str, dict[str, Any]]]:
    m_low = combined.lower()
    allowed = ROLE_ALLOWED_TOOLS.get(role, ROLE_ALLOWED_TOOLS["civic"])

    plan: list[tuple[str, str, dict[str, Any]]] = []
    loc_tok = extract_location_token(m_low)
    pump_tok = extract_pump_token(m_low)

    wants_forecast = any(k in m_low for k in ["forecast", "what if", "what-if", "mm", "বৃষ্টি", "হলে", "পূর্বাভাস", "brishti", "bristi", "jodi"])
    wants_pump = any(k in m_low for k in ["pump", "m-pump", "interlock", "safe", "chalano", "dispatch", "gate", "পাম্প", "নিরাপদ", "চালান"])
    wants_ledger = any(k in m_low for k in ["ledger", "sha-256", "sha256", "audit", "tamper", "hash", "অডিট", "লেজার"])
    wants_vision = any(k in m_low for k in ["mismatch", "sensor", "vision", "debris", "blockage", "anomaly", "yolo", "camera", "ময়লা", "প্লাস্টিক", "ক্যামেরা"])
    wants_hotspot = bool(loc_tok) or any(k in m_low for k in ["obostha", "hotspot", "hospital", "p1", "flood", "road", "route", "status", "water", "rasta", "অবস্থা", "জলাবদ্ধ", "রাস্তা", "পানি", "kemon"])

    if wants_forecast and "predict_rainfall_impact" in allowed:
        mm = extract_rainfall_mm(m_low)
        plan.append((f"Simulate {mm:.0f} mm/h storm via HistGradientBoosting.", "predict_rainfall_impact", {"rainfall_mm_per_hour": mm, "duration_hours": 1.0, "location_query": loc_tok}))
    if wants_hotspot and "get_dhaka_flood_hotspots" in allowed:
        plan.append(("Inspect live telemetry, ML severity & XAI drivers.", "get_dhaka_flood_hotspots", {"location_query": loc_tok, "severity_filter": "all"}))
    if wants_pump:
        if "evaluate_pump_safety_interlocks" in allowed:
            plan.append((f"Evaluate 12 hardware safety interlocks for {pump_tok}.", "evaluate_pump_safety_interlocks", {"pump_id": pump_tok}))
        else:
            plan.append(("Civic role restricts pump tools; checking public road advisories.", "get_dhaka_flood_hotspots", {"location_query": loc_tok, "severity_filter": "all"}))
    if wants_ledger and "verify_tamper_evident_ledger" in allowed:
        plan.append(("Verify SHA-256 cryptographic hash-chain integrity.", "verify_tamper_evident_ledger", {}))
    if wants_vision and "detect_sensor_vision_anomalies" in allowed:
        plan.append(("Cross-check ultrasonic sensors vs CCTV debris detections.", "detect_sensor_vision_anomalies", {"location_query": loc_tok}))

    if "retrieve_municipal_sop" in allowed:
        plan.append(("Retrieve relevant DNCC/DSCC/DWASA SOPs via TF-IDF RAG.", "retrieve_municipal_sop", {"query": combined, "top_k": 3}))

    if len(plan) == 1 and "get_dhaka_flood_hotspots" in allowed:
        plan.insert(0, ("Fetch current Dhaka flood hotspot summary.", "get_dhaka_flood_hotspots", {"location_query": loc_tok, "severity_filter": "all"}))
    return plan


def synthesize_friendly_fallback(
    bn: bool,
    role: str,
    outputs: dict[str, dict[str, Any]],
    cited_sops: list[dict[str, Any]],
) -> str:
    """Produce warm, concise, plain-text Bengali/English answers cleanly."""
    blocks: list[str] = []

    if role == "civic" and any(v.get("access_denied") for v in outputs.values()):
        blocks.append(
            "নিরাপত্তা নীতিমালা অনুযায়ী নাগরিক অ্যাকাউন্ট থেকে পাম্প কন্ট্রোল বা অডিট লেজার দেখা যায় না—নিচে শুধুমাত্র রাস্তার অবস্থা ও নিরাপদ চলাচলের পরামর্শ দেওয়া হলো:"
            if bn
            else "For public safety privacy, Civic access focuses on road passability and safety guidance rather than internal pump controls:"
        )

    hs = outputs.get("get_dhaka_flood_hotspots")
    if hs and hs.get("hotspots"):
        spots = hs["hotspots"][:3]
        top = spots[0]
        sev = top.get("ml_predicted_severity") or top.get("public_severity")
        if bn:
            lines = [f"{top['zone_name']} এলাকায় এখন পানির অবস্থা \"{sev}\" এবং রাস্তা {top.get('road_passability', 'Open')} অবস্থায় আছে।"]
            for s in spots:
                depth_txt = f"পানি: {s['sensor_depth_cm']} সেমি" if "sensor_depth_cm" in s else f"স্তর: {s['water_depth_band']}"
                hosp_txt = f" • কাছাকাছি হাসপাতাল: {', '.join(s['hospitals_near_route'])}" if s.get("hospitals_near_route") else ""
                lines.append(f"• {s['zone_name']}: {depth_txt}, সড়ক {s['road_passability']}{hosp_txt}")
            blocks.append("\n".join(lines))
        else:
            lines = [f"{top['zone_name']} is currently {sev} with road status {top.get('road_passability', 'Open')}."]
            for s in spots:
                depth_txt = f"Depth {s['sensor_depth_cm']} cm" if "sensor_depth_cm" in s else s["water_depth_band"]
                hosp_txt = f" (Near: {', '.join(s['hospitals_near_route'])})" if s.get("hospitals_near_route") else ""
                lines.append(f"• {s['zone_name']}: {depth_txt}, Road {s['road_passability']}{hosp_txt}")
            blocks.append("\n".join(lines))

    pump = outputs.get("evaluate_pump_safety_interlocks")
    if pump and pump.get("found"):
        tele = pump["live_telemetry"]
        safe = pump["safe_if_operator_confirms"]
        if bn:
            verdict = (
                f"হ্যাঁ, {pump['pump_id']} ({pump['zone_name']}) চালানোর সব সেফটি গেট ({pump['hardware_gates_passed']}) নিরাপদ আছে—তবে অপারেটর কনফার্মেশন ছাড়া পাম্প চালু হবে না।"
                if safe
                else f"না, নিরাপত্তা গেট আটকে যাওয়ায় {pump['pump_id']} এখন চালু করা নিরাপদ নয় ({pump['hardware_gates_passed']} পাস)।"
            )
            extra = f"\n• বর্তমান ড্রেন লোড: {tele['destination_drain_level_percent']}%, মোটর তাপমাত্রা: {tele['motor_temperature_c']}°C"
            if pump["blocked_reasons"]:
                extra += "\n• বাধা: " + "; ".join(pump["blocked_reasons"])
            blocks.append(verdict + extra)
        else:
            verdict = (
                f"Yes, {pump['pump_id']} ({pump['zone_name']}) passed {pump['hardware_gates_passed']} hardware safety checks and is safe once an operator confirms."
                if safe
                else f"No, {pump['pump_id']} ({pump['zone_name']}) is currently vetoed by safety interlocks ({pump['hardware_gates_passed']} passed)."
            )
            extra = f"\n• Outfall drain load: {tele['destination_drain_level_percent']}%, motor coil: {tele['motor_temperature_c']}°C"
            if pump["blocked_reasons"]:
                extra += "\n• Blocked by: " + "; ".join(pump["blocked_reasons"])
            blocks.append(verdict + extra)

    fc = outputs.get("predict_rainfall_impact")
    if fc and fc.get("top_at_risk_zones"):
        scen, summ, top_z = fc["scenario"], fc["summary"], fc["top_at_risk_zones"][:3]
        if bn:
            lines = [f"যদি {scen['duration_hours']} ঘণ্টায় {scen['rainfall_mm_per_hour']} মিমি বৃষ্টি হয়, তবে {summ['projected_severe_count']}টি এলাকা Severe এবং {summ['projected_waterlogged_count']}টি এলাকা জলাবদ্ধ হতে পারে:"]
            for z in top_z:
                lines.append(f"• {z['zone_name']}: পানি বেড়ে প্রায় {z['projected_depth_cm']} সেমি ({z['predicted_severity']}) হতে পারে")
            blocks.append("\n".join(lines))
        else:
            lines = [f"Under a {scen['rainfall_mm_per_hour']} mm/h storm over {scen['duration_hours']}h, {summ['projected_severe_count']} zones could reach Severe and {summ['projected_waterlogged_count']} Waterlogged:"]
            for z in top_z:
                lines.append(f"• {z['zone_name']}: projected {z['projected_depth_cm']} cm ({z['predicted_severity']})")
            blocks.append("\n".join(lines))

    ledger = outputs.get("verify_tamper_evident_ledger")
    if ledger and not ledger.get("access_denied"):
        if ledger.get("valid"):
            blocks.append(
                f"অডিট লেজার সম্পূর্ণ নিরাপদ: {ledger['verified_blocks']}টি SHA-256 ব্লকের চেইন যাচাই করে কোনো টেম্পারিং পাওয়া যায়নি।"
                if bn
                else f"Audit Ledger Verified: All {ledger['verified_blocks']} SHA-256 blocks passed chain integrity verification."
            )
        else:
            blocks.append(
                f"অডিট সতর্কতা: {ledger['total_records']}টি ব্লকের মধ্যে {ledger.get('tampered_record_id')}-এ হ্যাশ অমিল ধরা পড়েছে — অ্যাডমিন যাচাই প্রয়োজন।"
                if bn
                else f"Audit Alert: Chain integrity mismatch found at {ledger.get('tampered_record_id')} out of {ledger['total_records']} blocks. Admin review recommended."
            )

    vision = outputs.get("detect_sensor_vision_anomalies")
    if vision and not vision.get("access_denied"):
        alerts = vision.get("alerts", [])
        if bn:
            line = f"ক্যামেরা ও সেন্সর স্ক্যান: {vision['locations_scanned']}টি নোড যাচাই করে {vision['alerts_count']}টি সতর্কতা ও {len(vision.get('open_debris_cleanup_tasks', []))}টি বর্জ্য টাস্ক পাওয়া গেছে।"
            for a in alerts[:2]:
                line += f"\n• {a['zone_name']}: {a['fusion_status']} (ডেব্রিস সম্ভাবনা {int(a['debris_probability'] * 100)}%)"
            blocks.append(line)
        else:
            line = f"Sensor-Vision Scan: Checked {vision['locations_scanned']} camera/sensor pairs and found {vision['alerts_count']} mismatch or debris alerts."
            for a in alerts[:2]:
                line += f"\n• {a['zone_name']}: {a['fusion_status']} (debris prob {int(a['debris_probability'] * 100)}%)"
            blocks.append(line)

    if cited_sops:
        s0 = cited_sops[0]
        blocks.append(
            f"প্রযোজ্য নির্দেশিকা ({s0['sop_id']} — {s0['title']}): {s0['content']}"
            if bn
            else f"Relevant Municipal SOP ({s0['sop_id']} — {s0['title']}): {s0['content']}"
        )

    return "\n\n".join(blocks)
