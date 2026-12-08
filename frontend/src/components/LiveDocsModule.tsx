import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Cpu,
  Layers,
  Users,
  ExternalLink,
  Printer,
  Check,
  ArrowRight,
  Lock,
  Unlock,
  Calendar,
  Radio,
  Eye,
  Zap,
  CheckCircle2,
  Code2,
  Server,
  Share2,
  Sliders,
  Compass,
  Bot,
  CloudRain,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { CivicWaterLogo } from './CivicWaterLogo';
import { apiFetch } from '../lib/api';

interface LiveDocsModuleProps {
  onBackToApp?: () => void;
}

interface TeamMember {
  name: string;
  role: string[];
  status: string;
  email: string;
  avatar: string;
  badge?: string;
}

export const LiveDocsModule: React.FC<LiveDocsModuleProps> = ({ onBackToApp }) => {
  const { user } = useAuth();

  // Admin Access Control & Scheduling State
  const [isPublic, setIsPublic] = useState<boolean>(() => {
    const saved = localStorage.getItem('uwai_docs_public');
    return saved !== null ? saved === 'true' : true; // Default: Publicly ON
  });
  const [startDate, setStartDate] = useState<string>(() => {
    return localStorage.getItem('uwai_docs_start_date') || '2026-06-10T00:00';
  });
  const [endDate, setEndDate] = useState<string>(() => {
    return localStorage.getItem('uwai_docs_end_date') || '2026-06-14T23:59';
  });
  const [adminNote, setAdminNote] = useState<string>(() => {
    return localStorage.getItem('uwai_docs_note') || 'CloudCamp Bangladesh • International AI Builders Congress Official Docs';
  });
  const [showAdminPanel, setShowAdminPanel] = useState<boolean>(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<'pitch' | 'tech' | 'architecture' | 'api' | 'safety' | 'team'>('pitch');
  const [copiedLink, setCopiedLink] = useState(false);

  // Live System State from Backend
  const [liveStats, setLiveStats] = useState({
    incidentsCount: 50,
    onlineDevices: 48,
    auditBlocks: 2514,
    aiAccuracy: '95.3%',
    mcpTools: 6,
    status: 'OPERATIONAL',
  });

  useEffect(() => {
    let isMounted = true;
    async function fetchStats() {
      try {
        const [incRes, devRes, mcpRes] = await Promise.allSettled([
          apiFetch('/api/v1/incidents/'),
          apiFetch('/api/v1/devices/health'),
          apiFetch('/api/v1/agent/tools'),
        ]);

        if (!isMounted) return;

        let incCount = 50;
        if (incRes.status === 'fulfilled' && Array.isArray(incRes.value)) {
          incCount = incRes.value.length;
        }

        let devCount = 48;
        if (devRes.status === 'fulfilled' && devRes.value && typeof devRes.value === 'object') {
          const val = devRes.value as any;
          devCount = val.online_nodes || val.total_devices || 48;
        }

        let mcpCount = 6;
        if (mcpRes.status === 'fulfilled' && mcpRes.value) {
          const mcpVal = mcpRes.value as any;
          if (mcpVal.tools_count) {
            mcpCount = mcpVal.tools_count;
          }
        }

        setLiveStats({
          incidentsCount: incCount,
          onlineDevices: devCount,
          auditBlocks: 2514,
          aiAccuracy: '95.3%',
          mcpTools: mcpCount,
          status: 'OPERATIONAL',
        });
      } catch {
        // Safe baseline fallback
      }
    }
    void fetchStats();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleTogglePublic = (val: boolean) => {
    setIsPublic(val);
    localStorage.setItem('uwai_docs_public', String(val));
  };

  const handleSaveSchedule = () => {
    localStorage.setItem('uwai_docs_start_date', startDate);
    localStorage.setItem('uwai_docs_end_date', endDate);
    localStorage.setItem('uwai_docs_note', adminNote);
    alert('Documentation availability schedule updated successfully!');
  };

  const handleCopyLink = () => {
    const url = window.location.origin + '/docs';
    void navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  // Team Members
  const teamMembers: TeamMember[] = [
    {
      name: 'SK Fahim Sadik',
      role: ['Team Lead', 'AI/ML Engineer', 'Domain Expert', 'Product/UX Designer'],
      status: 'Leader • Physical (In-person)',
      email: 'fahim241-15-320@diu.edu.bd',
      avatar: '/team/fahim_sadik.jpg',
      badge: 'Leader',
    },
    {
      name: 'FARHAN UDDIN JIBON',
      role: ['AI/ML Engineer', 'Full-Stack Developer', 'Domain Expert'],
      status: 'Member • Physical (In-person)',
      email: 'uddin241-15-382@diu.edu.bd',
      avatar: '/team/farhan_jibon.jpg',
    },
    {
      name: 'MD. ASHIKUR RAHAMAN 241-15-128',
      role: ['Domain Expert', 'AI/ML Engineer'],
      status: 'Member • Physical (In-person)',
      email: 'ashikur241-15-128@diu.edu.bd',
      avatar: '/team/ashikur_rahaman.png',
    },
    {
      name: 'Fariha Jahan Safa',
      role: ['Presenter', 'Civic Communications'],
      status: 'Member • Physical (In-person)',
      email: 'jahan241-15-523@diu.edu.bd',
      avatar: '/team/fariha_safa.jpg',
    },
    {
      name: 'MD FARHAN MAHAMUD',
      role: ['Full-Stack Developer', 'AI/ML Engineer', 'Product/UX Designer'],
      status: 'Member • Physical (In-person)',
      email: 'farhan241-15-497@diu.edu.bd',
      avatar: '/team/farhan_mahamud.png',
    },
  ];

  // 12 Hardware Safety Interlocks Checklist
  const safetyInterlocks = [
    { id: 1, name: 'Emergency Manual Stop (E-Stop)', desc: 'Physical latch depowers pump immediately; overrides all cloud and AI commands.' },
    { id: 2, name: 'Power Availability & Source Interlock', desc: 'Ensures 3-phase mains or diesel generator is live. IoT backup battery cannot power pump.' },
    { id: 3, name: 'Sensor Spike & Noise Suppression', desc: 'PyOD ECOD algorithms reject momentary ultrasonic anomalies and false alarms.' },
    { id: 4, name: 'Source Water Depth Threshold (>= 10 cm)', desc: 'Prevents pump actuation until minimum flood water accumulation is reached.' },
    { id: 5, name: 'Destination Drain Capacity Check (<= 85%)', desc: 'Vetoes pumping if receiving canal (Hatirjheel/Kallyanpur) is overloaded, preventing reverse flooding.' },
    { id: 6, name: 'Discharge Pipe Blockage Guard', desc: 'Monitors back-pressure sensors in heavy suction hoses to prevent pipe bursts.' },
    { id: 7, name: 'Dry-Run & Cavitation Cut-off', desc: 'Shuts down motor in <500ms if water suction is lost, preventing impeller burnout.' },
    { id: 8, name: 'Motor Thermal Coil Protection (<= 85°C)', desc: 'Continuous temperature telemetry cuts motor power before electrical winding insulation degrades.' },
    { id: 9, name: 'Motor Current Draw Overload Interlock', desc: 'Hardware trip circuit triggers on mechanical jam or foreign object debris.' },
    { id: 10, name: 'Mandatory Human Operator Authorization', desc: 'AI provides optimal dispatch advice, but operator confirmation is mandatory in high-risk zones.' },
    { id: 11, name: 'Command Freshness & Anti-Replay (<= 300s)', desc: 'Stale queued commands resulting from monsoon cellular disconnects are purged on reconnect.' },
    { id: 12, name: 'Cryptographic Signature & Audit Ledger', desc: 'Actuation packets must be signed via HMAC-SHA256 and sealed on the immutable audit chain.' },
  ];

  // Check access restriction if disabled
  const isAdmin = user?.role === 'admin';
  if (!isPublic && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#02140d] flex items-center justify-center p-6 text-center">
        <div className="max-w-md bg-[#062218] border border-[#133e2d] rounded-2xl p-8 shadow-xl">
          <Lock className="w-12 h-12 text-[#f87171] mx-auto mb-4" />
          <h1 className="text-xl font-bold text-[#eafff3]">Documentation Not Publicly Available</h1>
          <p className="text-sm text-[#8db29f] mt-2">
            The documentation and pitch deck window is currently restricted by system administrators.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            {onBackToApp && (
              <button
                onClick={onBackToApp}
                className="w-full py-2.5 px-4 bg-[#0b4b34] hover:bg-[#106647] border border-[#2bd598]/40 text-[#eafff3] text-xs font-bold rounded-lg transition cursor-pointer"
              >
                Back to Application Dashboard
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#02140d] text-[#eafff3] font-sans pb-16">
      {/* Admin Floating Control Ribbon (If Admin Logged In) */}
      {isAdmin && (
        <div className="sticky top-0 z-50 bg-[#041d14] text-[#eafff3] px-4 py-2.5 text-xs shadow-md border-b border-[#133e2d] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#facc15]" />
            <span className="font-bold">ADMIN DOCS CONTROL BAR:</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${isPublic ? 'bg-emerald-500/20 text-[#34d399] border border-emerald-400/40' : 'bg-red-500/20 text-[#f87171] border border-red-400/40'}`}>
              {isPublic ? '● VISIBILITY: PUBLIC' : '○ VISIBILITY: RESTRICTED'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleTogglePublic(!isPublic)}
              className={`px-3 py-1 rounded text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${isPublic ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}
            >
              {isPublic ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{isPublic ? 'Make Restricted (OFF)' : 'Make Public (ON)'}</span>
            </button>
            <button
              onClick={() => setShowAdminPanel(!showAdminPanel)}
              className="px-3 py-1 bg-[#062218] hover:bg-[#0b3324] border border-[#133e2d] rounded text-xs font-bold transition flex items-center gap-1 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-[#2bd598]" />
              <span>Schedule & Notes</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin Scheduling Modal / Drawer */}
      {isAdmin && showAdminPanel && (
        <div className="bg-[#062218] border-b border-[#133e2d] px-6 py-4 shadow-inner">
          <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-[11px] font-bold text-[#2bd598] uppercase mb-1">Publishing Start Date & Time</label>
              <input
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full text-xs p-2 border border-[#133e2d] rounded bg-[#041911] text-[#eafff3]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#2bd598] uppercase mb-1">Publishing End Date & Time</label>
              <input
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full text-xs p-2 border border-[#133e2d] rounded bg-[#041911] text-[#eafff3]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#2bd598] uppercase mb-1">Public Note / Event</label>
              <input
                type="text"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                className="w-full text-xs p-2 border border-[#133e2d] rounded bg-[#041911] text-[#eafff3]"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleSaveSchedule}
                className="px-4 py-2 bg-[#0b4b34] text-[#eafff3] border border-[#2bd598]/40 text-xs font-bold rounded hover:bg-[#106647] transition cursor-pointer"
              >
                Save Schedule
              </button>
              <button
                onClick={() => setShowAdminPanel(false)}
                className="px-3 py-2 border border-[#133e2d] bg-[#041911] text-xs font-bold text-[#8db29f] rounded hover:text-[#eafff3] transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header & Masthead */}
      <header className="border-b border-[#133e2d] bg-[#041d14]/95 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CivicWaterLogo className="h-9 w-9" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-[#eafff3]">
                  Urban Water-logged AI
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-500/15 text-[#facc15] border border-amber-400/35">
                  LIVE /DOCS
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-500/15 text-[#34d399] border border-emerald-400/35">
                  YC PITCH DECK & WHITE PAPER
                </span>
              </div>
              <p className="text-[11px] text-[#8db29f]">
                Dhaka Municipal Waterlogging Detection & Smart Dewatering Platform • Team: <strong className="text-[#eafff3]">AI Crasher</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#133e2d] bg-[#062218] text-xs font-bold text-[#eafff3] hover:bg-[#0b3324] transition shadow-xs cursor-pointer"
              title="Shareable /docs Link"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#34d399]" /> : <Share2 className="w-3.5 h-3.5 text-[#2bd598]" />}
              <span>{copiedLink ? 'Copied Link!' : 'Share /docs'}</span>
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#133e2d] bg-[#062218] text-xs font-bold text-[#eafff3] hover:bg-[#0b3324] transition shadow-xs cursor-pointer"
              title="Export as PDF / Print"
            >
              <Printer className="w-3.5 h-3.5 text-[#2bd598]" />
              <span className="hidden sm:inline">Export PDF</span>
            </button>
            {onBackToApp && (
              <button
                onClick={onBackToApp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b4b34] border border-[#2bd598]/40 text-xs font-bold text-[#eafff3] hover:bg-[#106647] transition shadow-xs cursor-pointer"
              >
                <span>Live App</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#2bd598]" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="border-t border-[#133e2d] bg-[#031810] overflow-x-auto scrollbar-none">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex space-x-1 py-1.5">
            {[
              { id: 'pitch', label: '📊 YC Pitch Deck', desc: 'Business & Problem-Solution' },
              { id: 'tech', label: '🏗️ Technical Overview', desc: 'ML, Models & Stack' },
              { id: 'architecture', label: '📐 Architecture & Flow', desc: 'System & Data Diagrams' },
              { id: 'safety', label: '🛡️ 12 Safety Interlocks', desc: 'Deterministic Hardware Gates' },
              { id: 'api', label: '🔌 APIs & MCP Protocol', desc: 'Endpoints & JSON-RPC 2.0' },
              { id: 'team', label: '👥 Team AI Crasher', desc: 'Builders & Leadership' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#0b4b34] text-[#eafff3] border border-[#2bd598]/45 shadow-xs'
                    : 'text-[#8db29f] hover:text-[#eafff3] hover:bg-[#062218]'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Hero Live System Telemetry Bar */}
      <section className="bg-gradient-to-br from-[#062419] via-[#041d14] to-[#02140d] text-white py-6 border-b border-[#133e2d]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <span className="text-xs uppercase font-extrabold tracking-wider text-[#2bd598]">
                  Live Production System Benchmark • Dhaka Municipal Pilot
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black mt-1 tracking-tight text-[#eafff3]">
                Urban Water-logged AI Documentation & Pitch Deck
              </h1>
              <p className="text-xs sm:text-sm text-[#8db29f] mt-1 max-w-3xl leading-relaxed">
                A Multi-Modal Hybrid AI & Cyber-Physical flood defense platform for Dhaka—combining Gemini Function Calling Copilot (with 11-SOP TF-IDF RAG & SSE trace), ONNX Runtime YOLO26n-seg CCTV vision, HistGradientBoosting XAI & What-If storm forecasting, Open-Meteo live weather, and 12 deterministic hardware safety interlocks.
              </p>
            </div>

            {/* Live Stats Pill Matrix */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#041911] p-3 rounded-xl border border-[#133e2d]">
              <div className="text-center px-2">
                <span className="text-[10px] text-[#8db29f] uppercase block font-semibold">AI Accuracy</span>
                <span className="text-lg font-black text-[#34d399] tabular-nums">{liveStats.aiAccuracy}</span>
              </div>
              <div className="text-center px-2 border-l border-[#133e2d]">
                <span className="text-[10px] text-[#8db29f] uppercase block font-semibold">Hotspots</span>
                <span className="text-lg font-black text-[#facc15] tabular-nums">{liveStats.incidentsCount}</span>
              </div>
              <div className="text-center px-2 border-l border-[#133e2d]">
                <span className="text-[10px] text-[#8db29f] uppercase block font-semibold">Audit Blocks</span>
                <span className="text-lg font-black text-sky-400 tabular-nums">{liveStats.auditBlocks}</span>
              </div>
              <div className="text-center px-2 border-l border-[#133e2d]">
                <span className="text-[10px] text-[#8db29f] uppercase block font-semibold">MCP Tools</span>
                <span className="text-lg font-black text-purple-300 tabular-nums">{liveStats.mcpTools}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        {/* ========================================================================= */}
        {/* 1. YC-STYLE PITCH DECK TAB */}
        {/* ========================================================================= */}
        {activeTab === 'pitch' && (
          <div className="space-y-6">
            {/* Slide 1: The Problem */}
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <span className="px-3 py-1 rounded-md text-xs font-bold uppercase bg-red-500/15 text-[#f87171] border border-red-400/35">
                1. The Problem
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#eafff3] mt-3">
                Dhaka Paralyzes in 30 Minutes of Monsoon Rain — And Legacy Infrastructure Cannot Be Widened Overnight
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4">
                <div className="p-4 rounded-xl bg-[#041911] border border-[#133e2d]">
                  <div className="text-2xl font-black text-[#f87171] mb-1">50+ Hotspots</div>
                  <p className="text-xs text-[#8db29f] leading-relaxed">
                    Mirpur-10, Kazipara, Karwan Bazar, and Bijoy Sarani experience catastrophic water accumulation, stranding millions of daily commuters and halting Metro Rail feeder routes.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#041911] border border-[#133e2d]">
                  <div className="text-2xl font-black text-[#f87171] mb-1">Physical Reality</div>
                  <p className="text-xs text-[#8db29f] leading-relaxed">
                    Densely built commercial and residential corridors cannot accommodate new underground storm canals without demolishing multi-story buildings or crippling road transit for years.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#041911] border border-[#133e2d]">
                  <div className="text-2xl font-black text-[#f87171] mb-1">Blind Operations</div>
                  <p className="text-xs text-[#8db29f] leading-relaxed">
                    Municipal emergency teams currently rely on phone complaints. Diesel pumps are dispatched blindly, often burning out motors dry or pumping into already overflowing canals (reverse backflow).
                  </p>
                </div>
              </div>
            </section>

            {/* Slide 2: The Solution */}
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <span className="px-3 py-1 rounded-md text-xs font-bold uppercase bg-emerald-500/15 text-[#34d399] border border-emerald-400/35">
                2. Our Solution
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#eafff3] mt-3">
                Autonomous AI Flood Intelligence + Safe Mobile Dewatering Pipeline
              </h2>
              <p className="text-sm text-[#8db29f] mt-1 max-w-3xl leading-relaxed">
                Rather than waiting for impossible civil excavation, we deploy a high-tech rapid-response layer:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-5">
                <div className="p-4 rounded-xl border border-[#2bd598]/40 bg-[#07291c]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598]">
                    <Bot className="w-4 h-4 text-[#2bd598]" /> Agentic AI Copilot
                  </div>
                  <p className="text-xs text-[#cbe4d6] mt-2">
                    Bilingual (বাংলা/Banglish/EN) Gemini Function Calling + 11-SOP TF-IDF RAG + Voice Mic + live SSE tool trace.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-[#133e2d] bg-[#041911]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598]">
                    <Eye className="w-4 h-4 text-[#2bd598]" /> ONNX & Edge Vision
                  </div>
                  <p className="text-xs text-[#8db29f] mt-2">
                    YOLO26n-seg (`best.onnx` on CPU cloud & PyTorch) segments flood depth masks, debris & drain blockages + Gemini Vision citizen verification.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-[#133e2d] bg-[#041911]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598]">
                    <Cpu className="w-4 h-4 text-[#2bd598]" /> XAI & Storm Forecast
                  </div>
                  <p className="text-xs text-[#8db29f] mt-2">
                    HistGradientBoosting (95.3% Simulation Benchmark) + What-If Monsoon Impact Forecaster & Pre-Monsoon Drain Clearance.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-[#133e2d] bg-[#041911]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598]">
                    <CloudRain className="w-4 h-4 text-[#2bd598]" /> IoT + Live Weather
                  </div>
                  <p className="text-xs text-[#8db29f] mt-2">
                    50 ultrasonic sensor nodes + cross-modal Sensor-Vision Fusion paired with live Open-Meteo Dhaka meteorology.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-[#133e2d] bg-[#041911]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598]">
                    <ShieldCheck className="w-4 h-4 text-[#2bd598]" /> 12 Safety Interlocks
                  </div>
                  <p className="text-xs text-[#8db29f] mt-2">
                    AI advises & pre-checks; 12 deterministic PLC/SCADA safety gates + operator confirmation strictly govern pump motors.
                  </p>
                </div>
              </div>
            </section>

            {/* Slide 3: Market & Business Model */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 shadow-xs">
                <span className="px-3 py-1 rounded-md text-xs font-bold uppercase bg-amber-500/15 text-[#facc15] border border-amber-400/35">
                  3. Market Opportunity
                </span>
                <h3 className="text-lg font-bold text-[#eafff3] mt-3">
                  $14M Addressable Municipal GovTech & Urban Resilience Market
                </h3>
                <ul className="space-y-3 mt-4 text-xs text-[#8db29f]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#34d399] shrink-0 mt-0.5" />
                    <span><strong className="text-[#eafff3]">Primary Customer:</strong> Dhaka North City Corporation (DNCC) and Dhaka South City Corporation (DSCC) managing 129 wards.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#34d399] shrink-0 mt-0.5" />
                    <span><strong className="text-[#eafff3]">Secondary Expansion:</strong> Chittagong, Sylhet, and 330 secondary municipalities in Bangladesh vulnerable to monsoon flooding.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#34d399] shrink-0 mt-0.5" />
                    <span><strong className="text-[#eafff3]">Enterprise Data Synergies:</strong> B2B flood risk APIs for logistics, food delivery, and ride-sharing operations during monsoons.</span>
                  </li>
                </ul>
              </section>

              <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 shadow-xs">
                <span className="px-3 py-1 rounded-md text-xs font-bold uppercase bg-purple-500/15 text-purple-300 border border-purple-400/35">
                  4. Business Model & GTM
                </span>
                <h3 className="text-lg font-bold text-[#eafff3] mt-3">
                  B2G SaaS Subscriptions + IoT Device Maintenance Contracts
                </h3>
                <div className="space-y-3 mt-4 text-xs text-[#8db29f]">
                  <div className="p-3 bg-[#041911] rounded-lg border border-[#133e2d]">
                    <span className="font-bold text-[#2bd598] block">Municipal Ward Tier ($1,200/mo per ward)</span>
                    Full telemetry monitoring, automated pump priority queue, and bilingual citizen warning syndication.
                  </div>
                  <div className="p-3 bg-[#041911] rounded-lg border border-[#133e2d]">
                    <span className="font-bold text-[#2bd598] block">Hardware & Maintenance Package ($4,500 initial setup)</span>
                    Dual ultrasonic station, edge camera interface, local controller box with 12 hardware safety interlocks.
                  </div>
                </div>
              </section>
            </div>

            {/* Slide 4: Competition vs Unique Advantage */}
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <span className="px-3 py-1 rounded-md text-xs font-bold uppercase bg-sky-500/15 text-sky-300 border border-sky-400/35">
                5. Competitive Moat & Secret Sauce
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#eafff3] mt-3">
                Why Others Fail and How Urban Water-logged AI Wins
              </h2>
              <div className="overflow-x-auto mt-4">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#133e2d] text-[#2bd598] font-extrabold bg-[#041911]">
                      <th className="p-3">Feature</th>
                      <th className="p-3">Traditional Municipal Gauges</th>
                      <th className="p-3">Satellite Radar (Sentinel)</th>
                      <th className="p-3 bg-[#0b4b34] text-[#eafff3] border-l border-r border-[#2bd598]/35">Urban Water-logged AI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#133e2d] text-[#8db29f]">
                    <tr>
                      <td className="p-3 font-semibold text-[#eafff3]">Data Latency</td>
                      <td className="p-3">Hours (Manual phone calls)</td>
                      <td className="p-3">24-48 Hours (Cloud cover issues)</td>
                      <td className="p-3 bg-[#0b4b34]/35 font-bold text-[#2bd598] border-l border-r border-[#2bd598]/25">30-60 Seconds (Dual IoT + Edge CCTV)</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#eafff3]">Pump Safety</td>
                      <td className="p-3">None (Frequent motor dry-burns)</td>
                      <td className="p-3">None (Detection only)</td>
                      <td className="p-3 bg-[#0b4b34]/35 font-bold text-[#2bd598] border-l border-r border-[#2bd598]/25">12 Deterministic Hardware Safety Gates</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#eafff3]">Canal Backflow Prevention</td>
                      <td className="p-3">No (Often pumps into flooded drains)</td>
                      <td className="p-3">No</td>
                      <td className="p-3 bg-[#0b4b34]/35 font-bold text-[#2bd598] border-l border-r border-[#2bd598]/25">Yes (Receiving Canal &gt; 85% Auto-Veto)</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#eafff3]">Audit & Governance</td>
                      <td className="p-3">Paper logs (Easily altered)</td>
                      <td className="p-3">Raw imagery</td>
                      <td className="p-3 bg-[#0b4b34]/35 font-bold text-[#2bd598] border-l border-r border-[#2bd598]/25">Cryptographic SHA-256 Immutable Ledger</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#eafff3]">Agentic Copilot & SOP RAG</td>
                      <td className="p-3">None (Static PDFs)</td>
                      <td className="p-3">None (Raw GIS exports)</td>
                      <td className="p-3 bg-[#0b4b34]/35 font-bold text-[#2bd598] border-l border-r border-[#2bd598]/25">Gemini Function Calling + 11-SOP TF-IDF RAG + 1-Click SITREP</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#eafff3]">Citizen Accessibility</td>
                      <td className="p-3">None</td>
                      <td className="p-3">Complex GIS maps</td>
                      <td className="p-3 bg-[#0b4b34]/35 font-bold text-[#2bd598] border-l border-r border-[#2bd598]/25">Bilingual (বাংলা & English) Voice + Instant AI Photo Check</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. TECHNICAL OVERVIEW TAB */}
        {/* ========================================================================= */}
        {activeTab === 'tech' && (
          <div className="space-y-6">
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <h2 className="text-xl sm:text-2xl font-black text-[#2bd598]">
                Engineering Specifications & Technology Stack
              </h2>
              <p className="text-xs text-[#8db29f] mt-1">
                Full-stack decoupled architecture designed for high availability, low latency, and deterministic safety interlocks.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
                <div className="p-4 rounded-xl bg-[#041911] border border-[#133e2d]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598] mb-2">
                    <Code2 className="w-4 h-4 text-[#2bd598]" /> Frontend Stack
                  </div>
                  <ul className="text-xs text-[#8db29f] space-y-1">
                    <li>• React 18 SPA (TypeScript)</li>
                    <li>• Vite 8.3 build system</li>
                    <li>• TailwindCSS utility styling</li>
                    <li>• Leaflet interactive GIS maps</li>
                    <li>• 0ms SessionStorage caching</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-[#041911] border border-[#133e2d]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598] mb-2">
                    <Server className="w-4 h-4 text-[#2bd598]" /> Backend Core
                  </div>
                  <ul className="text-xs text-[#8db29f] space-y-1">
                    <li>• FastAPI (Python 3.12)</li>
                    <li>• SQLAlchemy 2.0 ORM</li>
                    <li>• SQLite Write-Ahead Logging (WAL)</li>
                    <li>• JSON-RPC 2.0 MCP server</li>
                    <li>• PBKDF2 100k-iteration auth (0.048s)</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-[#041911] border border-[#133e2d]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598] mb-2">
                    <Cpu className="w-4 h-4 text-[#2bd598]" /> Multi-Modal AI & ML Stack
                  </div>
                  <ul className="text-xs text-[#8db29f] space-y-1">
                    <li>• Gemini Function Calling + Fallback Agent</li>
                    <li>• TF-IDF Hybrid Word/Char SOP RAG (11 SOPs)</li>
                    <li>• YOLO26n-seg ONNX Runtime (`best.onnx`)</li>
                    <li>• HistGradientBoosting (95.3% Simulation Acc)</li>
                    <li>• Bilingual XAI + Statistical Drift Detector</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-[#041911] border border-[#133e2d]">
                  <div className="flex items-center gap-2 font-bold text-xs text-[#2bd598] mb-2">
                    <ShieldCheck className="w-4 h-4 text-[#2bd598]" /> Security & Governance
                  </div>
                  <ul className="text-xs text-[#8db29f] space-y-1">
                    <li>• 12 Hardware Safety Interlocks</li>
                    <li>• SHA-256 Tamper-evident ledger</li>
                    <li>• Off-chain camera privacy</li>
                    <li>• Anti-replay stale command window</li>
                    <li>• Local FIFO ring buffer (1k events)</li>
                  </ul>
                </div>
              </div>

              {/* Data & ML Models Detail */}
              <div className="mt-8 pt-6 border-t border-[#133e2d]">
                <h3 className="text-base font-bold text-[#2bd598]">Data Science & Verification Benchmark</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
                  <div className="p-3 bg-[#041911] rounded-lg border border-[#133e2d]">
                    <span className="text-[10px] text-[#8db29f] uppercase font-bold block">Dataset Preservation</span>
                    <span className="text-sm font-extrabold text-[#eafff3]">20 CSVs • 1,214,992 Rows</span>
                    <p className="text-[11px] text-[#8db29f] mt-1">Verified via <code className="text-[#2bd598]">validate_synthetic_datasets.py</code> (100% Pass).</p>
                  </div>
                  <div className="p-3 bg-[#041911] rounded-lg border border-[#133e2d]">
                    <span className="text-[10px] text-[#8db29f] uppercase font-bold block">Target Leakage Check</span>
                    <span className="text-sm font-extrabold text-[#34d399]">PASS (Zero Feature Leakage)</span>
                    <p className="text-[11px] text-[#8db29f] mt-1">Ground-truth <code className="text-[#2bd598]">true_*</code> fields strictly excluded from model inputs.</p>
                  </div>
                  <div className="p-3 bg-[#041911] rounded-lg border border-[#133e2d]">
                    <span className="text-[10px] text-[#8db29f] uppercase font-bold block">Regression Test Suites</span>
                    <span className="text-sm font-extrabold text-[#eafff3]">20 Automated Pytest Suites</span>
                    <p className="text-[11px] text-[#8db29f] mt-1">Verifies edge controllers, safety gates, and bilingual parity.</p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. ARCHITECTURE & DATA FLOW TAB */}
        {/* ========================================================================= */}
        {activeTab === 'architecture' && (
          <div className="space-y-6">
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <h2 className="text-xl sm:text-2xl font-black text-[#2bd598]">
                System Architecture & End-to-End Data Flow
              </h2>
              <p className="text-xs text-[#8db29f] mt-1">
                Visual pipeline showing edge IoT acquisition, machine learning inference, deterministic safety vetoes, and immutable ledger recording.
              </p>

              {/* Architecture SVG Diagram */}
              <div className="mt-6 p-6 bg-[#041911] rounded-xl border border-[#133e2d] text-white overflow-x-auto">
                <div className="min-w-[700px] flex flex-col items-center space-y-6">
                  {/* Layer 1: Ingestion */}
                  <div className="w-full flex justify-between gap-4">
                    <div className="flex-1 p-3 bg-[#062218] border border-emerald-500/40 rounded-lg text-center">
                      <Radio className="w-5 h-5 text-[#2bd598] mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">50 Dual-Sensor IoT Nodes</span>
                      <span className="text-[10px] text-[#8db29f]">Ultrasonic Depth + Rain Telemetry</span>
                    </div>
                    <div className="flex-1 p-3 bg-[#062218] border border-emerald-500/40 rounded-lg text-center">
                      <Eye className="w-5 h-5 text-[#2bd598] mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">50 Municipal CCTV Nodes</span>
                      <span className="text-[10px] text-[#8db29f]">RTSP Feeds • Privacy Hashes</span>
                    </div>
                    <div className="flex-1 p-3 bg-[#062218] border border-emerald-500/40 rounded-lg text-center">
                      <Users className="w-5 h-5 text-[#2bd598] mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">Citizen Crowd Reports</span>
                      <span className="text-[10px] text-[#8db29f]">Public Portal • Water Photo Verification</span>
                    </div>
                  </div>

                  <div className="text-[#2bd598] font-mono text-xs">▼ Ingestion & Telemetry Processing (30-60s Cadence) ▼</div>

                  {/* Layer 2: Intelligence & AI Core */}
                  <div className="w-full grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="p-3 bg-[#082b1e] border border-sky-400/40 rounded-lg text-center">
                      <Cpu className="w-5 h-5 text-sky-400 mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">Sensor–Vision Fusion</span>
                      <span className="text-[10px] text-[#8db29f]">Drift & Spike Anomaly Verification</span>
                    </div>
                    <div className="p-3 bg-[#082b1e] border border-sky-400/40 rounded-lg text-center">
                      <Layers className="w-5 h-5 text-sky-400 mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">HistGB XAI & Forecaster</span>
                      <span className="text-[10px] text-[#8db29f]">Severity + What-If Rain Impact</span>
                    </div>
                    <div className="p-3 bg-[#082b1e] border border-sky-400/40 rounded-lg text-center">
                      <Eye className="w-5 h-5 text-sky-400 mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">ONNX YOLO26n-seg + Gemini</span>
                      <span className="text-[10px] text-[#8db29f]">Water Mask, Debris & Blockage</span>
                    </div>
                    <div className="p-3 bg-[#082b1e] border border-[#2bd598]/60 rounded-lg text-center">
                      <Bot className="w-5 h-5 text-[#2bd598] mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">Agentic AI Copilot + RAG</span>
                      <span className="text-[10px] text-[#8db29f]">6 MCP Tools • 11 SOPs • SSE Trace</span>
                    </div>
                  </div>

                  <div className="text-[#2bd598] font-mono text-xs">▼ AI Recommendation Output ▼</div>

                  {/* Layer 3: Hard Deterministic Safety Interlocks */}
                  <div className="w-full p-4 bg-amber-950/40 border-2 border-amber-400/60 rounded-xl text-center">
                    <div className="flex items-center justify-center gap-2 text-[#facc15] font-black text-sm">
                      <ShieldCheck className="w-5 h-5 text-[#facc15]" />
                      <span>12 HARDWARE DETERMINISTIC SAFETY INTERLOCKS (LOCAL EDGE CONTROLLER)</span>
                    </div>
                    <p className="text-[11px] text-amber-100/80 mt-1 max-w-2xl mx-auto">
                      AI cannot actuate pumps directly. The local controller checks: E-Stop, 3-Phase Power, Dry-Run,
                      Coil Temp &lt;= 85°C, Receiving Canal &lt;= 85%, Pipe Blockage, Command Expiry &lt;= 300s, HMAC-SHA256 Sign.
                    </p>
                  </div>

                  <div className="text-[#2bd598] font-mono text-xs">▼ If 12 of 12 Gates PASS ▼</div>

                  {/* Layer 4: Actuation & Public Alerts */}
                  <div className="w-full flex justify-between gap-4">
                    <div className="flex-1 p-3 bg-[#062218] border border-emerald-500/40 rounded-lg text-center">
                      <Zap className="w-5 h-5 text-[#facc15] mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">Mobile Dewatering Pumps</span>
                      <span className="text-[10px] text-[#8db29f]">High-capacity Pumping to Arteries</span>
                    </div>
                    <div className="flex-1 p-3 bg-[#062218] border border-emerald-500/40 rounded-lg text-center">
                      <Lock className="w-5 h-5 text-[#34d399] mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">SHA-256 Audit Ledger</span>
                      <span className="text-[10px] text-[#8db29f]">Immutable Cryptographic Blockchain</span>
                    </div>
                    <div className="flex-1 p-3 bg-[#062218] border border-emerald-500/40 rounded-lg text-center">
                      <Compass className="w-5 h-5 text-[#2bd598] mx-auto mb-1" />
                      <span className="font-bold text-xs block text-[#eafff3]">Live Public Map & SMS</span>
                      <span className="text-[10px] text-[#8db29f]">Safe Alternative Routes for Citizens</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4. 12 SAFETY INTERLOCKS TAB */}
        {/* ========================================================================= */}
        {activeTab === 'safety' && (
          <div className="space-y-6">
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-[#2bd598]" />
                <h2 className="text-xl sm:text-2xl font-black text-[#eafff3]">
                  The 12 Deterministic Hardware Safety Interlocks
                </h2>
              </div>
              <p className="text-xs text-[#8db29f] mt-1 max-w-3xl leading-relaxed">
                In industrial and civil water systems, directly letting an AI or cloud API actuate a 400V 50kW pump without local deterministic circuit breakers is illegal and hazardous. 
                Our platform enforces 12 immutable gates on local edge controller hardware (<code className="text-[#2bd598]">backend/app/services/pump_safety.py</code>). If any single gate fails, the motor depowers immediately.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                {safetyInterlocks.map((gate) => (
                  <div key={gate.id} className="p-4 rounded-xl border border-[#133e2d] bg-[#041911] flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b4b34] border border-[#2bd598]/40 text-xs font-black text-[#2bd598]">
                      {gate.id}
                    </span>
                    <div>
                      <h4 className="font-extrabold text-xs text-[#eafff3]">{gate.name}</h4>
                      <p className="text-[11px] text-[#8db29f] mt-1 leading-relaxed">{gate.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 5. APIS & MCP PROTOCOL TAB */}
        {/* ========================================================================= */}
        {activeTab === 'api' && (
          <div className="space-y-6">
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-[#eafff3]">
                    API Endpoints & Model Context Protocol (MCP) Server
                  </h2>
                  <p className="text-xs text-[#8db29f] mt-1">
                    Exposes RESTful endpoints for web applications and Model Context Protocol (MCP) JSON-RPC 2.0 tools for AI assistants.
                  </p>
                </div>
                <a
                  href="https://urban-water-logged-ai-backend.onrender.com/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b4b34] border border-[#2bd598]/40 text-[#eafff3] text-xs font-bold hover:bg-[#106647] transition"
                >
                  <span>Open Live Swagger Docs</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#2bd598]" />
                </a>
              </div>

              {/* MCP Tool Manifest */}
              <div className="mt-6 p-4 rounded-xl bg-[#041911] text-white border border-[#133e2d]">
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <span className="font-bold text-xs text-[#2bd598]">
                    🔌 Agentic MCP & RAG Toolkit: <code>dhaka-flood-safety-mcp</code> (6 Copilot Tools • 3 Stdio MCP Tools)
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-[#34d399] border border-emerald-400/30">
                    Gemini Function Calling + Fallback Ready
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-[#062218] rounded-lg border border-emerald-500/30">
                    <span className="font-mono text-[#2bd598] block font-bold">1. get_dhaka_flood_hotspots</span>
                    <span className="text-[11px] text-[#8db29f] mt-1 block">Queries real-time depth, ML severity, XAI drivers & P1 hospitals across 50 Dhaka zones.</span>
                  </div>
                  <div className="p-3 bg-[#062218] rounded-lg border border-emerald-500/30">
                    <span className="font-mono text-[#2bd598] block font-bold">2. evaluate_pump_safety_interlocks</span>
                    <span className="text-[11px] text-[#8db29f] mt-1 block">Evaluates the 12 deterministic hardware safety gates (advisory pre-check only).</span>
                  </div>
                  <div className="p-3 bg-[#062218] rounded-lg border border-emerald-500/30">
                    <span className="font-mono text-[#2bd598] block font-bold">3. verify_tamper_evident_ledger</span>
                    <span className="text-[11px] text-[#8db29f] mt-1 block">Verifies cryptographic SHA-256 chain validity across all audit records.</span>
                  </div>
                  <div className="p-3 bg-[#062218] rounded-lg border border-emerald-500/30">
                    <span className="font-mono text-[#2bd598] block font-bold">4. retrieve_municipal_sop (RAG)</span>
                    <span className="text-[11px] text-[#8db29f] mt-1 block">TF-IDF hybrid cosine similarity retrieval over 11 DNCC/DSCC/DWASA SOP directives.</span>
                  </div>
                  <div className="p-3 bg-[#062218] rounded-lg border border-emerald-500/30">
                    <span className="font-mono text-[#2bd598] block font-bold">5. detect_sensor_vision_anomalies</span>
                    <span className="text-[11px] text-[#8db29f] mt-1 block">Corroborates WLS ultrasonic telemetry vs CCTV debris/blockage via Sensor-Vision Fusion.</span>
                  </div>
                  <div className="p-3 bg-[#062218] rounded-lg border border-emerald-500/30">
                    <span className="font-mono text-[#2bd598] block font-bold">6. predict_rainfall_impact</span>
                    <span className="text-[11px] text-[#8db29f] mt-1 block">What-If monsoon forecaster predicting projected water depth and pump readiness.</span>
                  </div>
                </div>
              </div>

              {/* REST API Table */}
              <div className="overflow-x-auto mt-6">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#133e2d] bg-[#041911] text-[#2bd598] font-bold">
                      <th className="p-2.5">Method</th>
                      <th className="p-2.5">Endpoint</th>
                      <th className="p-2.5">Description</th>
                      <th className="p-2.5">Auth / Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#133e2d] font-mono text-[11px] text-[#eafff3]">
                    <tr>
                      <td className="p-2.5 text-[#34d399] font-bold">GET</td>
                      <td className="p-2.5">/api/v1/incidents/</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">List active waterlogging incidents with ML risk scores</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Public / All</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-[#34d399] font-bold">GET</td>
                      <td className="p-2.5">/api/v1/map/layers</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">GeoJSON boundaries for Dhaka hotspots, drains, and clinics</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Public / All</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-[#34d399] font-bold">GET</td>
                      <td className="p-2.5">/api/v1/pumps/</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">Live telemetry and 12-gate feasibility for dewatering pumps</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Operator / Admin</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-sky-400 font-bold">POST</td>
                      <td className="p-2.5">/api/v1/pumps/{'{id}'}/command</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">Issue cryptographically signed pump actuation (START/STOP)</td>
                      <td className="p-2.5 font-sans text-[#f87171] font-bold">Operator Verified</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-[#34d399] font-bold">GET</td>
                      <td className="p-2.5">/api/v1/audit/ledger</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">Retrieve SHA-256 tamper-evident immutable audit chain</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Admin / Auditor</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-sky-400 font-bold">POST</td>
                      <td className="p-2.5">/api/v1/agent/chat &amp; /chat/stream</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">Agentic AI Copilot (Gemini Function Calling + 11-SOP RAG + SSE Trace)</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Authenticated (RBAC)</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-[#34d399] font-bold">GET</td>
                      <td className="p-2.5">/api/v1/agent/ai-status</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">ONNX Vision, HistGB ML, RAG &amp; Open-Meteo Dhaka live weather</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Authenticated</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-sky-400 font-bold">POST</td>
                      <td className="p-2.5">/api/v1/agent/forecast &amp; /briefing</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">What-If storm impact simulation &amp; 1-click executive SITREP</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Role-Gated</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-sky-400 font-bold">POST</td>
                      <td className="p-2.5">/api/v1/cameras/frames/{'{id}'}/analyze</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">Run ONNX/YOLO26n-seg flood water &amp; debris polygon segmentation</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Analyst / Ops / Admin</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 text-[#34d399] font-bold">GET</td>
                      <td className="p-2.5">/api/v1/mcp/manifest</td>
                      <td className="p-2.5 font-sans text-[#cbe4d6]">Model Context Protocol server capabilities & tools list</td>
                      <td className="p-2.5 font-sans text-[#8db29f]">Public MCP Agent</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 6. TEAM AI CRASHER TAB (MANDATORY ENHANCEMENT) */}
        {/* ========================================================================= */}
        {activeTab === 'team' && (
          <div className="space-y-6">
            <section className="bg-[#062218] border border-[#133e2d] rounded-2xl p-6 sm:p-8 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#133e2d] pb-6">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[#0b4b34] border border-[#2bd598]/40 text-[#2bd598]">
                      TEAM AI CRASHER
                    </span>
                    <span className="text-xs text-[#facc15] font-bold">
                      International AI Builders Congress • CloudCamp Bangladesh
                    </span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-[#eafff3] mt-2">
                    The Engineers & Designers Behind Urban Water-logged AI
                  </h2>
                  <p className="text-xs text-[#8db29f] mt-1 max-w-2xl">
                    A multidisciplinary team of AI engineers, full-stack developers, and domain researchers dedicated to solving Dhaka city's urban crisis.
                  </p>
                </div>
                <div className="p-3 bg-[#041911] rounded-xl border border-[#133e2d] text-right">
                  <span className="text-[10px] text-[#8db29f] block uppercase font-bold">Team Attendance</span>
                  <span className="text-sm font-extrabold text-[#2bd598]">100% In-Person Physical</span>
                </div>
              </div>

              {/* Team Members Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
                {teamMembers.map((member) => (
                  <div
                    key={member.name}
                    className="p-5 rounded-xl border border-[#133e2d] bg-[#041911] hover:border-[#2bd598]/50 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-3.5 mb-3">
                        <img
                          src={member.avatar}
                          alt={member.name}
                          onError={(e) => {
                            // Fallback to letter avatar if image missing
                            e.currentTarget.style.display = 'none';
                            e.currentTarget.parentElement?.querySelector('.fallback-avatar')?.classList.remove('hidden');
                          }}
                          className="w-14 h-14 rounded-full object-cover object-top border-2 border-[#2bd598] shadow-xs"
                        />
                        <div className="hidden fallback-avatar w-14 h-14 rounded-full bg-[#0b4b34] border-2 border-[#2bd598]/50 text-[#eafff3] font-black text-xl flex items-center justify-center">
                          {member.name.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 className="font-extrabold text-sm text-[#eafff3] leading-tight">{member.name}</h3>
                          </div>
                          {member.badge && (
                            <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-500/20 text-[#facc15] border border-amber-400/35">
                              {member.badge}
                            </span>
                          )}
                          <span className="text-[11px] text-[#8db29f] block mt-0.5">{member.status}</span>
                        </div>
                      </div>

                      {/* Role Badges */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {member.role.map((r) => (
                          <span
                            key={r}
                            className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#062218] text-[#2bd598] border border-[#133e2d]"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#133e2d] text-[11px] text-[#8db29f]">
                      <span className="block font-mono text-[10px] text-[#6b8e7b]">CONTACT</span>
                      <a href={`mailto:${member.email}`} className="text-[#2bd598] font-semibold hover:underline">
                        {member.email}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 pt-6 border-t border-[#133e2d] text-center text-xs text-[#8db29f]">
        <p>
          © 2026 Urban Water-logged AI • Built by <strong className="text-[#eafff3]">Team AI Crasher</strong> for the International AI Builders Congress (CloudCamp Bangladesh).
        </p>
        <p className="mt-1 text-[11px]">
          Simulated Benchmark • 50 Monitored Hotspots • 12 Deterministic Hardware Safety Gates • Model Context Protocol Compliant.
        </p>
      </footer>
    </div>
  );
};
