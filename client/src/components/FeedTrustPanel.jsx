import { useEffect, useState } from 'react';
import { AlertOctagon, CheckCircle2, Clock, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import { api } from '../services/api';

const TRUST_STYLES = {
  TRUSTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  QUARANTINED: 'bg-red-50 text-red-700 border-red-200',
};

const FRESHNESS_STYLES = {
  FRESH: 'text-emerald-700',
  AGING: 'text-amber-700',
  STALE: 'text-red-700',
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
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500 shadow-sm">
        Checking feed trust &amp; ghost-update history for train {trainNumber}...
      </div>
    );
  }

  const trusted = snapshot?.trustedState;
  const latestAttempt = snapshot?.latestAttempt;
  const freshness = snapshot?.freshness;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0B2C5F] shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-[#0B2C5F]">
              F5 · Feed Trust &amp; Ghost-Update Detector ({label}: <span className="font-rail">{trainNumber}</span>)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mode: <strong className="text-[#F37021]">{snapshot?.dataMode || 'SIMULATED'}</strong> ·
              Quarantined updates never overwrite the latest trusted ETA.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSimulate('NORMAL')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            Simulate Normal Update
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSimulate('GHOST_JUMP')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <AlertOctagon className="h-3.5 w-3.5" />
            Inject Ghost Jump
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSimulate('OUT_OF_ORDER')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Clock className="h-3.5 w-3.5" />
            Inject Out-of-Order
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Preserved Trusted State + Freshness */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Preserved Trusted State
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border bg-emerald-100 text-emerald-800 border-emerald-300">
              {trusted ? 'TRUSTED' : 'NO TRUSTED BASELINE'}
            </span>
          </div>
          {trusted ? (
            <p className="text-sm text-slate-800">
              Station <strong className="font-rail">{trusted.stationCode}</strong> · Delay:{' '}
              <strong className="text-[#0B2C5F]">+{trusted.reportedDelayMins}m</strong> · Platform{' '}
              <strong>{trusted.reportedPlatform}</strong>
            </p>
          ) : (
            <p className="text-sm text-slate-500">No trusted status recorded yet.</p>
          )}
          <p className="text-xs text-slate-600">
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
              ? 'border-red-300 bg-red-50'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-700 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-[#F37021]" />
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
              <p className="text-xs text-slate-700">
                Reported: <strong className="font-rail">{latestAttempt.stationCode}</strong> (+{latestAttempt.reportedDelayMins}m, PF{' '}
                {latestAttempt.reportedPlatform}) · Source: {latestAttempt.source}
              </p>
              <ul className="text-xs text-slate-600 list-disc list-inside space-y-0.5">
                {latestAttempt.validationReasons?.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-xs text-slate-500">No feed events ingested yet.</p>
          )}
        </div>
      </div>

      {/* Audit Trail */}
      {snapshot?.recentEvents?.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3 font-bold">Status</th>
                <th className="py-2 px-3 font-bold">Station</th>
                <th className="py-2 px-3 font-bold">Delay</th>
                <th className="py-2 px-3 font-bold">Source</th>
                <th className="py-2 px-3 font-bold">Validation Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
              {snapshot.recentEvents.slice(0, 5).map((ev) => (
                <tr key={ev._id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3">
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${
                        TRUST_STYLES[ev.trustStatus]
                      }`}
                    >
                      {ev.trustStatus}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-bold text-[#0B2C5F] font-rail">{ev.stationCode}</td>
                  <td className="py-2 px-3 font-rail">+{ev.reportedDelayMins}m</td>
                  <td className="py-2 px-3 text-slate-500">{ev.source}</td>
                  <td className="py-2 px-3 text-slate-600">{ev.validationReasons?.[0]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
