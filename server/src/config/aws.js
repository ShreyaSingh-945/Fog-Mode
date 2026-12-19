/**
 * Centralized Phase 9 AWS configuration & readiness flags.
 * Only approved services are modeled here: S3, Cognito, SNS, Lambda, API Gateway, Lightsail, Amplify.
 * No EventBridge, SQS, Redis, or CloudWatch dependencies.
 */

export function getAwsRegion() {
  return process.env.AWS_REGION || 'ap-south-1';
}

export function isAwsIntegrationEnabled() {
  return process.env.AWS_INTEGRATION_ENABLED === 'true';
}

export function isCognitoBypassEnabled() {
  if (!isAwsIntegrationEnabled()) return true;
  if (process.env.COGNITO_LOCAL_BYPASS === 'true') return true;
  return !(process.env.AWS_COGNITO_USER_POOL_ID && process.env.AWS_COGNITO_CLIENT_ID);
}

export function getAwsServiceStatus() {
  const enabled = isAwsIntegrationEnabled();
  const region = getAwsRegion();
  const s3Bucket = process.env.AWS_S3_BUCKET || '';
  const snsTopicArn = process.env.AWS_SNS_TOPIC_ARN || '';
  const cognitoPoolId = process.env.AWS_COGNITO_USER_POOL_ID || '';
  const cognitoClientId = process.env.AWS_COGNITO_CLIENT_ID || '';
  const feedLambdaName = process.env.AWS_FEED_INGEST_LAMBDA_NAME || '';
  const snsLambdaName = process.env.AWS_SNS_DISPATCH_LAMBDA_NAME || '';
  const apiGatewayUrl = process.env.AWS_API_GATEWAY_URL || '';

  return {
    enabled,
    region,
    services: {
      s3: {
        configured: Boolean(s3Bucket),
        active: enabled && Boolean(s3Bucket),
        mode: enabled && s3Bucket ? 'AWS_S3' : 'LOCAL_SIMULATED',
        bucket: s3Bucket || null,
      },
      cognito: {
        configured: Boolean(cognitoPoolId && cognitoClientId),
        active: !isCognitoBypassEnabled(),
        mode: isCognitoBypassEnabled() ? 'LOCAL_DEMO_BYPASS' : 'AWS_COGNITO_JWT',
        userPoolId: cognitoPoolId || null,
        clientId: cognitoClientId || null,
      },
      sns: {
        configured: Boolean(snsTopicArn),
        active: enabled && Boolean(snsTopicArn),
        mode: enabled && snsTopicArn ? 'AWS_SNS' : 'LOCAL_SIMULATED',
        topicArn: snsTopicArn || null,
      },
      lambda: {
        configured: Boolean(feedLambdaName || snsLambdaName),
        active: enabled && Boolean(feedLambdaName || snsLambdaName),
        mode: enabled && (feedLambdaName || snsLambdaName) ? 'AWS_LAMBDA' : 'EXPRESS_LOCAL',
        feedIngestFunction: feedLambdaName || null,
        snsDispatchFunction: snsLambdaName || null,
      },
      apiGateway: {
        configured: Boolean(apiGatewayUrl),
        url: apiGatewayUrl || null,
      },
    },
  };
}
