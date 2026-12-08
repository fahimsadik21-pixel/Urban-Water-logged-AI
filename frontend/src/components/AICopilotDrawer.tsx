import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Cpu,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch, getAuthToken, getBackendBase } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useVoiceDictation } from '../hooks/useVoiceDictation';
import type { MainTabType } from './Sidebar';
import {
  CopilotMessageCard,
  type AgentChatResponse,
  type ChatMessage,
} from './copilot/CopilotMessageCard';

interface AICopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab?: (tab: MainTabType) => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
}

const OPS_DEMO_CHIPS = [
  {
    id: 'farmgate-pump',
    labelEn: 'Farmgate LOC_014 & M-PUMP_014',
    labelBn: 'ফার্মগেট ও M-PUMP_014 সেফটি',
    prompt: 'Farmgate (LOC_014)-er obostha ki ebong M-PUMP_014 chalano safe kina check koro',
  },
  {
    id: 'whatif-rain',
    labelEn: 'What-If: 40mm Rain Forecast',
    labelBn: '৪০ মিমি বৃষ্টির পূর্বাভাস',
    prompt: 'যদি আগামী ১ ঘণ্টায় ৪০ মিমি বৃষ্টি হয়, তবে কোন কোন এলাকায় পানি জমবে এবং কোন পাম্প রেডি রাখতে হবে?',
  },
  {
    id: 'p1-hospitals',
    labelEn: 'P1 Hospital Routes & SOP',
    labelBn: 'P1 হাসপাতাল রুট ও SOP',
    prompt: 'Which P1 hospital routes are currently affected and what does DWASA SOP say?',
  },
  {
    id: 'audit-ledger',
    labelEn: 'Verify SHA-256 Audit Ledger',
    labelBn: 'SHA-256 অডিট লেজার যাচাই',
    prompt: 'Verify the SHA-256 cryptographic audit ledger integrity right now',
  },
  {
    id: 'sensor-vision',
    labelEn: 'Sensor-Vision & Debris Alerts',
    labelBn: 'সেন্সর-ভিশন ও ময়লা সতর্কতা',
    prompt: 'Detect any sensor-vision mismatch or debris blockage alerts',
  },
];

const CIVIC_DEMO_CHIPS = [
  {
    id: 'civic-roads',
    labelEn: 'Farmgate & Mirpur-10 Roads',
    labelBn: 'ফার্মগেট ও মিরপুর-১০ রাস্তা',
    prompt: 'ফার্মগেট ও মিরপুর-১০ এর রাস্তা দিয়ে কি এখন গাড়ি চলাচল নিরাপদ?',
  },
  {
    id: 'civic-whatif',
    labelEn: 'If 40mm Rain Hits Dhaka?',
    labelBn: '৪০ মিমি বৃষ্টি হলে কোথায় ঝুঁকি?',
    prompt: 'আগামী ১ ঘণ্টায় ৪০ মিমি বৃষ্টি হলে কোন কোন রাস্তায় পানি জমতে পারে?',
  },
  {
    id: 'civic-sop',
    labelEn: 'Monsoon Citizen Safety SOP',
    labelBn: 'বর্ষায় নাগরিক নিরাপত্তা নির্দেশিকা',
    prompt: 'What does DNCC/DWASA SOP advise for flooded roads and hospital routes?',
  },
];

