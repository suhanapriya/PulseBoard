import { Monitor } from '../models/Monitor.js';
import { Check } from '../models/Check.js';
import { probe } from './httpProbe.js';
import { openIncident, resolveIncident } from './incidentService.js';
import { logger } from '../utils/logger.js';

const CONCURRENCY = 5; // checks running at the same time
const BATCH_SIZE = 50; // most monitors picked up per scheduler run
const LOCK_MARGIN_MS = 30_000; // extra time on top of the probe timeout for DB writes

// Takes the monitor's "check lock" so nothing else checks it at the same time
// (Code0 Bug Hunter finding #7: "check now" and the scheduler could overlap,
// which caused lost counter updates and duplicate incidents).
// It's a single atomic findOneAndUpdate: it only succeeds if nobody holds the lock,
// or the lock has expired because the process holding it crashed.
// `filter` adds conditions, e.g. "still due" for the scheduler, "owned by you" for check-now.
// Returns the claimed monitor, or null if someone else is checking it.
export function claimMonitor(monitor, filter = {}, now = new Date()) {
  return Monitor.findOneAndUpdate(
    {
      ...filter,
      _id: monitor._id,
      $or: [{ checkLockedUntil: null }, { checkLockedUntil: { $lte: now } }],
    },
    {
      $set: {
        // The probe can't take longer than timeoutMs, so the lock can't expire mid-check.
        checkLockedUntil: new Date(now.getTime() + monitor.timeoutMs + LOCK_MARGIN_MS),
        nextCheckAt: new Date(now.getTime() + monitor.intervalSec * 1000),
      },
    },
    { new: true },
  );
}

// Works out the monitor's new state from one check result.
//   success            -> up, failure counter back to 0 (and close the incident if it was down)
//   failure            -> counter + 1
//   counter hits limit -> down, open an incident
// Waiting for `failureThreshold` failures in a row avoids alerts on a single blip.
async function applyResult(monitor, result, now) {
  const update = { lastCheckedAt: now, checkLockedUntil: null }; // release the lock

  if (result.ok) {
    update.status = 'up';
    update.consecutiveFailures = 0;
    // Always try, not only when status was 'down': a stray open incident left by a
    // crash or a race is closed by the next success instead of staying open forever.
    await resolveIncident(monitor._id, now);
  } else {
    update.consecutiveFailures = monitor.consecutiveFailures + 1;
    if (update.consecutiveFailures >= monitor.failureThreshold && monitor.status !== 'down') {
      update.status = 'down';
      await openIncident(monitor._id, result.error, now);
    }
  }

  // $set only the checker's fields, so a pause or rename made during the check isn't overwritten.
  return Monitor.findByIdAndUpdate(monitor._id, { $set: update }, { new: true });
}

// Runs one check: request the URL, store the result, update status and incidents.
export async function runCheck(monitor) {
  const result = await probe(monitor);
  const now = new Date();

  // Re-read the monitor: it may have been deleted or changed while we waited for the network.
  const current = await Monitor.findById(monitor._id);
  if (!current) return null;

  const check = await Check.create({ monitor: current._id, ...result, checkedAt: now });
  const updated = await applyResult(current, result, now);
  return { check, monitor: updated };
}

// Called by the scheduler every 30 s.
export async function runDueChecks(now = new Date()) {
  const isDue = { isPaused: false, nextCheckAt: { $lte: now } };
  const notLocked = { $or: [{ checkLockedUntil: null }, { checkLockedUntil: { $lte: now } }] };
  const due = await Monitor.find({ ...isDue, ...notLocked })
    .sort({ nextCheckAt: 1 })
    .limit(BATCH_SIZE);

  // Claim each one. If two runs, two servers, or a "check now" overlap,
  // only one of them gets each monitor.
  const claimed = [];
  for (const monitor of due) {
    const mine = await claimMonitor(monitor, isDue, now);
    if (mine) claimed.push(mine);
  }

  // Check in small groups so 50 due monitors don't open 50 connections at once.
  for (let i = 0; i < claimed.length; i += CONCURRENCY) {
    const group = claimed.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(group.map(runCheck));
    results
      .filter((r) => r.status === 'rejected')
      .forEach((r) => logger.error('Check failed unexpectedly:', r.reason));
  }

  return claimed.length;
}
