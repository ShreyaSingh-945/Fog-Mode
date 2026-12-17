import mongoose from 'mongoose';

const alertHistoryItemSchema = new mongoose.Schema(
  {
    fromState: { type: String, required: true },
    toState: { type: String, required: true },
    reason: { type: String, required: true },
    snsPublished: { type: Boolean, default: false },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const alertStateSchema = new mongoose.Schema(
  {
    journeyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Journey',
      required: true,
      unique: true,
    },
    currentState: {
      type: String,
      enum: ['SAFE', 'WATCH', 'AT_RISK', 'MISSED'],
      default: 'SAFE',
    },
    lastTransitionAt: { type: Date, default: Date.now },
    cooldownUntil: { type: Date, default: null },
    suppressedCount: { type: Number, default: 0 },
    snsDispatchedCount: { type: Number, default: 0 },
    history: { type: [alertHistoryItemSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model('AlertState', alertStateSchema);
