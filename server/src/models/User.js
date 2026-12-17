import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    cognitoSub: { type: String, default: null, index: true },
    ticketClassPref: {
      type: String,
      enum: ['1A', '2A', '3A', 'CC', 'SL', '2S', 'GN'],
      default: '3A',
    },
    regretProfile: {
      type: String,
      enum: ['routine', 'work_critical', 'flight_link', 'late_night'],
      default: 'routine',
    },
    snsContact: {
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
