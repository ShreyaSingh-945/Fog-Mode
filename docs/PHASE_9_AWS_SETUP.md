# Phase 9 — AWS Integration Setup & Verification Guide

This guide covers all **6 approved AWS steps** from [FOG_MODE_2.0_Implementation_Plan.pdf](./FOG_MODE_2.0_Implementation_Plan.pdf) (no DynamoDB, EventBridge, SQS, Redis, or CloudWatch added).

## Prerequisites

1. An AWS account with permissions to deploy S3, Cognito, SNS, Lambda, API Gateway, IAM, Lightsail/EC2, and Amplify.
2. [AWS CLI v2](https://aws.amazon.com/cli/) configured locally (`aws configure`, recommended region: `ap-south-1`).
3. [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html) (optional, for one-command provisioning via `infra/aws/template.yaml`).

---

## Option A — Provision Core Services with AWS SAM (Recommended)

From the project root:

```bash
sam build --template-file infra/aws/template.yaml
sam deploy --guided \
  --stack-name fogmode-2-0 \
  --region ap-south-1 \
  --capabilities CAPABILITY_IAM
```

Parameters you will be asked for:
- `Stage`: `dev` or `prod`
- `ExpressBackendOrigin`: Public URL of your Lightsail/EC2 backend (e.g., `http://YOUR_LIGHTSAIL_IP:5000`)
- `AlertEmailSubscription`: Your email address to receive `fogmode-alerts` SNS emails (confirm the AWS subscription email!)
- `AllowedCorsOrigin`: Your Amplify URL (or `*` during testing)

Copy the CloudFormation stack outputs into `server/.env`:

```env
AWS_INTEGRATION_ENABLED=true
AWS_REGION=ap-south-1
AWS_S3_BUCKET=<S3BucketName>
AWS_COGNITO_USER_POOL_ID=<CognitoUserPoolId>
AWS_COGNITO_CLIENT_ID=<CognitoUserPoolClientId>
COGNITO_LOCAL_BYPASS=false
AWS_SNS_TOPIC_ARN=<SnsTopicArn>
AWS_FEED_INGEST_LAMBDA_NAME=<FeedIngestLambdaName>
AWS_SNS_DISPATCH_LAMBDA_NAME=<SnsDispatchLambdaName>
AWS_API_GATEWAY_URL=<ApiGatewayUrl>
```

---

## Step-by-Step Service Verification

### 1. Amazon S3 (Static Datasets + Offline Bundles + Raw Feed Archive)
Export/upload the 5 static JSON datasets (`station-layouts.json`, `historical-platforms.json`, `multimodal-matrix.json`, `corridors-graph.json`, `demo-timetables.json`):

```bash
cd server
npm run aws:s3-sync
```

For local dry-run without AWS credentials:
```bash
node src/scripts/syncStaticDataToS3.js --dry-run
```

Offline contingency bundles are automatically uploaded to `s3://<bucket>/offline-bundles/<journeyId>.json` when `GET /api/journeys/:id/offline-bundle` runs with `AWS_INTEGRATION_ENABLED=true`.

### 2. Amazon Cognito (JWT Auth with Local Bypass)
- `server/src/middleware/cognitoAuth.js` uses `aws-jwt-verify` to validate `Authorization: Bearer <idToken>`.
- When `AWS_INTEGRATION_ENABLED=false` or `COGNITO_LOCAL_BYPASS=true`, local/offline testing uses `LOCAL_DEMO_BYPASS` and is never blocked.
- Test authenticated identity: `GET /api/auth/me` with `Authorization: Bearer <idToken>`.

### 3. Amazon SNS (`fogmode-alerts`)
- Confirm your email/SMS subscription in the AWS Console (or click the confirmation link in your inbox).
- Trigger a test notification via:
  ```bash
  curl -X POST http://localhost:5000/api/alerts/test-sns \
    -H "Content-Type: application/json" \
    -d "{}"
  ```
- When `AWS_SNS_DISPATCH_LAMBDA_NAME` is set, alerts route through `fogmode-sns-alert-dispatcher`; otherwise Express publishes directly via `@aws-sdk/client-sns`.

### 4. AWS Lambda (`fogmode-feed-ingest-validator` & `fogmode-sns-alert-dispatcher`)
- Handler source files live in:
  - `infra/aws/lambdas/feed-ingestion-validator/index.mjs`
  - `infra/aws/lambdas/sns-alert-dispatcher/index.mjs`
- Both target Node.js 22 ES Modules and reuse the AWS SDK v3 bundled in the Lambda runtime.
- Test from Express:
  ```bash
  curl -X POST http://localhost:5000/api/aws/lambda/test-ingest \
    -H "Content-Type: application/json" \
    -d '{"trainNumber":"12302","stationCode":"CNB","reportedDelayMins":12}'
  ```

### 5. Amazon API Gateway
- `infra/aws/template.yaml` defines an HTTP API fronting Express (`/api/health`, `/api/{proxy+}`) and the F5 validation Lambda (`/api/lambda/validate-feed`) with throttling (`rateLimit: 25`, `burstLimit: 50`).
- Verify: `curl https://<api-id>.execute-api.ap-south-1.amazonaws.com/api/health`.

### 6. AWS Lightsail / EC2 (Backend) + AWS Amplify (Frontend PWA)
- **Lightsail / EC2**: Clone the repo to `/opt/fogmode`, create `/opt/fogmode/server/.env`, install PM2 (`npm i -g pm2`), and run:
  ```bash
  bash infra/aws/lightsail-deploy.sh
  ```
- **AWS Amplify**: Connect this GitHub repo. Amplify automatically detects root [`amplify.yml`](../amplify.yml) (`appRoot: client`). Add environment variables:
  - `VITE_API_BASE_URL=https://<ApiGatewayUrl>/api`
  - `VITE_AWS_COGNITO_REGION=ap-south-1`
  - `VITE_AWS_COGNITO_USER_POOL_ID=<CognitoUserPoolId>`
  - `VITE_AWS_COGNITO_CLIENT_ID=<CognitoUserPoolClientId>`

---

## Automated Phase 9 Check Runner

Run after configuring `server/.env`:

```bash
cd server
npm run aws:verify
```

Expected output when live AWS is configured: `PASS` for Amazon S3, Amazon Cognito, Amazon SNS, AWS Lambda (F5), and Amazon API Gateway.

## Note on Current Machine Status
The codebase, SDK v3 integrations, Lambda handlers, SAM template, Amplify build spec, and verification scripts are ready. Live AWS resource creation and real-credential verification require `aws` CLI + AWS credentials on the target environment.
