# FOG MODE 2.0

**Know if you’ll actually catch your connecting train — before the station decides for you.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-Amplify%20%7C%20Lightsail%20%7C%20Lambda%20%7C%20SNS-FF9900?logo=amazonaws&logoColor=white)
![Live%20APIs](https://img.shields.io/badge/Live%20APIs-RailRadar%20%2B%20Open--Meteo-10B981)
![PWA](https://img.shields.io/badge/Offline-PWA%20%2B%20IndexedDB-0B2C5F)

> Most train apps tell you *where* your train is. FOG MODE 2.0 tells you whether **your group** can legally and physically make the transfer — and the exact minute to bail.

FOG MODE 2.0 is a **connection-aware railway decision assistant** for Indian two-leg journeys under winter fog delays, patchy telemetry, crowded footbridges, platform switches, and cellular dead zones — built on **MERN + AWS** with **live RailRadar train feeds** and **Open-Meteo weather/fog telemetry** (with seamless simulated fallback).

Enter both legs of your trip, your coach, ticket class, and travel companions. FOG MODE 2.0 filters out impossible "ghost" updates, computes real **Slack Margin** after station transfer physics, suppresses noisy alert flapping, shifts UI complexity under panic, and keeps your survival plan working **offline**.

**Live Demo:** [https://fog-mode-4ug9h5.amplify.app/](https://fog-mode-4ug9h5.amplify.app/)  
**Implementation Plan & Setup:** [`docs/FOG_MODE_2.0_Implementation_Plan.pdf`](docs/FOG_MODE_2.0_Implementation_Plan.pdf) · [`docs/PHASE_9_AWS_SETUP.md`](docs/PHASE_9_AWS_SETUP.md) · [`docs/PHASE_11_DEPLOYMENT_AND_DEMO.md`](docs/PHASE_11_DEPLOYMENT_AND_DEMO.md)

---

## The problem

Standard train-tracking apps show single-train delays in isolation. During North Indian winter fog, a passenger taking two trains faces five compounding blind spots:

1. **Timetable gaps lie:** A 25-minute scheduled layover vanishes when you walk from rear coach `S6`, cross a congested foot-over-bridge (FOB) with elderly family members, and face a last-minute platform switch.
2. **Patchy & corrupt telemetry:** Blindly trusting glitchy updates poisons ETAs; oscillating risk scores spam passengers with false alarms.
3. **Not all backups are boardable:** Showing a Rajdhani Express to an Unreserved/Sleeper passenger is useless.
4. **Consequences aren’t equal:** Missing a train at 6:00 PM (next train in 20 min) is inconvenient; missing at 11:30 PM leaves you stranded for 6 hours.
5. **Dead zones strike mid-journey:** Right when you need your backup plan near a foggy junction, mobile data drops.

---

## Who it’s for

| Who | What they get |
| --- | --- |
| **Solo Commuters** | Real slack margin, coach-to-FOB walking instructions, ticket-eligible backups, and commitment countdown |
| **Families & Groups** | Slowest-member transfer speed, luggage & mobility penalties, and regroup overhead (`F14`) |
| **Judges & Operators** | Controlled Chaos Simulator to stress-test dense fog, ghost feeds, platform flips, 50-user load shifts, and dead zones |

FOG MODE 2.0 is a **live-first hackathon decision-support prototype** powered by **RailRadar** (live train search, schedules & status with 10-min cache + `SIMULATED` fallback) and **Open-Meteo** (live station visibility/fog telemetry). It is **not** an official IRCTC/CRIS or railway safety system.

---

## What FOG MODE 2.0 does (15 Core Features)

| Capability | Detail |
| --- | --- |
| **F1 · Correlated Corridor Domino** | Estimates cascading delay across trains sharing congested fog corridors and penalizes exposed backups. |
| **F2 · Coach-to-Footbridge Micro-Routing** | Computes distance & walk time from your coach (`B4`, `S3`, etc.) to the nearest FOB and advises pre-arrival movement. |
| **F3 · Platform-Switch Volatility Guard** | Adds safety buffer (`+1m` to `+5m`) at high-switch junctions without falsely claiming certainty on future platforms. |
| **F4 · Hysteresis Anti-Flapping Alerts** | Stateful FSM (`SAFE → WATCH → AT_RISK → MISSED`) with asymmetric enter/exit bands, 2-min cooldown, and Amazon SNS dispatch. |
| **F5 · Feed Trust & Ghost-Update Detector** | 8-rule validator (sequence, timestamp order, duplicate hash, `>180 km/h` speed cap) — quarantines bad data, preserves last `TRUSTED` ETA. |
| **F6 · Station Congestion & FOB Bottleneck** | Scales transfer time (`1.0x–2.2x`) from overlapping train arrivals and FOB discharge capacity. |
| **F7 · Dwell-Time Recovery Forecaster** | Estimates catch-up minutes from remaining slack & compressible dwell margins, damped by fog severity (`NONE / MODERATE / DENSE`). |
| **F8 · Dead-Zone Pre-Alerting (Offline PWA)** | Pre-caches full contingency JSON into `IndexedDB` + Service Worker before shadow zones, displaying `LIVE` vs `CACHED` sync age. |
| **F9 · Boarding Feasibility & Ticket-Survival** | Labels backups `FEASIBLE`, `RESTRICTED`, or `NOT_ELIGIBLE` using ticket class & advance-reservation rules (never invents seat counts). |
| **F10 · Asymmetric Regret Personalization** | Amplifies urgency by missed-connection wait gap, consequence profile (`routine` → `flight_link`), and late-night stranding penalty. |
| **F11 · Cognitive Load & Panic-Adaptive UI** | Dynamically switches between `PLAN` (full analytics), `PREPARE` (action focus), and `SPRINT` (1-action emergency banner). |
| **F12 · Commitment-Point Countdown** | Backward-calculated decision deadline (`altDep − walk & safety buffers`) showing exact remaining time or `WINDOW CLOSED`. |
| **F13 · Multi-Modal Escape Hatch** | Compares Metro, Bus, and Cab door-to-door ETAs & cost against waiting when rail backups degrade. |
| **F14 · Group-Transfer Synchronizer** | Computes transfer feasibility from the slowest companion (`ELDERLY`, `CHILD`, `WHEELCHAIR_ASSIST`) + luggage + regroup overhead. |
| **F15 · Crowd-Load Balanced Fallback** | Tracks simulated fallback allocations in MongoDB and shifts passenger batches away from saturating backup trains. |

### Example moments

| Moment | What happens | Stack / Module |
| --- | --- | --- |
| Impossible ghost feed (`+300 km` jump) | Flagged `QUARANTINED` with exact speed reason; last `TRUSTED` ETA stays intact | `F5` · Express + AWS Lambda + S3 Archive |
| Dense fog + elderly family companion | Slowest walk + FOB congestion + volatility reduce slack `< 0`; UI strips into `SPRINT` mode | `F2, F3, F6, F7, F11, F14` |
| Risk fluctuates `64% ↔ 66%` five times | Hysteresis FSM fires **1** alert and suppresses **4** flaps inside cooldown | `F4` · MongoDB `AlertState` + AWS SNS |
| All evening rail backups `> 90m` wait | Escape hatch ranks Metro / Highway Cab arrival & time saved vs waiting | `F9, F13, F15` |
| Browser enters cellular dead zone | Pre-synced contingency bundle loads from `IndexedDB` + Service Worker with sync timestamp | `F8` · PWA + S3 Bundle |

---

## Architecture (MERN + AWS)

```text
Mobile PWA / Web App / Group Travel / Chaos Simulator
        │
   AWS Amplify (React 19 + Vite + Tailwind + SW + IndexedDB)
        │  Optional Cognito JWT (with local demo bypass)
        ▼
   Amazon API Gateway HTTP API (HTTPS · Rate Limiting · CORS)
        │
        ├─▶ AWS Lightsail (Node.js 22 + Express + PM2)
        │     ├─ Feature Orchestrator & Intelligence Engine (F1–F15)
        │     ├─ Live RailRadar Adapter + Schedule Importer (with Simulated Fallback)
        │     ├─ Live Open-Meteo Weather & Fog Telemetry (15m Cache)
        │     └─ MongoDB Atlas (10 Mongoose Collections)
        │
        └─▶ Targeted AWS Services
              ├─ AWS Lambda: fogmode-feed-ingest-validator (F5)
              ├─ AWS Lambda: fogmode-sns-alert-dispatcher (F4)
              ├─ Amazon S3: Static layouts, timetables, raw archive & offline bundles
              ├─ Amazon Cognito: User Pool & JWT verification (aws-jwt-verify)
              └─ Amazon SNS: fogmode-alerts topic notifications
```

**Design rules**

- **MongoDB Atlas** is the primary application database (no DynamoDB).
- **Node.js + Express** hosts the main API and 15-feature Intelligence Engine; **AWS Lambda** is used only for targeted stateless ingestion/notification tasks without duplicating Express.
- **Data honesty:** Live train feeds come from **RailRadar** and live visibility/fog from **Open-Meteo** when configured (`dataMode: LIVE`), falling back cleanly to clearly labelled `SIMULATED` telemetry — never fabricating seat counts or official CRIS inventory.
- **Quarantine safety:** `QUARANTINED` updates are logged for audit but never overwrite the latest `TRUSTED` train status.

---

## AWS services

| Layer | Service | Role in FOG MODE 2.0 |
| --- | --- | --- |
| Frontend Hosting | **AWS Amplify** | CI/CD build (`amplify.yml`) & HTTPS PWA hosting |
| Identity | **Amazon Cognito** | User Pool & JWT verification (`aws-jwt-verify`) |
| Edge API | **Amazon API Gateway** | HTTPS HTTP API front door, throttling (`25 rps`), routing |
| Backend Compute | **AWS Lightsail** | Ubuntu VM running Node.js + Express via PM2 |
| Serverless Workers | **AWS Lambda** | `feed-ingestion-validator` (F5) & `sns-alert-dispatcher` (F4) |
| Storage | **Amazon S3** | Static JSON datasets, raw feed archive, offline contingency bundles |
| Alerts | **Amazon SNS** | `fogmode-alerts` topic for F4 hysteresis state transitions |
| IaC | **AWS SAM / CloudFormation** | Provisioning via `infra/aws/template.yaml` |

Deep dive: [`docs/PHASE_9_AWS_SETUP.md`](docs/PHASE_9_AWS_SETUP.md).

---

## Product surfaces (web)

| Route | Audience | Purpose |
| --- | --- | --- |
| `/` | Passengers | Journey Command Center — Slack Margin, Adaptive UI (`PLAN/PREPARE/SPRINT`), F1–F15 cards, Offline Sync, Alert History |
| `/trip/new` | Passengers | 2-Leg Trip Planner — train/station/coach/ticket class & regret consequence setup |
| `/group` | Families / Groups | Companion & Group-Transfer Synchronizer (`F14`) — per-member walk speed, luggage & mobility flags |
| `/chaos` | Judges / Admins | Chaos Simulator — fog severity, extra delay, ghost feed injection, platform flip, crowd surge & dead-zone toggles |

---

## Repository layout

```text
client/        React 19 + Vite + Tailwind PWA — Dashboard, Trip Entry, Group Travel, Chaos Panel, SW & IndexedDB
server/        Node.js + Express REST API — 10 Mongoose models, Feature Orchestrator (F1–F15), RailRadar & Open-Meteo adapters, AWS SDK v3 services, external API tests
infra/aws/     AWS SAM template (template.yaml), Node 22 Lambda handlers, PM2 ecosystem & Lightsail deploy script
docs/          Implementation Plan PDF, AWS Setup Guide, Scenario Test Plan, Deployment & Demo Handover
amplify.yml    AWS Amplify monorepo build specification (appRoot: client)
```

---

## Deployed (AWS `ap-south-1`)

| Piece | Target |
| --- | --- |
| Frontend PWA | [https://fog-mode-4ug9h5.amplify.app/](https://fog-mode-4ug9h5.amplify.app/) (AWS Amplify) |
| Edge API | `https://fj44daq2f3.execute-api.ap-south-1.amazonaws.com` (API Gateway HTTP API) |
| Express Backend | AWS Lightsail (`ap-south-1`, PM2) |
| Database | MongoDB Atlas (`fogmode` database) |
| Cloud Stack | AWS SAM / CloudFormation stack `fogmode-2-0` (S3, Cognito, SNS, 2 Lambdas, API Gateway) |

---

## Local development

### Prerequisites

- Node.js 22+
- MongoDB Atlas connection string
- Optional: AWS CLI v2 + AWS SAM CLI (for cloud deployment)

### Backend (`server/` · port `5000`)

```powershell
cd server
npm ci
copy .env.example .env
# Add MONGODB_URI in server/.env
# Optional live feeds: set RAILWAY_DATA_MODE=LIVE + RAILRADAR_API_KEY=... (Open-Meteo weather needs no key)
npm run seed
npm run check
npm test
npm run dev
```

### Frontend (`client/` · port `5173`)

```powershell
cd client
npm ci
copy .env.example .env
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Deploy to AWS

1. Deploy Express backend on Lightsail/EC2 using [`infra/aws/lightsail-deploy.sh`](infra/aws/lightsail-deploy.sh).
2. Provision S3, Cognito, SNS, Lambdas & API Gateway via AWS SAM:
   ```powershell
   sam build --template-file infra/aws/template.yaml
   sam deploy --guided --stack-name fogmode-2-0 --region ap-south-1 --capabilities CAPABILITY_IAM
   ```
3. Sync static datasets & verify AWS integrations:
   ```powershell
   cd server
   npm run aws:s3-sync
   npm run aws:verify
   ```
4. Connect GitHub repository to AWS Amplify (auto-reads [`amplify.yml`](amplify.yml)).

---

## Team

| Member | Ownership |
| --- | --- |
| **Shreya Singh** | MERN project setup, MongoDB Atlas 10-model schemas & demo seed data, React Trip Planner / Group Travel / Chaos UI, Simulated Railway Adapter, Feed Trust & Ghost-Update Detector (`F5`), and Journey Intelligence Core (`F1` Corridor Domino, `F2` Coach-to-FOB Routing, `F3` Platform Volatility, `F6` Station Congestion, `F7` Dwell Recovery, `F14` Group Transfer & Slack Engine) |
| **Sonakshi Kumari** | Alternatives & Decision Engine (`F9` Boarding Feasibility, `F10` Asymmetric Regret, `F12` Commitment Countdown, `F13` Multi-Modal Escape Hatch, `F15` Crowd-Load Balanced Fallback), Hysteresis Anti-Flapping Alert FSM (`F4`), Panic-Adaptive UI (`PLAN / PREPARE / SPRINT` `F11`), and Offline PWA (`IndexedDB`, Service Worker, `F8` Dead-Zone Pre-Alerting) |
| **Kaustubh Verma** | AWS Cloud Integration — SAM Infrastructure-as-Code (`infra/aws/template.yaml`), Amazon S3 static & bundle storage, Amazon Cognito JWT verification, Amazon SNS `fogmode-alerts` integration, F5 & SNS Lambda functions, API Gateway routing, and AWS verification scripts |
| **Gajendar Singh** | End-to-End Integration Test Plan, Production Deployment Configuration (AWS Amplify & Lightsail PM2), Backend Syntax Checks, Verification Tracking, and Hackathon Judge Demo Handover |

---

## Limitations

- Live train search, schedules, and running status rely on the third-party **RailRadar API** (rate-limited with a 10-minute cache and automatic `SIMULATED` fallback), not a direct official CRIS/NTES enterprise feed.
- Live weather & fog conditions come from **Open-Meteo** (15-minute cache), while station FOB coordinates, platform-switch volatility rates, and crowd multipliers remain configured/estimated heuristics.
- Seat availability and coach-level occupancy are never fabricated; `F9` evaluates ticket-class and reservation rules only.
- Offline contingency bundles require opening and syncing the journey online before entering a cellular dead zone.
- `npm test` covers 10 deterministic unit tests for Open-Meteo and RailRadar integrations (`server/tests/externalApis.test.js`); full 14-scenario verification is tracked in [`docs/PHASE_10_TEST_PLAN.md`](docs/PHASE_10_TEST_PLAN.md).

---

## License / hackathon

Built for **AWS Winter Hackathon 2026**. Prototype for educational and hackathon demonstration only — not an official railway or safety system.
