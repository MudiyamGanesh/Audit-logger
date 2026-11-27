import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, truncateId, formatDate, formatRelativeTime } from './formatters.js';

describe('formatters - formatBytes', () => {
  test('returns 0 B for 0 or falsy inputs', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(null), '0 B');
    assert.equal(formatBytes(undefined), '0 B');
  });

  test('formats bytes, kilobytes, megabytes', () => {
    assert.equal(formatBytes(500), '500 B');
    assert.equal(formatBytes(1024), '1 KB');
    assert.equal(formatBytes(1048576), '1 MB');
    assert.equal(formatBytes(52428800), '50 MB');
  });
});

describe('formatters - truncateId', () => {
  test('returns empty string for null or non-string inputs', () => {
    assert.equal(truncateId(null), '');
    assert.equal(truncateId(undefined), '');
  });

  test('does not truncate short strings', () => {
    assert.equal(truncateId('abc'), 'abc');
    assert.equal(truncateId('1234567890'), '1234567890');
  });

  test('truncates standard 36-character UUIDs', () => {
    const uuid = '12345678-1234-1234-1234-123456789abc';
    const truncated = truncateId(uuid, 8, 6);
    assert.equal(truncated, '12345678...789abc');
  });
});

describe('formatters - formatDate', () => {
  test('returns placeholder for invalid or missing dates', () => {
    assert.equal(formatDate(null), '—');
    assert.equal(formatDate(''), '—');
    assert.equal(formatDate('invalid-date'), 'Invalid date');
  });

  test('formats valid ISO date strings', () => {
    const formatted = formatDate('2026-11-20T10:00:00.000Z');
    assert.ok(formatted.includes('2026'));
  });
});

describe('formatters - formatRelativeTime', () => {
  test('returns just now for very recent times', () => {
    const now = new Date().toISOString();
    assert.equal(formatRelativeTime(now), 'just now');
  });

  test('returns minutes ago for timestamps minutes old', () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    assert.equal(formatRelativeTime(fiveMinutesAgo), '5m ago');
  });

  test('returns hours ago for timestamps hours old', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    assert.equal(formatRelativeTime(twoHoursAgo), '2h ago');
  });
});
