# Phase 11 — Production Deployment, Demo, and Handover

## Deployment topology
- React PWA: AWS Amplify (`amplify.yml`, app root `client`)
- Express API: AWS Lightsail or EC2 (`server/Dockerfile`)
- Primary database: MongoDB Atlas
- Object storage: Amazon S3 (private bucket; backend IAM role/credentials)
- Authentication: Amazon Cognito (JWT verification)
- Selected asynchronous ingestion: AWS Lambda
- Public API front door: API Gateway (configure its integration and CORS to the deployed Express API)
- Alerts: in-app history + browser Web Push. SNS/SMS is intentionally not used, per the project owner's earlier instruction.

## Before deployment
1. Complete Phase 10 and attach actual test evidence.
2. Create production MongoDB Atlas database user with least privilege and allow only required network access.
3. Create production Cognito User Pool and app client (public client, no client secret).
4. Create private S3 bucket with block-public-access enabled.
5. Create IAM role/user limited to the required bucket and Lambda invoke permissions.
6. Deploy the feed-ingestion Lambda and configure its name/ARN.
7. Deploy Express to Lightsail/EC2 with HTTPS reverse proxy and process restart (systemd or Docker).
8. Deploy React to Amplify and set the production API URL.
9. Configure API Gateway only after the backend origin is reachable over HTTPS. Set CORS to the exact Amplify domain.
10. Verify the production health endpoint, auth, trip creation, evaluation, offline cache, and alert history.

## Environment variables
Copy the `.env.example` files to `.env`; never commit real secrets.

### Server
Set `NODE_ENV=production`, `PORT`, `MONGODB_URI`, `CLIENT_URL`, and the AWS variables documented in `server/.env.example`. Set `AWS_INTEGRATION_ENABLED=true` only after S3/Lambda/IAM are configured. Set `COGNITO_LOCAL_BYPASS=false` in production and provide the real Cognito User Pool ID and app client ID.

### Client
Set `VITE_API_BASE_URL` to the deployed HTTPS API origin plus `/api`. Set Cognito region, user-pool ID, and app-client ID only when the Cognito UI is configured in the client.

## Deployment commands
Backend:
```bash
cd server
npm ci --omit=dev
npm start
```

Frontend:
```bash
cd client
npm ci
npm run build
```
Deploy `client/dist` through Amplify. The repository `amplify.yml` configures this build.

Container option:
```bash
cd server
docker build -t fogmode-api .
docker run --env-file .env -p 5000:5000 fogmode-api
```

## 3–5 minute judge demo script
1. **0:00–0:30 — Problem & honesty:** Explain connection risk under delay, fog, platform changes, crowd, and patchy connectivity. State that the railway feed is simulated.
2. **0:30–1:00 — Plan a trip:** Create the two-train journey and show the interchange and transfer margin.
3. **1:00–1:40 — Normal evaluation:** Show slack minutes, risk decision, coach walk guidance, and backup options.
4. **1:40–2:20 — Disruption:** Use the Chaos Simulator to add delay and platform/crowd pressure; re-evaluate and explain the changed slack.
5. **2:20–2:50 — Group travel:** Add a slower companion / luggage and show the group transfer constraint.
6. **2:50–3:20 — Missed connection:** Apply dense fog/high delay; show SPRINT mode and the next viable escape options.
7. **3:20–3:50 — Offline:** Show the cached journey after disabling network, including the cached timestamp.
8. **3:50–4:20 — Trust & alerts:** Inject a ghost feed and show quarantine; show alert history and cooldown suppression.
9. **4:20–5:00 — Architecture & limitations:** Briefly show deployment topology, test evidence, and limitations.

## API and database documentation
The API routes are mounted under `/api`. Primary route modules:
- `healthRoutes.js`: health and auth status
- `referenceRoutes.js`: stations, trains, corridors
- `journeyRoutes.js`: journey CRUD and offline bundle
- `intelligenceRoutes.js`: evaluation, alerts, alternatives and AWS test hooks
- `feedRoutes.js`: feed ingestion and trust status
- `groupRoutes.js`: companion profiles
- `chaosRoutes.js`: controlled simulation
- `awsRoutes.js`: S3/Lambda integration status and operations

MongoDB models are in `server/src/models`. Seed data is in `server/src/seed`.

## Honest limitations
- Railway timetable and status data are simulated; no official live railway feed is claimed.
- Seat availability and passenger counts are estimates/simulations, not official inventory.
- Heuristics (walking time, congestion, platform volatility, delay recovery, crowd capacity) are explainable estimates, not guaranteed station measurements.
- Browser offline behavior depends on the user having opened/synced the journey while online and on browser storage availability.
- AWS resources are not provisioned by source code alone. Real account credentials, IAM policies, DNS/HTTPS, service configuration, and live smoke tests are required.
- A successful local build does not prove a production deployment. Record deployment URLs and test evidence before claiming Phase 11 complete.
