import request from 'supertest';
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../../src/middleware/csrf.js';

// Acts like the real client: keeps cookies between requests and sends the CSRF header.
export const makeClient = (app) => request.agent(app).set(CSRF_HEADER, CSRF_HEADER_VALUE);

// Registers a user and returns a logged-in client plus the created user.
export async function registerAndLogin(app, user) {
  const agent = makeClient(app);
  const res = await agent.post('/api/auth/register').send(user);
  if (res.status !== 201)
    throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.data.user };
}
