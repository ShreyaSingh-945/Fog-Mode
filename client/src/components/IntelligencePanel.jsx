import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  Database,
  Footprints,
  Gauge,
  GitBranch,
  MapPin,
  RefreshCw,
  Shuffle,
  Timer,
  TrendingDown,
  Users,
} from 'lucide-react';

const RISK_STYLES = {
  SAFE: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  TIGHT: 'border-amber-200 bg-amber-50 text-amber-900',
  AT_RISK: 'border-orange-200 bg-orange-50 text-orange-900',
  MISSED: 'border-red-200 bg-red-50 text-red-900',
};

const RISK_BADGE = {
  SAFE: 'bg-emerald-600 text-white',
  TIGHT: 'bg-amber-600 text-white',
  AT_RISK: 'bg-orange-600 text-white',
  MISSED: 'bg-red-600 text-white',
};

const RISK_ICON = {
  SAFE: CheckCircle2,
  TIGHT: Clock,
  AT_RISK: AlertTriangle,
  MISSED: AlertOctagon,
};

export default function IntelligencePanel({ evaluation, evaluating, onReEvaluate }) {
  if (!evaluation) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
        {evaluating
          ? 'Running Journey Intelligence Engine...'
          : 'Click Re-Evaluate to compute slack minutes and transfer risk.'}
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

  const bannerStyle = RISK_STYLES[connectionDecision.riskLevel] || RISK_STYLES.SAFE;
  const badgeStyle = RISK_BADGE[connectionDecision.riskLevel] || RISK_BADGE.SAFE;
  const RiskIcon = RISK_ICON[connectionDecision.riskLevel] || CheckCircle2;

  return (
    <div className="space-y-4">
      {/* Primary Decision Banner (Slack Minutes First) */}
      <div className={`rounded-xl border-2 p-5 shadow-sm ${bannerStyle}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-md ${badgeStyle}`}
              >
                <RiskIcon className="h-3.5 w-3.5" />
                {connectionDecision.riskLevel} · RISK {connectionDecision.riskScore}/100
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-[#0B2C5F]" />
                <strong>{evaluation.interchangeStation.name}</strong> (
                {evaluation.interchangeStation.code})
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                <Database className="h-3.5 w-3.5 text-slate-500" />
                {evaluation.dataMode}
              </span>
            </div>
            <h2 className="text-xl font-extrabold text-[#0B2C5F]">
              {connectionDecision.verdict}
            </h2>
            <p className="text-xs text-slate-700 tabular-nums flex items-center gap-1.5 flex-wrap">
              <Clock className="h-3.5 w-3.5 text-[#0B2C5F]" />
              <span>
                Leg 1 Projected Arr: <strong className="font-rail">{leg1Summary.projectedArr}</strong> (Sched{' '}
                {leg1Summary.scheduledArr}) · Leg 2 Projected Dep:{' '}
                <strong className="font-rail">{leg2Summary.projectedDep}</strong> · Raw Gap:{' '}
                <strong>{connectionDecision.rawGapMins}m</strong> − Transfer Buffer:{' '}
                <strong>{connectionDecision.totalTransferMins}m</strong>
              </span>
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-white border border-slate-200 px-4 py-2 text-right shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-end gap-1">
                <Timer className="h-3 w-3 text-[#F37021]" />
                Slack Margin
              </span>
              <span className="text-3xl font-extrabold text-[#0B2C5F] font-rail">
                {connectionDecision.slackMinutes > 0
                  ? `+${connectionDecision.slackMinutes}`
                  : connectionDecision.slackMinutes}{' '}
                <span className="text-sm font-bold text-slate-500 font-sans">min</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onReEvaluate}
              disabled={evaluating}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${evaluating ? 'animate-spin' : ''}`} />
              {evaluating ? 'Evaluating...' : 'Re-Evaluate'}
            </button>
          </div>
        </div>
      </div>

      {/* 6 Explainable Intelligence Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* F7 Dwell Recovery */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5 border-t-4 border-t-blue-600">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                <TrendingDown className="h-4 w-4" />
              </div>
              <span className="text-xs font-extrabold uppercase text-[#0B2C5F]">
                F7 · Dwell Recovery
              </span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-rail">
              -{f7DelayRecovery.recoverableMins}m
            </span>
          </div>
          <p className="text-sm text-slate-700">
            Current delay <strong>+{f7DelayRecovery.currentDelayMins}m</strong> → Projected{' '}
            <strong className="text-[#0B2C5F]">+{f7DelayRecovery.projectedDelayMins}m</strong> across{' '}
            {f7DelayRecovery.remainingStopsCount} stops.
          </p>
          <p className="text-xs text-slate-500">{f7DelayRecovery.assumptionsNote}</p>
        </div>

        {/* F1 Corridor Domino */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5 border-t-4 border-t-cyan-600">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-700">
                <GitBranch className="h-4 w-4" />
              </div>
              <span className="text-xs font-extrabold uppercase text-[#0B2C5F]">
                F1 · Corridor Domino
              </span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-cyan-50 text-cyan-800">
              {f1Corridor.severity} ({f1Corridor.estimatedDominoDelayMins}m)
            </span>
          </div>
          <p className="text-sm text-slate-700">
            Corridor: <strong className="font-rail">{f1Corridor.corridorId}</strong> · Leg 2 impact:{' '}
            <strong>+{leg2Summary.corridorDominoDelayMins}m</strong>
          </p>
          <p className="text-xs text-slate-500">{f1Corridor.methodologyNote}</p>
        </div>

        {/* F2 Coach Micro-Routing */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5 border-t-4 border-t-emerald-600">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
                <Compass className="h-4 w-4" />
              </div>
              <span className="text-xs font-extrabold uppercase text-[#0B2C5F]">
                F2 · Coach Routing
              </span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-rail">
              {f2CoachRouting.distanceMeters}m ({f2CoachRouting.walkTimeMins}m)
            </span>
          </div>
          <p className="text-sm text-slate-700">{f2CoachRouting.instruction}</p>
          <p className="text-xs text-slate-500">{f2CoachRouting.geometryNote}</p>
        </div>

        {/* F3 Platform Volatility */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5 border-t-4 border-t-amber-500">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-700">
                <Shuffle className="h-4 w-4" />
              </div>
              <span className="text-xs font-extrabold uppercase text-[#0B2C5F]">
                F3 · Platform Volatility
              </span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800">
              {f3PlatformVolatility.tier} (+{f3PlatformVolatility.extraBufferMins}m)
            </span>
          </div>
          <p className="text-sm text-slate-700">
            Historical switch rate: <strong>{f3PlatformVolatility.historicalSwitchRatePct}%</strong>{' '}
            · Score: <strong>{f3PlatformVolatility.volatilityScore}/100</strong>
          </p>
          <p className="text-xs text-slate-500">{f3PlatformVolatility.uncertaintyNote}</p>
        </div>

        {/* F6 Station Congestion */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5 border-t-4 border-t-[#F37021]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-[#F37021]">
                <Gauge className="h-4 w-4" />
              </div>
              <span className="text-xs font-extrabold uppercase text-[#0B2C5F]">
                F6 · FOB Congestion
              </span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-orange-50 text-orange-800">
              {f6Congestion.congestionMultiplier}x ({f6Congestion.level})
            </span>
          </div>
          <p className="text-sm text-slate-700">
            {f6Congestion.overlappingArrivalsCount} overlapping trains · Peak{' '}
            <strong>{f6Congestion.estimatedPeakHeadcount}</strong> pax · FOB{' '}
            {f6Congestion.fobCapacityPerMin}/min
          </p>
          <p className="text-xs text-slate-500">{f6Congestion.disclaimer}</p>
        </div>

        {/* F14 Group Transfer */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5 border-t-4 border-t-purple-600">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-700">
                <Users className="h-4 w-4" />
              </div>
              <span className="text-xs font-extrabold uppercase text-[#0B2C5F]">
                F14 · Group Transfer
              </span>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-rail">
              {f14GroupTransfer.groupWalkMins}m total
            </span>
          </div>
          <p className="text-sm text-slate-700">
            Slowest: <strong>{f14GroupTransfer.slowestMemberName}</strong> (
            {f14GroupTransfer.slowestSpeedFactor}x) · Regroup:{' '}
            <strong>+{f14GroupTransfer.regroupOverheadMins}m</strong>
          </p>
          <p className="text-xs text-slate-500">
            Solo walk would be {f14GroupTransfer.soloWalkMins}m (+
            {f14GroupTransfer.extraGroupPenaltyMins}m group impact).
          </p>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <Activity className="h-3.5 w-3.5 text-[#0B2C5F]" />
        <Footprints className="h-3.5 w-3.5 text-[#F37021]" />
        {evaluation.assumptionsDisclaimer}
      </p>
    </div>
  );
}
