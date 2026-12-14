import { Check } from '../models/Check.js';
import { Incident } from '../models/Incident.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// How far back each range looks, and how checks are grouped into chart points.
// 24h -> 96 points of 15 min, 7d -> 28 points of 6 h, 30d -> 30 points of 1 day.
export const RANGES = {
  '24h': { ms: DAY, bucket: { unit: 'minute', binSize: 15 } },
  '7d': { ms: 7 * DAY, bucket: { unit: 'hour', binSize: 6 } },
  '30d': { ms: 30 * DAY, bucket: { unit: 'day', binSize: 1 } },
};

const round = (value, decimals = 0) =>
  value === null || value === undefined ? null : Number(value.toFixed(decimals));

const uptimePercent = (up, total) => (total > 0 ? round((up / total) * 100, 2) : null);

// Counting expressions shared by the aggregations below.
const countChecks = {
  total: { $sum: 1 },
  up: { $sum: { $cond: ['$ok', 1, 0] } },
};

// Uptime %, average and 95th-percentile response time, chart points, and downtime
// for one monitor. The numbers are computed inside MongoDB with one aggregation,
// so we never load thousands of checks into Node.
export async function getMonitorStats(monitor, range = '24h', now = new Date()) {
  const { ms, bucket } = RANGES[range];
  const from = new Date(now.getTime() - ms);

  const [result] = await Check.aggregate(
    [
      { $match: { monitor: monitor._id, checkedAt: { $gte: from, $lte: now } } },
      {
        // $facet runs two pipelines over the same matched checks.
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                ...countChecks,
                // $avg and $percentile skip nulls, i.e. failed checks with no response.
                avgResponseMs: { $avg: '$responseTimeMs' },
                p95ResponseMs: {
                  $percentile: { input: '$responseTimeMs', p: [0.95], method: 'approximate' },
                },
              },
            },
          ],
          series: [
            {
              $group: {
                _id: { $dateTrunc: { date: '$checkedAt', ...bucket } },
                ...countChecks,
                avgResponseMs: { $avg: '$responseTimeMs' },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ],
    { allowDiskUse: true },
  );

  const summary = result.summary[0];
  const downtime = await getDowntime(monitor._id, from, now);

  return {
    range,
    from,
    to: now,
    totalChecks: summary?.total ?? 0,
    uptimePercent: summary ? uptimePercent(summary.up, summary.total) : null,
    avgResponseMs: round(summary?.avgResponseMs),
    p95ResponseMs: round(summary?.p95ResponseMs?.[0]),
    incidents: downtime,
    series: result.series.map((point) => ({
      time: point._id,
      checks: point.total,
      uptimePercent: uptimePercent(point.up, point.total),
      avgResponseMs: round(point.avgResponseMs),
    })),
  };
}

// Number of incidents and total downtime inside [from, now]. An incident that
// started before `from`, or is still open, only counts the part inside the range.
async function getDowntime(monitorId, from, now) {
  const incidents = await Incident.find({
    monitor: monitorId,
    startedAt: { $lte: now },
    $or: [{ resolvedAt: null }, { resolvedAt: { $gte: from } }],
  });

  const totalDowntimeMs = incidents.reduce((sum, incident) => {
    const start = Math.max(incident.startedAt.getTime(), from.getTime());
    const end = Math.min((incident.resolvedAt ?? now).getTime(), now.getTime());
    return sum + Math.max(0, end - start);
  }, 0);

  return { count: incidents.length, totalDowntimeMs };
}

export function listChecks(monitorId, limit) {
  return Check.find({ monitor: monitorId }).sort({ checkedAt: -1 }).limit(limit);
}

export function listIncidents(monitorId, limit) {
  return Incident.find({ monitor: monitorId }).sort({ startedAt: -1 }).limit(limit);
}

const startOfUtcDay = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

// For the public status page: per monitor, uptime for each of the last `days` UTC days
// (null on days with no checks) and for the last 24 hours. One aggregation for all monitors.
export async function getUptimeOverview(monitorIds, days = 30, now = new Date()) {
  const firstDay = new Date(startOfUtcDay(now).getTime() - (days - 1) * DAY);
  const dayAgo = new Date(now.getTime() - DAY);

  const [result] = await Check.aggregate(
    [
      { $match: { monitor: { $in: monitorIds }, checkedAt: { $gte: firstDay, $lte: now } } },
      {
        $facet: {
          daily: [
            {
              $group: {
                _id: {
                  monitor: '$monitor',
                  day: { $dateTrunc: { date: '$checkedAt', unit: 'day', timezone: 'UTC' } },
                },
                ...countChecks,
              },
            },
          ],
          last24h: [
            { $match: { checkedAt: { $gte: dayAgo } } },
            { $group: { _id: '$monitor', ...countChecks } },
          ],
        },
      },
    ],
    { allowDiskUse: true },
  );

  const dayKeys = Array.from({ length: days }, (_, i) =>
    new Date(firstDay.getTime() + i * DAY).toISOString().slice(0, 10),
  );

  const overview = new Map();
  for (const id of monitorIds) {
    overview.set(id.toString(), {
      uptime24h: null,
      daily: new Map(dayKeys.map((day) => [day, null])),
    });
  }
  for (const row of result.daily) {
    const day = row._id.day.toISOString().slice(0, 10);
    overview.get(row._id.monitor.toString())?.daily.set(day, uptimePercent(row.up, row.total));
  }
  for (const row of result.last24h) {
    overview.get(row._id.toString()).uptime24h = uptimePercent(row.up, row.total);
  }

  // Turn each Map of days into a plain array for JSON.
  for (const entry of overview.values()) {
    entry.daily = [...entry.daily].map(([date, uptime]) => ({ date, uptimePercent: uptime }));
  }
  return overview;
}
