import crypto from 'crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const MAX_PLAUSIBLE_SPEED_KMH = 180;
const FUTURE_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

const s3Client = new S3Client({ region: process.env.AWS_REGION || 'ap-south-1' });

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

function parseEvent(event) {
  if (typeof event?.body === 'string') {
    return JSON.parse(event.body);
  }
  return event || {};
}

function buildResponse(statusCode, payload, isApiGateway) {
  if (isApiGateway) {
    return {
      statusCode,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify(payload),
    };
  }
  return payload;
}

/**
 * AWS Lambda: fogmode-feed-ingest-validator (Node.js 22 ES Module)
 * Stateless F5 Feed Trust & Ghost-Update validation worker + optional S3 raw archive.
 * Supports both direct SDK invocation from Express and API Gateway HTTP API proxy requests.
 */
export async function handler(event) {
  const isApiGateway = Boolean(event?.requestContext || typeof event?.body === 'string');

  try {
    const input = parseEvent(event);
    const rawPayload = input.rawPayload || input;
    const trainStops = Array.isArray(input.trainStops) ? input.trainStops : [];
    const latestTrusted = input.latestTrusted || null;
    const duplicateHashExists = Boolean(input.duplicateHashExists);
    const archiveBucket = input.archiveBucket || process.env.AWS_S3_BUCKET || '';

    const trainNumber = String(rawPayload.trainNumber || '').trim();
    const stationCode = String(rawPayload.stationCode || '').toUpperCase().trim();
    const reportedDelayMins = Number(rawPayload.reportedDelayMins);
    const reportedPlatform = String(rawPayload.reportedPlatform || '1').trim();
    const eventTimestamp = rawPayload.eventTimestamp
      ? new Date(rawPayload.eventTimestamp)
      : new Date();
    const source = rawPayload.source || 'LAMBDA_INGEST';

    if (!trainNumber || !stationCode || Number.isNaN(reportedDelayMins)) {
      return buildResponse(
        400,
        {
          ok: false,
          error: 'trainNumber, stationCode, and numeric reportedDelayMins are required',
        },
        isApiGateway
      );
    }

    if (Number.isNaN(eventTimestamp.getTime())) {
      return buildResponse(
        400,
        { ok: false, error: 'Invalid eventTimestamp format' },
        isApiGateway
      );
    }

    const stop =
      trainStops.length > 0
        ? trainStops.find((s) => s.stationCode === stationCode)
        : { stationCode, sequence: rawPayload.stationSequence ?? 1, distanceKm: rawPayload.distanceKm ?? 0 };

    const stationSequence =
      rawPayload.stationSequence !== undefined
        ? Number(rawPayload.stationSequence)
        : stop?.sequence ?? -1;
    const distanceKm =
      rawPayload.distanceKm !== undefined ? Number(rawPayload.distanceKm) : stop?.distanceKm ?? 0;

    const payloadHash = computePayloadHash({
      trainNumber,
      stationCode,
      reportedDelayMins,
      reportedPlatform,
      eventTimestamp,
    });

    const quarantineReasons = [];
    const reviewReasons = [];

    if (trainStops.length > 0 && !stop) {
      quarantineReasons.push(`Station ${stationCode} is not on train ${trainNumber} timetable`);
    }

    if (duplicateHashExists) {
      reviewReasons.push('Duplicate telemetry payload detected (already ingested)');
    }

    const nowMs = Date.now();
    if (eventTimestamp.getTime() - nowMs > FUTURE_SKEW_TOLERANCE_MS) {
      quarantineReasons.push('Timestamp is unrealistically ahead of current clock (> 5 mins)');
    }

    if (reportedDelayMins < -15 || reportedDelayMins > 720) {
      quarantineReasons.push(`Implausible delay value (${reportedDelayMins} mins)`);
    }

    if (latestTrusted) {
      const prevTimeMs = new Date(latestTrusted.eventTimestamp).getTime();
      const deltaMs = eventTimestamp.getTime() - prevTimeMs;
      const deltaHours = deltaMs / 3600000;

      if (deltaMs < -60000) {
        quarantineReasons.push(
          `Out-of-order timestamp: update is older than latest trusted status (${latestTrusted.stationCode})`
        );
      }

      if (stationSequence > 0 && stationSequence < latestTrusted.stationSequence) {
        quarantineReasons.push(
          `Backward station sequence (${stationCode} seq ${stationSequence} < trusted seq ${latestTrusted.stationSequence})`
        );
      }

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

      const delayJump = Math.abs(reportedDelayMins - Number(latestTrusted.reportedDelayMins || 0));
      if (delayJump > 90 && quarantineReasons.length === 0) {
        reviewReasons.push(
          `Large sudden delay shift (+${delayJump} mins vs prior trusted update); flagged for review`
        );
      }
    }

    let trustStatus = 'TRUSTED';
    let validationReasons = ['All sequence, timestamp, duplicate, and speed checks passed'];
    if (quarantineReasons.length > 0) {
      trustStatus = 'QUARANTINED';
      validationReasons = quarantineReasons;
    } else if (reviewReasons.length > 0) {
      trustStatus = 'REVIEW';
      validationReasons = reviewReasons;
    }

    let archivedKey = null;
    if (archiveBucket) {
      const safeTrain = trainNumber.replace(/[^a-zA-Z0-9_-]/g, '');
      const safeTs = new Date().toISOString().replace(/[:.]/g, '-');
      archivedKey = `raw-feed-archive/${safeTrain}/${safeTs}-${trustStatus}.json`;
      await s3Client.send(
        new PutObjectCommand({
          Bucket: archiveBucket,
          Key: archivedKey,
          ContentType: 'application/json',
          Body: JSON.stringify(
            {
              archivedAt: new Date().toISOString(),
              validator: 'fogmode-feed-ingest-validator',
              trustStatus,
              validationReasons,
              payloadHash,
              rawPayload,
            },
            null,
            2
          ),
        })
      );
    }

    const result = {
      ok: true,
      validator: 'fogmode-feed-ingest-validator',
      trainNumber,
      stationCode,
      stationSequence,
      distanceKm,
      reportedDelayMins,
      reportedPlatform,
      trustStatus,
      validationReasons,
      payloadHash,
      source,
      eventTimestamp: eventTimestamp.toISOString(),
      archivedKey,
    };

    console.log(
      `[F5-Lambda] ${trainNumber}@${stationCode} -> ${trustStatus}${archivedKey ? ` (archived: ${archivedKey})` : ''}`
    );

    return buildResponse(200, result, isApiGateway);
  } catch (err) {
    console.error('[F5-Lambda] Error:', err.message);
    return buildResponse(500, { ok: false, error: err.message }, isApiGateway);
  }
}
