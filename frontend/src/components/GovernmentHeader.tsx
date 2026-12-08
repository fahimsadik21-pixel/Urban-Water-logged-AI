import { Suspense, lazy, useState, useEffect, useCallback, useRef } from 'react';
import { Bell, Bot, Languages, LogOut, Menu, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { CivicWaterLogo } from './CivicWaterLogo';
import { OperatorNotificationDrawer } from './OperatorNotificationDrawer';
import { apiFetch } from '../lib/api';
import { OPEN_COPILOT_EVENT, type OpenCopilotDetail } from '../lib/copilot';
import type { MainTabType } from './Sidebar';

const AICopilotDrawer = lazy(() =>
  import('./AICopilotDrawer').then((m) => ({ default: m.AICopilotDrawer }))
);

interface GovernmentHeaderProps {
  backendConnected: boolean;
  isSyncing: boolean;
  lastSyncedTime: string;
  onSync: () => void;
  onGoOverview?: () => void;
  onNavigateTab?: (tab: MainTabType) => void;
  activeTab?: string;
}

export function GovernmentHeader({
  backendConnected,
  isSyncing,
  lastSyncedTime,
  onSync,
  onGoOverview,
  onNavigateTab,
  activeTab,
}: GovernmentHeaderProps) {
  const { user, logout } = useAuth();
  const { lang, setLang } = useLanguage();
  const bn = lang === 'bn';

  const [showDrawer, setShowDrawer] = useState(false);
  const [showCopilot, setShowCopilot] = useState(false);
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onOpenCopilot = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenCopilotDetail>).detail;
      if (detail?.prompt) {
        setQueuedPrompt(detail.prompt);
      }
      setShowCopilot(true);
    };
    window.addEventListener(OPEN_COPILOT_EVENT, onOpenCopilot);
    return () => window.removeEventListener(OPEN_COPILOT_EVENT, onOpenCopilot);
  }, []);

  const consumeInitialPrompt = useCallback(() => {
    setQueuedPrompt(null);
  }, []);

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const fetchUnread = useCallback(async () => {
    if (!user || (user.role !== 'operator' && user.role !== 'admin')) return;
    try {
      const res = await apiFetch<{ unread_count: number }>('/api/v1/operator/notifications');
      setUnreadCount(res.unread_count ?? 0);
    } catch {
      // ignore notification poll error
    }
  }, [user]);

  useEffect(() => {
    void fetchUnread();
    const interval = setInterval(fetchUnread, 10000);
    return () => clearInterval(interval);
  }, [fetchUnread]);

  // Close hamburger popover on route/tab change
  useEffect(() => {
    setMenuOpen(false);
  }, [activeTab]);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [menuOpen]);

  const canReceiveNotifications = Boolean(user && (user.role === 'operator' || user.role === 'admin'));

  const roleDisplayName = user
    ? bn
      ? user.role === 'civic'
        ? 'নাগরিক'
        : user.role === 'analyst'
        ? 'অ্যানালিস্ট'
        : user.role === 'operator'
        ? 'অপারেটর'
        : 'অ্যাডমিন'
      : user.role === 'civic'
      ? 'Civic'
      : user.role === 'analyst'
      ? 'Analyst'
      : user.role === 'operator'
      ? 'Operator'
      : 'Admin'
    : '';

  return (
    <>
      <header className="relative z-40 shrink-0 border-b border-[#12392a] bg-[#031810]/95 backdrop-blur-md px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1800px] items-center justify-between gap-3">
          {/* Left: Clickable Brand returning to Overview */}
          <button
            type="button"
            onClick={() => onGoOverview?.()}
            className="flex min-w-0 items-center gap-3 text-left rounded-xl py-0.5 pr-2 transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-[#2bd598]/60"
            title={bn ? 'ড্যাশবোর্ড সারসংক্ষেপে ফিরে যান' : 'Return to Operations Dashboard Overview'}
          >
            <CivicWaterLogo className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-[#eafff3] sm:text-[15px]">
                Urban Water-logged AI
              </p>
              <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#84b39d] sm:text-[10.5px]">
                {bn ? 'ঢাকা সিটি কর্পোরেশন জলাবদ্ধতা প্রতিক্রিয়া প্ল্যাটফর্ম' : 'DHAKA MUNICIPAL WATERLOGGING RESPONSE PLATFORM'}
              </p>
            </div>
          </button>

          {/* Right Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Agentic AI Operations Copilot Button */}
            <button
              type="button"
              onClick={() => setShowCopilot(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#2bd598]/50 bg-[#083423] px-3.5 text-xs font-bold text-[#d8fff0] shadow-[0_0_16px_rgba(43,213,152,0.16)] transition hover:border-[#2bd598] hover:bg-[#0c452f] focus:outline-none focus:ring-2 focus:ring-[#2bd598]/60"
              title={bn ? 'AI অপারেশনস কপাইলট খুলুন' : 'Open Agentic AI Operations Copilot'}
            >
              <Bot className="h-3.5 w-3.5 text-[#2bd598]" />
              <span className="hidden sm:inline">{bn ? 'AI কপাইলট' : 'AI Copilot'}</span>
              <span className="sm:hidden">AI</span>
            </button>

            {/* Translate Toggle */}
            <button
              type="button"
              onClick={() => setLang(bn ? 'en' : 'bn')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#184c38] bg-[#062418] px-3.5 text-xs font-semibold text-[#d9f6e8] transition hover:border-[#2bd598]/60 hover:bg-[#093021] focus:outline-none focus:ring-2 focus:ring-[#2bd598]/60"
              aria-label={bn ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
            >
              <Languages className="h-3.5 w-3.5 text-[#2bd598]" />
              <span className="hidden sm:inline">{bn ? 'English' : 'বাংলা'}</span>
              <span className="sm:hidden">{bn ? 'EN' : 'বাং'}</span>
            </button>

            {/* Live Refresh & Updated Timestamp Pill */}
            <button
              type="button"
              onClick={onSync}
              disabled={isSyncing}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#184c38] bg-[#062418] px-3.5 text-xs font-semibold text-[#eafff3] tabular-nums transition hover:border-[#2bd598]/60 hover:bg-[#093021] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#2bd598]/60"
              title={bn ? 'রিয়েল-টাইম তথ্য হালনাগাদ করুন' : 'Refresh live telemetry'}
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#2bd598] ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">
                {bn ? `হালনাগাদ: ${lastSyncedTime}` : `Updated: ${lastSyncedTime}`}
              </span>
              <span className="md:hidden">{lastSyncedTime}</span>
            </button>

            {/* Operator & Admin Notification Bell ONLY */}
            {canReceiveNotifications && (
              <button
                type="button"
                onClick={() => setShowDrawer(true)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#184c38] bg-[#062418] text-[#d9f6e8] transition hover:border-[#2bd598]/60 hover:bg-[#093021] focus:outline-none focus:ring-2 focus:ring-[#2bd598]/60"
                title={bn ? 'অপারেটর ইনবক্স' : 'Operator Notifications Inbox'}
                aria-label={bn ? 'নোটিফিকেশন ইনবক্স খুলুন' : 'Open Notifications Inbox'}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ef4444] px-1 text-[10px] font-extrabold text-white shadow-sm">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            {/* 3-Bar Hamburger Menu Popover (System Connected + Role Logout) */}
            <div className="relative" ref={menuContainerRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label={bn ? 'সিস্টেম মেনু' : 'System menu'}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition focus:outline-none focus:ring-2 focus:ring-[#2bd598]/60 ${
                  menuOpen
                    ? 'border-[#2bd598]/70 bg-[#0b3827] text-[#eafff3]'
                    : 'border-[#184c38] bg-[#062418] text-[#d9f6e8] hover:border-[#2bd598]/60 hover:bg-[#093021]'
                }`}
              >
                <Menu className="h-4 w-4" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label={bn ? 'সিস্টেম সংযোগ এবং লগআউট' : 'System status and sign out'}
                  className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-[#1a523c] bg-[#051f15]/95 backdrop-blur-xl p-2 shadow-[0_20px_50px_rgba(0,0,0,0.7)] animate-fade-in"
                >
                  {/* Real System Connectivity Status */}
                  <div
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold"
                    role="status"
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        backendConnected
                          ? 'bg-[#10b981] shadow-[0_0_8px_rgba(16,185,129,0.75)]'
                          : 'bg-[#ef4444] shadow-[0_0_8px_rgba(239,68,68,0.75)]'
                      }`}
                    />
                    <span className={backendConnected ? 'text-[#eafff3]' : 'text-[#fca5a5]'}>
                      {backendConnected
                        ? bn
                          ? 'সিস্টেম সংযুক্ত'
                          : 'System connected'
                        : bn
                        ? 'সিস্টেম সংযোগ নেই'
                        : 'System unavailable'}
                    </span>
                  </div>

                  <div className="my-1 border-t border-[#123d2c]" />

                  {/* Role Logout */}
                  {user && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void logout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#cfe6d8] transition hover:bg-[#0c3626] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#2bd598]/50"
                    >
                      <LogOut className="h-4 w-4 text-[#97baa8]" />
                      <span>
                        {bn ? `${roleDisplayName} থেকে লগআউট` : `Logout from ${roleDisplayName}`}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {canReceiveNotifications && (
        <OperatorNotificationDrawer
          isOpen={showDrawer}
          onClose={() => {
            setShowDrawer(false);
            void fetchUnread();
          }}
          onRefreshNeeded={() => {
            void fetchUnread();
            onSync();
          }}
        />
      )}

      {showCopilot && (
        <Suspense fallback={null}>
          <AICopilotDrawer
            isOpen={showCopilot}
            onClose={() => setShowCopilot(false)}
            onNavigateTab={onNavigateTab}
            initialPrompt={queuedPrompt}
            onConsumeInitialPrompt={consumeInitialPrompt}
          />
        </Suspense>
      )}
    </>
  );
}
