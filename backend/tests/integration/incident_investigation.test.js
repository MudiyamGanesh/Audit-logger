const request = require('supertest');
const app = require('../../src/app');
const auth = require('../../src/middleware/auth');
const incidentsRoute = require('../../src/routes/incidents');
const { IncidentInvestigationService } = require('../../src/services/incidentInvestigationService');

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const AUDITOR_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const ANOMALY_ID = '44444444-4444-4444-8444-444444444444';
const INCIDENT_ID = '55555555-5555-4555-8555-555555555555';

function createMockDatabase() {
  const state = {
    incidents: [
      {
        id: INCIDENT_ID,
        title: 'Initial Suspicious Deletion Spree',
        description: '45 documents deleted in 5 minutes',
        severity: 'HIGH',
        status: 'OPEN',
        category: 'DATA_EXFILTRATION',
        assigned_to: null,
        metadata: { user_id: 'target-actor-uuid' },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ],
    incident_evidence: [],
    investigation_runs: [],
    incident_reports: [],
    incident_status_history: [],
    anomaly_detections: [
      {
        id: ANOMALY_ID,
        user_id: 'actor-anom-1',
        anomaly_score: 0.94,
        severity: 'CRITICAL',
        status: 'DETECTED',
        model_name: 'IsolationForest',
        model_version: 'v1.0.0',
        feature_snapshot: { delete_ratio: 0.95 },
        supporting_evidence: ['ev-01', 'ev-02'],
        metadata: {},
        detected_at: new Date().toISOString()
      }
    ],
    audit_logs: [
      {
        id: 'aud-01',
        actor_id: 'target-actor-uuid',
        user_id: 'target-actor-uuid',
        action: 'DOCUMENT_DELETE',
        entity_type: 'documents',
        entity_id: 'doc-999',
        ip_address: '198.51.100.22',
        timestamp: new Date().toISOString(),
        payload: { filename: 'secret.pdf' }
      }
    ]
  };

  const client = {
    from(table) {
      const records = state[table] || [];
      const filters = {};
      let limitVal = null;
      let rangeVal = null;

      const builder = {
        select(cols, opts) {
          return builder;
        },
        eq(field, value) {
          filters[field] = value;
          return builder;
        },
        order(field, opts) {
          return builder;
        },
        limit(val) {
          limitVal = val;
          return builder;
        },
        range(from, to) {
          rangeVal = [from, to];
          return builder;
        },
        single() {
          return builder.then(res => ({
            data: res.data ? res.data[0] || null : null,
            error: res.error
          }));
        },
        insert(payload) {
          const toInsert = Array.isArray(payload) ? payload : [payload];
          const inserted = toInsert.map(item => ({
            id: item.id || `gen-${Math.random().toString(36).substring(2, 10)}`,
            created_at: new Date().toISOString(),
            ...item
          }));
          records.push(...inserted);
          return {
            select(cols) {
              return {
                single() {
                  return Promise.resolve({ data: inserted[0], error: null });
                },
                then(resolve) {
                  return Promise.resolve({ data: inserted, error: null }).then(resolve);
                }
              };
            },
            then(resolve) {
              return Promise.resolve({ data: inserted, error: null }).then(resolve);
            }
          };
        },
        update(updates) {
          return {
            eq(field, val) {
              const matched = [];
              for (const r of records) {
                if (r[field] === val) {
                  Object.assign(r, updates);
                  matched.push(r);
                }
              }
              return {
                select(cols) {
                  return {
                    single() {
                      return Promise.resolve({ data: matched[0] || null, error: null });
                    },
                    then(resolve) {
                      return Promise.resolve({ data: matched, error: null }).then(resolve);
                    }
                  };
                },
                then(resolve) {
                  return Promise.resolve({ data: matched, error: null }).then(resolve);
                }
              };
            }
          };
        },
        then(resolve) {
          let matched = records.filter(r => {
            for (const [k, v] of Object.entries(filters)) {
              if (r[k] !== v) return false;
            }
            return true;
          });

          const count = matched.length;
          if (rangeVal) {
            matched = matched.slice(rangeVal[0], rangeVal[1] + 1);
          } else if (limitVal) {
            matched = matched.slice(0, limitVal);
          }

          return Promise.resolve({ data: matched, count, error: null }).then(resolve);
        }
      };

      return builder;
    }
  };

  return { client, state };
}

describe('Incident Investigation Integration Suite', () => {
  let mockDb;
  let service;

  beforeEach(() => {
    mockDb = createMockDatabase();

    auth.setMockUserResolver(async token => {
      if (token === 'auditor') {
        return {
          authUser: { id: AUDITOR_ID },
          profile: { id: AUDITOR_ID, email: 'auditor@example.com', role: 'AUDITOR', status: 'ACTIVE' },
          supabase: mockDb.client
        };
      }
      if (token === 'admin') {
        return {
          authUser: { id: ADMIN_ID },
          profile: { id: ADMIN_ID, email: 'admin@example.com', role: 'ADMIN', status: 'ACTIVE' },
          supabase: mockDb.client
        };
      }
      if (token === 'user') {
        return {
          authUser: { id: USER_ID },
          profile: { id: USER_ID, email: 'user@example.com', role: 'USER', status: 'ACTIVE' },
          supabase: mockDb.client
        };
      }
      return null;
    });

    service = new IncidentInvestigationService({
      serviceClientFactory: () => mockDb.client,
      serviceUrl: 'http://127.0.0.1:8000',
      serviceSecret: 'test-service-secret-key-32chars!!',
      fetchImpl: async (url, opts) => {
        if (url.includes('/api/v1/investigations/run')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: 'success',
              data: {
                status: 'COMPLETED',
                incident_id: INCIDENT_ID,
                model_name: 'qwen/qwen3.8-27b',
                workflow_version: 'v1.0.0',
                normalized_evidence: [
                  {
                    evidence_id: 'EVD-AUD-TEST1',
                    evidence_type: 'AUDIT_LOG',
                    source_record_id: 'aud-01',
                    action: 'DOCUMENT_DELETE',
                    actor_id: 'target-actor-uuid',
                    summary: 'Deleted document secret.pdf',
                    snapshot: {}
                  }
                ],
                verified_findings: [
                  {
                    finding_id: 'FND-01',
                    description: 'Actor target-actor-uuid deleted secret.pdf',
                    category: 'DIRECT_OBSERVATION',
                    cited_evidence_ids: ['EVD-AUD-TEST1'],
                    verification_status: 'VERIFIED'
                  }
                ],
                report: {
                  title: 'Forensic Investigation Report: Deletion Spree',
                  summary: 'Confirmed unauthorized data destruction by target-actor-uuid',
                  detailed_findings: 'High volume deletions detected within 5 minutes.',
                  root_cause_analysis: 'Compromised session token',
                  recommended_remediations: ['Revoke active tokens', 'Restore backups'],
                  threat_indicators: [{ type: 'IP_ADDRESS', value: '198.51.100.22' }]
                },
                output_summary: { hypothesis: 'Compromised token', confidence_score: 0.95 },
                execution_time_ms: 1250.5
              }
            })
          };
        }
        return { ok: false, status: 404, text: async () => 'Not found' };
      }
    });

    incidentsRoute.setServiceFactory(() => service);
  });

  afterEach(() => {
    auth.setMockUserResolver(null);
    incidentsRoute.setServiceFactory(null);
  });

  it('rejects unauthenticated request to /api/v1/incidents with 401', async () => {
    const res = await request(app).get('/api/v1/incidents');
    expect(res.status).toBe(401);
  });

  it('rejects USER role request to /api/v1/incidents with 403', async () => {
    const res = await request(app)
      .get('/api/v1/incidents')
      .set('Authorization', 'Bearer user');
    expect(res.status).toBe(403);
  });

  it('allows AUDITOR to list incidents', async () => {
    const res = await request(app)
      .get('/api/v1/incidents')
      .set('Authorization', 'Bearer auditor');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.incidents.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.pagination).toBeDefined();
  });

  it('creates a new incident with AUDITOR role', async () => {
    const payload = {
      title: 'Suspicious Administrative Role Escalation',
      description: 'Multiple users escalated to ADMIN in off-hours',
      severity: 'CRITICAL',
      category: 'PRIVILEGE_ABUSE'
    };

    const res = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', 'Bearer auditor')
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('success');
    expect(res.body.data.incident.title).toBe(payload.title);
    expect(res.body.data.incident.status).toBe('OPEN');

    // Verify status history recorded
    const history = mockDb.state.incident_status_history;
    expect(history.some(h => h.new_status === 'OPEN')).toBe(true);
  });

  it('escalates an anomaly detection into an incident with initial evidence', async () => {
    const res = await request(app)
      .post(`/api/v1/incidents/from-anomaly/${ANOMALY_ID}`)
      .set('Authorization', 'Bearer auditor')
      .send({ title: 'Escalated Critical Anomaly', category: 'SUSPICIOUS_MUTATION' });

    expect(res.status).toBe(201);
    expect(res.body.data.incident.metadata.source_anomaly_id).toBe(ANOMALY_ID);

    // Verify initial evidence inserted
    const evidence = mockDb.state.incident_evidence;
    expect(evidence.some(e => e.evidence_type === 'ANOMALY_DETECTION')).toBe(true);

    // Verify anomaly status updated
    const anomaly = mockDb.state.anomaly_detections.find(a => a.id === ANOMALY_ID);
    expect(anomaly.status).toBe('CONFIRMED_INCIDENT');
  });

  it('retrieves incident details with evidence, runs, reports, and status history', async () => {
    const res = await request(app)
      .get(`/api/v1/incidents/${INCIDENT_ID}`)
      .set('Authorization', 'Bearer auditor');

    expect(res.status).toBe(200);
    expect(res.body.data.incident.id).toBe(INCIDENT_ID);
    expect(Array.isArray(res.body.data.incident.evidence)).toBe(true);
    expect(Array.isArray(res.body.data.incident.investigation_runs)).toBe(true);
  });

  it('updates incident status and records audit history', async () => {
    const res = await request(app)
      .patch(`/api/v1/incidents/${INCIDENT_ID}/status`)
      .set('Authorization', 'Bearer auditor')
      .send({ status: 'CONTAINED', reason: 'User session terminated' });

    expect(res.status).toBe(200);
    expect(res.body.data.incident.status).toBe('CONTAINED');

    const history = mockDb.state.incident_status_history;
    expect(history.some(h => h.new_status === 'CONTAINED')).toBe(true);
  });

  it('triggers LangGraph AI investigation and persists report and findings', async () => {
    const res = await request(app)
      .post(`/api/v1/incidents/${INCIDENT_ID}/investigate`)
      .set('Authorization', 'Bearer auditor');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.investigationRun.status).toBe('COMPLETED');
    expect(res.body.data.report.title).toContain('Forensic Investigation Report');
    expect(res.body.data.verifiedFindings.length).toBe(1);
    expect(res.body.data.verifiedFindings[0].verification_status).toBe('VERIFIED');

    // DB verification
    expect(mockDb.state.investigation_runs.length).toBeGreaterThanOrEqual(1);
    expect(mockDb.state.incident_reports.length).toBeGreaterThanOrEqual(1);
  });

  it('handles ML service failure gracefully', async () => {
    // Override fetch to simulate 503
    service.fetchImpl = async () => ({
      ok: false,
      status: 503,
      text: async () => 'ML Service Unavailable'
    });

    const res = await request(app)
      .post(`/api/v1/incidents/${INCIDENT_ID}/investigate`)
      .set('Authorization', 'Bearer auditor');

    expect(res.status).toBe(503);
    const failedRun = mockDb.state.investigation_runs.find(r => r.status === 'FAILED');
    expect(failedRun).toBeDefined();
  });
});
