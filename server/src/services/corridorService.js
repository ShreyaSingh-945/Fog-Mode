import Corridor from '../models/Corridor.js';
import Train from '../models/Train.js';
import TrainStatusEvent from '../models/TrainStatusEvent.js';
import ChaosScenario from '../models/ChaosScenario.js';

/**
 * Feature 1: Correlated Corridor & Domino Delay Predictor.
 * Evaluates shared-corridor disruption exposure and heuristic domino delay impact.
 */
export async function evaluateCorridorImpact(trainNumber) {
  const [train, corridors, allTrains, chaos] = await Promise.all([
    Train.findOne({ trainNumber }).lean(),
    Corridor.find().lean(),
    Train.find().lean(),
    ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean(),
  ]);

  if (!train) return null;

  const corridor = corridors.find((c) => c.corridorId === train.corridorId);
  const corridorTrains = allTrains.filter((t) => t.corridorId === train.corridorId);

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

  const extraChaosDelay = chaos?.corridorDisruption
    ? Math.max(18, Number(chaos?.leg1ExtraDelayMins || 0))
    : Number(chaos?.leg1ExtraDelayMins || 0);

  const maxCorridorDelay = Math.max(
    extraChaosDelay,
    ...trainDelays.map((d) => d.delayMins)
  );

  const avgSegmentWeight = corridor?.sharedSegments?.length
    ? corridor.sharedSegments.reduce((sum, s) => sum + Number(s.congestionWeight || 0.5), 0) /
      corridor.sharedSegments.length
    : 0.5;

  const decay = Number(corridor?.baseDisruptionDecay || 0.6);
  const estimatedDominoDelayMins =
    maxCorridorDelay >= 12 || chaos?.corridorDisruption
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
    corridorId: train.corridorId,
    corridorName: corridor?.name || train.corridorId,
    corridorDisruptionActive: Boolean(chaos?.corridorDisruption || estimatedDominoDelayMins >= 6),
    severity,
    estimatedDominoDelayMins,
    sharedCorridorTrains: trainDelays,
    deadZones: corridor?.deadZones || [],
    methodologyNote:
      'Heuristic shared-segment decay model (not statistically calibrated railway correlation).',
  };
}
