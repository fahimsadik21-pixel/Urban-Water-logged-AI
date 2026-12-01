import { AlertTriangle, Activity, MapPinned, ShieldCheck, Users } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { HotspotFeature, IncidentRecord, UserRole } from '../types';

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
    </section>
  );
}
