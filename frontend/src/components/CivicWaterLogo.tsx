import { useId, type SVGProps } from 'react';
import { useLanguage } from '../contexts/LanguageContext';

interface CivicWaterLogoProps extends SVGProps<SVGSVGElement> {
  compact?: boolean;
  showText?: boolean;
  lightHeader?: boolean;
}

/**
 * Hydro-Radar Shield Animated Brand Identity:
 * Combines a Dhaka civic defense shield crest, rotating emerald flood-detection radar sweep,
 * outward sonar depth pulse rings, live parallax stormwater waves, and a central beacon node.
 *
 * Respects prefers-reduced-motion cleanly and scales down crisply from Hero (96px) to Header (32px).
 */
export function CivicWaterLogo({
  compact = false,
  showText = false,
  lightHeader = false,
  className = '',
  ...props
}: CivicWaterLogoProps) {
  const { lang } = useLanguage();
  const bn = lang === 'bn';
  const uid = useId().replace(/:/g, '');
  const shieldBgId = `hydro-shield-bg-${uid}`;
  const radarSweepId = `hydro-radar-sweep-${uid}`;
  const glowId = `hydro-radar-glow-${uid}`;

  const sizeClass = compact ? 'h-8 w-8' : 'h-10 w-10';

  const emblem = (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={bn ? 'ঢাকা নগর প্লাবন এআই লোগো' : 'Urban Water-logged AI Hydro-Radar Emblem'}
      className={`shrink-0 ${sizeClass} ${className}`}
      {...props}
    >
      <defs>
        <linearGradient id={shieldBgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0d4a34" />
          <stop offset="100%" stopColor="#031a12" />
        </linearGradient>

        <linearGradient id={radarSweepId} x1="32" y1="12" x2="52" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2bd598" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#2bd598" stopOpacity="0" />
        </linearGradient>

        <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#2bd598" floodOpacity="0.35" />
        </filter>
      </defs>

      {/* 1. Outer Hydro-Radar Civic Shield Frame */}
      <path
        d="M32 4L54 12V30C54 45.5 44.5 55.8 32 60C19.5 55.8 10 45.5 10 30V12L32 4Z"
        fill={`url(#${shieldBgId})`}
        stroke="#2bd598"
        strokeWidth="1.8"
        filter={`url(#${glowId})`}
      />

      {/* 2. Expanding Water-Depth Sonar Rings */}
      <circle cx="32" cy="34" r="10" stroke="#2bd598" fill="none" className="animate-sonar-1" />
      <circle cx="32" cy="34" r="10" stroke="#38bdf8" fill="none" className="animate-sonar-2" />

      {/* 3. Rotating Emerald Radar Sweep Sector & Hand */}
      <g className="animate-radar-sweep">
        <path d="M32 34L32 14A20 20 0 0 1 49.3 24Z" fill={`url(#${radarSweepId})`} />
        <line x1="32" y1="34" x2="32" y2="14" stroke="#6ee7b7" strokeWidth="1.6" strokeLinecap="round" />
      </g>

      {/* 4. Live Parallax Stormwater Horizon Waves */}
      <path
        d="M16 40C21 37 26 37 32 40C38 43 43 43 48 40"
        stroke="#2bd598"
        strokeWidth="2.6"
        strokeLinecap="round"
        className="animate-wave-a"
      />
      <path
        d="M19 46C23.5 44 27.5 44 32 46C36.5 48 40.5 48 45 46"
        stroke="#38bdf8"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.9"
        className="animate-wave-b"
      />

      {/* 5. Center AI Telemetry Beacon */}
      <circle cx="32" cy="34" r="3" fill="#eafff3" stroke="#2bd598" strokeWidth="1.5" />
    </svg>
  );

  if (!showText) {
    return emblem;
  }

  const primaryTextColor = lightHeader ? 'text-[#263238]' : 'text-[#eafff3]';
  const secondaryTextColor = lightHeader ? 'text-[#66706B]' : 'text-[#97baa8]';

  return (
    <div className="flex items-center gap-3 select-none">
      {emblem}
      <div className="flex flex-col">
        <span className={`text-sm sm:text-base font-extrabold tracking-tight ${primaryTextColor}`}>
          {bn ? 'ঢাকা নগর প্লাবন এআই' : 'Urban Water-logged AI'}
        </span>
        <span className={`text-[10px] sm:text-[11px] font-semibold tracking-wide ${secondaryTextColor}`}>
          {bn ? 'ঢাকা সিটি কর্পোরেশন • স্মার্ট প্লাবন নিয়ন্ত্রণ' : 'Dhaka Municipal Waterlogging Response'}
        </span>
      </div>
    </div>
  );
}
