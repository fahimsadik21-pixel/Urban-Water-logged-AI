import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Activity,
  Bot,
  CloudRain,
  Copy,
  Cpu,
  FileText,
  Loader2,
  MapPinned,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { apiFetch } from '../lib/api';
import { openCopilotWithPrompt } from '../lib/copilot';
import type { HotspotFeature, IncidentRecord, UserRole } from '../types';

interface AIStatusResponse {
  vision_engine: { model_loaded: boolean; runtime_engine: string; model_version: string };
  tabular_ml_engine: { model_loaded: boolean; architecture: string; simulation_test_macro_f1: number };
  agentic_llm_engine: { gemini_configured: boolean; primary_model: string; sop_rag_chunks: number };
  token_economy?: {
    total_requests: number;
    cache_hits: number;
    zero_token_edge_requests: number;
    total_tokens_used: number;
    estimated_tokens_saved: number;
    savings_percent: number;
  };
  live_weather: {
    live_weather_available: boolean;
    source: string;
    temperature_c: number;
    next_6h_rainfall_mm: number;
    condition_en: string;
    condition_bn: string;
  };
  preventive_drain_risks: Array<{
    location_id: string;
    zone_name: string;
    preventive_risk_score: number;
    base_blockage_percent: number;
  }>;
  safety_interlocks_active: number;
}

interface GovernmentOverviewProps {
  role: UserRole;
  hotspots: HotspotFeature[];
  incidents: IncidentRecord[];
  isSidebarOpen: boolean;
  onRoleServiceClick: () => void;
}

