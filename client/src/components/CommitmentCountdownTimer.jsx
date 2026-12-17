import { useEffect, useState } from 'react';
import { Clock, FastForward, RotateCcw } from 'lucide-react';

function formatSecs(totalSeconds) {
  if (totalSeconds <= 0) return 'WINDOW CLOSED';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `Decide in ${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `Decide in ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export default function CommitmentCountdownTimer({ commitment, compact = false, dark = false }) {
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const [clockOffsetMins, setClockOffsetMins] = useState(0);

  const active = commitment?.active;
  const primary = commitment?.primary;
  const backup = commitment?.backup;

  useEffect(() => {
    setElapsedSecs(0);
    setClockOffsetMins(0);
  }, [active?.optionId, active?.deadlineMins, active?.remainingSeconds]);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSecs((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!active) return null;

  const liveSeconds = active.remainingSeconds - elapsedSecs - clockOffsetMins * 60;
  const isClosed = liveSeconds <= 0;
  const isUrgent = !isClosed && liveSeconds <= 8 * 60;

  return (
    <div
      className={`rounded-xl border p-4 space-y-2.5 shadow-sm ${
        dark
          ? 'border-white/20 bg-black/30 text-white'
          : isClosed
            ? 'border-red-300 bg-red-50'
            : isUrgent
              ? 'border-amber-300 bg-amber-50'
              : 'border-blue-200 bg-[#EFF5FC]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span
            className={`text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
              dark ? 'text-amber-300' : 'text-[#0B2C5F]'
            }`}
          >
            <Clock className={`h-4 w-4 ${dark ? 'text-amber-300' : 'text-[#F37021]'}`} />
            F12 · Commitment-Point Countdown ({active.optionName})
          </span>
          <p className={`text-xs mt-0.5 ${dark ? 'text-slate-200' : 'text-slate-600'}`}>
            {active.formulaNote}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`px-3.5 py-1.5 rounded-lg font-bold text-base border font-rail ${
              isClosed
                ? 'bg-red-600 border-red-700 text-white'
                : isUrgent
                  ? 'bg-[#F37021] border-[#DF6116] text-white'
                  : 'bg-[#0B2C5F] border-[#071E42] text-white'
            }`}
          >
            {formatSecs(liveSeconds)}
          </div>

          {!compact && (
            <>
              <button
                type="button"
                onClick={() => setClockOffsetMins((m) => m + 15)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                title="Fast-forward simulated clock +15m to test WINDOW CLOSED"
              >
                <FastForward className="h-3 w-3 text-[#F37021]" />
                +15m Clock
              </button>
              {clockOffsetMins > 0 && (
                <button
                  type="button"
                  onClick={() => setClockOffsetMins(0)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] text-slate-700 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {!compact && primary && backup && primary.optionId !== backup.optionId && (
        <div className="flex flex-wrap gap-3 text-[11px] text-slate-700 pt-2 border-t border-slate-200/80">
          <span>
            Leg 2 Deadline: <strong>{primary.deadlineTime}</strong> ({primary.displayText})
          </span>
          <span>
            Top Backup Deadline: <strong>{backup.deadlineTime}</strong> ({backup.displayText})
          </span>
        </div>
      )}
    </div>
  );
}
