const request = require('supertest');
const app = require('../../src/app');

describe('Middleware: Security Headers & CORS Allowlist', () => {
  it('applies Helmet HTTP security headers', async () => {
    const res = await request(app).get('/api/v1/health');

    // Verification of Helmet headers
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-xss-protection']).toBe('0'); // Modern Helmet disables legacy buggy XSS auditor
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined(); // Suppresses Express identifier
  });

  it('permits requests from explicitly allowed CORS origins', async () => {
    const res = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:3000');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects preflight requests from unauthorized origins', async () => {
    const res = await request(app)
      .options('/api/v1/health')
      .set('Origin', 'http://malicious-attacker.com')
      .set('Access-Control-Request-Method', 'GET');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(res.body.error.message).toMatch(/CORS policy/);
  });
});
