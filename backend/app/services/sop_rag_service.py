"""Lightweight TF-IDF Municipal SOP RAG Retrieval Engine.

Zero external vector database required. Uses scikit-learn TfidfVectorizer (word +
char_wb n-grams for robust English, Bangla, and Banglish/transliterated query
matching) combined with domain tag overlap scoring across authentic Dhaka municipal
SOP chunks.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from backend.app.config import settings

SOP_DATA_PATH = settings.BASE_DIR / "backend" / "app" / "data" / "dhaka_municipal_sops.json"


# Cross-lingual normalization hints so Banglish/Bangla queries retrieve English+Bangla SOP chunks cleanly
_QUERY_EXPANSIONS: dict[str, str] = {
    "panni": "water flood পানি",
    "pani": "water flood পানি",
    "jol": "water flood জলাবদ্ধতা",
    "jolajot": "waterlogging জলাবদ্ধতা",
    "rasta": "road street traffic রাস্তা",
    "hashpatal": "hospital medical dmch bsmmu হাসপাতাল",
    "hospital": "hospital medical dmch bsmmu suhrawardy square প1 p1 হাসপাতাল",
    "moyla": "debris trash plastic garbage ময়লা প্লাস্টিক",
    "plastic": "debris plastic polythene drain_inlet_blockage",
    "pump": "pump dewatering m-pump interlock safety পাম্প",
    "chalano": "activate dispatch start run pump safety interlock",
    "safe": "safety interlock gate veto 85% thermal e-stop",
    "obostha": "status condition severity water depth",
    "farmgate": "farmgate loc_014 m-pump_014 begunbari panthapath",
    "mirpur": "mirpur loc_001 pump_001 rokeya kallyanpur",
    "ledger": "audit ledger sha-256 hash tamper verify",
    "audit": "audit ledger sha-256 hash tamper",
    "sensor": "sensor vision mismatch drift acoustic ultrasonic wls",
    "camera": "camera vision yolo occlusion debris",
    "civic": "public road commuter caution restricted closed manhole",
}


class MunicipalSOPRagService:
    """In-memory TF-IDF vector retriever over Dhaka municipal SOP directives."""

    _instance: MunicipalSOPRagService | None = None

    def __init__(self, sop_path: Path | None = None) -> None:
        self.sop_path = sop_path or SOP_DATA_PATH
        self._sops: list[dict[str, Any]] = []
        self._word_vectorizer: TfidfVectorizer | None = None
        self._char_vectorizer: TfidfVectorizer | None = None
        self._word_matrix: Any = None
        self._char_matrix: Any = None
        self._load_and_index()

    @classmethod
    def get_instance(cls) -> MunicipalSOPRagService:
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def _load_and_index(self) -> None:
        if not self.sop_path.exists():
            self._sops = []
            return
        with self.sop_path.open("r", encoding="utf-8") as fh:
            self._sops = json.load(fh)

        if not self._sops:
            return

        documents = [
            " ".join(
                [
                    sop.get("sop_id", ""),
                    sop.get("title", ""),
                    sop.get("section", ""),
                    sop.get("agency", ""),
                    sop.get("category", ""),
                    " ".join(sop.get("tags", [])),
                    sop.get("content", ""),
                ]
            )
            for sop in self._sops
        ]

        self._word_vectorizer = TfidfVectorizer(
            lowercase=True,
            ngram_range=(1, 2),
            token_pattern=r"(?u)\b[\w\-]{2,}\b",
            sublinear_tf=True,
        )
        self._char_vectorizer = TfidfVectorizer(
            lowercase=True,
            analyzer="char_wb",
            ngram_range=(3, 5),
            sublinear_tf=True,
        )
        self._word_matrix = self._word_vectorizer.fit_transform(documents)
        self._char_matrix = self._char_vectorizer.fit_transform(documents)

    def list_sops(self) -> list[dict[str, Any]]:
        """Return metadata for all loaded municipal SOP chunks."""
        return [
            {
                "sop_id": s["sop_id"],
                "title": s["title"],
                "section": s["section"],
                "agency": s["agency"],
                "category": s["category"],
            }
            for s in self._sops
        ]

    @staticmethod
    def _expand_query(query: str) -> str:
        tokens = re.findall(r"[\w\-]+", query.lower())
        extra: list[str] = []
        for tok in tokens:
            if tok in _QUERY_EXPANSIONS:
                extra.append(_QUERY_EXPANSIONS[tok])
        return f"{query} {' '.join(extra)}".strip()

    def retrieve(self, query: str, top_k: int = 3) -> list[dict[str, Any]]:
        """Retrieve top-k SOP chunks ranked by hybrid word/char TF-IDF + tag overlap."""
        if not self._sops or self._word_vectorizer is None or self._char_vectorizer is None:
            return []

        clean_query = (query or "").strip()
        if not clean_query:
            clean_query = "dhaka flood response priority safety pump sop"

        expanded = self._expand_query(clean_query)
        q_tokens = set(re.findall(r"[\w\-]{2,}", expanded.lower()))

        q_word = self._word_vectorizer.transform([expanded])
        q_char = self._char_vectorizer.transform([expanded])

        word_sims = cosine_similarity(q_word, self._word_matrix)[0]
        char_sims = cosine_similarity(q_char, self._char_matrix)[0]

        scored: list[tuple[float, int, list[str]]] = []
        for idx, sop in enumerate(self._sops):
            tags = {t.lower() for t in sop.get("tags", [])}
            title_words = set(re.findall(r"[\w\-]{2,}", sop.get("title", "").lower()))
            matched = sorted((q_tokens & tags) | (q_tokens & title_words))
            tag_boost = min(0.35, 0.08 * len(q_tokens & tags) + 0.04 * len(q_tokens & title_words))
            # Weighted TF-IDF cosine + domain tag boost
            combined = float(0.55 * word_sims[idx] + 0.25 * char_sims[idx] + tag_boost)
            # Small deterministic baseline rank if query is broad
            scored.append((round(min(0.99, combined), 4), idx, matched))

        scored.sort(key=lambda item: item[0], reverse=True)
        top_k = max(1, min(top_k, len(self._sops)))

        results: list[dict[str, Any]] = []
        for score, idx, matched in scored[:top_k]:
            sop = self._sops[idx]
            results.append(
                {
                    "sop_id": sop["sop_id"],
                    "title": sop["title"],
                    "section": sop["section"],
                    "agency": sop["agency"],
                    "category": sop["category"],
                    "content": sop["content"],
                    "relevance_score": round(float(np.clip(score, 0.0, 0.99)), 4),
                    "matched_terms": matched[:6],
                }
            )
        return results
