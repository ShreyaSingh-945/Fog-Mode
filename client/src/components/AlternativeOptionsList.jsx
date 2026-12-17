import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Ticket,
  Train,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';

const ELIGIBILITY_STYLES = {
  FEASIBLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RESTRICTED: 'bg-amber-50 text-amber-800 border-amber-200',
  NOT_ELIGIBLE: 'bg-red-50 text-red-700 border-red-200',
};

const LOAD_STYLES = {
  BALANCED: 'text-emerald-700',
  FILLING_FAST: 'text-amber-700',
  CONGESTED_SHIFT: 'text-orange-700',
};

export default function AlternativeOptionsList({
  journey,
  alternatives: initialAlternatives = [],
  onUpdated,
  isOffline = false,
}) {
  const [alternatives, setAlternatives] = useState(initialAlternatives);
  const [ticketClassFilter, setTicketClassFilter] = useState(journey?.leg1?.ticketClass || '3A');
  const [simResult, setSimResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setAlternatives(initialAlternatives);
  }, [initialAlternatives]);

  useEffect(() => {
    setTicketClassFilter(journey?.leg1?.ticketClass || '3A');
  }, [journey?._id, journey?.leg1?.ticketClass]);

  async function handleTicketClassTest(nextClass) {
    setTicketClassFilter(nextClass);
    if (!journey?._id || isOffline) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.evaluateAlternatives({
        journeyId: journey._id,
        ticketClass: nextClass,
      });
      setAlternatives(res.alternatives || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulate50Users() {
    if (!journey?._id || isOffline) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.evaluateAlternatives({
        journeyId: journey._id,
        ticketClass: ticketClassFilter,
        simulateUsersBatch: 50,
      });
      setAlternatives(res.alternatives || []);
      setSimResult(res.simulation || null);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetLoad() {
    if (isOffline) return;
    setBusy(true);
    setError('');
    try {
      const windowKey = `${journey.leg1.alightingStation}-${journey.leg2.destinationStation}-EVENING`;
      await api.resetAlternativesLoad(windowKey);
      setSimResult(null);
      const res = await api.evaluateAlternatives({
        journeyId: journey._id,
        ticketClass: ticketClassFilter,
      });
      setAlternatives(res.alternatives || []);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-[#F37021] shrink-0">
            <Train className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-[#0B2C5F]">
              F9 &amp; F15 · Backup Rail Alternatives (Ticket Survival + Crowd-Load Balance)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Filters uneligible trains for class <strong className="text-[#0B2C5F]">{ticketClassFilter}</strong> and shifts demand away from congested backups.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <Ticket className="h-3.5 w-3.5 text-[#F37021]" />
            <select
              value={ticketClassFilter}
              disabled={busy || isOffline}
              onChange={(e) => handleTicketClassTest(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
              title="Test F9 boarding filter across ticket classes"
            >
              {['1A', '2A', '3A', 'CC', 'SL', '2S', 'GN'].map((cl) => (
                <option key={cl} value={cl}>
                  Class: {cl}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={busy || isOffline}
            onClick={handleSimulate50Users}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Users className="h-3.5 w-3.5" />
            Simulate 50-User Crowd (F15)
          </button>

          <button
            type="button"
            disabled={busy || isOffline}
            onClick={handleResetLoad}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Load
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {simResult && (
        <div className="rounded-xl border border-purple-200 bg-purple-50 p-3.5 space-y-2">
          <p className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
            <Users className="h-4 w-4 text-purple-700" />
            {simResult.summary}
          </p>
          <div className="flex flex-wrap gap-2">
            {(simResult.timeline || []).map((t) => (
              <span
                key={t.batch}
                className="text-[11px] px-2.5 py-0.5 rounded-md bg-white border border-purple-200 text-slate-800"
              >
                Batch {t.batch} ({t.usersInBatch} pax) → <strong className="text-[#0B2C5F]">{t.assignedOptionId}</strong> ({t.resultingLoad})
              </span>
            ))}
          </div>
        </div>
      )}

      {alternatives.length === 0 ? (
        <p className="text-sm text-slate-500">No backup rail alternatives found on this segment.</p>
      ) : (
        <div className="space-y-3">
          {alternatives.map((alt) => {
            const StatusIcon =
              alt.eligibilityStatus === 'FEASIBLE'
                ? CheckCircle2
                : alt.eligibilityStatus === 'RESTRICTED'
                  ? ShieldAlert
                  : XCircle;

            return (
              <div
                key={alt.optionId}
                className={`rounded-xl border p-4 space-y-2.5 transition ${
                  alt.eligibilityStatus === 'NOT_ELIGIBLE'
                    ? 'border-red-200 bg-red-50/40'
                    : 'border-slate-200 bg-[#F9FBFE] hover:border-[#0B2C5F]/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-[#0B2C5F] text-sm">
                      <span className="font-rail">{alt.trainNumber}</span> · {alt.name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                      <MapPin className="h-3 w-3 text-[#0B2C5F]" />
                      {alt.trainType} · PF {alt.platform}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        ELIGIBILITY_STYLES[alt.eligibilityStatus]
                      }`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {alt.eligibilityStatus}
                    </span>
                    {alt.sharesDisruptedCorridor && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                        <AlertTriangle className="h-3 w-3" />
                        Shared Corridor +{alt.corridorDelayPenaltyMins}m
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <Clock className="h-3.5 w-3.5 text-[#0B2C5F]" />
                      Dep: <strong className="text-[#0B2C5F] font-rail">{alt.projectedDep}</strong> · Wait{' '}
                      <strong>{alt.waitMins}m</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#F37021] font-bold">
                      <TrendingUp className="h-3 w-3" />
                      {alt.balancedScore ?? alt.baseScore}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-700">{alt.explanation}</p>

                {/* F15 Crowd-Load Meter */}
                <div className="pt-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between text-[11px] gap-2">
                    <span className={`inline-flex items-center gap-1 font-bold ${LOAD_STYLES[alt.loadStatus || 'BALANCED']}`}>
                      <BarChart3 className="h-3.5 w-3.5" />
                      F15 Load: {alt.simulatedAssignedUsers ?? 0}/{alt.assumedCapacity ?? 120} users ({alt.loadPct ?? 0}%)
                    </span>
                    <span className="text-slate-500">{alt.loadBalanceReason}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        (alt.loadPct || 0) >= 85
                          ? 'bg-red-500'
                          : (alt.loadPct || 0) >= 60
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, alt.loadPct || 0)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
