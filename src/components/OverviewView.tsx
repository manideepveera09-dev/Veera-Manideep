import { ArrowRight, CheckCircle2, Clock, ShieldAlert, Sparkles } from 'lucide-react';
import {
  AgentActivityEntry,
  AgentName,
  ItemMatch,
  PublicItem,
  RecoveryRecord,
  VerificationClaim,
} from '../types/findit';
import { ItemImage } from './ItemImage';
import { WorkspaceView } from './SidebarNav';

interface OverviewViewProps {
  items: PublicItem[];
  matches: ItemMatch[];
  claims: VerificationClaim[];
  recoveries: RecoveryRecord[];
  traces: AgentActivityEntry[];
  activeAgent: AgentName | null;
  onNavigate: (view: WorkspaceView) => void;
  onOpenReportModal: (defaultType?: 'lost' | 'found') => void;
  onOpenVerifyModal: (match: ItemMatch) => void;
}

const AGENT_ROLES: Array<{ name: AgentName; role: string }> = [
  { name: 'Intake Agent', role: 'Sanitizes reports, redacts accidental PII, structures metadata' },
  { name: 'Vision Agent', role: 'Extracts object identity, colors, brand cues, and wear marks' },
  { name: 'Matching Agent', role: 'Scores visual, text, location, and temporal proximity' },
  { name: 'Verification Agent', role: 'Evaluates private ownership answers without leaking secrets' },
  { name: 'Notification Agent', role: 'Dispatches privacy-safe alerts for matches and reviews' },
  { name: 'Recovery Agent', role: 'Issues handover codes and coordinates staffed desk pickup' },
];

