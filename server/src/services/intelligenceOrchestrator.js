import Journey from '../models/Journey.js';
import Train from '../models/Train.js';
import Station from '../models/Station.js';
import Corridor from '../models/Corridor.js';
import ChaosScenario from '../models/ChaosScenario.js';
import { getTrainTrustSnapshot } from './feedValidationService.js';
import { forecastDelayRecovery } from './delayRecoveryService.js';
import { evaluateCorridorImpact } from './corridorService.js';
import { calculateCoachRouting } from './coachRoutingService.js';
import { evaluatePlatformVolatility } from './platformVolatilityService.js';
import { estimateStationCongestion } from './congestionService.js';
import { evaluateGroupTransfer } from './groupTransferService.js';
import { evaluateBoardingAlternatives } from './boardingFeasibilityService.js';
import { applyCrowdLoadBalancing } from './loadBalanceService.js';
import { evaluateMultiModalEscapes } from './multiModalService.js';
import { evaluateAsymmetricRegret } from './regretService.js';
import { evaluateCommitmentCountdown } from './commitmentService.js';
import { processAlertHysteresis } from './alertHysteresisService.js';
import { fetchStationWeather } from './weatherService.js';
import { formatMinutes, toMinutes } from '../utils/timeUtils.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * F11: Determines the Cognitive Load & Panic-Adaptive UI mode (PLAN / PREPARE / SPRINT).
 */
function resolveUiMode({ slackMinutes, riskLevel, uiModeOverride }) {
  let recommendedMode = 'PLAN';
  if (riskLevel === 'MISSED' || slackMinutes < 0 || (riskLevel === 'AT_RISK' && slackMinutes < 4)) {
    recommendedMode = 'SPRINT';
  } else if (riskLevel === 'AT_RISK' || riskLevel === 'TIGHT' || slackMinutes < 14) {
    recommendedMode = 'PREPARE';
  }

  const override = (uiModeOverride || 'AUTO').toUpperCase();
  const activeMode = ['PLAN', 'PREPARE', 'SPRINT'].includes(override) ? override : recommendedMode;

  const modeReason =
    override !== 'AUTO'
      ? `Manual UI override active (${override}); engine recommends ${recommendedMode}.`
      : activeMode === 'SPRINT'
        ? `Critical slack (${slackMinutes}m) -> UI stripped to 1-action SPRINT mode.`
        : activeMode === 'PREPARE'
          ? `Tight/At-Risk buffer (${slackMinutes}m) -> UI focused on coach routing & backup readiness.`
          : `Comfortable slack (${slackMinutes}m) -> full analytical PLAN mode.`;

  return {
    activeMode,
    recommendedMode,
    override,
    modeReason,
  };
}

/**
 * Coordinates the Complete F1-F15 Journey Intelligence Pipeline:
 * F5 -> F7 -> F1 -> (F2, F3, F6, F14) -> Slack & Risk -> (F9, F15, F13, F12) -> F10 -> F4 -> F11 -> F8
 */
