import { Bell, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';

const STATE_STYLES = {
  SAFE: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  WATCH: 'border-blue-200 bg-blue-50 text-blue-900',
  AT_RISK: 'border-amber-300 bg-amber-50 text-amber-900',
  MISSED: 'border-red-300 bg-red-50 text-red-900',
};

const STATE_PILL = {
  SAFE: 'bg-emerald-600 text-white',
  WATCH: 'bg-[#0B2C5F] text-white',
  AT_RISK: 'bg-amber-600 text-white',
  MISSED: 'bg-red-600 text-white',
};

export default function AlertBanner({ alertState, drawerOpen, onToggleDrawer }) {
  if (!alertState) return null;

  const style = STATE_STYLES[alertState.currentState] || STATE_STYLES.SAFE;
  const pill = STATE_PILL[alertState.currentState] || STATE_PILL.SAFE;

  return (
    <div
      className={`rounded-xl border px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 ${style}`}
    >
      <div className="flex items-center gap-3 text-xs sm:text-sm">
        <Bell className="h-4 w-4 shrink-0" />
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[11px] font-extrabold uppercase px-2 py-0.5 rounded ${pill}`}>
            Alert status: {alertState.currentState}
          </span>
          <span className="font-medium">
            {alertState.reason || 'Hysteresis anti-flapping active.'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Suppressed: <strong>{alertState.suppressedCount ?? 0}</strong>
        </span>
        <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold">
          SNS Alerts: <strong>{alertState.snsDispatchedCount ?? 0}</strong>
        </span>
        <button
          type="button"
          onClick={onToggleDrawer}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-white font-semibold cursor-pointer"
        >
          Alert History
          {drawerOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
