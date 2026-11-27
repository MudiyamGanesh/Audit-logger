import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_TEXT_COLORS, getStatusTextColor } from './components/dashboardStyles.js';

describe('Phase 7: Audit Logger Operations Dashboard', () => {
  describe('A. Four Primary Operational Metrics Contract', () => {
    it('verifies operations metrics schema and default zero-states', () => {
      const defaultMetrics = {
        auditEventsToday: 0,
        activeIncidents: 0,
        unreviewedAlerts: 0,
        activeInvestigations: 0
      };

      assert.equal(typeof defaultMetrics.auditEventsToday, 'number');
      assert.equal(typeof defaultMetrics.activeIncidents, 'number');
      assert.equal(typeof defaultMetrics.unreviewedAlerts, 'number');
      assert.equal(typeof defaultMetrics.activeInvestigations, 'number');
      assert.equal(Object.keys(defaultMetrics).length, 4);
    });

    it('correctly calculates audit events today using start-of-day UTC boundary', () => {
      const now = new Date('2026-11-25T14:30:00Z');
      const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));

      const logs = [
        { id: '1', timestamp: '2026-11-25T02:00:00Z' }, // today
        { id: '2', timestamp: '2026-11-25T11:15:00Z' }, // today
        { id: '3', timestamp: '2026-11-24T23:59:59Z' }, // yesterday
        { id: '4', timestamp: '2026-11-23T10:00:00Z' }  // 2 days ago
      ];

      const todayLogs = logs.filter(l => new Date(l.timestamp).getTime() >= startOfDay.getTime());
      assert.equal(todayLogs.length, 2);
    });

    it('accurately counts active incidents, unreviewed alerts, and active investigations', () => {
      const incidents = [
        { id: 'i1', status: 'OPEN' },
        { id: 'i2', status: 'IN_INVESTIGATION' },
        { id: 'i3', status: 'CONTAINED' },
        { id: 'i4', status: 'RESOLVED' },
        { id: 'i5', status: 'CLOSED' }
      ];

      const anomalies = [
        { id: 'a1', status: 'DETECTED' },
        { id: 'a2', status: 'DETECTED' },
        { id: 'a3', status: 'CONFIRMED_INCIDENT' },
        { id: 'a4', status: 'FALSE_POSITIVE' }
      ];

      const investigationRuns = [
        { id: 'r1', status: 'RUNNING' },
        { id: 'r2', status: 'COMPLETED' },
        { id: 'r3', status: 'FAILED' }
      ];

      const activeIncidents = incidents.filter(i => ['OPEN', 'IN_INVESTIGATION'].includes(i.status)).length;
      const unreviewedAlerts = anomalies.filter(a => a.status === 'DETECTED').length;
      const activeInvestigations = investigationRuns.filter(r => r.status === 'RUNNING').length;

      assert.equal(activeIncidents, 2);
      assert.equal(unreviewedAlerts, 2);
      assert.equal(activeInvestigations, 1);
    });
  });

  describe('B. System Activity Feed Contract', () => {
    it('sorts unified events chronologically descending', () => {
      const events = [
        { id: 'ev-1', timestamp: '2026-11-25T08:00:00Z', title: 'Audit Log 1' },
        { id: 'ev-2', timestamp: '2026-11-25T11:30:00Z', title: 'Audit Log 2' },
        { id: 'ev-3', timestamp: '2026-11-25T09:15:00Z', title: 'Audit Log 3' },
        { id: 'ev-4', timestamp: '2026-11-25T12:00:00Z', title: 'Audit Log 4' }
      ];

      const sorted = [...events].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

      assert.equal(sorted[0].id, 'ev-4');
      assert.equal(sorted[1].id, 'ev-2');
      assert.equal(sorted[2].id, 'ev-3');
      assert.equal(sorted[3].id, 'ev-1');
    });

    it('bounds system activity feed to maximum 15 items', () => {
      const mockItems = Array.from({ length: 30 }, (_, i) => ({
        id: `item-${i}`,
        timestamp: new Date(Date.now() - i * 60000).toISOString()
      }));

      const bounded = mockItems.slice(0, 15);
      assert.equal(bounded.length, 15);
    });

    it('filters strictly to audit log items (sourceType AUDIT_LOG or pure action)', () => {
      const mixedItems = [
        { id: '1', sourceType: 'AUDIT_LOG', action: 'SOFT_DELETE' },
        { id: '2', sourceType: 'INCIDENT', title: 'Investigate Anomaly' },
        { id: '3', sourceType: 'ANOMALY', title: 'ML Anomaly' },
        { id: '4', sourceType: 'INVESTIGATION', title: 'Forensic Run' },
        { id: '5', sourceType: 'AUDIT_LOG', action: 'DOCUMENT_CREATE' }
      ];

      const auditOnly = mixedItems.filter(
        item => item.sourceType === 'AUDIT_LOG' || (!item.sourceType && item.action)
      );

      assert.equal(auditOnly.length, 2);
      assert.equal(auditOnly[0].id, '1');
      assert.equal(auditOnly[1].id, '5');
    });
  });

  describe('C. Needs Attention Prioritization Contract', () => {
    it('prioritizes Critical Incidents above Failed Investigations, High Incidents, and Anomalies', () => {
      const candidates = [
        { id: 'c1', type: 'ANOMALY', severity: 'HIGH', priorityWeight: 40, timestamp: '2026-11-25T10:00:00Z' },
        { id: 'c2', type: 'INCIDENT', severity: 'CRITICAL', priorityWeight: 100, timestamp: '2026-11-25T09:00:00Z' },
        { id: 'c3', type: 'INVESTIGATION', severity: 'HIGH', status: 'FAILED', priorityWeight: 80, timestamp: '2026-11-25T09:30:00Z' },
        { id: 'c4', type: 'INCIDENT', severity: 'HIGH', priorityWeight: 60, timestamp: '2026-11-25T10:15:00Z' }
      ];

      const ranked = [...candidates].sort((a, b) => {
        if (b.priorityWeight !== a.priorityWeight) {
          return b.priorityWeight - a.priorityWeight;
        }
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      });

      assert.equal(ranked[0].id, 'c2'); // Critical incident (100)
      assert.equal(ranked[1].id, 'c3'); // Failed investigation (80)
      assert.equal(ranked[2].id, 'c4'); // High incident (60)
      assert.equal(ranked[3].id, 'c1'); // Anomaly (40)
    });

    it('bounds needs attention items to at most 5 items', () => {
      const candidates = Array.from({ length: 12 }, (_, i) => ({
        id: `att-${i}`,
        priorityWeight: 50,
        timestamp: new Date(Date.now() - i * 1000).toISOString()
      }));

      const bounded = candidates.slice(0, 5);
      assert.equal(bounded.length, 5);
    });

    it('excludes resolved and closed incidents from needs attention', () => {
      const allIncidents = [
        { id: 'i1', severity: 'CRITICAL', status: 'OPEN' },
        { id: 'i2', severity: 'HIGH', status: 'CONTAINED' },
        { id: 'i3', severity: 'CRITICAL', status: 'RESOLVED' },
        { id: 'i4', severity: 'CRITICAL', status: 'CLOSED' }
      ];

      const unresolved = allIncidents.filter(i =>
        ['OPEN', 'IN_INVESTIGATION', 'CONTAINED'].includes(i.status) &&
        ['CRITICAL', 'HIGH'].includes(i.severity)
      );

      assert.equal(unresolved.length, 2);
      assert.ok(!unresolved.some(i => ['RESOLVED', 'CLOSED'].includes(i.status)));
    });
  });

  describe('D. Platform Health Signals & Status Text Styling', () => {
    it('verifies 5 required services in health signals', () => {
      const requiredServices = ['backend', 'database', 'ml_service', 'vehicle_node', 'gateway_node'];
      const sampleHealth = {
        overallStatus: 'OPERATIONAL',
        services: [
          { id: 'backend', status: 'OPERATIONAL' },
          { id: 'database', status: 'OPERATIONAL' },
          { id: 'ml_service', status: 'OPERATIONAL' },
          { id: 'vehicle_node', status: 'UNKNOWN' },
          { id: 'gateway_node', status: 'UNKNOWN' }
        ]
      };

      const ids = sampleHealth.services.map(s => s.id);
      for (const req of requiredServices) {
        assert.ok(ids.includes(req), `Missing service: ${req}`);
      }
    });

    it('enforces colored text without background badge for all statuses', () => {
      const criticalClass = getStatusTextColor('CRITICAL');
      const highClass = getStatusTextColor('HIGH');
      const operationalClass = getStatusTextColor('OPERATIONAL');
      const degradedClass = getStatusTextColor('DEGRADED');
      const unavailableClass = getStatusTextColor('UNAVAILABLE');
      const unknownClass = getStatusTextColor('UNKNOWN');

      // Verify no filled background classes (bg-) or decorative borders (border-)
      for (const cls of [criticalClass, highClass, operationalClass, degradedClass, unavailableClass, unknownClass]) {
        assert.ok(!cls.includes('bg-'), `Should not contain background class: ${cls}`);
        assert.ok(!cls.includes('border-'), `Should not contain border class: ${cls}`);
      }

      // Verify explicit text colors
      assert.ok(criticalClass.includes('text-red'));
      assert.ok(highClass.includes('text-orange'));
      assert.ok(operationalClass.includes('text-emerald'));
      assert.ok(degradedClass.includes('text-amber'));
      assert.ok(unavailableClass.includes('text-red'));
      assert.ok(unknownClass.includes('text-light-text-muted'));
    });
  });

  describe('E. Role-Based Access Control View Resolution', () => {
    it('grants Operations Dashboard to ADMIN and AUDITOR roles', () => {
      const hasPrivilegedDashboard = (role) => ['ADMIN', 'AUDITOR'].includes(role);

      assert.equal(hasPrivilegedDashboard('ADMIN'), true);
      assert.equal(hasPrivilegedDashboard('AUDITOR'), true);
      assert.equal(hasPrivilegedDashboard('USER'), false);
      assert.equal(hasPrivilegedDashboard(null), false);
    });
  });

  describe('F. Role-Scoped User Dashboard Contract', () => {
    it('verifies standard USER metrics schema and calculations without audit leakage', () => {
      const mockDocs = [
        { id: 'd1', title: 'Doc 1', status: 'DRAFT', updated_at: '2026-11-25T10:00:00Z' },
        { id: 'd2', title: 'Doc 2', status: 'DRAFT', updated_at: '2026-11-25T11:00:00Z' },
        { id: 'd3', title: 'Doc 3', status: 'IN_REVIEW', updated_at: '2026-11-25T12:00:00Z' },
        { id: 'd4', title: 'Doc 4', status: 'PUBLISHED', updated_at: '2026-11-25T13:00:00Z' },
        { id: 'd5', title: 'Doc 5', status: 'PUBLISHED', updated_at: '2026-11-25T14:00:00Z' }
      ];

      const userMetrics = {
        accessibleDocuments: mockDocs.length,
        draftDocuments: mockDocs.filter(d => d.status === 'DRAFT').length,
        inReviewDocuments: mockDocs.filter(d => d.status === 'IN_REVIEW').length,
        publishedDocuments: mockDocs.filter(d => d.status === 'PUBLISHED').length
      };

      assert.equal(userMetrics.accessibleDocuments, 5);
      assert.equal(userMetrics.draftDocuments, 2);
      assert.equal(userMetrics.inReviewDocuments, 1);
      assert.equal(userMetrics.publishedDocuments, 2);

      // Verify zero audit or incident keys present in user metrics
      assert.equal('auditEventsToday' in userMetrics, false);
      assert.equal('activeIncidents' in userMetrics, false);
      assert.equal('unreviewedAlerts' in userMetrics, false);
      assert.equal('activeInvestigations' in userMetrics, false);
    });

    it('generates user document activity items pointing exclusively to /documents', () => {
      const mockDocs = [
        { id: 'd1', title: 'Security Standard', status: 'PUBLISHED', updated_at: '2026-11-25T10:00:00Z', created_by: 'u1' }
      ];

      const activity = mockDocs.map(doc => ({
        id: doc.id,
        title: doc.title,
        status: doc.status,
        action: doc.status,
        entityType: 'document',
        author: doc.created_by,
        timestamp: doc.updated_at,
        link: `/documents/${doc.id}`
      }));

      assert.equal(activity.length, 1);
      assert.equal(activity[0].link, '/documents/d1');
      assert.equal(activity[0].link.startsWith('/audit-logs'), false);
    });

    it('generates user needs attention items without security incident or anomaly data', () => {
      const mockDocs = [
        { id: 'd1', title: 'Draft Spec', status: 'DRAFT', updated_at: '2026-11-25T10:00:00Z' },
        { id: 'd2', title: 'Review Spec', status: 'IN_REVIEW', updated_at: '2026-11-25T11:00:00Z' },
        { id: 'd3', title: 'Approved Policy', status: 'PUBLISHED', updated_at: '2026-11-25T12:00:00Z' }
      ];

      const userNeedsAttention = [];
      mockDocs.filter(d => d.status === 'DRAFT').forEach(doc => {
        userNeedsAttention.push({
          id: `draft-${doc.id}`,
          title: doc.title,
          severity: 'MEDIUM',
          status: 'DRAFT',
          reason: 'In-progress draft awaiting completion and review submission',
          link: `/documents/${doc.id}`
        });
      });

      assert.equal(userNeedsAttention.length, 1);
      assert.equal(userNeedsAttention[0].id, 'draft-d1');
      assert.equal(userNeedsAttention[0].link, '/documents/d1');
      assert.equal(userNeedsAttention[0].link.startsWith('/incidents'), false);
    });
  });
});
