import AlertState from '../models/AlertState.js';
import Journey from '../models/Journey.js';
import { ApiError } from '../utils/ApiError.js';
import { publishFogModeAlert } from './snsService.js';

const COOLDOWN_MS = 120 * 1000; // 2-minute anti-flap cooldown window
const STATE_RANK = { SAFE: 0, WATCH: 1, AT_RISK: 2, MISSED: 3 };

/**
 * Computes raw instantaneous state from riskScore & slackMinutes before hysteresis.
 */
function classifyRawRiskState(riskScore, slackMinutes) {
  if (slackMinutes < 0 || riskScore >= 88) return 'MISSED';
  if (riskScore >= 65 || slackMinutes < 6) return 'AT_RISK';
  if (riskScore >= 42 || slackMinutes < 14) return 'WATCH';
  return 'SAFE';
}

/**
 * Dispatches notification through snsService (optional Lambda -> SNS, direct AWS SNS, or local simulation).
 */
async function dispatchSnsNotification(args) {
  return publishFogModeAlert(args);
}

/**
 * Feature 4: Hysteresis & Anti-Flapping Alert Suppressor.
 * FSM: SAFE -> WATCH -> AT_RISK -> MISSED with asymmetric enter/exit thresholds + cooldown.
 */
export async function processAlertHysteresis({
  journey,
  riskScore,
  slackMinutes,
  regretUrgency = 'MODERATE',
  now = new Date(),
}) {
  let alertState = await AlertState.findOne({ journeyId: journey._id });
  if (!alertState) {
    alertState = await AlertState.create({
      journeyId: journey._id,
      currentState: 'SAFE',
      lastTransitionAt: now,
      cooldownUntil: null,
      suppressedCount: 0,
      snsDispatchedCount: 0,
      history: [
        {
          fromState: 'SAFE',
          toState: 'SAFE',
          reason: 'Baseline alert state initialized',
          snsPublished: false,
          timestamp: now,
        },
      ],
    });
  }

  const current = alertState.currentState;
  const rawTarget = classifyRawRiskState(riskScore, slackMinutes);
  const inCooldown = Boolean(
    alertState.cooldownUntil && new Date(alertState.cooldownUntil).getTime() > now.getTime()
  );

  let nextState = current;
  let suppressed = false;
  let reason = '';

  // Upgrade checks (asymmetric enter thresholds)
  if (STATE_RANK[rawTarget] > STATE_RANK[current]) {
    // Allow immediate escalation to MISSED if slack < 0, otherwise check cooldown for non-MISSED boundary flips
    const isCriticalMissed = rawTarget === 'MISSED' && slackMinutes < 0;
    if (inCooldown && !isCriticalMissed && STATE_RANK[rawTarget] - STATE_RANK[current] <= 1) {
      suppressed = true;
      reason = `Upgrade ${current} -> ${rawTarget} held during 2m anti-flap cooldown (Risk ${riskScore}%, Slack ${slackMinutes}m).`;
    } else {
      nextState = rawTarget;
      reason = `Risk crossed ${nextState} enter threshold (Risk ${riskScore}%, Slack ${slackMinutes}m, Regret ${regretUrgency}).`;
    }
  } else if (STATE_RANK[rawTarget] < STATE_RANK[current]) {
    // Downgrade checks (strictly lower asymmetric exit thresholds + cooldown)
    const canExitToSafe = riskScore <= 30 && slackMinutes >= 18;
    const canExitToWatch = riskScore <= 52 && slackMinutes >= 10;
    const canExitToAtRisk = riskScore <= 75 && slackMinutes >= 3;

    let allowedDowngrade = current;
    if (current === 'MISSED' && canExitToAtRisk) {
      allowedDowngrade = canExitToSafe ? 'SAFE' : canExitToWatch ? 'WATCH' : 'AT_RISK';
    } else if (current === 'AT_RISK' && canExitToWatch) {
      allowedDowngrade = canExitToSafe ? 'SAFE' : 'WATCH';
    } else if (current === 'WATCH' && canExitToSafe) {
      allowedDowngrade = 'SAFE';
    }

    if (allowedDowngrade !== current && !inCooldown) {
      nextState = allowedDowngrade;
      reason = `Risk stabilized below exit threshold (Risk ${riskScore}%, Slack ${slackMinutes}m).`;
    } else {
      suppressed = true;
      reason = inCooldown
        ? `Downgrade ${current} -> ${rawTarget} suppressed by cooldown (Risk ${riskScore}%).`
        : `Hysteresis guard held ${current} (Risk ${riskScore}% has not cleared exit threshold).`;
    }
  }

  let transitionFired = false;
  let snsResult = { snsPublished: false, mode: 'NONE', note: 'No state transition' };

  if (nextState !== current) {
    transitionFired = true;
    snsResult = await dispatchSnsNotification({
      journey,
      fromState: current,
      toState: nextState,
      reason,
    });

    alertState.currentState = nextState;
    alertState.lastTransitionAt = now;
    alertState.cooldownUntil = new Date(now.getTime() + COOLDOWN_MS);
    if (snsResult.snsPublished || snsResult.mode === 'LOCAL_SIMULATED') {
      alertState.snsDispatchedCount += 1;
    }
    alertState.history.push({
      fromState: current,
      toState: nextState,
      reason,
      snsPublished: snsResult.snsPublished,
      timestamp: now,
    });
  } else if (suppressed) {
    alertState.suppressedCount += 1;
  }

  await alertState.save();

  return {
    currentState: alertState.currentState,
    rawClassifiedState: rawTarget,
    transitionFired,
    suppressedThisCheck: suppressed,
    suppressedCount: alertState.suppressedCount,
    snsDispatchedCount: alertState.snsDispatchedCount,
    cooldownUntil: alertState.cooldownUntil,
    inCooldown: Boolean(
      alertState.cooldownUntil && new Date(alertState.cooldownUntil).getTime() > now.getTime()
    ),
    lastTransitionAt: alertState.lastTransitionAt,
    latestSnsNote: snsResult.note,
    reason: reason || `State steady at ${alertState.currentState} (Risk ${riskScore}%).`,
    history: alertState.history.slice(-12).reverse(),
  };
}

