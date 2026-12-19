import { getAwsRegion, isAwsIntegrationEnabled } from '../config/aws.js';
import { invokeSnsAlertLambda } from './lambdaService.js';

let cachedSnsClient = null;
let cachedRegion = null;

async function getSnsClient() {
  const region = getAwsRegion();
  if (cachedSnsClient && cachedRegion === region) {
    return cachedSnsClient;
  }
  const { SNSClient } = await import('@aws-sdk/client-sns');
  cachedSnsClient = new SNSClient({ region });
  cachedRegion = region;
  return cachedSnsClient;
}

export function isSnsActive() {
  return isAwsIntegrationEnabled() && Boolean(process.env.AWS_SNS_TOPIC_ARN);
}

/**
 * Dispatches Fog Mode alert notifications via:
 *  1) Optional `fogmode-sns-alert-dispatcher` Lambda (if AWS_SNS_DISPATCH_LAMBDA_NAME is set)
 *  2) Direct Amazon SNS Topic publish via AWS SDK v3 (if AWS_SNS_TOPIC_ARN is set)
 *  3) Transparent LOCAL_SIMULATED console log fallback when AWS flags are off
 */
export async function publishFogModeAlert({ journey, fromState, toState, reason }) {
  const topicArn = process.env.AWS_SNS_TOPIC_ARN;
  const snsLambdaName = process.env.AWS_SNS_DISPATCH_LAMBDA_NAME;

  const messagePayload = {
    service: 'FOG_MODE_2.0',
    journeyId: String(journey._id),
    title: journey.title,
    route: `${journey.leg1?.trainNumber || ''} -> ${journey.leg2?.trainNumber || ''}`,
    transition: `${fromState} -> ${toState}`,
    reason,
    timestamp: new Date().toISOString(),
  };

  const subject = `Fog Mode Alert: ${toState} (${journey.leg1?.trainNumber || 'L1'} -> ${journey.leg2?.trainNumber || 'L2'})`;

  if (!isAwsIntegrationEnabled()) {
    console.log(
      `[F4-SNS-LOCAL] Simulated alert dispatch for journey ${journey._id}: ${fromState} -> ${toState} (${reason})`
    );
    return {
      snsPublished: false,
      mode: 'LOCAL_SIMULATED',
      note: 'AWS_INTEGRATION_ENABLED=false; alert logged locally without external SNS call.',
    };
  }

  // Prefer targeted SNS dispatcher Lambda if explicitly configured
  if (snsLambdaName) {
    const lambdaRes = await invokeSnsAlertLambda({
      subject,
      payload: messagePayload,
      topicArn,
    });
    if (lambdaRes.invoked && lambdaRes.result?.published) {
      return {
        snsPublished: true,
        mode: 'AWS_LAMBDA_SNS',
        messageId: lambdaRes.result.messageId || null,
        note: `Dispatched via Lambda ${snsLambdaName} -> SNS`,
      };
    }
    console.warn(`[F4-SNS] Lambda dispatcher fell back to direct SNS: ${lambdaRes.note}`);
  }

  if (!topicArn) {
    return {
      snsPublished: false,
      mode: 'LOCAL_SIMULATED',
      note: 'AWS_SNS_TOPIC_ARN is unset; alert logged locally without external SNS call.',
    };
  }

  try {
    const { PublishCommand } = await import('@aws-sdk/client-sns');
    const client = await getSnsClient();
    const response = await client.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: subject.slice(0, 100),
        Message: JSON.stringify(messagePayload, null, 2),
        MessageAttributes: {
          alertState: { DataType: 'String', StringValue: String(toState) },
          journeyId: { DataType: 'String', StringValue: String(journey._id) },
        },
      })
    );

    return {
      snsPublished: true,
      mode: 'AWS_SNS',
      messageId: response.MessageId || null,
      note: `Published to ${topicArn} (MessageId: ${response.MessageId || 'n/a'})`,
    };
  } catch (err) {
    console.warn(`[F4-SNS] SNS publish skipped/failed safely: ${err.message}`);
    return {
      snsPublished: false,
      mode: 'SNS_FALLBACK',
      error: err.message,
      note: `SNS fallback (${err.message})`,
    };
  }
}

/**
 * Verifies SNS topic attributes (used by Phase 9 verification script).
 */
export async function verifySnsTopicAccess() {
  const topicArn = process.env.AWS_SNS_TOPIC_ARN;
  if (!isSnsActive()) {
    return {
      ok: false,
      skipped: true,
      reason: 'AWS_INTEGRATION_ENABLED=true and AWS_SNS_TOPIC_ARN are required',
    };
  }
  const { GetTopicAttributesCommand } = await import('@aws-sdk/client-sns');
  const client = await getSnsClient();
  const res = await client.send(new GetTopicAttributesCommand({ TopicArn: topicArn }));
  return {
    ok: true,
    skipped: false,
    topicArn,
    subscriptionsConfirmed: Number(res.Attributes?.SubscriptionsConfirmed || 0),
    subscriptionsPending: Number(res.Attributes?.SubscriptionsPending || 0),
  };
}
