import mongoose from 'mongoose';

const monitorSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    method: { type: String, enum: ['GET', 'HEAD'], default: 'GET' },
    intervalSec: { type: Number, min: 30, max: 3600, default: 60 },
    timeoutMs: { type: Number, min: 1000, max: 30000, default: 5000 },
    expectedStatus: { type: Number, min: 100, max: 599, default: 200 },
    // How many failed checks in a row open an incident (avoids alerts on a single blip)
    failureThreshold: { type: Number, min: 1, max: 10, default: 3 },
    isPaused: { type: Boolean, default: false },

    // Updated by the checker, never by the user directly
    status: { type: String, enum: ['pending', 'up', 'down'], default: 'pending' },
    consecutiveFailures: { type: Number, default: 0 },
    lastCheckedAt: { type: Date, default: null },
    nextCheckAt: { type: Date, default: () => new Date() },
    // Set while a check is running, so no two checks of one monitor overlap.
    // It expires on its own if the server crashes mid-check.
    checkLockedUntil: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.checkLockedUntil; // internal to the checker
        return ret;
      },
    },
  },
);

// The checker's query every 30 s: "active monitors whose next check is due".
// A compound index lets MongoDB answer it without scanning every monitor.
monitorSchema.index({ isPaused: 1, nextCheckAt: 1 });

export const Monitor = mongoose.model('Monitor', monitorSchema);
