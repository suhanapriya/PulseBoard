import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuthLimiter } from '../src/middleware/rateLimit.js';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';
import { connectTestDB, clearTestDB, closeTestDB } from './helpers/db.js';
import { registerAndLogin } from './helpers/client.js';

const app = createApp({ authLimiter: createAuthLimiter({ limit: 1000 }) });

let alice;

beforeAll(connectTestDB, 120000);
beforeEach(async () => {
  alice = await registerAndLogin(app, {
    name: 'Alice',
    email: 'alice@example.com',
    password: 'password-a',
  });
});
afterEach(clearTestDB);
afterAll(closeTestDB);

const addMonitor = (fields) =>
  Monitor.create({ owner: alice.user.id, url: 'https://internal.example.com/secret', ...fields });

// Visitors aren't logged in.
const getStatus = (slug = alice.user.statusSlug) => request(app).get(`/api/status/${slug}`);

describe('GET /api/status/:slug (public)', () => {
  it('shows monitors and uptime without logging in, and hides private fields', async () => {
    const api = await addMonitor({ name: 'API', status: 'up' });
    const web = await addMonitor({ name: 'Web', status: 'down' });
    await addMonitor({ name: 'Old', status: 'up', isPaused: true });

    const recent = new Date(Date.now() - 60 * 1000);
    await Check.create([
      { monitor: api._id, ok: true, statusCode: 200, responseTimeMs: 90, checkedAt: recent },
      { monitor: api._id, ok: false, statusCode: 500, checkedAt: recent },
    ]);
    await Incident.create({
      monitor: web._id,
      startedAt: recent,
      cause: 'connect ECONNREFUSED 10.0.0.12:8080',
    });

    const res = await getStatus();

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.page).toEqual({ name: 'Alice', slug: alice.user.statusSlug });
    expect(data.overall).toBe('degraded');
    expect(data.monitors.map((m) => [m.name, m.status])).toEqual([
      ['API', 'up'],
      ['Old', 'paused'],
      ['Web', 'down'],
    ]);

    const apiEntry = data.monitors[0];
    expect(apiEntry.uptime24h).toBe(50);
    expect(apiEntry.daily).toHaveLength(30);
    expect(apiEntry.daily.at(-1)).toEqual({
      date: new Date().toISOString().slice(0, 10),
      uptimePercent: 50,
    });
    expect(apiEntry.daily[0].uptimePercent).toBeNull(); // no checks 29 days ago

    // Nothing a visitor shouldn't see
    for (const m of data.monitors) {
      expect(Object.keys(m).sort()).toEqual(
        ['daily', 'id', 'lastCheckedAt', 'name', 'status', 'uptime24h'].sort(),
      );
    }
    expect(JSON.stringify(res.body)).not.toContain('internal.example.com');
    expect(data.recentIncidents).toEqual([
      expect.objectContaining({ monitorName: 'Web', resolvedAt: null }),
    ]);
    expect(data.recentIncidents[0]).not.toHaveProperty('cause');
  });

  it("does not include other users' monitors", async () => {
    const bob = await registerAndLogin(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'password-b',
    });
    await Monitor.create({ owner: bob.user.id, name: 'Bob API', url: 'https://bob.example.com' });
    await addMonitor({ name: 'Alice API' });

    const res = await getStatus();

    expect(res.body.data.monitors.map((m) => m.name)).toEqual(['Alice API']);
  });

  it.each([
    [['up', 'up'], 'operational'],
    [['down', 'down'], 'down'],
    [['pending', 'pending'], 'unknown'],
    [[], 'unknown'],
  ])('overall status for %j is %s', async (statuses, expected) => {
    for (const [i, status] of statuses.entries()) await addMonitor({ name: `M${i}`, status });
    expect((await getStatus()).body.data.overall).toBe(expected);
  });

  it('returns 404 for an unknown slug', async () => {
    const res = await getStatus('no-such-page');
    expect(res.status).toBe(404);
  });

  it('ignores the case of the slug', async () => {
    const res = await getStatus(alice.user.statusSlug.toUpperCase());
    expect(res.status).toBe(200);
  });

  it('can be cached for 30 seconds', async () => {
    const res = await getStatus();
    expect(res.headers['cache-control']).toBe('public, max-age=30');
  });
});
