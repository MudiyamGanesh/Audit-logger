const express = require('express');
const request = require('supertest');
const { z } = require('zod');
const { validate } = require('../../src/middleware/validate');
const { errorHandler } = require('../../src/middleware/errorHandler');

describe('Middleware: Request Validation with Zod', () => {
  const testApp = express();
  testApp.use(express.json());

  const sampleSchema = {
    body: z.object({
      title: z.string().min(3, 'Title must be at least 3 characters'),
      status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional()
    }),
    query: z.object({
      page: z.coerce.number().int().positive().default(1)
    }),
    params: z.object({
      id: z.string().uuid('ID must be a valid UUID')
    })
  };

  testApp.post('/items/:id', validate(sampleSchema), (req, res) => {
    res.json({
      body: req.body,
      query: req.query,
      params: req.params
    });
  });

  testApp.use(errorHandler);

  it('passes through valid payload and query parameters', async () => {
    const validUuid = '123e4567-e89b-12d3-a456-426614174000';
    const res = await request(testApp)
      .post(`/items/${validUuid}?page=2`)
      .send({ title: 'Quarterly Audit Report', status: 'DRAFT' });

    expect(res.status).toBe(200);
    expect(res.body.body.title).toBe('Quarterly Audit Report');
    expect(res.body.query.page).toBe(2);
    expect(res.body.params.id).toBe(validUuid);
  });

  it('rejects invalid payload with 422 VALIDATION_ERROR and field details', async () => {
    const validUuid = '123e4567-e89b-12d3-a456-426614174000';
    const res = await request(testApp)
      .post(`/items/${validUuid}`)
      .send({ title: 'a' }); // Too short

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details[0].field).toBe('title');
    expect(res.body.error.details[0].message).toMatch(/Title must be at least 3 characters/);
  });

  it('rejects invalid route parameter with 422', async () => {
    const res = await request(testApp)
      .post('/items/not-a-uuid')
      .send({ title: 'Valid Title' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe('id');
    expect(res.body.error.details[0].message).toMatch(/ID must be a valid UUID/);
  });
});
