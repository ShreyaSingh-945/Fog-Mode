import mongoose from 'mongoose';

const trainStatusEventSchema = new mongoose.Schema(
  {
    trainNumber: { type: String, required: true, index: true },
    stationCode: { type: String, required: true, uppercase: true },
    stationSequence: { type: Number, required: true },
    distanceKm: { type: Number, required: true },
    reportedDelayMins: { type: Number, required: true },
    reportedPlatform: { type: String, default: '1' },
    trustStatus: {
      type: String,
      enum: ['TRUSTED', 'REVIEW', 'QUARANTINED'],
      required: true,
      index: true,
    },
    validationReasons: { type: [String], default: [] },
    payloadHash: { type: String, required: true, index: true },
    source: {
      type: String,
      enum: ['SIMULATED_PROVIDER', 'CHAOS_INJECTOR', 'LAMBDA_INGEST', 'RAILRADAR_LIVE'],
      default: 'SIMULATED_PROVIDER',
    },
    eventTimestamp: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

trainStatusEventSchema.index({ trainNumber: 1, eventTimestamp: -1 });

export default mongoose.model('TrainStatusEvent', trainStatusEventSchema);