export async function evaluateJourneyIntelligence(journeyId) {
  const journey = await Journey.findById(journeyId).populate('groupProfileId');
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${journeyId}`);
  }

  const [train1, train2, interchangeStation, corridor, chaos] = await Promise.all([
    Train.findOne({ trainNumber: journey.leg1.trainNumber }).lean(),
    Train.findOne({ trainNumber: journey.leg2.trainNumber }).lean(),
    Station.findOne({ code: journey.leg1.alightingStation }).lean(),
    Corridor.find().lean(),
    ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean(),
  ]);

  if (!train1 || !train2 || !interchangeStation) {
    throw new ApiError(404, 'Required train or interchange station data missing');
  }

  const isLiveJourney =
    journey.dataSource === 'LIVE' ||
    (train1.dataSourceLabel === 'RAILRADAR_LIVE' && train2.dataSourceLabel === 'RAILRADAR_LIVE');
  const useChaos = !isLiveJourney || Boolean(chaos?.applyToLiveJourneys);

  const activeChaos =
    useChaos && chaos
      ? chaos
      : {
          fogLevel: 'NONE',
          leg1ExtraDelayMins: 0,
          corridorDisruption: false,
          forcePlatformSwitch: false,
          crowdMultiplier: 1.0,
          deadZoneActive: false,
        };

  // 1. F5: Trusted telemetry snapshots (never poisoned by QUARANTINED updates) + live weather/fog
  const [leg1Trust, leg2Trust, liveWeather] = await Promise.all([
    getTrainTrustSnapshot(train1.trainNumber),
    getTrainTrustSnapshot(train2.trainNumber),
    fetchStationWeather(interchangeStation.code, {
      stationName: interchangeStation.name,
      latitude: interchangeStation.latitude,
      longitude: interchangeStation.longitude,
    }),
  ]);

  const manualFogOverride =
    activeChaos.fogLevel && activeChaos.fogLevel !== 'NONE' ? activeChaos.fogLevel : null;
  const effectiveFogLevel =
    manualFogOverride || (liveWeather?.ok ? liveWeather.fogLevel : 'NONE');
  const fogSource = manualFogOverride
    ? 'CHAOS_OVERRIDE'
    : liveWeather?.source === 'OPEN_METEO_LIVE'
      ? 'OPEN_METEO_LIVE'
      : 'DEFAULT_NONE';

  const fogBaseDelay =
    effectiveFogLevel === 'DENSE' ? 14 : effectiveFogLevel === 'MODERATE' ? 6 : 0;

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
    fogLevel: effectiveFogLevel,
  });

  // 3. F1: Corridor domino impact on Leg 1 & Leg 2
  const [leg1CorridorImpact, leg2CorridorImpact] = await Promise.all([
    evaluateCorridorImpact(train1.trainNumber, { useChaos }),
    evaluateCorridorImpact(train2.trainNumber, { useChaos }),
  ]);

  const leg2BaseDelay = Number(leg2Trust.trustedState?.reportedDelayMins || 0);
  const leg2Stop = train2.stops.find(
    (s) => s.stationCode === journey.leg2.boardingStation
  );
  if (!leg2Stop) {
    throw new ApiError(
      400,
      `Leg 2 train ${train2.trainNumber} does not stop at ${journey.leg2.boardingStation}`
    );
  }
  const leg2ScheduledDepMins = toMinutes(leg2Stop.scheduledDep, leg2Stop.dayOffset || 0);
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

  // 4. F2: Coach-to-Footbridge micro-routing (solo speed; F14 scales for group)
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

  // 9. F9 + F15: Boarding Feasibility Filter + Crowd-Load Balanced Fallback Routing
  const rawAlternatives = await evaluateBoardingAlternatives({
    journey,
    interchangeArrivalMins: recovery.projectedArrMins,
    transferNeededMins: totalTransferMins,
    corridorDisruptionActive: leg1CorridorImpact?.corridorDisruptionActive,
    leg1CorridorId: train1.corridorId,
    liveMode: isLiveJourney,
    useChaos,
  });

  const windowKey = `${journey.leg1.alightingStation}-${journey.leg2.destinationStation}-EVENING`;
  const balancedAlternatives = await applyCrowdLoadBalancing(rawAlternatives, { windowKey });

  const bestFeasibleRail = balancedAlternatives.find(
    (alt) => alt.eligibilityStatus !== 'NOT_ELIGIBLE'
  );
  const bestRailWaitMins = bestFeasibleRail ? bestFeasibleRail.waitMins : 240;
  const bestRailTotalMins = bestFeasibleRail
    ? bestFeasibleRail.waitMins + bestFeasibleRail.travelDurationMins
    : null;

  // 10. F13: Multi-Modal Escape Hatch Optimizer
  const multiModalEscapes = await evaluateMultiModalEscapes({
    interchangeCode: journey.leg1.alightingStation,
    destinationCode: journey.leg2.destinationStation,
    interchangeArrivalMins: recovery.projectedArrMins,
    fogLevel: effectiveFogLevel,
    crowdMultiplier: activeChaos.crowdMultiplier,
    bestRailWaitMins,
    bestRailTotalMins,
  });

  // 11. F10: Asymmetric Regret Personalization
  const bestEscape = multiModalEscapes[0];
  const effectiveNextServiceWaitMins = bestEscape
    ? Math.min(bestRailWaitMins, bestEscape.interchangeWalkMins + bestEscape.expectedWaitMins + 45)
    : bestRailWaitMins;

  const regret = evaluateAsymmetricRegret({
    waitTimeToNextServiceMins: bestRailWaitMins,
    missedTimeMins: leg2ProjectedDepMins,
    consequenceType: journey.consequenceType,
    slackMinutes,
  });

  // 12. F12: Commitment-Point Countdown
  const referenceNowMins = Math.max(0, recovery.projectedArrMins - 10);
  const primaryCommitment = evaluateCommitmentCountdown({
    optionId: `TRAIN-${train2.trainNumber}`,
    optionName: `Leg 2 · ${train2.trainNumber} ${train2.name}`,
    departureMins: leg2ProjectedDepMins,
    referenceNowMins,
    alightBufMins: 2,
    platformWalkMins: groupTransfer.groupWalkMins,
    safetyBufMins: Math.max(2, platformVolatility.extraBufferMins),
  });

  const backupCommitment = bestFeasibleRail
    ? evaluateCommitmentCountdown({
        optionId: bestFeasibleRail.optionId,
        optionName: `Backup · ${bestFeasibleRail.trainNumber} ${bestFeasibleRail.name}`,
        departureMins: bestFeasibleRail.projectedDepMins,
        referenceNowMins,
        alightBufMins: 2,
        platformWalkMins: groupTransfer.groupWalkMins,
        safetyBufMins: 3,
      })
    : null;

  const activeCommitment =
    !primaryCommitment.isFeasible && backupCommitment ? backupCommitment : primaryCommitment;

  // 13. F4: Hysteresis FSM + Anti-Flapping Alert Suppressor + AWS SNS Dispatch
  const f4Alerts = await processAlertHysteresis({
    journey,
    riskScore,
    slackMinutes,
    regretUrgency: regret.urgencyTier,
  });

  // 14. F11: Cognitive Load & Panic-Adaptive UI Mode
  const f11UiMode = resolveUiMode({
    slackMinutes,
    riskLevel,
    uiModeOverride: journey.uiModeOverride,
  });

  // 15. F8: Dead-Zone Pre-Alert status
  const corridorDeadZones = (corridor || []).flatMap((c) => c.deadZones || []);
  const deadZoneActive = Boolean(activeChaos.deadZoneActive);

  // Recommended 1-action instruction for SPRINT mode
  const primaryAction =
    riskLevel === 'MISSED' || slackMinutes < 0
      ? bestEscape && bestRailWaitMins >= 90
        ? {
            actionType: 'MULTIMODAL_ESCAPE',
            headline: `SWITCH TO ${bestEscape.mode} ESCAPE (${bestEscape.hubName})`,
            detail: `Rail backups wait ~${bestRailWaitMins}m. ${bestEscape.mode} gets you to ${journey.leg2.destinationStation} by ${bestEscape.projectedArr} (saves ~${bestEscape.timeSavedVsRailMins}m, est. ₹${bestEscape.estimatedCostInr}).`,
          }
        : bestFeasibleRail
          ? {
              actionType: 'BOARD_BACKUP_TRAIN',
              headline: `TAKE BACKUP ${bestFeasibleRail.trainNumber} (PF ${bestFeasibleRail.platform})`,
              detail: `${bestFeasibleRail.name} departs ${bestFeasibleRail.projectedDep} (${bestFeasibleRail.eligibilityStatus}). ${activeCommitment.displayText}.`,
            }
          : {
              actionType: 'SEEK_STATION_DESK',
              headline: 'CONNECTION MISSED — PROCEED TO ENQUIRY / ESCAPE BAY',
              detail: 'No eligible immediate rail backup found; check multi-modal cab/bus options.',
            }
      : {
          actionType: 'SPRINT_TRANSFER',
          headline: `ALIGHT ${journey.leg1.coach} → ${coachRouting.nearestFob} → PF ${leg2Stop.defaultPlatform || 'TBD'}`,
          detail: `${coachRouting.instruction} Total transfer buffer: ${totalTransferMins}m (Slack ${slackMinutes}m).`,
        };

  const evaluation = {
    evaluatedAt: new Date().toISOString(),
    dataMode: isLiveJourney ? 'LIVE' : process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    chaosApplied: useChaos,
    fogContext: {
      effectiveFogLevel,
      source: fogSource,
      chaosOverride: manualFogOverride,
      weather: liveWeather,
    },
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
      platform: leg2Stop.defaultPlatform || 'TBD',
      baseDelayMins: leg2BaseDelay,
      corridorDominoDelayMins: leg2DominoDelay,
    },
    connectionDecision: {
      rawGapMins: Number(rawGapMins.toFixed(1)),
      totalTransferMins,
      slackMinutes,
      riskLevel,
      riskScore,
      primaryAction,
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
      f4Alerts,
      f6Congestion: congestion,
      f7DelayRecovery: recovery,
      f8DeadZone: {
        deadZoneActive,
        upcomingZonesCount: corridorDeadZones.length,
        primaryZone: corridorDeadZones[0] || null,
        effectiveNextServiceWaitMins,
      },
      f9Alternatives: balancedAlternatives,
      f10Regret: regret,
      f11UiMode,
      f12Commitment: {
        primary: primaryCommitment,
        backup: backupCommitment,
        active: activeCommitment,
      },
      f13MultiModal: multiModalEscapes,
      f14GroupTransfer: groupTransfer,
    },
    assumptionsDisclaimer: isLiveJourney
      ? 'Train schedules, live delays, and weather come from RailRadar & Open-Meteo. Transfer slack, FOB crowd, and coordinate-based road escapes use explainable heuristics (no live IRCTC seat availability claims).'
      : 'Slack minutes, feasibility badges, and escape ETAs use explainable heuristics on simulated railway data (no live IRCTC seat availability claims).',
  };

  journey.latestEvaluation = evaluation;
  await journey.save();

  return evaluation;
}
