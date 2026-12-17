import { Database, RadioTower, RefreshCw, ShieldCheck } from 'lucide-react';
import { formatSyncedAgo } from '../services/offlineStore';

export default function OfflinePlanView({
  bundle,
  isOnline,
  deadZoneActive,
  syncing,
  onSyncNow,
}) {
  const preAlert = bundle?.deadZonePreAlert;
  const evaluation = bundle?.evaluation;
  const plan = bundle?.contingencyPlan;

  return (
    <div
      className={`rounded-xl border p-4 shadow-sm space-y-3 ${
        !isOnline || deadZoneActive
          ? 'border-amber-300 bg-amber-50'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-[#F37021] shrink-0">
            <RadioTower className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-bold text-[#0B2C5F] text-sm">
              F8 · Dead-Zone Pre-Alerting &amp; Offline IndexedDB Contingency Bundle
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {preAlert?.message ||
                'Pre-computes risk, countdown, coach guide, and top 3 backups in IndexedDB + Service Worker before signal loss.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-medium">
            <Database className="h-3.5 w-3.5 text-emerald-600" />
            IndexedDB: {bundle?.syncedAt ? `Synced ${formatSyncedAgo(bundle.syncedAt)}` : 'Pending'}
          </span>

          {isOnline && (
            <button
              type="button"
              disabled={syncing}
              onClick={onSyncNow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Bundle Now'}
            </button>
          )}
        </div>
      </div>

      {(!isOnline || deadZoneActive) && bundle && evaluation && (
        <div className="rounded-xl border border-amber-300 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-amber-800">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              Offline Survival Contingency Snapshot Active
            </span>
            <span className="text-xs text-slate-500 font-rail">
              Snapshot: {new Date(bundle.syncedAt).toLocaleTimeString()}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-slate-500 uppercase font-bold">Cached Risk &amp; Slack</span>
              <p className="text-sm font-extrabold text-[#0B2C5F] mt-1">
                {evaluation.connectionDecision.riskLevel} ({evaluation.connectionDecision.slackMinutes}m slack)
              </p>
              <p className="text-slate-600 mt-0.5">{evaluation.connectionDecision.verdict}</p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-slate-500 uppercase font-bold">Coach &amp; FOB Guide</span>
              <p className="text-sm font-extrabold text-[#0B2C5F] mt-1">
                {plan?.coachAndFobGuide?.nearestFob || 'Main FOB'}
              </p>
              <p className="text-slate-600 mt-0.5">{plan?.coachAndFobGuide?.instruction}</p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-slate-500 uppercase font-bold">Top Cached Backup</span>
              {plan?.top3RailBackups?.[0] ? (
                <>
                  <p className="text-sm font-extrabold text-[#0B2C5F] mt-1">
                    {plan.top3RailBackups[0].trainNumber} · {plan.top3RailBackups[0].name}
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    Dep {plan.top3RailBackups[0].projectedDep} · {plan.top3RailBackups[0].eligibilityStatus}
                  </p>
                </>
              ) : (
                <p className="text-slate-500 mt-1">Check cached multi-modal escape options below.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
