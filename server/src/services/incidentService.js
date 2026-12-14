import { Incident } from '../models/Incident.js';

const DUPLICATE_KEY = 11000;

// Opens an incident unless one is already open for this monitor,
// so a long outage stays one incident instead of one per failed check.
// "Check first, then create" would race when two checks fail at once, so we just
// create and let the unique index in Incident.js reject the second one.
export async function openIncident(monitorId, cause, at) {
  try {
    return await Incident.create({ monitor: monitorId, startedAt: at, cause });
  } catch (err) {
    if (err.code === DUPLICATE_KEY) return null; // one is already open
    throw err;
  }
}

// Closes the open incident (if any) and records how long the outage lasted.
export async function resolveIncident(monitorId, at) {
  const incident = await Incident.findOne({ monitor: monitorId, resolvedAt: null });
  if (!incident) return null;
  incident.resolvedAt = at;
  incident.durationMs = Math.max(0, at - incident.startedAt);
  return incident.save();
}
