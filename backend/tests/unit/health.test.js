const request = require('supertest');
const app = require('../../src/app');

describe('Routes: Health & Readiness Endpoints', () => {
  it('GET /api/v1/health returns 200 with service metadata', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.timestamp).toBeDefined();
  });

  it('GET /api/v1/health in production minimizes returned metadata', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    const res = await request(app).get('/api/v1/health');
    process.env.NODE_ENV = prevEnv;

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.timestamp).toBeDefined();
    expect(res.body.service).toBeUndefined();
    expect(res.body.uptime).toBeUndefined();
    expect(res.body.environment).toBeUndefined();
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
    expect(res.body.checks.database).toBe('healthy');
  });

  it('GET /api/v1 returns API catalog advertising mounted endpoints', async () => {
    const res = await request(app).get('/api/v1');

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Intelligent Audit Log API v1/);
    expect(res.body.endpoints).toBeDefined();
    expect(res.body.endpoints.health).toBe('/api/v1/health');
    expect(res.body.endpoints.auth).toBeDefined();
    // Confirms unmounted future routes are NOT advertised prematurely
    expect(res.body.endpoints.documents).toBeUndefined();
    expect(res.body.endpoints.auditLogs).toBeUndefined();
  });

  it('GET /api/legacy-route triggers 400 version warning (Codex F-04)', async () => {
    const res = await request(app).get('/api/users');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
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
