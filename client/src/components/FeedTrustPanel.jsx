import { useEffect, useState } from 'react';
import { AlertOctagon, CheckCircle2, Clock, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import { api } from '../services/api';

const TRUST_STYLES = {
  TRUSTED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  REVIEW: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  QUARANTINED: 'bg-red-500/15 text-red-300 border-red-500/30',
};

const FRESHNESS_STYLES = {
  FRESH: 'text-emerald-300',
  AGING: 'text-amber-300',
  STALE: 'text-red-300',
};

export default function FeedTrustPanel({ trainNumber, label = 'Leg 1 Telemetry Trust', onUpdated }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function fetchTrust() {
    if (!trainNumber) return;
    setError('');
    try {
      const res = await api.getTrainStatus(trainNumber);
      setSnapshot(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    fetchTrust();
  }, [trainNumber]);

  async function handleSimulate(mode) {
    setBusy(true);
    setError('');
    try {
      const res = await api.simulateTrainTick(trainNumber, mode);
      setSnapshot(res);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-sm text-slate-400">
        Checking feed trust &amp; ghost-update history for train {trainNumber}...
      </div>
    );
  }

  const trusted = snapshot?.trustedState;
  const latestAttempt = snapshot?.latestAttempt;
  const freshness = snapshot?.freshness;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-400" />
            <h3 className="font-bold text-white">
              F5 · Feed Trust &amp; Ghost-Update Detector ({label}: {trainNumber})
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Mode: <strong className="text-amber-300">{snapshot?.dataMode || 'SIMULATED'}</strong> ·
            Quarantined updates never overwrite the latest trusted ETA.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSimulate('NORMAL')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            Simulate Normal Update
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSimulate('GHOST_JUMP')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <AlertOctagon className="h-3.5 w-3.5" />
            Inject Ghost Jump
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSimulate('OUT_OF_ORDER')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Clock className="h-3.5 w-3.5" />
            Inject Out-of-Order
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Preserved Trusted State + Freshness */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              Preserved Trusted State
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
              {trusted ? 'TRUSTED' : 'NO TRUSTED BASELINE'}
            </span>
          </div>
          {trusted ? (
            <p className="text-sm text-slate-200">
              Station <strong>{trusted.stationCode}</strong> · Delay:{' '}
              <strong className="text-white">+{trusted.reportedDelayMins}m</strong> · Platform{' '}
              <strong>{trusted.reportedPlatform}</strong>
            </p>
          ) : (
            <p className="text-sm text-slate-400">No trusted status recorded yet.</p>
          )}
          <p className="text-xs text-slate-400">
            Data Freshness:{' '}
            <strong className={FRESHNESS_STYLES[freshness?.status || 'STALE']}>
              {freshness?.status} ({freshness?.ageMinutes}m ago)
            </strong>
          </p>
        </div>

        {/* Latest Flagged Attempt */}
        <div
          className={`rounded-xl border p-4 space-y-1.5 ${
            latestAttempt?.trustStatus === 'QUARANTINED'
              ? 'border-red-500/40 bg-red-500/10'
              : 'border-slate-800 bg-slate-950/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-300 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Latest Incoming Feed Attempt
            </span>
            {latestAttempt && (
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                  TRUST_STYLES[latestAttempt.trustStatus]
                }`}
              >
                {latestAttempt.trustStatus}
              </span>
            )}
          </div>
          {latestAttempt ? (
            <>
              <p className="text-xs text-slate-300">
                Reported: {latestAttempt.stationCode} (+{latestAttempt.reportedDelayMins}m, PF{' '}
                {latestAttempt.reportedPlatform}) · Source: {latestAttempt.source}
              </p>
              <ul className="text-xs text-slate-300 list-disc list-inside space-y-0.5">
                {latestAttempt.validationReasons?.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-xs text-slate-400">No feed events ingested yet.</p>
          )}
        </div>
      </div>

      {/* Audit Trail */}
      {snapshot?.recentEvents?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-1.5 pr-3">Status</th>
                <th className="py-1.5 pr-3">Station</th>
                <th className="py-1.5 pr-3">Delay</th>
                <th className="py-1.5 pr-3">Source</th>
                <th className="py-1.5">Validation Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {snapshot.recentEvents.slice(0, 5).map((ev) => (
                <tr key={ev._id}>
                  <td className="py-1.5 pr-3">
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${
                        TRUST_STYLES[ev.trustStatus]
                      }`}
                    >
                      {ev.trustStatus}
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 font-medium">{ev.stationCode}</td>
                  <td className="py-1.5 pr-3">+{ev.reportedDelayMins}m</td>
                  <td className="py-1.5 pr-3 text-slate-400">{ev.source}</td>
                  <td className="py-1.5 text-slate-400">{ev.validationReasons?.[0]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