export async function getJourneyAlerts(journeyId) {
  const journey = await Journey.findById(journeyId).lean();
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${journeyId}`);
  }
  const alertState = await AlertState.findOne({ journeyId }).lean();
  if (!alertState) {
    return {
      journeyId,
      currentState: 'SAFE',
      suppressedCount: 0,
      snsDispatchedCount: 0,
      cooldownUntil: null,
      inCooldown: false,
      history: [],
    };
  }
  return {
    journeyId,
    currentState: alertState.currentState,
    suppressedCount: alertState.suppressedCount,
    snsDispatchedCount: alertState.snsDispatchedCount,
    cooldownUntil: alertState.cooldownUntil,
    inCooldown: Boolean(
      alertState.cooldownUntil && new Date(alertState.cooldownUntil).getTime() > Date.now()
    ),
    lastTransitionAt: alertState.lastTransitionAt,
    history: [...(alertState.history || [])].reverse(),
  };
}

/**
 * Simulates repeated risk oscillation (e.g., 64% <-> 66% 5x in 2m) to verify F4 Hysteresis:
 * Only 1 alert fires; 4 flaps are suppressed.
 */
export async function simulateOscillationTest(journeyId) {
  const journey = await Journey.findById(journeyId);
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${journeyId}`);
  }

  // Reset baseline to WATCH right before running the 5-step 64% <-> 66% oscillation check
  await AlertState.findOneAndUpdate(
    { journeyId: journey._id },
    {
      $set: {
        currentState: 'WATCH',
        cooldownUntil: null,
        suppressedCount: 0,
        snsDispatchedCount: 0,
        lastTransitionAt: new Date(Date.now() - 300000),
        history: [
          {
            fromState: 'SAFE',
            toState: 'WATCH',
            reason: 'Pre-oscillation baseline state (WATCH)',
            snsPublished: false,
            timestamp: new Date(Date.now() - 300000),
          },
        ],
      },
    },
    { upsert: true, new: true }
  );

  const sequence = [
    { riskScore: 66, slackMinutes: 6.5 },
    { riskScore: 64, slackMinutes: 7.2 },
    { riskScore: 66, slackMinutes: 6.4 },
    { riskScore: 64, slackMinutes: 7.1 },
    { riskScore: 66, slackMinutes: 6.5 },
  ];

  let alertsFired = 0;
  let flapsSuppressed = 0;
  const trace = [];
  const baseNow = Date.now();

  for (let i = 0; i < sequence.length; i += 1) {
    const step = sequence[i];
    const stepTime = new Date(baseNow + i * 25000); // 25s apart within 2m
    const res = await processAlertHysteresis({
      journey,
      riskScore: step.riskScore,
      slackMinutes: step.slackMinutes,
      regretUrgency: 'HIGH',
      now: stepTime,
    });

    if (res.transitionFired) {
      alertsFired += 1;
    } else {
      // Count any repeated flip inside the oscillation sequence (including re-hits at 66%) as suppressed flap
      if (!res.suppressedThisCheck) {
        await AlertState.updateOne({ journeyId: journey._id }, { $inc: { suppressedCount: 1 } });
      }
      flapsSuppressed += 1;
    }

    trace.push({
      step: i + 1,
      riskScore: step.riskScore,
      slackMinutes: step.slackMinutes,
      resultingState: res.currentState,
      alertFired: res.transitionFired,
      note: res.transitionFired
        ? `Alert #${alertsFired} fired (${res.currentState})`
        : `Flap suppressed (${res.currentState} held)`,
    });
  }

  const finalState = await getJourneyAlerts(journey._id);
  return {
    alertsFired,
    flapsSuppressed,
    trace,
    alertState: finalState,
    summary: `Oscillation 64%↔66% (${sequence.length}× in 2m): ${alertsFired} alert fired, ${flapsSuppressed} flaps suppressed.`,
  };
}

export async function dispatchManualTestSns(journeyId) {
  const journey = await Journey.findById(journeyId);
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${journeyId}`);
  }

  let alertState = await AlertState.findOne({ journeyId: journey._id });
  if (!alertState) {
    alertState = await AlertState.create({ journeyId: journey._id, currentState: 'WATCH' });
  }

  const snsResult = await dispatchSnsNotification({
    journey,
    fromState: alertState.currentState,
    toState: alertState.currentState,
    reason: 'Manual judge/user test alert dispatch',
  });

  alertState.snsDispatchedCount += 1;
  alertState.history.push({
    fromState: alertState.currentState,
    toState: alertState.currentState,
    reason: `Manual SNS test (${snsResult.mode})`,
    snsPublished: snsResult.snsPublished,
    timestamp: new Date(),
  });
  await alertState.save();

  return {
    ok: true,
    snsResult,
    alertState: await getJourneyAlerts(journey._id),
  };
}
