import { createApp } from '../src/app.js';
import { createAuthLimiter } from '../src/middleware/rateLimit.js';
import { User } from '../src/models/User.js';
import { connectTestDB, clearTestDB, closeTestDB } from './helpers/db.js';
import { makeClient } from './helpers/client.js';

// A high limit so the rate limiter doesn't interfere with normal tests.
const app = createApp({ authLimiter: createAuthLimiter({ limit: 1000 }) });

const client = (target = app) => makeClient(target);

const alice = { name: 'Alice Doe', email: 'alice@example.com', password: 'correct-horse' };

// First run downloads a MongoDB binary, which can take a while.
beforeAll(connectTestDB, 120000);
afterEach(clearTestDB);
afterAll(closeTestDB);

function getAuthCookie(res) {
  return res.headers['set-cookie']?.find((c) => c.startsWith('token='));
}

describe('POST /api/auth/register', () => {
  it('creates a user, sets an httpOnly cookie and never returns the hash', async () => {
    const res = await client().post('/api/auth/register').send(alice);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Alice Doe', email: 'alice@example.com' });
    expect(res.body.data.user.id).toBeDefined();
    expect(res.body.data.user.statusSlug).toMatch(/^alice-doe-[a-f0-9]{4}$/);
    expect(res.body.data.user).not.toHaveProperty('passwordHash');

    const cookie = getAuthCookie(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i); // first-party cookie, see COOKIE_SAME_SITE
  });

  it('stores a bcrypt hash, not the plain password', async () => {
    await client().post('/api/auth/register').send(alice);

    const saved = await User.findOne({ email: alice.email }).select('+passwordHash');
    expect(saved.passwordHash).not.toBe(alice.password);
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('returns 409 for a duplicate email, ignoring case', async () => {
    await client().post('/api/auth/register').send(alice);
    const res = await client()
      .post('/api/auth/register')
      .send({ ...alice, email: 'ALICE@Example.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('says which fields are missing', async () => {
    const res = await client().post('/api/auth/register').send({});

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'name', message: 'Name is required' },
        { field: 'email', message: 'Email is required' },
        { field: 'password', message: 'Password is required' },
      ]),
    );
  });

  it('returns 400 with field details for invalid input', async () => {
    const res = await client()
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual([
      'email',
      'name',
      'password',
    ]);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await client().post('/api/auth/register').send(alice);
  });

  it('logs in with the right password and sets the cookie', async () => {
    const res = await client()
      .post('/api/auth/login')
      .send({ email: alice.email, password: alice.password });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(alice.email);
    expect(getAuthCookie(res)).toBeDefined();
  });

  it('returns 401 for a wrong password', async () => {
    const res = await client()
      .post('/api/auth/login')
      .send({ email: alice.email, password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(getAuthCookie(res)).toBeUndefined();
  });

  it('returns the same 401 message for an unknown email', async () => {
    const wrongPassword = await client()
      .post('/api/auth/login')
      .send({ email: alice.email, password: 'wrong-password' });
    const unknownEmail = await client()
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever1' });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.message).toBe(wrongPassword.body.error.message);
  });
});

describe('GET /api/auth/me and logout', () => {
  it('returns the logged-in user, then 401 after logout', async () => {
    const agent = client();
    await agent.post('/api/auth/register').send(alice);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(alice.email);

    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(200);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('returns 401 without a cookie', async () => {
    const res = await client().get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for a tampered token', async () => {
    const res = await client().get('/api/auth/me').set('Cookie', 'token=not.a.real.jwt');
    expect(res.status).toBe(401);
  });

  it('returns 401 if the user was deleted after logging in', async () => {
    const agent = client();
    await agent.post('/api/auth/register').send(alice);
    await User.deleteOne({ email: alice.email });

    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});

describe('rate limiting', () => {
  it('returns 429 after too many attempts', async () => {
    const strictApp = createApp({ authLimiter: createAuthLimiter({ limit: 2 }) });
    const attempt = () =>
      client(strictApp).post('/api/auth/login').send({ email: 'x@example.com', password: 'x' });

    await attempt();
    await attempt();
    const res = await attempt();

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});
