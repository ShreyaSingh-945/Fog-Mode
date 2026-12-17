import ChaosScenario from '../models/ChaosScenario.js';

/**
 * Pluggable Railway Data Provider Adapter.
 * Currently operates strictly in SIMULATED mode for hackathon prototype honesty.
 */
export async function generateSimulatedTrainUpdate(train, latestTrustedEvent) {
  const chaos = (await ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean()) || {};
  const dataMode = process.env.RAILWAY_DATA_MODE || 'SIMULATED';

  const stops = [...train.stops].sort((a, b) => a.sequence - b.sequence);
  const currentSeq = latestTrustedEvent?.stationSequence || 1;
  const currentStop = stops.find((s) => s.sequence === currentSeq) || stops[0];
  const nextStop = stops.find((s) => s.sequence === currentSeq + 1) || currentStop;

  const fogBaseDelay =
    chaos.fogLevel === 'DENSE' ? 14 : chaos.fogLevel === 'MODERATE' ? 6 : 0;
  const extraDelay = Number(chaos.leg1ExtraDelayMins || 0);
  const baseDelay = Number(latestTrustedEvent?.reportedDelayMins || 0);

  // If ghost injection is enabled in Chaos Control Panel, generate an impossible jump payload
  if (chaos.injectGhostUpdate) {
    const farStop = stops[stops.length - 1];
    return {
      trainNumber: train.trainNumber,
      stationCode: farStop.stationCode,
      stationSequence: farStop.sequence,
      distanceKm: farStop.distanceKm + 260,
      reportedDelayMins: baseDelay + extraDelay + 10,
      reportedPlatform: chaos.forcePlatformSwitch ? '9' : farStop.defaultPlatform,
      eventTimestamp: new Date().toISOString(),
      source: 'CHAOS_INJECTOR',
      dataMode,
    };
  }

  // Only advance to nextStop if physical travel speed since last trusted event is plausible (<= 130 km/h)
  const prevKm = Number(latestTrustedEvent?.distanceKm || 0);
  const prevTimeMs = latestTrustedEvent?.eventTimestamp
    ? new Date(latestTrustedEvent.eventTimestamp).getTime()
    : Date.now() - 2 * 3600 * 1000;
  const elapsedHours = Math.max(0.01, (Date.now() - prevTimeMs) / 3600000);
  const deltaKmToNext = Math.max(0, nextStop.distanceKm - prevKm);
  const canPhysicallyReachNext =
    nextStop.sequence !== currentStop.sequence && deltaKmToNext / elapsedHours <= 130;

  const targetStop = canPhysicallyReachNext ? nextStop : currentStop;
  const chaosTargetDelay = fogBaseDelay + extraDelay;
  const computedDelay =
    chaosTargetDelay > 0 ? chaosTargetDelay : Math.max(baseDelay, 6) + (canPhysicallyReachNext ? 0 : 1);

  const platform =
    chaos.forcePlatformSwitch && targetStop.defaultPlatform
      ? String((Number(targetStop.defaultPlatform) % 8) + 1)
      : targetStop.defaultPlatform;

  return {
    trainNumber: train.trainNumber,
    stationCode: targetStop.stationCode,
    stationSequence: targetStop.sequence,
    distanceKm: targetStop.distanceKm,
    reportedDelayMins: computedDelay,
    reportedPlatform: platform,
    eventTimestamp: new Date().toISOString(),
    source: 'SIMULATED_PROVIDER',
    dataMode,
  };
}
