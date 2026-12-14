import mongoose from 'mongoose';

// An outage: opened when a monitor goes down, resolved when it comes back up.
const incidentSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
    startedAt: { type: Date, required: true },
    resolvedAt: { type: Date, default: null }, // null while the outage is ongoing
    cause: { type: String, required: true },
    durationMs: { type: Number, default: null }, // set when resolved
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

incidentSchema.index({ monitor: 1, startedAt: -1 });

export const Incident = mongoose.model('Incident', incidentSchema);
