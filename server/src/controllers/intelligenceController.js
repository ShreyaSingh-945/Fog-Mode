import Station from '../models/Station.js';
import Train from '../models/Train.js';
import Journey from '../models/Journey.js';
import ChaosScenario from '../models/ChaosScenario.js';
import { evaluateJourneyIntelligence } from '../services/intelligenceOrchestrator.js';
import { evaluateCorridorImpact } from '../services/corridorService.js';
import { evaluatePlatformVolatility } from '../services/platformVolatilityService.js';
import { estimateStationCongestion } from '../services/congestionService.js';
import { calculateCoachRouting } from '../services/coachRoutingService.js';
import { forecastDelayRecovery } from '../services/delayRecoveryService.js';
import { evaluateBoardingAlternatives } from '../services/boardingFeasibilityService.js';
import {
  applyCrowdLoadBalancing,
  resetCrowdLoadTracker,
  simulateCrowdBatchDistribution,
} from '../services/loadBalanceService.js';
import { evaluateMultiModalEscapes } from '../services/multiModalService.js';
import { evaluateAsymmetricRegret } from '../services/regretService.js';
import { evaluateCommitmentCountdown } from '../services/commitmentService.js';
import {
  dispatchManualTestSns,
  getJourneyAlerts,
  simulateOscillationTest,
} from '../services/alertHysteresisService.js';
import { generateOfflineContingencyBundle } from '../services/offlineBundleService.js';
import { toMinutes } from '../utils/timeUtils.js';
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

export const evaluateAlternativesEndpoint = asyncHandler(async (req, res) => {
  const {
    journeyId,
    ticketClass,
    interchangeArrivalTime = '21:45',
    transferNeededMins = 8,
    simulateUsersBatch = 0,
  } = req.body || {};

  let journey = journeyId ? await Journey.findById(journeyId).lean() : null;
  if (!journey) {
    journey = await Journey.findOne().sort({ createdAt: -1 }).lean();
  }
  if (!journey) {
    throw new ApiError(404, 'No journey found to evaluate alternatives');
  }

  const overriddenJourney = ticketClass
    ? { ...journey, leg1: { ...journey.leg1, ticketClass: ticketClass.toUpperCase() } }
    : journey;

  const chaos = await ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean();
  const arrivalMins = toMinutes(interchangeArrivalTime, 0);
  const windowKey = `${overriddenJourney.leg1.alightingStation}-${overriddenJourney.leg2.destinationStation}-EVENING`;

  const raw = await evaluateBoardingAlternatives({
    journey: overriddenJourney,
    interchangeArrivalMins: arrivalMins,
    transferNeededMins: Number(transferNeededMins),
    corridorDisruptionActive: Boolean(chaos?.corridorDisruption),
  });

  if (Number(simulateUsersBatch) > 0) {
    const simResult = await simulateCrowdBatchDistribution({
      candidates: raw,
      userCount: Number(simulateUsersBatch),
      windowKey,
    });
    return res.json({
      ok: true,
      simulation: simResult,
      alternatives: simResult.updatedOptions,
    });
  }

  const alternatives = await applyCrowdLoadBalancing(raw, { windowKey });
  res.json({ ok: true, alternatives });
});

export const resetAlternativesLoadEndpoint = asyncHandler(async (req, res) => {
  const windowKey = req.body?.windowKey || 'CNB-PRYJ-EVENING';
  await resetCrowdLoadTracker({ windowKey });
  res.json({ ok: true, message: 'Alternative load tracker reset to baseline', windowKey });
});

export const evaluateMultiModalEndpoint = asyncHandler(async (req, res) => {
  const {
    interchangeCode = 'CNB',
    destinationCode = 'PRYJ',
    interchangeArrivalTime = '21:45',
    fogLevel = 'NONE',
    crowdMultiplier = 1.0,
    bestRailWaitMins = 120,
    bestRailTotalMins = 240,
  } = req.body || {};

  const options = await evaluateMultiModalEscapes({
    interchangeCode,
    destinationCode,
    interchangeArrivalMins: toMinutes(interchangeArrivalTime, 0),
    fogLevel,
    crowdMultiplier: Number(crowdMultiplier),
    bestRailWaitMins: Number(bestRailWaitMins),
    bestRailTotalMins: Number(bestRailTotalMins),
  });

  res.json({ ok: true, multiModalOptions: options });
});

export const evaluateRegretEndpoint = asyncHandler(async (req, res) => {
  const {
    waitTimeToNextServiceMins = 30,
    missedTime = '21:45',
    consequenceType = 'routine',
    slackMinutes = -2,
  } = req.body || {};

  const regret = evaluateAsymmetricRegret({
    waitTimeToNextServiceMins: Number(waitTimeToNextServiceMins),
    missedTimeMins: toMinutes(missedTime, 0),
    consequenceType,
    slackMinutes: Number(slackMinutes),
  });

  res.json({ ok: true, regret });
});

export const evaluateCommitmentEndpoint = asyncHandler(async (req, res) => {
  const {
    optionId = 'ALT-01',
    optionName = 'Backup Train',
    departureTime = '18:45',
    referenceTime = '18:25',
    alightBufMins = 2,
    platformWalkMins = 6,
    safetyBufMins = 3,
  } = req.body || {};

  const commitment = evaluateCommitmentCountdown({
    optionId,
    optionName,
    departureMins: toMinutes(departureTime, 0),
    referenceNowMins: toMinutes(referenceTime, 0),
    alightBufMins: Number(alightBufMins),
    platformWalkMins: Number(platformWalkMins),
    safetyBufMins: Number(safetyBufMins),
  });

  res.json({ ok: true, commitment });
});

export const getJourneyAlertsEndpoint = asyncHandler(async (req, res) => {
  const alerts = await getJourneyAlerts(req.params.id);
  res.json({ ok: true, alertState: alerts });
});

export const testSnsAlertEndpoint = asyncHandler(async (req, res) => {
  const { journeyId, simulateOscillation } = req.body || {};
  let targetJourneyId = journeyId;
  if (!targetJourneyId) {
    const first = await Journey.findOne().sort({ createdAt: -1 }).lean();
    if (!first) throw new ApiError(404, 'No journey found');
    targetJourneyId = first._id;
  }

  if (simulateOscillation) {
    const result = await simulateOscillationTest(targetJourneyId);
    return res.json({ ok: true, ...result });
  }

  const result = await dispatchManualTestSns(targetJourneyId);
  res.json(result);
});

export const getOfflineBundleEndpoint = asyncHandler(async (req, res) => {
  const bundle = await generateOfflineContingencyBundle(req.params.id);
  res.json({ ok: true, bundle });
});
