import { getAwsRegion, isAwsIntegrationEnabled } from '../config/aws.js';

let cachedLambdaClient = null;
let cachedRegion = null;

async function getLambdaClient() {
  const region = getAwsRegion();
  if (cachedLambdaClient && cachedRegion === region) {
    return cachedLambdaClient;
  }
  const { LambdaClient } = await import('@aws-sdk/client-lambda');
  cachedLambdaClient = new LambdaClient({ region });
  cachedRegion = region;
  return cachedLambdaClient;
}

async function invokeJsonLambda(functionName, payload) {
  if (!isAwsIntegrationEnabled() || !functionName) {
    return {
      invoked: false,
      mode: 'LOCAL_SIMULATED',
      functionName: functionName || null,
      result: null,
      note: 'AWS_INTEGRATION_ENABLED=false or Lambda function name unset.',
    };
  }

  try {
    const { InvokeCommand } = await import('@aws-sdk/client-lambda');
    const client = await getLambdaClient();
    const response = await client.send(
      new InvokeCommand({
        FunctionName: functionName,
        InvocationType: 'RequestResponse',
        Payload: Buffer.from(JSON.stringify(payload)),
      })
    );

    const decoded = response.Payload
      ? JSON.parse(Buffer.from(response.Payload).toString('utf8'))
      : null;

    if (response.FunctionError) {
      return {
        invoked: false,
        mode: 'LAMBDA_ERROR',
        functionName,
        error: response.FunctionError,
        result: decoded,
        note: `Lambda returned ${response.FunctionError}`,
      };
    }

    // Handle API Gateway style `{ statusCode, body }` responses cleanly
    const parsedResult =
      decoded && typeof decoded.body === 'string' ? JSON.parse(decoded.body) : decoded;

    return {
      invoked: true,
      mode: 'AWS_LAMBDA',
      functionName,
      statusCode: response.StatusCode,
      result: parsedResult,
      note: `Invoked ${functionName} (HTTP ${response.StatusCode})`,
    };
  } catch (err) {
    console.warn(`[Lambda] Invoke failed for ${functionName}: ${err.message}`);
    return {
      invoked: false,
      mode: 'LAMBDA_FALLBACK',
      functionName,
      error: err.message,
      result: null,
      note: `Lambda fallback (${err.message})`,
    };
  }
}

/**
 * Invokes the targeted F5 Feed Ingestion Validator Lambda (`fogmode-feed-ingest-validator`).
 * Does not duplicate Express — only offloads stateless F5 telemetry validation & S3 archival.
 */
export async function invokeFeedIngestLambda({ rawPayload, trainStops = [], latestTrusted = null, duplicateHashExists = false }) {
  const functionName = process.env.AWS_FEED_INGEST_LAMBDA_NAME;
  return invokeJsonLambda(functionName, {
    rawPayload,
    trainStops,
    latestTrusted,
    duplicateHashExists,
    archiveBucket: process.env.AWS_S3_BUCKET || '',
  });
}

/**
 * Invokes the optional SNS Alert Dispatcher Lambda (`fogmode-sns-alert-dispatcher`).
 */
export async function invokeSnsAlertLambda({ subject, payload, topicArn }) {
  const functionName = process.env.AWS_SNS_DISPATCH_LAMBDA_NAME;
  return invokeJsonLambda(functionName, {
    subject,
    payload,
    topicArn: topicArn || process.env.AWS_SNS_TOPIC_ARN || '',
  });
}
