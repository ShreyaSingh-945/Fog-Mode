import mongoose from 'mongoose';

const stopSchema = new mongoose.Schema(
  {
    stationCode: { type: String, required: true, uppercase: true },
    sequence: { type: Number, required: true },
    distanceKm: { type: Number, required: true },
    scheduledArr: { type: String, required: true }, // HH:mm (24h demo timetable)
    scheduledDep: { type: String, required: true }, // HH:mm
    dayOffset: { type: Number, default: 0 },
    standardDwellMins: { type: Number, default: 5 },
    minDwellMins: { type: Number, default: 2 },
    slackMins: { type: Number, default: 3 },
    defaultPlatform: { type: String, default: '1' },
  },
  { _id: false }
);

const trainSchema = new mongoose.Schema(
  {
    trainNumber: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['RAJDHANI', 'SHATABDI', 'SUPERFAST', 'EXPRESS', 'INTERCITY', 'PASSENGER'],
      required: true,
    },
    corridorId: { type: String, required: true, uppercase: true },
    direction: { type: String, enum: ['DOWN', 'UP'], default: 'DOWN' },
    stops: { type: [stopSchema], required: true },
    coaches: { type: [String], default: [] }, // Ordered front-to-rear
    eligibleClasses: { type: [String], default: ['3A', 'SL'] },
    requiresAdvanceReservation: { type: Boolean, default: true },
    capacityEstimate: { type: Number, default: 1200 },
    dataSourceLabel: { type: String, default: 'SIMULATED_TIMETABLE' },
  },
  { timestamps: true }
);

export default mongoose.model('Train', trainSchema);
