const express = require('express');
const request = require('supertest');
const { errorHandler } = require('../../src/middleware/errorHandler');
const { BadRequestError, InternalServerError } = require('../../src/utils/errors');

describe('Middleware: Centralized Error Handler', () => {
  it('formats AppError into unified JSON structure with requestId', async () => {
    const testApp = express();
    testApp.use((req, res, next) => {
      req.id = 'fixed-test-request-id-123';
      next();
    });

    testApp.get('/test-error', (req, res, next) => {
      next(new BadRequestError('Invalid filter query parameter', [{ param: 'filter', issue: 'invalid' }]));
    });

    testApp.use(errorHandler);

    const res = await request(testApp).get('/test-error');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Invalid filter query parameter',
        details: [{ param: 'filter', issue: 'invalid' }]
      },
      requestId: 'fixed-test-request-id-123'
    });
  });

  it('handles malformed JSON body with 400 MALFORMED_JSON', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.post('/json-test', (req, res) => res.json({ ok: true }));
    testApp.use(errorHandler);

    const res = await request(testApp)
      .post('/json-test')
      .set('Content-Type', 'application/json')
      .send('{"invalid_json": '); // Syntax error

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
  });

  it('handles oversized payloads with 413 PAYLOAD_TOO_LARGE (CommandCode SEC-P2A-011)', async () => {
    const testApp = express();
    // Simulate body-parser entity.too.large error
    testApp.get('/payload-too-large', (req, res, next) => {
      const err = new Error('request entity too large');
      err.type = 'entity.too.large';
      err.status = 413;
      next(err);
    });
    testApp.use(errorHandler);

    const res = await request(testApp).get('/payload-too-large');

    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.body.error.message).toBe('Request payload exceeds maximum allowed size');
  });

  it('suppresses internal details for ALL 5xx errors in production, including AppError subclasses (Codex F-02)', async () => {
    const testApp = express();
    testApp.use((req, res, next) => {
      req.id = 'prod-err-id-999';
      next();
    });

    testApp.get('/internal-error', (req, res, next) => {
      next(new InternalServerError('database host db.internal:5432 unreachable', { host: 'db.internal', port: 5432 }));
    });

    testApp.use(errorHandler);

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    const res = await request(testApp).get('/internal-error');

    process.env.NODE_ENV = prevEnv; // restore

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    // Must NOT leak database host or error message
    expect(res.body.error.message).toBe('An unexpected internal server error occurred');
    expect(res.body.error.details).toBeUndefined();
    expect(res.body.requestId).toBe('prod-err-id-999');
  });
});
