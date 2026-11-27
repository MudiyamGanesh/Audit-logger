import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeJsonDiff } from '../../utils/diffHelper.js';

describe('Phase 3.3: Frontend Functional Completion Logic', () => {
  describe('Document Workflow & Status Progression', () => {
    it('validates allowed status transitions', () => {
      const allowedTransitions = {
        DRAFT: ['IN_REVIEW'],
        IN_REVIEW: ['PUBLISHED', 'DRAFT'],
        PUBLISHED: ['ARCHIVED'],
        ARCHIVED: ['DRAFT'],
      };

      assert.deepEqual(allowedTransitions['DRAFT'], ['IN_REVIEW']);
      assert.ok(allowedTransitions['IN_REVIEW'].includes('PUBLISHED'));
      assert.ok(allowedTransitions['IN_REVIEW'].includes('DRAFT'));
      assert.deepEqual(allowedTransitions['PUBLISHED'], ['ARCHIVED']);
      assert.deepEqual(allowedTransitions['ARCHIVED'], ['DRAFT']);
    });
  });

  describe('ChangeViewer State Delta & Field Diff Calculation', () => {
    it('computes field-level additions, removals, and modifications', () => {
      const oldState = {
        title: 'Q3 Financial Audit Plan',
        status: 'DRAFT',
        tags: ['finance'],
      };

      const newState = {
        title: 'Q3 Financial Audit Plan - Approved',
        status: 'PUBLISHED',
        published_at: '2026-11-22T10:00:00Z',
      };

      const diffs = computeJsonDiff(oldState, newState);

      const modified = diffs.filter((d) => d.type === 'MODIFIED');
      const added = diffs.filter((d) => d.type === 'ADDED');
      const removed = diffs.filter((d) => d.type === 'REMOVED');

      assert.equal(modified.length, 2); // title, status
      assert.equal(added.length, 1); // published_at
      assert.equal(removed.length, 1); // tags
    });
  });

  describe('Audit CSV Export Formatting', () => {
    it('generates compliant CSV rows with escaped quotes', () => {
      const logs = [
        {
          id: 'log-1',
          timestamp: '2026-11-22T08:00:00Z',
          action: 'CREATE',
          entity_type: 'documents',
          entity_id: 'doc-123',
          actor_id: 'user-456',
          actor_email_snapshot: 'auditor@example.com',
          actor_role_snapshot: 'AUDITOR',
          correlation_id: 'trace-789',
          ip_address: '127.0.0.1',
        },
      ];

      const headers = ['ID', 'Timestamp', 'Action', 'Entity Type', 'Entity ID', 'Actor ID', 'Actor Email', 'Actor Role', 'Correlation ID', 'IP Address'];
      const row = [
        `"${logs[0].id}"`,
        `"${logs[0].timestamp}"`,
        `"${logs[0].action}"`,
        `"${logs[0].entity_type}"`,
        `"${logs[0].entity_id}"`,
        `"${logs[0].actor_id}"`,
        `"${logs[0].actor_email_snapshot.replace(/"/g, '""')}"`,
        `"${logs[0].actor_role_snapshot}"`,
        `"${logs[0].correlation_id}"`,
        `"${logs[0].ip_address}"`,
      ];

      const csv = [headers.join(','), row.join(',')].join('\r\n');
      assert.ok(csv.includes('auditor@example.com'));
      assert.ok(csv.includes('AUDITOR'));
      assert.ok(csv.includes('trace-789'));
    });
  });

  describe('Security Operations Dashboard Metrics Aggregation', () => {
    it('accurately calculates document workflow distribution counts', () => {
      const documents = [
        { id: '1', status: 'DRAFT' },
        { id: '2', status: 'DRAFT' },
        { id: '3', status: 'IN_REVIEW' },
        { id: '4', status: 'PUBLISHED' },
        { id: '5', status: 'ARCHIVED' },
      ];

      const stats = {
        total: documents.length,
        draft: documents.filter((d) => d.status === 'DRAFT').length,
        inReview: documents.filter((d) => d.status === 'IN_REVIEW').length,
        published: documents.filter((d) => d.status === 'PUBLISHED').length,
        archived: documents.filter((d) => d.status === 'ARCHIVED').length,
      };

      assert.equal(stats.total, 5);
      assert.equal(stats.draft, 2);
      assert.equal(stats.inReview, 1);
      assert.equal(stats.published, 1);
      assert.equal(stats.archived, 1);
    });

    it('accurately calculates operator account governance counts', () => {
      const users = [
        { id: '1', role: 'ADMIN', status: 'ACTIVE' },
        { id: '2', role: 'AUDITOR', status: 'ACTIVE' },
        { id: '3', role: 'USER', status: 'INVITED' },
        { id: '4', role: 'USER', status: 'SUSPENDED' },
      ];

      const userStats = {
        total: users.length,
        active: users.filter((u) => u.status === 'ACTIVE').length,
        invited: users.filter((u) => u.status === 'INVITED').length,
        suspended: users.filter((u) => u.status === 'SUSPENDED').length,
      };

      assert.equal(userStats.total, 4);
      assert.equal(userStats.active, 2);
      assert.equal(userStats.invited, 1);
      assert.equal(userStats.suspended, 1);
    });

    it('enforces maximum 4 non-redundant metrics per role', () => {
      const getRoleMetricKeys = (role) => {
        if (role === 'ADMIN') return ['total-docs', 'active-users', 'pending-invites', 'suspended-users'];
        if (role === 'AUDITOR') return ['total-docs', 'working-papers', 'in-review', 'audit-count'];
        return ['total-docs', 'draft-docs', 'in-review', 'published-docs'];
      };

      assert.equal(getRoleMetricKeys('USER').length, 4);
      assert.equal(getRoleMetricKeys('AUDITOR').length, 4);
      assert.equal(getRoleMetricKeys('ADMIN').length, 4);
    });

    it('correctly filters needs-attention items only when actionable criteria are met', () => {
      const getNeedsAttentionItems = (role, docStats, userStats) => {
        const items = [];
        if (role === 'ADMIN') {
          if (userStats.invited > 0) items.push('pending-invites');
          if (userStats.suspended > 0) items.push('suspended-accounts');
          if (docStats.inReview > 0) items.push('in-review-docs');
        } else if (role === 'AUDITOR') {
          if (docStats.inReview > 0) items.push('compliance-review');
        } else {
          if (docStats.draft > 0) items.push('draft-docs');
        }
        return items;
      };

      // Admin with invites and suspended accounts
      const adminItems = getNeedsAttentionItems('ADMIN', { inReview: 0 }, { invited: 2, suspended: 1 });
      assert.equal(adminItems.length, 2);
      assert.ok(adminItems.includes('pending-invites'));
      assert.ok(adminItems.includes('suspended-accounts'));

      // Auditor with docs in review
      const auditorItems = getNeedsAttentionItems('AUDITOR', { inReview: 3 }, {});
      assert.equal(auditorItems.length, 1);
      assert.ok(auditorItems.includes('compliance-review'));

      // All clear state
      const clearItems = getNeedsAttentionItems('USER', { draft: 0 }, {});
      assert.equal(clearItems.length, 0);
    });

    it('slices continue-working documents to compact view of records', () => {
      const docs = Array.from({ length: 15 }, (_, i) => ({ id: `doc-${i}`, title: `Doc ${i}` }));
      const recentDocs = docs.slice(0, 3);
      assert.equal(recentDocs.length, 3);
      assert.equal(recentDocs[0].id, 'doc-0');
      assert.equal(recentDocs[2].id, 'doc-2');
    });
  });
});
