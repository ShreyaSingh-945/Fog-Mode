import Journey from '../models/Journey.js';
import Train from '../models/Train.js';
import Station from '../models/Station.js';
import ChaosScenario from '../models/ChaosScenario.js';
import { getTrainTrustSnapshot } from './feedValidationService.js';
import { forecastDelayRecovery } from './delayRecoveryService.js';
import { evaluateCorridorImpact } from './corridorService.js';
import { calculateCoachRouting } from './coachRoutingService.js';
import { evaluatePlatformVolatility } from './platformVolatilityService.js';
import { estimateStationCongestion } from './congestionService.js';
import { evaluateGroupTransfer } from './groupTransferService.js';
import { formatMinutes, toMinutes } from '../utils/timeUtils.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Coordinates the Journey Intelligence Pipeline (Phase 5 Core: F5 -> F7 -> F1 -> F2/F3/F6/F14 -> Slack & Risk).
 */
export async function evaluateJourneyIntelligence(journeyId) {
  const journey = await Journey.findById(journeyId).populate('groupProfileId');
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${journeyId}`);
  }

  const [train1, train2, interchangeStation, chaos] = await Promise.all([
    Train.findOne({ trainNumber: journey.leg1.trainNumber }).lean(),
    Train.findOne({ trainNumber: journey.leg2.trainNumber }).lean(),
    Station.findOne({ code: journey.leg1.alightingStation }).lean(),
    ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean(),
  ]);

  if (!train1 || !train2 || !interchangeStation) {
    throw new ApiError(404, 'Required train or interchange station data missing');
  }

  const activeChaos = chaos || {
    fogLevel: 'NONE',
    leg1ExtraDelayMins: 0,
    corridorDisruption: false,
    forcePlatformSwitch: false,
    crowdMultiplier: 1.0,
  };

  // 1. F5: Trusted telemetry snapshots (never poisoned by QUARANTINED updates)
  const [leg1Trust, leg2Trust] = await Promise.all([
    getTrainTrustSnapshot(train1.trainNumber),
    getTrainTrustSnapshot(train2.trainNumber),
  ]);

  const fogBaseDelay =
    activeChaos.fogLevel === 'DENSE' ? 14 : activeChaos.fogLevel === 'MODERATE' ? 6 : 0;

  const leg1EffectiveCurrentDelay = Math.max(
    Number(leg1Trust.trustedState?.reportedDelayMins || 0),
    fogBaseDelay + Number(activeChaos.leg1ExtraDelayMins || 0)
  );

  // 2. F7: Dwell-time compression & driver recovery on Leg 1
  const leg1CurrentSeq = leg1Trust.trustedState?.stationSequence || 1;
  const recovery = forecastDelayRecovery({
    train: train1,
    currentStationSequence: leg1CurrentSeq,
    targetStationCode: journey.leg1.alightingStation,
    currentDelayMins: leg1EffectiveCurrentDelay,
    fogLevel: activeChaos.fogLevel,
  });

  // 3. F1: Corridor domino impact on Leg 1 & Leg 2
  const [leg1CorridorImpact, leg2CorridorImpact] = await Promise.all([
    evaluateCorridorImpact(train1.trainNumber),
    evaluateCorridorImpact(train2.trainNumber),
  ]);

  const leg2BaseDelay = Number(leg2Trust.trustedState?.reportedDelayMins || 0);
  const leg2Stop = train2.stops.find(
    (s) => s.stationCode === journey.leg2.boardingStation
  );
  const leg2ScheduledDepMins = toMinutes(leg2Stop.scheduledDep, leg2Stop.dayOffset || 0);
  // Handle midnight wrap if leg2 scheduled departure looks earlier than leg1 scheduled arrival
  const adjustedLeg2SchedDepMins =
    leg2ScheduledDepMins < recovery.scheduledArrMins
      ? leg2ScheduledDepMins + 1440
      : leg2ScheduledDepMins;

  const leg2DominoDelay =
    leg2CorridorImpact?.corridorDisruptionActive &&
    train2.corridorId === train1.corridorId
      ? Math.round((leg2CorridorImpact.estimatedDominoDelayMins || 0) * 0.5)
      : 0;
  const leg2ProjectedDepMins = adjustedLeg2SchedDepMins + leg2BaseDelay + leg2DominoDelay;

  // 4. F2: Coach-to-Footbridge micro-routing (uses solo base speed here; F14 scales for group)
  const coachRouting = calculateCoachRouting({
    train: train1,
    station: interchangeStation,
    coachCode: journey.leg1.coach,
    walkSpeedFactor: 1.0,
  });

  // 5. F6: Station congestion & FOB bottleneck
  const congestion = await estimateStationCongestion({
    station: interchangeStation,
    targetTimeMins: recovery.projectedArrMins % 1440,
    chaosCrowdMultiplier: activeChaos.crowdMultiplier,
  });

  // 6. F3: Platform-switch volatility guard
  const platformVolatility = evaluatePlatformVolatility({
    station: interchangeStation,
    connectingDelayMins: leg2BaseDelay + leg2DominoDelay,
    forcePlatformSwitch: activeChaos.forcePlatformSwitch,
  });

  // 7. F14: Companion & Group-Transfer Synchronizer
  const groupTransfer = evaluateGroupTransfer({
    groupProfile: journey.groupProfileId,
    baseCoachWalkMins: coachRouting.walkTimeMins,
    baseCrossOverMins: 3.0,
    congestionMultiplier: congestion.congestionMultiplier,
  });

  // 8. Core Slack Minutes & Connection Risk Engine
  const totalTransferMins = Number(
    (groupTransfer.groupWalkMins + platformVolatility.extraBufferMins).toFixed(1)
  );
  const rawGapMins = leg2ProjectedDepMins - recovery.projectedArrMins;
  const slackMinutes = Number((rawGapMins - totalTransferMins).toFixed(1));

  let riskLevel = 'SAFE';
  let riskScore = 15;
  if (slackMinutes < 0) {
    riskLevel = 'MISSED';
    riskScore = 95;
  } else if (slackMinutes < 6) {
    riskLevel = 'AT_RISK';
    riskScore = Math.min(90, Math.round(85 - slackMinutes * 3));
  } else if (slackMinutes < 14) {
    riskLevel = 'TIGHT';
    riskScore = Math.round(62 - (slackMinutes - 6) * 2.5);
  } else {
    riskLevel = 'SAFE';
    riskScore = Math.max(8, Math.round(35 - Math.min(27, slackMinutes - 14)));
  }

  const evaluation = {
    evaluatedAt: new Date().toISOString(),
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    interchangeStation: {
      code: interchangeStation.code,
      name: interchangeStation.name,
    },
    leg1Summary: {
      trainNumber: train1.trainNumber,
      name: train1.name,
      scheduledArr: recovery.scheduledArr,
      projectedArr: formatMinutes(recovery.projectedArrMins),
      effectiveCurrentDelayMins: leg1EffectiveCurrentDelay,
      projectedDelayMins: recovery.projectedDelayMins,
      trustStatus: leg1Trust.trustedState ? 'TRUSTED' : 'NO_BASELINE',
      quarantineAlertActive: leg1Trust.quarantineAlertActive,
      freshness: leg1Trust.freshness,
    },
    leg2Summary: {
      trainNumber: train2.trainNumber,
      name: train2.name,
      scheduledDep: formatMinutes(adjustedLeg2SchedDepMins),
      projectedDep: formatMinutes(leg2ProjectedDepMins),
      baseDelayMins: leg2BaseDelay,
      corridorDominoDelayMins: leg2DominoDelay,
    },
    connectionDecision: {
      rawGapMins: Number(rawGapMins.toFixed(1)),
      totalTransferMins,
      slackMinutes,
      riskLevel,
      riskScore,
      verdict:
        riskLevel === 'MISSED'
          ? `Connection likely MISSED (${slackMinutes}m slack). Switch to backup plan.`
          : riskLevel === 'AT_RISK'
            ? `Connection AT RISK (only ${slackMinutes}m slack after transfer buffers).`
            : riskLevel === 'TIGHT'
              ? `Tight connection (${slackMinutes}m slack). Follow coach & FOB prep.`
              : `Safe connection (${slackMinutes}m slack available).`,
    },
    modules: {
      f1Corridor: leg1CorridorImpact,
      f2CoachRouting: coachRouting,
      f3PlatformVolatility: platformVolatility,
      f6Congestion: congestion,
      f7DelayRecovery: recovery,
      f14GroupTransfer: groupTransfer,
    },
    assumptionsDisclaimer:
      'Slack minutes and risk use explainable heuristics on simulated railway data and demo station geometry.',
  };

  journey.latestEvaluation = evaluation;
  await journey.save();

  return evaluation;
}
