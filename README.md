# FOG MODE 2.0

A passenger-centric two-train connection decision assistant for uncertain delays, transfer constraints, group travel, backup options, and offline contingency planning.
LIVE_LINK=https://fog-mode-4ug9h5.amplify.app/
## Important data honesty
The included railway provider is simulated. The app does not claim live IRCTC/NTES data, live seat inventory, or guaranteed station walking/crowd measurements.

## Run locally
1. Install Node.js 22 or newer.
2. Copy `server/.env.example` to `server/.env` and configure `MONGODB_URI`.
3. Copy `client/.env.example` to `client/.env`; set `VITE_API_BASE_URL=http://localhost:5000/api`.
4. In `server/`: `npm ci`, then `npm run seed`, then `npm run dev`.
5. In a second terminal, in `client/`: `npm ci`, then `npm run dev`.
6. Open the URL printed by Vite (normally http://localhost:5173).

## Verification and deployment
- Phase 10: see [docs/PHASE_10_TEST_PLAN.md](docs/PHASE_10_TEST_PLAN.md).
- Phase 11: see [docs/PHASE_11_DEPLOYMENT_AND_DEMO.md](docs/PHASE_11_DEPLOYMENT_AND_DEMO.md).
- Phase 9 AWS setup: see [docs/PHASE_9_AWS_SETUP.md](docs/PHASE_9_AWS_SETUP.md).

Do not commit `.env` files or AWS credentials. Production deployment is not complete until the real AWS resources are configured and smoke-tested.
