import Corridor from '../models/Corridor.js';
import Train from '../models/Train.js';
import TrainStatusEvent from '../models/TrainStatusEvent.js';
import ChaosScenario from '../models/ChaosScenario.js';

/**
 * Feature 1: Correlated Corridor & Domino Delay Predictor.
 * For curated demo corridors, uses configured shared segments.
 * For live RailRadar trains (corridorId === 'RAILRADAR-LIVE'), dynamically derives peers
 * from actual overlapping stops (>= 2 shared stations) so unrelated trains across India
 * are never grouped together.
 */
export async function evaluateCorridorImpact(trainNumber, options = {}) {
  const useChaos = options.useChaos ?? true;
  const [train, corridors, allTrains, chaos] = await Promise.all([
    Train.findOne({ trainNumber }).lean(),
    Corridor.find().lean(),
    Train.find().lean(),
    useChaos ? ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean() : Promise.resolve(null),
  ]);

  if (!train) return null;

  const isLiveDynamic = train.corridorId === 'RAILRADAR-LIVE' || train.dataSourceLabel === 'RAILRADAR_LIVE';
  const corridor = isLiveDynamic ? null : corridors.find((c) => c.corridorId === train.corridorId);

  let corridorTrains;
  let effectiveCorridorId = train.corridorId;
  let effectiveCorridorName = corridor?.name || train.corridorId;

  if (isLiveDynamic) {
    const targetStopSet = new Set((train.stops || []).map((s) => String(s.stationCode).toUpperCase()));
    corridorTrains = allTrains.filter((other) => {
      if (other.trainNumber === train.trainNumber) return true;
      const shared = (other.stops || []).filter((s) =>
        targetStopSet.has(String(s.stationCode).toUpperCase())
      );
      return shared.length >= 2;
    });
    const first = train.stops?.[0]?.stationCode || 'ORG';
    const last = train.stops?.[train.stops.length - 1]?.stationCode || 'DST';
    effectiveCorridorId = `LIVE-${first}-${last}`;
    effectiveCorridorName = `Live Shared Route (${first} ↔ ${last})`;
  } else {
    corridorTrains = allTrains.filter((t) => t.corridorId === train.corridorId);
  }

  // Gather latest TRUSTED delay for each train on this corridor
  const trainDelays = await Promise.all(
    corridorTrains.map(async (t) => {
      const latest = await TrainStatusEvent.findOne({
        trainNumber: t.trainNumber,
        trustStatus: 'TRUSTED',
      })
        .sort({ eventTimestamp: -1, createdAt: -1 })
        .lean();
      return {
        trainNumber: t.trainNumber,
        name: t.name,
        delayMins: Number(latest?.reportedDelayMins || 0),
      };
    })
  );

  const extraChaosDelay = useChaos && chaos?.corridorDisruption
    ? Math.max(18, Number(chaos?.leg1ExtraDelayMins || 0))
    : useChaos
      ? Number(chaos?.leg1ExtraDelayMins || 0)
      : 0;

  const maxCorridorDelay = Math.max(
    extraChaosDelay,
    ...trainDelays.map((d) => d.delayMins)
  );

  const avgSegmentWeight = corridor?.sharedSegments?.length
    ? corridor.sharedSegments.reduce((sum, s) => sum + Number(s.congestionWeight || 0.5), 0) /
      corridor.sharedSegments.length
    : 0.5;

  const decay = Number(corridor?.baseDisruptionDecay || 0.55);
  const estimatedDominoDelayMins =
    maxCorridorDelay >= 12 || (useChaos && chaos?.corridorDisruption)
      ? Math.round(maxCorridorDelay * avgSegmentWeight * decay)
      : 0;

  const severity =
    estimatedDominoDelayMins >= 15
      ? 'HIGH'
      : estimatedDominoDelayMins >= 6
        ? 'MODERATE'
        : 'LOW';

  return {
    trainNumber,
    corridorId: effectiveCorridorId,
    corridorName: effectiveCorridorName,
    corridorDisruptionActive: Boolean(
      (useChaos && chaos?.corridorDisruption) || estimatedDominoDelayMins >= 6
    ),
    severity,
    estimatedDominoDelayMins,
    sharedCorridorTrains: trainDelays,
    deadZones: corridor?.deadZones || [],
    methodologyNote: isLiveDynamic
      ? 'Dynamic live route-overlap correlation (shared >= 2 stops across tracked trains).'
      : 'Heuristic shared-segment decay model (not statistically calibrated railway correlation).',
  };
}
