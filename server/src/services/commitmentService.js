import { formatMinutes } from '../utils/timeUtils.js';

/**
 * Feature 12: Commitment-Point Countdown.
 * Backward deadline: altDep - (alightBuf + altPlatWalk + safetyBuf).
 * Example: Alt leaves 18:45, total walk/safety buffer = 11m -> deadline 18:34; past 18:34 marks WINDOW CLOSED.
 */
export function evaluateCommitmentCountdown({
  optionId = 'PRIMARY_LEG2',
  optionName = 'Connecting Train',
  departureMins,
  referenceNowMins,
  alightBufMins = 2,
  platformWalkMins = 6,
  safetyBufMins = 3,
}) {
  const totalBufferMins = Number((alightBufMins + platformWalkMins + safetyBufMins).toFixed(1));
  const deadlineMins = Number((departureMins - totalBufferMins).toFixed(1));
  const remainingMins = Number((deadlineMins - referenceNowMins).toFixed(2));
  const remainingSeconds = Math.round(remainingMins * 60);

  let status = 'OPEN';
  if (remainingSeconds <= 0) {
    status = 'WINDOW_CLOSED';
  } else if (remainingMins <= 8) {
    status = 'URGENT';
  }

  const absSecs = Math.abs(remainingSeconds);
  const minsPart = Math.floor(absSecs / 60);
  const secsPart = absSecs % 60;
  const formattedRemaining =
    remainingSeconds <= 0
      ? 'WINDOW CLOSED'
      : `Decide in ${String(minsPart).padStart(2, '0')}m ${String(secsPart).padStart(2, '0')}s`;

  return {
    optionId,
    optionName,
    departureTime: formatMinutes(departureMins),
    departureMins,
    referenceTime: formatMinutes(referenceNowMins),
    referenceNowMins,
    breakdown: {
      alightBufMins,
      platformWalkMins,
      safetyBufMins,
      totalBufferMins,
    },
    deadlineTime: formatMinutes(deadlineMins),
    deadlineMins,
    remainingMins: Number(remainingMins.toFixed(1)),
    remainingSeconds,
    status,
    isFeasible: remainingSeconds > 0,
    displayText: formattedRemaining,
    formulaNote: `Deadline = ${formatMinutes(departureMins)} − (${alightBufMins}m alight + ${platformWalkMins}m walk + ${safetyBufMins}m safety) = ${formatMinutes(deadlineMins)}`,
  };
}
