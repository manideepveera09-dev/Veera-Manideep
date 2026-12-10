import {
  LayoutDashboard,
  SearchX,
  PackageCheck,
  Sparkles,
  ShieldCheck,
  Truck,
  UserCircle2,
  X,
} from 'lucide-react';
import { AgentActivityEntry, AgentName } from '../types/findit';

export type WorkspaceView =
  | 'overview'
  | 'lost'
  | 'found'
  | 'matches'
  | 'recovery'
  | 'admin'
  | 'account';

interface SidebarNavProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: {
    lost: number;
    found: number;
    matches: number;
    recoveries: number;
    adminPending: number;
  };
  activeAgent: AgentName | null;
  latestTraces: AgentActivityEntry[];
  userLabel: string;
  isCloudAuth: boolean;
  isAdmin: boolean;
}

export function SidebarNav({
  activeView,
  onSelectView,
  mobileOpen,
  onCloseMobile,
  counts,
  activeAgent,
  latestTraces,
  userLabel,
  isCloudAuth,
  isAdmin,
}: SidebarNavProps) {
  const navItems: Array<{
    id: WorkspaceView;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'lost', label: 'Lost Items', icon: SearchX, count: counts.lost },
    { id: 'found', label: 'Found Items', icon: PackageCheck, count: counts.found },
    { id: 'matches', label: 'AI Match Lab', icon: Sparkles, count: counts.matches },
    { id: 'recovery', label: 'Recovery Tracker', icon: Truck, count: counts.recoveries },
    { id: 'admin', label: 'Admin Console', icon: ShieldCheck, count: counts.adminPending },
    { id: 'account', label: 'Account & Profile', icon: UserCircle2 },
  ];

  const renderContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('overview');
            onCloseMobile();
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          FINDIT AI
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Primary workspace navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                isActive
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`font-mono-tabular text-xs ml-2 ${
                    isActive ? 'text-blue-700 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-200 px-2">
          <p className="text-xs font-semibold text-slate-500 mb-2">AI Agent Activity</p>
          <div className="space-y-2 text-xs">
            {activeAgent ? (
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900">
                <p className="font-semibold">{activeAgent}</p>
                <p className="text-blue-700 mt-0.5">Processing request...</p>
              </div>
            ) : latestTraces.length > 0 ? (
              latestTraces.slice(0, 2).map((trace) => (
                <div key={trace.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 truncate">{trace.agent}</span>
                    {trace.latencyMs && (
                      <span className="font-mono-tabular text-slate-400 shrink-0">
                        {trace.latencyMs}ms
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 mt-1 line-clamp-2 leading-relaxed">{trace.summary}</p>
                </div>
              ))
            ) : (
              <p className="text-slate-500 leading-relaxed">
                All 6 agents ready. Report an item or run a match to inspect live traces.
              </p>
            )}
          </div>
        </div>
      </nav>

      <div className="p-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('account');
            onCloseMobile();
          }}
          className="w-full text-left p-2.5 rounded-lg hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <p className="text-sm font-semibold text-slate-900 truncate">{userLabel}</p>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            {isCloudAuth ? 'Cloud Sync' : 'Demo Sandbox'} · {isAdmin ? 'Admin' : 'Member'}
          </p>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-60 shrink-0 h-screen sticky top-0">{renderContent()}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{renderContent()}</aside>
        </div>
      )}
    </>
  );
}
