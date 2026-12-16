import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { createAuthLimiter } from '../src/middleware/rateLimit.js';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';
import { network, probe } from '../src/services/httpProbe.js';
import { runCheck, runDueChecks } from '../src/services/checkerService.js';
import { openIncident } from '../src/services/incidentService.js';
import { connectTestDB, clearTestDB, closeTestDB } from './helpers/db.js';
import { registerAndLogin } from './helpers/client.js';

// ---- Fake network: no test touches the real internet ----
const realNetwork = { ...network };
const PUBLIC_IP = [{ address: '93.184.216.34', family: 4 }];

const respond = (status, headers) => new Response(null, { status, headers });
const failWith = (code) => {
  const err = new TypeError('fetch failed');
  err.cause = { code };
  return err;
};

beforeEach(() => {
  network.lookup = jest.fn(async () => PUBLIC_IP);
  network.fetch = jest.fn(async () => respond(200));
});
afterAll(() => Object.assign(network, realNetwork));

beforeAll(connectTestDB, 120000);
afterEach(clearTestDB);
afterAll(closeTestDB);

const plain = (overrides = {}) => ({
  url: 'https://example.com/health',
  method: 'GET',
  timeoutMs: 5000,
  expectedStatus: 200,
  ...overrides,
});

const makeMonitor = (overrides = {}) =>
  Monitor.create({
    owner: new mongoose.Types.ObjectId(),
    name: 'Example',
    url: 'https://example.com/health',
    ...overrides,
  });

