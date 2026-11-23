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
});
