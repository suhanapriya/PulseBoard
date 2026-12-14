import { createApp } from '../src/app.js';
import { createAuthLimiter } from '../src/middleware/rateLimit.js';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';
import { getMonitorStats } from '../src/services/statsService.js';
import { connectTestDB, clearTestDB, closeTestDB } from './helpers/db.js';
import { registerAndLogin } from './helpers/client.js';

const app = createApp({ authLimiter: createAuthLimiter({ limit: 1000 }) });

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
// A fixed "now" on an exact hour, so the 15-minute chart buckets are predictable.
// Based on the real clock so the 30-day TTL index never deletes test data.
const NOW = new Date(Math.floor(Date.now() / HOUR) * HOUR);
const ago = (ms) => new Date(NOW.getTime() - ms);

let alice;
let monitor;

beforeAll(connectTestDB, 120000);
beforeEach(async () => {
  alice = await registerAndLogin(app, {
    name: 'Alice',
    email: 'alice@example.com',
    password: 'password-a',
  });
  monitor = await Monitor.create({
    owner: alice.user.id,
    name: 'Example',
    url: 'https://example.com',
  });
});
afterEach(clearTestDB);
afterAll(closeTestDB);

const seedCheck = (minutesAgo, ok, responseTimeMs = null) =>
  Check.create({
    monitor: monitor._id,
    ok,
    statusCode: ok ? 200 : 500,
    responseTimeMs,
    checkedAt: ago(minutesAgo * MINUTE),
  });

describe('getMonitorStats', () => {
  it('computes uptime, average and p95 response time', async () => {
    // 8 successful checks at 100..800 ms, 2 failures with no response time
    for (let i = 1; i <= 8; i++) await seedCheck(i * 5, true, i * 100);
    await seedCheck(45, false);
    await seedCheck(50, false);

    const stats = await getMonitorStats(monitor, '24h', NOW);

    expect(stats.totalChecks).toBe(10);
    expect(stats.uptimePercent).toBe(80);
    expect(stats.avgResponseMs).toBe(450); // failures are not counted as 0 ms
    expect(stats.p95ResponseMs).toBeGreaterThanOrEqual(700);
    expect(stats.p95ResponseMs).toBeLessThanOrEqual(800);
  });

  it('only counts checks inside the range', async () => {
    await seedCheck(10, true, 100);
    await seedCheck(2 * 24 * 60, false); // 2 days ago

    expect((await getMonitorStats(monitor, '24h', NOW)).totalChecks).toBe(1);
    expect((await getMonitorStats(monitor, '7d', NOW)).totalChecks).toBe(2);
  });

  it('returns nulls, not zeros, when there is no data', async () => {
    const stats = await getMonitorStats(monitor, '24h', NOW);

    expect(stats).toMatchObject({
      totalChecks: 0,
      uptimePercent: null,
      avgResponseMs: null,
      p95ResponseMs: null,
      series: [],
      incidents: { count: 0, totalDowntimeMs: 0 },
    });
  });

  it('groups checks into 15-minute chart points, oldest first', async () => {
    await seedCheck(40, true, 300);
    await seedCheck(20, false);
    await seedCheck(10, true, 100);

    const { series } = await getMonitorStats(monitor, '24h', NOW);

    expect(series).toEqual([
      { time: ago(45 * MINUTE), checks: 1, uptimePercent: 100, avgResponseMs: 300 },
      { time: ago(30 * MINUTE), checks: 1, uptimePercent: 0, avgResponseMs: null },
      { time: ago(15 * MINUTE), checks: 1, uptimePercent: 100, avgResponseMs: 100 },
    ]);
  });

  it('adds up downtime, clipping incidents to the range', async () => {
    await Incident.create([
      // fully inside: 1 h
      { monitor: monitor._id, startedAt: ago(2 * HOUR), resolvedAt: ago(1 * HOUR), cause: 'x' },
      // still open: 30 min so far
      { monitor: monitor._id, startedAt: ago(30 * MINUTE), resolvedAt: null, cause: 'x' },
      // started before the 24 h range: only the last 4 h count
      { monitor: monitor._id, startedAt: ago(30 * HOUR), resolvedAt: ago(20 * HOUR), cause: 'x' },
      // entirely before the range: ignored
      { monitor: monitor._id, startedAt: ago(72 * HOUR), resolvedAt: ago(70 * HOUR), cause: 'x' },
    ]);

    const { incidents } = await getMonitorStats(monitor, '24h', NOW);

    expect(incidents.count).toBe(3);
    expect(incidents.totalDowntimeMs).toBe(1 * HOUR + 30 * MINUTE + 4 * HOUR);
  });
});

describe('GET /api/monitors/:id/stats, /checks, /incidents', () => {
  const url = (path) => `/api/monitors/${monitor._id}${path}`;

  it('returns stats for the default 24h range', async () => {
    await seedCheck(5, true, 120);
    const res = await alice.agent.get(url('/stats'));

    expect(res.status).toBe(200);
    expect(res.body.data.stats).toMatchObject({ range: '24h', totalChecks: 1, uptimePercent: 100 });
  });

  it('accepts 7d and 30d, rejects anything else', async () => {
    expect((await alice.agent.get(url('/stats?range=7d'))).status).toBe(200);
    expect((await alice.agent.get(url('/stats?range=30d'))).status).toBe(200);

    const res = await alice.agent.get(url('/stats?range=1y'));
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('range');
  });

  it("returns 404 for someone else's monitor and 401 when logged out", async () => {
    const bob = await registerAndLogin(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'password-b',
    });
    expect((await bob.agent.get(url('/stats'))).status).toBe(404);
    expect((await bob.agent.get(url('/checks'))).status).toBe(404);
    expect((await bob.agent.get(url('/incidents'))).status).toBe(404);

    await alice.agent.post('/api/auth/logout');
    expect((await alice.agent.get(url('/stats'))).status).toBe(401);
  });

  it('lists checks newest first, with a limit', async () => {
    await seedCheck(30, true, 300);
    await seedCheck(20, true, 200);
    await seedCheck(10, true, 100);

    const res = await alice.agent.get(url('/checks?limit=2'));

    expect(res.status).toBe(200);
    expect(res.body.data.checks.map((c) => c.responseTimeMs)).toEqual([100, 200]);
  });

  it('rejects an invalid limit', async () => {
    expect((await alice.agent.get(url('/checks?limit=501'))).status).toBe(400);
    expect((await alice.agent.get(url('/checks?limit=abc'))).status).toBe(400);
    expect((await alice.agent.get(url('/incidents?limit=0'))).status).toBe(400);
  });

  it('lists incidents newest first', async () => {
    await Incident.create([
      { monitor: monitor._id, startedAt: ago(3 * HOUR), resolvedAt: ago(2 * HOUR), cause: 'old' },
      { monitor: monitor._id, startedAt: ago(1 * HOUR), resolvedAt: null, cause: 'new' },
    ]);

    const res = await alice.agent.get(url('/incidents'));

    expect(res.body.data.incidents.map((i) => i.cause)).toEqual(['new', 'old']);
  });
});