describe('probe (one HTTP check)', () => {
  it('reports success with status and response time', async () => {
    const result = await probe(plain());

    expect(result).toMatchObject({ ok: true, statusCode: 200, error: null });
    expect(result.responseTimeMs).toEqual(expect.any(Number));
    expect(network.fetch).toHaveBeenCalledWith(
      'https://example.com/health',
      expect.objectContaining({ method: 'GET', redirect: 'manual' }),
    );
  });

  it('fails when the status is not the expected one', async () => {
    network.fetch.mockResolvedValue(respond(503));
    const result = await probe(plain());

    expect(result).toMatchObject({
      ok: false,
      statusCode: 503,
      error: 'Expected status 200, got 503',
    });
  });

  it('uses the monitor method', async () => {
    await probe(plain({ method: 'HEAD' }));
    expect(network.fetch.mock.calls[0][1].method).toBe('HEAD');
  });

  it('times out after timeoutMs', async () => {
    network.fetch.mockImplementation(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          );
        }),
    );
    const result = await probe(plain({ timeoutMs: 50 }));

    expect(result).toMatchObject({ ok: false, statusCode: null, error: 'Timed out after 50 ms' });
  });

  it('explains connection errors', async () => {
    network.fetch.mockRejectedValue(failWith('ECONNREFUSED'));
    expect((await probe(plain())).error).toBe('Connection refused');
  });

  it('explains DNS failures', async () => {
    network.lookup.mockRejectedValue(Object.assign(new Error('nope'), { code: 'ENOTFOUND' }));
    expect((await probe(plain())).error).toBe('DNS lookup failed (host not found)');
  });

  it('skips DNS for a public IP literal', async () => {
    await probe(plain({ url: 'http://8.8.8.8/' }));
    expect(network.lookup).not.toHaveBeenCalled();
  });

  describe('SSRF protection at request time', () => {
    it('blocks a domain that resolves to a private IP, without requesting it', async () => {
      network.lookup.mockResolvedValue([{ address: '10.0.0.5', family: 4 }]);
      const result = await probe(plain());

      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/resolves to a private address/);
      expect(network.fetch).not.toHaveBeenCalled();
    });

    it('blocks a redirect to a private address', async () => {
      network.fetch.mockResolvedValueOnce(
        respond(302, { location: 'http://169.254.169.254/latest/meta-data' }),
      );
      const result = await probe(plain());

      expect(result.error).toMatch(/Blocked private address 169\.254\.169\.254/);
      expect(network.fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('redirects', () => {
    it('follows a relative redirect', async () => {
      network.fetch
        .mockResolvedValueOnce(respond(301, { location: '/new-health' }))
        .mockResolvedValueOnce(respond(200));
      const result = await probe(plain());

      expect(result.ok).toBe(true);
      expect(network.fetch.mock.calls[1][0]).toBe('https://example.com/new-health');
    });

    it('stops at the redirect when that status is expected', async () => {
      network.fetch.mockResolvedValue(respond(301, { location: 'https://example.com/other' }));
      const result = await probe(plain({ expectedStatus: 301 }));

      expect(result).toMatchObject({ ok: true, statusCode: 301 });
      expect(network.fetch).toHaveBeenCalledTimes(1);
    });

    it('gives up after 5 redirects', async () => {
      network.fetch.mockImplementation(async () => respond(302, { location: '/loop' }));
      const result = await probe(plain());

      expect(result.error).toMatch(/Too many redirects/);
      expect(network.fetch).toHaveBeenCalledTimes(6); // the first request + 5 redirects
    });
  });
});

describe('runCheck (status and incidents)', () => {
  it('stores a check and marks the monitor up', async () => {
    const monitor = await makeMonitor();
    const { check, monitor: updated } = await runCheck(monitor);

    expect(check).toMatchObject({ ok: true, statusCode: 200 });
    expect(updated.status).toBe('up');
    expect(updated.lastCheckedAt).toBeInstanceOf(Date);
    expect(await Check.countDocuments({ monitor: monitor._id })).toBe(1);
  });

  it('counts failures below the threshold without opening an incident', async () => {
    network.fetch.mockResolvedValue(respond(500));
    let monitor = await makeMonitor({ failureThreshold: 3 });

    ({ monitor } = await runCheck(monitor));
    ({ monitor } = await runCheck(monitor));

    expect(monitor.consecutiveFailures).toBe(2);
    expect(monitor.status).toBe('pending');
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('goes down and opens one incident at the threshold, not one per failure', async () => {
    network.fetch.mockResolvedValue(respond(500));
    let monitor = await makeMonitor({ failureThreshold: 2 });

    for (let i = 0; i < 4; i++) ({ monitor } = await runCheck(monitor));

    expect(monitor.status).toBe('down');
    const incidents = await Incident.find({ monitor: monitor._id });
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({ resolvedAt: null, cause: 'Expected status 200, got 500' });
  });

  it('recovers: back up, incident resolved with its duration', async () => {
    network.fetch.mockResolvedValue(respond(500));
    let monitor = await makeMonitor({ failureThreshold: 1 });
    ({ monitor } = await runCheck(monitor));
    expect(monitor.status).toBe('down');

    network.fetch.mockResolvedValue(respond(200));
    ({ monitor } = await runCheck(monitor));

    expect(monitor).toMatchObject({ status: 'up', consecutiveFailures: 0 });
    const incident = await Incident.findOne({ monitor: monitor._id });
    expect(incident.resolvedAt).toBeInstanceOf(Date);
    expect(incident.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('a single failure does not take an up monitor down', async () => {
    let monitor = await makeMonitor({ failureThreshold: 3 });
    ({ monitor } = await runCheck(monitor)); // up

    network.fetch.mockResolvedValue(respond(500));
    ({ monitor } = await runCheck(monitor));

    expect(monitor.status).toBe('up');
    expect(monitor.consecutiveFailures).toBe(1);
  });

  it('does not overwrite a pause made while the check was running', async () => {
    const monitor = await makeMonitor();
    network.fetch.mockImplementation(async () => {
      await Monitor.updateOne({ _id: monitor._id }, { isPaused: true });
      return respond(200);
    });

    const { monitor: updated } = await runCheck(monitor);
    expect(updated.isPaused).toBe(true);
  });

  it('saves nothing if the monitor was deleted during the check', async () => {
    const monitor = await makeMonitor();
    network.fetch.mockImplementation(async () => {
      await Monitor.deleteOne({ _id: monitor._id });
      return respond(200);
    });

    expect(await runCheck(monitor)).toBeNull();
    expect(await Check.countDocuments()).toBe(0);
  });
});

describe('runDueChecks (scheduler)', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  const past = new Date('2026-12-13T11:59:00Z');
  const future = new Date('2026-12-13T12:05:00Z');

  it('checks only active monitors that are due, then schedules the next check', async () => {
    const due = await makeMonitor({ nextCheckAt: past, intervalSec: 60 });
    await makeMonitor({ url: 'https://example.com/later', nextCheckAt: future });
    await makeMonitor({ url: 'https://example.com/paused', nextCheckAt: past, isPaused: true });

    const count = await runDueChecks(now);

    expect(count).toBe(1);
    expect(network.fetch).toHaveBeenCalledTimes(1);
    expect(network.fetch.mock.calls[0][0]).toBe(due.url);
    const reloaded = await Monitor.findById(due._id);
    expect(reloaded.nextCheckAt).toEqual(new Date('2026-12-13T12:01:00Z'));
  });

  it('two overlapping runs check each monitor only once', async () => {
    await makeMonitor({ nextCheckAt: past });

    const [a, b] = await Promise.all([runDueChecks(now), runDueChecks(now)]);

    expect(a + b).toBe(1);
    expect(network.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('API: check now, delete, URL change', () => {
  const app = createApp({ authLimiter: createAuthLimiter({ limit: 1000 }) });
  let alice;
  let monitorId;

  beforeEach(async () => {
    alice = await registerAndLogin(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password-a',
    });
    const res = await alice.agent
      .post('/api/monitors')
      .send({ name: 'Example', url: 'https://example.com/health', failureThreshold: 1 });
    monitorId = res.body.data.monitor.id;
  });

  it('POST /:id/check runs a check and returns it', async () => {
    const res = await alice.agent.post(`/api/monitors/${monitorId}/check`);

    expect(res.status).toBe(200);
    expect(res.body.data.check).toMatchObject({ ok: true, statusCode: 200, monitor: monitorId });
    expect(res.body.data.monitor.status).toBe('up');
  });

  it('POST /:id/check twice in a row returns 429', async () => {
    await alice.agent.post(`/api/monitors/${monitorId}/check`);
    const res = await alice.agent.post(`/api/monitors/${monitorId}/check`);

    expect(res.status).toBe(429);
    expect(network.fetch).toHaveBeenCalledTimes(1);
  });

  it("POST /:id/check returns 404 for someone else's monitor", async () => {
    const bob = await registerAndLogin(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'password-b',
    });
    const res = await bob.agent.post(`/api/monitors/${monitorId}/check`);

    expect(res.status).toBe(404);
    expect(network.fetch).not.toHaveBeenCalled();
  });

  it('deleting a monitor also deletes its checks and incidents', async () => {
    network.fetch.mockResolvedValue(respond(500));
    await alice.agent.post(`/api/monitors/${monitorId}/check`); // check + incident
    expect(await Incident.countDocuments({ monitor: monitorId })).toBe(1);

    await alice.agent.delete(`/api/monitors/${monitorId}`);

    expect(await Check.countDocuments({ monitor: monitorId })).toBe(0);
    expect(await Incident.countDocuments({ monitor: monitorId })).toBe(0);
  });

  it('changing the URL of a down monitor resolves its open incident', async () => {
    network.fetch.mockResolvedValue(respond(500));
    await alice.agent.post(`/api/monitors/${monitorId}/check`);

    await alice.agent
      .patch(`/api/monitors/${monitorId}`)
      .send({ url: 'https://example.org/health' });

    const incident = await Incident.findOne({ monitor: monitorId });
    expect(incident.resolvedAt).toBeInstanceOf(Date);
  });
});

// Regression tests for the bugs Code0's Bug Hunter found (docs/CODE0_LOG.md, activity 3).
// Each test failed before its fix.
describe('Bug Hunter findings', () => {
  const minuteAgo = () => new Date(Date.now() - 60_000);
  const inAMinute = () => new Date(Date.now() + 60_000);

  // The unique index under test must exist before the test runs.
  beforeAll(() => Incident.init());

  it('#6: a DNS lookup that never answers still times out', async () => {
    network.lookup.mockImplementation(() => new Promise(() => {})); // hangs forever
    const result = await probe(plain({ timeoutMs: 50 }));

    expect(result).toMatchObject({ ok: false, error: 'Timed out after 50 ms' });
    expect(network.fetch).not.toHaveBeenCalled();
  }, 2000);

  it('#2: two simultaneous failures open only one incident', async () => {
    const monitor = await makeMonitor();
    const at = new Date();

    await Promise.all([
      openIncident(monitor._id, 'down', at),
      openIncident(monitor._id, 'down', at),
    ]);

    expect(await Incident.countDocuments({ monitor: monitor._id, resolvedAt: null })).toBe(1);
  });

  it('#2: a successful check closes a stray open incident even if the monitor is not down', async () => {
    const monitor = await makeMonitor({ status: 'up' });
    await Incident.create({ monitor: monitor._id, startedAt: minuteAgo(), cause: 'stray' });

    await runCheck(monitor);

    const incident = await Incident.findOne({ monitor: monitor._id });
    expect(incident.resolvedAt).toBeInstanceOf(Date);
  });

  it('#7: the scheduler skips a monitor that is being checked right now', async () => {
    await makeMonitor({ nextCheckAt: minuteAgo(), checkLockedUntil: inAMinute() });

    expect(await runDueChecks()).toBe(0);
    expect(network.fetch).not.toHaveBeenCalled();
  });

  it('#7: an expired lock (from a crashed check) does not block the monitor forever', async () => {
    await makeMonitor({ nextCheckAt: minuteAgo(), checkLockedUntil: minuteAgo() });
    expect(await runDueChecks()).toBe(1);
  });

  it('#7: the lock is released when the check finishes', async () => {
    const monitor = await makeMonitor({ nextCheckAt: minuteAgo() });
    await runDueChecks();

    expect((await Monitor.findById(monitor._id)).checkLockedUntil).toBeNull();
  });

  describe('#7 through the API', () => {
    const app = createApp({ authLimiter: createAuthLimiter({ limit: 1000 }) });
    let alice;
    let monitorId;

    beforeEach(async () => {
      alice = await registerAndLogin(app, {
        name: 'Alice',
        email: 'alice@example.com',
        password: 'password-a',
      });
      const res = await alice.agent
        .post('/api/monitors')
        .send({ name: 'Example', url: 'https://example.com/health' });
      monitorId = res.body.data.monitor.id;
    });

    const checkNow = () => alice.agent.post(`/api/monitors/${monitorId}/check`);

    it('two simultaneous "check now" requests run only one check', async () => {
      network.fetch.mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100)); // a slow site
        return respond(200);
      });

      const [a, b] = await Promise.all([checkNow(), checkNow()]);

      expect([a.status, b.status].sort()).toEqual([200, 409]);
      expect(network.fetch).toHaveBeenCalledTimes(1);
    });

    it('"check now" returns 409 while the scheduler is checking the monitor', async () => {
      await Monitor.updateOne({ _id: monitorId }, { checkLockedUntil: inAMinute() });

      const res = await checkNow();

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CHECK_IN_PROGRESS');
      expect(network.fetch).not.toHaveBeenCalled();
    });
  });
});
