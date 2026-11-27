import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiUrl } from './client.js';
import { ApiError } from './errors.js';

describe('client - resolveApiUrl', () => {
  test('resolves relative path without base URL to /api/v1 prefix', () => {
    assert.equal(resolveApiUrl('', '/documents'), '/api/v1/documents');
    assert.equal(resolveApiUrl(null, 'documents'), '/api/v1/documents');
  });

  test('preserves /api/v1 if endpoint already includes it', () => {
    assert.equal(resolveApiUrl('', '/api/v1/documents'), '/api/v1/documents');
    assert.equal(resolveApiUrl('http://localhost:5001', '/api/v1/documents'), 'http://localhost:5001/api/v1/documents');
  });

  test('appends /api/v1 to configured base URL when base does not include version', () => {
    assert.equal(resolveApiUrl('http://localhost:5001', '/documents'), 'http://localhost:5001/api/v1/documents');
    assert.equal(resolveApiUrl('http://localhost:5001/', '/documents'), 'http://localhost:5001/api/v1/documents');
  });

  test('does not duplicate /api/v1 if configured base URL already ends with /api/v1', () => {
    assert.equal(resolveApiUrl('http://localhost:5001/api/v1', '/documents'), 'http://localhost:5001/api/v1/documents');
    assert.equal(resolveApiUrl('http://localhost:5001/api/v1/', '/documents'), 'http://localhost:5001/api/v1/documents');
  });
});

describe('errors - ApiError', () => {
  test('constructs structured API error with all attributes', () => {
    const err = new ApiError(403, 'FORBIDDEN', 'Access denied to document', { reason: 'not author' }, 'req-123');

    assert.equal(err.status, 403);
    assert.equal(err.code, 'FORBIDDEN');
    assert.equal(err.message, 'Access denied to document');
    assert.deepEqual(err.details, { reason: 'not author' });
    assert.equal(err.requestId, 'req-123');
    assert.equal(err.name, 'ApiError');
  });
});
