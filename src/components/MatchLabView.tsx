import { useState } from 'react';
import { RefreshCw, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { ItemMatch, PublicItem } from '../types/findit';
import { ItemImage } from './ItemImage';

interface MatchLabViewProps {
  items: PublicItem[];
  matches: ItemMatch[];
  isMatching: boolean;
  onScanMatchesForItem: (item: PublicItem) => void;
  onOpenVerifyModal: (match: ItemMatch) => void;
  onDismissMatch: (matchId: string) => void;
}

export function MatchLabView({
  items,
  matches,
  isMatching,
  onScanMatchesForItem,
  onOpenVerifyModal,
  onDismissMatch,
}: MatchLabViewProps) {
  const [selectedItemId, setSelectedItemId] = useState<string>(
    items.find((i) => i.status !== 'recovered')?.id || items[0]?.id || ''
  );

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const activeItems = items.filter((i) => i.status !== 'recovered');
  const selectedScanItem = itemMap.get(selectedItemId) || activeItems[0];

  const ScoreBar = ({ label, value }: { label: string; value: number }) => (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600 font-medium">{label}</span>
        <span className="font-mono-tabular font-semibold text-slate-900">{value}%</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            value >= 80 ? 'bg-blue-700' : value >= 55 ? 'bg-amber-600' : 'bg-slate-400'
          }`}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">AI Match Lab</h1>
          <p className="text-sm text-slate-600 mt-1">
            Transparent 4-factor confidence scoring across visual similarity, semantic description, location proximity, and timestamp alignment.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            value={selectedScanItem?.id || ''}
            onChange={(e) => setSelectedItemId(e.target.value)}
            aria-label="Select item to scan for matches"
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 max-w-xs"
          >
            {activeItems.map((item) => (
              <option key={item.id} value={item.id}>
                [{item.type.toUpperCase()}] {item.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedScanItem || isMatching}
            onClick={() => selectedScanItem && onScanMatchesForItem(selectedScanItem)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {isMatching ? 'Matching...' : 'Scan Candidates'}
          </button>
        </div>
      </div>

      {matches.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">No matches recorded yet</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Select a Lost or Found item above and run the Matching Agent to compare photos, descriptions, zones, and timestamps.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {matches.map((match) => {
            const lost = itemMap.get(match.lostItemId);
            const found = itemMap.get(match.foundItemId);
            if (!lost || !found) return null;

            return (
              <article
                key={match.id}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">
                      Match ID: <span className="font-mono-tabular">{match.id}</span> · Status:{' '}
                      {match.status.replace(/_/g, ' ')}
                    </p>
                    <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
                      {lost.title}
                    </h2>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono-tabular text-2xl font-bold text-blue-700">
                        {match.overallScore}%
                      </p>
                      <p className="text-xs text-slate-500">Weighted Confidence</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Side-by-side items */}
                  <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <ItemImage
                        src={lost.imageUrl}
                        alt={lost.title}
                        category={lost.category}
                        className="w-full h-40 rounded-lg border border-slate-200"
                      />
                      <p className="text-xs font-semibold text-slate-900">
                        Lost Report · {lost.reporterDisplayName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {lost.locationArea} · {new Date(lost.occurredAt).toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {lost.publicDescription}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <ItemImage
                        src={found.imageUrl}
                        alt={found.title}
                        category={found.category}
                        className="w-full h-40 rounded-lg border border-slate-200"
                      />
                      <p className="text-xs font-semibold text-slate-900">
                        Found Report · {found.reporterDisplayName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {found.locationArea} · {new Date(found.occurredAt).toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {found.publicDescription}
                      </p>
                    </div>
                  </div>

                  {/* Transparent Factor Breakdown */}
                  <div className="space-y-3 bg-slate-50 rounded-lg p-4">
                    <h3 className="text-xs font-semibold text-slate-800">
                      Scoring Factor Breakdown
                    </h3>
                    <ScoreBar label="Visual Similarity (40%)" value={match.visualScore} />
                    <ScoreBar label="Description Semantics (35%)" value={match.descriptionScore} />
                    <ScoreBar label="Location Proximity (13%)" value={match.locationScore} />
                    <ScoreBar label="Time Alignment (12%)" value={match.timeScore} />

                    {match.factors && match.factors.length > 0 && (
                      <ul className="pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-600">
                        {match.factors.map((f, idx) => (
                          <li key={idx}>· {f}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 max-w-2xl">{match.explanation}</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isMatching}
                      onClick={() => onScanMatchesForItem(lost)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Re-Analyze
                    </button>
                    {match.status !== 'dismissed' && match.status !== 'recovered' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onDismissMatch(match.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenVerifyModal(match)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verify Ownership
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
