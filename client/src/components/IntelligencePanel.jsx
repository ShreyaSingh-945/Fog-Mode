import {
  Activity,
  Compass,
  Footprints,
  Gauge,
  GitBranch,
  Shuffle,
  TrendingDown,
  Users,
} from 'lucide-react';

const RISK_STYLES = {
  SAFE: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  TIGHT: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  AT_RISK: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  MISSED: 'border-red-500/40 bg-red-500/10 text-red-300',
};

export default function IntelligencePanel({ evaluation, evaluating, onReEvaluate }) {
  if (!evaluation) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-sm text-slate-400">
        {evaluating ? 'Running Journey Intelligence Engine...' : 'Click Evaluate Connection to compute slack minutes and transfer risk.'}
      </div>
    );
  }

  const { connectionDecision, leg1Summary, leg2Summary, modules } = evaluation;
  const {
    f1Corridor,
    f2CoachRouting,
    f3PlatformVolatility,
    f6Congestion,
    f7DelayRecovery,
    f14GroupTransfer,
  } = modules;

  const badgeStyle = RISK_STYLES[connectionDecision.riskLevel] || RISK_STYLES.SAFE;

  return (
    <div className="space-y-4">
      {/* Primary Decision Banner (Slack Minutes First) */}
      <div className={`rounded-2xl border p-5 ${badgeStyle}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-current">
                {connectionDecision.riskLevel} · Risk {connectionDecision.riskScore}/100
              </span>
              <span className="text-xs opacity-80">
                Mode: {evaluation.dataMode} · Interchange: {evaluation.interchangeStation.name} (
                {evaluation.interchangeStation.code})
              </span>
            </div>
            <h2 className="text-xl font-bold text-white">{connectionDecision.verdict}</h2>
            <p className="text-xs text-slate-200/90">
              Leg 1 Projected Arrival: <strong>{leg1Summary.projectedArr}</strong> (Sched{' '}
              {leg1Summary.scheduledArr}) · Leg 2 Projected Dep:{' '}
              <strong>{leg2Summary.projectedDep}</strong> · Raw Gap:{' '}
              <strong>{connectionDecision.rawGapMins}m</strong> − Transfer Needed:{' '}
              <strong>{connectionDecision.totalTransferMins}m</strong>
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <span className="block text-[11px] uppercase tracking-wider opacity-80">
                Slack Margin
              </span>
              <span className="text-3xl font-extrabold text-white">
                {connectionDecision.slackMinutes > 0
                  ? `+${connectionDecision.slackMinutes}`
                  : connectionDecision.slackMinutes}{' '}
                <span className="text-base font-semibold">min</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onReEvaluate}
              disabled={evaluating}
              className="px-3.5 py-2 rounded-xl bg-slate-950/70 hover:bg-slate-950 border border-white/20 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {evaluating ? 'Evaluating...' : 'Re-Evaluate'}
            </button>
          </div>
        </div>
      </div>

      {/* 6 Explainable Intelligence Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* F7 Dwell Recovery */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-blue-400 flex items-center gap-1.5">
              <TrendingDown className="h-4 w-4" />
              F7 · Dwell Recovery
            </span>
            <span className="text-xs font-semibold text-white">
              -{f7DelayRecovery.recoverableMins}m recoverable
            </span>
          </div>
          <p className="text-sm text-slate-200">
            Current delay <strong>+{f7DelayRecovery.currentDelayMins}m</strong> → Projected{' '}
            <strong className="text-blue-300">+{f7DelayRecovery.projectedDelayMins}m</strong> across{' '}
            {f7DelayRecovery.remainingStopsCount} remaining stops.
          </p>
          <p className="text-xs text-slate-400">{f7DelayRecovery.assumptionsNote}</p>
        </div>

        {/* F1 Corridor Domino */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-cyan-400 flex items-center gap-1.5">
              <GitBranch className="h-4 w-4" />
              F1 · Corridor Domino
            </span>
            <span className="text-xs font-semibold text-white">
              {f1Corridor.severity} ({f1Corridor.estimatedDominoDelayMins}m est.)
            </span>
          </div>
          <p className="text-sm text-slate-200">
            Corridor: <strong>{f1Corridor.corridorId}</strong> · Leg 2 shared impact:{' '}
            <strong>+{leg2Summary.corridorDominoDelayMins}m</strong>
          </p>
          <p className="text-xs text-slate-400">{f1Corridor.methodologyNote}</p>
        </div>

        {/* F2 Coach Micro-Routing */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-1.5">
              <Compass className="h-4 w-4" />
              F2 · Coach Routing
            </span>
            <span className="text-xs font-semibold text-white">
              {f2CoachRouting.distanceMeters}m ({f2CoachRouting.walkTimeMins}m)
            </span>
          </div>
          <p className="text-sm text-slate-200">{f2CoachRouting.instruction}</p>
          <p className="text-xs text-slate-400">{f2CoachRouting.geometryNote}</p>
        </div>

        {/* F3 Platform Volatility */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-amber-400 flex items-center gap-1.5">
              <Shuffle className="h-4 w-4" />
              F3 · Platform Volatility
            </span>
            <span className="text-xs font-semibold text-white">
              {f3PlatformVolatility.tier} (+{f3PlatformVolatility.extraBufferMins}m buf)
            </span>
          </div>
          <p className="text-sm text-slate-200">
            Historical switch rate: <strong>{f3PlatformVolatility.historicalSwitchRatePct}%</strong>{' '}
            · Score: <strong>{f3PlatformVolatility.volatilityScore}/100</strong>
          </p>
          <p className="text-xs text-slate-400">{f3PlatformVolatility.uncertaintyNote}</p>
        </div>

        {/* F6 Station Congestion */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-orange-400 flex items-center gap-1.5">
              <Gauge className="h-4 w-4" />
              F6 · FOB Congestion
            </span>
            <span className="text-xs font-semibold text-white">
              {f6Congestion.congestionMultiplier}x ({f6Congestion.level})
            </span>
          </div>
          <p className="text-sm text-slate-200">
            {f6Congestion.overlappingArrivalsCount} overlapping trains · Est. peak{' '}
            <strong>{f6Congestion.estimatedPeakHeadcount}</strong> pax · FOB{' '}
            {f6Congestion.fobCapacityPerMin}/min
          </p>
          <p className="text-xs text-slate-400">{f6Congestion.disclaimer}</p>
        </div>

        {/* F14 Group Transfer */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-purple-400 flex items-center gap-1.5">
              <Users className="h-4 w-4" />
              F14 · Group Transfer
            </span>
            <span className="text-xs font-semibold text-white">
              {f14GroupTransfer.groupWalkMins}m total
            </span>
          </div>
          <p className="text-sm text-slate-200">
            Slowest: <strong>{f14GroupTransfer.slowestMemberName}</strong> (
            {f14GroupTransfer.slowestSpeedFactor}x) · Regroup:{' '}
            <strong>+{f14GroupTransfer.regroupOverheadMins}m</strong>
          </p>
          <p className="text-xs text-slate-400">
            Solo walk would be {f14GroupTransfer.soloWalkMins}m (+
            {f14GroupTransfer.extraGroupPenaltyMins}m group impact).
          </p>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <Activity className="h-3.5 w-3.5" />
        <Footprints className="h-3.5 w-3.5" />
        {evaluation.assumptionsDisclaimer}
      </p>
    </div>
  );
}
