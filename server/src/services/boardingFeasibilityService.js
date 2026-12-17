import Train from '../models/Train.js';
import { toMinutes, formatMinutes } from '../utils/timeUtils.js';
import { evaluateCorridorImpact } from './corridorService.js';

const RESERVED_ONLY_TYPES = new Set(['RAJDHANI', 'SHATABDI', 'VANDE_BHARAT', 'DURONTO']);
const UNRESERVED_CLASSES = new Set(['GN', '2S']);

/**
 * Feature 9: Boarding Feasibility & Ticket-Survival Filter.
 * Evaluates candidate backup trains from the interchange station to final destination,
 * filtering/annotating them by ticket class eligibility, reservation rules, and transfer feasibility.
 */
export async function evaluateBoardingAlternatives({
  journey,
  interchangeArrivalMins,
  transferNeededMins = 8,
  corridorDisruptionActive = false,
  leg1CorridorId = null,
}) {
  const interchange = journey.leg1.alightingStation.toUpperCase();
  const destination = journey.leg2.destinationStation.toUpperCase();
  const ticketClass = (journey.leg1.ticketClass || '3A').toUpperCase();
  const isUnreservedTicket = UNRESERVED_CLASSES.has(ticketClass);

  const allTrains = await Train.find().lean();

  // Candidate trains that serve interchange -> destination (excluding current leg1 and leg2)
  const candidates = allTrains.filter((train) => {
    if (train.trainNumber === journey.leg1.trainNumber) return false;
    if (train.trainNumber === journey.leg2.trainNumber) return false;
    const fromStop = train.stops.find((s) => s.stationCode === interchange);
    const toStop = train.stops.find((s) => s.stationCode === destination);
    return Boolean(fromStop && toStop && fromStop.sequence < toStop.sequence);
  });

  const earliestBoardableMins = interchangeArrivalMins + transferNeededMins;

  const evaluated = await Promise.all(
    candidates.map(async (train) => {
      const fromStop = train.stops.find((s) => s.stationCode === interchange);
      const toStop = train.stops.find((s) => s.stationCode === destination);

      let depMins = toMinutes(fromStop.scheduledDep, fromStop.dayOffset || 0);
      // Align midnight rollover relative to leg1 interchange arrival
      if (depMins < interchangeArrivalMins - 180) {
        depMins += 1440;
      }

      let arrMins = toMinutes(toStop.scheduledArr, toStop.dayOffset || 0);
      while (arrMins < depMins) {
        arrMins += 1440;
      }

      const corridorImpact = await evaluateCorridorImpact(train.trainNumber);
      const sharesDisruptedCorridor =
        Boolean(corridorDisruptionActive || corridorImpact?.corridorDisruptionActive) &&
        (!leg1CorridorId || train.corridorId === leg1CorridorId);

      const corridorDelayPenaltyMins = sharesDisruptedCorridor
        ? Math.round((corridorImpact?.estimatedDominoDelayMins || 12) * 0.6)
        : 0;

      const effectiveDepMins = depMins + corridorDelayPenaltyMins;
      const effectiveArrMins = arrMins + corridorDelayPenaltyMins;
      const waitMins = Math.round(effectiveDepMins - interchangeArrivalMins);
      const slackToBoardMins = Number((effectiveDepMins - earliestBoardableMins).toFixed(1));

      const eligibleClasses = train.eligibleClasses || [];
      const classAllowed = eligibleClasses.includes(ticketClass);

      let eligibilityStatus = 'FEASIBLE';
      const reasons = [];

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

      // Base heuristic score (0-100) before F15 crowd-load balancing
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
        boardingStation: interchange,
        destinationStation: destination,
        platform: fromStop.defaultPlatform || 'TBD',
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
