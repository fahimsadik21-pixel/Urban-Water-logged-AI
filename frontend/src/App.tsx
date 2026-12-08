import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cpu, Loader2, TriangleAlert } from 'lucide-react';
import { Sidebar, type MainTabType } from './components/Sidebar';
import { GovernmentHeader } from './components/GovernmentHeader';
import { GovernmentOverview } from './components/GovernmentOverview';
import { AuthPortal } from './components/AuthPortal';
import { SimulationActiveBanner } from './components/SimulationActiveBanner';
import { VideoDemoTourDock } from './components/VideoDemoTourDock';
import { SimulationDemoModal } from './components/SimulationDemoModal';
import { useAuth } from './contexts/AuthContext';
import { useLanguage } from './contexts/LanguageContext';
import { apiFetch } from './lib/api';
import type {
  DrainChannel,
  HotspotFeature,
  IncidentRecord,
  InfrastructureFeature,
  MapLayersResponse,
  SimulationMapProjection,
  UserRole,
} from './types';

// Lazy-load heavy route modules to keep initial bundle & login load ultra-fast
const LiveOperationsView = lazy(() =>
  import('./components/LiveOperationsView').then((m) => ({ default: m.LiveOperationsView }))
);
const IncidentIntelligenceView = lazy(() =>
  import('./components/IncidentIntelligenceView').then((m) => ({ default: m.IncidentIntelligenceView }))
);
const PriorityQueueView = lazy(() =>
  import('./components/PriorityQueueView').then((m) => ({ default: m.PriorityQueueView }))
);
const PumpConsole = lazy(() =>
  import('./components/PumpConsole').then((m) => ({ default: m.PumpConsole }))
);
const IoTCameraFleetView = lazy(() =>
  import('./components/IoTCameraFleetView').then((m) => ({ default: m.IoTCameraFleetView }))
);
const PublicPortalContainer = lazy(() =>
  import('./components/PublicPortalContainer').then((m) => ({ default: m.PublicPortalContainer }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const LiveDocsModule = lazy(() =>
  import('./components/LiveDocsModule').then((m) => ({ default: m.LiveDocsModule }))
);

const roleNavigation: Record<UserRole, MainTabType[]> = {
  civic: ['overview', 'public_sim'],
  analyst: ['overview', 'operations', 'intelligence', 'priority', 'fleet', 'public_sim'],
  operator: ['overview', 'operations', 'intelligence', 'priority', 'pumps', 'fleet', 'public_sim'],
  admin: ['overview', 'operations', 'intelligence', 'priority', 'pumps', 'fleet', 'public_sim', 'settings', 'admin'],
};

function ModuleFallback() {
  return (
    <div className="flex h-full min-h-[260px] w-full items-center justify-center bg-[#02140d] text-xs font-semibold text-[#97baa8]">
      <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2bd598]" />
      Loading workspace module…
    </div>
  );
}

export default function App() {
  const { user, loading: authLoading } = useAuth();
  const { lang, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<MainTabType>('overview');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isDocsRoute, setIsDocsRoute] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname === '/docs' || window.location.hash === '#docs';
    }
    return false;
  });

  useEffect(() => {
    const handleRouteChange = () => {
      if (typeof window !== 'undefined') {
        const isDocs = window.location.pathname === '/docs' || window.location.hash === '#docs';
        setIsDocsRoute(isDocs);
      }
    };
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, []);

  // Reset sidebar & active tab cleanly on user login / role change
  useEffect(() => {
    setActiveTab('overview');
    setIsSidebarOpen(false);
  }, [user?.id, user?.role]);

  const [backendConnected, setBackendConnected] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);
  const [hotspots, setHotspots] = useState<HotspotFeature[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem('uwai_map_layers') : null;
      return raw ? JSON.parse(raw).hotspots?.features ?? [] : [];
    } catch {
      return [];
    }
  });
  const [infrastructure, setInfrastructure] = useState<InfrastructureFeature[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem('uwai_map_layers') : null;
      return raw ? JSON.parse(raw).critical_infrastructure?.features ?? [] : [];
    } catch {
      return [];
    }
  });
  const [drains, setDrains] = useState<DrainChannel[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem('uwai_map_layers') : null;
      return raw ? JSON.parse(raw).drains ?? [] : [];
    } catch {
      return [];
    }
  });
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotFeature | null>(null);
  const [incidents, setIncidents] = useState<IncidentRecord[]>(() => {
    try {
      if (typeof window !== 'undefined') {
        const cached = sessionStorage.getItem('uwai_incidents');
        if (cached) return JSON.parse(cached);
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [syncCadence, setSyncCadence] = useState(45);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState('—');
  const healthFailuresRef = useRef<number>(0);
  const syncingRef = useRef<boolean>(false);

  // Simulation Demo Sandbox & Video Tour State
  const [isSimulationModalOpen, setIsSimulationModalOpen] = useState(false);
  const [isVideoTourOpen, setIsVideoTourOpen] = useState(false);
  const [activeSimulationRun, setActiveSimulationRun] = useState<any>(null);
  const [simulationProjection, setSimulationProjection] = useState<SimulationMapProjection | null>(null);

  const allowedTabs: MainTabType[] = useMemo(() => {
    if (isVideoTourOpen || activeSimulationRun) {
      return ['overview', 'operations', 'intelligence', 'priority', 'pumps', 'fleet', 'public_sim', 'admin', 'settings'];
    }
    return user ? roleNavigation[user.role] : ['overview'];
  }, [isVideoTourOpen, activeSimulationRun, user]);

  const fetchSimulationProjection = useCallback(async (demoRunId: string) => {
    try {
      const proj = await apiFetch<SimulationMapProjection>(`/api/v1/simulation/runs/${demoRunId}/map-projection`);
      setSimulationProjection(proj);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (activeSimulationRun) {
      void fetchSimulationProjection(activeSimulationRun.demo_run_id);
    } else {
      setSimulationProjection(null);
    }
  }, [activeSimulationRun, fetchSimulationProjection]);

  const handleNextSimulationStep = useCallback(async () => {
    if (!activeSimulationRun) return;
    try {
      const res = await apiFetch<any>(`/api/v1/simulation/runs/${activeSimulationRun.demo_run_id}/next-step`, {
        method: 'POST',
      });
      setActiveSimulationRun(res);
      void fetchSimulationProjection(activeSimulationRun.demo_run_id);
    } catch {
      // ignore
    }
  }, [activeSimulationRun, fetchSimulationProjection]);

  const handleResetSimulation = useCallback(async () => {
    if (!activeSimulationRun) return;
    try {
      const res = await apiFetch<any>(`/api/v1/simulation/runs/${activeSimulationRun.demo_run_id}/reset`, {
        method: 'POST',
      });
      setActiveSimulationRun(res);
      void fetchSimulationProjection(activeSimulationRun.demo_run_id);
    } catch {
      // ignore
    }
  }, [activeSimulationRun, fetchSimulationProjection]);

  const handleSelectSimulationPersona = useCallback(
    async (persona: string) => {
      if (!activeSimulationRun) return;
      try {
        const res = await apiFetch<any>(`/api/v1/simulation/runs/${activeSimulationRun.demo_run_id}/select-persona`, {
          method: 'POST',
          body: JSON.stringify({ persona }),
        });
        setActiveSimulationRun(res);
        void fetchSimulationProjection(activeSimulationRun.demo_run_id);
      } catch {
        // ignore
      }
    },
    [activeSimulationRun, fetchSimulationProjection]
  );

  const checkHealth = useCallback(async () => {
    try {
      await apiFetch<{ status: string }>('/health');
      healthFailuresRef.current = 0;
      setBackendConnected(true);
      return true;
    } catch {
      healthFailuresRef.current += 1;
      if (healthFailuresRef.current >= 3) {
        setBackendConnected(false);
      }
      return false;
    }
  }, []);

  const fetchMapLayers = useCallback(async () => {
    try {
      const data = await apiFetch<MapLayersResponse>('/api/v1/map/layers');
      if (data?.hotspots?.features) {
        setHotspots(data.hotspots.features);
        setInfrastructure(data.critical_infrastructure?.features ?? []);
        setDrains(data.drains ?? []);
        setMapError(null);
        healthFailuresRef.current = 0;
        setBackendConnected(true);
        try {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('uwai_map_layers', JSON.stringify(data));
          }
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.warn('fetchMapLayers failed:', err);
      setHotspots((prev) => {
        if (prev.length === 0) {
          setMapError(
            lang === 'bn'
              ? 'মানচিত্রের তথ্য এখন পাওয়া যাচ্ছে না। কিছুক্ষণ পর আবার হালনাগাদ করুন।'
              : 'Map data is temporarily unavailable. Please refresh in a moment.'
          );
        }
        return prev;
      });
    }
  }, [lang]);

  const fetchIncidents = useCallback(async () => {
    if (!user || user.role === 'civic') return;
    try {
      const data = await apiFetch<IncidentRecord[]>('/api/v1/incidents/');
      setIncidents(data ?? []);
      healthFailuresRef.current = 0;
      setBackendConnected(true);
      try {
        if (typeof window !== 'undefined' && data?.length) {
          sessionStorage.setItem('uwai_incidents', JSON.stringify(data));
        }
      } catch {
        // ignore
      }
    } catch {
      // keep last known incidents
    }
  }, [user]);

  const handleManualSync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setIsSyncing(true);
    try {
      await Promise.all([checkHealth(), fetchMapLayers(), fetchIncidents()]);
      setLastSyncedTime(
        new Date().toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
      );
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [checkHealth, fetchIncidents, fetchMapLayers, lang]);

  useEffect(() => {
    if (!user) return;
    if (!allowedTabs.includes(activeTab)) setActiveTab('overview');
    void handleManualSync();
    const interval = window.setInterval(() => void handleManualSync(), syncCadence * 1000);
    return () => window.clearInterval(interval);
  }, [activeTab, allowedTabs, handleManualSync, syncCadence, user]);

  useEffect(() => {
    if (!user || hotspots.length > 0) return;
    const retryTimer = window.setTimeout(() => {
      void handleManualSync();
    }, 2000);
    return () => window.clearTimeout(retryTimer);
  }, [user, hotspots.length, handleManualSync]);

  useEffect(() => {
    const onStateChanged = () => {
      try {
        sessionStorage.removeItem('uwai_map_layers');
        sessionStorage.removeItem('uwai_incidents');
      } catch {
        // ignore storage errors
      }
      void handleManualSync();
    };
    window.addEventListener('uwai:state-changed', onStateChanged);
    return () => window.removeEventListener('uwai:state-changed', onStateChanged);
  }, [handleManualSync]);

  const effectiveHotspots = useMemo(() => {
    if (!simulationProjection || !activeSimulationRun) return hotspots;
    return hotspots.map((h) => {
      if (h.properties.location_id === simulationProjection.location_id) {
        return {
          ...h,
          properties: {
            ...h.properties,
            current_severity: simulationProjection.current_severity,
            current_depth_cm: simulationProjection.current_depth_cm,
            priority_class: (simulationProjection.priority_class as any) || h.properties.priority_class,
            road_passability: simulationProjection.road_passability,
            debris_status: simulationProjection.debris_status,
            pump_status: simulationProjection.pump_status,
            has_incident: simulationProjection.current_severity !== 'Normal',
            simulation_mode: true,
            demo_run_id: simulationProjection.demo_run_id,
          },
        };
      }
      return h;
    });
  }, [hotspots, simulationProjection, activeSimulationRun]);

  const effectiveIncidents = useMemo(() => {
    if (!simulationProjection || !activeSimulationRun) return incidents;
    if (simulationProjection.current_severity === 'Severe' || simulationProjection.current_severity === 'Waterlogged') {
      const existingSim = incidents.find((inc) => inc.location_id === simulationProjection.location_id);
      const simIncident: IncidentRecord = {
        incident_id: `SIM_INC_${simulationProjection.demo_run_id.slice(-6)}`,
        location_id: simulationProjection.location_id,
        zone_name: simulationProjection.zone_name,
        latitude: existingSim?.latitude || 23.7575,
        longitude: existingSim?.longitude || 90.39,
        max_water_depth_cm: simulationProjection.current_depth_cm,
        max_severity: simulationProjection.current_severity,
        priority_class: (simulationProjection.priority_class as any) || 'P1',
        priority_score: 94.5,
        road_passability: simulationProjection.road_passability,
        debris_observed: simulationProjection.debris_status !== 'Clear',
        pump_required: true,
        pump_available: true,
        infrastructure_id: existingSim?.infrastructure_id || null,
        infrastructure_name: existingSim?.infrastructure_name || 'Tejgaon / Farmgate Arterial Transit',
        infrastructure_type: existingSim?.infrastructure_type || 'emergency_corridor',
        lifecycle_state: simulationProjection.current_state,
        verification_method: 'Multi-Source Corroborated (Sim)',
        urgent_verification_needed: false,
        start_timestamp: new Date().toISOString(),
        end_timestamp: new Date().toISOString(),
      };
      return [simIncident, ...incidents.filter((i) => i.location_id !== simulationProjection.location_id)];
    } else {
      return incidents.filter((i) => i.location_id !== simulationProjection.location_id);
    }
  }, [incidents, simulationProjection, activeSimulationRun]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#02140d] text-sm font-semibold text-[#eafff3]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#2bd598]" />
        {lang === 'bn' ? 'নিরাপদ সেশন পুনরুদ্ধার হচ্ছে…' : 'Restoring secure session…'}
      </div>
    );
  }

  if (isDocsRoute) {
    return (
      <Suspense fallback={<ModuleFallback />}>
        <LiveDocsModule
          onBackToApp={() => {
            setIsDocsRoute(false);
            setActiveTab('overview');
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/');
            }
          }}
        />
      </Suspense>
    );
  }

  if (!user) {
    return (
      <AuthPortal
        onOpenDocs={() => {
          setIsDocsRoute(true);
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/docs');
          }
        }}
      />
    );
  }

  const handleRoleServiceClick = () => {
    if (user.role === 'civic') {
      setIsSidebarOpen(false);
      setActiveTab('public_sim');
      return;
    }
    setIsSidebarOpen((prev) => !prev);
  };

  return (
    <div className="flex h-screen min-w-0 flex-col bg-[#02140d] text-[#eafff3]">
      <GovernmentHeader
        backendConnected={backendConnected}
        isSyncing={isSyncing}
        lastSyncedTime={lastSyncedTime}
        onSync={() => void handleManualSync()}
        onGoOverview={() => setActiveTab('overview')}
        onNavigateTab={(tab) => setActiveTab(tab)}
        activeTab={activeTab}
      />

      {activeSimulationRun && (
        <SimulationActiveBanner
          activeRun={activeSimulationRun}
          onOpenModal={() => setIsSimulationModalOpen(true)}
          onNextStep={() => void handleNextSimulationStep()}
          onReset={() => void handleResetSimulation()}
          onExitDemo={() => {
            setActiveSimulationRun(null);
            setIsVideoTourOpen(false);
          }}
          onSelectPersona={(p) => void handleSelectSimulationPersona(p)}
        />
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          isOpen={isSidebarOpen}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            if (allowedTabs.includes(tab)) {
              setActiveTab(tab);
            }
          }}
          activeIncidentsCount={effectiveIncidents.length}
          allowedTabs={allowedTabs}
          user={user}
        />

        <main className="min-w-0 flex-1 overflow-y-auto bg-[radial-gradient(900px_500px_at_85%_-10%,rgba(43,213,152,0.06),transparent_60%),#02140d]">
          {mapError && (
            <div
              role="alert"
              className="mx-4 mt-4 flex items-center gap-2 rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/10 px-4 py-3 text-xs font-medium text-[#fecaca]"
            >
              <TriangleAlert className="h-4 w-4 shrink-0 text-[#ef4444]" />
              <span>{mapError}</span>
            </div>
          )}

          {activeTab === 'overview' && (
            <GovernmentOverview
              role={user.role}
              hotspots={effectiveHotspots}
              incidents={effectiveIncidents}
              isSidebarOpen={isSidebarOpen}
              onRoleServiceClick={handleRoleServiceClick}
            />
          )}

          <Suspense fallback={<ModuleFallback />}>
            {activeTab === 'operations' && allowedTabs.includes('operations') && (
              <LiveOperationsView
                hotspots={effectiveHotspots}
                infrastructure={infrastructure}
                drains={drains}
                incidents={effectiveIncidents}
                onSelectHotspot={setSelectedHotspot}
                selectedHotspotId={selectedHotspot?.properties.location_id}
                onNavigateToIntelligence={() => setActiveTab('intelligence')}
              />
            )}
            {activeTab === 'intelligence' && allowedTabs.includes('intelligence') && (
              <IncidentIntelligenceView
                incidents={effectiveIncidents}
                hotspots={effectiveHotspots}
                selectedLocationId={selectedHotspot?.properties.location_id}
                onSelectLocation={(locationId) =>
                  setSelectedHotspot(effectiveHotspots.find((item) => item.properties.location_id === locationId) ?? null)
                }
              />
            )}
            {activeTab === 'priority' && allowedTabs.includes('priority') && (
              <PriorityQueueView
                incidents={effectiveIncidents}
                onSelectIncident={(incident) =>
                  setSelectedHotspot(
                    effectiveHotspots.find((item) => item.properties.location_id === incident.location_id) ?? null
                  )
                }
                onRefresh={fetchIncidents}
              />
            )}
            {activeTab === 'pumps' && allowedTabs.includes('pumps') && <PumpConsole />}
            {activeTab === 'fleet' && allowedTabs.includes('fleet') && <IoTCameraFleetView />}
            {activeTab === 'public_sim' && allowedTabs.includes('public_sim') && (
              <PublicPortalContainer
                role={user.role}
                onBackToOverview={user.role === 'civic' ? () => setActiveTab('overview') : undefined}
              />
            )}
            {activeTab === 'admin' && allowedTabs.includes('admin') && <AdminPanel />}
            {activeTab === 'settings' && allowedTabs.includes('settings') && <SettingsView />}
          </Suspense>
        </main>
      </div>

      {/* Footer matching screenshot — clean sync status, locations count, simulation disclosure, auto-sync */}
      <footer className="flex min-h-9 shrink-0 items-center justify-between gap-3 border-t border-[#12392a] bg-[#031810] px-4 text-[11px] text-[#8db29f] sm:px-6">
        <span className="flex items-center gap-1.5 font-semibold text-[#d9f6e8]">
          <span
            className={`h-2 w-2 rounded-full ${
              backendConnected ? 'bg-[#10b981] animate-gentle-pulse' : 'bg-[#ef4444]'
            }`}
          />
          {backendConnected
            ? lang === 'bn'
              ? 'তথ্য সিঙ্ক সক্রিয়'
              : 'Data sync active'
            : lang === 'bn'
            ? 'অফলাইন তথ্য দেখানো হচ্ছে'
            : 'Showing offline data'}
        </span>
        <span className="hidden sm:inline tabular-nums">
          {lang === 'bn' ? `পর্যবেক্ষণাধীন এলাকা: ${hotspots.length}` : `Monitored locations: ${hotspots.length}`}
        </span>
        <span className="hidden md:flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-[#2bd598]" />
          {t('footer.disclaimer')}
        </span>
        <div className="flex items-center gap-1">
          <span className="text-[#8db29f]">{lang === 'bn' ? 'স্বয়ংক্রিয় সিঙ্ক:' : 'Auto-sync:'}</span>
          {[15, 30, 60].map((seconds) => (
            <button
              key={seconds}
              type="button"
              onClick={() => setSyncCadence(seconds)}
              className={`rounded-md px-1.5 py-0.5 font-bold tabular-nums transition ${
                syncCadence === seconds
                  ? 'bg-[#0b3b29] text-[#2bd598] border border-[#2bd598]/40'
                  : 'text-[#8db29f] hover:text-[#eafff3] hover:bg-[#082c1e]'
              }`}
            >
              {seconds}s
            </button>
          ))}
        </div>
      </footer>

      <SimulationDemoModal
        isOpen={isSimulationModalOpen}
        onClose={() => setIsSimulationModalOpen(false)}
        activeRun={activeSimulationRun}
        onRunUpdated={(updated) => {
          setActiveSimulationRun(updated);
          void fetchSimulationProjection(updated.demo_run_id);
        }}
      />

      {isVideoTourOpen && (
        <VideoDemoTourDock
          isOpen={isVideoTourOpen}
          onClose={() => setIsVideoTourOpen(false)}
          activeRun={activeSimulationRun}
          onRunUpdated={(updated) => {
            setActiveSimulationRun(updated);
            void fetchSimulationProjection(updated.demo_run_id);
          }}
          onNavigateTab={(tab) => setActiveTab(tab as MainTabType)}
          onOpenFullModal={() => setIsSimulationModalOpen(true)}
        />
      )}
    </div>
  );
}
