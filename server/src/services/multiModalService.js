import Station from '../models/Station.js';
import { formatMinutes } from '../utils/timeUtils.js';

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Feature 13: Multi-Modal Escape Hatch Optimizer.
 * Uses curated station modalLinks[] when configured (e.g., CNB Metro/Bus/Cab),
 * and falls back to real coordinate-based highway Bus & Cab estimates for ANY
 * Indian Railways station pair imported from RailRadar.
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
  const dest = destinationCode.toUpperCase();
  const [station, destStation] = await Promise.all([
    Station.findOne({ code: interchangeCode.toUpperCase() }).lean(),
    Station.findOne({ code: dest }).lean(),
  ]);
  if (!station) return [];

  const arrivalMod = ((interchangeArrivalMins % 1440) + 1440) % 1440;
  const isLateNight = arrivalMod >= 22 * 60 || arrivalMod < 5 * 60 + 30;

  const fogRoadFactor = fogLevel === 'DENSE' ? 1.25 : fogLevel === 'MODERATE' ? 1.12 : 1.0;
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

    const modeFogFactor = link.mode === 'METRO' ? 1.03 : fogRoadFactor;
    const adjustedTravelMins = Math.round(Number(route.baseTravelMins) * modeFogFactor);

    const totalDoorToDoorMins = interchangeWalkMins + expectedWaitMins + adjustedTravelMins;
    const projectedDepMins = interchangeArrivalMins + interchangeWalkMins + expectedWaitMins;
    const projectedArrMins = interchangeArrivalMins + totalDoorToDoorMins;

    const timeSavedVsRailMins =
      bestRailTotalMins !== null ? Math.round(bestRailTotalMins - totalDoorToDoorMins) : null;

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
      reliabilityTier: link.mode === 'METRO' ? 'HIGH' : fogLevel === 'DENSE' ? 'MODERATE' : 'HIGH',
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

  // Coordinate-based fallback for ANY Indian station pair (real RailRadar lat/lng)
  if (
    options.length === 0 &&
    Number.isFinite(station.latitude) &&
    Number.isFinite(station.longitude) &&
    Number.isFinite(destStation?.latitude) &&
    Number.isFinite(destStation?.longitude)
  ) {
    const airKm = haversineKm(
      station.latitude,
      station.longitude,
      destStation.latitude,
      destStation.longitude
    );
    const roadKm = Math.max(10, Math.round(airKm * 1.25));

    // Only offer highway escape estimates for realistic road distance (<= 550 km)
    if (roadKm <= 550) {
      const estimates = [
        {
          mode: 'CAB',
          hubName: `${station.name} Taxi / Cab Stand`,
          walkMins: 6,
          freqMins: 8,
          avgSpeedKmh: 58,
          costInr: Math.round(350 + roadKm * 13),
          note: `Estimated ~${roadKm} km road route from live station coordinates (not a live taxi fare quote).`,
        },
        {
          mode: 'BUS',
          hubName: `${station.name} Inter-City Bus Terminal`,
          walkMins: 12,
          freqMins: 30,
          avgSpeedKmh: 42,
          costInr: Math.round(80 + roadKm * 1.9),
          note: `Estimated ~${roadKm} km express bus route from live station coordinates.`,
        },
      ];

      for (const est of estimates) {
        const interchangeWalkMins = Math.round(est.walkMins * Math.min(1.5, Number(crowdMultiplier || 1)));
        const effectiveFreqMins = Math.round(est.freqMins * nightFrequencyMult);
        const expectedWaitMins = Math.round(effectiveFreqMins * 0.5);
        const baseTravelMins = Math.round((roadKm / est.avgSpeedKmh) * 60);
        const adjustedTravelMins = Math.round(baseTravelMins * fogRoadFactor);
        const totalDoorToDoorMins = interchangeWalkMins + expectedWaitMins + adjustedTravelMins;
        const projectedDepMins = interchangeArrivalMins + interchangeWalkMins + expectedWaitMins;
        const projectedArrMins = interchangeArrivalMins + totalDoorToDoorMins;
        const timeSavedVsRailMins =
          bestRailTotalMins !== null ? Math.round(bestRailTotalMins - totalDoorToDoorMins) : null;

        options.push({
          optionId: `${est.mode}-${dest}-EST`,
          mode: est.mode,
          hubName: est.hubName,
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
          estimatedCostInr: est.costInr,
          reliabilityTier: fogLevel === 'DENSE' ? 'MODERATE' : 'HIGH',
          isLateNightAdjusted: isLateNight,
          timeSavedVsRailMins,
          recommendedWhen:
            bestRailWaitMins !== null && bestRailWaitMins >= 90
              ? `Escape option (~${roadKm} km road): rail wait ~${bestRailWaitMins}m.`
              : est.note,
          reliabilityNote: est.note,
        });
      }
    }
  }

  options.sort((a, b) => a.totalDoorToDoorMins - b.totalDoorToDoorMins);
  return options;
}
