import { Incident } from '../models/Incident.js';

// Opens an incident unless one is already open for this monitor,
// so a long outage stays one incident instead of one per failed check.
export async function openIncident(monitorId, cause, at) {
  const alreadyOpen = await Incident.exists({ monitor: monitorId, resolvedAt: null });
  if (alreadyOpen) return null;
  return Incident.create({ monitor: monitorId, startedAt: at, cause });
}

// Closes the open incident (if any) and records how long the outage lasted.
export async function resolveIncident(monitorId, at) {
  const incident = await Incident.findOne({ monitor: monitorId, resolvedAt: null });
  if (!incident) return null;
  incident.resolvedAt = at;
  incident.durationMs = at - incident.startedAt;
  return incident.save();
}
