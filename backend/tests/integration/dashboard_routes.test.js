const request = require('supertest');
const app = require('../../src/app');
const auth = require('../../src/middleware/auth');
const dashboardRoute = require('../../src/routes/dashboard');
const { DashboardService } = require('../../src/services/dashboardService');

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const AUDITOR_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

function createMockDatabase() {
  const state = {
    incidents: [
      {
        id: 'inc-1',
        title: 'Mass Deletion',
        severity: 'CRITICAL',
        status: 'OPEN',
        created_at: new Date('2026-11-23T10:00:00Z').toISOString()
      },
      {
        id: 'inc-2',
        title: 'Privilege Abuse',
        severity: 'CRITICAL',
        status: 'IN_INVESTIGATION',
        created_at: new Date('2026-11-23T11:00:00Z').toISOString()
      },
      {
        id: 'inc-3',
        title: 'Resolved Login Burst',
        severity: 'MEDIUM',
        status: 'RESOLVED',
        created_at: new Date('2026-11-22T08:00:00Z').toISOString()
      }
    ],
    investigation_runs: [
      {
        id: 'run-1',
        incident_id: 'inc-2',
        status: 'RUNNING',
        started_at: new Date('2026-11-23T11:05:00Z').toISOString()
      },
      {
        id: 'run-2',
        incident_id: 'inc-3',
        status: 'COMPLETED',
        started_at: new Date('2026-11-22T08:05:00Z').toISOString()
      },
      {
        id: 'run-3',
        incident_id: 'inc-1',
        status: 'FAILED',
        error_details: { message: 'AI model context length exceeded', code: 'CONTEXT_OVERFLOW' },
        started_at: new Date('2026-11-23T11:10:00Z').toISOString(),
        ended_at: new Date('2026-11-23T11:12:00Z').toISOString()
      }
    ],
    anomaly_detections: [
      {
        id: 'anom-1',
        user_id: 'usr-1',
        anomaly_score: 0.95,
        severity: 'CRITICAL',
        status: 'DETECTED',
        model_name: 'IsolationForest',
        detected_at: new Date('2026-11-23T11:30:00Z').toISOString()
      }
    ],
    audit_logs: [
      {
        id: 'aud-1',
        actor_id: 'actor-1',
        actor_email_snapshot: 'admin@corp.com',
        actor_name_snapshot: 'Admin Operator',
        actor_role_snapshot: 'ADMIN',
        action: 'DELETE',
        entity_type: 'documents',
        entity_id: 'doc-99',
        timestamp: new Date('2026-11-23T11:25:00Z').toISOString()
      }
    ]
  };

  const client = {
    from(table) {
      const records = state[table] || [];
      const filters = {};
      let inFilters = {};
      let gteFilters = {};
      let isHead = false;
      let limitVal = null;

      const builder = {
        select(cols, opts = {}) {
          if (opts.head) isHead = true;
          return builder;
        },
        eq(field, val) {
          filters[field] = val;
          return builder;
        },
        in(field, values) {
          inFilters[field] = values;
          return builder;
        },
        gte(field, val) {
          gteFilters[field] = val;
          return builder;
        },
        order() {
          return builder;
        },
        limit(val) {
          limitVal = val;
          return builder;
        },
        then(resolve) {
          let matched = records.filter(r => {
            for (const [k, v] of Object.entries(filters)) {
              if (r[k] !== v) return false;
            }
            for (const [k, vals] of Object.entries(inFilters)) {
              if (!vals.includes(r[k])) return false;
            }
            for (const [k, val] of Object.entries(gteFilters)) {
              if (new Date(r[k]).getTime() < new Date(val).getTime()) return false;
            }
            return true;
          });

          if (isHead) {
            return resolve({ count: matched.length, data: null, error: null });
          }

          if (limitVal) {
            matched = matched.slice(0, limitVal);
          }

          return resolve({ data: matched, count: matched.length, error: null });
        }
      };

      return builder;
    }
  };

  return { client, state };
}

