import { useState } from 'react';
import { CheckCircle2, Database, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import { ItemMatch, PublicItem, VerificationClaim } from '../types/findit';

interface AdminConsoleViewProps {
  isAdmin: boolean;
  isCloudAuth: boolean;
  items: PublicItem[];
  matches: ItemMatch[];
  claims: VerificationClaim[];
  onApproveClaim: (claim: VerificationClaim, adminNote: string) => Promise<void>;
  onRejectClaim: (claim: VerificationClaim, adminNote: string) => Promise<void>;
  onRunCustodianVerify: (claim: VerificationClaim) => Promise<void>;
  onSeedSampleToCloud: () => Promise<void>;
  onResetDemoData: () => Promise<void>;
  onSwitchToDemoAdmin?: () => void;
}

export function AdminConsoleView({
  isAdmin,
  isCloudAuth,
  items,
  matches,
  claims,
  onApproveClaim,
  onRejectClaim,
  onRunCustodianVerify,
  onSeedSampleToCloud,
  onResetDemoData,
  onSwitchToDemoAdmin,
}: AdminConsoleViewProps) {
  const [notesByClaim, setNotesByClaim] = useState<Record<string, string>>({});
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const matchMap = new Map(matches.map((m) => [m.id, m]));

  const reviewQueue = claims.filter(
    (c) => c.status === 'needs_admin_review' || c.status === 'pending_ai'
  );
  const resolvedClaims = claims.filter(
    (c) => c.status === 'authorized' || c.status === 'rejected' || c.status === 'recovered'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Admin Console &amp; Manual Review
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Human-in-the-loop oversight for uncertain verification claims, manual authorization, and sample demo dataset controls.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCloudAuth ? (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onSeedSampleToCloud();
                } finally {
                  setSeeding(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Seeding...' : 'Seed Sample Cases'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onResetDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo Data
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-950 space-y-0.5">
            <p className="font-semibold">Viewer Mode — Admin Controls Locked</p>
            <p>
              {isCloudAuth
                ? 'Signed-in account does not hold Admin permissions in Firestore (/admins).'
                : 'Switch to Demo Admin Reviewer to test manual claim approvals during your hackathon demo.'}
            </p>
          </div>
          {!isCloudAuth && onSwitchToDemoAdmin && (
            <button
              type="button"
              onClick={onSwitchToDemoAdmin}
              className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Enable Demo Admin Role
            </button>
          )}
        </div>
      )}

      {/* Uncertain / Pending Review Queue */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Uncertain Cases Requiring Manual Review ({reviewQueue.length})
        </h2>

        {reviewQueue.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No uncertain verification claims waiting for manual review.
          </div>
        ) : (
          <div className="space-y-4">
            {reviewQueue.map((claim) => {
              const item = itemMap.get(claim.itemId);
              const match = matchMap.get(claim.matchId);
              const note = notesByClaim[claim.id] ?? claim.adminNote ?? '';
              const isBusy = busyClaimId === claim.id;

              return (
                <article
                  key={claim.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        Claim <span className="font-mono-tabular">{claim.id}</span> · Claimant:{' '}
                        {claim.claimantName} · {new Date(claim.createdAt).toLocaleString()}
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900 mt-1">
                        {item?.title || claim.itemId}
                      </h3>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {match && (
                        <div className="text-right">
                          <p className="font-mono-tabular text-sm font-semibold text-slate-700">
                            {match.overallScore}%
                          </p>
                          <p className="text-[11px] text-slate-500">Match Score</p>
                        </div>
                      )}
                      <div className="text-right">
                        <p className="font-mono-tabular text-lg font-bold text-amber-700">
                          {claim.verificationScore}%
                        </p>
                        <p className="text-[11px] text-slate-500">Verification</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 rounded-lg p-4 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-800">Claimant Submitted Answers</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        {claim.submittedAnswers.map((ans, idx) => (
                          <li key={idx}>{ans}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
                        Verification Agent Reasoning
                      </p>
                      <p className="text-slate-600 leading-relaxed">
                        {claim.aiReasoning || 'Pending automated evaluation against custodian secrets.'}
                      </p>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 border-t border-slate-100">
                      <input
                        type="text"
                        value={note}
                        onChange={(e) =>
                          setNotesByClaim((prev) => ({ ...prev, [claim.id]: e.target.value }))
                        }
                        placeholder="Add staff review note (e.g., checked student ID & serial in person)..."
                        aria-label={`Admin review note for ${claim.id}`}
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        {claim.status === 'pending_ai' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyClaimId(claim.id);
                              try {
                                await onRunCustodianVerify(claim);
                              } finally {
                                setBusyClaimId(null);
                              }
                            }}
                            className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                          >
                            Run AI Check
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyClaimId(claim.id);
                            try {
                              await onRejectClaim(claim, note || 'Rejected during manual admin review.');
                            } finally {
                              setBusyClaimId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyClaimId(claim.id);
                            try {
                              await onApproveClaim(
                                claim,
                                note || 'Manually verified and authorized by Admin.'
                              );
                            } finally {
                              setBusyClaimId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve &amp; Authorize
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Audit History */}
      {resolvedClaims.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Verification Audit Log
          </h2>
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Claim</th>
                  <th className="py-2.5 px-4 font-semibold">Item</th>
                  <th className="py-2.5 px-4 font-semibold">Claimant</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Score</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold">Reviewed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resolvedClaims.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-700">{c.id}</td>
                    <td className="py-2.5 px-4 text-slate-900 font-medium">
                      {itemMap.get(c.itemId)?.title || c.itemId}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{c.claimantName}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                      {c.verificationScore}%
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{c.status}</td>
                    <td className="py-2.5 px-4 text-slate-500">{c.reviewedBy || 'Verification Agent'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
