import { useState } from 'react';
import { ArrowLeft, Compass, FileText, Lock, Zap } from 'lucide-react';
import type { UserRole } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { AuditLedgerVerifier } from './AuditLedgerVerifier';
import { CitizenReportingPortal } from './CitizenReportingPortal';
import { HackathonSimulationCenter } from './HackathonSimulationCenter';
import { PublicRoadStatus } from './PublicRoadStatus';

type PortalTab = 'reporting' | 'roads' | 'scenarios' | 'audit';

// Scenarios is strictly accessible ONLY to operator and admin workspaces
const roleTabs: Record<UserRole, PortalTab[]> = {
  civic: ['reporting', 'roads'],
  analyst: ['roads', 'audit'],
  operator: ['reporting', 'roads', 'scenarios', 'audit'],
  admin: ['reporting', 'roads', 'scenarios', 'audit'],
};

const tabMeta: Record<PortalTab, { label: string; labelBn: string; icon: typeof FileText }> = {
  reporting: { label: 'Waterlogging report', labelBn: 'জলাবদ্ধতার রিপোর্ট', icon: FileText },
  roads: { label: 'Road advisories', labelBn: 'সড়ক চলাচল নির্দেশিকা', icon: Compass },
  scenarios: { label: 'Simulation scenarios', labelBn: 'সিমুলেশন সিনারিও', icon: Zap },
  audit: { label: 'Audit verification', labelBn: 'অডিট যাচাই', icon: Lock },
};

interface PublicPortalContainerProps {
  role: UserRole;
  onBackToOverview?: () => void;
}

export function PublicPortalContainer({ role, onBackToOverview }: PublicPortalContainerProps) {
  const { lang } = useLanguage();
  const bn = lang === 'bn';
  const tabs = roleTabs[role];
  const [subTab, setSubTab] = useState<PortalTab>(tabs[0]);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#02140d] text-[#eafff3] animate-fade-in">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#12392a] bg-[#041d14] px-3 py-2 sm:px-5 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {onBackToOverview && (
            <button
              type="button"
              onClick={onBackToOverview}
              className="mr-1 flex shrink-0 items-center gap-1.5 rounded-lg border border-[#194c38] bg-[#06261a] px-3 py-2 text-xs font-semibold text-[#cfe6d8] transition hover:border-[#2bd598]/60 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#2bd598]" />
              <span>{bn ? 'ড্যাশবোর্ড' : 'Overview'}</span>
            </button>
          )}
          {tabs.map((tab) => {
            const metadata = tabMeta[tab];
            const Icon = metadata.icon;
            const displayLabel = bn ? metadata.labelBn : metadata.label;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setSubTab(tab)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  subTab === tab
                    ? 'border border-[#2bd598]/45 bg-[#093827] text-[#eafff3] shadow-sm'
                    : 'text-[#8db29f] hover:bg-[#07281c] hover:text-[#eafff3]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${subTab === tab ? 'text-[#2bd598]' : ''}`} /> {displayLabel}
              </button>
            );
          })}
        </div>
        <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-[#84b39d] sm:inline">
          {role} workspace
        </span>
      </div>

      <div className="flex-1 overflow-hidden">
        {subTab === 'reporting' && <CitizenReportingPortal showOperationsFeed={role === 'operator' || role === 'admin'} />}
        {subTab === 'roads' && <PublicRoadStatus />}
        {subTab === 'scenarios' && <HackathonSimulationCenter />}
        {subTab === 'audit' && <AuditLedgerVerifier />}
      </div>
    </div>
  );
}
