/**
 * Feature 2: Coach-to-Footbridge Micro-Routing.
 * Estimates platform walk distance & time from passenger's coach position to nearest FOB.
 */
export function calculateCoachRouting({
  train,
  station,
  coachCode = 'B4',
  walkSpeedFactor = 1.0,
}) {
  const coaches = train?.coaches?.length
    ? train.coaches
    : ['ENG', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'S1', 'S2', 'S3'];
  const normalizedCoach = String(coachCode || 'B4').toUpperCase();
  const coachIdxRaw = coaches.indexOf(normalizedCoach);
  const coachPosition = coachIdxRaw >= 0 ? coachIdxRaw + 1 : Math.ceil(coaches.length / 2);

  const footbridges = station?.footbridges?.length
    ? station.footbridges
    : [{ name: 'Central FOB', coachIndexPosition: Math.ceil(coaches.length / 2), exitGateName: 'Main Exit' }];

  // Pick closest FOB along platform
  let nearestFob = footbridges[0];
  let minCoachDiff = Math.abs(coachPosition - nearestFob.coachIndexPosition);
  for (const fob of footbridges) {
    const diff = Math.abs(coachPosition - fob.coachIndexPosition);
    if (diff < minCoachDiff) {
      minCoachDiff = diff;
      nearestFob = fob;
    }
  }

  const platformLen = Number(station?.platformLengthMeters || 560);
  const coachPitchMeters = platformLen / Math.max(1, coaches.length);
  const distanceMeters = Math.round(minCoachDiff * coachPitchMeters);

  // Avg walking speed 72 meters/min (~1.2 m/s) scaled by user/group speed factor
  const walkSpeedMpm = 72 * Math.max(0.4, Number(walkSpeedFactor || 1.0));
  const walkTimeMins = Number(Math.max(0.8, distanceMeters / walkSpeedMpm).toFixed(1));

  let instruction = `Exit from ${normalizedCoach} directly toward ${nearestFob.name} (~${distanceMeters}m).`;
  if (coachPosition > nearestFob.coachIndexPosition + 2) {
    instruction = `Coach ${normalizedCoach} is toward the rear relative to ${nearestFob.name}. Walk forward inside train (~${minCoachDiff} coaches) before arrival to save time (~${distanceMeters}m, ~${walkTimeMins} min).`;
  } else if (coachPosition + 2 < nearestFob.coachIndexPosition) {
    instruction = `Coach ${normalizedCoach} is ahead of ${nearestFob.name}. Move toward rear coaches (~${minCoachDiff} coaches) before stopping (~${distanceMeters}m, ~${walkTimeMins} min).`;
  } else {
    instruction = `Ideal position! Coach ${normalizedCoach} stops right near ${nearestFob.name} (~${distanceMeters}m, ~${walkTimeMins} min to ${nearestFob.exitGateName}).`;
  }

  return {
    coach: normalizedCoach,
    coachPosition,
    totalCoaches: coaches.length,
    nearestFob: nearestFob.name,
    exitGate: nearestFob.exitGateName,
    distanceMeters,
    walkTimeMins,
    instruction,
    geometryNote: 'Uses configured demo station platform & FOB coordinates.',
  };
}