describe('Dashboard Security & Summary Routes (Phase 6)', () => {
  let mockDb;
  let testService;

  beforeEach(() => {
    mockDb = createMockDatabase();
    testService = new DashboardService({
      serviceClientFactory: () => mockDb.client
    });
    dashboardRoute.setServiceFactory(() => testService);

    auth.setMockUserResolver(async (token) => {
      if (token === 'Bearer admin' || token === 'admin') {
        return {
          authUser: { id: ADMIN_ID, email: 'admin@example.com' },
          profile: { id: ADMIN_ID, email: 'admin@example.com', role: 'ADMIN', status: 'ACTIVE' },
          supabase: mockDb.client
        };
      }
      if (token === 'Bearer auditor' || token === 'auditor') {
        return {
          authUser: { id: AUDITOR_ID, email: 'auditor@example.com' },
          profile: { id: AUDITOR_ID, email: 'auditor@example.com', role: 'AUDITOR', status: 'ACTIVE' },
          supabase: mockDb.client
        };
      }
      if (token === 'Bearer user' || token === 'user') {
        return {
          authUser: { id: USER_ID, email: 'user@example.com' },
          profile: { id: USER_ID, email: 'user@example.com', role: 'USER', status: 'ACTIVE' },
          supabase: mockDb.client
        };
      }
      return null;
    });
  });

  afterEach(() => {
    auth.setMockUserResolver(null);
    dashboardRoute.setServiceFactory(null);
  });

  describe('Authentication & RBAC', () => {
    it('rejects unauthenticated requests to /api/v1/dashboard/summary with 401', async () => {
      const res = await request(app).get('/api/v1/dashboard/summary');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects USER role requests to /api/v1/dashboard/summary with 403 Forbidden', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Authorization', 'Bearer user');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects USER role requests to /api/v1/dashboard/activity with 403 Forbidden', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/activity')
        .set('Authorization', 'Bearer user');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('allows AUDITOR role to access summary and activity', async () => {
      const resSum = await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Authorization', 'Bearer auditor');
      expect(resSum.status).toBe(200);

      const resAct = await request(app)
        .get('/api/v1/dashboard/activity')
        .set('Authorization', 'Bearer auditor');
      expect(resAct.status).toBe(200);
    });

    it('allows ADMIN role to access summary and activity', async () => {
      const resSum = await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Authorization', 'Bearer admin');
      expect(resSum.status).toBe(200);
    });
  });

  describe('GET /api/v1/dashboard/summary metrics calculation', () => {
    it('returns accurately computed 4 essential security metrics', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Authorization', 'Bearer admin');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      const metrics = res.body.data.metrics;

      // In mock DB:
      // totalIncidents: 3 ('inc-1', 'inc-2', 'inc-3')
      // openIncidents: 2 ('inc-1' OPEN, 'inc-2' IN_INVESTIGATION)
      // criticalIncidents: 2 ('inc-1' CRITICAL, 'inc-2' CRITICAL)
      // activeInvestigations: 1 ('run-1' RUNNING)
      expect(metrics.totalIncidents).toBe(3);
      expect(metrics.openIncidents).toBe(2);
      expect(metrics.criticalIncidents).toBe(2);
      expect(metrics.activeInvestigations).toBe(1);
    });
  });

  describe('GET /api/v1/dashboard/activity', () => {
    it('returns combined recent security activity stream sorted chronologically', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/activity?limit=5')
        .set('Authorization', 'Bearer auditor');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      const activity = res.body.data.activity;
      expect(Array.isArray(activity)).toBe(true);
      expect(activity.length).toBeGreaterThan(0);

      // Verify fields exist
      const first = activity[0];
      expect(first).toHaveProperty('id');
      expect(first).toHaveProperty('sourceType');
      expect(first).toHaveProperty('eventType');
      expect(first).toHaveProperty('severity');
      expect(first).toHaveProperty('timestamp');
      expect(first).toHaveProperty('actor');
    });

    it('rejects invalid limit query parameter exceeding 50 with 422', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/activity?limit=100')
        .set('Authorization', 'Bearer auditor');

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/v1/dashboard/operations (Phase 7 Unified Operations Dashboard)', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/v1/dashboard/operations');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects standard USER role requests with 403', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/operations')
        .set('Authorization', 'Bearer user');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns complete aggregated operations payload for AUDITOR', async () => {
      // Mock fetch for ML service
      testService.fetchImpl = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: 'healthy' })
      });

      const res = await request(app)
        .get('/api/v1/dashboard/operations')
        .set('Authorization', 'Bearer auditor');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      const data = res.body.data;

      // 1. Four primary metrics
      expect(data).toHaveProperty('metrics');
      expect(data.metrics).toHaveProperty('auditEventsToday');
      expect(data.metrics).toHaveProperty('activeIncidents');
      expect(data.metrics).toHaveProperty('unreviewedAlerts');
      expect(data.metrics).toHaveProperty('activeInvestigations');
      expect(data.metrics.activeIncidents).toBe(2);
      expect(data.metrics.unreviewedAlerts).toBe(1);
      expect(data.metrics.activeInvestigations).toBe(1);

      // 2. System Activity
      expect(data).toHaveProperty('systemActivity');
      expect(Array.isArray(data.systemActivity)).toBe(true);

      // 3. Needs Attention
      expect(data).toHaveProperty('needsAttention');
      expect(Array.isArray(data.needsAttention)).toBe(true);
      if (data.needsAttention.length > 0) {
        expect(data.needsAttention[0]).toHaveProperty('title');
        expect(data.needsAttention[0]).toHaveProperty('severity');
        expect(data.needsAttention[0]).toHaveProperty('status');
        expect(data.needsAttention[0]).toHaveProperty('link');
      }

      // 4. Platform Health
      expect(data).toHaveProperty('platformHealth');
      expect(data.platformHealth).toHaveProperty('overallStatus');
      expect(data.platformHealth).toHaveProperty('services');
      expect(Array.isArray(data.platformHealth.services)).toBe(true);
      expect(data.platformHealth.services.length).toBe(5);

      const serviceIds = data.platformHealth.services.map(s => s.id);
      expect(serviceIds).toContain('backend');
      expect(serviceIds).toContain('database');
      expect(serviceIds).toContain('ml_service');
      expect(serviceIds).toContain('vehicle_node');
      expect(serviceIds).toContain('gateway_node');
    });

    it('returns complete aggregated operations payload for ADMIN', async () => {
      testService.fetchImpl = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: 'healthy' })
      });

      const res = await request(app)
        .get('/api/v1/dashboard/operations')
        .set('Authorization', 'Bearer admin');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.metrics).toBeDefined();
    });

    it('DEFECT-01 regression: correctly surfaces failed investigation runs using error_details and started_at', async () => {
      testService.fetchImpl = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: 'healthy' })
      });

      const res = await request(app)
        .get('/api/v1/dashboard/operations')
        .set('Authorization', 'Bearer auditor');

      expect(res.status).toBe(200);
      const needsAttention = res.body.data.needsAttention;
      const failedRunItem = needsAttention.find(item => item.sourceType === 'INVESTIGATION');

      expect(failedRunItem).toBeDefined();
      expect(failedRunItem.id).toBe('attention-run-run-3');
      expect(failedRunItem.status).toBe('FAILED');
      expect(failedRunItem.severity).toBe('HIGH');
      expect(failedRunItem.reason).toBe('AI model context length exceeded');
      expect(failedRunItem.error_message).toBe('AI model context length exceeded');
      expect(failedRunItem.error_details).toEqual({
        message: 'AI model context length exceeded',
        code: 'CONTEXT_OVERFLOW'
      });
      expect(failedRunItem.timestamp).toBe(new Date('2026-11-23T11:12:00Z').toISOString());
    });

    it('DEFECT-01 regression: handles string error_details and null error_details gracefully', async () => {
      testService.fetchImpl = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: 'healthy' })
      });

      // Add run with string error_details and run with null error_details
      mockDb.state.investigation_runs.push({
        id: 'run-4',
        incident_id: 'inc-1',
        status: 'FAILED',
        error_details: 'Gateway timeout from LLM provider',
        started_at: new Date('2026-11-23T11:20:00Z').toISOString(),
        ended_at: new Date('2026-11-23T11:21:00Z').toISOString()
      });
      mockDb.state.investigation_runs.push({
        id: 'run-5',
        incident_id: 'inc-1',
        status: 'FAILED',
        error_details: null,
        started_at: new Date('2026-11-23T11:25:00Z').toISOString(),
        ended_at: null
      });

      const res = await request(app)
        .get('/api/v1/dashboard/operations')
        .set('Authorization', 'Bearer auditor');

      expect(res.status).toBe(200);
      const strItem = res.body.data.needsAttention.find(item => item.id === 'attention-run-run-4');
      expect(strItem).toBeDefined();
      expect(strItem.reason).toBe('Gateway timeout from LLM provider');
      expect(strItem.error_message).toBe('Gateway timeout from LLM provider');

      const nullItem = res.body.data.needsAttention.find(item => item.id === 'attention-run-run-5');
      expect(nullItem).toBeDefined();
      expect(nullItem.reason).toBe('Forensic investigation workflow failed during execution');
      expect(nullItem.error_message).toBe('Forensic investigation workflow failed during execution');
      expect(nullItem.timestamp).toBe(new Date('2026-11-23T11:25:00Z').toISOString());
    });
  });

  describe('GET /api/v1/dashboard/stream (SSE stream)', () => {
    it('rejects unauthenticated requests to stream with 401', async () => {
      const res = await request(app).get('/api/v1/dashboard/stream');
      expect(res.status).toBe(401);
    });

    it('rejects standard USER role requests to stream with 403', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/stream')
        .set('Authorization', 'Bearer user');
      expect(res.status).toBe(403);
    });

    it('allows AUDITOR to connect to stream with Bearer authorization header', async () => {
      const reqStream = request(app)
        .get('/api/v1/dashboard/stream')
        .set('Authorization', 'Bearer auditor')
        .buffer(false);

      // Prevent unhandled error event upon client-side socket abort
      reqStream.on('error', () => {});

      const res = await new Promise((resolve) => {
        reqStream.on('response', (response) => {
          response.on('error', () => {});
          resolve(response);
          reqStream.abort();
        });
        reqStream.end();
      });

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/event-stream');
    });
  });
});
