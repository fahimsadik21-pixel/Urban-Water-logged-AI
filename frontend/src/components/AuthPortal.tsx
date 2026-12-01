import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { CivicWaterLogo } from './CivicWaterLogo';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import type { AuthPortalName, UserRole } from '../types';
import '../styles/landing-auth.css';

interface AuthPortalProps {
  onOpenDocs?: () => void;
}

interface CableState {
  ax: number;
  ay: number;
  len: number;
  phase: number;
  ex: number;
  ey: number;
  vx: number;
  vy: number;
  dragging: boolean;
  pid: number | null;
}

const VB_W = 600;
const VB_H = 340;

const COPY = {
  bn: {
    pageTitle: 'শহরের জলাবদ্ধতা AI — ঢাকা মিউনিসিপ্যাল প্লাবন নিয়ন্ত্রণ',
    langBtn: 'English',
    langAria: 'Switch to English',
    g1: 'ঢাকা',
    g2: 'পানি জমা রাস্তা!',
    g3: 'শুকনো রাস্তা চাই',
    g4: 'আর জলাবদ্ধতা নয়',
    citySignTitle: 'ঢাকা উত্তর সিটি কর্পোরেশন',
    citySignSub: 'মিরপুর • ধানমন্ডি • উত্তরা — লাইভ পর্যবেক্ষণ',
    warnSign: '⚠ জলাবদ্ধ এলাকা — ধীরে চলুন',
    purposeB: 'এই ক্যামেরা আর AI কেন?',
    purposeS:
      'রাস্তায় বৃষ্টির পানি জমতে শুরু করলেই ক্যামেরা দেখে AI আগেই সতর্ক করে — যাতে ড্রেন পরিষ্কার, যানজট এড়ানো আর মানুষের বাড়ি ফেরা সহজ হয়।',
    eyebrow: 'ঢাকা • লাইভ রাস্তা নজরদারি',
    titleLine1: 'শহরের',
    titleLine2: 'জলাবদ্ধতা',
    tagline:
      'এই ওয়েবসাইটটা বানানো হয়েছে একটা কারণে: ঢাকার রাস্তায় বৃষ্টির পানি জমলেই সেটা সবার আগে জানা। রাস্তার ক্যামেরা দিয়ে AI পানি জমার পরিমাণ দেখে, সাথে সাথে সতর্ক করে — যাতে মানুষ, রিকশা আর গাড়ি আটকে না যায়।',
    points: [
      'ক্যামেরা দেখে, AI বোঝে: কোন রাস্তায় কতটুকু পানি জমেছে — লাইভ।',
      'পানি বাড়ার আগেই সতর্কবার্তা — যাতে মানুষ ঘুরে শুকনো রাস্তা দিয়ে যেতে পারে।',
      'কোন ড্রেন বন্ধ, সেটা আগে জানলেই পরিষ্কার করা যায় — রাস্তা খোলা থাকে সবার জন্য।',
      'তোমার একটা রিপোর্ট পুরো এলাকার রাস্তা বদলে দিতে পারে।',
      'বাড়ি ফেরার শুকনো রাস্তা সবার অধিকার — বৃষ্টি হোক বা রোদ, একসাথে ঢাকাকে চলমান রাখি।',
    ],
    statusLock: 'REC — রাস্তায় নজর রাখছি…',
    statusLive: 'লাইভ — সংযুক্ত! নজর চলছে…',
    hintLock: 'নীল জ্যাকের তারটা ধরে নিচে টানো — লগইনের জন্য',
    hintDone: 'তার টানা হয়ে গেছে — লগইন খুলে গেছে!',
    swipeNote: 'ফোনে: আঙুল দিয়ে তারটা ধরে নিচে টানো, অথবা স্ক্রিনে নিচের দিকে সোয়াইপ করো',
    unlockedNote: '✓ সংযুক্ত! ক্যামেরা এখন লাইভ — লগইন খুলে গেছে।',
    docsText: 'লাইভ পিচ ডেক ও টেক ডকস (/docs)',
    docsBadge: 'YC পিচ ডেক',
    quickTitle: 'দ্রুত ১-ক্লিক ডেমো লগইন:',
    quickNote: 'পাসওয়ার্ড লাগবে না',
    demoCitizen: 'নাগরিক',
    demoAnalyst: 'অ্যানালিস্ট',
    demoOperator: 'অপারেটর',
    demoAdmin: 'অ্যাডমিন',
    tabCivic: 'নাগরিক',
    tabOps: 'অপারেশন',
    tabAdmin: 'অ্যাডমিন',
    brand: 'শহরের জলাবদ্ধতা AI',
    secureLabel: 'নিরাপদ লগইন',
    roleCopy: {
      civic: {
        title: 'নাগরিক প্রবেশ',
        desc: 'নাগরিকদের জন্য — জলাবদ্ধতা রিপোর্ট করুন, নিজের এলাকার পানির অবস্থা দেখুন আর আগাম সতর্কবার্তা পান।',
      },
      operations: {
        title: 'অপারেশন প্রবেশ (অ্যানালিস্ট ও অপারেটর)',
        desc: 'হাইড্রোলজিক্যাল অ্যানালিস্ট, সিসিটিভি ভিশন স্টেশন ও পাম্প অপারেটরদের জন্য।',
      },
      admin: {
        title: 'অ্যাডমিন প্রবেশ',
        desc: 'সিস্টেম অ্যাডমিনদের জন্য — ব্যবহারকারী, ক্যামেরা, এলাকা ও সতর্কবার্তা পরিচালনা করুন।',
      },
    },
    lblUser: 'ব্যবহারকারীর নাম',
    phUser: 'ব্যবহারকারীর নাম লিখুন',
    lblPass: 'পাসওয়ার্ড',
    phPass: 'পাসওয়ার্ড লিখুন',
    signInBtn: 'নিরাপদে সাইন ইন করুন',
    signingIn: 'প্রবেশ করা হচ্ছে…',
    regToggle: '+ অ্যাকাউন্ট দরকার? সহজ রেজিস্ট্রেশন',
    regH2: 'নতুন অ্যাকাউন্ট খুলুন',
    regSub: 'কয়েক সেকেন্ডেই রেজিস্ট্রেশন — তারপর লাইভ সতর্কবার্তা আর এলাকাভিত্তিক রিপোর্ট পেতে থাকুন।',
    lblRegName: 'ব্যবহারকারীর নাম',
    phRegName: 'আপনার নাম লিখুন (যেমন: rahim_dhaka)',
    lblRegPhone: 'ফোন নম্বর (ঐচ্ছিক)',
    phRegPhone: '017XXXXXXXX',
    lblRegRole: 'আপনার ভূমিকা',
    lblRegPass: 'পাসওয়ার্ড',
    regBtn: 'রেজিস্ট্রেশন করুন',
    registeringBtn: 'অ্যাকাউন্ট তৈরি হচ্ছে…',
    regBack: 'ইতিমধ্যে অ্যাকাউন্ট আছে? লগইন করুন',
    errUser: 'ব্যবহারকারীর নাম লিখুন, তারপর সাইন ইন হবে।',
    errPass: 'পাসওয়ার্ড দিন, তারপর সাইন ইন হবে।',
    errRegName: 'কমপক্ষে ২ অক্ষরের ব্যবহারকারীর নাম লিখুন।',
    errRegPass: 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।',
    eyeShow: 'পাসওয়ার্ড দেখাও',
    eyeHide: 'পাসওয়ার্ড লুকাও',
    camAlt: 'ছাদের নিচে লাগানো সাদা Tapo প্যান-টিল্ট নিরাপত্তা ক্যামেরা, নিচের পানিবদ্ধ রাস্তার দিকে তাকিয়ে',
    svgLabel: 'ক্যামেরা থেকে দুটি তার ঝুলছে, একটির মাথায় নীল ইথারনেট জ্যাক। লগইন করতে জ্যাকটি নিচে টানো।',
    jackLabel: 'নীল ইথারনেট জ্যাক — তার টানতে নিচে ড্র্যাগ করো অথবা Enter চাপো',
  },
  en: {
    pageTitle: 'Urban Water-logged AI — Dhaka Municipal Flood Control',
    langBtn: 'বাংলা',
    langAria: 'বাংলায় বদলাও',
    g1: 'DHAKA',
    g2: 'WATERLOGGED ROAD!',
    g3: 'WE WANT DRY ROADS',
    g4: 'NO MORE WATERLOGGING',
    citySignTitle: 'Dhaka North City Corporation',
    citySignSub: 'Mirpur • Dhanmondi • Uttara — Live Monitoring',
    warnSign: '⚠ Waterlogged Area — Drive Slowly',
    purposeB: 'Why this camera and AI?',
    purposeS:
      'As soon as rainwater starts rising on the street, the camera sees it and the AI warns early — so drains get cleared, traffic jams are avoided, and everyone gets home easier.',
    eyebrow: 'Dhaka • Live Street Watch',
    titleLine1: 'Urban',
    titleLine2: 'Waterlogged',
    tagline:
      'This website exists for one reason: to be the first to know when rainwater floods Dhaka’s streets. Street cameras let the AI measure the water level and alert instantly — so people, rickshaws and cars don’t get stuck.',
    points: [
      'The camera watches, the AI understands: how much water is on which street — live.',
      'Alerts before the water rises — so people can take a detour onto dry roads.',
      'Know which drain is blocked early and it can be cleared — keeping the roads open for everyone.',
      'One report from you can change the roads of a whole neighbourhood.',
      'A dry road home is everyone’s right — rain or shine, let’s keep Dhaka moving together.',
    ],
    statusLock: 'REC — Watching the street…',
    statusLive: 'LIVE — Connected! Watching…',
    hintLock: 'Pull the blue jack’s wire down — to log in',
    hintDone: 'Wire pulled — login is open!',
    swipeNote: 'On phone: drag the wire down with your finger, or swipe down on the screen',
    unlockedNote: '✓ Connected! The camera is live now — login is open.',
    docsText: 'Live Pitch Deck & Tech Docs (/docs)',
    docsBadge: 'YC PITCH DECK',
    quickTitle: 'Quick 1-Click Demo Login:',
    quickNote: 'No password required',
    demoCitizen: 'Citizen',
    demoAnalyst: 'Analyst',
    demoOperator: 'Operator',
    demoAdmin: 'Admin',
    tabCivic: 'Civic',
    tabOps: 'Operations',
    tabAdmin: 'Admin',
    brand: 'Urban Water-logged AI',
    secureLabel: 'SECURE LOGIN',
    roleCopy: {
      civic: {
        title: 'Citizen Access',
        desc: 'For citizens — report waterlogging, check road passability in your area, and receive early alerts.',
      },
      operations: {
        title: 'Operations Access (Analyst & Operator)',
        desc: 'For hydrological analysts, CCTV vision stations, and pump station operators.',
      },
      admin: {
        title: 'Admin Access',
        desc: 'For system admins — manage users, debris dispatch crews, monitored hotspots, and audit ledger.',
      },
    },
    lblUser: 'USERNAME / NAME',
    phUser: 'Enter username',
    lblPass: 'PASSWORD',
    phPass: 'Enter password',
    signInBtn: 'Sign In Securely',
    signingIn: 'Signing in…',
    regToggle: '+ Need an account? Easy Registration',
    regH2: 'Create a New Account',
    regSub: 'Register in seconds — receive live waterlogging alerts and submit verified area reports.',
    lblRegName: 'Username',
    phRegName: 'Enter username (e.g. rahim_dhaka)',
    lblRegPhone: 'Phone Number (Optional)',
    phRegPhone: '017XXXXXXXX',
    lblRegRole: 'Your Role',
    lblRegPass: 'Password',
    regBtn: 'Register',
    registeringBtn: 'Creating account…',
    regBack: 'Already have an account? Log in',
    errUser: 'Enter your username to sign in.',
    errPass: 'Enter your password to sign in.',
    errRegName: 'Enter a username of at least 2 characters.',
    errRegPass: 'Enter a password of at least 6 characters.',
    eyeShow: 'Show password',
    eyeHide: 'Hide password',
    camAlt: 'White Tapo pan-tilt security camera mounted under a roof, watching the flooded street below',
    svgLabel: 'Two cables hanging from the camera, one ending in a blue Ethernet jack. Pull the jack down to log in.',
    jackLabel: 'Blue Ethernet jack — drag down to pull the wire or press Enter',
  },
} as const;

