# Urban Water-logged AI

[![Tests](https://img.shields.io/badge/pytest-102%2F102%20PASS-brightgreen.svg)](backend/tests/)
[![Build](https://img.shields.io/badge/vite%20build-PASS%20(1.47s)-blue.svg)](frontend/)
[![Safety](https://img.shields.io/badge/safety-12--Gate%20Interlocks-emerald.svg)](docs/ARCHITECTURE.md)
[![Benchmark](https://img.shields.io/badge/data-Simulation%20Benchmark-amber.svg)](docs/HONEST_LIMITATIONS.md)
[![Pilot City](https://img.shields.io/badge/pilot-Dhaka%2C%20Bangladesh-red.svg)](PROJECT_PHASES.md)

> **City-adaptive, uncertainty-aware urban waterlogging intelligence, bilingual Agentic AI operations copilot, real-time ONNX computer vision, and safety-interlocked smart dewatering platform engineered for Dhaka, Bangladesh.**

---

## Live Production Deployment

| Surface | URL | Notes |
|---|---|---|
| **Web Platform (Frontend)** | [urban-water-logged-ai.vercel.app](https://urban-water-logged-ai.vercel.app) | React + Vite + Tailwind CSS + Leaflet GIS + Voice AI |
| **Interactive Pitch & Docs** | [urban-water-logged-ai.vercel.app/docs](https://urban-water-logged-ai.vercel.app/docs) | Live stats, hybrid AI stack, architecture & API explorer |
| **FastAPI Backend & OpenAPI** | [urban-water-logged-ai-backend.onrender.com/docs](https://urban-water-logged-ai-backend.onrender.com/docs) | 103 REST/SSE endpoints, MCP server & SQLite ledger |

> [!NOTE]
> **Cloud Gemini Geo Note:** Depending on the hosting region selected for Render's datacenter IP, Google Gemini Developer API free tier may return `HTTP 400 User location is not supported for the API use` on `/agent/chat` and `/agent/transcribe`, automatically switching seamlessly to the local **0-token `Deterministic-Edge-Orchestrator`**. Running in a US Render region (`Oregon` / `Ohio`) or locally in supported regions enables live `gemini-3.5-flash-lite` Function Calling & Voice Transcription end-to-end.

---

## 1. Executive Summary

Every monsoon season, Dhaka faces severe urban waterlogging. The operational breakdown is not just rainfall intensity, but blind and uncoordinated response:
- Single-sensor noise triggers false emergency dispatches.
- High-capacity dewatering pumps risk dry-running cavitation or motor stator burnout (`> 85°C`).
- Water is pumped blindly into already surcharged storm drains (`> 85%` capacity), causing reverse backflow flooding.
- Priority hospital corridors (**DMCH**, **BSMMU**, **Square Hospital**, **Suhrawardy**) lack quantified dispatch ordering.

**Urban Water-logged AI** addresses these challenges with a 5-layer **Hybrid Edge + Cloud AI** and deterministic cyber-physical safety architecture:

1. **Agentic AI Operations Copilot (EN / বাংলা / Banglish + Voice):** Live SSE-streaming Gemini Function Calling (`gemini-3.5-flash-lite`) paired with **6 live DB/ML/RAG tools**, **11 municipal SOP directives (TF-IDF RAG)**, strict role isolation (`civic` vs `operator`/`analyst`/`admin`), output safety guardrails, and a **0-token deterministic edge fallback**.
2. **5-Layer Token Optimization Engine:** Tool payload compaction, 60-second normalized `SemanticQueryCache` (`0` tokens on repeat hits), deterministic `ZERO_TOKEN_EDGE_FASTPATH` for ledger audits, `768px` Pillow JPEG downscaling for Vision uploads, and live `usageMetadata` observability in `/api/v1/agent/ai-status`.
3. **Edge AI Vision (`waterlogging_yolo26n_seg` via ONNX Runtime):** CPU-ready `best.onnx` (`13.02 MB`) running across 50 Dhaka surveillance nodes for shallow/knee/severe flood segmentation, floating debris, and drain inlet blockages, fused with ultrasonic Water Level Sensors (WLS).
4. **Closed-Loop Real-Time Operations Sync:** Citizen report verification (`VERIFY_AND_CREATE_INCIDENT`) creates active incidents, telemetry, and dewatering jobs across the live map, priority queue, public advisories, and Copilot; pump dewatering completion (`<= 4.0 cm`) automatically resolves incidents and turns affected corridors green (`Normal` / `Open`).
5. **12-Gate Deterministic Safety & Tamper-Evident Audit Ledger:** Hardware-enforced safety interlocks ensure AI stays strictly advisory and never directly starts a physical pump, while a thread-safe sequential SHA-256 hash chain records every telemetry mutation, triage action, and pump command (`2,628+` verified blocks).

---

## 2. Hybrid AI & Engineering Architecture

| AI / Engineering Component | Implementation | Key Metric / Capability |
|---|---|---|
| **Agentic Copilot Orchestrator** | Gemini `gemini-3.5-flash-lite` Function Calling + `Deterministic-Edge-Orchestrator` | 6 RBAC-scoped tools, live Queue SSE trace, bilingual EN/BN/Banglish auto-mirroring |
| **Token Economy Engine** | Compaction, 60s `SemanticQueryCache`, Edge fast-path, Output Guardrail, 768px Vision resize | Tracked live via `TokenMetricsTracker` (`usageMetadata` + Edge savings %) |
| **Hybrid Voice Dictation** | `useVoiceDictation` hook (`Web Speech API` interim live text + `MediaRecorder` -> `/api/v1/agent/transcribe`) | Works across Chrome, Edge, Brave & Firefox with silence guard |
| **SOP Policy Grounding (RAG)** | Local scikit-learn TF-IDF Retriever (`dhaka_municipal_sops.json`) | 11 DNCC / DSCC / DWASA emergency response SOPs |
| **Edge Computer Vision** | Custom `yolo26n-seg` exported to `best.onnx` (`onnxruntime-cpu`) + Pillow | 6 segmentation classes across 500 `640×640` Dhaka CCTV benchmark frames (`Simulation Benchmark`) |
| **Tabular Flood & XAI Engine** | `HistGradientBoostingClassifier` + Bilingual Feature Attributions | `95.26%` accuracy, `0.9255` macro-F1 (`Simulation Benchmark` on 1.21M-row dataset) |
| **Monsoon What-If Forecaster** | Open-Meteo real-time Dhaka weather (10m TTL cache) + runoff balance + ML projection | Interactive `0–150 mm/h` storm simulator + 1-click Command SITREP briefing |
| **Protocol Interoperability** | Built-in Model Context Protocol (`MCP`) JSON-RPC server + SSE stream | 3 read-only/advisory MCP tools + 6 Copilot tools |

```mermaid
flowchart TD
    subgraph Edge["Edge & Field Tier (50 Dhaka Locations)"]
        Sensors["Ultrasonic WLS + Rain Gauges (5-Mode Adaptive Cadence)"]
        Battery["12V 7Ah SLA Backup (Sensors & Modem Only)"]
        Cameras["48 CCTV Streams (RTSP IP / Analog DVR) + Citizen Photos"]
    end

    subgraph Controller["Deterministic Safety & Closed-Loop Sync"]
        Interlocks["12 Hardware Safety Interlocks (Dry-Run, 85°C Thermal, 85% Drain Cap, Stale Cmd)"]
        Pumps["17 Permanent + 33 Mobile Dewatering Units"]
        Sync["LiveStateSyncService (Citizen Verify <-> Map <-> Pump Drain <-> Advisories)"]
    end

    subgraph AI["Hybrid AI Intelligence & Token Optimizer"]
        Copilot["Agentic Copilot (Gemini 3.5 Flash Lite + 0-Token Edge Fallback + 11-SOP RAG)"]
        TokenOpt["Token Economy (Payload Compaction, 60s Semantic Cache, Guardrails)"]
        ONNX["ONNX Runtime yolo26n-seg (best.onnx) + Sensor-Vision Fusion"]
        ML["HistGradientBoostingClassifier + XAI + Open-Meteo What-If Forecaster"]
        Audit["Thread-Safe SHA-256 Tamper-Evident Audit Ledger"]
    end

    subgraph UI["React + Vite SaaS Workspace"]
        Map["Dhaka Live GIS Map (Leaflet)"]
        Ops["Priority Queue (P1-P4) & Command Overview"]
        Console["Smart Pump Console + E-Stop"]
        Fleet["Resilient IoT & Camera Fleet (Auto-Retry)"]
        Public["Citizen Reporting Portal + Hybrid Voice + Live Road Advisories"]
    end

    Sensors --> Interlocks
    Battery --> Sensors
    Cameras --> ONNX
    Interlocks --> Pumps
    Pumps --> Sync
    Sync --> Audit
    Copilot <--> TokenOpt
    Copilot --> Sync
    ONNX --> Copilot
    ML --> Copilot
    Sync --> UI
    Copilot --> UI
```

---

## 3. Quickstart & Local Development

### Prerequisites
- **Python 3.12+** (`requirements.txt`: FastAPI, Uvicorn, SQLAlchemy, scikit-learn, ONNX Runtime, Pillow, httpx)
- **Node.js 20+** and **npm** (React 19, TypeScript, Vite 8, Tailwind CSS v4)

### 1. Environment Setup (Optional for Live Cloud LLM)
Create a root `.env` file (excluded from git via `.gitignore`):
```env
GEMINI_API_KEY=your_google_ai_studio_key
```
*(If `GEMINI_API_KEY` is omitted, the Copilot automatically operates in **0-token `Deterministic-Edge-Orchestrator`** mode with full database, ML, ONNX Vision, and 11-SOP RAG grounding.)*

### 2. Run Locally (Backend + Frontend)
**Backend (Port 8000):**
```powershell
pip install -r requirements.txt
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```
**Frontend (Port 8080, proxying `/api` and `/health` to `:8000`):**
```powershell
cd frontend
npm.cmd install
npm.cmd run dev -- --port 8080 --host 127.0.0.1
```
Open **`http://127.0.0.1:8080/`** in your browser (or `run_demo.bat` / `.\start.ps1` for unified launch).

### Local Simulation RBAC Accounts

| Portal | Username | Default Password | Access Scope |
|---|---|---|---|
| **Civic** | `civic` | `CivicDemo#2026` | Bilingual reporting, photo/voice upload, sanitized road passability & Civic Copilot (3 tools) |
| **Operations** | `analyst` | `AnalystDemo#2026` | Read-only incident analytics, XAI, cameras, ledger verification & Copilot (6 tools) |
| **Operations** | `operator` | `OperatorDemo#2026` | Operations + Citizen triage, pump commands, E-Stop & full Copilot (6 tools) |
| **Admin** | `admin` | `AdminDemo#2026` | User governance, debris crew dispatch, audit oversight & full simulation sandbox |

> Demo credentials are active for evaluation/simulation (`DEMO_CREDENTIALS_ENABLED=true`). Override defaults and enforce `AUTH_COOKIE_SECURE=true` in production environments.

---

## 4. Verification, Tests & Benchmarks

All automated suites, builds, and validators pass cleanly:

| Check | Command | Verified Output |
|---|---|---|
| **Full Backend Suite (16 files)** | `python -m pytest backend/tests -v --tb=short` | **102 passed** (`32.14s`) |
| **Frontend Build (`tsc -b && vite`)** | `npm.cmd --prefix frontend run build` | **PASS** (`1.47s`, 0 TypeScript errors) |
| **Dataset Baseline & Leakage Check** | `python scripts/validate_synthetic_datasets.py datasets` | **PASS** (`20` CSVs, `1,214,992` rows, zero target leakage) |
| **SHA-256 Audit Ledger CLI** | `python scripts/verify_audit_ledger.py --source db` | **PASS** (`2,628+` chained blocks, unbroken Genesis-to-Head integrity) |

### Test Coverage Highlights
- `test_agent_copilot.py`: SOP RAG retrieval precision, Civic vs Operator RBAC isolation, bilingual EN/বাংলা/Banglish mirroring, mocked Gemini Function Calling, ONNX schema check, What-If forecast, SSE stream, payload compaction (`>= 35%` reduction), 0-token semantic cache, output safety guardrails, `768px` Vision resize, and `/api/v1/agent/transcribe`.
- `test_closed_loop_state_sync.py`: End-to-end citizen report -> operator `VERIFY_AND_CREATE_INCIDENT` -> Live Map `Severe` & Priority Queue -> Pump `STOP` drain (`3.5 cm`) -> Live Map `Normal` & Copilot live depth sync.
- `test_vision_pipeline.py`, `test_mcp_server.py`, `test_auth_rbac.py`, `test_local_controller.py`, `test_edge_simulator.py`, `test_dewatering_queue.py`, `test_simulation_demo.py`, `test_localization_completeness.py`, `test_government_ux_and_tour.py`, `test_audit_cli.py`, `test_api_integration.py`.

---

## 5. Repository Structure

```text
Urban Water-logged AI/
├── backend/
│   ├── app/
│   │   ├── api/v1/              # FastAPI routers (agent, map, incidents, pumps, operator, reports, cameras, audit, mcp)
│   │   ├── data/                # 11 Municipal DNCC/DSCC/DWASA SOP directives (JSON)
│   │   ├── models/              # SQLAlchemy ORM + saved ML/ONNX weights (best.onnx)
│   │   └── services/            # Modular Copilot, Planner, Token Optimizer, Tools, Sync, Safety, Audit, Fusion
│   └── tests/                   # 16 pytest suites (102 verified test cases)
├── frontend/
│   └── src/
│       ├── components/          # Live Map, Copilot Drawer + MessageCard, Pump Console, Resilient IoT/Camera Fleet
│       ├── hooks/               # Unified useVoiceDictation hook (Web Speech + MediaRecorder fallback)
│       └── lib/                 # Dual-path API client (Vercel proxy + Render fallback) & Copilot launcher
├── datasets/                    # 20 baseline synthetic Dhaka benchmark CSVs (1,214,992 rows)
├── storage/                     # Off-chain camera benchmark frames (media hashes anchored in AuditLedger)
├── docs/                        # Architecture, model cards, hardware safety guide & honest limitations
├── render.yaml                  # Render Python 3.12 deployment blueprint
└── vercel.json                  # Vercel SPA + /api/* reverse proxy config
```

---

## 6. Documentation Index

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Complete system architecture & safety design.
- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) — Live demonstration & walkthrough guide.
- [docs/HONEST_LIMITATIONS.md](docs/HONEST_LIMITATIONS.md) — `Simulation Benchmark` disclosures and hardware boundaries.
- [docs/HARDWARE_GUIDE.md](docs/HARDWARE_GUIDE.md) — Ultrasonic WLS, DLS drain sensors, 12V battery & 3-phase pump wiring spec.
- [docs/MODEL_CARD.md](docs/MODEL_CARD.md) — Tabular ML flood classifier & XAI attribution card.
- [docs/VISION_MODEL_CARD.md](docs/VISION_MODEL_CARD.md) — Edge YOLO segmentation (`waterlogging_yolo26n_seg` / ONNX) card.
- [docs/DATASET_CARD.md](docs/DATASET_CARD.md) — 1.21M-row causal synthetic Dhaka benchmark dataset card.
- [docs/SYNTHETIC_VISION_DATASET_CARD.md](docs/SYNTHETIC_VISION_DATASET_CARD.md) — 500-frame synthetic CCTV dataset card.
- [docs/ROLE_BASED_SIMULATION_DEMO.md](docs/ROLE_BASED_SIMULATION_DEMO.md) — Isolated multi-persona simulation sandbox guide.
- [PROJECT_CHECKPOINT.md](PROJECT_CHECKPOINT.md) — Timestamped engineering & validation checkpoint log (`CP-001`–`CP-069`).
- [PROJECT_PHASES.md](PROJECT_PHASES.md) — Three-phase engineering roadmap.

---

## 7. Mandatory Safety & Ethical Guardrails

1. **Simulation Benchmark Disclosure:** All tabular (`1,214,992` rows) and CCTV vision (`500` frames) datasets are causal synthetic benchmarks reflecting Dhaka's real coordinates and corridors. Metrics (`Simulation Benchmark`) must never be presented as physically measured municipal telemetry.
2. **Advisory-Only AI:** Neither the Agentic Copilot nor ML/Vision models can directly actuate a physical pump or bypass the **12 deterministic hardware safety interlocks**.
3. **Electrical Isolation:** A `12V 7Ah` backup battery sustains microcontrollers and LoRa/4G modems during power blackouts, while physically locking out 3-phase `15–37 kW` dewatering pumps.
4. **Power-Recovery Anti-Replay:** On grid restoration, stale pump commands queued during outages (`> 300s`) are rejected and safety gates re-evaluated.
5. **Off-Chain Privacy & Integrity:** Raw CCTV/citizen images stay off-chain; only SHA-256 digests and structured metadata enter the tamper-evident `AuditLedger`.
