import React from 'react';
import {
  ArrowUpRight,
  Bot,
  ChevronDown,
  ChevronRight,
  CloudRain,
  FileCheck2,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { MainTabType } from '../Sidebar';

export interface ReasoningTraceStep {
  step: number;
  thought: string;
  tool_name: string;
  tool_args: Record<string, unknown>;
  tool_result_summary: string;
  tool_result?: Record<string, unknown>;
  latency_ms: number;
}

export interface CitedSOP {
  sop_id: string;
  title: string;
  section: string;
  agency: string;
  relevance_score: number;
  content: string;
}

export interface TokenUsageInfo {
  prompt_tokens: number;
  output_tokens: number;
  total_tokens: number;
  estimated_saved_tokens: number;
  savings_percent: number;
  cached: boolean;
  routing: string;
}

export interface VisualCardsPayload {
  hotspots?: Array<{
    location_id: string;
    zone_name: string;
    severity: string;
    depth_cm?: number | null;
    road_passability?: string;
    confidence_percent?: number;
  }>;
  pump_safety?: {
    pump_id: string;
    zone_name: string;
    gates_passed: string;
    safe_if_operator_confirms: boolean;
    blocked_reasons: string[];
    depth_cm: number;
    drain_pct: number;
    temp_c: number;
    route: string;
  };
  ledger?: {
    valid: boolean;
    verified_blocks: number;
    total_records: number;
    tampered_record_id?: string | null;
    head_hash?: string | null;
  };
  forecast?: {
    scenario: { rainfall_mm_per_hour: number; duration_hours: number };
    summary: {
      projected_severe_count: number;
      projected_waterlogged_count: number;
      projected_watch_count: number;
    };
    top_zones: Array<{
      location_id: string;
      zone_name: string;
      projected_depth_cm: number;
      predicted_severity: string;
    }>;
  };
}

export interface AgentChatResponse {
  role: string;
  language: 'en' | 'bn';
  answer: string;
  reasoning_trace: ReasoningTraceStep[];
  cited_sops: CitedSOP[];
  visual_cards?: VisualCardsPayload;
  token_usage?: TokenUsageInfo;
  mode: 'GEMINI_AGENT' | 'DETERMINISTIC_FALLBACK_AGENT';
  model_name: string;
  suggested_tab?: MainTabType | null;
  safety_notice: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  response?: AgentChatResponse;
  error?: string;
  timestamp: string;
}

const TAB_LABELS: Record<string, { en: string; bn: string }> = {
  pumps: { en: 'Open Pump Console (Confirm Manually)', bn: 'পাম্প কনসোল খুলুন (ম্যানুয়াল কনফার্ম)' },
  priority: { en: 'Open Priority Queue', bn: 'প্রায়োরিটি কিউ খুলুন' },
  fleet: { en: 'Inspect Camera & Sensor Fleet', bn: 'ক্যামেরা ও সেন্সর ফ্লিট দেখুন' },
  intelligence: { en: 'Open Incident Intelligence', bn: 'ইনসিডেন্ট ইন্টেলিজেন্স দেখুন' },
  public_sim: { en: 'Open Road & Audit Portal', bn: 'সড়ক ও অডিট পোর্টাল দেখুন' },
};

function renderInlineClean(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={idx++} className="font-bold text-[#f2fff8]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={idx++} className="rounded bg-[#03160e] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#5cf2c2]">
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function FormattedAnswer({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-[12.5px] leading-relaxed text-[#dff9ec]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-0.5" />;
        if (/^#{1,4}\s+/.test(line)) {
          const cleanHeading = line.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '');
          return (
            <h4 key={idx} className="pt-1 text-xs font-extrabold tracking-wide text-[#5ef2c2]">
              {cleanHeading}
            </h4>
          );
        }
        if (/^(\*|\-|•|\d+\.)\s+/.test(line)) {
          const content = line.replace(/^(\*|\-|•|\d+\.)\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2bd598]" />
              <p className="flex-1">{renderInlineClean(content)}</p>
            </div>
          );
        }
        return <p key={idx}>{renderInlineClean(line)}</p>;
      })}
    </div>
  );
}

interface CopilotMessageCardProps {
  msg: ChatMessage;
  bn: boolean;
  traceOpen: boolean;
  expandedRawJsonKey: string | null;
  onToggleTrace: (msgId: string) => void;
  onToggleRawJson: (rawKey: string) => void;
  onNavigateTab?: (tab: MainTabType) => void;
  onCloseDrawer: () => void;
}