const DEMO_ACCOUNTS: Record<UserRole, { username: string; password: string; portal: AuthPortalName }> = {
  civic: { username: 'civic', password: 'CivicDemo#2026', portal: 'civic' },
  analyst: { username: 'analyst', password: 'AnalystDemo#2026', portal: 'operations' },
  operator: { username: 'operator', password: 'OperatorDemo#2026', portal: 'operations' },
  admin: { username: 'admin', password: 'AdminDemo#2026', portal: 'admin' },
};

export function AuthPortal({ onOpenDocs }: AuthPortalProps = {}) {
  const { login, registerUser } = useAuth();
  const { lang, setLang } = useLanguage();
  const c = COPY[lang];

  const [unlocked, setUnlocked] = useState(false);
  const unlockedRef = useRef(false);
  const [currentTab, setCurrentTab] = useState<AuthPortalName>('operations');
  const [registering, setRegistering] = useState(false);

  // Login form states
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration form states
  const [regUsername, setRegUsername] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('civic');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Request feedback states
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeCard, setShakeCard] = useState(false);

  // Refs for SVG cable physics & swipe
  const svgRef = useRef<SVGSVGElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const cableAPathRef = useRef<SVGPathElement | null>(null);
  const hitAPathRef = useRef<SVGPathElement | null>(null);
  const endARef = useRef<SVGGElement | null>(null);
  const cableBPathRef = useRef<SVGPathElement | null>(null);
  const cableBHiPathRef = useRef<SVGPathElement | null>(null);
  const hitBPathRef = useRef<SVGPathElement | null>(null);
  const endBRef = useRef<SVGGElement | null>(null);
  const userInputRef = useRef<HTMLInputElement | null>(null);
  const regNameInputRef = useRef<HTMLInputElement | null>(null);

  const cablesRef = useRef<[CableState, CableState]>([
    { ax: 276, ay: 4, len: 100, phase: 0.0, ex: 276, ey: 104, vx: 0, vy: 0, dragging: false, pid: null },
    { ax: 306, ay: 4, len: 150, phase: 1.7, ex: 306, ey: 154, vx: 0, vy: 0, dragging: false, pid: null },
  ]);

  useEffect(() => {
    document.title = c.pageTitle;
  }, [c.pageTitle]);

  const triggerShake = useCallback(() => {
    setShakeCard(false);
    window.requestAnimationFrame(() => setShakeCard(true));
  }, []);

  const unlockPanel = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    setUnlocked(true);
    const cableB = cablesRef.current[1];
    cableB.vy = -10;
    cableB.vx = 5;
    window.setTimeout(() => {
      userInputRef.current?.focus({ preventScroll: true });
    }, 650);
  }, []);

  const drawCable = useCallback((idx: 0 | 1, cable: CableState) => {
    const dx = cable.ex - cable.ax;
    const dy = cable.ey - cable.ay;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const sag = Math.max(10, Math.min(64, (cable.len - dist) * 0.55)) + 9;
    const mx = (cable.ax + cable.ex) / 2;
    const my = (cable.ay + cable.ey) / 2;
    const cx = mx + cable.vx * 0.35;
    const cy = my + sag;
    const d = `M ${cable.ax} ${cable.ay} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${cable.ex.toFixed(1)} ${cable.ey.toFixed(1)}`;
    const angDeg = (Math.atan2(cable.ey - cy, cable.ex - cx) * 180) / Math.PI - 90;
    const tr = `translate(${cable.ex.toFixed(1)} ${cable.ey.toFixed(1)}) rotate(${angDeg.toFixed(1)})`;

    if (idx === 0) {
      cableAPathRef.current?.setAttribute('d', d);
      hitAPathRef.current?.setAttribute('d', d);
      endARef.current?.setAttribute('transform', tr);
    } else {
      cableBPathRef.current?.setAttribute('d', d);
      cableBHiPathRef.current?.setAttribute('d', d);
      hitBPathRef.current?.setAttribute('d', d);
      endBRef.current?.setAttribute('transform', tr);
    }
  }, []);

  const restPos = useCallback((cable: CableState, t: number) => {
    const ang = Math.sin(t * 0.0011 + cable.phase) * 0.15 + Math.sin(t * 0.0023 + cable.phase * 2) * 0.045;
    return { x: cable.ax + Math.sin(ang) * cable.len, y: cable.ay + Math.cos(ang) * cable.len };
  }, []);

  const tugAndUnlock = useCallback(() => {
    if (unlockedRef.current) return;
    const cableB = cablesRef.current[1];
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      unlockPanel();
      return;
    }
    const startY = cableB.ey;
    const targetY = Math.min(VB_H - 48, cableB.ay + cableB.len + 118);
    const start = performance.now();
    cableB.dragging = true;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 380);
      cableB.ey = startY + (targetY - startY) * (1 - Math.pow(1 - k, 3));
      drawCable(1, cableB);
      if (k < 1) {
        window.requestAnimationFrame(step);
      } else {
        cableB.dragging = false;
        cableB.vy = -14;
        cableB.vx = 3;
        unlockPanel();
      }
    };
    window.requestAnimationFrame(step);
  }, [drawCable, unlockPanel]);

  useEffect(() => {
    let rafId = 0;
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const frame = (t: number) => {
      cablesRef.current.forEach((cable, idx) => {
        if (!cable.dragging && !reduced) {
          const rest = restPos(cable, t);
          cable.vx += (rest.x - cable.ex) * 0.028;
          cable.vy += (rest.y - cable.ey) * 0.028;
          cable.vx *= 0.9;
          cable.vy *= 0.9;
          cable.ex += cable.vx;
          cable.ey += cable.vy;
        }
        drawCable(idx as 0 | 1, cable);
      });
      if (!reduced) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    if (reduced) {
      drawCable(0, cablesRef.current[0]);
      drawCable(1, cablesRef.current[1]);
    } else {
      rafId = window.requestAnimationFrame(frame);
    }

    const toSvg = (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 300, y: 150 };
      const r = svg.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / (r.width || 1)) * VB_W,
        y: ((clientY - r.top) / (r.height || 1)) * VB_H,
      };
    };

    const checkPull = (cable: CableState, t: number) => {
      if (unlockedRef.current) return;
      const rest = restPos(cable, t);
      const dx = cable.ex - rest.x;
      const dy = cable.ey - rest.y;
      if (dy > 52 && Math.sqrt(dx * dx + dy * dy) > 66) {
        tugAndUnlock();
      }
    };

    const moveCable = (cable: CableState, idx: 0 | 1, clientX: number, clientY: number, pointerId?: number) => {
      if (!cable.dragging) return;
      if (cable.pid !== null && pointerId !== undefined && pointerId !== cable.pid) return;
      const pt = toSvg(clientX, clientY);
      cable.ex = Math.max(24, Math.min(VB_W - 24, pt.x));
      cable.ey = Math.max(cable.ay + 34, Math.min(VB_H - 48, pt.y));
      cable.vx = 0;
      cable.vy = 0;
      drawCable(idx, cable);
      checkPull(cable, performance.now());
    };

    const endAllDrags = () => {
      cablesRef.current.forEach((cable) => {
        if (!cable.dragging) return;
        cable.dragging = false;
        cable.pid = null;
        cable.vx = 6 * (Math.random() - 0.5);
        cable.vy = -3;
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      cablesRef.current.forEach((cable, idx) => moveCable(cable, idx as 0 | 1, e.clientX, e.clientY, e.pointerId));
    };

    const onTouchMove = (e: TouchEvent) => {
      const anyDrag = cablesRef.current.some((cItem) => cItem.dragging);
      if (anyDrag && e.cancelable) e.preventDefault();
      const touch = e.changedTouches[0];
      if (touch) {
        cablesRef.current.forEach((cable, idx) => moveCable(cable, idx as 0 | 1, touch.clientX, touch.clientY));
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', endAllDrags);
    window.addEventListener('pointercancel', endAllDrags);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', endAllDrags);
    window.addEventListener('touchcancel', endAllDrags);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endAllDrags);
      window.removeEventListener('pointercancel', endAllDrags);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', endAllDrags);
      window.removeEventListener('touchcancel', endAllDrags);
    };
  }, [drawCable, restPos, tugAndUnlock]);

  const startCableDrag = (idx: 0 | 1, clientX: number, clientY: number, pointerId: number | null) => {
    const cable = cablesRef.current[idx];
    cable.dragging = true;
    cable.pid = pointerId;
    const svg = svgRef.current;
    if (svg && pointerId !== null) {
      try {
        svg.setPointerCapture(pointerId);
      } catch {
        // ignore unsupported pointer capture
      }
      const r = svg.getBoundingClientRect();
      cable.ex = Math.max(24, Math.min(VB_W - 24, ((clientX - r.left) / (r.width || 1)) * VB_W));
      cable.ey = Math.max(cable.ay + 34, Math.min(VB_H - 48, ((clientY - r.top) / (r.height || 1)) * VB_H));
      drawCable(idx, cable);
    }
  };

  // Stage swipe down tracking
  const swipeRef = useRef<{ x: number; y: number; id: number | null } | null>(null);

  const formatErrorMessage = (requestError: any): string => {
    if (typeof requestError === 'string') return requestError;
    if (requestError?.message && typeof requestError.message === 'string' && requestError.message !== '[object Object]') {
      return requestError.message;
    }
    if (requestError?.detail) {
      return typeof requestError.detail === 'string' ? requestError.detail : JSON.stringify(requestError.detail);
    }
    return lang === 'bn'
      ? 'লগইন বা নিবন্ধন সফল হয়নি। দয়া করে তথ্য পুনরায় যাচাই করুন।'
      : 'Authentication failed. Please verify credentials.';
  };

  const handleQuickDemo = async (roleKey: UserRole) => {
    if (!unlocked || submitting) return;
    const demo = DEMO_ACCOUNTS[roleKey];
    setCurrentTab(demo.portal);
    setError(null);
    setSubmitting(true);
    try {
      await login(demo.username, demo.password, demo.portal);
    } catch (err: any) {
      setError(formatErrorMessage(err));
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!unlocked || submitting) return;
    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError(c.errUser);
      triggerShake();
      userInputRef.current?.focus();
      return;
    }
    if (!password) {
      setError(c.errPass);
      triggerShake();
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await login(trimmedUser, password, currentTab);
    } catch (err: any) {
      setError(formatErrorMessage(err));
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!unlocked || submitting) return;
    const cleanUser = regUsername.trim();
    if (cleanUser.length < 2) {
      setError(c.errRegName);
      triggerShake();
      regNameInputRef.current?.focus();
      return;
    }
    if (!regPassword || regPassword.length < 6) {
      setError(c.errRegPass);
      triggerShake();
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await registerUser({
        username: cleanUser,
        password: regPassword,
        role: regRole,
        phone_number: regPhone.trim() || undefined,
      });
    } catch (err: any) {
      setError(formatErrorMessage(err));
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`landing-auth-root ${lang === 'en' ? 'lang-en' : ''} ${unlocked ? 'unlocked' : ''}`}>
      <button
        className="lang-toggle"
        id="langToggle"
        type="button"
        onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
        aria-label={c.langAria}
      >
        {c.langBtn}
      </button>

      {/* Background: Dhaka graffiti wall — Sriti Soudho + Shapla Chattor, rickshaw, waterlogged street */}
      <div className="scene-bg" aria-hidden="true">
        <div className="graffiti g1">{c.g1}</div>
        <div className="graffiti g2">{c.g2}</div>
        <div className="graffiti g3">{c.g3}</div>
        <div className="graffiti g4">{c.g4}</div>

        <div className="city-sign">
          {c.citySignTitle}
          <small>{c.citySignSub}</small>
        </div>
        <div className="warn-sign">{c.warnSign}</div>
        <div className="purpose-sign">
          <b>{c.purposeB}</b>
          <span>{c.purposeS}</span>
        </div>
        <div className="depth-gauge" aria-hidden="true" />

        <svg className="landmarks" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax meet">
          <g id="lmMain">
            <g>
              <polygon points="120,300 190,60 260,300" />
              <polygon points="185,300 245,110 305,300" opacity=".75" />
              <polygon points="80,300 130,150 180,300" opacity=".6" />
              <polygon points="255,300 300,160 345,300" opacity=".55" />
            </g>
            <g opacity=".55">
              <rect x="430" y="190" width="52" height="110" />
              <rect x="492" y="160" width="40" height="140" />
              <rect x="542" y="205" width="60" height="95" />
              <rect x="700" y="175" width="46" height="125" />
              <rect x="756" y="200" width="58" height="100" />
            </g>
            <g transform="translate(985,300)">
              <path d="M0,0 C-14,-52 -10,-96 0,-128 C10,-96 14,-52 0,0 Z" />
              <path d="M-6,-2 C-48,-26 -70,-58 -78,-96 C-40,-84 -12,-48 -6,-2 Z" opacity=".8" />
              <path d="M6,-2 C48,-26 70,-58 78,-96 C40,-84 12,-48 6,-2 Z" opacity=".8" />
              <path d="M-4,-4 C-30,-44 -32,-80 -24,-112 C-2,-82 4,-44 -4,-4 Z" opacity=".6" />
              <path d="M4,-4 C30,-44 32,-80 24,-112 C2,-82 -4,-44 4,-4 Z" opacity=".6" />
              <rect x="-70" y="-4" width="140" height="6" rx="3" />
            </g>
          </g>
        </svg>
        <svg className="landmarks reflect" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax meet">
          <use href="#lmMain" />
        </svg>

        {/* Colourful Dhaka rickshaw wading half-submerged through the flood */}
        <div className="rickshaw-track" aria-hidden="true">
          <div className="rickshaw-move">
            <div className="rickshaw-bob">
              <svg className="rickshaw-svg" viewBox="0 0 360 190">
                <path
                  d="M196 78 C200 34 232 14 272 16 C312 18 334 42 336 78 L322 78 C320 52 304 34 272 32 C240 30 218 50 212 78 Z"
                  fill="#d9a441"
                  stroke="#7a4d12"
                  strokeWidth="3"
                />
                <path
                  d="M212 78 C218 50 240 30 272 32 C304 34 320 52 322 78 L306 78 C304 60 292 46 270 45 C248 44 232 58 228 78 Z"
                  fill="#b8322a"
                  opacity=".92"
                />
                <path d="M196 78 h140" stroke="#14532d" strokeWidth="7" strokeLinecap="round" />
                <rect x="218" y="82" width="104" height="34" rx="7" fill="#0f766e" stroke="#083f3a" strokeWidth="3" />
                <rect x="226" y="89" width="88" height="20" rx="4" fill="#f2c94c" />
                <circle cx="248" cy="99" r="7" fill="#c0392b" />
                <circle cx="270" cy="99" r="7" fill="#1e7a4c" />
                <circle cx="292" cy="99" r="7" fill="#2456a6" />
                <rect x="210" y="112" width="118" height="12" rx="5" fill="#7c2d12" />
                <circle cx="252" cy="66" r="10" fill="#2b2118" />
                <path d="M238 82 q14-12 28 0 v6 h-28Z" fill="#334155" />
                <circle cx="288" cy="64" r="10" fill="#3a2a1a" />
                <path d="M274 82 q14-14 28 0 v6 h-28Z" fill="#7a1f2b" />
                <circle cx="158" cy="58" r="11" fill="#4a3220" />
                <path d="M146 54 q12-10 24 0 l-3 7 h-18Z" fill="#e5e7eb" />
                <path
                  d="M150 70 L132 96 L162 104 L176 84 L186 102"
                  fill="none"
                  stroke="#1f4d3a"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M158 68 L184 78 L202 82" fill="none" stroke="#2563eb" strokeWidth="8" strokeLinecap="round" />
                <path d="M132 96 L112 118 M162 104 L178 124" stroke="#5b3a22" strokeWidth="7" strokeLinecap="round" />
                <path
                  d="M74 142 L132 96 L214 122 L292 142 M132 96 L124 142 M214 122 L206 142"
                  fill="none"
                  stroke="#111827"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M96 104 h44" stroke="#c0392b" strokeWidth="7" strokeLinecap="round" />
                <rect x="118" y="88" width="34" height="10" rx="4" fill="#111827" />
                <path d="M196 82 L214 66 M214 66 h18" fill="none" stroke="#111827" strokeWidth="5" strokeLinecap="round" />
                <circle cx="236" cy="64" r="5" fill="#facc15" stroke="#854d0e" strokeWidth="2" />
                <g className="wheel-spin">
                  <circle cx="74" cy="142" r="30" fill="none" stroke="#0b1220" strokeWidth="6" />
                  <circle cx="74" cy="142" r="5" fill="#0b1220" />
                  <path d="M74 114v56M46 142h56M54 122l40 40M94 122l-40 40" stroke="#94a3b8" strokeWidth="3" />
                </g>
                <g className="wheel-spin">
                  <circle cx="292" cy="142" r="30" fill="none" stroke="#0b1220" strokeWidth="6" />
                  <circle cx="292" cy="142" r="5" fill="#0b1220" />
                  <path d="M292 114v56M264 142h56M272 122l40 40M312 122l-40 40" stroke="#94a3b8" strokeWidth="3" />
                </g>
                <g className="wheel-spin">
                  <circle cx="168" cy="142" r="24" fill="none" stroke="#0b1220" strokeWidth="5" />
                  <circle cx="168" cy="142" r="4" fill="#0b1220" />
                  <path d="M168 120v44M146 142h44M153 127l30 30M183 127l-30 30" stroke="#94a3b8" strokeWidth="2.6" />
                </g>
              </svg>
            </div>
            <span className="rick-wake" />
            <span className="rick-ripple rr-a" />
            <span className="rick-ripple rr-b" />
            <div className="rick-waterline" />
          </div>
        </div>

        <div className="water-band">
          <span className="lane" />
          <span className="lane l2" />
          <span className="ripple r1" />
          <span className="ripple r2" />
          <span className="ripple r3" />
        </div>
      </div>

      <main className="layout">
        {/* LEFT: title + motivational points (revealed when wire is pulled) */}
        <section className="panel-left" aria-label={lang === 'bn' ? 'শহরের জলাবদ্ধতা AI সম্পর্কে' : 'About Urban Waterlogged AI'}>
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <CivicWaterLogo compact className="h-8 w-8 shrink-0" />
              <span className="eyebrow mb-0">{c.eyebrow}</span>
            </div>
            <h1>
              {c.titleLine1}
              <br />
              {c.titleLine2} <span className="ai">AI</span>
            </h1>
            <p className="tagline">{c.tagline}</p>
            <ul className="points">
              {c.points.map((point) => (
                <li key={point}>
                  <span className="dot">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* CENTER: PTZ camera + draggable Ethernet cable */}
        <section
          className="stage-wrap"
          aria-label={lang === 'bn' ? 'ক্যামেরা ও তার' : 'Camera and wires'}
        >
          <div className="status-pill" role="status" aria-live="polite">
            <span className="rec" />
            <span>{unlocked ? c.statusLive : c.statusLock}</span>
          </div>

          <div
            className="stage"
            ref={stageRef}
            onPointerDown={(e) => {
              swipeRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            }}
            onPointerMove={(e) => {
              const s = swipeRef.current;
              if (!s || unlocked || e.pointerId !== s.id) return;
              const dy = e.clientY - s.y;
              const dx = Math.abs(e.clientX - s.x);
              if (dy > 78 && dx < 70) {
                swipeRef.current = null;
                tugAndUnlock();
              }
            }}
            onPointerUp={() => {
              swipeRef.current = null;
            }}
            onPointerCancel={() => {
              swipeRef.current = null;
            }}
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              if (t) swipeRef.current = { x: t.clientX, y: t.clientY, id: null };
            }}
            onTouchMove={(e) => {
              const s = swipeRef.current;
              const t = e.changedTouches[0];
              if (!s || unlocked || !t) return;
              const dy = t.clientY - s.y;
              const dx = Math.abs(t.clientX - s.x);
              if (dy > 78 && dx < 70) {
                swipeRef.current = null;
                tugAndUnlock();
              }
            }}
            onTouchEnd={() => {
              swipeRef.current = null;
            }}
          >
            <div className="roof-beam" aria-hidden="true" />
            <svg className="camera-photo" viewBox="0 0 340 330" role="img" aria-label={c.camAlt}>
              <defs>
                <linearGradient id="camBody" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#fcfdfd" />
                  <stop offset=".26" stopColor="#edf0f1" />
                  <stop offset=".58" stopColor="#d3d9dc" />
                  <stop offset=".84" stopColor="#aeb7bc" />
                  <stop offset="1" stopColor="#8f9aa0" />
                </linearGradient>
                <linearGradient id="camCap" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#ffffff" />
                  <stop offset=".3" stopColor="#f2f4f5" />
                  <stop offset=".65" stopColor="#dde2e5" />
                  <stop offset="1" stopColor="#a7b1b7" />
                </linearGradient>
                <linearGradient id="camMetal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#dfe4e7" />
                  <stop offset=".55" stopColor="#a9b2b8" />
                  <stop offset="1" stopColor="#7e898f" />
                </linearGradient>
                <radialGradient id="camBall" cx=".36" cy=".28" r=".9">
                  <stop offset="0" stopColor="#54595f" />
                  <stop offset=".38" stopColor="#26292d" />
                  <stop offset=".78" stopColor="#0b0c0e" />
                  <stop offset="1" stopColor="#030304" />
                </radialGradient>
                <radialGradient id="camLens" cx=".42" cy=".34" r=".82">
                  <stop offset="0" stopColor="#46688c" />
                  <stop offset=".3" stopColor="#1a2f47" />
                  <stop offset=".62" stopColor="#070e18" />
                  <stop offset="1" stopColor="#000000" />
                </radialGradient>
                <linearGradient id="camShadeR" x1="0" y1="0" x2="1" y2="0">
                  <stop offset=".55" stopColor="rgba(20,30,34,0)" />
                  <stop offset="1" stopColor="rgba(20,30,34,.34)" />
                </linearGradient>
              </defs>

              <g transform="rotate(4 276 92)">
                <rect x="266" y="26" width="21" height="118" rx="10" fill="url(#camBody)" stroke="#98a2a8" strokeWidth="1" />
                <rect x="270" y="34" width="5" height="102" rx="2.5" fill="rgba(255,255,255,.65)" />
              </g>
              <rect x="112" y="2" width="116" height="17" rx="6" fill="url(#camMetal)" />
              <circle cx="130" cy="10.5" r="3" fill="#5d686e" />
              <circle cx="210" cy="10.5" r="3" fill="#5d686e" />
              <path d="M148 19 h44 l-6 30 h-32 Z" fill="url(#camMetal)" />
              <ellipse cx="170" cy="50" rx="24" ry="7" fill="#78838a" />

              <path
                d="M170 44 C112 44 84 64 82 106 C80 148 86 190 98 227 C110 265 136 294 170 294 C204 294 230 265 242 227 C254 190 260 148 258 106 C256 64 228 44 170 44 Z"
                fill="url(#camBody)"
              />
              <path
                d="M170 44 C112 44 84 64 82 106 C81.4 116 81.6 124 82.4 132 L257.6 132 C258.4 124 258.6 116 258 106 C256 64 228 44 170 44 Z"
                fill="url(#camCap)"
              />
              <path d="M82.4 132 H257.6" stroke="rgba(70,82,88,.4)" strokeWidth="1.4" />
              <path d="M84.5 146 C120 141 220 141 255.5 146 L254.5 163 C218 158 122 158 85.5 163 Z" fill="#101214" />
              <path
                d="M84.5 146 C120 141 220 141 255.5 146 L255.2 151 C219 146.4 121 146.4 84.8 151 Z"
                fill="rgba(255,255,255,.14)"
              />
              <path
                d="M170 44 C112 44 84 64 82 106 C80 148 86 190 98 227 C110 265 136 294 170 294 C204 294 230 265 242 227 C254 190 260 148 258 106 C256 64 228 44 170 44 Z"
                fill="url(#camShadeR)"
              />
              <ellipse cx="112" cy="120" rx="13" ry="66" fill="rgba(255,255,255,.34)" transform="rotate(7 112 120)" />
              <ellipse cx="104" cy="238" rx="8" ry="34" fill="rgba(255,255,255,.20)" transform="rotate(12 104 238)" />

              <circle cx="170" cy="228" r="66" fill="url(#camBall)" />
              <ellipse cx="140" cy="188" rx="26" ry="13" fill="rgba(255,255,255,.13)" transform="rotate(-24 140 188)" />
              <circle cx="170" cy="230" r="41" fill="#0a0b0c" />
              <circle cx="170" cy="230" r="41" fill="none" stroke="#3c4247" strokeWidth="2.4" />
              <circle cx="170" cy="230" r="34.5" fill="none" stroke="#17191c" strokeWidth="3" />
              <circle cx="170" cy="230" r="29" fill="url(#camLens)" />
              <circle cx="170" cy="230" r="29" fill="none" stroke="rgba(140,180,220,.28)" strokeWidth="1.2" />
              <circle cx="170" cy="230" r="16.5" fill="#04070c" />
              <circle cx="170" cy="230" r="16.5" fill="none" stroke="#22374e" strokeWidth="1.6" />
              <circle cx="170" cy="230" r="8" fill="#010204" />
              <circle cx="170" cy="230" r="8" fill="none" stroke="rgba(110,160,210,.35)" strokeWidth="1" />
              <ellipse cx="159" cy="216" rx="8.5" ry="5" fill="rgba(215,235,255,.75)" transform="rotate(-32 159 216)" />
              <circle cx="181" cy="243" r="3.2" fill="rgba(120,190,255,.5)" />
              <circle cx="164" cy="224" r="2" fill="rgba(255,255,255,.85)" />
              <circle cx="128" cy="272" r="4.6" fill="#f5c86e" />
              <circle cx="128" cy="272" r="4.6" fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="1" />
              <circle cx="212" cy="272" r="4.6" fill="#f5c86e" />
              <circle cx="212" cy="272" r="4.6" fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="1" />
              <circle cx="170" cy="281" r="3" fill="#37e08a" />
              <circle cx="170" cy="281" r="5.6" fill="none" stroke="rgba(55,224,138,.35)" strokeWidth="1.4" />
              <circle cx="158" cy="279" r="1.3" fill="rgba(0,0,0,.55)" />
              <circle cx="182" cy="279" r="1.3" fill="rgba(0,0,0,.55)" />
            </svg>

            <svg className="stage-wires" ref={svgRef} viewBox="0 0 600 340" role="img" aria-label={c.svgLabel}>
              <defs>
                <linearGradient id="metalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#e8ecee" />
                  <stop offset=".5" stopColor="#aeb7bc" />
                  <stop offset="1" stopColor="#8d979d" />
                </linearGradient>
                <linearGradient id="jackGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#57b6f2" />
                  <stop offset=".5" stopColor="#1e88e5" />
                  <stop offset="1" stopColor="#0d5cad" />
                </linearGradient>
              </defs>

              <ellipse cx="300" cy="318" rx="185" ry="13" fill="rgba(70,190,160,.16)" />
              <ellipse cx="300" cy="318" rx="120" ry="8" fill="none" stroke="rgba(160,255,215,.28)" strokeWidth="2" />

              <path
                ref={hitAPathRef}
                className="cable-hit"
                d="M 276 4 Q 276 64 276 104"
                onPointerDown={(e) => {
                  e.preventDefault();
                  startCableDrag(0, e.clientX, e.clientY, e.pointerId);
                }}
              />
              <path
                ref={hitBPathRef}
                className="cable-hit"
                d="M 306 4 Q 306 84 306 154"
                onPointerDown={(e) => {
                  e.preventDefault();
                  startCableDrag(1, e.clientX, e.clientY, e.pointerId);
                }}
                onTouchStart={(e) => {
                  if (e.cancelable) e.preventDefault();
                  const t = e.changedTouches[0];
                  if (t) startCableDrag(1, t.clientX, t.clientY, null);
                }}
              />
              <path ref={cableAPathRef} className="cable-line" stroke="#232a2e" strokeWidth="7" d="M 276 4 Q 276 64 276 104" />
              <path ref={cableBPathRef} className="cable-line" stroke="#37474f" strokeWidth="9" d="M 306 4 Q 306 84 306 154" />
              <path ref={cableBHiPathRef} className="cable-line" stroke="#546e7a" strokeWidth="3" d="M 306 4 Q 306 84 306 154" />

              <g
                ref={endARef}
                className="jack"
                transform="translate(276 104)"
                onPointerDown={(e) => {
                  e.preventDefault();
                  startCableDrag(0, e.clientX, e.clientY, e.pointerId);
                }}
                onTouchStart={(e) => {
                  if (e.cancelable) e.preventDefault();
                  const t = e.changedTouches[0];
                  if (t) startCableDrag(0, t.clientX, t.clientY, null);
                }}
              >
                <circle className="jack-touch" cx="0" cy="10" r="56" />
                <rect x="-6" y="-2" width="12" height="17" rx="3.5" fill="#263238" />
                <rect x="-3.5" y="14" width="7" height="11" rx="2" fill="url(#metalGrad)" />
              </g>

              <g
                ref={endBRef}
                className="jack"
                role="button"
                aria-label={c.jackLabel}
                tabIndex={0}
                transform="translate(306 154)"
                onPointerDown={(e) => {
                  e.preventDefault();
                  startCableDrag(1, e.clientX, e.clientY, e.pointerId);
                }}
                onTouchStart={(e) => {
                  if (e.cancelable) e.preventDefault();
                  const t = e.changedTouches[0];
                  if (t) startCableDrag(1, t.clientX, t.clientY, null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    tugAndUnlock();
                  }
                }}
              >
                <circle className="jack-touch" cx="0" cy="24" r="78" />
                <circle className="jack-pulse" cx="0" cy="26" r="24" />
                <path d="M-8 -3 L8 -3 L5.5 15 L-5.5 15 Z" fill="#1565c0" />
                <path d="M-7 3 L7 3 M-6.6 8 L6.6 8" stroke="#0d47a1" strokeWidth="1.6" />
                <rect x="-11" y="14" width="22" height="33" rx="3.5" fill="url(#jackGrad)" stroke="#0b4f96" strokeWidth="1.4" />
                <rect x="-11" y="14" width="22" height="33" rx="3.5" fill="rgba(255,255,255,.14)" />
                <g stroke="#ffd54f" strokeWidth="2">
                  <line x1="-7.5" y1="43" x2="-7.5" y2="48" />
                  <line x1="-4.5" y1="43" x2="-4.5" y2="48" />
                  <line x1="-1.5" y1="43" x2="-1.5" y2="48" />
                  <line x1="1.5" y1="43" x2="1.5" y2="48" />
                  <line x1="4.5" y1="43" x2="4.5" y2="48" />
                  <line x1="7.5" y1="43" x2="7.5" y2="48" />
                </g>
                <g strokeWidth="2.4">
                  <line x1="-7" y1="18" x2="-7" y2="42" stroke="#ff9800" />
                  <line x1="-3.5" y1="18" x2="-3.5" y2="42" stroke="#4caf50" />
                  <line x1="0" y1="18" x2="0" y2="42" stroke="#2196f3" />
                  <line x1="3.5" y1="18" x2="3.5" y2="42" stroke="#795548" />
                  <line x1="7" y1="18" x2="7" y2="42" stroke="#9c27b0" />
                </g>
                <path d="M-4 14 L-1 -3 L4 -3 L3 14 Z" fill="#42a5f5" stroke="#0b4f96" strokeWidth="1.2" />
              </g>
            </svg>
          </div>

          <div className="hint-chip">
            <span>{unlocked ? c.hintDone : c.hintLock}</span>
            {!unlocked && <span className="swipe-note">{c.swipeNote}</span>}
          </div>
          <p className="unlocked-note">{c.unlockedNote}</p>
        </section>

        {/* RIGHT: dark green glossy login & landing actions */}
        <section className="panel-right" aria-label={lang === 'bn' ? 'লগইন' : 'Login'}>
          <div className={`login-card ${shakeCard ? 'shake' : ''}`} onAnimationEnd={() => setShakeCard(false)}>
            {/* Landing-Only Tools: Live Pitch Deck & Tech Docs (/docs) */}
            {onOpenDocs && (
              <div className="landing-tools-row">
                <button
                  className="docs-bar"
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onOpenDocs()}
                >
                  <span className="docs-left">
                    <BookOpen className="h-4 w-4 shrink-0 text-[#6b5518]" />
                    <span>{c.docsText}</span>
                  </span>
                  <span className="docs-badge">{c.docsBadge}</span>
                </button>
              </div>
            )}

            {/* Quick 1-click demo login calling real backend /auth/login */}
            <div className="quick-box">
              <div className="quick-head">
                <span className="q-title">
                  <Sparkles className="h-4 w-4 text-[#b07d10]" />
                  <span>{c.quickTitle}</span>
                </span>
                <span className="q-note">{c.quickNote}</span>
              </div>
              <div className="quick-grid">
                <button
                  className="demo-btn demo-citizen"
                  type="button"
                  disabled={!unlocked || submitting}
                  onClick={() => void handleQuickDemo('civic')}
                >
                  <Users className="h-4 w-4" />
                  <span>{c.demoCitizen}</span>
                </button>
                <button
                  className="demo-btn demo-analyst"
                  type="button"
                  disabled={!unlocked || submitting}
                  onClick={() => void handleQuickDemo('analyst')}
                >
                  <Search className="h-4 w-4" />
                  <span>{c.demoAnalyst}</span>
                </button>
                <button
                  className="demo-btn demo-operator"
                  type="button"
                  disabled={!unlocked || submitting}
                  onClick={() => void handleQuickDemo('operator')}
                >
                  <Settings className="h-4 w-4" />
                  <span>{c.demoOperator}</span>
                </button>
                <button
                  className="demo-btn demo-admin"
                  type="button"
                  disabled={!unlocked || submitting}
                  onClick={() => void handleQuickDemo('admin')}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{c.demoAdmin}</span>
                </button>
              </div>
            </div>

            {/* Role tabs */}
            {!registering && (
              <div className="role-tabs" role="tablist">
                <button
                  className={`role-tab ${currentTab === 'civic' ? 'active' : ''}`}
                  type="button"
                  role="tab"
                  aria-selected={currentTab === 'civic'}
                  disabled={!unlocked || submitting}
                  onClick={() => {
                    setCurrentTab('civic');
                    setError(null);
                  }}
                >
                  <Users className="h-4 w-4" />
                  <span>{c.tabCivic}</span>
                </button>
                <button
                  className={`role-tab ${currentTab === 'operations' ? 'active' : ''}`}
                  type="button"
                  role="tab"
                  aria-selected={currentTab === 'operations'}
                  disabled={!unlocked || submitting}
                  onClick={() => {
                    setCurrentTab('operations');
                    setError(null);
                  }}
                >
                  <Activity className="h-4 w-4" />
                  <span>{c.tabOps}</span>
                </button>
                <button
                  className={`role-tab ${currentTab === 'admin' ? 'active' : ''}`}
                  type="button"
                  role="tab"
                  aria-selected={currentTab === 'admin'}
                  disabled={!unlocked || submitting}
                  onClick={() => {
                    setCurrentTab('admin');
                    setError(null);
                  }}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{c.tabAdmin}</span>
                </button>
              </div>
            )}

            {!registering ? (
              <div>
                <div className="login-head">
                  <span className="login-badge">
                    <CivicWaterLogo compact className="h-8 w-8" />
                  </span>
                  <div>
                    <h2>{c.roleCopy[currentTab].title}</h2>
                    <p>{c.brand}</p>
                  </div>
                  <span className="secure-label">{c.secureLabel}</span>
                </div>
                <p className="login-sub">{c.roleCopy[currentTab].desc}</p>

                <form onSubmit={handleLoginSubmit} noValidate>
                  <label>
                    <span>{c.lblUser}</span>
                    <input
                      ref={userInputRef}
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={c.phUser}
                      autoComplete="username"
                      disabled={!unlocked || submitting}
                    />
                  </label>
                  <label>
                    <span>{c.lblPass}</span>
                    <span className="pass-wrap">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={c.phPass}
                        autoComplete="current-password"
                        disabled={!unlocked || submitting}
                      />
                      <button
                        className="eye-btn"
                        type="button"
                        disabled={!unlocked || submitting}
                        aria-label={showPassword ? c.eyeHide : c.eyeShow}
                        onClick={() => setShowPassword((prev) => !prev)}
                      >
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </span>
                  </label>

                  {error && (
                    <p className="form-msg" role="status">
                      {error}
                    </p>
                  )}

                  <button className="login-btn" type="submit" disabled={!unlocked || submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{submitting ? c.signingIn : c.signInBtn}</span>
                  </button>
                </form>

                <button
                  className="reg-toggle"
                  type="button"
                  disabled={!unlocked || submitting}
                  onClick={() => {
                    setRegistering(true);
                    setError(null);
                    window.setTimeout(() => regNameInputRef.current?.focus(), 60);
                  }}
                >
                  {c.regToggle}
                </button>
              </div>
            ) : (
              <div>
                <div className="login-head">
                  <span className="login-badge">
                    <UserPlus className="h-6 w-6 text-[#c9ffe4]" />
                  </span>
                  <div>
                    <h2>{c.regH2}</h2>
                    <p>{c.brand}</p>
                  </div>
                </div>
                <p className="login-sub">{c.regSub}</p>

                <form onSubmit={handleRegisterSubmit} noValidate>
                  <label>
                    <span>{c.lblRegName}</span>
                    <input
                      ref={regNameInputRef}
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder={c.phRegName}
                      autoComplete="username"
                      disabled={!unlocked || submitting}
                    />
                  </label>
                  <label>
                    <span>{c.lblRegPhone}</span>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder={c.phRegPhone}
                      autoComplete="tel"
                      disabled={!unlocked || submitting}
                    />
                  </label>
                  <label>
                    <span>{c.lblRegRole}</span>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as UserRole)}
                      disabled={!unlocked || submitting}
                    >
                      <option value="civic">{c.demoCitizen}</option>
                      <option value="analyst">{c.demoAnalyst}</option>
                      <option value="operator">{c.demoOperator}</option>
                      <option value="admin">{c.demoAdmin}</option>
                    </select>
                  </label>
                  <label>
                    <span>{c.lblRegPass}</span>
                    <span className="pass-wrap">
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder={c.phPass}
                        autoComplete="new-password"
                        disabled={!unlocked || submitting}
                      />
                      <button
                        className="eye-btn"
                        type="button"
                        disabled={!unlocked || submitting}
                        aria-label={showRegPassword ? c.eyeHide : c.eyeShow}
                        onClick={() => setShowRegPassword((prev) => !prev)}
                      >
                        {showRegPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </span>
                  </label>

                  {error && (
                    <p className="form-msg" role="status">
                      {error}
                    </p>
                  )}

                  <button className="login-btn" type="submit" disabled={!unlocked || submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{submitting ? c.registeringBtn : c.regBtn}</span>
                  </button>
                  <button
                    className="reg-toggle"
                    type="button"
                    disabled={!unlocked || submitting}
                    onClick={() => {
                      setRegistering(false);
                      setError(null);
                      window.setTimeout(() => userInputRef.current?.focus(), 60);
                    }}
                  >
                    {c.regBack}
                  </button>
                </form>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
