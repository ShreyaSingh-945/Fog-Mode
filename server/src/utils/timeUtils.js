/**
 * Parses "HH:mm" plus optional dayOffset into total minutes from Day 0 00:00.
 */
export function toMinutes(hhmm, dayOffset = 0) {
  if (!hhmm || !hhmm.includes(':')) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return dayOffset * 1440 + h * 60 + m;
}

/**
 * Formats total minutes from Day 0 00:00 back to "HH:mm" (with "+1d" if past midnight).
 */
export function formatMinutes(totalMins) {
  const normalized = Math.max(0, Math.round(totalMins));
  const day = Math.floor(normalized / 1440);
  const minsOfDay = normalized % 1440;
  const hh = String(Math.floor(minsOfDay / 60)).padStart(2, '0');
  const mm = String(minsOfDay % 60).padStart(2, '0');
  return day > 0 ? `${hh}:${mm} (+${day}d)` : `${hh}:${mm}`;
}
