import mongoose from 'mongoose';

const alternativeLoadTrackerSchema = new mongoose.Schema(
  {
    windowKey: { type: String, required: true, index: true }, // e.g., "CNB-PRYJ-EVENING"
    optionId: { type: String, required: true }, // e.g., "TRAIN-14114" or "METRO-CAB-01"
    optionType: { type: String, enum: ['TRAIN', 'METRO', 'BUS', 'CAB'], default: 'TRAIN' },
    assumedCapacity: { type: Number, default: 120 },
    simulatedAssignedUsers: { type: Number, default: 0 },
  },
  { timestamps: true }
);

alternativeLoadTrackerSchema.index({ windowKey: 1, optionId: 1 }, { unique: true });

export default mongoose.model('AlternativeLoadTracker', alternativeLoadTrackerSchema);
