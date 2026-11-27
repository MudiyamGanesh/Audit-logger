import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { computeJsonDiff, formatTimestamp, generateHumanSummary } from './diffHelper.js';

describe('diffHelper - computeJsonDiff', () => {
  test('correctly identifies ADDED fields', () => {
    const oldData = { title: 'First Draft' };
    const newData = { title: 'First Draft', status: 'PUBLISHED' };

    const diff = computeJsonDiff(oldData, newData);
    const addedDiff = diff.find((d) => d.key === 'status');

    assert.ok(addedDiff);
    assert.equal(addedDiff.type, 'ADDED');
    assert.equal(addedDiff.newValue, 'PUBLISHED');
  });

  test('correctly identifies REMOVED fields', () => {
    const oldData = { title: 'First Draft', tags: ['audit'] };
    const newData = { title: 'First Draft' };

    const diff = computeJsonDiff(oldData, newData);
    const removedDiff = diff.find((d) => d.key === 'tags');

    assert.ok(removedDiff);
    assert.equal(removedDiff.type, 'REMOVED');
  });

  test('correctly identifies MODIFIED fields', () => {
    const oldData = { title: 'Old Title', version: 1 };
    const newData = { title: 'New Title', version: 2 };

    const diff = computeJsonDiff(oldData, newData);
    const titleDiff = diff.find((d) => d.key === 'title');
    const versionDiff = diff.find((d) => d.key === 'version');

    assert.equal(titleDiff.type, 'MODIFIED');
    assert.equal(titleDiff.oldValue, 'Old Title');
    assert.equal(titleDiff.newValue, 'New Title');

    assert.equal(versionDiff.type, 'MODIFIED');
    assert.equal(versionDiff.oldValue, 1);
    assert.equal(versionDiff.newValue, 2);
  });

  test('handles null and undefined input gracefully', () => {
    const diff1 = computeJsonDiff(null, { a: 1 });
    assert.equal(diff1.length, 1);
    assert.equal(diff1[0].type, 'ADDED');

    const diff2 = computeJsonDiff({ b: 2 }, null);
    assert.equal(diff2.length, 1);
    assert.equal(diff2[0].type, 'REMOVED');

    const diff3 = computeJsonDiff(null, null);
    assert.equal(diff3.length, 0);
  });
});

describe('diffHelper - formatTimestamp', () => {
  test('returns N/A for null or undefined timestamps', () => {
    assert.equal(formatTimestamp(null), 'N/A');
    assert.equal(formatTimestamp(undefined), 'N/A');
    assert.equal(formatTimestamp(''), 'N/A');
  });

  test('formats valid ISO date strings', () => {
    const formatted = formatTimestamp('2026-11-20T12:00:00.000Z');
    assert.ok(formatted.includes('2026'));
    assert.ok(formatted.includes('Nov'));
  });
});

describe('diffHelper - generateHumanSummary', () => {
  test('summarizes CREATE action', () => {
    const summary = generateHumanSummary('CREATE', 'documents', null, { title: 'Security Audit' });
    assert.equal(summary, 'Created new documents "Security Audit".');
  });

  test('summarizes UPDATE action with modified fields', () => {
    const summary = generateHumanSummary(
      'UPDATE',
      'documents',
      { title: 'Draft', content: 'old' },
      { title: 'Draft', content: 'new', version: 2 }
    );
    assert.ok(summary.includes('Modified'));
    assert.ok(summary.includes('"content"'));
    assert.ok(summary.includes('Revision v2'));
  });

  test('summarizes DELETE action', () => {
    const summary = generateHumanSummary('DELETE', 'documents', { title: 'Security Audit' }, null);
    assert.equal(summary, 'Deleted documents "Security Audit".');
  });

  test('summarizes ATTACHMENT_CREATE', () => {
    const summary = generateHumanSummary('ATTACHMENT_CREATE', 'document_attachments', null, {
      filename: 'evidence.pdf',
      file_size: 1048576,
    });
    assert.ok(summary.includes('Uploaded attachment "evidence.pdf"'));
    assert.ok(summary.includes('1024 KB'));
  });

  test('summarizes INVITE action', () => {
    const summary = generateHumanSummary('INVITE', 'profiles', null, {
      email: 'auditor@example.com',
      role: 'AUDITOR',
    });
    assert.equal(summary, 'Dispatched invitation to "auditor@example.com" with role "AUDITOR".');
  });

  test('summarizes ACTIVATE action', () => {
    const summary = generateHumanSummary('ACTIVATE', 'profiles', null, { status: 'ACTIVE' });
    assert.equal(summary, 'Account successfully activated with status ACTIVE.');
  });

  test('summarizes SUSPEND action', () => {
    const summary = generateHumanSummary('SUSPEND', 'profiles', { email: 'badactor@example.com' }, null);
    assert.equal(summary, 'Suspended user account "badactor@example.com".');
  });

  test('summarizes REACTIVATE action', () => {
    const summary = generateHumanSummary('REACTIVATE', 'profiles', null, { email: 'restored@example.com' });
    assert.equal(summary, 'Reactivated user account "restored@example.com".');
  });
});
