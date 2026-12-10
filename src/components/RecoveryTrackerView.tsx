import { CheckCircle2, KeyRound, MapPin, ShieldCheck } from 'lucide-react';
import { RecoveryRecord, RecoveryStage } from '../types/findit';

interface RecoveryTrackerViewProps {
  recoveries: RecoveryRecord[];
  onAdvanceStage: (recovery: RecoveryRecord, nextStage: RecoveryStage) => void;
}

const STAGES: Array<{ id: RecoveryStage; label: string }> = [
  { id: 'authorized', label: 'Authorized' },
  { id: 'pickup_scheduled', label: 'Pickup Scheduled' },
  { id: 'handover_confirmed', label: 'Handover Confirmed' },
  { id: 'recovered', label: 'Recovered' },
];

export function RecoveryTrackerView({ recoveries, onAdvanceStage }: RecoveryTrackerViewProps) {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="font-display text-2xl font-bold text-slate-900">Recovery Tracker</h1>
        <p className="text-sm text-slate-600 mt-1">
          Only ownership-verified claims receive a handover code and neutral staffed pickup assignment from the Recovery Agent.
        </p>
      </div>

      {recoveries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900">No active recoveries</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Complete ownership verification on a matched item to authorize recovery and generate a handover code.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {recoveries.map((rec) => {
            const currentIdx = STAGES.findIndex((s) => s.id === rec.stage);
            const nextStage = currentIdx >= 0 && currentIdx < STAGES.length - 1 ? STAGES[currentIdx + 1] : null;

            return (
              <article
                key={rec.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      Recovery <span className="font-mono-tabular">{rec.id}</span> · Updated{' '}
                      {new Date(rec.updatedAt).toLocaleString()}
                    </p>
                    <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
                      {rec.itemTitle}
                    </h2>
                  </div>

                  <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 shrink-0">
                    <KeyRound className="w-4 h-4 text-blue-700" />
                    <div>
                      <p className="text-[11px] text-slate-500">Handover Code</p>
                      <p className="font-mono-tabular text-base font-bold text-slate-900">
                        {rec.handoverCode}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4-Stage Progress Stepper */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {STAGES.map((stage, idx) => {
                    const done = idx <= currentIdx;
                    return (
                      <div
                        key={stage.id}
                        className={`p-3 rounded-lg border text-xs ${
                          done
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              done ? 'text-emerald-700' : 'text-slate-300'
                            }`}
                          />
                          <span>{stage.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm pt-2 border-t border-slate-100">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-slate-700">Neutral Pickup Location</p>
                      <p className="text-sm text-slate-900">{rec.pickupLocation}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{rec.pickupWindow}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-slate-700">Recovery Agent Guidance</p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {rec.agentNotes ||
                          'Present valid ID and share the handover code with desk staff.'}
                      </p>
                    </div>
                  </div>
                </div>

                {nextStage && (
                  <div className="flex justify-end pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onAdvanceStage(rec, nextStage.id)}
                      className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
                    >
                      Mark as {nextStage.label}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
