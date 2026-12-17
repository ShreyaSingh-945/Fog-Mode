import { formatMinutes, toMinutes } from '../utils/timeUtils.js';

const FOG_RECOVERY_FACTOR = {
  NONE: 1.0,
  MODERATE: 0.65,
  DENSE: 0.35,
};

/**
 * Feature 7: Dwell-Time Compression & Driver Recovery Forecaster.
 * Estimates recoverable delay from remaining timetable slack & compressible dwell margins.
 */
export function forecastDelayRecovery({
  train,
  currentStationSequence = 1,
  targetStationCode,
  currentDelayMins = 0,
  fogLevel = 'NONE',
}) {
  const stops = [...(train.stops || [])].sort((a, b) => a.sequence - b.sequence);
  const targetStop = stops.find((s) => s.stationCode === targetStationCode.toUpperCase());

  if (!targetStop) {
    return {
      recoverableMins: 0,
      projectedDelayMins: currentDelayMins,
      scheduledArr: null,
      projectedArr: null,
      remainingStopsCount: 0,
      assumptionsNote: 'Target station not found on timetable.',
    };
  }

  // Stops strictly between current trusted position and arrival at target interchange
  const intermediateStops = stops.filter(
    (s) => s.sequence >= currentStationSequence && s.sequence < targetStop.sequence
  );

  let totalTimetableSlack = 0;
  let totalCompressibleDwell = 0;

  for (const stop of intermediateStops) {
    totalTimetableSlack += Number(stop.slackMins || 0);
    const dwellGain = Math.max(
      0,
      Number(stop.standardDwellMins || 0) - Number(stop.minDwellMins || 0)
    );
    totalCompressibleDwell += dwellGain;
  }

  // Add arrival-leg slack leading into targetStop
  totalTimetableSlack += Number(targetStop.slackMins || 0);

  const fogFactor = FOG_RECOVERY_FACTOR[fogLevel] ?? 1.0;
  const rawRecoverable = totalTimetableSlack + totalCompressibleDwell;
  const effectiveRecoverable = Math.min(
    Math.max(0, currentDelayMins),
    Math.round(rawRecoverable * fogFactor)
  );

  const projectedDelayMins = Math.max(0, currentDelayMins - effectiveRecoverable);
  const scheduledArrMins = toMinutes(targetStop.scheduledArr, targetStop.dayOffset || 0);
  const projectedArrMins = scheduledArrMins + projectedDelayMins;

  return {
    trainNumber: train.trainNumber,
    targetStationCode: targetStop.stationCode,
    currentDelayMins,
    remainingStopsCount: intermediateStops.length,
    rawTimetableSlackMins: totalTimetableSlack,
    rawCompressibleDwellMins: totalCompressibleDwell,
    fogDampingFactor: fogFactor,
    recoverableMins: effectiveRecoverable,
    projectedDelayMins,
    scheduledArr: formatMinutes(scheduledArrMins),
    projectedArr: formatMinutes(projectedArrMins),
    scheduledArrMins,
    projectedArrMins,
    assumptionsNote: `Heuristic recovery capped at ${Math.round(
      fogFactor * 100
    )}% due to fog (${fogLevel}); assumes minimum operational dwell without unscheduled holds.`,
  };
}
