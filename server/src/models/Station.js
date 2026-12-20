import mongoose from 'mongoose';

const footbridgeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    coachIndexPosition: { type: Number, required: true }, // 1-based position along platform
    capacityPerMin: { type: Number, default: 45 },
    exitGateName: { type: String, default: 'Main Exit' },
  },
  { _id: false }
);

const modalLinkSchema = new mongoose.Schema(
  {
    mode: { type: String, enum: ['METRO', 'BUS', 'CAB'], required: true },
    hubName: { type: String, required: true },
    interchangeWalkMins: { type: Number, required: true },
    routes: [
      {
        destinationCode: { type: String, required: true },
        baseTravelMins: { type: Number, required: true },
        frequencyMins: { type: Number, default: 15 },
        estimatedCostInr: { type: Number, default: 100 },
        reliabilityNote: { type: String, default: '' },
      },
    ],
  },
  { _id: false }
);

const stationSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    totalPlatforms: { type: Number, default: 6 },
    platformLengthMeters: { type: Number, default: 550 },
    footbridges: { type: [footbridgeSchema], default: [] },
    historicalSwitchRate: { type: Number, min: 0, max: 1, default: 0.15 },
    platformVolatilityScore: { type: Number, min: 0, max: 100, default: 25 },
    fobCapacityPerMin: { type: Number, default: 45 },
    crowdBaseline: { type: Number, min: 0.5, max: 2.5, default: 1.0 },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    modalLinks: { type: [modalLinkSchema], default: [] },
    dataDisclaimer: {
      type: String,
      default: 'Configured demo station geometry & estimates (not official IR survey data)',
    },
  },
  { timestamps: true }
);

export default mongoose.model('Station', stationSchema);
