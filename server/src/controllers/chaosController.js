import ChaosScenario from '../models/ChaosScenario.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getChaosState = asyncHandler(async (req, res) => {
  let state = await ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean();
  if (!state) {
    state = await ChaosScenario.create({ scenarioKey: 'ACTIVE_DEMO' });
  }
  res.json({ ok: true, chaosState: state });
});

export const triggerChaos = asyncHandler(async (req, res) => {
  const allowed = [
    'fogLevel',
    'leg1ExtraDelayMins',
    'corridorDisruption',
    'injectGhostUpdate',
    'forcePlatformSwitch',
    'crowdMultiplier',
    'deadZoneActive',
    'staleMinutesOverride',
    'applyToLiveJourneys',
  ];

  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates[key] = req.body[key];
    }
  }

  const chaosState = await ChaosScenario.findOneAndUpdate(
    { scenarioKey: 'ACTIVE_DEMO' },
    { $set: updates },
    { upsert: true, new: true, runValidators: true }
  );

  res.json({
    ok: true,
    message: 'Chaos simulation flags updated (SIMULATED MODE)',
    chaosState,
  });
});

export const resetChaos = asyncHandler(async (req, res) => {
  const chaosState = await ChaosScenario.findOneAndUpdate(
    { scenarioKey: 'ACTIVE_DEMO' },
    {
      $set: {
        fogLevel: 'NONE',
        leg1ExtraDelayMins: 0,
        corridorDisruption: false,
        injectGhostUpdate: false,
        forcePlatformSwitch: false,
        crowdMultiplier: 1.0,
        deadZoneActive: false,
        staleMinutesOverride: 0,
        applyToLiveJourneys: false,
      },
    },
    { upsert: true, new: true }
  );

  res.json({
    ok: true,
    message: 'Chaos scenario reset to normal baseline',
    chaosState,
  });
});
