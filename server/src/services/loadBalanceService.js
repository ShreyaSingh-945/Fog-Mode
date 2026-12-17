import AlternativeLoadTracker from '../models/AlternativeLoadTracker.js';

/**
 * Feature 15: Crowd-Load Balanced Fallback Routing.
 * Computes capacity-aware adjusted scores across backup alternatives so simulated
 * demand surges do not overload a single fallback train/route.
 */
export async function applyCrowdLoadBalancing(candidates, { windowKey = 'CNB-PRYJ-EVENING' } = {}) {
  const trackers = await AlternativeLoadTracker.find({ windowKey }).lean();
  const trackerMap = new Map(trackers.map((t) => [t.optionId, t]));

  const balanced = candidates.map((opt) => {
    const tracker = trackerMap.get(opt.optionId);
    const assumedCapacity = tracker?.assumedCapacity || 120;
    const simulatedAssignedUsers = tracker?.simulatedAssignedUsers || 0;
    const utilizationRatio = simulatedAssignedUsers / Math.max(1, assumedCapacity);
    const loadPct = Math.round(utilizationRatio * 100);

    // Penalty grows steeply once utilization passes 60%
    const loadPenalty =
      utilizationRatio <= 0.4
        ? Math.round(utilizationRatio * 10)
        : Math.round(4 + (utilizationRatio - 0.4) * 55);

    const balancedScore = Math.max(1, Math.round(opt.baseScore - loadPenalty));

    let loadStatus = 'BALANCED';
    if (utilizationRatio >= 0.85) {
      loadStatus = 'CONGESTED_SHIFT';
    } else if (utilizationRatio >= 0.6) {
      loadStatus = 'FILLING_FAST';
    }

    const loadBalanceReason =
      loadStatus === 'CONGESTED_SHIFT'
        ? `High simulated crowd (${simulatedAssignedUsers}/${assumedCapacity}, ${loadPct}% full) -> -${loadPenalty} pts penalty; routing new passengers to lighter backup.`
        : loadStatus === 'FILLING_FAST'
          ? `Moderate fallback demand (${simulatedAssignedUsers}/${assumedCapacity}, ${loadPct}% full) -> -${loadPenalty} pts.`
          : `Healthy capacity (${simulatedAssignedUsers}/${assumedCapacity}, ${loadPct}% full).`;

    return {
      ...opt,
      windowKey,
      assumedCapacity,
      simulatedAssignedUsers,
      loadPct,
      loadPenalty,
      balancedScore,
      loadStatus,
      loadBalanceReason,
    };
  });

  // Sort eligible options by balancedScore descending, keeping NOT_ELIGIBLE at bottom
  const statusOrder = { FEASIBLE: 0, RESTRICTED: 1, NOT_ELIGIBLE: 2 };
  balanced.sort((a, b) => {
    const statusDiff = statusOrder[a.eligibilityStatus] - statusOrder[b.eligibilityStatus];
    if (statusDiff !== 0) return statusDiff;
    return b.balancedScore - a.balancedScore;
  });

  return balanced;
}

/**
 * Simulates a batch of passengers requesting fallback options sequentially so judges can observe
 * Batch 1 being assigned to Option A and Batch 2 shifting dynamically to Option B.
 */
export async function simulateCrowdBatchDistribution({
  candidates,
  userCount = 50,
  windowKey = 'CNB-PRYJ-EVENING',
}) {
  const eligible = candidates.filter((c) => c.eligibilityStatus !== 'NOT_ELIGIBLE');
  if (eligible.length === 0) {
    return {
      batches: [],
      updatedOptions: candidates,
      summary: 'No eligible rail alternatives available for crowd-load simulation.',
    };
  }

  // Ensure trackers exist in MongoDB for all eligible options
  for (const opt of eligible) {
    await AlternativeLoadTracker.findOneAndUpdate(
      { windowKey, optionId: opt.optionId },
      {
        $setOnInsert: {
          windowKey,
          optionId: opt.optionId,
          optionType: opt.optionType || 'TRAIN',
          assumedCapacity: 100,
          simulatedAssignedUsers: 0,
        },
      },
      { upsert: true }
    );
  }

  const trackers = await AlternativeLoadTracker.find({ windowKey }).lean();
  const stateMap = new Map(
    trackers.map((t) => [
      t.optionId,
      {
        assumedCapacity: t.assumedCapacity || 100,
        simulatedAssignedUsers: t.simulatedAssignedUsers || 0,
      },
    ])
  );

  const assignmentCounts = {};
  const timeline = [];
  const batchSize = 10;

  for (let i = 0; i < userCount; i += batchSize) {
    const currentBatchCount = Math.min(batchSize, userCount - i);
    const batchNumber = Math.floor(i / batchSize) + 1;

    // Score eligible options with current simulated load
    let bestOpt = eligible[0];
    let bestScore = -Infinity;

    for (const opt of eligible) {
      const st = stateMap.get(opt.optionId) || { assumedCapacity: 100, simulatedAssignedUsers: 0 };
      const ratio = st.simulatedAssignedUsers / Math.max(1, st.assumedCapacity);
      const penalty = ratio <= 0.4 ? ratio * 10 : 4 + (ratio - 0.4) * 55;
      const score = opt.baseScore - penalty;
      if (score > bestScore) {
        bestScore = score;
        bestOpt = opt;
      }
    }

    const chosenState = stateMap.get(bestOpt.optionId);
    chosenState.simulatedAssignedUsers += currentBatchCount;
    assignmentCounts[bestOpt.optionId] =
      (assignmentCounts[bestOpt.optionId] || 0) + currentBatchCount;

    timeline.push({
      batch: batchNumber,
      usersInBatch: currentBatchCount,
      assignedOptionId: bestOpt.optionId,
      assignedName: bestOpt.name,
      resultingLoad: `${chosenState.simulatedAssignedUsers}/${chosenState.assumedCapacity}`,
    });
  }

  // Persist updated simulated loads in MongoDB
  await Promise.all(
    Array.from(stateMap.entries()).map(([optionId, st]) =>
      AlternativeLoadTracker.findOneAndUpdate(
        { windowKey, optionId },
        { $set: { simulatedAssignedUsers: st.simulatedAssignedUsers } }
      )
    )
  );

  const updatedOptions = await applyCrowdLoadBalancing(candidates, { windowKey });
  const breakdown = Object.entries(assignmentCounts)
    .map(([id, cnt]) => `${id}: ${cnt} users`)
    .join(' · ');

  return {
    simulatedUsers: userCount,
    assignmentCounts,
    timeline,
    updatedOptions,
    summary: `Distributed ${userCount} fallback queries across alternatives (${breakdown}).`,
  };
}

export async function resetCrowdLoadTracker({ windowKey = 'CNB-PRYJ-EVENING' } = {}) {
  const defaults = {
    'TRAIN-14164': 38,
    'TRAIN-14114': 14,
    'CAB-PRYJ': 6,
  };
  const trackers = await AlternativeLoadTracker.find({ windowKey });
  await Promise.all(
    trackers.map((t) => {
      t.simulatedAssignedUsers = defaults[t.optionId] ?? 0;
      return t.save();
    })
  );
  return { ok: true, windowKey };
}
