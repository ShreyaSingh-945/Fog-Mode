import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

const snsClient = new SNSClient({ region: process.env.AWS_REGION || 'ap-south-1' });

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
 * AWS Lambda: fogmode-sns-alert-dispatcher (Node.js 22 ES Module)
 * Publishes F4 Hysteresis-approved alerts to Amazon SNS (`fogmode-alerts`).
 */
export async function handler(event) {
  const isApiGateway = Boolean(event?.requestContext || typeof event?.body === 'string');

  try {
    const input = parseEvent(event);
    const topicArn = input.topicArn || process.env.AWS_SNS_TOPIC_ARN;
    const subject = String(input.subject || 'Fog Mode 2.0 Connection Alert').slice(0, 100);
    const payload = input.payload || {
      service: 'FOG_MODE_2.0',
      transition: input.transition || 'UNKNOWN',
      reason: input.reason || 'Dispatched via fogmode-sns-alert-dispatcher Lambda',
      timestamp: new Date().toISOString(),
    };

    if (!topicArn) {
      return buildResponse(
        400,
        { ok: false, published: false, error: 'AWS_SNS_TOPIC_ARN is required' },
        isApiGateway
      );
    }

    const res = await snsClient.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: subject,
        Message: JSON.stringify(payload, null, 2),
        MessageAttributes: {
          service: { DataType: 'String', StringValue: 'FOG_MODE_2.0' },
          ...(payload.journeyId
            ? { journeyId: { DataType: 'String', StringValue: String(payload.journeyId) } }
            : {}),
        },
      })
    );

    console.log(`[SNS-Lambda] Published alert MessageId=${res.MessageId} to ${topicArn}`);

    return buildResponse(
      200,
      {
        ok: true,
        published: true,
        messageId: res.MessageId || null,
        topicArn,
      },
      isApiGateway
    );
  } catch (err) {
    console.error('[SNS-Lambda] Publish error:', err.message);
    return buildResponse(
      500,
      { ok: false, published: false, error: err.message },
      isApiGateway
    );
  }
}
