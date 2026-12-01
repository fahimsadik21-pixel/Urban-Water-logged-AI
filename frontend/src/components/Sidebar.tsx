import React, { useEffect } from 'react';
import {
  MapPin,
  Activity,
  ListOrdered,
  Cpu,
  Users,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { AuthUser } from '../types';
import { useLanguage } from '../contexts/LanguageContext';

export type MainTabType =
  | 'overview'
  | 'operations'
  | 'intelligence'
  | 'priority'
  | 'pumps'
  | 'fleet'
  | 'public_sim'
  | 'settings'
  | 'admin'
  | 'docs';

interface SidebarProps {
  isOpen: boolean;
  activeTab: MainTabType;
  onSelectTab: (tab: MainTabType) => void;
  activeIncidentsCount: number;
  allowedTabs: MainTabType[];
  user: AuthUser;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  activeTab,
  onSelectTab,
  activeIncidentsCount,
  allowedTabs,
  user,
}) => {
  const { t } = useLanguage();

  // Trigger resize after sidebar width transition so Leaflet maps cleanly adapt without overlap
  useEffect(() => {
    if (user.role === 'civic') return;
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [isOpen, user.role]);

  // Citizen NEVER has a left sidebar or empty gutter
  if (user.role === 'civic') {
    return null;
  }

  const navItems: {
    id: MainTabType;
    label: string;
    icon: React.ElementType;
    badge?: string | number;
    badgeColor?: string;
  }[] = [
    {
      id: 'operations',
      label: t('nav.operations'),
      icon: MapPin,
    },
    {
      id: 'intelligence',
      label: t('nav.intelligence'),
      icon: Activity,
    },
    {
      id: 'priority',
      label: t('nav.priority'),
      icon: ListOrdered,
      badge: activeIncidentsCount > 0 ? `${activeIncidentsCount}` : undefined,
      badgeColor: 'bg-[#7c9416] text-[#faffde] border border-[#a3e635]/40',
    },
    {
      id: 'pumps',
      label: t('nav.pumps'),
      icon: ShieldCheck,
    },
    {
      id: 'fleet',
      label: t('nav.fleet'),
      icon: Cpu,
    },
    {
      id: 'public_sim',
      label: t('nav.public'),
      icon: Users,
    },
    {
      id: 'settings',
      label: t('nav.settings'),
      icon: Settings,
    },
    {
      id: 'admin',
      label: t('nav.admin'),
      icon: ShieldCheck,
    },
  ];

  const visibleItems = navItems.filter((item) => allowedTabs.includes(item.id));

  return (
    <aside
      aria-label="Role navigation tray"
      aria-hidden={!isOpen}
      className={`shrink-0 overflow-hidden bg-[#031810] select-none transition-all duration-300 ease-out flex flex-col justify-between z-30 ${
        isOpen
          ? 'w-56 md:w-60 border-r border-[#12392a] opacity-100'
          : 'w-0 border-r-0 opacity-0 pointer-events-none'
      }`}
    >
      <nav className="w-56 md:w-60 p-3 space-y-1.5 pt-5">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              tabIndex={isOpen ? 0 : -1}
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#2bd598]/50 ${
                isActive
                  ? 'bg-[#093223] text-[#eafff3] border border-[#2bd598]/40 shadow-sm font-semibold'
                  : 'text-[#b7d6c6] hover:text-[#eafff3] hover:bg-[#07261a]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#2bd598]' : 'text-[#8db7a3]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge !== undefined && (
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
                    item.badgeColor || 'bg-[#0a3626] text-[#cfe6d8] border border-[#184d39]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );
};