export const CopilotMessageCard: React.FC<CopilotMessageCardProps> = ({
  msg,
  bn,
  traceOpen,
  expandedRawJsonKey,
  onToggleTrace,
  onToggleRawJson,
  onNavigateTab,
  onCloseDrawer,
}) => {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-[#2bd598]/45 bg-[#0b3e2a] px-4 py-2.5 text-xs leading-relaxed text-[#f0fff7] shadow-sm">
          <p className="whitespace-pre-wrap">{msg.text}</p>
          <p className="mt-1 text-right text-[10px] text-[#8fc9b0]">{msg.timestamp}</p>
        </div>
      </div>
    );
  }

  const resp = msg.response;
  const cards = resp?.visual_cards;
  const tok = resp?.token_usage;

  const tokenLabel = tok
    ? tok.cached
      ? '0 tokens · Cached'
      : tok.total_tokens === 0
      ? '0 tokens · Edge AI'
      : `${tok.total_tokens} tokens · ${Math.round(tok.savings_percent)}% saved`
    : null;

  return (
    <div className="space-y-3 rounded-2xl border border-[#133e2d] bg-[#062218] p-4 shadow-md">
      {/* Assistant Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Bot className="h-4 w-4 text-[#2bd598]" />
          <span className="text-xs font-bold text-[#eafff3]">{bn ? 'AI কপাইলট' : 'AI Copilot'}</span>
          {resp && (
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                resp.mode === 'GEMINI_AGENT'
                  ? 'border border-[#2bd598]/45 bg-[#093d29] text-[#4bf0b3]'
                  : 'border border-amber-400/40 bg-amber-950/50 text-amber-200'
              }`}
            >
              {resp.mode === 'GEMINI_AGENT' ? `GEMINI (${resp.model_name})` : 'EDGE AGENT'}
            </span>
          )}
          {tokenLabel && (
            <span className="rounded-md border border-[#18523b] bg-[#041911] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7de5bc]">
              {tokenLabel}
            </span>
          )}
        </div>
        <span className="text-[10px] text-[#7aa893]">{msg.timestamp}</span>
      </div>

      {msg.error ? (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
          <span>{msg.error}</span>
        </div>
      ) : (
        <FormattedAnswer text={msg.text} />
      )}

      {/* Rich Visual Micro-Cards */}
      {cards?.hotspots && cards.hotspots.length > 0 && (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {cards.hotspots.map((h) => (
            <div key={h.location_id} className="rounded-xl border border-[#154532] bg-[#041911] px-3 py-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-bold text-[#eafff3]">{h.zone_name}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                    h.severity === 'Severe'
                      ? 'bg-red-500/20 text-red-300'
                      : h.severity === 'Waterlogged'
                      ? 'bg-orange-500/20 text-orange-300'
                      : h.severity === 'Watch'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {h.severity}
                </span>
              </div>
              <p className="mt-1 text-[10.5px] text-[#8db29f]">
                {typeof h.depth_cm === 'number' ? `${h.depth_cm} cm • ` : ''}
                Road: <strong className="text-[#cdeee0]">{h.road_passability}</strong>
              </p>
            </div>
          ))}
        </div>
      )}

      {cards?.pump_safety && (
        <div
          className={`rounded-xl border p-3 text-[11px] ${
            cards.pump_safety.safe_if_operator_confirms
              ? 'border-emerald-400/35 bg-emerald-950/25'
              : 'border-red-400/40 bg-red-950/30'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#eafff3]">
              {cards.pump_safety.pump_id} • {cards.pump_safety.zone_name}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                cards.pump_safety.safe_if_operator_confirms
                  ? 'bg-emerald-500/20 text-[#34d399]'
                  : 'bg-red-500/20 text-[#f87171]'
              }`}
            >
              {cards.pump_safety.gates_passed} Gates {cards.pump_safety.safe_if_operator_confirms ? 'Safe' : 'Vetoed'}
            </span>
          </div>
          <p className="mt-1 text-[10.5px] text-[#9ec4b2]">
            Depth {cards.pump_safety.depth_cm} cm · Drain Load {cards.pump_safety.drain_pct}% · Motor {cards.pump_safety.temp_c}°C
          </p>
        </div>
      )}

      {cards?.forecast && (
        <div className="rounded-xl border border-[#1a523c] bg-[#041911] p-3 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-[#5cf2c2]">
              <CloudRain className="h-3.5 w-3.5" />
              {bn ? 'বৃষ্টির পূর্বাভাস ফলাফল' : 'Storm Impact Forecast'} ({cards.forecast.scenario.rainfall_mm_per_hour} mm/h)
            </span>
            <span className="text-[10px] text-[#8db29f]">
              {cards.forecast.summary.projected_severe_count} Severe · {cards.forecast.summary.projected_waterlogged_count} Waterlogged
            </span>
          </div>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {cards.forecast.top_zones.slice(0, 4).map((z) => (
              <div key={z.location_id} className="flex items-center justify-between rounded bg-[#062218] px-2 py-1 text-[10.5px]">
                <span className="truncate text-[#daf6e8]">{z.zone_name}</span>
                <span className="font-mono font-bold text-[#fbbf24]">{z.projected_depth_cm} cm</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cited SOP Badges */}
      {resp && resp.cited_sops && resp.cited_sops.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#84b39d]">
            <FileCheck2 className="h-3 w-3 text-[#2bd598]" />
            {bn ? 'SOP:' : 'SOPs:'}
          </span>
          {resp.cited_sops.map((sop) => (
            <span
              key={sop.sop_id}
              title={`${sop.title} (${sop.section})`}
              className="rounded-md border border-[#1d5940] bg-[#041b12] px-2 py-0.5 text-[10px] font-semibold text-[#9ee8c7]"
            >
              {sop.sop_id} · {(sop.relevance_score * 100).toFixed(0)}%
            </span>
          ))}
        </div>
      )}

      {/* Tab Navigation + Collapsed Trace Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {resp?.suggested_tab && onNavigateTab && TAB_LABELS[resp.suggested_tab] && (
          <button
            type="button"
            onClick={() => {
              if (resp.suggested_tab) {
                onNavigateTab(resp.suggested_tab);
                onCloseDrawer();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2bd598]/45 bg-[#093b28] px-3 py-1.5 text-[11px] font-bold text-[#d8fff0] transition hover:bg-[#0e4e35]"
          >
            <span>{bn ? TAB_LABELS[resp.suggested_tab].bn : TAB_LABELS[resp.suggested_tab].en}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#2bd598]" />
          </button>
        )}

        {resp && resp.reasoning_trace && resp.reasoning_trace.length > 0 && (
          <button
            type="button"
            onClick={() => onToggleTrace(msg.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#154532] bg-[#041911] px-2.5 py-1 text-[10.5px] font-semibold text-[#8fc9b0] transition hover:border-[#2bd598]/50 hover:text-white"
          >
            {traceOpen ? <ChevronDown className="h-3 w-3 text-[#2bd598]" /> : <ChevronRight className="h-3 w-3 text-[#2bd598]" />}
            <Wrench className="h-3 w-3 text-[#2bd598]" />
            <span>
              {bn
                ? `AI স্টেপ দেখুন (${resp.reasoning_trace.length} টুল • ${resp.reasoning_trace.reduce((a, s) => a + (s.latency_ms || 0), 0).toFixed(0)} ms)`
                : `Verify AI Steps (${resp.reasoning_trace.length} tools • ${resp.reasoning_trace.reduce((a, s) => a + (s.latency_ms || 0), 0).toFixed(0)} ms)`}
            </span>
          </button>
        )}
      </div>

      {/* Expandable Live Reasoning & Tool-Call Trace Accordion */}
      {resp && traceOpen && resp.reasoning_trace && resp.reasoning_trace.length > 0 && (
        <div className="space-y-2 rounded-xl border border-[#123d2c] bg-[#03170f] p-2.5">
          {resp.reasoning_trace.map((step) => {
            const rawKey = `${msg.id}_${step.step}`;
            const rawShown = expandedRawJsonKey === rawKey;
            return (
              <div key={step.step} className="rounded-lg border border-[#113929] bg-[#051d14] p-2.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#0b3e2a] px-1.5 py-0.5 text-[10px] font-bold text-[#2bd598]">#{step.step}</span>
                    <code className="font-mono text-[11px] font-bold text-[#eafff3]">{step.tool_name}</code>
                  </div>
                  <span className="rounded bg-[#02120c] px-1.5 py-0.5 font-mono text-[10px] text-[#8bc2aa]">{step.latency_ms} ms</span>
                </div>
                <p className="mt-1 text-[10.5px] text-[#8eb6a3]">{step.thought}</p>
                <p className="mt-1 text-[11px] font-medium text-[#c5f0dc]">→ {step.tool_result_summary}</p>

                {step.tool_result && (
                  <button
                    type="button"
                    onClick={() => onToggleRawJson(rawKey)}
                    className="mt-1.5 text-[10px] font-semibold text-[#2bd598] hover:underline"
                  >
                    {rawShown ? (bn ? 'JSON আউটপুট লুকান' : 'Hide JSON payload') : bn ? 'লাইভ JSON আউটপুট দেখুন' : 'Inspect live JSON payload'}
                  </button>
                )}

                {rawShown && step.tool_result && (
                  <pre className="mt-1.5 max-h-44 overflow-auto rounded-md border border-[#123a2a] bg-[#02100a] p-2 font-mono text-[10px] text-[#9de6c6]">
                    {JSON.stringify({ args: step.tool_args, result: step.tool_result }, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}

      {resp?.safety_notice && <p className="border-t border-[#103828] pt-2 text-[10px] text-[#7ca894]">{resp.safety_notice}</p>}
    </div>
  );
};
