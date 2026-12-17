import mongoose from 'mongoose';

const memberSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    walkSpeedFactor: { type: Number, min: 0.4, max: 1.4, default: 1.0 }, // 0.55 = elderly/slow, 1.0 = normal
    luggageCount: { type: Number, min: 0, max: 5, default: 1 },
    mobilityFlag: {
      type: String,
      enum: ['NONE', 'ELDERLY', 'CHILD', 'WHEELCHAIR_ASSIST', 'HEAVY_BAGS'],
      default: 'NONE',
    },
  },
  { _id: false }
);

const groupProfileSchema = new mongoose.Schema(
  {
    journeyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Journey',
      required: true,
      unique: true,
    },
    groupName: { type: String, default: 'Family / Group Travellers' },
    members: { type: [memberSchema], default: [] },
    computedSlowestWalkMins: { type: Number, default: 5 },
    regroupOverheadMins: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('GroupProfile', groupProfileSchema);
