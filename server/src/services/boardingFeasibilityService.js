import Train from '../models/Train.js';
import { toMinutes, formatMinutes } from '../utils/timeUtils.js';
import { evaluateCorridorImpact } from './corridorService.js';
import { fetchTrainsBetweenStations } from '../adapters/railwayProviderAdapter.js';

const RESERVED_ONLY_TYPES = new Set(['RAJDHANI', 'SHATABDI', 'VANDE_BHARAT', 'DURONTO']);
const UNRESERVED_CLASSES = new Set(['GN', '2S']);

function inferTrainType(rawType, name = '') {
  const combined = `${rawType || ''} ${name || ''}`.toUpperCase();
  if (combined.includes('RAJDHANI')) return 'RAJDHANI';
  if (combined.includes('SHATABDI') || combined.includes('VANDE BHARAT')) return 'SHATABDI';
  if (combined.includes('DURONTO')) return 'DURONTO';
  if (combined.includes('INTERCITY')) return 'INTERCITY';
  if (combined.includes('SUPERFAST') || combined.includes(' SF')) return 'SUPERFAST';
  if (combined.includes('PASSENGER') || combined.includes('MEMU') || combined.includes('DEMU')) {
    return 'PASSENGER';
  }
  return 'EXPRESS';
}

function defaultClassesForType(type) {
  if (type === 'RAJDHANI') return ['1A', '2A', '3A'];
  if (type === 'SHATABDI') return ['EC', 'CC'];
  if (type === 'INTERCITY') return ['CC', '2S', 'SL', 'GN'];
  if (type === 'PASSENGER') return ['2S', 'GN'];
  return ['1A', '2A', '3A', 'SL', 'GN'];
}

function parseHhmm(raw) {
  if (!raw || typeof raw !== 'string') return '00:00';
  const match = raw.match(/(\d{1,2}):(\d{2})/);
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : '00:00';
}

/**
 * Feature 9: Boarding Feasibility & Ticket-Survival Filter.
 * When live mode is active, discovers REAL backup trains between interchange -> destination
 * via RailRadar (cached 5 min) instead of only querying local MongoDB seed records.
 */
