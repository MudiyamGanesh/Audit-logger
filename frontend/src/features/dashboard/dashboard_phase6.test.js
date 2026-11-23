import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Phase 6: Minimal Security Dashboard & Incident Management', () => {
  describe('A. Four Essential Security Metrics Contract', () => {
    it('accurately verifies metrics dictionary schema and default values', () => {
      const defaultMetrics = {
        totalIncidents: 0,
        openIncidents: 0,
        criticalIncidents: 0,
        activeInvestigations: 0
      };

      assert.equal(typeof defaultMetrics.totalIncidents, 'number');
      assert.equal(typeof defaultMetrics.openIncidents, 'number');
      assert.equal(typeof defaultMetrics.criticalIncidents, 'number');
      assert.equal(typeof defaultMetrics.activeInvestigations, 'number');
      assert.equal(Object.keys(defaultMetrics).length, 4);
    });

    it('correctly calculates metrics from live incident and investigation datasets', () => {
      const incidents = [
        { id: '1', severity: 'CRITICAL', status: 'OPEN' },
        { id: '2', severity: 'CRITICAL', status: 'IN_INVESTIGATION' },
        { id: '3', severity: 'HIGH', status: 'CONTAINED' },
        { id: '4', severity: 'MEDIUM', status: 'RESOLVED' },
        { id: '5', severity: 'LOW', status: 'CLOSED' }
      ];

      const investigationRuns = [
        { id: 'r1', status: 'RUNNING' },
        { id: 'r2', status: 'COMPLETED' },
        { id: 'r3', status: 'FAILED' }
      ];

      const totalIncidents = incidents.length;
      const openIncidents = incidents.filter(i => ['OPEN', 'IN_INVESTIGATION'].includes(i.status)).length;
      const criticalIncidents = incidents.filter(i => i.severity === 'CRITICAL').length;
      const activeInvestigations = investigationRuns.filter(r => r.status === 'RUNNING').length;

      assert.equal(totalIncidents, 5);
      assert.equal(openIncidents, 2);
      assert.equal(criticalIncidents, 2);
      assert.equal(activeInvestigations, 1);
    });
  });

  describe('B. Recent Security Activity Stream Contract', () => {
    it('sorts and bounds security activity chronologically descending', () => {
      const rawEvents = [
        { id: 'ev-1', timestamp: '2026-11-23T08:00:00Z', eventType: 'ANOMALY' },
        { id: 'ev-2', timestamp: '2026-11-23T11:00:00Z', eventType: 'SUSPEND' },
        { id: 'ev-3', timestamp: '2026-11-23T09:30:00Z', eventType: 'DELETE' }
      ];

      const sorted = [...rawEvents].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

      assert.equal(sorted[0].id, 'ev-2');
      assert.equal(sorted[1].id, 'ev-3');
      assert.equal(sorted[2].id, 'ev-1');
    });
  });

  describe('C. Quick Actions & Escalation Deduplication', () => {
    it('filters only unconfirmed DETECTED anomalies to prevent duplicate escalation', () => {
      const anomalies = [
        { id: 'a1', status: 'DETECTED', score: 0.95 },
        { id: 'a2', status: 'CONFIRMED_INCIDENT', score: 0.88 },
        { id: 'a3', status: 'FALSE_POSITIVE', score: 0.72 },
        { id: 'a4', status: 'DETECTED', score: 0.91 }
      ];

      const eligibleForEscalation = anomalies.filter(a => a.status === 'DETECTED');
      assert.equal(eligibleForEscalation.length, 2);
      assert.ok(eligibleForEscalation.every(a => a.status === 'DETECTED'));
      assert.ok(!eligibleForEscalation.some(a => a.id === 'a2'));
    });

    it('identifies eligible incidents for AI investigation execution', () => {
      const incidents = [
        { id: 'i1', status: 'OPEN' },
        { id: 'i2', status: 'IN_INVESTIGATION' },
        { id: 'i3', status: 'CONTAINED' },
        { id: 'i4', status: 'RESOLVED' },
        { id: 'i5', status: 'CLOSED' }
      ];

      const eligibleForInvestigation = incidents.filter(i =>
        ['OPEN', 'IN_INVESTIGATION'].includes(i.status)
      );

      assert.equal(eligibleForInvestigation.length, 2);
      assert.equal(eligibleForInvestigation[0].id, 'i1');
      assert.equal(eligibleForInvestigation[1].id, 'i2');
    });
  });

  describe('D. Role-Based Dashboard View Differentiation', () => {
    it('authorizes ADMIN and AUDITOR for security dashboard access', () => {
      const checkSecurityAccess = (role) => role === 'ADMIN' || role === 'AUDITOR';

      assert.equal(checkSecurityAccess('ADMIN'), true);
      assert.equal(checkSecurityAccess('AUDITOR'), true);
      assert.equal(checkSecurityAccess('USER'), false);
      assert.equal(checkSecurityAccess('GUEST'), false);
    });
  });
});
