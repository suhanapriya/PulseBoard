import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuthLimiter } from '../src/middleware/rateLimit.js';
import { Monitor } from '../src/models/Monitor.js';
import { MAX_MONITORS_PER_USER } from '../src/services/monitorService.js';
import { connectTestDB, clearTestDB, closeTestDB } from './helpers/db.js';
import { registerAndLogin } from './helpers/client.js';

const app = createApp({ authLimiter: createAuthLimiter({ limit: 1000 }) });

const validMonitor = { name: 'Example API', url: 'https://example.com/health' };

let alice;
let bob;

beforeAll(connectTestDB, 120000);
beforeEach(async () => {
  alice = await registerAndLogin(app, {
    name: 'Alice',
    email: 'alice@example.com',
    password: 'password-a',
  });
  bob = await registerAndLogin(app, {
    name: 'Bob',
    email: 'bob@example.com',
    password: 'password-b',
  });
});
afterEach(clearTestDB);
afterAll(closeTestDB);

const createAs = (who, body = validMonitor) => who.agent.post('/api/monitors').send(body);

describe('authentication', () => {
  it('returns 401 when not logged in', async () => {
    const res = await request(app).get('/api/monitors');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/monitors', () => {
  it('creates a monitor with sensible defaults', async () => {
    const res = await createAs(alice);

    expect(res.status).toBe(201);
    expect(res.body.data.monitor).toMatchObject({
      name: 'Example API',
      url: 'https://example.com/health',
      method: 'GET',
      intervalSec: 60,
      timeoutMs: 5000,
      expectedStatus: 200,
      failureThreshold: 3,
      isPaused: false,
      status: 'pending',
      owner: alice.user.id,
    });
    expect(res.body.data.monitor.id).toBeDefined();
  });

  it('ignores fields the user must not set (owner, status)', async () => {
    const res = await createAs(alice, {
      ...validMonitor,
      owner: bob.user.id,
      status: 'up',
      consecutiveFailures: 99,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.monitor.owner).toBe(alice.user.id);
    expect(res.body.data.monitor.status).toBe('pending');
    expect(res.body.data.monitor.consecutiveFailures).toBe(0);
  });

  it('returns 400 with details for invalid fields', async () => {
    const res = await createAs(alice, {
      name: '',
      url: 'not-a-url',
      intervalSec: 10,
      method: 'POST',
    });

    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'url', 'intervalSec', 'method']));
  });

  it('uses readable messages for missing and wrongly typed fields', async () => {
    const res = await createAs(alice, { intervalSec: 'often', method: 'POST' });
    const messages = Object.fromEntries(res.body.error.details.map((d) => [d.field, d.message]));

    expect(messages).toMatchObject({
      name: 'Name is required',
      url: 'URL is required',
      intervalSec: 'Interval must be a number',
      method: 'Method must be GET or HEAD',
    });
  });

  it.each(['ftp://example.com', 'javascript:alert(1)'])('rejects non-http URL %s', async (url) => {
    const res = await createAs(alice, { ...validMonitor, url });
    expect(res.status).toBe(400);
  });

  it.each([
    'http://localhost:3000',
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data',
    'http://192.168.1.1',
    'http://[::1]:8080',
    'http://2130706433', // 127.0.0.1 written as a number
  ])('rejects private/local address %s (SSRF)', async (url) => {
    const res = await createAs(alice, { ...validMonitor, url });

    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toMatch(/private/i);
  });

  it(`returns 409 after ${MAX_MONITORS_PER_USER} monitors`, async () => {
    const docs = Array.from({ length: MAX_MONITORS_PER_USER }, (_, i) => ({
      ...validMonitor,
      name: `Monitor ${i}`,
      owner: alice.user.id,
    }));
    await Monitor.insertMany(docs);

    const res = await createAs(alice);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMIT_REACHED');
  });
});