export async function evaluateBoardingAlternatives({
  journey,
  interchangeArrivalMins,
  transferNeededMins = 8,
  corridorDisruptionActive = false,
  leg1CorridorId = null,
  liveMode = false,
  useChaos = false,
}) {
  const interchange = journey.leg1.alightingStation.toUpperCase();
  const destination = journey.leg2.destinationStation.toUpperCase();
  const ticketClass = (journey.leg1.ticketClass || '3A').toUpperCase();
  const isUnreservedTicket = UNRESERVED_CLASSES.has(ticketClass);

  const earliestBoardableMins = interchangeArrivalMins + transferNeededMins;
  const candidateMap = new Map();

  // 1. Live mode: query RailRadar for ALL real trains serving interchange -> destination
  if (liveMode && process.env.RAILRADAR_API_KEY?.trim()) {
    const liveBetween = await fetchTrainsBetweenStations(interchange, destination, { live: true });
    if (liveBetween.ok && Array.isArray(liveBetween.trains)) {
      for (const item of liveBetween.trains) {
        if (!item.trainNumber) continue;
        if (item.trainNumber === journey.leg1.trainNumber) continue;
        if (item.trainNumber === journey.leg2.trainNumber) continue;

        const inferredType = inferTrainType(item.category, item.name);
        candidateMap.set(item.trainNumber, {
          trainNumber: item.trainNumber,
          name: item.name,
          type: inferredType,
          corridorId: 'RAILRADAR-LIVE',
          platform: 'TBD',
          scheduledDep: parseHhmm(item.departureTime),
          scheduledArr: parseHhmm(item.arrivalTime),
          dayOffsetDep: 0,
          dayOffsetArr: 0,
          liveDelayMins:
            item.liveDelayMins !== null && item.liveDelayMins !== undefined && Number.isFinite(item.liveDelayMins)
              ? item.liveDelayMins
              : 0,
          eligibleClasses: defaultClassesForType(inferredType),
          requiresAdvanceReservation: inferredType !== 'PASSENGER',
          dataSource: 'RAILRADAR_LIVE',
        });
      }
    }
  }

  // 2. Include matching trains stored in MongoDB (excluding demo trains when liveMode is true)
  const dbFilter = liveMode ? { dataSourceLabel: 'RAILRADAR_LIVE' } : {};
  const dbTrains = await Train.find(dbFilter).lean();
  for (const train of dbTrains) {
    if (train.trainNumber === journey.leg1.trainNumber) continue;
    if (train.trainNumber === journey.leg2.trainNumber) continue;
    const fromStop = train.stops.find((s) => s.stationCode === interchange);
    const toStop = train.stops.find((s) => s.stationCode === destination);
    if (!fromStop || !toStop || fromStop.sequence >= toStop.sequence) continue;

    const existing = candidateMap.get(train.trainNumber);
    if (existing) {
      // Enrich live entry with MongoDB schedule details (real classes, platform)
      existing.eligibleClasses = train.eligibleClasses?.length ? train.eligibleClasses : existing.eligibleClasses;
      existing.platform = fromStop.defaultPlatform || existing.platform;
      existing.requiresAdvanceReservation = Boolean(train.requiresAdvanceReservation);
    } else {
      candidateMap.set(train.trainNumber, {
        trainNumber: train.trainNumber,
        name: train.name,
        type: train.type,
        corridorId: train.corridorId,
        platform: fromStop.defaultPlatform || 'TBD',
        scheduledDep: fromStop.scheduledDep,
        scheduledArr: toStop.scheduledArr,
        dayOffsetDep: fromStop.dayOffset || 0,
        dayOffsetArr: toStop.dayOffset || 0,
        liveDelayMins: 0,
        eligibleClasses: train.eligibleClasses || [],
        requiresAdvanceReservation: Boolean(train.requiresAdvanceReservation),
        dataSource: train.dataSourceLabel || 'SIMULATED_TIMETABLE',
      });
    }
  }

  const candidates = [...candidateMap.values()].slice(0, 12);

  const evaluated = await Promise.all(
    candidates.map(async (train) => {
      let depMins = toMinutes(train.scheduledDep, train.dayOffsetDep || 0);
      if (depMins < interchangeArrivalMins - 180) {
        depMins += 1440;
      }

      let arrMins = toMinutes(train.scheduledArr, train.dayOffsetArr || 0);
      while (arrMins < depMins) {
        arrMins += 1440;
      }

      let corridorDelayPenaltyMins = 0;
      let sharesDisruptedCorridor = false;

      if (!liveMode || useChaos) {
        const corridorImpact = await evaluateCorridorImpact(train.trainNumber, { useChaos });
        sharesDisruptedCorridor =
          Boolean(corridorDisruptionActive || corridorImpact?.corridorDisruptionActive) &&
          (!leg1CorridorId || train.corridorId === leg1CorridorId);
        corridorDelayPenaltyMins = sharesDisruptedCorridor
          ? Math.round((corridorImpact?.estimatedDominoDelayMins || 12) * 0.6)
          : 0;
      }

      const liveDelay = Number(train.liveDelayMins || 0);
      const effectiveDepMins = depMins + liveDelay + corridorDelayPenaltyMins;
      const effectiveArrMins = arrMins + liveDelay + corridorDelayPenaltyMins;
      const waitMins = Math.round(effectiveDepMins - interchangeArrivalMins);
      const slackToBoardMins = Number((effectiveDepMins - earliestBoardableMins).toFixed(1));

      const eligibleClasses = train.eligibleClasses || [];
      const classAllowed = eligibleClasses.includes(ticketClass);

      let eligibilityStatus = 'FEASIBLE';
      const reasons = [];

      if (train.dataSource === 'RAILRADAR_LIVE') {
        reasons.push(
          liveDelay > 0
            ? `Live RailRadar status: +${liveDelay}m late.`
            : 'Live RailRadar status: on time / scheduled.'
        );
      }

      if (isUnreservedTicket && (RESERVED_ONLY_TYPES.has(train.type) || !classAllowed)) {
        eligibilityStatus = 'NOT_ELIGIBLE';
        reasons.push(
          `Ticket class ${ticketClass} is not valid on ${train.type} (${train.name}); eligible classes: ${eligibleClasses.join(', ')}.`
        );
      } else if (!classAllowed) {
        if (train.requiresAdvanceReservation && RESERVED_ONLY_TYPES.has(train.type)) {
          eligibilityStatus = 'NOT_ELIGIBLE';
          reasons.push(
            `${train.type} requires advance reservation in [${eligibleClasses.join(', ')}]; ${ticketClass} is not permitted.`
          );
        } else {
          eligibilityStatus = 'RESTRICTED';
          reasons.push(
            `Class ${ticketClass} not directly listed (${eligibleClasses.join(', ')}); counter/TTE upgrade or general coach fallback required.`
          );
        }
      } else if (train.requiresAdvanceReservation) {
        eligibilityStatus = 'RESTRICTED';
        reasons.push(
          `Class ${ticketClass} is supported, but ${train.trainNumber} requires advance reservation / current chart check (no guaranteed seat claim).`
        );
      } else {
        eligibilityStatus = 'FEASIBLE';
        reasons.push(
          `Class ${ticketClass} permitted on ${train.type} with unreserved/open boarding flexibility.`
        );
      }

      if (slackToBoardMins < 0) {
        eligibilityStatus = 'NOT_ELIGIBLE';
        reasons.push(
          `Departs too soon (${formatMinutes(effectiveDepMins)}) — missed by ${Math.abs(slackToBoardMins)}m after ${transferNeededMins}m transfer.`
        );
      } else if (slackToBoardMins < 8 && eligibilityStatus === 'FEASIBLE') {
        eligibilityStatus = 'RESTRICTED';
        reasons.push(`Tight boarding window (only ${slackToBoardMins}m margin after transfer).`);
      }

      if (sharesDisruptedCorridor) {
        reasons.push(
          `Shares disrupted corridor ${train.corridorId} (+${corridorDelayPenaltyMins}m domino delay risk).`
        );
      }

      let baseScore = 100;
      if (eligibilityStatus === 'NOT_ELIGIBLE') baseScore -= 70;
      if (eligibilityStatus === 'RESTRICTED') baseScore -= 18;
      baseScore -= Math.min(35, Math.max(0, waitMins) * 0.14);
      if (sharesDisruptedCorridor) baseScore -= 22;
      baseScore = Math.max(5, Math.round(baseScore));

      return {
        optionId: `TRAIN-${train.trainNumber}`,
        optionType: 'TRAIN',
        trainNumber: train.trainNumber,
        name: train.name,
        trainType: train.type,
        corridorId: train.corridorId,
        dataSource: train.dataSource,
        liveDelayMins: liveDelay,
        boardingStation: interchange,
        destinationStation: destination,
        platform: train.platform || 'TBD',
        scheduledDep: formatMinutes(depMins),
        projectedDep: formatMinutes(effectiveDepMins),
        projectedDepMins: effectiveDepMins,
        scheduledArr: formatMinutes(arrMins),
        projectedArr: formatMinutes(effectiveArrMins),
        projectedArrMins: effectiveArrMins,
        waitMins: Math.max(0, waitMins),
        travelDurationMins: Math.max(15, effectiveArrMins - effectiveDepMins),
        slackToBoardMins,
        eligibleClasses,
        requiresAdvanceReservation: Boolean(train.requiresAdvanceReservation),
        eligibilityStatus,
        sharesDisruptedCorridor,
        corridorDelayPenaltyMins,
        baseScore,
        explanation: reasons.join(' '),
      };
    })
  );

  const statusOrder = { FEASIBLE: 0, RESTRICTED: 1, NOT_ELIGIBLE: 2 };
  evaluated.sort((a, b) => {
    const statusDiff = statusOrder[a.eligibilityStatus] - statusOrder[b.eligibilityStatus];
    if (statusDiff !== 0) return statusDiff;
    return b.baseScore - a.baseScore;
  });

  return evaluated;
}
