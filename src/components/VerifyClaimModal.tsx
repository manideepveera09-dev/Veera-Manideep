import { FormEvent, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, ShieldAlert, X } from 'lucide-react';
import { ItemMatch, PublicItem } from '../types/findit';

export interface VerifyResultSummary {
  verificationScore: number;
  decision: 'pending' | 'verified' | 'uncertain_admin_review' | 'rejected';
  reasoning: string;
  pendingCustodianReview: boolean;
}

interface VerifyClaimModalProps {
  open: boolean;
  foundItem: PublicItem | null;
  match: ItemMatch | null;
  submitting: boolean;
  result: VerifyResultSummary | null;
  onClose: () => void;
  onSubmitAnswers: (answers: string[]) => Promise<void>;
  onGoToRecovery: () => void;
  onGoToAdmin: () => void;
}

export function VerifyClaimModal({
  open,
  foundItem,
  match,
  submitting,
  result,
  onClose,
  onSubmitAnswers,
  onGoToRecovery,
  onGoToAdmin,
}: VerifyClaimModalProps) {
  const questions =
    foundItem?.verificationQuestions && foundItem.verificationQuestions.length > 0
      ? foundItem.verificationQuestions
      : ['Describe a unique marking, engraving, serial suffix, or hidden item inside.'];

  const [answers, setAnswers] = useState<string[]>(questions.map(() => ''));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAnswers(questions.map(() => ''));
      setError(null);
    }
  }, [open, foundItem?.id]);

  if (!open || !foundItem) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = answers.map((a) => a.trim());
    if (trimmed.some((a) => a.length < 2)) {
      setError('Please answer every verification question with specific details.');
      return;
    }
    setError(null);
    try {
      await onSubmitAnswers(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification Agent error.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="verify-modal-title"
        className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="verify-modal-title" className="font-display text-lg font-bold text-slate-900">
              Ownership Verification Challenge
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              AI match score ({match ? `${match.overallScore}%` : 'Candidate'}) never authorizes recovery alone.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Item under verification</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">{foundItem.title}</p>
            <p className="text-xs text-slate-600 mt-0.5">
              {foundItem.locationArea} · Custodian: {foundItem.reporterDisplayName}
            </p>
          </div>

          {result ? (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-xl border space-y-2 ${
                  result.decision === 'verified'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : result.decision === 'uncertain_admin_review' || result.pendingCustodianReview
                      ? 'bg-amber-50 border-amber-200 text-amber-950'
                      : 'bg-red-50 border-red-200 text-red-950'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    {result.decision === 'verified' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-amber-700" />
                    )}
                    <span>
                      {result.pendingCustodianReview
                        ? 'Queued for Custodian Verification'
                        : result.decision === 'verified'
                          ? 'Ownership Verified — Recovery Authorized'
                          : result.decision === 'uncertain_admin_review'
                            ? 'Uncertain Result — Escalated to Admin Review'
                            : 'Verification Insufficient'}
                    </span>
                  </div>
                  {!result.pendingCustodianReview && (
                    <span className="font-mono-tabular text-sm font-bold">
                      {result.verificationScore}%
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed">{result.reasoning}</p>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Close
                </button>
                {result.decision === 'verified' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToRecovery();
                    }}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                  >
                    Open Recovery Tracker
                  </button>
                )}
                {result.decision === 'uncertain_admin_review' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToAdmin();
                    }}
                    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    View Admin Queue
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>
                  Your answers are evaluated by the Verification Agent against sealed custodian notes.
                </span>
              </div>

              {questions.map((q, idx) => (
                <div key={idx} className="space-y-1.5">
                  <label
                    htmlFor={`verify-q-${idx}`}
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Question {idx + 1}: {q}
                  </label>
                  <input
                    id={`verify-q-${idx}`}
                    type="text"
                    value={answers[idx] || ''}
                    onChange={(e) => {
                      const next = [...answers];
                      next[idx] = e.target.value;
                      setAnswers(next);
                    }}
                    placeholder="Enter your private identifying answer..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  />
                </div>
              ))}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {submitting ? 'Evaluating with Verification Agent...' : 'Submit Verification'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
