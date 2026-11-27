const express = require('express');
const request = require('supertest');
const { createLimiter } = require('../../src/middleware/rateLimiter');
const { errorHandler } = require('../../src/middleware/errorHandler');

describe('Middleware: Rate Limiter', () => {
  it('enforces request limit threshold and returns structured 429', async () => {
    const testApp = express();
    const testLimiter = createLimiter({
      windowMs: 60 * 1000,
      max: 2,
      enableInTest: true
    });

    testApp.use(testLimiter);
    testApp.get('/test-limit', (req, res) => res.json({ ok: true }));
    testApp.use(errorHandler);

    // First request: OK (Remaining: 1)
    const res1 = await request(testApp).get('/test-limit');
    expect(res1.status).toBe(200);
    expect(res1.headers['ratelimit-remaining']).toBe('1');

    // Second request: OK (Remaining: 0)
    const res2 = await request(testApp).get('/test-limit');
    expect(res2.status).toBe(200);
    expect(res2.headers['ratelimit-remaining']).toBe('0');

    // Third request: Blocked with 429
    const res3 = await request(testApp).get('/test-limit');
    expect(res3.status).toBe(429);
    expect(res3.body.success).toBe(false);
    expect(res3.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(res3.body.error.message).toMatch(/Rate limit exceeded/);
    expect(res3.body.error.details).toBeDefined();
    expect(res3.body.error.details.retryAfter).toBeDefined();
  });
});
