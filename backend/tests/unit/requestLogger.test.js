const request = require('supertest');
const app = require('../../src/app');

describe('Middleware: Request Logger & Correlation ID', () => {
  it('preserves client-provided X-Request-Id when valid', async () => {
    const validCustomId = 'req-trace-custom-uuid-12345';
    const res = await request(app)
      .get('/api/v1/health')
      .set('X-Request-Id', validCustomId);

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe(validCustomId);
  });

  it('generates a valid UUID for X-Request-Id when omitted by client', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeDefined();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    expect(res.headers['x-request-id']).toMatch(uuidRegex);
  });

  it('discards malformed or injection client X-Request-Id and generates fresh UUID (Codex F-05 / CommandCode SEC-P2A-006)', async () => {
    const maliciousId = 'malicious<script>alert(1)</script>; DROP TABLE logs;';
    const res = await request(app)
      .get('/api/v1/health')
      .set('X-Request-Id', maliciousId);

    expect(res.status).toBe(200);
    // Malicious header must be rejected and replaced with valid UUID
    expect(res.headers['x-request-id']).not.toBe(maliciousId);
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    expect(res.headers['x-request-id']).toMatch(uuidRegex);
  });
});