export function GovernmentOverview({
  role,
  hotspots,
  incidents,
  isSidebarOpen,
  onRoleServiceClick,
}: GovernmentOverviewProps) {
  const { lang, formatNumber } = useLanguage();
  const bn = lang === 'bn';

  const [aiStatus, setAiStatus] = useState<AIStatusResponse | null>(() => {
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem('uwai_ai_status') : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [rainSimMm, setRainSimMm] = useState<number>(40);
  const [forecastRes, setForecastRes] = useState<{
    summary: { projected_severe_count: number; projected_waterlogged_count: number };
    top_at_risk_zones: Array<{ location_id: string; zone_name: string; projected_depth_cm: number; predicted_severity: string }>;
  } | null>(null);
  const [runningForecast, setRunningForecast] = useState(false);

  const [briefingModal, setBriefingModal] = useState<{
    generated_at: string;
    provider_mode: string;
    briefing_text: string;
  } | null>(null);
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [copiedBriefing, setCopiedBriefing] = useState(false);

  useEffect(() => {
    let active = true;
    try {
      const cacheRole = typeof window !== 'undefined' ? sessionStorage.getItem('uwai_ai_status_role') : null;
      const cacheTs = typeof window !== 'undefined' ? Number(sessionStorage.getItem('uwai_ai_status_ts') || '0') : 0;
      if (cacheRole === role && aiStatus && Date.now() - cacheTs < 60000) {
        return;
      }
    } catch {
      // ignore
    }
    apiFetch<AIStatusResponse>('/api/v1/agent/ai-status')
      .then((res) => {
        if (!active) return;
        setAiStatus(res);
        try {
          sessionStorage.setItem('uwai_ai_status', JSON.stringify(res));
          sessionStorage.setItem('uwai_ai_status_role', role);
          sessionStorage.setItem('uwai_ai_status_ts', String(Date.now()));
        } catch {
          // ignore
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [role]);

  const handleRunForecast = async () => {
    setRunningForecast(true);
    try {
      const res = await apiFetch<any>('/api/v1/agent/forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rainfall_mm_per_hour: rainSimMm, duration_hours: 1.0 }),
      });
      setForecastRes(res);
    } catch {
      // Fallback safely
    } finally {
      setRunningForecast(false);
    }
  };

  const handleOpenBriefing = async () => {
    setLoadingBriefing(true);
    try {
      const res = await apiFetch<any>('/api/v1/agent/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: lang }),
      });
      setBriefingModal(res);
    } catch {
      // ignore
    } finally {
      setLoadingBriefing(false);
    }
  };

  const severe = hotspots.filter((item) => item.properties.current_severity === 'Severe').length;
  const waterlogged = hotspots.filter((item) => item.properties.current_severity === 'Waterlogged').length;
  const activeCount =
    incidents.length > 0
      ? incidents.length
      : hotspots.filter(
          (item) =>
            item.properties.has_incident ||
            item.properties.current_severity === 'Severe' ||
            item.properties.current_severity === 'Waterlogged' ||
            item.properties.current_severity === 'Watch'
        ).length;
  const priority =
    incidents.length > 0
      ? incidents.filter((item) => item.priority_class === 'P1').length
      : hotspots.filter((item) => item.properties.priority_class === 'P1').length;

  const serviceButtonLabel = bn
    ? role === 'civic'
      ? 'নাগরিক সেবা'
      : role === 'analyst'
      ? 'অ্যানালিস্ট সেবা'
      : role === 'operator'
      ? 'অপারেটর সেবা'
      : 'অ্যাডমিন সেবা'
    : role === 'civic'
    ? 'Citizen services'
    : role === 'analyst'
    ? 'Analyst Services'
    : role === 'operator'
    ? 'Operator Services'
    : 'Admin Services';

  const cards = [
    {
      label: bn ? 'তীব্র জলাবদ্ধতা' : 'Severe waterlogging',
      value: severe,
      hint: bn ? 'দ্রুত যাচাই প্রয়োজন' : 'Needs rapid verification',
      icon: AlertTriangle,
      valueColor: 'text-[#ef4444]',
      iconColor: 'text-[#ef4444]',
    },
    {
      label: bn ? 'জলাবদ্ধ এলাকা' : 'Waterlogged areas',
      value: waterlogged,
      hint: bn ? 'মানচিত্রে দেখুন' : 'View on the map',
      icon: MapPinned,
      valueColor: 'text-[#f97316]',
      iconColor: 'text-[#f97316]',
    },
    {
      label: bn ? 'সক্রিয় ঘটনা' : 'Active incidents',
      value: activeCount,
      hint: bn ? 'অপারেশন টিমের কিউ' : 'In the operations queue',
      icon: Activity,
      valueColor: 'text-[#2dd4bf]',
      iconColor: 'text-[#2dd4bf]',
    },
    {
      label: bn ? 'অতি গুরুত্বপূর্ণ' : 'P1 priority',
      value: priority,
      hint: bn ? 'হাসপাতাল ও জরুরি সেবা' : 'Hospital and emergency impact',
      icon: ShieldCheck,
      valueColor: 'text-[#eab308]',
      iconColor: 'text-[#eab308]',
    },
  ];

  return (
    <section className="mx-auto flex w-full max-w-[1380px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8 animate-fade-in">
      {/* Main Hero Command Card */}
      <div className="relative overflow-hidden rounded-2xl border border-[#144331] bg-gradient-to-br from-[#06291c] via-[#052116] to-[#031810] p-6 sm:p-9 shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
        {/* Subtle top highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#2bd598]/30 to-transparent"
        />

        <div className="flex flex-col-reverse items-start justify-between gap-8 lg:flex-row lg:items-center">
          {/* Left Narrative & Single Role Action */}
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2bd598]">
              {bn
                ? 'ঢাকা সিটি কর্পোরেশন · অপারেশন ড্যাশবোর্ড'
                : 'DHAKA CITY CORPORATION · OPERATIONS DASHBOARD'}
            </p>
            <h1 className="mt-3 text-2xl font-extrabold leading-[1.16] tracking-tight text-[#f0fff7] sm:text-4xl">
              {bn
                ? 'জলাবদ্ধতার খবর, যাচাই ও নিরাপদ প্রতিক্রিয়া—এক জায়গায়।'
                : 'One clear place to detect, verify and respond to waterlogging safely.'}
            </h1>
            <p className="mt-3.5 max-w-xl text-sm leading-6 text-[#9ebfae]">
              {bn
                ? 'এটি সিমুলেশন ডেমো। সেন্সর, ক্যামেরা ও নাগরিক রিপোর্টের তথ্য একত্র করে অপারেশন টিমকে সিদ্ধান্তে সহায়তা করে; পাম্পের নিরাপত্তা গেট ও অনুমোদন আলাদা থাকে।'
                : 'This is a simulation demo. It brings together sensor, camera and citizen-report evidence to support operations; pump safety gates and human approval remain separate.'}
            </p>

            {/* Single Role Service Button */}
            <div className="mt-6">
              <button
                type="button"
                onClick={onRoleServiceClick}
                aria-expanded={role === 'civic' ? undefined : isSidebarOpen}
                className={`inline-flex items-center gap-2.5 rounded-xl border px-5 py-2.5 text-sm font-bold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#2bd598]/60 ${
                  role !== 'civic' && isSidebarOpen
                    ? 'border-[#2bd598]/70 bg-[#0b3e2b] text-[#eafff3] shadow-[0_0_24px_rgba(43,213,152,0.18)]'
                    : 'border-[#1d5841] bg-[#072b1e] text-[#eafff3] hover:border-[#2bd598]/60 hover:bg-[#0a3827]'
                }`}
              >
                <span>{serviceButtonLabel}</span>
                <Users className="h-4 w-4 text-[#93c7af]" />
              </button>
            </div>
          </div>

          {/* Right Animated AI Orb Visual */}
          <div className="relative mx-auto flex h-40 w-40 shrink-0 items-center justify-center sm:h-48 sm:w-48 lg:mx-4" aria-hidden="true">
            {/* Outer Orbital Ring */}
            <div className="absolute inset-0 rounded-full border border-[#2bd598]/15 animate-orb-spin">
              <span className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[#a3e635] shadow-[0_0_10px_#a3e635]" />
            </div>
            {/* Inner Orbital Ring */}
            <div className="absolute inset-5 rounded-full border border-[#2bd598]/20 animate-orb-spin-reverse">
              <span className="absolute top-1/2 -left-1 h-2 w-2 -translate-y-1/2 rounded-full bg-[#bef264] shadow-[0_0_8px_#bef264]" />
              <span className="absolute top-1/2 -right-1 h-2 w-2 -translate-y-1/2 rounded-full bg-[#a3e635] shadow-[0_0_8px_#a3e635]" />
            </div>
            {/* Core Glowing Sphere */}
            <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-full animate-orb-float bg-[radial-gradient(circle_at_35%_30%,#5cf2c2_0%,#19b885_42%,#075e42_82%,#032b1e_100%)] shadow-[0_0_45px_rgba(43,213,152,0.45),inset_0_-8px_18px_rgba(0,0,0,0.45)]" />
          </div>
        </div>
      </div>

      {/* 4 Operational KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, hint, icon: Icon, valueColor, iconColor }) => (
          <article
            key={label}
            className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] gov-card-hover"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[13px] font-bold text-[#e2f7ec]">{label}</span>
              <Icon className={`h-5 w-5 shrink-0 ${iconColor}`} />
            </div>
            <p className={`mt-3 text-4xl font-extrabold tracking-tight tabular-nums ${valueColor}`}>
              {formatNumber(value)}
            </p>
            <p className="mt-1.5 text-xs text-[#8db29f]">{hint}</p>
          </article>
        ))}
      </div>

      {/* Hybrid AI Platform Strip: Live Weather + Multi-Model Engine Brain + What-If Forecaster & SITREP */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Card 1: Live Dhaka Weather & Preventive Drain Risks */}
        <article className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#e2f7ec] flex items-center gap-1.5">
                <CloudRain className="h-4 w-4 text-[#2bd598]" />
                {bn ? 'লাইভ ঢাকা আবহাওয়া ও প্রি-অ্যালার্ট' : 'Live Dhaka Weather & Pre-Alert'}
              </span>
              <span className="rounded-full border border-[#1b563e] bg-[#041911] px-2 py-0.5 text-[10px] font-semibold text-[#7de5bc]">
                {aiStatus?.live_weather.live_weather_available ? 'Open-Meteo Live' : 'Baseline'}
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <p className="text-2xl font-extrabold text-[#eafff3] tabular-nums">
                {aiStatus ? `${aiStatus.live_weather.temperature_c}°C` : '29.0°C'}
              </p>
              <p className="text-xs font-semibold text-[#9fc7b4]">
                {aiStatus ? (bn ? aiStatus.live_weather.condition_bn : aiStatus.live_weather.condition_en) : 'Dhaka'}
              </p>
            </div>
            <p className="mt-1 text-[11px] text-[#8db29f]">
              {bn
                ? `আগামী ৬ ঘণ্টায় সম্ভাব্য বৃষ্টিপাত: ${aiStatus?.live_weather.next_6h_rainfall_mm ?? 0} মিমি`
                : `Next 6h projected rainfall: ${aiStatus?.live_weather.next_6h_rainfall_mm ?? 0} mm`}
            </p>
          </div>

          {role !== 'civic' && aiStatus && aiStatus.preventive_drain_risks.length > 0 && (
            <div className="rounded-xl border border-[#144331] bg-[#041911] p-2.5 text-[11px]">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#fbbf24]">
                {bn ? 'বৃষ্টি-পূর্ব ড্রেন পরিষ্কার অগ্রাধিকার' : 'Pre-Monsoon Preventive Clearance'}
              </span>
              <p className="mt-1 font-semibold text-[#eafff3]">
                {aiStatus.preventive_drain_risks[0].zone_name} ({aiStatus.preventive_drain_risks[0].base_blockage_percent}% {bn ? 'ব্লক' : 'choked'})
              </p>
            </div>
          )}
        </article>

        {/* Card 2: Multi-Model AI Engine Brain Status */}
        <article className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#e2f7ec] flex items-center gap-1.5">
                <Cpu className="h-4 w-4 text-[#2bd598]" />
                {bn ? 'মাল্টি-মডেল AI ইঞ্জিন স্ট্যাটাস' : 'Multi-Model AI Brain Status'}
              </span>
              <span className="rounded-full border border-[#2bd598]/35 bg-[#083423] px-2 py-0.5 text-[10px] font-bold text-[#2bd598]">
                {aiStatus ? `${aiStatus.safety_interlocks_active} Safety Gates` : '12 Safety Gates'}
              </span>
            </div>

            <div className="mt-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between rounded-lg bg-[#041911] px-2.5 py-1.5 border border-[#123c2b]">
                <span className="text-[#9fc7b4]">Computer Vision</span>
                <span className="font-mono font-bold text-[#34d399]">
                  {aiStatus?.vision_engine.model_loaded ? aiStatus.vision_engine.runtime_engine : 'YOLO26n-seg'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#041911] px-2.5 py-1.5 border border-[#123c2b]">
                <span className="text-[#9fc7b4]">Tabular ML + XAI</span>
                <span className="font-mono font-bold text-[#5cf2c2]">
                  HistGB (F1 {aiStatus?.tabular_ml_engine.simulation_test_macro_f1 ?? 0.9255})
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#041911] px-2.5 py-1.5 border border-[#123c2b]">
                <span className="text-[#9fc7b4]">Token Economy</span>
                <span className="font-mono font-bold text-[#a8ebd0]">
                  {aiStatus?.token_economy
                    ? `${aiStatus.token_economy.savings_percent}% Saved (${aiStatus.token_economy.total_tokens_used} used)`
                    : `Compact RAG (${aiStatus?.agentic_llm_engine.sop_rag_chunks ?? 11} SOPs)`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              openCopilotWithPrompt(
                bn
                  ? 'ঢাকার বর্তমান জলাবদ্ধতা ও জরুরি রুটগুলোর সারসংক্ষেপ দাও'
                  : 'Give me a current priority summary across Dhaka hotspots and P1 routes'
              )
            }
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#2bd598]/45 bg-[#083625] px-3 py-2 text-xs font-bold text-[#eafff3] transition hover:bg-[#0c4932]"
          >
            <Bot className="h-3.5 w-3.5 text-[#2bd598]" />
            <span>{bn ? 'AI কপাইলটকে জিজ্ঞাসা করুন' : 'Ask AI Operations Copilot'}</span>
          </button>
        </article>

        {/* Card 3: Interactive What-If Storm Simulator + 1-Click Shift Briefing */}
        <article className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#e2f7ec] flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#2bd598]" />
                {bn ? 'What-If ঝড় পূর্বাভাস (ML)' : 'What-If Storm Forecaster (ML)'}
              </span>
              <span className="font-mono text-xs font-bold text-[#fbbf24]">{rainSimMm} mm/h</span>
            </div>

            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={rainSimMm}
              onChange={(e) => setRainSimMm(Number(e.target.value))}
              aria-label="Simulated rainfall mm per hour"
              className="mt-3 w-full accent-[#2bd598]"
            />

            {forecastRes && (
              <div className="mt-2 rounded-xl border border-[#154532] bg-[#041911] p-2.5 text-[11px]">
                <p className="font-bold text-[#fbbf24]">
                  {forecastRes.summary.projected_severe_count} Severe · {forecastRes.summary.projected_waterlogged_count} Waterlogged
                </p>
                {forecastRes.top_at_risk_zones.slice(0, 2).map((z) => (
                  <p key={z.location_id} className="mt-0.5 flex justify-between text-[#cdeee0]">
                    <span>{z.zone_name}</span>
                    <span className="font-mono font-bold">{z.projected_depth_cm} cm</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRunForecast}
              disabled={runningForecast}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#194e39] bg-[#041b12] px-3 py-2 text-xs font-bold text-[#d8fff0] transition hover:border-[#2bd598]/60 disabled:opacity-60"
            >
              {runningForecast ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CloudRain className="h-3.5 w-3.5 text-[#2bd598]" />}
              <span>{bn ? 'পূর্বাভাস দেখুন' : 'Simulate Rain'}</span>
            </button>

            {role !== 'civic' && (
              <button
                type="button"
                onClick={handleOpenBriefing}
                disabled={loadingBriefing}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2bd598]/45 bg-[#093b28] px-3 py-2 text-xs font-bold text-[#eafff3] transition hover:bg-[#0e4e35] disabled:opacity-60"
              >
                {loadingBriefing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5 text-[#2bd598]" />}
                <span>{bn ? 'শিফট ব্রিফিং' : 'AI Shift Brief'}</span>
              </button>
            )}
          </div>
        </article>
      </div>

      {/* 1-Click Command Shift Briefing Modal */}
      {briefingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-[#184c38] bg-[#041d14] p-5 text-[#eafff3] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#123c2b] pb-3">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#2bd598]" />
                  {bn ? 'কমান্ড শিফট হ্যান্ডওভার ব্রিফিং (SITREP)' : 'Command Shift Handover Briefing (SITREP)'}
                </h3>
                <p className="text-[11px] text-[#84b39d] mt-0.5">
                  {briefingModal.provider_mode} • {briefingModal.generated_at}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBriefingModal(null)}
                className="rounded-lg border border-[#184c38] bg-[#062418] p-1.5 text-[#9fc7b4] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="my-4 max-h-96 overflow-y-auto rounded-xl border border-[#123c2b] bg-[#02140d] p-4 text-xs leading-relaxed whitespace-pre-wrap text-[#dff9ec]">
              {briefingModal.briefing_text}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(briefingModal.briefing_text);
                  setCopiedBriefing(true);
                  setTimeout(() => setCopiedBriefing(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2bd598]/45 bg-[#083524] px-3.5 py-2 text-xs font-bold text-[#eafff3] hover:bg-[#0c4a33]"
              >
                <Copy className="h-3.5 w-3.5 text-[#2bd598]" />
                <span>{copiedBriefing ? (bn ? 'কপি হয়েছে!' : 'Copied!') : bn ? 'ব্রিফিং কপি করুন' : 'Copy SITREP'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
