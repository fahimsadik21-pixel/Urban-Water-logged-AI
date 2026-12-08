"""End-to-end Closed-Loop Sync tests: Citizen Verification <-> Map/Advisories <-> Pump Dewatering."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.app.config import settings
from backend.app.database import SessionLocal
from backend.app.main import app
from backend.app.models import (
    AuditLedger,
    DewateringJob,
    Incident,
    OperatorNotification,
    PublicReport,
    SensorTelemetry,
)
from backend.app.services.live_state_sync_service import LiveStateSyncService
from backend.app.services.seed_service import seed_database


@pytest.fixture(scope="module", autouse=True)
def seeded_database():
    seed_database()


def _login_headers(client: TestClient, username: str, password: str, portal: str) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password, "portal": portal},
    )
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_citizen_verify_to_map_and_pump_drain_clears_map(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    target_loc = "LOC_001"
    target_pump = "PUMP_001"

    # Snapshot LOC_001 existing incidents & reports so SQLite remains clean after test
    with SessionLocal() as db:
        orig_incidents = [
            {
                "incident_id": i.incident_id,
                "max_water_depth_cm": i.max_water_depth_cm,
                "max_severity": i.max_severity,
                "road_passability_at_peak": i.road_passability_at_peak,
                "priority_score": i.priority_score,
                "priority_class": i.priority_class,
                "pump_required": i.pump_required,
                "lifecycle_state": i.lifecycle_state,
                "end_timestamp": i.end_timestamp,
            }
            for i in db.query(Incident).filter(Incident.location_id == target_loc).all()
        ]
        max_tele_id = db.query(SensorTelemetry).order_by(SensorTelemetry.id.desc()).first()
        baseline_tele_id = max_tele_id.id if max_tele_id else 0
        orig_report_ids = {r.report_id for r in db.query(PublicReport.report_id).all()}
        orig_job_ids = {j.job_id for j in db.query(DewateringJob.job_id).all()}
        orig_notif_ids = {n.id for n in db.query(OperatorNotification.id).all()}
        orig_audit_ids = {a.record_id for a in db.query(AuditLedger.record_id).all()}

    try:
        with TestClient(app) as civic_client, TestClient(app) as op_client:
            civic_headers = _login_headers(civic_client, "civic", settings.DEMO_CIVIC_PASSWORD, "civic")
            op_headers = _login_headers(op_client, "operator", settings.DEMO_OPERATOR_PASSWORD, "operations")

            # 1. Citizen submits blocked severe flooding report at LOC_001 (Mirpur-10)
            rep_resp = civic_client.post(
                "/api/v1/reports/",
                headers=civic_headers,
                json={
                    "location_id": target_loc,
                    "report_text": "Mirpur-10 main road has waist-deep severe waterlogging blocking buses.",
                    "language": "en",
                    "reporter_type": "commuter",
                    "reported_depth": "Severe",
                },
            )
            assert rep_resp.status_code in {200, 201}
            report_id = rep_resp.json()["report_id"]

            # 2. Operator verifies & creates incident -> Closed-Loop updates Incident + Telemetry + Queue
            tri_resp = op_client.post(
                f"/api/v1/operator/reports/{report_id}/triage",
                headers=op_headers,
                json={
                    "action": "VERIFY_AND_CREATE_INCIDENT",
                    "severity_override": "Severe",
                    "debris_detected": True,
                    "notes": "Verified severe block via operator inspection",
                },
            )
            assert tri_resp.status_code == 200
            created_incident_id = tri_resp.json()["incident_id"]
            assert created_incident_id.startswith("INC_CIT_")

            # 3. Map Layers & Incidents immediately show LOC_001 as Severe
            map_resp = op_client.get("/api/v1/map/layers")
            assert map_resp.status_code == 200
            loc001_feat = next(
                f for f in map_resp.json()["hotspots"]["features"] if f["properties"]["location_id"] == target_loc
            )
            assert loc001_feat["properties"]["current_severity"] == "Severe"
            assert loc001_feat["properties"]["has_incident"] is True
            assert loc001_feat["properties"]["current_depth_cm"] >= 25.0

            inc_resp = op_client.get("/api/v1/incidents/", headers=op_headers)
            assert inc_resp.status_code == 200
            assert any(i["incident_id"] == created_incident_id for i in inc_resp.json())

            # 4. Pump finishes dewatering (depth <= 4.0 cm) -> Map, Advisories & Copilot immediately turn Normal
            stop_resp = op_client.post(
                f"/api/v1/pumps/{target_pump}/command",
                headers=op_headers,
                json={
                    "command": "STOP",
                    "operating_mode": "Operator Permission",
                    "operator_confirmed": True,
                    "source_water_depth_cm": 3.5,
                },
            )
            assert stop_resp.status_code == 200
            assert stop_resp.json()["closed_loop_sync"]["new_severity"] == "Normal"

            # 5. Map Layers immediately shows LOC_001 turned green (Normal, has_incident=False)
            map_after = op_client.get("/api/v1/map/layers")
            assert map_after.status_code == 200
            loc001_after = next(
                f for f in map_after.json()["hotspots"]["features"] if f["properties"]["location_id"] == target_loc
            )
            assert loc001_after["properties"]["current_severity"] == "Normal"
            assert loc001_after["properties"]["has_incident"] is False
            assert loc001_after["properties"]["current_depth_cm"] <= 4.0

            # 6. Copilot immediately reads live cleared depth (cache invalidated!)
            chat_resp = op_client.post(
                "/api/v1/agent/chat",
                headers=op_headers,
                json={"message": "Mirpur-10 er obostha ki?", "language": "en"},
            )
            assert chat_resp.status_code == 200
            hotspot_cards = chat_resp.json()["visual_cards"].get("hotspots", [])
            assert any(h["location_id"] == target_loc and h["depth_cm"] <= 4.0 for h in hotspot_cards)
    finally:
        with SessionLocal() as db:
            # Remove test-created rows & restore original Incident records cleanly
            db.query(Incident).filter(Incident.incident_id.like("INC_CIT_%")).delete(synchronize_session=False)
            for snap in orig_incidents:
                row = db.query(Incident).filter(Incident.incident_id == snap["incident_id"]).first()
                if row:
                    for k, v in snap.items():
                        setattr(row, k, v)
            db.query(SensorTelemetry).filter(SensorTelemetry.id > baseline_tele_id).delete(synchronize_session=False)
            db.query(PublicReport).filter(~PublicReport.report_id.in_(orig_report_ids)).delete(synchronize_session=False)
            db.query(DewateringJob).filter(~DewateringJob.job_id.in_(orig_job_ids)).delete(synchronize_session=False)
            db.query(OperatorNotification).filter(~OperatorNotification.id.in_(orig_notif_ids)).delete(synchronize_session=False)
            db.query(AuditLedger).filter(~AuditLedger.record_id.in_(orig_audit_ids)).delete(synchronize_session=False)
            db.commit()
        LiveStateSyncService.invalidate_live_caches()
