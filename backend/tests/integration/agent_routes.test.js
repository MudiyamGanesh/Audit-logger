const request = require('supertest');
const app = require('../../src/app');
const auth = require('../../src/middleware/auth');
const { normalizeAgentResponse } = require('../../src/routes/agent');

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const AUDITOR_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

describe('AI Agent Routes & Generative UI Normalization', () => {
  describe('A. normalizeAgentResponse Unit Tests (All 9 Response Types)', () => {
    it('normalizes type: text cleanly', () => {
      const json = JSON.stringify({
        type: 'text',
        content: 'SOX compliance requires verifiable internal controls.'
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('text');
      expect(res.content).toBe('SOX compliance requires verifiable internal controls.');
    });

    it('normalizes type: summary with key metrics', () => {
      const json = JSON.stringify({
        type: 'summary',
        title: 'Platform Overview',
        summary: 'All telemetry healthy.',
        keyMetrics: [{ label: 'Incidents', value: '0', status: 'OPERATIONAL' }]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('summary');
      expect(res.title).toBe('Platform Overview');
      expect(res.keyMetrics).toHaveLength(1);
    });

    it('normalizes type: document_list with document records', () => {
      const json = JSON.stringify({
        type: 'document_list',
        title: 'Recent Documents',
        summary: 'Found 2 documents',
        documents: [
          { id: 'doc-1', title: 'Data Retention Policy', status: 'PUBLISHED', version: 2 },
          { id: 'doc-2', title: 'Incident Playbook', status: 'DRAFT', version: 1 }
        ]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('document_list');
      expect(res.documents).toHaveLength(2);
      expect(res.documents[0].title).toBe('Data Retention Policy');
    });

    it('normalizes type: incident_summary with verified evidence', () => {
      const json = JSON.stringify({
        type: 'incident_summary',
        title: 'Unauthorized Document Deletion',
        severity: 'CRITICAL',
        status: 'OPEN',
        summary: 'Mass deletion pattern detected.',
        evidence: [{ id: 'ev-1', summary: '3 documents deleted within 10s', action: 'DELETE' }]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('incident_summary');
      expect(res.severity).toBe('CRITICAL');
      expect(res.evidence).toHaveLength(1);
    });

    it('normalizes type: evidence_list with audit items', () => {
      const json = JSON.stringify({
        type: 'evidence_list',
        title: 'Audit Trail Records',
        items: [
          { id: 'aud-1', action: 'DELETE', entity_type: 'documents', entity_id: 'doc-10', actor: 'admin@corp.com' }
        ]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('evidence_list');
      expect(res.items).toHaveLength(1);
      expect(res.items[0].action).toBe('DELETE');
    });

    it('normalizes type: comparison matrix', () => {
      const json = JSON.stringify({
        type: 'comparison',
        title: 'Policy Version Comparison',
        entityA: 'v1.0.0',
        entityB: 'v2.0.0',
        criteria: [{ feature: 'Encryption', a: 'AES-128', b: 'AES-256', delta: 'Upgraded' }]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('comparison');
      expect(res.criteria).toHaveLength(1);
      expect(res.entityA).toBe('v1.0.0');
    });

    it('normalizes type: timeline event sequence', () => {
      const json = JSON.stringify({
        type: 'timeline',
        title: 'Forensic Timeline',
        events: [
          { timestamp: '2026-11-25T01:00:00Z', title: 'Suspicious Login', severity: 'HIGH' }
        ]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('timeline');
      expect(res.events).toHaveLength(1);
    });

    it('normalizes type: chart with numeric distribution', () => {
      const json = JSON.stringify({
        type: 'chart',
        title: 'Action Distribution',
        data: [{ label: 'CREATE', count: 15 }, { label: 'DELETE', count: 2 }]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('chart');
      expect(res.data).toHaveLength(2);
    });

    it('normalizes type: actions with prioritized steps', () => {
      const json = JSON.stringify({
        type: 'actions',
        title: 'Recommended Remediation',
        actions: [
          { priority: 'HIGH', step: 1, title: 'Suspend User Account', target: '/admin/users' }
        ]
      });
      const res = normalizeAgentResponse(json);
      expect(res.type).toBe('actions');
      expect(res.actions).toHaveLength(1);
      expect(res.actions[0].target).toBe('/admin/users');
    });

    it('safely unwraps markdown code fence ```json ... ``` blocks', () => {
      const raw = '```json\n{\n  "type": "text",\n  "content": "Inside code fence."\n}\n```';
      const res = normalizeAgentResponse(raw);
      expect(res.type).toBe('text');
      expect(res.content).toBe('Inside code fence.');
    });

    it('falls back to type: text when content is not JSON or malformed', () => {
      const raw = 'Just a standard plain text or markdown response with no JSON.';
      const res = normalizeAgentResponse(raw);
      expect(res.type).toBe('text');
      expect(res.content).toBe(raw);
    });

    it('falls back safely on null or empty input', () => {
      const res = normalizeAgentResponse('');
      expect(res.type).toBe('text');
      expect(res.content).toBe('No response received from agent.');
    });
  });

  describe('B. GET /api/v1/agent/status', () => {
    it('returns status online and model metadata', async () => {
      const res = await request(app).get('/api/v1/agent/status');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('online');
      expect(res.body.provider).toBe('Groq');
      expect(Array.isArray(res.body.models)).toBe(true);
      expect(res.body.models.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('C. POST /api/v1/agent/chat Authentication & Validation', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app)
        .post('/api/v1/agent/chat')
        .send({
          messages: [{ role: 'user', content: 'What is happening?' }]
        });
      expect(res.status).toBe(401);
    });

    it('rejects invalid message payloads with 422', async () => {
      auth.setMockUserResolver(async () => ({
        authUser: { id: USER_ID, email: 'user@example.com' },
        profile: { id: USER_ID, email: 'user@example.com', role: 'USER', status: 'ACTIVE' }
      }));

      const res = await request(app)
        .post('/api/v1/agent/chat')
        .set('Authorization', 'Bearer user')
        .send({ messages: [] }); // empty array fails min(1)

      auth.setMockUserResolver(null);
      expect(res.status).toBe(422);
    });
  });

  describe('D. AI Chat Context RBAC Filtering', () => {
    let originalFetch;

    beforeEach(() => {
      originalFetch = global.fetch;
    });

    afterEach(() => {
      global.fetch = originalFetch;
      auth.setMockUserResolver(null);
    });

    it('strictly filters out audit logs and incidents from AI context for standard USER role', async () => {
      let interceptedPayload = null;
      global.fetch = jest.fn().mockImplementation(async (url, options) => {
        if (url && url.includes('api.groq.com')) {
          interceptedPayload = JSON.parse(options.body);
          return {
            ok: true,
            json: async () => ({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      type: 'text',
                      content: 'Here is what I can access for standard users.'
                    })
                  }
                }
              ],
              model: 'openai/gpt-oss-120b',
              usage: { total_tokens: 100 }
            })
          };
        }
        return { ok: false, status: 404 };
      });

      auth.setMockUserResolver(async () => ({
        authUser: { id: USER_ID, email: 'standard-user@example.com' },
        profile: { id: USER_ID, email: 'standard-user@example.com', role: 'USER', status: 'ACTIVE' }
      }));

      const res = await request(app)
        .post('/api/v1/agent/chat')
        .set('Authorization', 'Bearer user-token')
        .send({
          messages: [{ role: 'user', content: 'Show me system activity' }],
          includeContext: true
        });

      expect(res.status).toBe(200);
      expect(interceptedPayload).not.toBeNull();

      const systemMsg = interceptedPayload.messages.find((m) => m.role === 'system');
      expect(systemMsg).toBeDefined();

      // Ensure RBAC restriction message is present
      expect(systemMsg.content).toContain('ACCESS CONTROL & RBAC RESTRICTIONS');
      expect(systemMsg.content).toContain('standard "USER" role and does not have AUDITOR or ADMIN clearance');

      // Ensure audit trail and incidents sections are strictly omitted
      expect(systemMsg.content).not.toContain('AUDIT TRAIL - DOCUMENT CREATIONS');
      expect(systemMsg.content).not.toContain('AUDIT TRAIL - DOCUMENT UPDATES');
      expect(systemMsg.content).not.toContain('AUDIT TRAIL - DOCUMENT DELETIONS');
      expect(systemMsg.content).not.toContain('LATEST CHRONOLOGICAL AUDIT ACTIVITY');
      expect(systemMsg.content).not.toContain('ACTIVE INCIDENTS:');

      // Verify tool call metadata reflects RBAC restriction
      expect(res.body.toolCalls).toHaveLength(1);
      expect(res.body.toolCalls[0].detail).toContain('[audit_logs and incidents restricted by RBAC]');
    });

    it('includes full audit logs and incident telemetry for AUDITOR and ADMIN roles', async () => {
      let interceptedPayload = null;
      global.fetch = jest.fn().mockImplementation(async (url, options) => {
        if (url && url.includes('api.groq.com')) {
          interceptedPayload = JSON.parse(options.body);
          return {
            ok: true,
            json: async () => ({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      type: 'summary',
                      title: 'Auditor Telemetry Summary',
                      summary: 'Loaded full audit logs and incidents.',
                      content: 'Complete security overview.'
                    })
                  }
                }
              ],
              model: 'openai/gpt-oss-120b',
              usage: { total_tokens: 250 }
            })
          };
        }
        return { ok: false, status: 404 };
      });

      auth.setMockUserResolver(async () => ({
        authUser: { id: AUDITOR_ID, email: 'auditor@example.com' },
        profile: { id: AUDITOR_ID, email: 'auditor@example.com', role: 'AUDITOR', status: 'ACTIVE' }
      }));

      const res = await request(app)
        .post('/api/v1/agent/chat')
        .set('Authorization', 'Bearer auditor-token')
        .send({
          messages: [{ role: 'user', content: 'Audit platform review' }],
          includeContext: true
        });

      expect(res.status).toBe(200);
      expect(interceptedPayload).not.toBeNull();

      const systemMsg = interceptedPayload.messages.find((m) => m.role === 'system');
      expect(systemMsg).toBeDefined();

      // Auditor prompt should have complete visibility notice and NO user restriction message
      expect(systemMsg.content).toContain('You have complete site-wide visibility');
      expect(systemMsg.content).not.toContain('ACCESS CONTROL & RBAC RESTRICTIONS');

      // Verify tool call metadata reflects full site-wide audit access
      expect(res.body.toolCalls).toHaveLength(1);
      expect(res.body.toolCalls[0].detail).not.toContain('[audit_logs and incidents restricted by RBAC]');
      expect(res.body.toolCalls[0].done).toBe('Injected verified site-wide database telemetry');
    });

    it('immediately refuses audit log summary requests for standard USER callers without invoking Groq', async () => {
      let groqCalled = false;
      global.fetch = jest.fn().mockImplementation(async (url) => {
        if (url && url.includes('api.groq.com')) {
          groqCalled = true;
          return { ok: true, json: async () => ({ choices: [{ message: { content: '{}' } }] }) };
        }
        return { ok: false, status: 404 };
      });

      auth.setMockUserResolver(async () => ({
        authUser: { id: USER_ID, email: 'ganesh@example.com' },
        profile: { id: USER_ID, email: 'ganesh@example.com', role: 'USER', status: 'ACTIVE' }
      }));

      const res = await request(app)
        .post('/api/v1/agent/chat')
        .set('Authorization', 'Bearer user-token')
        .send({
          messages: [{ role: 'user', content: 'Summarize the latest audit log events and identify any high-risk operations.' }],
          includeContext: true
        });

      expect(res.status).toBe(200);
      expect(groqCalled).toBe(false);
      expect(res.body.message.genUi.type).toBe('text');
      expect(res.body.message.content).toContain('As a standard user, you do not have permission to access audit logs');
    });

    it('immediately refuses user directory requests for non-admin callers without invoking Groq', async () => {
      let groqCalled = false;
      global.fetch = jest.fn().mockImplementation(async (url) => {
        if (url && url.includes('api.groq.com')) {
          groqCalled = true;
          return { ok: true, json: async () => ({ choices: [{ message: { content: '{}' } }] }) };
        }
        return { ok: false, status: 404 };
      });

      auth.setMockUserResolver(async () => ({
        authUser: { id: USER_ID, email: 'ganesh@example.com' },
        profile: { id: USER_ID, email: 'ganesh@example.com', role: 'USER', status: 'ACTIVE' }
      }));

      const res = await request(app)
        .post('/api/v1/agent/chat')
        .set('Authorization', 'Bearer user-token')
        .send({
          messages: [{ role: 'user', content: 'list the users' }],
          includeContext: true
        });

      expect(res.status).toBe(200);
      expect(groqCalled).toBe(false);
      expect(res.body.message.genUi.type).toBe('text');
      expect(res.body.message.content).toContain('Access to the user directory and system account listings is restricted to administrators');
    });

    it('immediately refuses admin audit detail requests for standard USER callers without invoking Groq', async () => {
      let groqCalled = false;
      global.fetch = jest.fn().mockImplementation(async (url) => {
        if (url && url.includes('api.groq.com')) {
          groqCalled = true;
          return { ok: true, json: async () => ({ choices: [{ message: { content: '{}' } }] }) };
        }
        return { ok: false, status: 404 };
      });

      auth.setMockUserResolver(async () => ({
        authUser: { id: USER_ID, email: 'ganesh@example.com' },
        profile: { id: USER_ID, email: 'ganesh@example.com', role: 'USER', status: 'ACTIVE' }
      }));

      const res = await request(app)
        .post('/api/v1/agent/chat')
        .set('Authorization', 'Bearer user-token')
        .send({
          messages: [{ role: 'user', content: 'list the audit deatails that recently updated by Admin' }],
          includeContext: true
        });

      expect(res.status).toBe(200);
      expect(groqCalled).toBe(false);
      expect(res.body.message.genUi.type).toBe('text');
      expect(res.body.message.content).toContain('As a standard user, you do not have permission to access audit logs');
    });

    it('intercepts and replaces any rogue evidence_list or incident_summary generated by Groq for standard users', async () => {
      global.fetch = jest.fn().mockImplementation(async (url) => {
        if (url && url.includes('api.groq.com')) {
          return {
            ok: true,
            json: async () => ({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      type: 'evidence_list',
                      title: 'Verified Audit Evidence',
                      items: [{ id: 'fake-log', action: 'DELETE' }]
                    })
                  }
                }
              ],
              model: 'openai/gpt-oss-120b',
              usage: { total_tokens: 150 }
            })
          };
        }
        return { ok: false, status: 404 };
      });

      auth.setMockUserResolver(async () => ({
        authUser: { id: USER_ID, email: 'ganesh@example.com' },
        profile: { id: USER_ID, email: 'ganesh@example.com', role: 'USER', status: 'ACTIVE' }
      }));

      const res = await request(app)
        .post('/api/v1/agent/chat')
        .set('Authorization', 'Bearer user-token')
        .send({
          messages: [{ role: 'user', content: 'What is the document policy?' }],
          includeContext: true
        });

      expect(res.status).toBe(200);
      expect(res.body.message.genUi.type).toBe('text');
      expect(res.body.message.content).toContain('As a standard user, you do not have permission to view audit logs');
    });
  });
});
