import { Bus, Car, Clock, Footprints, Navigation, Sparkles, Timer, TrainFront, Wallet, Zap } from 'lucide-react';

const MODE_ICON = {
  METRO: TrainFront,
  BUS: Bus,
  CAB: Car,
};

export default function EscapeHatchDrawer({ options = [], interchangeCode, destinationCode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-700 shrink-0">
            <Navigation className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-[#0B2C5F] flex items-center gap-1.5">
              F13 · Multi-Modal Escape Hatch Optimizer ({interchangeCode} → {destinationCode})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compares Metro, Bus, and Cab door-to-door ETAs (interchange walk + frequency wait + fog factor).
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-[#0B2C5F] border border-blue-200">
          <Sparkles className="h-3.5 w-3.5 text-[#F37021]" />
          Escape Matrix
        </span>
      </div>

      {options.length === 0 ? (
        <p className="text-sm text-slate-500">
          No multi-modal escape routes configured for {interchangeCode} → {destinationCode}.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {options.map((opt, idx) => {
            const Icon = MODE_ICON[opt.mode] || Car;
            const savesTime = opt.timeSavedVsRailMins !== null && opt.timeSavedVsRailMins > 0;

            return (
              <div
                key={opt.optionId}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  idx === 0
                    ? 'border-[#0B2C5F]/40 bg-[#EFF5FC]'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#0B2C5F]">
                    <span className="h-7 w-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                      <Icon className="h-4 w-4 text-[#F37021]" />
                    </span>
                    {opt.mode} {idx === 0 ? '· Fastest' : ''}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0B2C5F] bg-white px-2.5 py-0.5 rounded border border-slate-200 font-rail">
                    <Wallet className="h-3 w-3 text-[#F37021]" />
                    ₹{opt.estimatedCostInr}
                  </span>
                </div>

                <p className="text-sm font-bold text-slate-900">{opt.hubName}</p>

                <div className="text-xs text-slate-700 space-y-1 tabular-nums">
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#0B2C5F]" />
                    Door-to-Door: <strong className="text-[#0B2C5F]">{opt.totalDoorToDoorMins}m</strong> · ETA{' '}
                    <strong className="text-emerald-700 font-rail">{opt.projectedArr}</strong>
                  </p>
                  <p className="text-slate-500 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Footprints className="h-3 w-3" /> {opt.interchangeWalkMins}m walk
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Timer className="h-3 w-3" /> ~{opt.expectedWaitMins}m wait
                    </span>
                    <span>• {opt.adjustedTravelMins}m ride</span>
                  </p>
                </div>

                {savesTime && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <Zap className="h-3 w-3 text-emerald-700" />
                    Saves ~{opt.timeSavedVsRailMins}m vs Rail Backup
                  </span>
                )}

                <p className="text-[11px] text-slate-600">{opt.recommendedWhen}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
