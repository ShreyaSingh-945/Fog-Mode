import mongoose from 'mongoose';

const leg1Schema = new mongoose.Schema(
  {
    trainNumber: { type: String, required: true },
    boardingStation: { type: String, required: true, uppercase: true },
    alightingStation: { type: String, required: true, uppercase: true },
    coach: { type: String, default: 'B4', uppercase: true },
    ticketClass: {
      type: String,
      enum: ['1A', '2A', '3A', 'CC', 'SL', '2S', 'GN'],
      default: '3A',
    },
  },
  { _id: false }
);

const leg2Schema = new mongoose.Schema(
  {
    trainNumber: { type: String, required: true },
    boardingStation: { type: String, required: true, uppercase: true },
    destinationStation: { type: String, required: true, uppercase: true },
  },
  { _id: false }
);

const journeySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    title: { type: String, default: '2-Leg Fog Mode Journey' },
    leg1: { type: leg1Schema, required: true },
    leg2: { type: leg2Schema, required: true },
    consequenceType: {
      type: String,
      enum: ['routine', 'work_critical', 'flight_link', 'late_night'],
      default: 'routine',
    },
    groupProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GroupProfile',
      default: null,
    },
    uiModeOverride: {
      type: String,
      enum: ['AUTO', 'PLAN', 'PREPARE', 'SPRINT'],
      default: 'AUTO',
    },
    dataSource: {
      type: String,
      enum: ['LIVE', 'SIMULATED'],
      default: 'SIMULATED',
      index: true,
    },
    latestEvaluation: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Journey', journeySchema);
