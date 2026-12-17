import Station from '../models/Station.js';
import { formatMinutes } from '../utils/timeUtils.js';

/**
 * Feature 13: Multi-Modal Escape Hatch Optimizer.
 * Evaluates Metro, Bus, and Cab options from the interchange station to final destination
 * using station modalLinks[], interchange walk, frequency wait, and fog/time-of-day factors.
 */
export async function evaluateMultiModalEscapes({
  interchangeCode,
  destinationCode,
  interchangeArrivalMins,
  fogLevel = 'NONE',
  crowdMultiplier = 1.0,
  bestRailWaitMins = null,
  bestRailTotalMins = null,
}) {
  const station = await Station.findOne({ code: interchangeCode.toUpperCase() }).lean();
  if (!station) return [];

  const dest = destinationCode.toUpperCase();
  const arrivalMod = ((interchangeArrivalMins % 1440) + 1440) % 1440;
  const isLateNight = arrivalMod >= 22 * 60 || arrivalMod < 5 * 60 + 30;

  const fogRoadFactor = fogLevel === 'DENSE' ? 1.22 : fogLevel === 'MODERATE' ? 1.1 : 1.0;
  const nightFrequencyMult = isLateNight ? 1.5 : 1.0;

  const options = [];

  for (const link of station.modalLinks || []) {
    const route = (link.routes || []).find((r) => r.destinationCode === dest);
    if (!route) continue;

    const interchangeWalkMins = Math.round(
      Number(link.interchangeWalkMins || 6) * Math.min(1.5, Number(crowdMultiplier || 1))
    );
    const effectiveFreqMins = Math.round(Number(route.frequencyMins || 15) * nightFrequencyMult);
    const expectedWaitMins = Math.round(effectiveFreqMins * 0.5);

    // Metro is largely fog-resilient; Bus/Cab face highway fog factor
    const modeFogFactor = link.mode === 'METRO' ? 1.03 : fogRoadFactor;
    const adjustedTravelMins = Math.round(Number(route.baseTravelMins) * modeFogFactor);

    const totalDoorToDoorMins = interchangeWalkMins + expectedWaitMins + adjustedTravelMins;
    const projectedDepMins = interchangeArrivalMins + interchangeWalkMins + expectedWaitMins;
    const projectedArrMins = interchangeArrivalMins + totalDoorToDoorMins;

    const timeSavedVsRailMins =
      bestRailTotalMins !== null ? Math.round(bestRailTotalMins - totalDoorToDoorMins) : null;

    const reliabilityTier =
      link.mode === 'METRO'
        ? 'HIGH'
        : fogLevel === 'DENSE'
          ? 'MODERATE'
          : 'HIGH';

    options.push({
      optionId: `${link.mode}-${dest}`,
      mode: link.mode,
      hubName: link.hubName,
      fromStation: station.code,
      destinationStation: dest,
      interchangeWalkMins,
      expectedWaitMins,
      frequencyMins: effectiveFreqMins,
      adjustedTravelMins,
      totalDoorToDoorMins,
      projectedDep: formatMinutes(projectedDepMins),
      projectedArr: formatMinutes(projectedArrMins),
      projectedDepMins,
      projectedArrMins,
      estimatedCostInr: route.estimatedCostInr,
      reliabilityTier,
      isLateNightAdjusted: isLateNight,
      timeSavedVsRailMins,
      recommendedWhen:
        bestRailWaitMins !== null && bestRailWaitMins >= 90
          ? `Recommended escape: rail backups require ~${bestRailWaitMins}m wait${
              timeSavedVsRailMins > 0 ? ` (saves ~${timeSavedVsRailMins}m)` : ''
            }.`
          : route.reliabilityNote,
      reliabilityNote: route.reliabilityNote,
    });
  }

  options.sort((a, b) => a.totalDoorToDoorMins - b.totalDoorToDoorMins);
  return options;
}
