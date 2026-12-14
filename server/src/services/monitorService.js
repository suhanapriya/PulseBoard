import { Monitor } from '../models/Monitor.js';
import { Check } from '../models/Check.js';
import { Incident } from '../models/Incident.js';
import { ApiError } from '../utils/ApiError.js';
import { claimMonitor, runCheck } from './checkerService.js';
import { resolveIncident } from './incidentService.js';

// "Check now" can't be spammed to make the server hammer someone's site.
export const CHECK_NOW_COOLDOWN_MS = 10 * 1000;

// Keeps one account from making the server check thousands of URLs.
export const MAX_MONITORS_PER_USER = 20;

export function listMonitors(ownerId) {
  return Monitor.find({ owner: ownerId }).sort({ createdAt: -1 });
}

// Every lookup filters by owner as well as id. Another user's monitor gives the
// same 404 as a missing one, so ids can't be probed. An invalid id throws a
// CastError, which errorHandler also turns into 404.
export async function getMonitor(ownerId, id) {
  const monitor = await Monitor.findOne({ _id: id, owner: ownerId });
  if (!monitor) throw ApiError.notFound('Monitor not found');
  return monitor;
}

export async function createMonitor(ownerId, data) {
  const count = await Monitor.countDocuments({ owner: ownerId });
  if (count >= MAX_MONITORS_PER_USER) {
    throw new ApiError(
      409,
      'LIMIT_REACHED',
      `You can have at most ${MAX_MONITORS_PER_USER} monitors`,
    );
  }
  return Monitor.create({ ...data, owner: ownerId });
}

export async function updateMonitor(ownerId, id, changes) {
  const monitor = await getMonitor(ownerId, id);
  const urlChanged = changes.url !== undefined && changes.url !== monitor.url;

  Object.assign(monitor, changes);

  // Old results describe a different endpoint, so start fresh and check soon.
  // An open incident belongs to the old URL, so close it.
  if (urlChanged) {
    if (monitor.status === 'down') await resolveIncident(monitor._id, new Date());
    monitor.status = 'pending';
    monitor.consecutiveFailures = 0;
    monitor.nextCheckAt = new Date();
  }

  return monitor.save();
}

export async function deleteMonitor(ownerId, id) {
  const monitor = await Monitor.findOneAndDelete({ _id: id, owner: ownerId });
  if (!monitor) throw ApiError.notFound('Monitor not found');
  // MongoDB has no cascading deletes, so remove the monitor's history ourselves.
  await Promise.all([Check.deleteMany({ monitor: id }), Incident.deleteMany({ monitor: id })]);
}

export async function checkNow(ownerId, id) {
  const monitor = await getMonitor(ownerId, id);

  const sinceLastCheck = Date.now() - (monitor.lastCheckedAt?.getTime() ?? 0);
  if (sinceLastCheck < CHECK_NOW_COOLDOWN_MS) {
    const waitSec = Math.ceil((CHECK_NOW_COOLDOWN_MS - sinceLastCheck) / 1000);
    throw new ApiError(429, 'RATE_LIMITED', `Checked just now, try again in ${waitSec}s`);
  }

  // Take the same lock the scheduler uses, so a manual and a scheduled check never overlap.
  const claimed = await claimMonitor(monitor, { owner: ownerId });
  if (!claimed) {
    throw new ApiError(409, 'CHECK_IN_PROGRESS', 'A check is already running for this monitor');
  }

  const result = await runCheck(claimed);
  if (!result) throw ApiError.notFound('Monitor not found'); // deleted during the check
  return result;
}

export async function setPaused(ownerId, id, isPaused) {
  const monitor = await getMonitor(ownerId, id);
  monitor.isPaused = isPaused;
  // On resume, check right away instead of waiting for an old nextCheckAt.
  if (!isPaused) monitor.nextCheckAt = new Date();
  return monitor.save();
}
