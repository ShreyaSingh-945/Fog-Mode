import { useState } from 'react';
import { Activity, BellRing, History, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';

export default function AlertHistoryDrawer({
  journeyId,
  alertState,
  onAlertUpdated,
  isOffline = false,
}) {
  const [busy, setBusy] = useState(false);
  const [oscillationResult, setOscillationResult] = useState(null);
  const [snsNote, setSnsNote] = useState('');
  const [error, setError] = useState('');

  if (!alertState) return null;

  async function handleOscillationTest() {
    if (!journeyId || isOffline) return;
    setBusy(true);
    setError('');
    setSnsNote('');
    try {
      const res = await api.testSnsAlert({ journeyId, simulateOscillation: true });
      setOscillationResult(res);
      if (onAlertUpdated && res.alertState) {
        onAlertUpdated(res.alertState);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSns() {
    if (!journeyId || isOffline) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.testSnsAlert({ journeyId });
      setSnsNote(res.snsResult?.note || 'Alert dispatched');
      if (onAlertUpdated && res.alertState) {
        onAlertUpdated(res.alertState);
      }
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
          <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-[#0B2C5F]">
              F4 · Hysteresis State Machine, Cooldown &amp; Alert History
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Asymmetric enter/exit bands + 2m cooldown prevent alert storms when risk oscillates around thresholds.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || isOffline}
            onClick={handleOscillationTest}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F37021] hover:bg-[#DF6116] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Activity className="h-3.5 w-3.5" />
            Test 5× Oscillation (64%↔66%)
          </button>
          <button
            type="button"
            disabled={busy || isOffline}
            onClick={handleManualSns}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <BellRing className="h-3.5 w-3.5" />
            Test SNS Dispatch
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {snsNote && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 font-medium flex items-center gap-1.5">
          <BellRing className="h-3.5 w-3.5 text-blue-700 shrink-0" />
          SNS Status: {snsNote}
        </div>
      )}

      {oscillationResult && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2">
          <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            {oscillationResult.summary}
          </p>
          <div className="flex flex-wrap gap-2">
            {(oscillationResult.trace || []).map((t) => (
              <span
                key={t.step}
                className={`text-[11px] px-2.5 py-0.5 rounded-md border ${
                  t.alertFired
                    ? 'bg-amber-100 border-amber-300 text-amber-900 font-bold'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                #{t.step} ({t.riskScore}%): {t.note}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="text-slate-500 font-medium">Current State</span>
          <p className="text-base font-extrabold text-[#0B2C5F] mt-0.5">{alertState.currentState}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="text-slate-500 font-medium">Flaps Suppressed</span>
          <p className="text-base font-extrabold text-emerald-700 mt-0.5">{alertState.suppressedCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="text-slate-500 font-medium">SNS Dispatched</span>
          <p className="text-base font-extrabold text-blue-700 mt-0.5">{alertState.snsDispatchedCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="text-slate-500 font-medium">Cooldown Guard</span>
          <p className="text-base font-extrabold text-[#F37021] mt-0.5">
            {alertState.inCooldown ? 'ACTIVE' : 'READY'}
          </p>
        </div>
      </div>

      {alertState.history?.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3 font-bold">Transition</th>
                <th className="py-2 px-3 font-bold">Reason</th>
                <th className="py-2 px-3 font-bold">SNS</th>
                <th className="py-2 px-3 font-bold">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
              {alertState.history.slice(0, 8).map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-bold text-[#0B2C5F]">
                    {item.fromState} → {item.toState}
                  </td>
                  <td className="py-2 px-3">{item.reason}</td>
                  <td className="py-2 px-3">
                    {item.snsPublished ? 'AWS SNS Sent' : 'Local Logged'}
                  </td>
                  <td className="py-2 px-3 text-slate-500 font-rail">
                    {item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
