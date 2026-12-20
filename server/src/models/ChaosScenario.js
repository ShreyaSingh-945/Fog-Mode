import mongoose from 'mongoose';

const chaosScenarioSchema = new mongoose.Schema(
  {
    scenarioKey: { type: String, required: true, unique: true, default: 'ACTIVE_DEMO' },
    fogLevel: { type: String, enum: ['NONE', 'MODERATE', 'DENSE'], default: 'NONE' },
    leg1ExtraDelayMins: { type: Number, min: 0, max: 240, default: 0 },
    corridorDisruption: { type: Boolean, default: false },
    injectGhostUpdate: { type: Boolean, default: false },
    forcePlatformSwitch: { type: Boolean, default: false },
    crowdMultiplier: { type: Number, min: 1.0, max: 2.5, default: 1.0 },
    deadZoneActive: { type: Boolean, default: false },
    staleMinutesOverride: { type: Number, min: 0, max: 180, default: 0 },
    applyToLiveJourneys: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('ChaosScenario', chaosScenarioSchema);
