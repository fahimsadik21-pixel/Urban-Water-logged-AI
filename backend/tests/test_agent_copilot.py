"""Unit and integration tests for Agentic AI Operations Copilot (MCP + SOP RAG)."""

from __future__ import annotations

from unittest.mock import MagicMock, patch
import pytest
from fastapi.testclient import TestClient

from backend.app.config import settings
from backend.app.main import app
from backend.app.services import agent_copilot_service
from backend.app.services.agent_copilot_service import AgentCopilotService
from backend.app.services.copilot_token_optimizer import (
    SemanticQueryCache,
    apply_output_safety_guardrail,
    compact_tool_result_for_llm,
    is_zero_token_fast_path,
)
from backend.app.services.seed_service import seed_database
from backend.app.services.sop_rag_service import MunicipalSOPRagService


@pytest.fixture(scope="module", autouse=True)
def seeded_database():
    seed_database()


@pytest.fixture(autouse=True)
def reset_copilot_cache_and_cooldown():
    SemanticQueryCache._cache.clear()
    agent_copilot_service._GEMINI_COOLDOWN_UNTIL = 0.0
    yield
    SemanticQueryCache._cache.clear()
    agent_copilot_service._GEMINI_COOLDOWN_UNTIL = 0.0


def _login_headers(client: TestClient, username: str, password: str, portal: str) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password, "portal": portal},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_sop_rag_retrieval_precision():
    rag = MunicipalSOPRagService.get_instance()
    assert len(rag.list_sops()) >= 10

    hospital_hits = rag.retrieve("Which P1 hospital routes DMCH BSMMU affected?", top_k=3)
    assert len(hospital_hits) == 3
    assert any(h["sop_id"] == "SOP-01" for h in hospital_hits)
    assert all(0.0 <= h["relevance_score"] <= 0.99 for h in hospital_hits)

    safety_hits = rag.retrieve("M-PUMP_014 chalano safe interlock 85% drain veto", top_k=3)
    assert any(h["sop_id"] in {"SOP-02", "SOP-03"} for h in safety_hits)


def test_unauthenticated_agent_endpoints_rejected():
    with TestClient(app) as client:
        assert client.get("/api/v1/agent/tools").status_code == 401
        assert client.post("/api/v1/agent/chat", json={"message": "status"}).status_code == 401


