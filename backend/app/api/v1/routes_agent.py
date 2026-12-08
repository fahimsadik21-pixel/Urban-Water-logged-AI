"""Agentic AI Operations Copilot API routes (Chat, SSE Stream, What-If Forecast, SITREP & AI Status)."""

from __future__ import annotations

from typing import Any, Literal
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.models.auth import User
from backend.app.services.agent_copilot_service import AgentCopilotService
from backend.app.services.auth_service import get_current_user, require_roles
from backend.app.services.gemini_service import GeminiVisionService
from backend.app.services.sop_rag_service import MunicipalSOPRagService
from backend.app.services.weather_and_forecast_service import WeatherAndForecastService

router = APIRouter(prefix="/agent", tags=["Agentic AI Copilot"])


class ChatHistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str


class AgentChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: Literal["en", "bn"] = "en"
    history: list[ChatHistoryTurn] = Field(default_factory=list)


class ForecastRequest(BaseModel):
    rainfall_mm_per_hour: float = Field(40.0, ge=0.0, le=150.0)
    duration_hours: float = Field(1.0, ge=0.25, le=6.0)
    location_query: str = ""


class BriefingRequest(BaseModel):
    language: Literal["en", "bn"] = "en"


@router.get("/tools", summary="List Available Agentic MCP & SOP RAG Tools")
def list_agent_tools(current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Return authorized MCP tools and Municipal SOP metadata for the authenticated role."""
    tools = AgentCopilotService.get_tools_for_role(current_user.role)
    sops = MunicipalSOPRagService.get_instance().list_sops()
    return {
        "role": current_user.role,
        "tools_count": len(tools),
        "tools": tools,
        "sop_corpus_count": len(sops),
        "sop_corpus": sops,
        "advisory_only": True,
    }


@router.post("/chat", summary="Invoke Agentic AI Operations Copilot")
def chat_with_copilot(
    payload: AgentChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Run multi-step Gemini Function Calling (or deterministic fallback) against live telemetry & SOP RAG."""
    history_dicts = [{"role": t.role, "text": t.text} for t in payload.history]
    result = AgentCopilotService.run_chat(
        db=db,
        message=payload.message,
        role=current_user.role,
        language=payload.language,
        history=history_dicts,
    )
    return {
        "role": current_user.role,
        "language": payload.language,
        **result,
    }


@router.post("/chat/stream", summary="Stream Live Agentic AI Tool Progress & Response (SSE)")
def stream_chat_with_copilot(
    payload: AgentChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Stream Server-Sent Events showing real-time tool execution trace followed by the final Copilot answer."""
    history_dicts = [{"role": t.role, "text": t.text} for t in payload.history]
    gen = AgentCopilotService.stream_chat_events(
        db=db,
        message=payload.message,
        role=current_user.role,
        language=payload.language,
        history=history_dicts,
    )
    return StreamingResponse(gen, media_type="text/event-stream")


@router.get("/ai-status", summary="Multi-Model AI Brain, ONNX Vision & Live Weather Telemetry")
def get_ai_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return runtime status of ONNX Vision, HistGradientBoosting ML, Gemini Agent, SOP RAG, and Open-Meteo Dhaka Weather."""
    return AgentCopilotService.get_ai_engine_status(db=db, role=current_user.role)


@router.post("/forecast", summary="Run What-If Monsoon Rainfall Impact Simulation")
def run_whatif_forecast(
    payload: ForecastRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Simulate projected water depths & flood risk using trained HistGradientBoosting + runoff balance."""
    return WeatherAndForecastService.predict_rainfall_impact(
        db=db,
        rainfall_mm_per_hour=payload.rainfall_mm_per_hour,
        duration_hours=payload.duration_hours,
        location_query=payload.location_query,
        sanitize_public=(current_user.role == "civic"),
    )


@router.post(
    "/briefing",
    summary="Generate 1-Click Command Shift Briefing (SITREP)",
    dependencies=[Depends(require_roles("analyst", "operator", "admin"))],
)
def generate_shift_briefing(
    payload: BriefingRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Synthesize P1 hotspots, live Dhaka weather, preventive drain risks, and ledger status into an executive SITREP."""
    return AgentCopilotService.generate_shift_briefing(
        db=db,
        role=current_user.role,
        language=payload.language,
    )


@router.post("/transcribe", summary="Transcribe Voice Audio Clip (Fallback for Non-WebSpeech Browsers)")
async def transcribe_voice_input(
    audio: UploadFile = File(...),
    language: Literal["en", "bn"] = Form("en"),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Transcribe short audio clips in Bengali, English, or Banglish when browser SpeechRecognition is blocked."""
    raw_bytes = await audio.read()
    if len(raw_bytes) > 4 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio clip too large (max 4 MB).")
    return GeminiVisionService.transcribe_audio_clip(
        audio_bytes=raw_bytes,
        mime_type=audio.content_type or "audio/webm",
        language=language,
    )
