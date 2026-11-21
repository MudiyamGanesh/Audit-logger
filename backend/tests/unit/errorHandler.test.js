const express = require('express');
const request = require('supertest');
const { errorHandler } = require('../../src/middleware/errorHandler');
const { BadRequestError } = require('../../src/utils/errors');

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

  it('catches unhandled generic Error and masks internal stack in production', async () => {
    const testApp = express();
    testApp.use((req, res, next) => {
      req.id = 'prod-err-id-999';
      next();
    });

    testApp.get('/fatal-error', () => {
      throw new Error('Database password is root password leaked!');
    });

    testApp.use(errorHandler);

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    const res = await request(testApp).get('/fatal-error');

    process.env.NODE_ENV = prevEnv; // restore

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    // Crucial security assertion: message must NOT leak internal error text in production
    expect(res.body.error.message).toBe('An unexpected internal server error occurred');
    expect(res.body.error.details).toBeUndefined();
    expect(res.body.requestId).toBe('prod-err-id-999');
  });
});
