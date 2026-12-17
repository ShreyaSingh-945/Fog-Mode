import Train from '../models/Train.js';
import { toMinutes } from '../utils/timeUtils.js';

/**
 * Feature 6: Station Congestion & FOB Bottleneck Estimator.
 * Estimates footbridge queueing multiplier from overlapping arrivals & demo crowd conditions.
 */
export async function estimateStationCongestion({
  station,
  targetTimeMins = 1295, // default ~21:35
  chaosCrowdMultiplier = 1.0,
}) {
  const stationCode = station.code.toUpperCase();
  const trainsAtStation = await Train.find({ 'stops.stationCode': stationCode }).lean();

  // Count overlapping train arrivals within ±25 mins of target interchange time
  const overlappingTrains = [];
  for (const t of trainsAtStation) {
    const stop = t.stops.find((s) => s.stationCode === stationCode);
    if (!stop) continue;
    const stopMins = toMinutes(stop.scheduledArr, stop.dayOffset || 0);
    if (Math.abs(stopMins - targetTimeMins) <= 25) {
      overlappingTrains.push({
        trainNumber: t.trainNumber,
        name: t.name,
        scheduledArr: stop.scheduledArr,
      });
    }
  }

  const overlapCount = Math.max(1, overlappingTrains.length);
  const fobCapPerMin = Number(station.fobCapacityPerMin || 40);
  const baseline = Number(station.crowdBaseline || 1.0);
  const effectiveCrowd = Number(chaosCrowdMultiplier || 1.0);

  // Queueing load vs 5-minute FOB discharge window
  const estimatedPeakHeadcount = Math.round(overlapCount * 165 * baseline * effectiveCrowd);
  const dischargeCap5Min = fobCapPerMin * 5;
  const loadRatio = estimatedPeakHeadcount / Math.max(50, dischargeCap5Min);

  const congestionMultiplier = Number(Math.min(2.2, Math.max(1.0, loadRatio)).toFixed(2));
  const baseCrossPlatformMins = 3.0;
  const bottleneckExtraMins = Number(
    (baseCrossPlatformMins * (congestionMultiplier - 1.0)).toFixed(1)
  );

  const level =
    congestionMultiplier >= 1.65
      ? 'SEVERE'
      : congestionMultiplier >= 1.3
        ? 'BUSY'
        : 'NORMAL';

  return {
    stationCode,
    overlappingArrivalsCount: overlapCount,
    overlappingTrains,
    fobCapacityPerMin: fobCapPerMin,
    estimatedPeakHeadcount,
    congestionMultiplier,
    bottleneckExtraMins,
    level,
    disclaimer: 'Estimated from simulated schedule overlap & configured FOB capacity.',
  };
}
