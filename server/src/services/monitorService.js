import { Monitor } from '../models/Monitor.js';
import { ApiError } from '../utils/ApiError.js';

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
  if (urlChanged) {
    monitor.status = 'pending';
    monitor.consecutiveFailures = 0;
    monitor.nextCheckAt = new Date();
  }

  return monitor.save();
}

export async function deleteMonitor(ownerId, id) {
  const monitor = await Monitor.findOneAndDelete({ _id: id, owner: ownerId });
  if (!monitor) throw ApiError.notFound('Monitor not found');
  // TODO (checker step): also delete this monitor's checks and incidents.
}

export async function setPaused(ownerId, id, isPaused) {
  const monitor = await getMonitor(ownerId, id);
  monitor.isPaused = isPaused;
  // On resume, check right away instead of waiting for an old nextCheckAt.
  if (!isPaused) monitor.nextCheckAt = new Date();
  return monitor.save();
}
