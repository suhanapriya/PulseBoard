import mongoose from 'mongoose';

const RETENTION_DAYS = 30;

// One row per HTTP check. A monitor checked every 60 s creates ~1,440 a day,
// so old rows are deleted automatically (see the TTL index below).
const checkSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
    ok: { type: Boolean, required: true },
    statusCode: { type: Number, default: null }, // null when no response (timeout, DNS failure…)
    responseTimeMs: { type: Number, default: null },
    error: { type: String, default: null },
    checkedAt: { type: Date, default: () => new Date() },
  },
  {
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// "Latest checks for this monitor" — used by charts and stats.
checkSchema.index({ monitor: 1, checkedAt: -1 });
// TTL index: MongoDB deletes a check RETENTION_DAYS after its checkedAt.
checkSchema.index({ checkedAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 60 * 60 });

export const Check = mongoose.model('Check', checkSchema);
