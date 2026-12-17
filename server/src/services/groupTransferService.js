/**
 * Feature 14: Companion & Group-Transfer Synchronizer.
 * Adjusts walking & regrouping transfer time using the slowest member in the group.
 */
export function evaluateGroupTransfer({
  groupProfile,
  baseCoachWalkMins = 2.5,
  baseCrossOverMins = 3.0,
  congestionMultiplier = 1.0,
}) {
  if (!groupProfile || !groupProfile.members || groupProfile.members.length === 0) {
    const soloWalk = Number(
      ((baseCoachWalkMins + baseCrossOverMins) * congestionMultiplier).toFixed(1)
    );
    return {
      isGroup: false,
      groupSize: 1,
      slowestMemberName: 'Solo Traveller',
      slowestSpeedFactor: 1.0,
      soloWalkMins: soloWalk,
      groupWalkMins: soloWalk,
      regroupOverheadMins: 0,
      extraGroupPenaltyMins: 0,
    };
  }

  const baseTotal = baseCoachWalkMins + baseCrossOverMins;
  let slowestWalk = baseTotal;
  let slowestMember = groupProfile.members[0];

  for (const m of groupProfile.members) {
    const speed = Math.max(0.4, Number(m.walkSpeedFactor || 1.0));
    const luggagePenalty = Number(m.luggageCount || 0) * 0.6;
    const mobilityPenalty =
      m.mobilityFlag === 'WHEELCHAIR_ASSIST'
        ? 3.5
        : m.mobilityFlag === 'ELDERLY'
          ? 1.5
          : m.mobilityFlag === 'CHILD'
            ? 1.0
            : 0;
    const memberTime = (baseTotal / speed) * congestionMultiplier + luggagePenalty + mobilityPenalty;
    if (memberTime > slowestWalk) {
      slowestWalk = memberTime;
      slowestMember = m;
    }
  }

  const soloWalkMins = Number((baseTotal * congestionMultiplier).toFixed(1));
  const regroupOverheadMins =
    groupProfile.members.length > 1 ? Math.min(5, (groupProfile.members.length - 1) * 1) : 0;
  const groupWalkMins = Number((slowestWalk + regroupOverheadMins).toFixed(1));

  return {
    isGroup: groupProfile.members.length > 1,
    groupName: groupProfile.groupName,
    groupSize: groupProfile.members.length,
    slowestMemberName: slowestMember?.name || 'Member',
    slowestSpeedFactor: Number(slowestMember?.walkSpeedFactor || 1.0),
    soloWalkMins,
    groupWalkMins,
    regroupOverheadMins,
    extraGroupPenaltyMins: Number(Math.max(0, groupWalkMins - soloWalkMins).toFixed(1)),
  };
}
