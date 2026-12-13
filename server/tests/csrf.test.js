import request from 'supertest';
import { createApp } from '../src/app.js';
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../src/middleware/csrf.js';

const app = createApp();

describe('CSRF protection', () => {
  it('allows GET requests without the header', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
  });

  it('rejects a state-changing request without the header', async () => {
    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects a cross-site form submission (no custom header possible)', async () => {
    // What a malicious page's <form method="post"> would send
    const res = await request(app)
      .post('/api/auth/login')
      .type('form')
      .send({ email: 'victim@example.com', password: 'whatever' });

    expect(res.status).toBe(403);
  });

  it('rejects the header with the wrong value', async () => {
    const res = await request(app).post('/api/auth/logout').set(CSRF_HEADER, 'something-else');
    expect(res.status).toBe(403);
  });

  it('accepts the request when the header is present', async () => {
    const res = await request(app).post('/api/auth/logout').set(CSRF_HEADER, CSRF_HEADER_VALUE);
    expect(res.status).toBe(200);
  });

  it('does not allow other origins in a CORS preflight', async () => {
    // A script on evil.example must ask permission before sending the custom header.
    const res = await request(app)
      .options('/api/auth/logout')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', CSRF_HEADER);

    // The API only ever allows CLIENT_ORIGIN, so the browser blocks the real request.
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});
