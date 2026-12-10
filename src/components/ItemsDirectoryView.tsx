import { useMemo, useState } from 'react';
import { Lock, Plus, Search, Sparkles } from 'lucide-react';
import { ITEM_CATEGORIES, ItemCategory, ItemType, PublicItem } from '../types/findit';
import { ItemImage } from './ItemImage';

interface ItemsDirectoryViewProps {
  mode: ItemType;
  items: PublicItem[];
  loading: boolean;
  isMatching: boolean;
  onOpenReportModal: (type: ItemType) => void;
  onRunMatchingForItem: (item: PublicItem) => void;
  onStartClaimForItem: (item: PublicItem) => void;
}

export function ItemsDirectoryView({
  mode,
  items,
  loading,
  isMatching,
  onOpenReportModal,
  onRunMatchingForItem,
  onStartClaimForItem,
}: ItemsDirectoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ItemCategory>('All');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => item.type === mode)
      .filter((item) => (categoryFilter === 'All' ? true : item.category === categoryFilter))
      .filter((item) => (statusFilter === 'all' ? true : item.status === statusFilter))
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.publicDescription.toLowerCase().includes(q) ||
          item.locationArea.toLowerCase().includes(q) ||
          (item.aiTags || []).some((tag) => tag.toLowerCase().includes(q))
        );
      });
  }, [items, mode, categoryFilter, statusFilter, searchQuery]);

  const selectedItem = filtered.find((i) => i.id === selectedItemId) || filtered[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {mode === 'lost' ? 'Lost Item Reports' : 'Found Item Registry'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {mode === 'lost'
              ? 'Publicly visible summaries only. Private identifying answers remain isolated.'
              : 'Items logged by finders and campus desks. Owners must verify private details to claim.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenReportModal(mode)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Report {mode === 'lost' ? 'Lost' : 'Found'} Item
        </button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${mode} items by title, location, brand, or AI tag...`}
            aria-label={`Search ${mode} items`}
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="matched">Matched</option>
          <option value="verifying">Verifying</option>
          <option value="recovered">Recovered</option>
        </select>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(['All', ...ITEM_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === cat
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 animate-pulse">
              <div className="h-40 bg-slate-200 rounded-lg" />
              <div className="h-4 bg-slate-200 rounded w-3/4" />
              <div className="h-3 bg-slate-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">
            No {mode} items match your filters
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Try clearing your search filter or submit a new {mode} item report for AI indexing.
          </p>
          <button
            type="button"
            onClick={() => onOpenReportModal(mode)}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
          >
            Report {mode === 'lost' ? 'Lost' : 'Found'} Item
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Item List */}
          <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <article
                  key={item.id}
                  className={`bg-white border rounded-xl overflow-hidden transition-colors flex flex-col justify-between ${
                    isSelected ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <ItemImage
                      src={item.imageUrl}
                      alt={item.title}
                      category={item.category}
                      className="w-full h-44 border-b border-slate-200"
                    />
                    <div className="p-4 space-y-2">
                      <p className="text-xs text-slate-500 truncate">
                        {item.category} · {item.locationArea} · {item.status}
                      </p>
                      <h3 className="font-display text-base font-semibold text-slate-900 line-clamp-1">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {item.publicDescription}
                      </p>
                      {item.aiTags && item.aiTags.length > 0 && (
                        <p className="text-xs text-slate-500 truncate pt-1">
                          Vision tags: {item.aiTags.slice(0, 4).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 truncate">
                      {new Date(item.occurredAt).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedItemId(item.id)}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                    >
                      Inspect Details
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Detail Inspector */}
          {selectedItem && (
            <aside className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 sticky top-20">
              <ItemImage
                src={selectedItem.imageUrl}
                alt={selectedItem.title}
                category={selectedItem.category}
                className="w-full h-48 rounded-lg border border-slate-200"
              />
              <div>
                <p className="text-xs text-slate-500">
                  {selectedItem.type === 'lost' ? 'Lost Report' : 'Found Item'} · {selectedItem.category} ·{' '}
                  {selectedItem.status}
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
                  {selectedItem.title}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedItem.locationArea} · Reported by {selectedItem.reporterDisplayName}
                </p>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {selectedItem.publicDescription}
              </p>

              {selectedItem.aiSummary && (
                <div className="pt-3 border-t border-slate-100 space-y-1">
                  <p className="text-xs font-semibold text-slate-800">AI Vision &amp; Intake Summary</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{selectedItem.aiSummary}</p>
                  <p className="text-xs text-slate-500">
                    Brand: {selectedItem.aiBrand || 'Unbranded'} · Colors:{' '}
                    {(selectedItem.aiColors || []).join(', ') || 'Not specified'}
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  Verification Prompts (Answers Isolated)
                </p>
                <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                  {(selectedItem.verificationQuestions || []).map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={isMatching}
                  onClick={() => onRunMatchingForItem(selectedItem)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  {isMatching ? 'Running Matching Agent...' : 'Find AI Matches'}
                </button>
                {selectedItem.type === 'found' && selectedItem.status !== 'recovered' && (
                  <button
                    type="button"
                    onClick={() => onStartClaimForItem(selectedItem)}
                    className="w-full px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    Claim &amp; Verify Ownership
                  </button>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
