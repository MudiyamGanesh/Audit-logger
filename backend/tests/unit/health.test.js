const request = require('supertest');
const app = require('../../src/app');

describe('Routes: Health & Readiness Endpoints', () => {
  it('GET /api/v1/health returns 200 with service metadata', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('audit-logging-backend');
    expect(res.body.version).toBe('1.0.0');
    expect(typeof res.body.uptime).toBe('number');
    expect(res.body.timestamp).toBeDefined();
  });

  it('GET /health (root liveness alias) returns 200', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/v1/health/ready returns 200 in test mode', async () => {
    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.checks).toBeDefined();
  });

  it('GET /api/v1 returns API catalog with operational status', async () => {
    const res = await request(app).get('/api/v1');

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Intelligent Audit Log API v1/);
    expect(res.body.endpoints).toBeDefined();
    expect(res.body.endpoints.health).toBe('/api/v1/health');
  });

  it('GET /api/legacy-route triggers 308 version warning', async () => {
    const res = await request(app).get('/api/users');

    expect(res.status).toBe(308);
    expect(res.body.error.code).toBe('API_VERSION_REQUIRED');
  });

  it('unmatched endpoints return structured 404 NOT_FOUND', async () => {
    const res = await request(app).get('/api/v1/non-existent-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.message).toMatch(/not found/);
    expect(res.body.requestId).toBeDefined();
  });
});
