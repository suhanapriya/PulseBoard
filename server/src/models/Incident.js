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

// At most ONE open incident per monitor, enforced by MongoDB itself.
// "Partial" means the index only covers documents where resolvedAt is null, so
// resolved incidents don't count. Without it, two checks failing at the same moment
// could both open an incident (Code0 Bug Hunter finding #2).
incidentSchema.index(
  { monitor: 1 },
  { unique: true, partialFilterExpression: { resolvedAt: { $type: 'null' } } },
);

export const Incident = mongoose.model('Incident', incidentSchema);
