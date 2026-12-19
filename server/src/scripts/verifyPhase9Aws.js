import dotenv from 'dotenv';
import { getAwsRegion, getAwsServiceStatus, isAwsIntegrationEnabled } from '../config/aws.js';
import { uploadJsonToS3, verifyS3BucketAccess } from '../services/s3Service.js';
import { verifySnsTopicAccess } from '../services/snsService.js';
import { invokeFeedIngestLambda } from '../services/lambdaService.js';

dotenv.config();

/**
 * Phase 9 Verification Gate Runner
 * Tests each approved AWS service individually and prints PASS / SKIPPED / FAIL.
 * Usage: node src/scripts/verifyPhase9Aws.js
 */
async function main() {
  const status = getAwsServiceStatus();
  const report = [];

  console.log('\n=== FOG MODE 2.0 — Phase 9 AWS Verification ===');
  console.log(`AWS_INTEGRATION_ENABLED: ${isAwsIntegrationEnabled()}`);
  console.log(`AWS_REGION: ${getAwsRegion()}\n`);

  // 1. Amazon S3
  try {
    const s3Check = await verifyS3BucketAccess();
    if (s3Check.skipped) {
      report.push({ service: 'Amazon S3', status: 'SKIPPED', detail: s3Check.reason });
    } else {
      const smokeUpload = await uploadJsonToS3({
        key: 'healthcheck/phase9-smoke.json',
        data: { service: 'fogmode-2.0', check: 's3-smoke', timestamp: new Date().toISOString() },
      });
      report.push({
        service: 'Amazon S3',
        status: smokeUpload.uploaded ? 'PASS' : 'FAIL',
        detail: smokeUpload.note,
      });
    }
  } catch (err) {
    report.push({ service: 'Amazon S3', status: 'FAIL', detail: err.message });
  }

  // 2. Amazon Cognito JWKS / Pool Reachability
  try {
    const poolId = process.env.AWS_COGNITO_USER_POOL_ID;
    const region = getAwsRegion();
    if (!status.services.cognito.configured || !isAwsIntegrationEnabled()) {
      report.push({
        service: 'Amazon Cognito',
        status: 'SKIPPED',
        detail: 'AWS_INTEGRATION_ENABLED=true, AWS_COGNITO_USER_POOL_ID, and AWS_COGNITO_CLIENT_ID required',
      });
    } else {
      const jwksUrl = `https://cognito-idp.${region}.amazonaws.com/${poolId}/.well-known/jwks.json`;
      const res = await fetch(jwksUrl);
      const body = await res.json();
      const keyCount = Array.isArray(body?.keys) ? body.keys.length : 0;
      report.push({
        service: 'Amazon Cognito',
        status: res.ok && keyCount > 0 ? 'PASS' : 'FAIL',
        detail: `JWKS HTTP ${res.status}, ${keyCount} signing key(s) from ${jwksUrl}`,
      });
    }
  } catch (err) {
    report.push({ service: 'Amazon Cognito', status: 'FAIL', detail: err.message });
  }

  // 3. Amazon SNS
  try {
    const snsCheck = await verifySnsTopicAccess();
    if (snsCheck.skipped) {
      report.push({ service: 'Amazon SNS', status: 'SKIPPED', detail: snsCheck.reason });
    } else {
      report.push({
        service: 'Amazon SNS',
        status: 'PASS',
        detail: `Topic reachable (${snsCheck.subscriptionsConfirmed} confirmed, ${snsCheck.subscriptionsPending} pending)`,
      });
    }
  } catch (err) {
    report.push({ service: 'Amazon SNS', status: 'FAIL', detail: err.message });
  }

  // 4. AWS Lambda (F5 Validator)
  try {
    if (!isAwsIntegrationEnabled() || !process.env.AWS_FEED_INGEST_LAMBDA_NAME) {
      report.push({
        service: 'AWS Lambda (F5)',
        status: 'SKIPPED',
        detail: 'AWS_INTEGRATION_ENABLED=true and AWS_FEED_INGEST_LAMBDA_NAME required',
      });
    } else {
      const lambdaRes = await invokeFeedIngestLambda({
        rawPayload: {
          trainNumber: '12302',
          stationCode: 'CNB',
          stationSequence: 3,
          distanceKm: 440,
          reportedDelayMins: 10,
          reportedPlatform: '4',
          eventTimestamp: new Date().toISOString(),
          source: 'PHASE9_VERIFY_SCRIPT',
        },
        trainStops: [
          { stationCode: 'NDLS', sequence: 1, distanceKm: 0 },
          { stationCode: 'CNB', sequence: 3, distanceKm: 440 },
        ],
        latestTrusted: null,
        duplicateHashExists: false,
      });
      report.push({
        service: 'AWS Lambda (F5)',
        status: lambdaRes.invoked && lambdaRes.result?.trustStatus === 'TRUSTED' ? 'PASS' : 'FAIL',
        detail: lambdaRes.note,
      });
    }
  } catch (err) {
    report.push({ service: 'AWS Lambda (F5)', status: 'FAIL', detail: err.message });
  }

  // 5. Amazon API Gateway
  try {
    const apiGwUrl = process.env.AWS_API_GATEWAY_URL;
    if (!apiGwUrl) {
      report.push({
        service: 'Amazon API Gateway',
        status: 'SKIPPED',
        detail: 'AWS_API_GATEWAY_URL not configured',
      });
    } else {
      const healthUrl = `${apiGwUrl.replace(/\/$/, '')}/api/health`;
      const res = await fetch(healthUrl);
      report.push({
        service: 'Amazon API Gateway',
        status: res.ok ? 'PASS' : 'FAIL',
        detail: `GET ${healthUrl} -> HTTP ${res.status}`,
      });
    }
  } catch (err) {
    report.push({ service: 'Amazon API Gateway', status: 'FAIL', detail: err.message });
  }

  for (const row of report) {
    const badge = row.status === 'PASS' ? '[PASS]   ' : row.status === 'SKIPPED' ? '[SKIPPED]' : '[FAIL]   ';
    console.log(`${badge} ${row.service} — ${row.detail}`);
  }

  const failed = report.filter((r) => r.status === 'FAIL').length;
  const skipped = report.filter((r) => r.status === 'SKIPPED').length;
  console.log(`\nSummary: ${report.length - failed - skipped} PASS, ${skipped} SKIPPED, ${failed} FAIL\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

main();
