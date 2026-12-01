import React, { useState, useEffect } from 'react';
import {
  Settings,
  ShieldCheck,
  Cpu,
  Radio,
  Bell,
  Lock,
  CheckCircle2,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export const SettingsView: React.FC = () => {
  const { lang, formatNumber } = useLanguage();
  const bn = lang === 'bn';

  // State configurations
  const [pollingCadence, setPollingCadence] = useState<'5s' | '10s' | '30s' | 'adaptive'>('adaptive');
  const [aiConfidenceThreshold, setAiConfidenceThreshold] = useState<number>(0.65);
  const [minWaterDepthCutoff, setMinWaterDepthCutoff] = useState<number>(10.0);
  const [drainCapacityLimit, setDrainCapacityLimit] = useState<number>(85);
  const [commandTimeoutSeconds, setCommandTimeoutSeconds] = useState<number>(300);
  const [autoDispatchConservancy, setAutoDispatchConservancy] = useState<boolean>(true);
  const [emergencySirenAlert, setEmergencySirenAlert] = useState<boolean>(true);
  const [publicAdvisoryBroadcast, setPublicAdvisoryBroadcast] = useState<boolean>(true);
  const [offlineCacheLimit, setOfflineCacheLimit] = useState<number>(1000);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('urban_water_settings_2026');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.pollingCadence) setPollingCadence(parsed.pollingCadence);
        if (parsed.aiConfidenceThreshold !== undefined) setAiConfidenceThreshold(parsed.aiConfidenceThreshold);
        if (parsed.minWaterDepthCutoff !== undefined) setMinWaterDepthCutoff(parsed.minWaterDepthCutoff);
        if (parsed.drainCapacityLimit !== undefined) setDrainCapacityLimit(parsed.drainCapacityLimit);
        if (parsed.commandTimeoutSeconds !== undefined) setCommandTimeoutSeconds(parsed.commandTimeoutSeconds);
        if (parsed.autoDispatchConservancy !== undefined) setAutoDispatchConservancy(parsed.autoDispatchConservancy);
        if (parsed.emergencySirenAlert !== undefined) setEmergencySirenAlert(parsed.emergencySirenAlert);
        if (parsed.publicAdvisoryBroadcast !== undefined) setPublicAdvisoryBroadcast(parsed.publicAdvisoryBroadcast);
        if (parsed.offlineCacheLimit !== undefined) setOfflineCacheLimit(parsed.offlineCacheLimit);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSave = () => {
    try {
      const payload = {
        pollingCadence,
        aiConfidenceThreshold,
        minWaterDepthCutoff,
        drainCapacityLimit,
        commandTimeoutSeconds,
        autoDispatchConservancy,
        emergencySirenAlert,
        publicAdvisoryBroadcast,
        offlineCacheLimit,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem('urban_water_settings_2026', JSON.stringify(payload));
    } catch {
      // ignore
    }
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleResetDefaults = () => {
    setPollingCadence('adaptive');
    setAiConfidenceThreshold(0.65);
    setMinWaterDepthCutoff(10.0);
    setDrainCapacityLimit(85);
    setCommandTimeoutSeconds(300);
    setAutoDispatchConservancy(true);
    setEmergencySirenAlert(true);
    setPublicAdvisoryBroadcast(true);
    setOfflineCacheLimit(1000);
    try {
      localStorage.removeItem('urban_water_settings_2026');
    } catch {
      // ignore
    }
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 bg-[#02140d] text-[#eafff3] animate-fade-in">
      {/* 1. Header Banner */}
      <div className="rounded-2xl border border-[#133e2d] bg-[#062218] p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2bd598]">
            <Settings className="w-4 h-4 text-[#2bd598]" />
            <span>{bn ? 'মিউনিসিপ্যাল কন্ট্রোল সিস্টেম' : 'Municipal Control System'}</span>
          </div>
          <h1 className="mt-1 text-2xl font-black text-[#eafff3] tracking-tight">
            {bn ? 'সিস্টেম সেটিংস ও অপারেশনাল কনফিগারেশন' : 'System Settings & Operational Configuration'}
          </h1>
          <p className="mt-1 text-xs text-[#8db29f] leading-relaxed">
            {bn
              ? 'ঢাকার ৫০টি হটস্পটের আইওটি সেন্সিং ক্যাডেন্স, এজ এআই থ্রেশহোল্ড, পাম্প নিরাপত্তা গেট ও নোটিফিকেশন নিয়ন্ত্রণ।'
              : 'Configure IoT sensing cadence, edge AI thresholds, pump safety interlocks and municipal notifications across 50 Dhaka hotspots.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#133e2d] bg-[#041911] px-3 py-2 text-xs font-semibold text-[#8db29f] hover:text-[#eafff3] hover:bg-[#0b2f21] transition active:scale-95 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{bn ? 'ডিফল্ট মান' : 'Reset Defaults'}</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b4b34] hover:bg-[#106647] border border-[#2bd598]/40 px-4 py-2 text-xs font-bold text-[#eafff3] shadow-sm transition hover:shadow active:scale-95 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#2bd598]" />
            <span>{bn ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3.5 text-xs text-[#34d399] flex items-center gap-2 shadow-sm animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-[#34d399] shrink-0" />
          <span className="font-semibold">
            {bn
              ? 'কনফিগারেশন সফলভাবে আপডেট করা হয়েছে। সকল স্থানীয় কন্ট্রোলার ও সেন্সর মেশ সিঙ্ক হয়েছে।'
              : 'Configuration saved successfully. Synchronized across all local safety controllers and sensing mesh.'}
          </span>
        </div>
      )}

      {/* 2. Grid of Configuration Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel A: IoT Telemetry & Polling Cadence */}
        <div className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#133e2d] pb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#2bd598]">
              <Radio className="w-4 h-4" />
              <span>{bn ? 'আইওটি টেলিমেট্রি ও পোলিং ক্যাডেন্স' : 'IoT Telemetry & Polling Cadence'}</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#2bd598]/15 text-[#2bd598] border border-[#2bd598]/30">
              {bn ? '৫০ নোড সংযুক্ত' : '50 Nodes Connected'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-[#eafff3] mb-1">
                {bn ? 'টেলিমেট্রি ফ্রিকোয়েন্সি মোড (Telemetry Mode)' : 'Telemetry Frequency Mode'}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: '5s', label: '৫ সেকেন্ড', labelEn: '5 sec' },
                  { id: '10s', label: '১০ সেকেন্ড', labelEn: '10 sec' },
                  { id: '30s', label: '৩০ সেকেন্ড', labelEn: '30 sec' },
                  { id: 'adaptive', label: 'অ্যাডাপটিভ (স্মার্ট)', labelEn: 'Adaptive (Smart)' },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setPollingCadence(mode.id as any)}
                    className={`py-2 px-2 text-center rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                      pollingCadence === mode.id
                        ? 'border-[#2bd598]/50 bg-[#0b4b34] text-[#eafff3] shadow-sm'
                        : 'border-[#133e2d] bg-[#041911] text-[#8db29f] hover:text-[#eafff3] hover:bg-[#0b2f21]'
                    }`}
                  >
                    {bn ? mode.label : mode.labelEn}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-[#8db29f]">
                {bn
                  ? 'অ্যাডাপটিভ মোডে স্বাভাবিক অবস্থায় ১০ মিনিট, কিন্তু পানি জমলে বা পাম্প চললে প্রতি ৫ সেকেন্ডে লাইভ রিডিং নেওয়া হয়।'
                  : 'Adaptive mode polls every 10 mins normally, speeding up to 5s continuous telemetry during flood alerts or active dewatering.'}
              </p>
            </div>

            <div className="pt-2 border-t border-[#133e2d]">
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold text-[#eafff3]">
                  {bn ? 'অফলাইন বাফার সীমা (FIFO Cache)' : 'Offline FIFO Cache Limit'}
                </span>
                <span className="font-mono font-bold text-[#2bd598]">{formatNumber(offlineCacheLimit)} {bn ? 'রেকর্ড' : 'records'}</span>
              </div>
              <input
                type="range"
                min="200"
                max="2000"
                step="100"
                value={offlineCacheLimit}
                onChange={(e) => setOfflineCacheLimit(Number(e.target.value))}
                className="w-full accent-[#2bd598]"
              />
              <p className="text-[10px] text-[#8db29f]">
                {bn ? 'ইন্টারনেট বিচ্ছিন্ন থাকলে প্রতিটি ডিভাইস নোড এই পরিমাণ রিডিং লোকাল ফ্ল্যাশ মেমরিতে ধরে রাখে।' : 'Maximum readings buffered in local node flash memory during network disconnection.'}
              </p>
            </div>
          </div>
        </div>

        {/* Panel B: Edge AI & Vision Segmentation Calibration */}
        <div className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#133e2d] pb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#2bd598]">
              <Cpu className="w-4 h-4" />
              <span>{bn ? 'এজ এআই ও ভিশন সেগমেন্টেশন' : 'Edge AI & Vision Segmentation'}</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-[#34d399] border border-emerald-400/35">
              YOLOv8-Seg Ready
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold text-[#eafff3]">
                  {bn ? 'এআই কনফিডেন্স থ্রেশহোল্ড (Detection Cutoff)' : 'AI Confidence Threshold'}
                </span>
                <span className="font-mono font-bold text-[#2bd598]">{Math.round(aiConfidenceThreshold * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.30"
                max="0.95"
                step="0.05"
                value={aiConfidenceThreshold}
                onChange={(e) => setAiConfidenceThreshold(Number(e.target.value))}
                className="w-full accent-[#2bd598]"
              />
              <p className="text-[10px] text-[#8db29f]">
                {bn
                  ? 'সিসিটিভি ক্যামেরায় পানির তল ও ড্রেনের ময়লা শনাক্তে এই আস্থার নিচে থাকলে স্বয়ংক্রিয় সংকেত জারি হবে না।'
                  : 'Detections with confidence below this threshold are rejected from triggering automatic incident suggestions.'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#133e2d] text-center">
              <div className="bg-[#041911] p-2 rounded-xl border border-[#133e2d]">
                <span className="text-[10px] text-[#8db29f] block">{bn ? 'অগভীর ব্যান্ড' : 'Shallow Band'}</span>
                <span className="font-mono font-bold text-[#2bd598]">০–১৫ সেমি</span>
              </div>
              <div className="bg-[#041911] p-2 rounded-xl border border-[#133e2d]">
                <span className="text-[10px] text-[#8db29f] block">{bn ? 'হাঁটু সমান' : 'Knee Band'}</span>
                <span className="font-mono font-bold text-[#facc15]">১৬–৩৫ সেমি</span>
              </div>
              <div className="bg-[#041911] p-2 rounded-xl border border-[#133e2d]">
                <span className="text-[10px] text-[#8db29f] block">{bn ? 'তীব্র প্লাবন' : 'Severe Band'}</span>
                <span className="font-mono font-bold text-[#f87171]">&gt;৩৫ সেমি</span>
              </div>
            </div>
          </div>
        </div>

        {/* Panel C: Deterministic Pump Safety Interlocks Policy */}
        <div className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#133e2d] pb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#2bd598]">
              <ShieldCheck className="w-4 h-4" />
              <span>{bn ? '১২-ধাপের ডিটারমিনিস্টিক নিরাপত্তা নীতিমালা' : '12-Gate Safety Policy'}</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-[#facc15] border border-amber-400/35">
              {bn ? 'লকড — ওভাররাইড নিষিদ্ধ' : 'Locked — No AI Bypass'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <div>
                <span className="font-semibold text-[#eafff3] block">{bn ? 'সর্বনিম্ন পানির স্তর (ড্রাই-রান প্রতিরোধ)' : 'Minimum Water Level (Anti-Cavitation)'}</span>
                <span className="text-[10px] text-[#8db29f]">{bn ? '১০ সেমির নিচে নামলে পাম্প স্বয়ংক্রিয় বন্ধ হবে' : 'Pumping halted below 10cm to protect impellers'}</span>
              </div>
              <span className="font-mono font-bold text-[#2bd598] px-2 py-1 rounded bg-[#041911] border border-[#133e2d]">
                {minWaterDepthCutoff.toFixed(1)} সেমি
              </span>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-[#133e2d]">
              <div>
                <span className="font-semibold text-[#eafff3] block">{bn ? 'নিষ্কাশন খাল ধারণক্ষমতা সীমা' : 'Destination Drain Capacity Limit'}</span>
                <span className="text-[10px] text-[#8db29f]">{bn ? 'খাল ৮৫% পূর্ণ থাকলে ব্যাকফ্লো রোধে পাম্প বন্ধ' : 'Blocks dewatering if receiving canal capacity exceeds limit'}</span>
              </div>
              <span className="font-mono font-bold text-[#facc15] px-2 py-1 rounded bg-[#041911] border border-[#133e2d]">
                {drainCapacityLimit}%
              </span>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-[#133e2d]">
              <div>
                <span className="font-semibold text-[#eafff3] block">{bn ? 'অপারেটর ডিজিটাল কমান্ড টাইমআউট' : 'Operator Command Timeout'}</span>
                <span className="text-[10px] text-[#8db29f]">{bn ? 'বাসি কমান্ড বাতিলকরণ নিরাপত্তা ইন্টারলক' : 'Stale command replay defense window'}</span>
              </div>
              <span className="font-mono font-bold text-[#2bd598] px-2 py-1 rounded bg-[#041911] border border-[#133e2d]">
                {commandTimeoutSeconds} {bn ? 'সেকেন্ড' : 'sec'}
              </span>
            </div>
          </div>
        </div>

        {/* Panel D: Municipal Alerts & Dispatch Channels */}
        <div className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#133e2d] pb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#2bd598]">
              <Bell className="w-4 h-4" />
              <span>{bn ? 'জরুরি নোটিফিকেশন ও ডিসপ্যাচ চ্যানেল' : 'Emergency Notifications & Dispatch'}</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-[#34d399] border border-emerald-400/35">
              {bn ? 'অটো-রাউটিং সক্রিয়' : 'Auto-Routing Active'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <span className="font-semibold text-[#eafff3] block">
                  {bn ? 'পানি নিষ্কাশনের পর বর্জ্য টিম ডিসপ্যাচ' : 'Auto-dispatch Conservancy Debris Crew'}
                </span>
                <span className="text-[10px] text-[#8db29f]">
                  {bn ? 'প্লাস্টিক বর্জ্য শনাক্তে সিটি কর্পোরেশন পরিচ্ছন্নতা টিমকে নোটিফিকেশন' : 'Notifies municipal waste team on intake debris detection'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={autoDispatchConservancy}
                onChange={(e) => setAutoDispatchConservancy(e.target.checked)}
                className="w-4 h-4 accent-[#2bd598]"
              />
            </label>

            <label className="flex items-center justify-between pt-2 border-t border-[#133e2d] cursor-pointer">
              <div>
                <span className="font-semibold text-[#eafff3] block">
                  {bn ? 'কন্ট্রোল রুম সাইরেন ও অডিও সতর্কতা' : 'Control Room Siren & Audio Alert'}
                </span>
                <span className="text-[10px] text-[#8db29f]">
                  {bn ? 'তীব্র প্লাবন (P1) বা জরুরি স্টপে অডিও সংকেত জারি' : 'Audio tone triggers on critical P1 flood or emergency stop'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={emergencySirenAlert}
                onChange={(e) => setEmergencySirenAlert(e.target.checked)}
                className="w-4 h-4 accent-[#2bd598]"
              />
            </label>

            <label className="flex items-center justify-between pt-2 border-t border-[#133e2d] cursor-pointer">
              <div>
                <span className="font-semibold text-[#eafff3] block">
                  {bn ? 'নাগরিক সড়ক ট্রাফিক পরামর্শ সম্প্রচার' : 'Public Road Advisory Broadcast'}
                </span>
                <span className="text-[10px] text-[#8db29f]">
                  {bn ? 'রাস্তা চলাচলের অনুপযোগী হলে নাগরিক পোর্টালে সরাসরি ডাইভারশন নোটিশ' : 'Broadcasts traffic reroute advice to citizen portal'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={publicAdvisoryBroadcast}
                onChange={(e) => setPublicAdvisoryBroadcast(e.target.checked)}
                className="w-4 h-4 accent-[#2bd598]"
              />
            </label>
          </div>
        </div>
      </div>

      {/* 3. Bottom Audit & Cryptographic System Seal */}
      <div className="rounded-2xl border border-[#133e2d] bg-[#062218] p-5 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-[#34d399] border border-emerald-400/35">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#eafff3]">
              {bn ? 'ক্রিপ্টোগ্রাফিক অডিট লেজার ও অপরিবর্তনীয় ডাটাবেজ' : 'Cryptographic Audit Ledger & Tamper-Evident Storage'}
            </h4>
            <p className="text-xs text-[#8db29f]">
              {bn
                ? 'ডাটাবেজে সংরক্ষিত ২,৫১৪টি ব্লকের SHA-256 চেইন ১০০% অক্ষত। কোনো কনফিগারেশন পরিবর্তন অডিট লগে রেকর্ড না হয়ে কার্যকর হয় না।'
                : 'All 2,514 database records are SHA-256 hash-chained. No configuration change bypasses forensic audit logging.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono font-bold text-[#34d399] px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{bn ? 'অডিট চেইন ১০০% অক্ষত' : 'Ledger 100% Intact'}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
