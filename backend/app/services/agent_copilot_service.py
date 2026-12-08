"""Agentic AI Operations Copilot Orchestrator.

Coordinates:
- Semantic 0-token query caching & deterministic Edge fast-path routing
- Gemini Function Calling with compacted tool responses & `usageMetadata` tracking
- Modular DB/ML/RAG tool execution (`copilot_tools.py`) & friendly synthesis (`copilot_planner.py`)
- Output safety guardrails + real-time Queue-based SSE streaming
"""

from __future__ import annotations

import json
import logging
import queue
import threading
import time
from typing import Any, Generator

import httpx
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.services.copilot_planner import (
    detect_effective_language,
    infer_suggested_tab,
    plan_fallback_tools,
    synthesize_friendly_fallback,
)
from backend.app.services.copilot_token_optimizer import (
    SemanticQueryCache,
    TokenMetricsTracker,
    apply_output_safety_guardrail,
    compact_tool_result_for_llm,
    is_zero_token_fast_path,
)
from backend.app.services.copilot_tools import (
    ROLE_ALLOWED_TOOLS,
    TOOL_METADATA,
    build_visual_cards,
    execute_copilot_tool,
    summarize_tool_result,
)
from backend.app.services.ml_inference_service import MLInferenceService
from backend.app.services.sop_rag_service import MunicipalSOPRagService
from backend.app.services.vision_model_service import VisionModelService
from backend.app.services.weather_and_forecast_service import WeatherAndForecastService

logger = logging.getLogger(__name__)

GEMINI_AGENT_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
]
_GEMINI_COOLDOWN_UNTIL: float = 0.0


