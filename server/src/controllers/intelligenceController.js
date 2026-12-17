import Station from '../models/Station.js';
import Train from '../models/Train.js';
import ChaosScenario from '../models/ChaosScenario.js';
import { evaluateJourneyIntelligence } from '../services/intelligenceOrchestrator.js';
import { evaluateCorridorImpact } from '../services/corridorService.js';
import { evaluatePlatformVolatility } from '../services/platformVolatilityService.js';
import { estimateStationCongestion } from '../services/congestionService.js';
import { calculateCoachRouting } from '../services/coachRoutingService.js';
import { forecastDelayRecovery } from '../services/delayRecoveryService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const evaluateJourney = asyncHandler(async (req, res) => {
  const evaluation = await evaluateJourneyIntelligence(req.params.id);
  res.json({ ok: true, evaluation });
});

export const getTrainCorridorImpact = asyncHandler(async (req, res) => {
  const impact = await evaluateCorridorImpact(req.params.trainNumber.trim());
  if (!impact) {
    throw new ApiError(404, `Train not found: ${req.params.trainNumber}`);
  }
  res.json({ ok: true, corridorImpact: impact });
});

export const getStationVolatility = asyncHandler(async (req, res) => {
  const station = await Station.findOne({ code: req.params.code.toUpperCase() }).lean();
  if (!station) {
    throw new ApiError(404, `Station not found: ${req.params.code}`);
  }
  const chaos = await ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean();
  const volatility = evaluatePlatformVolatility({
    station,
    connectingDelayMins: Number(req.query.delay || 0),
    forcePlatformSwitch: Boolean(chaos?.forcePlatformSwitch),
  });
  res.json({ ok: true, volatility });
});

export const getStationCongestion = asyncHandler(async (req, res) => {
  const station = await Station.findOne({ code: req.params.code.toUpperCase() }).lean();
  if (!station) {
    throw new ApiError(404, `Station not found: ${req.params.code}`);
  }
  const chaos = await ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean();
  const congestion = await estimateStationCongestion({
    station,
    chaosCrowdMultiplier: chaos?.crowdMultiplier || 1.0,
  });
  res.json({ ok: true, congestion });
});

export const evaluateCoachRoutingEndpoint = asyncHandler(async (req, res) => {
  const { trainNumber, stationCode, coach, walkSpeedFactor } = req.body || {};
  const [train, station] = await Promise.all([
    Train.findOne({ trainNumber }).lean(),
    Station.findOne({ code: String(stationCode || '').toUpperCase() }).lean(),
  ]);
  if (!train || !station) {
    throw new ApiError(404, 'Valid trainNumber and stationCode are required');
  }
  const coachRouting = calculateCoachRouting({
    train,
    station,
    coachCode: coach,
    walkSpeedFactor,
  });
  res.json({ ok: true, coachRouting });
});

export const evaluateRecoveryEndpoint = asyncHandler(async (req, res) => {
  const { trainNumber, targetStationCode, currentDelayMins, fogLevel } = req.body || {};
  const train = await Train.findOne({ trainNumber }).lean();
  if (!train) {
    throw new ApiError(404, `Train not found: ${trainNumber}`);
  }
  const recovery = forecastDelayRecovery({
    train,
    targetStationCode: targetStationCode || 'CNB',
    currentDelayMins: Number(currentDelayMins || 0),
    fogLevel: fogLevel || 'NONE',
  });
  res.json({ ok: true, recovery });
});