describe('GET /api/monitors', () => {
  it('lists only your own monitors, newest first', async () => {
    await createAs(alice, { ...validMonitor, name: 'First' });
    await createAs(alice, { ...validMonitor, name: 'Second' });
    await createAs(bob, { ...validMonitor, name: 'Bob only' });

    const res = await alice.agent.get('/api/monitors');

    expect(res.status).toBe(200);
    expect(res.body.data.monitors.map((m) => m.name)).toEqual(['Second', 'First']);
  });

  it('returns an empty list for a new user', async () => {
    const res = await alice.agent.get('/api/monitors');
    expect(res.body.data.monitors).toEqual([]);
  });
});

describe('GET /api/monitors/:id', () => {
  it('returns your monitor', async () => {
    const { id } = (await createAs(alice)).body.data.monitor;
    const res = await alice.agent.get(`/api/monitors/${id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.monitor.id).toBe(id);
  });

  it("returns 404 for someone else's monitor", async () => {
    const { id } = (await createAs(alice)).body.data.monitor;
    const res = await bob.agent.get(`/api/monitors/${id}`);

    expect(res.status).toBe(404);
  });

  it('returns 404 for an invalid id', async () => {
    const res = await alice.agent.get('/api/monitors/not-an-id');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/monitors/:id', () => {
  it('updates the given fields only', async () => {
    const { id } = (await createAs(alice)).body.data.monitor;
    const res = await alice.agent
      .patch(`/api/monitors/${id}`)
      .send({ name: 'Renamed', intervalSec: 120 });

    expect(res.status).toBe(200);
    expect(res.body.data.monitor).toMatchObject({
      name: 'Renamed',
      intervalSec: 120,
      url: validMonitor.url,
    });
  });

  it('resets status when the URL changes', async () => {
    const { id } = (await createAs(alice)).body.data.monitor;
    await Monitor.updateOne({ _id: id }, { status: 'down', consecutiveFailures: 5 });

    const res = await alice.agent
      .patch(`/api/monitors/${id}`)
      .send({ url: 'https://example.org/status' });

    expect(res.body.data.monitor.status).toBe('pending');
    expect(res.body.data.monitor.consecutiveFailures).toBe(0);
  });

  it('returns 400 for an empty update', async () => {
    const { id } = (await createAs(alice)).body.data.monitor;
    const res = await alice.agent.patch(`/api/monitors/${id}`).send({});

    expect(res.status).toBe(400);
  });

  it("returns 404 when updating someone else's monitor", async () => {
    const { id } = (await createAs(alice)).body.data.monitor;
    const res = await bob.agent.patch(`/api/monitors/${id}`).send({ name: 'Hacked' });

    expect(res.status).toBe(404);
    expect((await Monitor.findById(id)).name).toBe(validMonitor.name);
  });
});

describe('DELETE /api/monitors/:id', () => {
  it('deletes your monitor', async () => {
    const { id } = (await createAs(alice)).body.data.monitor;

    const res = await alice.agent.delete(`/api/monitors/${id}`);
    expect(res.status).toBe(200);

    const after = await alice.agent.get(`/api/monitors/${id}`);
    expect(after.status).toBe(404);
  });

  it("returns 404 and keeps someone else's monitor", async () => {
    const { id } = (await createAs(alice)).body.data.monitor;

    const res = await bob.agent.delete(`/api/monitors/${id}`);
    expect(res.status).toBe(404);
    expect(await Monitor.exists({ _id: id })).toBeTruthy();
  });
});

describe('pause and resume', () => {
  it('pauses, then resumes with a check scheduled now', async () => {
    const { id } = (await createAs(alice)).body.data.monitor;

    const paused = await alice.agent.post(`/api/monitors/${id}/pause`);
    expect(paused.status).toBe(200);
    expect(paused.body.data.monitor.isPaused).toBe(true);

    const before = Date.now();
    const resumed = await alice.agent.post(`/api/monitors/${id}/resume`);
    expect(resumed.body.data.monitor.isPaused).toBe(false);
    expect(new Date(resumed.body.data.monitor.nextCheckAt).getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
  });

  it("returns 404 when pausing someone else's monitor", async () => {
    const { id } = (await createAs(alice)).body.data.monitor;
    const res = await bob.agent.post(`/api/monitors/${id}/pause`);
    expect(res.status).toBe(404);
  });
});
