import GroupProfile from '../models/GroupProfile.js';
import Journey from '../models/Journey.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Computes slowest-member transfer estimate & regroup overhead for Feature 14.
 */
function computeGroupMetrics(members, baseWalkMins = 5) {
  let slowestWalk = baseWalkMins;
  for (const m of members) {
    const speedFactor = Number(m.walkSpeedFactor || 1.0);
    const luggagePenalty = Number(m.luggageCount || 0) * 0.6;
    const mobilityPenalty =
      m.mobilityFlag === 'WHEELCHAIR_ASSIST'
        ? 3.5
        : m.mobilityFlag === 'ELDERLY'
          ? 1.5
          : m.mobilityFlag === 'CHILD'
            ? 1.0
            : 0;
    const memberWalk = baseWalkMins / speedFactor + luggagePenalty + mobilityPenalty;
    if (memberWalk > slowestWalk) {
      slowestWalk = memberWalk;
    }
  }

  const regroupOverheadMins = members.length > 1 ? Math.min(5, (members.length - 1) * 1) : 0;
  return {
    computedSlowestWalkMins: Number(slowestWalk.toFixed(1)),
    regroupOverheadMins,
  };
}

export const getGroupByJourneyId = asyncHandler(async (req, res) => {
  const group = await GroupProfile.findOne({ journeyId: req.params.journeyId }).lean();
  if (!group) {
    throw new ApiError(404, `Group profile not found for journey: ${req.params.journeyId}`);
  }
  res.json({ ok: true, group });
});

export const upsertGroupProfile = asyncHandler(async (req, res) => {
  const journeyId = req.body.journeyId || req.params.journeyId;
  const journey = await Journey.findById(journeyId);
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${journeyId}`);
  }

  const { groupName, members } = req.body;
  const metrics = computeGroupMetrics(members);

  const group = await GroupProfile.findOneAndUpdate(
    { journeyId },
    {
      journeyId,
      groupName: groupName || 'Travel Group',
      members,
      ...metrics,
    },
    { upsert: true, new: true, runValidators: true }
  );

  journey.groupProfileId = group._id;
  await journey.save();

  res.status(200).json({ ok: true, group });
});
