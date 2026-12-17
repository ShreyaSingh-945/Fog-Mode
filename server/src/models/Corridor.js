import mongoose from 'mongoose';

const deadZoneSchema = new mongoose.Schema(
  {
    zoneId: { type: String, required: true },
    name: { type: String, required: true },
    fromStation: { type: String, required: true },
    toStation: { type: String, required: true },
    expectedBlackoutMins: { type: Number, default: 18 },
    note: { type: String, default: 'Configured demo low-connectivity stretch' },
  },
  { _id: false }
);

const corridorSchema = new mongoose.Schema(
  {
    corridorId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true },
    stationSequence: { type: [String], required: true },
    sharedSegments: [
      {
        from: { type: String, required: true },
        to: { type: String, required: true },
        congestionWeight: { type: Number, default: 0.55 },
      },
    ],
    baseDisruptionDecay: { type: Number, min: 0.1, max: 1, default: 0.65 },
    deadZones: { type: [deadZoneSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model('Corridor', corridorSchema);
