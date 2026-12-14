import { User } from '../models/User.js';
import { Monitor } from '../models/Monitor.js';
import { Incident } from '../models/Incident.js';
import { ApiError } from '../utils/ApiError.js';
import { getUptimeOverview } from './statsService.js';

const DAYS = 30;
const RECENT_INCIDENTS = 10;

// One word for the whole page, based on the monitors that are being checked.
function overallStatus(monitors) {
  const active = monitors.filter((m) => m.status === 'up' || m.status === 'down');
  if (active.length === 0) return 'unknown';
  const down = active.filter((m) => m.status === 'down').length;
  if (down === 0) return 'operational';
  return down === active.length ? 'down' : 'degraded';
}

// The public, read-only status page for a user. Anyone with the link can see it,
// so it only includes what a visitor should see: monitor names, current status
// and uptime. No URLs (they may reveal internal endpoints), no owner, no settings,
// and no incident causes (error text can leak details about the infrastructure).
export async function getPublicStatus(slug, now = new Date()) {
  const owner = await User.findOne({ statusSlug: slug });
  if (!owner) throw ApiError.notFound('Status page not found');

  const monitors = await Monitor.find({ owner: owner._id }).sort({ name: 1 });
  const ids = monitors.map((m) => m._id);

  const [overview, incidents] = await Promise.all([
    getUptimeOverview(ids, DAYS, now),
    Incident.find({ monitor: { $in: ids } })
      .sort({ startedAt: -1 })
      .limit(RECENT_INCIDENTS),
  ]);

  const nameById = new Map(monitors.map((m) => [m._id.toString(), m.name]));

  const publicMonitors = monitors.map((m) => ({
    id: m._id.toString(),
    name: m.name,
    status: m.isPaused ? 'paused' : m.status,
    lastCheckedAt: m.lastCheckedAt,
    uptime24h: overview.get(m._id.toString()).uptime24h,
    daily: overview.get(m._id.toString()).daily,
  }));

  return {
    page: { name: owner.name, slug: owner.statusSlug },
    overall: overallStatus(publicMonitors),
    generatedAt: now,
    monitors: publicMonitors,
    recentIncidents: incidents.map((incident) => ({
      id: incident._id.toString(),
      monitorName: nameById.get(incident.monitor.toString()),
      startedAt: incident.startedAt,
      resolvedAt: incident.resolvedAt,
      durationMs: incident.durationMs,
    })),
  };
}
