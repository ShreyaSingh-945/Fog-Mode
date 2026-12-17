/**
 * Feature 10: Asymmetric Regret Personalization.
 * Utility cost model: f(waitTimeToNextService, lateNightPenalty, consequenceWeight).
 * Shows why a 6 PM miss with a 20m wait is Moderate, whereas an 11:30 PM miss with a 6h wait is Critical.
 */
export function evaluateAsymmetricRegret({
  waitTimeToNextServiceMins = 30,
  missedTimeMins = 21 * 60 + 45,
  consequenceType = 'routine',
  slackMinutes = 5,
}) {
  const timeOfDayMins = ((missedTimeMins % 1440) + 1440) % 1440;
  const isLateNight = timeOfDayMins >= 22 * 60 || timeOfDayMins < 5 * 60;
  const isEveningPeak = timeOfDayMins >= 18 * 60 && timeOfDayMins < 22 * 60;

  const consequenceWeights = {
    routine: 1.0,
    work_critical: 1.4,
    flight_link: 1.75,
    late_night: 1.6,
  };
  const consequenceWeight = consequenceWeights[consequenceType] || 1.0;

  // Late-night multiplier: stranded at 23:30 carries much higher safety/shelter regret than 18:00
  const lateNightMultiplier = isLateNight ? 1.65 : isEveningPeak ? 1.15 : 1.0;

  // Wait-time penalty curve (0-55 pts)
  const waitPenalty = Math.min(55, Math.round((Math.max(0, waitTimeToNextServiceMins) / 360) * 55));

  // Base risk factor from slack
  const slackUrgency = slackMinutes < 0 ? 28 : slackMinutes < 6 ? 18 : slackMinutes < 14 ? 9 : 3;

  const rawUtilityCost = (waitPenalty + slackUrgency) * consequenceWeight * lateNightMultiplier;
  const regretScore = Math.min(100, Math.max(5, Math.round(rawUtilityCost)));
  const urgencyMultiplier = Number((consequenceWeight * lateNightMultiplier).toFixed(2));

  let urgencyTier = 'LOW';
  if (regretScore >= 75) {
    urgencyTier = 'CRITICAL';
  } else if (regretScore >= 52) {
    urgencyTier = 'HIGH';
  } else if (regretScore >= 30) {
    urgencyTier = 'MODERATE';
  }

  const hh = String(Math.floor(timeOfDayMins / 60)).padStart(2, '0');
  const mm = String(timeOfDayMins % 60).padStart(2, '0');
  const waitHoursLabel =
    waitTimeToNextServiceMins >= 60
      ? `${(waitTimeToNextServiceMins / 60).toFixed(1)}h`
      : `${Math.round(waitTimeToNextServiceMins)}m`;

  const explanation = `${hh}:${mm} transfer window with ${waitHoursLabel} wait to next feasible service (${consequenceType.replace(
    '_',
    ' '
  )}, ${urgencyMultiplier}x regret multiplier)${
    isLateNight ? ' — late-night stranding penalty active.' : '.'
  }`;

  return {
    urgencyTier,
    regretScore,
    urgencyMultiplier,
    consequenceType,
    consequenceWeight,
    isLateNight,
    lateNightMultiplier,
    waitTimeToNextServiceMins: Math.round(waitTimeToNextServiceMins),
    missedConnectionImpact: explanation,
  };
}
