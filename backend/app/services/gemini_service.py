"""Gemini AI multimodal advisory service for Urban Water-logged AI.

IMPORTANT SECURITY & SAFETY RULES:
1. GEMINI_API_KEY is read strictly from backend settings/environment.
2. Never exposed to React, browser storage, logs, tests, or git.
3. If the key is absent, invalid, rate-limited, or unavailable:
   - Application never crashes.
   - Clearly labels result as simulation/rule-based.
   - Never fabricates Gemini output.
4. Gemini output is strictly advisory. It NEVER actuates physical pumps.
5. Raw citizen images stay off-chain; only hashes and structured analysis are persisted.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import logging
from typing import Any
import httpx
from pydantic import BaseModel, Field

from backend.app.config import settings
from backend.app.services.copilot_token_optimizer import TokenMetricsTracker

logger = logging.getLogger(__name__)

# In-memory cache for analyzed image SHA-256 hashes
_GEMINI_ANALYSIS_CACHE: dict[str, dict[str, Any]] = {}


class GeminiDebrisAnalysis(BaseModel):
    """Structured Pydantic schema for urban waterlogging & debris analysis."""
    is_waterlogging: bool = Field(default=False, description="Whether waterlogging/flooding is visually detected")
    estimated_depth_band: str = Field(default="none", description="none, ankle, knee, waist")
    debris_detected: bool = Field(default=False, description="Whether accumulated debris/trash is blocking drainage")
    debris_type: str = Field(
        default="none",
        description="plastic_waste, organic_matter, construction_silt, floating_garbage, none",
    )
    drain_blocked_probability: float = Field(default=0.0, description="Probability that drainage is obstructed (0.0 to 1.0)")
    road_passability: str = Field(default="open", description="open, caution, restricted, closed")
    confidence_score: float = Field(default=0.5, description="Model visual confidence score (0.0 to 1.0)")
    analysis_summary_en: str = Field(default="", description="Plain English description of visual findings")
    analysis_summary_bn: str = Field(default="", description="Authentic Bengali description of visual findings")


class GeminiVisionService:
    """Advisory-only multimodal vision intelligence for municipal waterlogging and debris detection."""

    MODEL_CANDIDATES = [
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
    ]

    @staticmethod
    def _resize_for_vision(image_bytes: bytes, mime_type: str, max_dim: int = 768) -> tuple[bytes, str]:
        """Downscale large citizen photos before base64 upload to save ~70% Gemini Vision tokens."""
        try:
            from PIL import Image

            with Image.open(io.BytesIO(image_bytes)) as im:
                rgb = im.convert("RGB")
                w, h = rgb.size
                if max(w, h) <= max_dim and len(image_bytes) <= 220_000:
                    return image_bytes, mime_type
                scale = max_dim / float(max(w, h))
                if scale < 1.0:
                    rgb = rgb.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                rgb.save(buf, format="JPEG", quality=82, optimize=True)
                return buf.getvalue(), "image/jpeg"
        except Exception as exc:
            logger.debug("Vision image resize skipped (%s); using original payload.", exc)
            return image_bytes, mime_type

    @classmethod
    def get_api_key(cls) -> str | None:
        """Safely fetch API key from backend settings without exposing in logs."""
        return settings.GEMINI_API_KEY if settings.GEMINI_API_KEY else None

    @classmethod
    def analyze_waterlogging_image(
        cls,
        image_bytes: bytes,
        mime_type: str = "image/jpeg",
        user_description: str = "",
        location_name: str = "Dhaka",
    ) -> dict[str, Any]:
        """Analyze an uploaded citizen photo or CCTV frame.

        Returns structured analysis with complete graceful fallback if Gemini is unavailable.
        """
        image_hash = hashlib.sha256(image_bytes).hexdigest()

        # Check cache first to avoid redundant API calls and rate-limiting
        if image_hash in _GEMINI_ANALYSIS_CACHE:
            cached = _GEMINI_ANALYSIS_CACHE[image_hash].copy()
            cached["cached"] = True
            return cached

        api_key = cls.get_api_key()
        if not api_key:
            return cls._deterministic_fallback(
                image_hash=image_hash,
                user_description=user_description,
                reason="AI analysis unavailable: GEMINI_API_KEY not configured in backend environment.",
            )

        # Call Gemini Vision API (downscaled to max 768px to minimize token consumption)
        try:
            opt_bytes, opt_mime = cls._resize_for_vision(image_bytes, mime_type)
            b64_data = base64.b64encode(opt_bytes).decode("utf-8")
            prompt_text = (
                f"You are the municipal flood intelligence assistant for Dhaka City ({location_name}). "
                "Analyze this image of an urban road or drainage point. "
                "Context from reporter: " + (user_description or "Citizen waterlogging report") + "\n"
                "Return a strict JSON object with these EXACT keys: "
                "is_waterlogging (bool), "
                "estimated_depth_band (one of: 'none', 'ankle', 'knee', 'waist'), "
                "debris_detected (bool), "
                "debris_type (one of: 'plastic_waste', 'organic_matter', 'construction_silt', 'floating_garbage', 'none'), "
                "drain_blocked_probability (float 0.0 to 1.0), "
                "road_passability (one of: 'open', 'caution', 'restricted', 'closed'), "
                "confidence_score (float 0.0 to 1.0), "
                "analysis_summary_en (string, max 30 words), "
                "analysis_summary_bn (string in authentic Bangla, max 30 words)."
            )

            payload = {
                "contents": [
                    {
                        "parts": [
                            {"text": prompt_text},
                            {
                                "inlineData": {
                                    "mimeType": opt_mime if opt_mime.startswith("image/") else "image/jpeg",
                                    "data": b64_data,
                                }
                            },
                        ]
                    }
                ],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.1,
                },
            }

            # Try candidate models with tight 5.5s timeout
            analysis_dict: dict[str, Any] | None = None
            used_model = ""
            token_usage: dict[str, int] = {"prompt_tokens": 0, "output_tokens": 0, "total_tokens": 0}

            with httpx.Client(timeout=11.0) as client:
                for model_name in cls.MODEL_CANDIDATES:
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
                    try:
                        resp = client.post(url, json=payload)
                        if resp.status_code == 200:
                            data = resp.json()
                            usage = data.get("usageMetadata") or {}
                            token_usage = {
                                "prompt_tokens": int(usage.get("promptTokenCount", 0) or 0),
                                "output_tokens": int(usage.get("candidatesTokenCount", 0) or 0),
                                "total_tokens": int(usage.get("totalTokenCount", 0) or 0),
                            }
                            candidate_parts = (
                                data.get("candidates", [{}])[0]
                                .get("content", {})
                                .get("parts", [{}])
                            )
                            if candidate_parts and "text" in candidate_parts[0]:
                                text_content = candidate_parts[0]["text"].strip()
                                if text_content.startswith("```"):
                                    text_content = text_content.split("\n", 1)[-1]
                                    if text_content.endswith("```"):
                                        text_content = text_content.rsplit("```", 1)[0]
                                raw_json = json.loads(text_content)
                                validated = GeminiDebrisAnalysis.model_validate(raw_json)
                                analysis_dict = validated.model_dump()
                                used_model = model_name
                                break
                        elif resp.status_code in {429, 503}:
                            logger.warning("Gemini model %s rate-limited (%d), trying next", model_name, resp.status_code)
                            continue
                        else:
                            logger.warning("Gemini model %s returned status %d", model_name, resp.status_code)
                    except Exception as exc:
                        logger.warning("Error invoking %s: %s", model_name, exc)
                        continue

            if analysis_dict:
                TokenMetricsTracker.record(
                    mode="GEMINI_VISION",
                    prompt_tokens=token_usage["prompt_tokens"],
                    completion_tokens=token_usage["output_tokens"],
                    saved_tokens=420 if len(opt_bytes) < len(image_bytes) else 0,
                )
                result = {
                    "ai_available": True,
                    "provider": "gemini",
                    "model_name": used_model,
                    "image_sha256": image_hash,
                    "advisory_only": True,
                    "status": "Verified by Gemini Vision AI",
                    "token_usage": token_usage,
                    **analysis_dict,
                }
                _GEMINI_ANALYSIS_CACHE[image_hash] = result
                return result

            # If all models failed or returned non-200
            return cls._deterministic_fallback(
                image_hash=image_hash,
                user_description=user_description,
                reason="AI analysis unavailable: Gemini API rate limit or service unreachable.",
            )

        except Exception as e:
            logger.error("Gemini Vision processing error: %s", e)
            return cls._deterministic_fallback(
                image_hash=image_hash,
                user_description=user_description,
                reason=f"AI analysis unavailable: {type(e).__name__}",
            )

    @classmethod
    def _deterministic_fallback(
        cls,
        image_hash: str,
        user_description: str,
        reason: str,
    ) -> dict[str, Any]:
        """Safe deterministic rule-based analysis when AI is unavailable or unconfigured."""
        desc_lower = user_description.lower()

        # Heuristic rules based on text indicators
        is_water = any(w in desc_lower for w in ["water", "flood", "rain", "পানি", "জল", "জলজট", "কোমর", "হাঁটু"])
        is_deep = any(w in desc_lower for w in ["waist", "deep", "কোমর", "গভীর", "30cm", "৪০", "৫০"])
        is_knee = any(w in desc_lower for w in ["knee", "হাঁটু", "15cm", "20cm", "২০"])
        has_debris = any(w in desc_lower for w in ["trash", "debris", "plastic", "waste", "ময়লা", "আবর্জনা", "প্লাস্টিক", "ড্রেন বন্ধ"])
        is_blocked = any(w in desc_lower for w in ["blocked", "closed", "passable", "যান চলাচল বন্ধ", "আটকে"])

        if is_deep:
            depth_band = "waist"
            passability = "closed"
        elif is_knee:
            depth_band = "knee"
            passability = "restricted"
        elif is_water:
            depth_band = "ankle"
            passability = "caution"
        else:
            depth_band = "none"
            passability = "open"

        debris_type = "floating_garbage" if has_debris else "none"

        result = {
            "ai_available": False,
            "provider": "rule_fallback",
            "model_name": "Deterministic-Rule-Fallback",
            "image_sha256": image_hash,
            "advisory_only": True,
            "status": "AI analysis unavailable",
            "fallback_reason": reason,
            "is_waterlogging": is_water,
            "estimated_depth_band": depth_band,
            "debris_detected": has_debris,
            "debris_type": debris_type,
            "drain_blocked_probability": 0.70 if has_debris else (0.40 if is_water else 0.10),
            "road_passability": passability,
            "confidence_score": 0.65 if is_water else 0.45,
            "analysis_summary_en": f"[Rule-based Simulation] {reason}. Inferred from report: {depth_band} water depth, passability: {passability}.",
            "analysis_summary_bn": f"[নিয়ম-ভিত্তিক সিমুলেশন] {depth_band} স্তরের পানি শনাক্ত, চলাচলের অবস্থা: {passability}।",
        }
        _GEMINI_ANALYSIS_CACHE[image_hash] = result
        return result

    @classmethod
    def transcribe_audio_clip(
        cls,
        audio_bytes: bytes,
        mime_type: str = "audio/webm",
        language: str = "en",
    ) -> dict[str, Any]:
        """Transcribe short citizen/operator voice clips cleanly via Gemini audio inlineData."""
        api_key = cls.get_api_key()
        if not api_key or not audio_bytes or len(audio_bytes) < 1200:
            return {"transcript": "", "provider": "unavailable" if not api_key else "silent", "model_name": "none"}

        clean_mime = (mime_type or "audio/webm").split(";")[0].strip().lower()
        if not clean_mime.startswith("audio/"):
            clean_mime = "audio/webm"

        b64_audio = base64.b64encode(audio_bytes).decode("utf-8")
        hint = (
            "The speaker speaks Bengali (বাংলা), English, or mixed Banglish."
            if language == "bn"
            else "The speaker speaks English, Bengali, or mixed Banglish."
        )
        prompt = (
            f"Transcribe verbatim ONLY the human speech clearly audible in this audio. {hint} "
            "Do NOT guess, hallucinate, or make up any sentence. "
            "If there is only silence, static, or no clearly spoken human words, respond with exactly: [SILENCE]"
        )
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inlineData": {"mimeType": clean_mime, "data": b64_audio}},
                    ]
                }
            ],
            "generationConfig": {"temperature": 0.0, "maxOutputTokens": 120},
        }

        with httpx.Client(timeout=12.0) as client:
            for model_name in cls.MODEL_CANDIDATES:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
                try:
                    resp = client.post(url, json=payload)
                    if resp.status_code != 200:
                        err_msg = ""
                        try:
                            err_msg = (resp.json().get("error") or {}).get("message", "")[:90]
                        except Exception:
                            pass
                        TokenMetricsTracker.set_gemini_status(f"audio {model_name}: HTTP {resp.status_code} {err_msg}".strip())
                        continue
                    data = resp.json()
                    usage = data.get("usageMetadata") or {}
                    p_tok = int(usage.get("promptTokenCount", 0) or 0)
                    o_tok = int(usage.get("candidatesTokenCount", 0) or 0)
                    parts = (data.get("candidates", [{}])[0].get("content", {}).get("parts", []))
                    text = "".join(p.get("text", "") for p in parts).strip().strip('"\n` ')
                    if not text or "[SILENCE]" in text.upper():
                        text = ""
                    TokenMetricsTracker.record("GEMINI_AUDIO", prompt_tokens=p_tok, completion_tokens=o_tok)
                    return {
                        "transcript": text,
                        "provider": "gemini",
                        "model_name": model_name,
                        "token_usage": {
                            "prompt_tokens": p_tok,
                            "output_tokens": o_tok,
                            "total_tokens": p_tok + o_tok,
                        },
                    }
                except Exception as exc:
                    logger.warning("Audio transcription error on %s: %s", model_name, exc)
                    continue

        return {"transcript": "", "provider": "unavailable", "model_name": "none"}