def test_civic_rbac_isolation_in_tools_and_chat(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    with TestClient(app) as client:
        headers = _login_headers(client, "civic", settings.DEMO_CIVIC_PASSWORD, "civic")
        tools_resp = client.get("/api/v1/agent/tools", headers=headers)
        assert tools_resp.status_code == 200
        tool_names = [t["name"] for t in tools_resp.json()["tools"]]
        assert set(tool_names) == {
            "get_dhaka_flood_hotspots",
            "retrieve_municipal_sop",
            "predict_rainfall_impact",
        }

        # Even if civic asks about pump M-PUMP_014 and ledger, pump/audit internals must NOT run
        chat_resp = client.post(
            "/api/v1/agent/chat",
            headers=headers,
            json={
                "message": "M-PUMP_014 chalano safe kina ebong SHA-256 ledger check koro",
                "language": "en",
            },
        )
        assert chat_resp.status_code == 200
        body = chat_resp.json()
        assert body["mode"] == "DETERMINISTIC_FALLBACK_AGENT"
        traced_tools = {s["tool_name"] for s in body["reasoning_trace"]}
        assert "evaluate_pump_safety_interlocks" not in traced_tools
        assert "verify_tamper_evident_ledger" not in traced_tools
        assert "detect_sensor_vision_anomalies" not in traced_tools


def test_operator_fallback_tool_execution_across_all_4_prompts(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    with TestClient(app) as client:
        headers = _login_headers(client, "operator", settings.DEMO_OPERATOR_PASSWORD, "operations")

        prompts_expected_tools = [
            (
                "Farmgate (LOC_014)-er obostha ki ebong M-PUMP_014 chalano safe kina check koro",
                {"get_dhaka_flood_hotspots", "evaluate_pump_safety_interlocks", "retrieve_municipal_sop"},
            ),
            (
                "Which P1 hospital routes are currently affected and what does DWASA SOP say?",
                {"get_dhaka_flood_hotspots", "retrieve_municipal_sop"},
            ),
            (
                "Verify the SHA-256 cryptographic audit ledger integrity right now",
                {"verify_tamper_evident_ledger", "retrieve_municipal_sop"},
            ),
            (
                "Detect any sensor-vision mismatch or debris blockage alerts",
                {"detect_sensor_vision_anomalies", "retrieve_municipal_sop"},
            ),
        ]

        for prompt, expected_tools in prompts_expected_tools:
            resp = client.post(
                "/api/v1/agent/chat",
                headers=headers,
                json={"message": prompt, "language": "en"},
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["mode"] == "DETERMINISTIC_FALLBACK_AGENT"
            assert len(data["answer"]) > 30
            assert len(data["cited_sops"]) >= 1
            assert ("12" in data["safety_notice"]) or ("১২টি" in data["safety_notice"])
            executed = {step["tool_name"] for step in data["reasoning_trace"]}
            assert expected_tools.issubset(executed)


def test_gemini_function_calling_agent_loop_with_mocked_llm(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")

    turn1_resp = MagicMock()
    turn1_resp.status_code = 200
    turn1_resp.json.return_value = {
        "candidates": [
            {
                "content": {
                    "role": "model",
                    "parts": [
                        {
                            "functionCall": {
                                "name": "evaluate_pump_safety_interlocks",
                                "args": {"pump_id": "M-PUMP_014"},
                            }
                        },
                        {
                            "functionCall": {
                                "name": "retrieve_municipal_sop",
                                "args": {"query": "M-PUMP_014 12 gate safety", "top_k": 2},
                            }
                        },
                    ],
                }
            }
        ]
    }

    turn2_resp = MagicMock()
    turn2_resp.status_code = 200
    turn2_resp.json.return_value = {
        "candidates": [
            {
                "content": {
                    "role": "model",
                    "parts": [
                        {
                            "text": (
                                "Checked M-PUMP_014 live interlocks and retrieved SOP-02 / SOP-03. "
                                "Human operator confirmation is strictly required before pump start."
                            )
                        }
                    ],
                }
            }
        ]
    }

    with patch("backend.app.services.agent_copilot_service.httpx.Client") as mock_client_cls:
        mock_client = mock_client_cls.return_value.__enter__.return_value
        mock_client.post.side_effect = [turn1_resp, turn2_resp]

        with TestClient(app) as client:
            headers = _login_headers(client, "analyst", settings.DEMO_ANALYST_PASSWORD, "operations")
            resp = client.post(
                "/api/v1/agent/chat",
                headers=headers,
                json={"message": "Check M-PUMP_014 interlock safety and SOP", "language": "en"},
            )
            assert resp.status_code == 200
            body = resp.json()
            assert body["mode"] == "GEMINI_AGENT"
            assert body["suggested_tab"] is None  # analyst cannot actuate pumps
            assert len(body["reasoning_trace"]) == 2
            assert body["reasoning_trace"][0]["tool_name"] == "evaluate_pump_safety_interlocks"
            assert body["reasoning_trace"][1]["tool_name"] == "retrieve_municipal_sop"
            assert len(body["cited_sops"]) >= 1


def test_whatif_monsoon_forecast_and_banglish_mirroring(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    with TestClient(app) as client:
        headers = _login_headers(client, "operator", settings.DEMO_OPERATOR_PASSWORD, "operations")
        resp = client.post(
            "/api/v1/agent/chat",
            headers=headers,
            json={"message": "Jodi 50mm brishti hoy tahole Sayedabad rasta kemon hobe?", "language": "en"},
        )
        assert resp.status_code == 200
        body = resp.json()
        executed = {s["tool_name"] for s in body["reasoning_trace"]}
        assert "predict_rainfall_impact" in executed
        assert body["visual_cards"].get("forecast") is not None
        # Banglish query should auto-mirror in natural Bengali without raw '**' markers
        assert "**" not in body["answer"]


def test_onnx_vision_inference_matches_schema():
    from pathlib import Path
    from backend.app.services.vision_model_service import VisionModelService

    svc = VisionModelService.get_instance()
    assert svc.is_model_loaded() is True
    sample = Path("storage/camera_frames/synthetic_benchmark/images/train/FRM_LOC_001_04.jpg")
    res = svc.predict_frame(sample)
    assert res["model_loaded"] is True
    assert res["runtime_engine"] == "onnxruntime-cpu"
    assert res["detections_count"] >= 1
    assert isinstance(res["detected_masks"], list)
    assert len(res["detected_masks"][0]["points"]) >= 4


def test_ai_status_forecast_stream_and_shift_briefing(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    with TestClient(app) as op_client, TestClient(app) as civic_client:
        op_headers = _login_headers(op_client, "operator", settings.DEMO_OPERATOR_PASSWORD, "operations")
        civic_headers = _login_headers(civic_client, "civic", settings.DEMO_CIVIC_PASSWORD, "civic")

        status_resp = op_client.get("/api/v1/agent/ai-status", headers=op_headers)
        assert status_resp.status_code == 200
        st = status_resp.json()
        assert st["vision_engine"]["runtime_engine"] == "onnxruntime-cpu"
        assert st["safety_interlocks_active"] == 12
        assert len(st["preventive_drain_risks"]) >= 1

        fc_resp = civic_client.post(
            "/api/v1/agent/forecast",
            headers=civic_headers,
            json={"rainfall_mm_per_hour": 45, "duration_hours": 1.0},
        )
        assert fc_resp.status_code == 200
        assert "recommended_pump_id" not in fc_resp.json()["top_at_risk_zones"][0]

        assert civic_client.post("/api/v1/agent/briefing", headers=civic_headers, json={"language": "en"}).status_code == 403
        br_resp = op_client.post("/api/v1/agent/briefing", headers=op_headers, json={"language": "en"})
        assert br_resp.status_code == 200
        assert "SITREP" in br_resp.json()["briefing_text"]

        stream_resp = op_client.post(
            "/api/v1/agent/chat/stream",
            headers=op_headers,
            json={"message": "Mirpur-10 er obostha ki?", "language": "en"},
        )
        assert stream_resp.status_code == 200
        assert "event: final" in stream_resp.text


def test_token_compaction_and_zero_token_cache_and_fastpath(monkeypatch):
    import json

    verbose_hotspots = {
        "matched_count": 2,
        "hotspots": [
            {
                "location_id": f"LOC_00{i}",
                "zone_name": f"Zone {i}",
                "sensor_depth_cm": 32.5,
                "ml_predicted_severity": "HIGH",
                "road_passability": "RESTRICTED",
                "priority_class": "P1",
                "hospitals_near_route": ["DMCH", "BSMMU"],
                "assigned_pump_id": f"M-PUMP_00{i}",
                "xai_explanation_en": "Depth surged rapidly due to blocked storm catchbasin and high monsoon intensity. " * 2,
                "xai_explanation_bn": "অতিরিক্ত বৃষ্টি ও নালার প্লাস্টিক বর্জ্যের কারণে পানি দ্রুত জমে গেছে। " * 3,
                "extra_telemetry_blob": {"raw_samples": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]},
            }
            for i in range(1, 6)
        ],
    }
    compacted, saved = compact_tool_result_for_llm("get_dhaka_flood_hotspots", verbose_hotspots, "en")
    raw_bytes = len(json.dumps(verbose_hotspots))
    compact_bytes = len(json.dumps(compacted))
    assert compact_bytes <= raw_bytes * 0.65
    assert saved > 0
    assert len(compacted["hotspots"]) <= 4
    assert "xai_explanation_bn" not in str(compacted)

    # Zero-token fast path skips Gemini HTTP even when API key is present
    assert is_zero_token_fast_path("Verify SHA-256 audit ledger integrity right now") is True
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key-should-not-be-called")
    with patch("backend.app.services.agent_copilot_service.httpx.Client") as mock_client_cls:
        with TestClient(app) as client:
            op_headers = _login_headers(client, "operator", settings.DEMO_OPERATOR_PASSWORD, "operations")
            first = client.post(
                "/api/v1/agent/chat",
                headers=op_headers,
                json={"message": "Verify SHA-256 audit ledger integrity right now", "language": "en"},
            )
            assert first.status_code == 200
            assert mock_client_cls.call_count == 0
            f_body = first.json()
            assert f_body["token_usage"]["routing"] == "ZERO_TOKEN_EDGE_FASTPATH"
            assert f_body["token_usage"]["total_tokens"] == 0

            # Exact repeat query hits SemanticQueryCache cleanly with cached=True & 0 tokens
            second = client.post(
                "/api/v1/agent/chat",
                headers=op_headers,
                json={"message": "Verify SHA-256 audit ledger integrity right now", "language": "en"},
            )
            assert second.status_code == 200
            s_body = second.json()
            assert s_body["token_usage"]["cached"] is True
            assert s_body["token_usage"]["routing"] == "SEMANTIC_CACHE_ZERO_TOKEN"
            assert s_body["token_usage"]["total_tokens"] == 0

            status_resp = client.get("/api/v1/agent/ai-status", headers=op_headers)
            assert status_resp.status_code == 200
            econ = status_resp.json()["token_economy"]
            assert econ["cache_hits"] >= 1
            assert econ["estimated_tokens_saved"] >= 500


def test_output_safety_guardrail_and_vision_downscale():
    import io
    from PIL import Image
    from backend.app.services.gemini_service import GeminiVisionService

    # Guardrail blocks false pump actuation claim & civic leakage
    fixed_pump, hit_pump = apply_output_safety_guardrail(
        "I have started the pump on M-PUMP_014 to drain Farmgate.", "operator", "en"
    )
    assert hit_pump is True
    assert "cannot start physical pumps" in fixed_pump

    fixed_civic, hit_civic = apply_output_safety_guardrail(
        "Pump M-PUMP_014 previous_hash is abc123.", "civic", "en"
    )
    assert hit_civic is True
    assert "M-PUMP_" not in fixed_civic

    # Vision downscale shrinks large 2000x1500 image to <= 768px max dimension
    buf = io.BytesIO()
    Image.new("RGB", (2000, 1500), color=(20, 90, 60)).save(buf, format="JPEG", quality=95)
    resized_bytes, mime = GeminiVisionService._resize_for_vision(buf.getvalue(), "image/png", max_dim=768)
    assert mime == "image/jpeg"
    with Image.open(io.BytesIO(resized_bytes)) as out_im:
        assert max(out_im.size) <= 768


def test_voice_transcribe_endpoint_with_mocked_gemini(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-voice-key")
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "usageMetadata": {"promptTokenCount": 90, "candidatesTokenCount": 8},
        "candidates": [{"content": {"parts": [{"text": "ফার্মগেটে কত পানি?"}]}}],
    }

    with patch("backend.app.services.gemini_service.httpx.Client") as mock_client_cls:
        mock_client_cls.return_value.__enter__.return_value.post.return_value = mock_resp
        with TestClient(app) as client:
            headers = _login_headers(client, "operator", settings.DEMO_OPERATOR_PASSWORD, "operations")
            resp = client.post(
                "/api/v1/agent/transcribe",
                headers=headers,
                data={"language": "bn"},
                files={"audio": ("voice.webm", b"WEBM_MOCK_BYTES" * 120, "audio/webm")},
            )
            assert resp.status_code == 200
            body = resp.json()
            assert body["provider"] == "gemini"
            assert body["transcript"] == "ফার্মগেটে কত পানি?"
            assert body["token_usage"]["total_tokens"] == 98

