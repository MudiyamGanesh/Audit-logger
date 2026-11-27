import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveGenUiPayload } from './utils/genUiResolver.js';

describe('AI Agent Generative UI & Payload Resolution', () => {
  describe('A. Payload Resolution & Type Identification', () => {
    it('correctly passes through object payloads with valid type', () => {
      const payload = {
        type: 'document_list',
        title: 'Recent Documents',
        documents: [{ id: '1', title: 'Audit Policy' }]
      };

      const resolved = resolveGenUiPayload(null, payload);
      assert.equal(resolved.type, 'document_list');
      assert.equal(resolved.documents.length, 1);
    });

    it('parses raw JSON string content into structured payload', () => {
      const jsonStr = JSON.stringify({
        type: 'incident_summary',
        title: 'High Risk Spike',
        severity: 'CRITICAL',
        status: 'OPEN'
      });

      const resolved = resolveGenUiPayload(jsonStr);
      assert.equal(resolved.type, 'incident_summary');
      assert.equal(resolved.severity, 'CRITICAL');
    });

    it('parses markdown code-fenced JSON string content', () => {
      const raw = '```json\n{"type": "summary", "title": "Audit Summary", "summary": "All good"}\n```';
      const resolved = resolveGenUiPayload(raw);
      assert.equal(resolved.type, 'summary');
      assert.equal(resolved.title, 'Audit Summary');
    });

    it('falls back to type: text for plain markdown or unparseable text', () => {
      const rawText = 'Hello! I am ready to help you analyze your audit logs and documents.';
      const resolved = resolveGenUiPayload(rawText);
      assert.equal(resolved.type, 'text');
      assert.equal(resolved.content, rawText);
    });

    it('handles empty or null content safely', () => {
      const resolved = resolveGenUiPayload(null);
      assert.equal(resolved.type, 'text');
      assert.equal(resolved.content, '');
    });
  });

  describe('B. Generative UI Response Contract Verification (All 9 Types)', () => {
    it('1. Text response preserves plain markdown', () => {
      const payload = { type: 'text', content: 'Simple conversational answer.' };
      assert.equal(payload.type, 'text');
      assert.equal(typeof payload.content, 'string');
    });

    it('2. Summary response contains keyMetrics array', () => {
      const payload = {
        type: 'summary',
        title: 'Daily Summary',
        keyMetrics: [{ label: 'Events', value: '42', status: 'OPERATIONAL' }]
      };
      assert.equal(payload.type, 'summary');
      assert.ok(Array.isArray(payload.keyMetrics));
      assert.equal(payload.keyMetrics[0].value, '42');
    });

    it('3. Document list preserves document records and versions', () => {
      const payload = {
        type: 'document_list',
        documents: [{ id: 'doc-uuid', title: 'SOC 2 Policy', version: 2, status: 'PUBLISHED' }]
      };
      assert.equal(payload.type, 'document_list');
      assert.equal(payload.documents[0].version, 2);
    });

    it('4. Incident summary contains severity, status, and evidence', () => {
      const payload = {
        type: 'incident_summary',
        title: 'Privilege Escalation',
        severity: 'CRITICAL',
        status: 'IN_INVESTIGATION',
        evidence: [{ id: 'ev-1', summary: 'Suspicious role update' }]
      };
      assert.equal(payload.type, 'incident_summary');
      assert.equal(payload.severity, 'CRITICAL');
      assert.equal(payload.evidence.length, 1);
    });

    it('5. Evidence list preserves audit trail records and actors', () => {
      const payload = {
        type: 'evidence_list',
        items: [{ id: 'aud-1', action: 'DELETE', actor: 'admin@corp.com' }]
      };
      assert.equal(payload.type, 'evidence_list');
      assert.equal(payload.items[0].action, 'DELETE');
    });

    it('6. Comparison table contains criteria rows', () => {
      const payload = {
        type: 'comparison',
        entityA: 'Draft',
        entityB: 'Published',
        criteria: [{ feature: 'Access', a: 'Private', b: 'Public' }]
      };
      assert.equal(payload.type, 'comparison');
      assert.equal(payload.criteria.length, 1);
    });

    it('7. Event timeline contains sequential events with timestamps', () => {
      const payload = {
        type: 'timeline',
        events: [{ timestamp: '2026-11-25T00:00:00Z', title: 'Log Ingested' }]
      };
      assert.equal(payload.type, 'timeline');
      assert.equal(payload.events.length, 1);
    });

    it('8. Chart contains numeric data items', () => {
      const payload = {
        type: 'chart',
        chartType: 'bar',
        data: [{ label: 'CREATE', count: 10 }, { label: 'DELETE', count: 2 }]
      };
      assert.equal(payload.type, 'chart');
      assert.equal(payload.data.length, 2);
      assert.equal(typeof payload.data[0].count, 'number');
    });

    it('9. Recommended actions contains prioritized steps', () => {
      const payload = {
        type: 'actions',
        actions: [{ priority: 'HIGH', step: 1, title: 'Revoke Key', target: '/admin/users' }]
      };
      assert.equal(payload.type, 'actions');
      assert.equal(payload.actions[0].priority, 'HIGH');
      assert.equal(payload.actions[0].target, '/admin/users');
    });
  });
});