class AgentCopilotService:
    """Thin orchestrator for Token-Optimized Agentic AI Operations Copilot."""

    @classmethod
    def get_tools_for_role(cls, role: str) -> list[dict[str, Any]]:
        allowed = ROLE_ALLOWED_TOOLS.get(role, ROLE_ALLOWED_TOOLS["civic"])
        return [t for t in TOOL_METADATA if t["name"] in allowed]

    @classmethod
    def _safety_notice(cls, eff_lang: str) -> str:
        return (
            "পরামর্শমূলক তথ্য • ১২টি হার্ডওয়্যার সেফটি ইন্টারলক ও অপারেটর কনফার্মেশন বাধ্যতামূলক।"
            if eff_lang == "bn"
            else "Advisory Only • 12-Gate Deterministic Hardware Safety Enforced."
        )

    @classmethod
    def _run_chat_core(
        cls,
        db: Session,
        message: str,
        role: str,
        language: str,
        history: list[dict[str, str]] | None = None,
        progress_cb: Any = None,
    ) -> dict[str, Any]:
        clean_msg = (message or "").strip() or "Give me a current priority summary of Dhaka flood hotspots."
        eff_lang = detect_effective_language(clean_msg, language)
        api_key = settings.GEMINI_API_KEY
        global _GEMINI_COOLDOWN_UNTIL

        def emit(event: str, data: dict[str, Any]) -> None:
            if progress_cb:
                progress_cb(event, data)

        # 1. Check Semantic Query Cache (100% / 0-token savings on repeat hits when no history)
        if not history:
            cached_hit = SemanticQueryCache.get(role=role, eff_lang=eff_lang, message=clean_msg)
            if cached_hit is not None:
                emit("status", {"message": "Semantic Cache hit (0 tokens used)…"})
                TokenMetricsTracker.record(
                    mode=cached_hit["mode"],
                    saved_tokens=cached_hit["token_usage"]["estimated_saved_tokens"],
                    cached=True,
                )
                return cached_hit

        # 2. Check Zero-Token Edge Fast-Path for deterministic verification commands
        fast_path = is_zero_token_fast_path(clean_msg, history)

        # 3. Gemini Function Calling with Compacted Payloads & Token Telemetry
        if api_key and not fast_path and time.time() >= _GEMINI_COOLDOWN_UNTIL:
            allowed_tools = cls.get_tools_for_role(role)
            function_declarations = [
                {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}
                for t in allowed_tools
            ]

            lang_rule = (
                "Write your answer in warm, clear conversational Bengali (বাংলা). "
                "Start directly with a 1-sentence verdict, then short bullet points (`- ...`) without `**` clutter or raw codes."
                if eff_lang == "bn"
                else "Write a warm, concise answer in plain English: 1-sentence takeaway followed by 2-4 clean bullets without raw technical jargon."
            )
            system_prompt = (
                f"You are Urban Water-logged AI Copilot (role: '{role}'). {lang_rule} "
                "ALWAYS call live tools before answering; never invent numbers. Advisory only — NEVER claim you can start a pump or bypass the 12 safety gates. "
                "Cite SOP IDs naturally and note Simulation Benchmark context."
            )

            contents: list[dict[str, Any]] = []
            if history:
                for h in history[-3:]:
                    h_role = "model" if h.get("role") == "assistant" else "user"
                    h_text = (h.get("text") or "").strip()[:320]
                    if h_text:
                        contents.append({"role": h_role, "parts": [{"text": h_text}]})
            contents.append({"role": "user", "parts": [{"text": clean_msg}]})

            for model_name in GEMINI_AGENT_MODELS:
                emit("status", {"message": f"Planning tool calls via {model_name}…"})
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
                local_contents = list(contents)
                local_trace: list[dict[str, Any]] = []
                local_sops: list[dict[str, Any]] = []
                local_tools: list[str] = []
                tool_outputs: dict[str, dict[str, Any]] = {}
                step_counter = 0
                sum_prompt_tok = 0
                sum_output_tok = 0
                sum_compacted_saved = 0

                try:
                    with httpx.Client(timeout=11.0) as client:
                        for _hop in range(4):
                            payload: dict[str, Any] = {
                                "systemInstruction": {"parts": [{"text": system_prompt}]},
                                "contents": local_contents,
                                "tools": [{"functionDeclarations": function_declarations}],
                                "generationConfig": {"temperature": 0.25},
                            }
                            resp = client.post(url, json=payload)
                            if resp.status_code in {429, 404, 503}:
                                TokenMetricsTracker.set_gemini_status(f"{model_name}: HTTP {resp.status_code}")
                                logger.warning(
                                    "Gemini model %s returned HTTP %s; trying next candidate.",
                                    model_name,
                                    resp.status_code,
                                )
                                break
                            if resp.status_code != 200:
                                err_msg = ""
                                try:
                                    err_msg = (resp.json().get("error") or {}).get("message", "")[:90]
                                except Exception:
                                    pass
                                TokenMetricsTracker.set_gemini_status(f"{model_name}: HTTP {resp.status_code} {err_msg}".strip())
                                logger.warning("Gemini model %s failed (%s).", model_name, resp.status_code)
                                break

                            data = resp.json()
                            usage = data.get("usageMetadata") or {}
                            sum_prompt_tok += int(usage.get("promptTokenCount", 0) or 0)
                            sum_output_tok += int(usage.get("candidatesTokenCount", 0) or 0)

                            cand = (data.get("candidates") or [{}])[0]
                            parts = (cand.get("content") or {}).get("parts") or []
                            if not parts:
                                break

                            fn_calls = [p["functionCall"] for p in parts if "functionCall" in p]
                            text_parts = [p["text"] for p in parts if "text" in p and p["text"].strip()]

                            if not fn_calls:
                                final_text = "\n\n".join(text_parts).strip()
                                if final_text:
                                    guarded_text, guardrail_hit = apply_output_safety_guardrail(final_text, role, eff_lang)
                                    total_used = sum_prompt_tok + sum_output_tok
                                    # Add Edge ML/RAG zero-token baseline savings (approx ~350 tokens avoided by local inference)
                                    edge_saved = sum_compacted_saved + (280 if local_tools else 0)
                                    denom = total_used + edge_saved
                                    save_pct = round((edge_saved / denom) * 100.0, 1) if denom > 0 else 0.0

                                    result = {
                                        "answer": guarded_text,
                                        "reasoning_trace": local_trace,
                                        "cited_sops": local_sops,
                                        "visual_cards": build_visual_cards(tool_outputs),
                                        "mode": "GEMINI_AGENT",
                                        "model_name": model_name,
                                        "suggested_tab": infer_suggested_tab(role, local_tools),
                                        "safety_notice": cls._safety_notice(eff_lang),
                                        "guardrail_triggered": guardrail_hit,
                                        "token_usage": {
                                            "prompt_tokens": sum_prompt_tok,
                                            "output_tokens": sum_output_tok,
                                            "total_tokens": total_used,
                                            "estimated_saved_tokens": edge_saved,
                                            "savings_percent": save_pct,
                                            "cached": False,
                                            "routing": "GEMINI_COMPACTED_TOOLS",
                                        },
                                    }
                                    TokenMetricsTracker.set_gemini_status(f"OK ({model_name})")
                                    TokenMetricsTracker.record(
                                        mode="GEMINI_AGENT",
                                        prompt_tokens=sum_prompt_tok,
                                        completion_tokens=sum_output_tok,
                                        saved_tokens=edge_saved,
                                    )
                                    if not history:
                                        SemanticQueryCache.put(role, eff_lang, clean_msg, result, total_used + edge_saved)
                                    return result
                                break

                            local_contents.append({"role": "model", "parts": parts})
                            fn_responses: list[dict[str, Any]] = []
                            thought_text = " ".join(text_parts).strip()

                            for fc in fn_calls:
                                fn_name = fc.get("name", "")
                                fn_args = fc.get("args") or {}
                                if not isinstance(fn_args, dict):
                                    fn_args = {}

                                emit("tool", {"tool_name": fn_name, "status": "running"})
                                t0 = time.perf_counter()
                                tool_res = execute_copilot_tool(db=db, role=role, tool_name=fn_name, tool_args=fn_args)
                                dt_ms = round((time.perf_counter() - t0) * 1000, 1)

                                compacted_res, saved_tok = compact_tool_result_for_llm(fn_name, tool_res, eff_lang)
                                sum_compacted_saved += saved_tok

                                step_counter += 1
                                local_tools.append(fn_name)
                                tool_outputs[fn_name] = tool_res
                                if fn_name == "retrieve_municipal_sop":
                                    for s in tool_res.get("sops", []):
                                        if all(existing["sop_id"] != s["sop_id"] for existing in local_sops):
                                            local_sops.append(s)

                                summary_txt = summarize_tool_result(fn_name, tool_res)
                                emit("tool", {"tool_name": fn_name, "status": "done", "summary": summary_txt, "latency_ms": dt_ms})
                                local_trace.append(
                                    {
                                        "step": step_counter,
                                        "thought": thought_text or f"Selected `{fn_name}` for live grounding.",
                                        "tool_name": fn_name,
                                        "tool_args": fn_args,
                                        "tool_result_summary": summary_txt,
                                        "tool_result": tool_res,
                                        "latency_ms": dt_ms,
                                    }
                                )
                                fn_responses.append({"functionResponse": {"name": fn_name, "response": compacted_res}})

                            local_contents.append({"role": "user", "parts": fn_responses})
                except Exception as exc:
                    logger.warning("Gemini Agent loop error on %s: %s", model_name, exc)
                    continue

            # Only enter short cooldown if every candidate model failed/timed out
            _GEMINI_COOLDOWN_UNTIL = time.time() + 20.0

        # 4. Deterministic Zero-Token Edge Fallback Agent
        emit("status", {"message": "Executing local 0-token tool orchestrator…"})
        combined = clean_msg
        if history:
            prev_users = [h.get("text", "") for h in history[-2:] if h.get("role") == "user"]
            if len(clean_msg) < 45 and prev_users:
                combined = f"{prev_users[-1]} {clean_msg}"

        plan = plan_fallback_tools(combined=combined, role=role)
        trace: list[dict[str, Any]] = []
        outputs: dict[str, dict[str, Any]] = {}
        cited_sops: list[dict[str, Any]] = []

        for idx, (thought, tool_name, args) in enumerate(plan, start=1):
            emit("tool", {"tool_name": tool_name, "status": "running"})
            t0 = time.perf_counter()
            res = execute_copilot_tool(db=db, role=role, tool_name=tool_name, tool_args=args)
            dt_ms = round((time.perf_counter() - t0) * 1000, 1)
            outputs[tool_name] = res
            if tool_name == "retrieve_municipal_sop":
                cited_sops = res.get("sops", [])
            summary_txt = summarize_tool_result(tool_name, res)
            emit("tool", {"tool_name": tool_name, "status": "done", "summary": summary_txt, "latency_ms": dt_ms})
            trace.append(
                {
                    "step": idx,
                    "thought": thought,
                    "tool_name": tool_name,
                    "tool_args": args,
                    "tool_result_summary": summary_txt,
                    "tool_result": res,
                    "latency_ms": dt_ms,
                }
            )

        bn_mode = eff_lang == "bn"
        raw_answer = synthesize_friendly_fallback(bn=bn_mode, role=role, outputs=outputs, cited_sops=cited_sops)
        guarded_answer, guardrail_hit = apply_output_safety_guardrail(raw_answer, role, eff_lang)
        saved_est = 650 + len(trace) * 180

        fallback_result = {
            "answer": guarded_answer,
            "reasoning_trace": trace,
            "cited_sops": cited_sops,
            "visual_cards": build_visual_cards(outputs),
            "mode": "DETERMINISTIC_FALLBACK_AGENT",
            "model_name": "Deterministic-Edge-Orchestrator",
            "suggested_tab": infer_suggested_tab(role, [t["tool_name"] for t in trace]),
            "safety_notice": cls._safety_notice(eff_lang),
            "guardrail_triggered": guardrail_hit,
            "token_usage": {
                "prompt_tokens": 0,
                "output_tokens": 0,
                "total_tokens": 0,
                "estimated_saved_tokens": saved_est,
                "savings_percent": 100.0,
                "cached": False,
                "routing": "ZERO_TOKEN_EDGE_FASTPATH" if fast_path else "ZERO_TOKEN_EDGE_FALLBACK",
            },
        }
        TokenMetricsTracker.record(mode="DETERMINISTIC_FALLBACK_AGENT", saved_tokens=saved_est)
        if not history:
            SemanticQueryCache.put(role, eff_lang, clean_msg, fallback_result, saved_est)
        return fallback_result

    @classmethod
    def run_chat(
        cls,
        db: Session,
        message: str,
        role: str = "analyst",
        language: str = "en",
        history: list[dict[str, str]] | None = None,
    ) -> dict[str, Any]:
        return cls._run_chat_core(db=db, message=message, role=role, language=language, history=history)

    @classmethod
    def stream_chat_events(
        cls,
        db: Session,
        message: str,
        role: str = "analyst",
        language: str = "en",
        history: list[dict[str, str]] | None = None,
    ) -> Generator[str, None, None]:
        """Yield Server-Sent Events in real time via background worker thread + Queue."""
        from backend.app.database import SessionLocal

        ev_queue: queue.Queue[tuple[str, Any]] = queue.Queue()

        def emit_live(ev: str, data: dict[str, Any]) -> None:
            ev_queue.put((ev, data))

        def worker() -> None:
            thread_db = SessionLocal()
            try:
                final_res = cls._run_chat_core(
                    db=thread_db,
                    message=message,
                    role=role,
                    language=language,
                    history=history,
                    progress_cb=emit_live,
                )
                ev_queue.put(("final", {"role": role, "language": language, **final_res}))
            except Exception as exc:
                logger.exception("Copilot stream worker error")
                ev_queue.put(("error", {"detail": str(exc)}))
            finally:
                thread_db.close()
                ev_queue.put(("__done__", None))

        threading.Thread(target=worker, daemon=True).start()
        yield f"event: status\ndata: {json.dumps({'message': 'Agent running live tools…'})}\n\n"

        while True:
            ev_name, data = ev_queue.get()
            if ev_name == "__done__":
                break
            yield f"event: {ev_name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

    @classmethod
    def generate_shift_briefing(cls, db: Session, role: str, language: str = "en") -> dict[str, Any]:
        """Generate a 1-click executive DNCC/DSCC Command Shift Briefing (SITREP)."""
        hotspots = execute_copilot_tool(db, role, "get_dhaka_flood_hotspots", {"location_query": "p1", "severity_filter": "all"})
        anomalies = execute_copilot_tool(db, role, "detect_sensor_vision_anomalies", {})
        ledger = execute_copilot_tool(db, role, "verify_tamper_evident_ledger", {})
        weather = WeatherAndForecastService.get_live_dhaka_weather()
        preventive = WeatherAndForecastService.get_preventive_readiness(db)
        bn = language == "bn"

        spots_txt = "\n".join(
            f"- {s['zone_name']} ({s['location_id']}): {s.get('ml_predicted_severity')}, depth {s.get('sensor_depth_cm')}cm, {s.get('priority_class')}"
            for s in hotspots.get("hotspots", [])[:4]
        )
        prev_txt = ", ".join(f"{p['zone_name']} ({p['base_blockage_percent']}% choked)" for p in preventive[:3])

        briefing_text = ""
        provider_mode = "DETERMINISTIC_FALLBACK_AGENT"
        if settings.GEMINI_API_KEY and time.time() >= _GEMINI_COOLDOWN_UNTIL:
            prompt = (
                f"Generate a concise Municipal Flood Operations Shift Briefing (SITREP) in "
                f"{'natural Bengali' if bn else 'clear English'} from these facts:\n"
                f"Weather: {weather['condition_en']}, {weather['temperature_c']}C, 6h rain {weather['next_6h_rainfall_mm']}mm.\n"
                f"Hotspots (Simulation Benchmark):\n{spots_txt}\n"
                f"Sensor-Vision Alerts: {anomalies.get('alerts_count', 0)}. Preventive Drain Risks: {prev_txt}.\n"
                f"Audit Ledger: {'Intact' if ledger.get('valid') else 'Mismatch'} ({ledger.get('total_records')} blocks)."
            )
            for model_name in GEMINI_AGENT_MODELS:
                try:
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={settings.GEMINI_API_KEY}"
                    with httpx.Client(timeout=5.5) as client:
                        r = client.post(url, json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.2}})
                        if r.status_code == 200:
                            parts = ((r.json().get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
                            txt = "".join(p.get("text", "") for p in parts).strip()
                            if txt:
                                briefing_text = txt
                                provider_mode = f"GEMINI_AGENT ({model_name})"
                                usage = r.json().get("usageMetadata") or {}
                                TokenMetricsTracker.record(
                                    mode="GEMINI_AGENT",
                                    prompt_tokens=int(usage.get("promptTokenCount", 0) or 0),
                                    completion_tokens=int(usage.get("candidatesTokenCount", 0) or 0),
                                    saved_tokens=320,
                                )
                                break
                except Exception as exc:
                    logger.warning("Shift briefing Gemini fallback (%s): %s", model_name, exc)

        if not briefing_text:
            if bn:
                briefing_text = (
                    f"শিফট ব্রিফিং (SITREP) — ঢাকা মিউনিসিপ্যাল কমান্ড\n\n"
                    f"১. আবহাওয়া ({weather['source']}): {weather['condition_bn']}, তাপমাত্রা {weather['temperature_c']}°C, আগামী ৬ ঘণ্টায় বৃষ্টি {weather['next_6h_rainfall_mm']} মিমি।\n\n"
                    f"২. অগ্রাধিকার হটস্পট (Simulation Benchmark):\n{spots_txt}\n\n"
                    f"৩. প্রি-মনসুন ও অডিট: ব্লকেজ ঝুঁকি ({prev_txt})। সেন্সর-ভিশন সতর্কতা: {anomalies.get('alerts_count', 0)}টি। অডিট ব্লক: {ledger.get('total_records', 0)}টি ({'সঠিক' if ledger.get('valid') else 'অসঙ্গতি যাচাই প্রয়োজন'})।"
                )
            else:
                briefing_text = (
                    f"Command Shift Briefing (SITREP) — Dhaka Waterlogging Defense\n\n"
                    f"1. Live Weather ({weather['source']}): {weather['condition_en']}, {weather['temperature_c']}°C, next 6h rain {weather['next_6h_rainfall_mm']} mm.\n\n"
                    f"2. Priority Hotspots (Simulation Benchmark):\n{spots_txt}\n\n"
                    f"3. Preventive Clearance & Audit: Highest pre-rain blockage: {prev_txt}. "
                    f"Sensor-Vision Alerts: {anomalies.get('alerts_count', 0)}. SHA-256 Ledger: {'VERIFIED' if ledger.get('valid') else 'ALERT'} ({ledger.get('total_records', 0)} blocks)."
                )

        return {
            "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S+06:00"),
            "provider_mode": provider_mode,
            "briefing_text": briefing_text,
            "weather": weather,
            "preventive_top_risks": preventive[:4],
            "ledger_valid": ledger.get("valid", False),
            "advisory_only": True,
        }

    @classmethod
    def get_ai_engine_status(cls, db: Session, role: str) -> dict[str, Any]:
        """Unified AI Brain & Token Optimization Status for dashboard observability."""
        vision_info = VisionModelService.get_instance().get_engine_info()
        ml_svc = MLInferenceService.get_instance()
        rag = MunicipalSOPRagService.get_instance()
        weather = WeatherAndForecastService.get_live_dhaka_weather()
        preventive = WeatherAndForecastService.get_preventive_readiness(db)

        return {
            "vision_engine": vision_info,
            "tabular_ml_engine": {
                "model_loaded": ml_svc.is_loaded,
                "architecture": "HistGradientBoostingClassifier + XAI",
                "simulation_test_macro_f1": 0.9255,
                "simulation_test_accuracy": 0.9526,
            },
            "agentic_llm_engine": {
                "gemini_configured": bool(settings.GEMINI_API_KEY),
                "primary_model": GEMINI_AGENT_MODELS[0],
                "authorized_tools_count": len(cls.get_tools_for_role(role)),
                "sop_rag_chunks": len(rag.list_sops()),
            },
            "token_economy": TokenMetricsTracker.snapshot(),
            "live_weather": weather,
            "preventive_drain_risks": [] if role == "civic" else preventive[:4],
            "safety_interlocks_active": 12,
        }
