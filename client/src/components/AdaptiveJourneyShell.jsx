import { useState } from 'react';
import { AlertOctagon, Compass, Eye, Layers, Zap } from 'lucide-react';
import CommitmentCountdownTimer from './CommitmentCountdownTimer';

const MODE_OPTIONS = ['AUTO', 'PLAN', 'PREPARE', 'SPRINT'];

const MODE_BADGE = {
  PLAN: 'bg-blue-100 text-[#0B2C5F] border-blue-200',
  PREPARE: 'bg-amber-100 text-amber-900 border-amber-300',
  SPRINT: 'bg-red-600 text-white border-red-700',
};

export default function AdaptiveJourneyShell({
  evaluation,
  journey,
  onChangeModeOverride,
  isOffline = false,
  children,
}) {
  const [expandSprintDetails, setExpandSprintDetails] = useState(false);

  const f11 = evaluation?.modules?.f11UiMode || {
    activeMode: 'PLAN',
    recommendedMode: 'PLAN',
    override: journey?.uiModeOverride || 'AUTO',
    modeReason: 'Full analytical planning view.',
  };

  const activeMode = f11.activeMode;
  const decision = evaluation?.connectionDecision;
  const primaryAction = decision?.primaryAction;
  const coachRouting = evaluation?.modules?.f2CoachRouting;
  const commitment = evaluation?.modules?.f12Commitment;
  const bestBackup = (evaluation?.modules?.f9Alternatives || []).find(
    (a) => a.eligibilityStatus !== 'NOT_ELIGIBLE'
  );
  const bestEscape = evaluation?.modules?.f13MultiModal?.[0];

  return (
    <div className="space-y-4">
      {/* F11 Cognitive Load Mode Switcher Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Layers className="h-4 w-4 text-[#0B2C5F]" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Adaptive journey mode:
          </span>
          <span
            className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${
              MODE_BADGE[activeMode] || MODE_BADGE.PLAN
            }`}
          >
            {activeMode}
          </span>
          <span className="text-xs text-slate-500">{f11.modeReason}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {MODE_OPTIONS.map((mode) => {
            const selected = (journey?.uiModeOverride || 'AUTO') === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={isOffline}
                onClick={() => onChangeModeOverride && onChangeModeOverride(mode)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-50 transition ${
                  selected
                    ? 'bg-[#0B2C5F] border-[#0B2C5F] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>
      </div>

      {/* SPRINT MODE: High-contrast 1-action emergency screen */}
      {activeMode === 'SPRINT' && evaluation && (
        <div className="rounded-2xl border-2 border-red-600 bg-gradient-to-br from-[#7F1D1D] via-[#450A0A] to-[#0B2C5F] text-white p-6 sm:p-8 space-y-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AlertOctagon className="h-8 w-8 text-[#F37021] shrink-0" />
              <div>
                <span className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                  SPRINT MODE · PANIC-ADAPTIVE 1-ACTION SCREEN
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-0.5">
                  {primaryAction?.headline || decision?.verdict}
                </h2>
              </div>
            </div>

            <div className="rounded-xl border border-white/25 bg-black/30 px-5 py-3 text-center">
              <span className="block text-[11px] uppercase tracking-wider text-red-200">
                Slack Margin
              </span>
              <span className="text-3xl font-black text-white tabular-nums">
                {decision?.slackMinutes}m
              </span>
            </div>
          </div>

          <p className="text-base text-slate-100 leading-relaxed">
            {primaryAction?.detail || decision?.verdict}
          </p>

          <CommitmentCountdownTimer commitment={commitment} compact dark />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            {coachRouting && (
              <div className="rounded-xl border border-white/15 bg-white/10 p-4">
                <span className="text-xs font-bold uppercase text-emerald-300 flex items-center gap-1.5">
                  <Compass className="h-4 w-4" /> Exit Guide
                </span>
                <p className="text-white font-bold mt-1">{coachRouting.nearestFob}</p>
                <p className="text-xs text-slate-200 mt-0.5">{coachRouting.instruction}</p>
              </div>
            )}

            {bestBackup && (
              <div className="rounded-xl border border-white/15 bg-white/10 p-4">
                <span className="text-xs font-bold uppercase text-amber-300 flex items-center gap-1.5">
                  <Zap className="h-4 w-4" /> Next Eligible Rail
                </span>
                <p className="text-white font-bold mt-1">
                  {bestBackup.trainNumber} · {bestBackup.name}
                </p>
                <p className="text-xs text-slate-200 mt-0.5">
                  Dep {bestBackup.projectedDep} · PF {bestBackup.platform} · {bestBackup.eligibilityStatus}
                </p>
              </div>
            )}

            {bestEscape && (
              <div className="rounded-xl border border-white/15 bg-white/10 p-4">
                <span className="text-xs font-bold uppercase text-cyan-300">Fastest Escape Hatch</span>
                <p className="text-white font-bold mt-1">
                  {bestEscape.mode} · {bestEscape.hubName}
                </p>
                <p className="text-xs text-slate-200 mt-0.5">
                  ETA {bestEscape.projectedArr} · ₹{bestEscape.estimatedCostInr}
                </p>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setExpandSprintDetails((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              {expandSprintDetails ? 'Hide Detailed Analytics' : 'Show Detailed Analytics'}
            </button>
          </div>
        </div>
      )}

      {(activeMode !== 'SPRINT' || expandSprintDetails) && children({ activeMode })}
    </div>
  );
}
