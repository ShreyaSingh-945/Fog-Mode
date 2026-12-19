# Phase 10 — Integration Verification

## Purpose
Verify the 14 scenarios listed in the implementation plan against the running MERN application. The railway provider is explicitly **SIMULATED**; these tests do not claim live IRCTC/NTES data.

## Prerequisites
- Node.js 22+
- MongoDB Atlas reachable from this machine
- `server/.env` configured
- `npm ci` completed in `server/` and `client/`
- Database seeded with `cd server && npm run seed`
- Backend and frontend running in separate terminals

## Automated checks
From `server/`:

```bash
npm test
npm run check
```

`npm test` runs the deterministic service-level tests in `src/tests`. `npm run check` performs syntax checks on backend JavaScript. Neither command substitutes for a live browser + Atlas + AWS test.

## 14 scenario acceptance checklist

| # | Scenario | How to exercise | Expected result |
|---|---|---|---|
| 1 | Normal safe journey | Create the seeded two-train journey and evaluate with clean chaos settings | Positive slack and SAFE/TIGHT decision |
| 2 | Delayed incoming train | Chaos Simulator: add delay, apply, re-evaluate | Arrival estimate and slack update |
| 3 | Stale data | Set data staleness override and re-evaluate | Freshness warning is visible |
| 4 | Ghost update | Enable impossible ghost update and ingest | Update is QUARANTINED; last trusted ETA is retained |
| 5 | Platform switch | Enable platform switch and re-evaluate | Extra transfer buffer and volatility warning |
| 6 | Station congestion | Raise crowd multiplier and re-evaluate | Transfer time increases; reason is visible |
| 7 | Shared corridor disruption | Enable corridor disruption | Shared-corridor impact is reflected in connection/backup assessment |
| 8 | Group bottleneck | Add a slower companion and luggage in Group Travel | Group transfer uses slowest member plus regroup overhead |
| 9 | Missed connection | Apply dense fog and substantial delay | Negative slack / MISSED risk and SPRINT mode |
| 10 | Alternative train eligibility | Use backup alternatives and ticket-class filter | Ineligible services are excluded |
| 11 | Multi-modal escape | Open alternative travel options | Train/metro/bus/cab options and assumptions are shown where configured |
| 12 | Offline PWA | Load a journey online, wait for offline bundle sync, then disable network | Cached journey decision and contingency bundle remain visible |
| 13 | Crowd load balance | Run 50-user simulation in alternatives | Allocation shifts when a candidate reaches assumed capacity |
| 14 | Anti-flapping alert | Use the alert oscillation test / repeat risk changes inside cooldown | State history records suppression; one alert per qualifying transition/cooldown |

Record actual outcome, date, environment, and evidence for every row. Do not mark a row PASS based only on the presence of code.

## Important alert architecture note
The project owner previously chose **not to use Amazon SNS/SMS**. Therefore scenario 14 must be verified through the in-app alert history and the configured browser notification channel, not an SNS publish. This is a documented deviation from the PDF's SNS wording. If the owner later approves SNS, implement and test it as a separate change.

## Browser offline test
1. Open a journey while online and wait for the cached timestamp to update.
2. Open DevTools → Network → Offline.
3. Refresh the page.
4. Confirm the cached journey, risk, countdown, and contingency information render.
5. Restore network and confirm the app returns to LIVE mode.

## Evidence template
For each scenario save:
- Scenario number and name
- PASS / FAIL / BLOCKED
- Browser and Node versions
- MongoDB connection state
- Screenshot or API response
- Notes / defect reference
