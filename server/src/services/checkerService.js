import { Monitor } from '../models/Monitor.js';
import { Check } from '../models/Check.js';
import { probe } from './httpProbe.js';
import { openIncident, resolveIncident } from './incidentService.js';
import { logger } from '../utils/logger.js';

const CONCURRENCY = 5; // checks running at the same time
const BATCH_SIZE = 50; // most monitors picked up per scheduler run

// Works out the monitor's new state from one check result.
//   success            -> up, failure counter back to 0 (and close the incident if it was down)
//   failure            -> counter + 1
//   counter hits limit -> down, open an incident
// Waiting for `failureThreshold` failures in a row avoids alerts on a single blip.
async function applyResult(monitor, result, now) {
  const update = { lastCheckedAt: now };

  if (result.ok) {
    update.status = 'up';
    update.consecutiveFailures = 0;
    if (monitor.status === 'down') await resolveIncident(monitor._id, now);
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
  const due = await Monitor.find({ isPaused: false, nextCheckAt: { $lte: now } })
    .sort({ nextCheckAt: 1 })
    .limit(BATCH_SIZE);

  // Claim each monitor by moving its nextCheckAt forward, but only if nobody else
  // moved it first. If two runs (or two servers) overlap, only one gets each monitor.
  const claimed = [];
  for (const monitor of due) {
    const nextCheckAt = new Date(now.getTime() + monitor.intervalSec * 1000);
    const { modifiedCount } = await Monitor.updateOne(
      { _id: monitor._id, nextCheckAt: monitor.nextCheckAt },
      { $set: { nextCheckAt } },
    );
    if (modifiedCount === 1) claimed.push(monitor);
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