export const AICopilotDrawer: React.FC<AICopilotDrawerProps> = ({
  isOpen,
  onClose,
  onNavigateTab,
  initialPrompt,
  onConsumeInitialPrompt,
}) => {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const bn = lang === 'bn';

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [liveProgress, setLiveProgress] = useState<string[]>([]);
  const [toolsCount, setToolsCount] = useState<number>(user?.role === 'civic' ? 3 : 6);
  const [sopCount, setSopCount] = useState<number>(11);
  const [expandedTraceMsgIds, setExpandedTraceMsgIds] = useState<Record<string, boolean>>({});
  const [expandedRawJsonKey, setExpandedRawJsonKey] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputTextRef = useRef<string>('');
  const inFlightRef = useRef<boolean>(false);
  const lastAutoPromptRef = useRef<string | null>(null);
  const toolsFetchedRoleRef = useRef<string | null>(null);

  inputTextRef.current = inputText;

  const voice = useVoiceDictation({
    lang,
    getCurrentText: () => inputTextRef.current,
    setText: (next) => setInputText(next),
  });

  const demoChips = useMemo(
    () => (user?.role === 'civic' ? CIVIC_DEMO_CHIPS : OPS_DEMO_CHIPS),
    [user?.role]
  );

  useEffect(() => {
    if (!isOpen) return;
    const roleKey = user?.role || 'guest';
    if (toolsFetchedRoleRef.current === roleKey) return;
    toolsFetchedRoleRef.current = roleKey;
    let active = true;
    apiFetch<{ tools_count: number; sop_corpus_count: number }>('/api/v1/agent/tools')
      .then((res) => {
        if (!active) return;
        if (typeof res.tools_count === 'number') setToolsCount(res.tools_count);
        if (typeof res.sop_corpus_count === 'number') setSopCount(res.sop_corpus_count);
      })
      .catch(() => {
        toolsFetchedRoleRef.current = null;
      });
    return () => {
      active = false;
    };
  }, [isOpen, user?.role]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, liveProgress]);

  const sendMessage = useCallback(
    async (rawPrompt?: string) => {
      const prompt = (rawPrompt ?? inputText).trim();
      if (!prompt || inFlightRef.current) return;
      inFlightRef.current = true;

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: prompt,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      setMessages((prev) => [...prev, userMsg]);
      if (!rawPrompt) setInputText('');
      setSending(true);
      setLiveProgress([bn ? 'AI কপাইলটের সাথে সংযোগ হচ্ছে…' : 'Connecting to Agentic AI Copilot…']);

      const appendProgress = (line: string) => {
        setLiveProgress((prev) => (prev.includes(line) ? prev : [...prev.slice(-4), line]));
      };

      try {
        let finalPayload: AgentChatResponse | null = null;
        const token = getAuthToken();
        const base = getBackendBase();

        const processSseChunk = (chunk: string) => {
          const evMatch = chunk.match(/^event:\s*(.+)$/m);
          const dataMatch = chunk.match(/^data:\s*(.+)$/m);
          if (!evMatch || !dataMatch) return;
          const evName = evMatch[1].trim();
          const parsed = JSON.parse(dataMatch[1]);
          if (evName === 'status' && parsed.message) {
            appendProgress(String(parsed.message));
          } else if (evName === 'tool' && parsed.tool_name) {
            appendProgress(
              parsed.status === 'done'
                ? `✓ ${parsed.tool_name} (${parsed.latency_ms} ms)`
                : `⚙ Running ${parsed.tool_name}…`
            );
          } else if (evName === 'final') {
            finalPayload = parsed as AgentChatResponse;
          }
        };

        try {
          const streamResp = await fetch(`${base}/api/v1/agent/chat/stream`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ message: prompt, language: lang, history: historyPayload }),
          });

          if (streamResp.ok && streamResp.body) {
            const reader = streamResp.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buffer = '';
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const chunks = buffer.split(/\r?\n\r?\n/);
              buffer = chunks.pop() || '';
              for (const chunk of chunks) {
                if (chunk.trim()) processSseChunk(chunk);
              }
            }
            if (buffer.trim()) {
              processSseChunk(buffer);
            }
          }
        } catch {
          // Smooth fallback to standard dual-path apiFetch below
        }

        const resolvedPayload: AgentChatResponse =
          finalPayload ??
          (await apiFetch<AgentChatResponse>('/api/v1/agent/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: prompt,
              language: lang,
              history: historyPayload,
            }),
          }));

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: resolvedPayload.answer,
            response: resolvedPayload,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            text: '',
            error:
              err instanceof Error
                ? err.message
                : bn
                ? 'কপাইলট সংযোগ ব্যর্থ হয়েছে।'
                : 'Failed to reach AI Operations Copilot.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } finally {
        inFlightRef.current = false;
        setSending(false);
        setLiveProgress([]);
      }
    },
    [bn, inputText, lang, messages]
  );

  useEffect(() => {
    if (!isOpen) {
      lastAutoPromptRef.current = null;
      voice.stopListening();
      return;
    }
    if (initialPrompt && !inFlightRef.current && lastAutoPromptRef.current !== initialPrompt) {
      lastAutoPromptRef.current = initialPrompt;
      const p = initialPrompt;
      onConsumeInitialPrompt?.();
      void sendMessage(p);
    }
  }, [initialPrompt, isOpen, onConsumeInitialPrompt, sendMessage, voice]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-fade-in">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-label={bn ? 'AI অপারেশনস কপাইলট' : 'AI Operations Copilot'}
        className="flex h-full w-full max-w-xl flex-col border-l border-[#133e2d] bg-[#02140d] text-[#eafff3] shadow-[-20px_0_60px_rgba(0,0,0,0.8)]"
      >
        {/* Drawer Header */}
        <div className="shrink-0 border-b border-[#133e2d] bg-[#041d14] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2bd598]/40 bg-[#083524] text-[#2bd598] shadow-[0_0_20px_rgba(43,213,152,0.18)]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold tracking-tight text-[#eafff3]">
                    {bn ? 'AI অপারেশনস কপাইলট' : 'AI Operations Copilot'}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#2bd598]/35 bg-[#083423] px-2 py-0.5 text-[10px] font-bold text-[#2bd598]">
                    <Sparkles className="h-2.5 w-2.5" />
                    MCP + RAG
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-[#84b39d]">
                  {bn
                    ? `${toolsCount}টি লাইভ টুল, ML পূর্বাভাস ও ${sopCount}টি SOP সংযুক্ত`
                    : `${toolsCount} live tools, ML forecaster & ${sopCount} SOP directives connected`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setExpandedTraceMsgIds({});
                    setExpandedRawJsonKey(null);
                  }}
                  title={bn ? 'চ্যাট রিসেট করুন' : 'Reset conversation'}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#184c38] bg-[#062418] px-2.5 text-[11px] font-semibold text-[#9fc7b4] transition hover:border-[#2bd598]/50 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{bn ? 'রিসেট' : 'Reset'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={bn ? 'কপাইলট বন্ধ করুন' : 'Close AI Copilot'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#184c38] bg-[#062418] text-[#9fc7b4] transition hover:border-[#2bd598]/50 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Safety Boundary Banner */}
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#1a523c] bg-[#062218] px-3 py-2">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#a8ebd0]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#2bd598]" />
              <span>{bn ? 'Advisory Only • ১২-গেট সেফটি ইন্টারলক বাধ্যতামূলক' : 'Advisory Only • 12-Gate Safety Enforced'}</span>
            </div>
            <span className="rounded-md bg-[#0a3625] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7de5bc]">
              {user?.role || 'analyst'}
            </span>
          </div>
        </div>

        {/* Quick Demo Prompts */}
        <div className="shrink-0 border-b border-[#103324] bg-[#031910] px-5 py-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7aa893]">
            {bn ? 'এক-ক্লিক ডেমো প্রশ্ন (বাংলা / English / Banglish)' : 'Quick Demo Prompts (Bangla, English & Banglish Supported)'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {demoChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(chip.prompt)}
                className="rounded-full border border-[#1a523c] bg-[#062218] px-3 py-1.5 text-left text-[11px] font-semibold text-[#d3f3e3] transition hover:border-[#2bd598]/70 hover:bg-[#093524] hover:text-white disabled:opacity-50"
              >
                {bn ? chip.labelBn : chip.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Feed */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {messages.length === 0 && (
            <div className="rounded-2xl border border-[#133e2d] bg-[#062218]/75 p-5 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#2bd598]/35 bg-[#083625] text-[#2bd598]">
                <Cpu className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-[#eafff3]">
                {bn ? 'আপনার প্রশ্ন লিখুন বা মুখে বলুন' : 'Ask Anything in English, Bangla, or Banglish'}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#95baa8]">
                {bn
                  ? 'ঢাকার যেকোনো ৫০টি এলাকার পানি, পাম্প সেফটি গেট, বৃষ্টির পূর্বাভাস বা SOP নিয়ে স্বাভাবিক ভাষায় প্রশ্ন করুন। রিয়েল ডেটা যাচাই করে টোকেন-সাশ্রয়ী সহজ উত্তর পাবেন।'
                  : 'Ask naturally about Dhaka’s 50 zones, pump safety gates, What-If storms, or DWASA SOPs. Responses use compacted live tools & zero-token edge caching.'}
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <CopilotMessageCard
              key={msg.id}
              msg={msg}
              bn={bn}
              traceOpen={Boolean(expandedTraceMsgIds[msg.id])}
              expandedRawJsonKey={expandedRawJsonKey}
              onToggleTrace={(id) => setExpandedTraceMsgIds((prev) => ({ ...prev, [id]: !prev[id] }))}
              onToggleRawJson={(rawKey) => setExpandedRawJsonKey((prev) => (prev === rawKey ? null : rawKey))}
              onNavigateTab={onNavigateTab}
              onCloseDrawer={onClose}
            />
          ))}

          {sending && (
            <div className="space-y-1.5 rounded-2xl border border-[#133e2d] bg-[#062218] px-4 py-3 text-xs text-[#9be8c8]">
              <div className="flex items-center gap-2 font-semibold">
                <Loader2 className="h-4 w-4 animate-spin text-[#2bd598]" />
                <span>{bn ? 'লাইভ টুল ও AI বিশ্লেষণ চলছে…' : 'Running live AI tools & RAG…'}</span>
              </div>
              {liveProgress.map((p, i) => (
                <p key={i} className="pl-6 font-mono text-[10.5px] text-[#78b39a]">
                  {p}
                </p>
              ))}
            </div>
          )}
          <div ref={listEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            voice.stopListening();
            void sendMessage();
          }}
          className="shrink-0 border-t border-[#133e2d] bg-[#041d14] px-5 py-3.5"
        >
          {(voice.statusText || voice.errorText) && (
            <div
              className={`mb-2 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                voice.errorText
                  ? 'border-red-500/40 bg-red-950/40 text-red-200'
                  : 'border-[#2bd598]/35 bg-[#062a1d] text-[#8ceec7]'
              }`}
            >
              {voice.isTranscribing ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2bd598]" />
              ) : (
                <Mic className={`h-3.5 w-3.5 shrink-0 ${voice.isListening ? 'animate-pulse text-red-400' : ''}`} />
              )}
              <span>{voice.errorText || voice.statusText}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            {voice.supported && (
              <button
                type="button"
                onClick={voice.toggleListening}
                disabled={sending || voice.isTranscribing}
                title={bn ? 'বাংলা/ইংরেজিতে ভয়েস ইনপুট' : 'Voice input (Bangla / English)'}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition disabled:opacity-50 ${
                  voice.isListening
                    ? 'border-red-400 bg-red-600/25 text-red-300 animate-pulse'
                    : 'border-[#194c38] bg-[#02140d] text-[#2bd598] hover:border-[#2bd598]/70'
                }`}
              >
                {voice.isTranscribing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : voice.isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            )}
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={bn ? 'বাংলা, Banglish বা ইংরেজিতে প্রশ্ন লিখুন…' : 'Ask naturally in English, Bangla, or Banglish…'}
              disabled={sending}
              className="flex-1 rounded-xl border border-[#194c38] bg-[#02140d] px-3.5 py-2.5 text-xs text-[#eafff3] placeholder-[#6f9c87] focus:border-[#2bd598] focus:outline-none focus:ring-1 focus:ring-[#2bd598]/60"
            />
            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2bd598] px-4 text-xs font-bold text-[#02140d] transition hover:bg-[#49e3ab] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{bn ? 'পাঠান' : 'Send'}</span>
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
};
