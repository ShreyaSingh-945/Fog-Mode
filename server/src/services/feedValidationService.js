import crypto from 'crypto';
import Train from '../models/Train.js';
import TrainStatusEvent from '../models/TrainStatusEvent.js';
import ChaosScenario from '../models/ChaosScenario.js';
import { invokeFeedIngestLambda } from './lambdaService.js';
import { archiveRawFeedEventToS3 } from './s3Service.js';
import { ApiError } from '../utils/ApiError.js';

const MAX_PLAUSIBLE_SPEED_KMH = 180;
const FUTURE_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

function computePayloadHash(payload) {
  const canonical = JSON.stringify({
    trainNumber: payload.trainNumber,
    stationCode: payload.stationCode,
    reportedDelayMins: payload.reportedDelayMins,
    reportedPlatform: payload.reportedPlatform,
    eventTimestamp: new Date(payload.eventTimestamp).toISOString(),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24);
}

/**
 * Feature 5: Feed Trust & Ghost-Update Detector.
 * Validates incoming telemetry against timetable, sequence, timestamps, duplicates, and physical speed limits.
 * Never allows QUARANTINED data to overwrite the latest TRUSTED train status.
 */
export async function validateAndIngestTrainUpdate(rawPayload) {
  const trainNumber = String(rawPayload.trainNumber || '').trim();
  const stationCode = String(rawPayload.stationCode || '').toUpperCase().trim();
  const reportedDelayMins = Number(rawPayload.reportedDelayMins);
  const reportedPlatform = String(rawPayload.reportedPlatform || '1').trim();
  const eventTimestamp = rawPayload.eventTimestamp
    ? new Date(rawPayload.eventTimestamp)
    : new Date();
  const source = rawPayload.source || 'SIMULATED_PROVIDER';

  if (!trainNumber || !stationCode || Number.isNaN(reportedDelayMins)) {
    throw new ApiError(400, 'trainNumber, stationCode, and numeric reportedDelayMins are required');
  }

  if (Number.isNaN(eventTimestamp.getTime())) {
    throw new ApiError(400, 'Invalid eventTimestamp format');
  }

  const train = await Train.findOne({ trainNumber }).lean();
  if (!train) {
    throw new ApiError(404, `Train not found: ${trainNumber}`);
  }

  const stop = train.stops.find((s) => s.stationCode === stationCode);
  const stationSequence =
    rawPayload.stationSequence !== undefined
      ? Number(rawPayload.stationSequence)
      : stop?.sequence ?? -1;
  const distanceKm =
    rawPayload.distanceKm !== undefined ? Number(rawPayload.distanceKm) : stop?.distanceKm ?? 0;

  const latestTrusted = await TrainStatusEvent.findOne({
    trainNumber,
    trustStatus: 'TRUSTED',
  })
    .sort({ eventTimestamp: -1, createdAt: -1 })
    .lean();

  const payloadHash = computePayloadHash({
    trainNumber,
    stationCode,
    reportedDelayMins,
    reportedPlatform,
    eventTimestamp,
  });

  const duplicateEvent = await TrainStatusEvent.findOne({ trainNumber, payloadHash }).lean();

  const quarantineReasons = [];
  const reviewReasons = [];

  // 1. Timetable & station membership check (allow live passing stations within route distance)
  const isLivePassingStation =
    source === 'RAILRADAR_LIVE' && Boolean(rawPayload.isPassingStation);
  if (!stop && !isLivePassingStation) {
    quarantineReasons.push(`Station ${stationCode} is not on train ${trainNumber} timetable`);
  } else if (!stop && isLivePassingStation) {
    const maxRouteKm = Math.max(...(train.stops || []).map((s) => Number(s.distanceKm || 0)), 0);
    if (!Number.isFinite(distanceKm) || distanceKm < 0 || (maxRouteKm > 0 && distanceKm > maxRouteKm + 25)) {
      quarantineReasons.push(
        `Passing station ${stationCode} distance (${distanceKm} km) exceeds route range (0-${maxRouteKm} km)`
      );
    }
  }

  // 2. Duplicate detection
  if (duplicateEvent) {
    reviewReasons.push('Duplicate telemetry payload detected (already ingested)');
  }

  // 3. Future timestamp skew check
  const nowMs = Date.now();
  if (eventTimestamp.getTime() - nowMs > FUTURE_SKEW_TOLERANCE_MS) {
    quarantineReasons.push('Timestamp is unrealistically ahead of current clock (> 5 mins)');
  }

  // 4. Negative or absurd delay check
  if (reportedDelayMins < -15 || reportedDelayMins > 720) {
    quarantineReasons.push(`Implausible delay value (${reportedDelayMins} mins)`);
  }

  // Checks relative to latest TRUSTED baseline
  if (latestTrusted) {
    const prevTimeMs = new Date(latestTrusted.eventTimestamp).getTime();
    const deltaMs = eventTimestamp.getTime() - prevTimeMs;
    const deltaHours = deltaMs / 3600000;

    // 5. Out-of-order timestamp check
    if (deltaMs < -60000) {
      quarantineReasons.push(
        `Out-of-order timestamp: update is older than latest trusted status (${latestTrusted.stationCode})`
      );
    }

    // 6. Station sequence regression check (relaxed for live passing updates checked by distanceKm)
    if (!isLivePassingStation && stationSequence > 0 && stationSequence < latestTrusted.stationSequence) {
      quarantineReasons.push(
        `Backward station sequence (${stationCode} seq ${stationSequence} < trusted seq ${latestTrusted.stationSequence})`
      );
    }

    // 7. Physical plausibility / speed check (dist / deltaT)
    const deltaKm = distanceKm - Number(latestTrusted.distanceKm || 0);
    if (deltaKm > 10) {
      if (deltaHours <= 0.005) {
        quarantineReasons.push(
          `Physically impossible jump: +${deltaKm} km in near-zero elapsed time`
        );
      } else {
        const impliedSpeedKmh = deltaKm / deltaHours;
        if (impliedSpeedKmh > MAX_PLAUSIBLE_SPEED_KMH) {
          quarantineReasons.push(
            `Physically impossible speed (~${Math.round(impliedSpeedKmh)} km/h exceeds ${MAX_PLAUSIBLE_SPEED_KMH} km/h ceiling)`
          );
        }
      }
    }

    // 8. Sudden delay jump review check
    const delayJump = Math.abs(reportedDelayMins - Number(latestTrusted.reportedDelayMins || 0));
    if (delayJump > 90 && quarantineReasons.length === 0) {
      reviewReasons.push(
        `Large sudden delay shift (+${delayJump} mins vs prior trusted update); flagged for review`
      );
    }
  }

  let trustStatus = 'TRUSTED';
  let validationReasons = ['All sequence, timestamp, duplicate, and speed checks passed'];
  let validatorEngine = 'EXPRESS_LOCAL';

  if (quarantineReasons.length > 0) {
    trustStatus = 'QUARANTINED';
    validationReasons = quarantineReasons;
  } else if (reviewReasons.length > 0) {
    trustStatus = 'REVIEW';
    validationReasons = reviewReasons;
  }

  // Phase 9: Optional offload to `fogmode-feed-ingest-validator` Lambda when configured
  if (process.env.AWS_INTEGRATION_ENABLED === 'true' && process.env.AWS_FEED_INGEST_LAMBDA_NAME) {
    const lambdaCheck = await invokeFeedIngestLambda({
      rawPayload: {
        trainNumber,
        stationCode,
        stationSequence,
        distanceKm,
        reportedDelayMins,
        reportedPlatform,
        eventTimestamp: eventTimestamp.toISOString(),
        source,
      },
      trainStops: train.stops,
      latestTrusted,
      duplicateHashExists: Boolean(duplicateEvent),
    });
    if (lambdaCheck.invoked && lambdaCheck.result?.trustStatus) {
      trustStatus = lambdaCheck.result.trustStatus;
      validationReasons = lambdaCheck.result.validationReasons || validationReasons;
      validatorEngine = `AWS_LAMBDA:${lambdaCheck.functionName}`;
    }
  }

  // Non-blocking S3 raw feed archival when AWS S3 is enabled
  const s3Archive = await archiveRawFeedEventToS3(
    {
      trainNumber,
      stationCode,
      stationSequence,
      distanceKm,
      reportedDelayMins,
      reportedPlatform,
      eventTimestamp: eventTimestamp.toISOString(),
      source,
      payloadHash,
    },
    trustStatus
  );

  const savedEvent = await TrainStatusEvent.create({
    trainNumber,
    stationCode,
    stationSequence: stationSequence > 0 ? stationSequence : 1,
    distanceKm,
    reportedDelayMins,
    reportedPlatform,
    trustStatus,
    validationReasons,
    payloadHash,
    source,
    eventTimestamp,
  });

  const statusSnapshot = await getTrainTrustSnapshot(trainNumber);

  return {
    ingestedEvent: savedEvent,
    validatorEngine,
    s3Archive,
    ...statusSnapshot,
  };
}

/**
 * Returns the preserved latest TRUSTED status, latest raw attempt (even if quarantined),
 * recent audit events, and data freshness metrics.
 */
export async function getTrainTrustSnapshot(trainNumber) {
  const [trustedEvent, latestAnyEvent, recentEvents, chaos] = await Promise.all([
    TrainStatusEvent.findOne({ trainNumber, trustStatus: 'TRUSTED' })
      .sort({ eventTimestamp: -1, createdAt: -1 })
      .lean(),
    TrainStatusEvent.findOne({ trainNumber }).sort({ createdAt: -1 }).lean(),
    TrainStatusEvent.find({ trainNumber }).sort({ createdAt: -1 }).limit(8).lean(),
    ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean(),
  ]);

  const baseAgeMins = trustedEvent
    ? Math.max(0, Math.round((Date.now() - new Date(trustedEvent.createdAt).getTime()) / 60000))
    : 999;

  const effectiveAgeMins = baseAgeMins + Number(chaos?.staleMinutesOverride || 0);
  const freshnessStatus =
    effectiveAgeMins <= 5 ? 'FRESH' : effectiveAgeMins <= 15 ? 'AGING' : 'STALE';

  return {
    trainNumber,
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    trustedState: trustedEvent || null,
    latestAttempt: latestAnyEvent || null,
    quarantineAlertActive: Boolean(
      latestAnyEvent && latestAnyEvent.trustStatus === 'QUARANTINED'
    ),
    freshness: {
      ageMinutes: effectiveAgeMins,
      status: freshnessStatus,
      lastTrustedAt: trustedEvent?.createdAt || null,
    },
    recentEvents,
  };
}