export function OverviewView({
  items,
  matches,
  claims,
  recoveries,
  traces,
  activeAgent,
  onNavigate,
  onOpenReportModal,
  onOpenVerifyModal,
}: OverviewViewProps) {
  const lostCount = items.filter((i) => i.type === 'lost' && i.status !== 'recovered').length;
  const foundCount = items.filter((i) => i.type === 'found' && i.status !== 'recovered').length;
  const activeMatches = matches.filter((m) => m.status !== 'dismissed');
  const recoveredCount =
    recoveries.filter((r) => r.stage === 'recovered').length ||
    items.filter((i) => i.status === 'recovered').length / 2;
  const pendingAdmin = claims.filter((c) => c.status === 'needs_admin_review').length;

  const itemMap = new Map(items.map((i) => [i.id, i]));

  return (
    <div className="space-y-8">
      {/* Page Hero Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Lost &amp; Found Command Workspace
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Six cooperating Gemini agents analyze photos, score location and timestamp alignment, and enforce private ownership verification before any recovery is authorized.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onOpenReportModal('lost')}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Report Lost Item
          </button>
          <button
            type="button"
            onClick={() => onOpenReportModal('found')}
            className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Report Found Item
          </button>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('lost')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <p className="text-xs font-medium text-slate-500">Active Lost Reports</p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 mt-2">{lostCount}</p>
          <p className="text-xs text-slate-500 mt-2">Awaiting verified return</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('found')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <p className="text-xs font-medium text-slate-500">Found Item Registry</p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 mt-2">{foundCount}</p>
          <p className="text-xs text-slate-500 mt-2">Indexed with Vision Agent</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('matches')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <p className="text-xs font-medium text-slate-500">AI Match Candidates</p>
          <p className="font-mono-tabular text-3xl font-bold text-blue-700 mt-2">
            {activeMatches.length}
          </p>
          <p className="text-xs text-slate-500 mt-2">Multi-factor scored pairs</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(pendingAdmin > 0 ? 'admin' : 'recovery')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <p className="text-xs font-medium text-slate-500">
            {pendingAdmin > 0 ? 'Admin Reviews Queued' : 'Verified Recoveries'}
          </p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 mt-2">
            {pendingAdmin > 0 ? pendingAdmin : Math.round(recoveredCount)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {pendingAdmin > 0 ? 'Uncertain claims held for staff' : 'Completed handovers'}
          </p>
        </button>
      </section>

      {/* Priority AI Matches & Verification */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Priority Matches &amp; Verification Queue
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              High-confidence matches still require private ownership verification before recovery is authorized.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            Open AI Match Lab
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {activeMatches.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">No match candidates generated yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Submit a Lost or Found report, or open AI Match Lab to scan active pairs.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeMatches.slice(0, 4).map((match) => {
              const lost = itemMap.get(match.lostItemId);
              const found = itemMap.get(match.foundItemId);
              if (!lost || !found) return null;

              const statusLabel =
                match.status === 'recovered'
                  ? 'Recovered'
                  : match.status === 'admin_review'
                    ? 'Admin Review Required'
                    : match.status === 'verified'
                      ? 'Verified'
                      : 'Ready for Verification';

              return (
                <article
                  key={match.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500 truncate">
                          {lost.category} · {found.locationArea}
                        </p>
                        <h3 className="font-display text-base font-semibold text-slate-900 mt-1 truncate">
                          {lost.title}
                        </h3>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-tabular text-xl font-bold text-blue-700">
                          {match.overallScore}%
                        </p>
                        <p className="text-xs text-slate-500">Match Score</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <ItemImage
                          src={lost.imageUrl}
                          alt={lost.title}
                          category={lost.category}
                          className="w-full h-28 rounded-lg border border-slate-200"
                        />
                        <p className="text-xs text-slate-500 truncate">
                          Lost · {lost.reporterDisplayName}
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <ItemImage
                          src={found.imageUrl}
                          alt={found.title}
                          category={found.category}
                          className="w-full h-28 rounded-lg border border-slate-200"
                        />
                        <p className="text-xs text-slate-500 truncate">
                          Found · {found.reporterDisplayName}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{match.explanation}</p>

                    <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <span className="text-slate-500 block">Visual</span>
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {match.visualScore}%
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Text</span>
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {match.descriptionScore}%
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Location</span>
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {match.locationScore}%
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Time</span>
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {match.timeScore}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      {match.status === 'recovered' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      ) : match.status === 'admin_review' ? (
                        <ShieldAlert className="w-4 h-4 text-amber-700" />
                      ) : (
                        <Clock className="w-4 h-4 text-blue-700" />
                      )}
                      {statusLabel}
                    </span>
                    {match.status === 'suggested' && (
                      <button
                        type="button"
                        onClick={() => onOpenVerifyModal(match)}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                      >
                        Verify Ownership
                      </button>
                    )}
                    {match.status === 'admin_review' && (
                      <button
                        type="button"
                        onClick={() => onNavigate('admin')}
                        className="px-3.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-100 rounded-lg hover:bg-amber-200 transition-colors whitespace-nowrap shrink-0"
                      >
                        Review in Admin
                      </button>
                    )}
                    {match.status === 'recovered' && (
                      <button
                        type="button"
                        onClick={() => onNavigate('recovery')}
                        className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        View Receipt
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Multi-Agent Architecture Overview */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Cooperating AI Agent Pipeline
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Each stage runs server-side with structured outputs and explicit human verification gates.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {AGENT_ROLES.map((agent) => {
            const isRunning = activeAgent === agent.name;
            const latest = traces.find((t) => t.agent === agent.name);
            return (
              <div
                key={agent.name}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900">{agent.name}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{agent.role}</p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p
                    className={`text-xs font-medium ${
                      isRunning
                        ? 'text-blue-700'
                        : latest
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {isRunning
                      ? 'Running'
                      : latest
                        ? `Last run ${latest.latencyMs ? `· ${latest.latencyMs}ms` : ''}`
                        : 'Ready'}
                  </p>
                  {latest && (
                    <p className="text-xs text-slate-500 max-w-xs truncate mt-0.5">
                      {latest.summary}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
