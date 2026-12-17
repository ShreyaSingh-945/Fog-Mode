/**
 * Feature 3: Last-Minute Platform-Switch Volatility Guard.
 * Adds uncertainty buffer based on configured historical switch frequency and delay state.
 */
export function evaluatePlatformVolatility({
  station,
  connectingDelayMins = 0,
  forcePlatformSwitch = false,
}) {
  const baseRate = Number(station?.historicalSwitchRate ?? 0.2);
  let volatilityScore = Number(station?.platformVolatilityScore ?? Math.round(baseRate * 100));

  if (connectingDelayMins >= 10) volatilityScore += 15;
  if (forcePlatformSwitch) volatilityScore = Math.max(volatilityScore + 25, 82);
  volatilityScore = Math.min(100, volatilityScore);

  const tier = volatilityScore >= 60 ? 'HIGH' : volatilityScore >= 30 ? 'MODERATE' : 'LOW';
  const extraBufferMins = forcePlatformSwitch
    ? 5
    : tier === 'HIGH'
      ? 4
      : tier === 'MODERATE'
        ? 2
        : 1;

  return {
    stationCode: station?.code || 'UNKNOWN',
    historicalSwitchRatePct: Math.round(baseRate * 100),
    volatilityScore,
    tier,
    extraBufferMins,
    forcedSwitchSimulated: Boolean(forcePlatformSwitch),
    uncertaintyNote:
      'Platform switch risk is estimated from configured historical frequency; future platform changes cannot be predicted with certainty.',
  };
}
