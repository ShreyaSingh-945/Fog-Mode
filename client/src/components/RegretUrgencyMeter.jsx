import { useState } from 'react';
import { Clock, Flame, Moon } from 'lucide-react';
import { api } from '../services/api';

const TIER_STYLES = {
  LOW: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  MODERATE: 'bg-amber-100 text-amber-800 border-amber-200',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-200',
  CRITICAL: 'bg-red-100 text-red-800 border-red-200',
};

export default function RegretUrgencyMeter({ regret, isOffline = false }) {
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);

  if (!regret) return null;

  async function runComparison() {
    if (isOffline) return;
    setComparing(true);
    try {
      const [evening, lateNight] = await Promise.all([
        api.evaluateRegret({
          waitTimeToNextServiceMins: 20,
          missedTime: '18:00',
          consequenceType: regret.consequenceType || 'routine',
          slackMinutes: -2,
        }),
        api.evaluateRegret({
          waitTimeToNextServiceMins: 360,
          missedTime: '23:30',
          consequenceType: regret.consequenceType || 'routine',
          slackMinutes: -2,
        }),
      ]);
      setComparison({ evening: evening.regret, lateNight: lateNight.regret });
    } finally {
      setComparing(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-[#F37021]">
            <Flame className="h-4 w-4" />
          </div>
          <h3 className="font-bold text-[#0B2C5F]">F10 · Asymmetric Regret Urgency Meter</h3>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${
              TIER_STYLES[regret.urgencyTier] || TIER_STYLES.MODERATE
            }`}
          >
            {regret.urgencyTier} ({regret.regretScore}/100 · {regret.urgencyMultiplier}x)
          </span>
          {!isOffline && (
            <button
              type="button"
              disabled={comparing}
              onClick={runComparison}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
            >
              <Moon className="h-3 w-3 text-[#0B2C5F]" />
              {comparing ? 'Comparing...' : 'Compare 18:00 vs 23:30'}
            </button>
          )}
        </div>
      </div>

      <div className="h-2.5 w-full rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            regret.regretScore >= 75
              ? 'bg-red-600'
              : regret.regretScore >= 52
                ? 'bg-orange-500'
                : regret.regretScore >= 30
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
          }`}
          style={{ width: `${Math.min(100, regret.regretScore)}%` }}
        />
      </div>

      <p className="text-xs text-slate-600 flex items-center gap-1.5">
        <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        {regret.missedConnectionImpact}
      </p>

      {comparison && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-1">
            <span className="font-bold text-amber-900 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-700" />
              18:00 Miss (20m wait) → {comparison.evening.urgencyTier} ({comparison.evening.regretScore}/100)
            </span>
            <p className="text-slate-600">{comparison.evening.missedConnectionImpact}</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs space-y-1">
            <span className="font-bold text-red-800 flex items-center gap-1.5">
              <Moon className="h-3.5 w-3.5 text-red-700" />
              23:30 Miss (6h wait) → {comparison.lateNight.urgencyTier} ({comparison.lateNight.regretScore}/100)
            </span>
            <p className="text-slate-700">{comparison.lateNight.missedConnectionImpact}</p>
          </div>
        </div>
      )}
    </div>
  );
}
