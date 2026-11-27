const request = require('supertest');
const app = require('../../src/app');
const { setMockUserResolver } = require('../../src/middleware/auth');

describe('Routes: Audit Log Retrieval (/api/v1/audit-logs)', () => {
  const adminId = '11111111-1111-4111-8111-111111111111';
  const auditorId = '22222222-2222-4222-8222-222222222222';
  const userId = '33333333-3333-4333-8333-333333333333';

  const mockLogs = [
    {
      id: 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      actor_id: adminId,
      actor_email_snapshot: 'admin@example.com',
      actor_name_snapshot: 'Admin',
      actor_role_snapshot: 'ADMIN',
      action: 'UPDATE',
      entity_type: 'documents',
      entity_id: 'doc-123',
      old_data: { title: 'Old' },
      new_data: { title: 'New' },
      ip_address: '127.0.0.1',
      user_agent: 'Jest-Test',
      correlation_id: 'req-1',
      metadata: {},
      timestamp: '2026-11-20T12:00:00Z'
    },
    {
      id: 'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      actor_id: userId,
      actor_email_snapshot: 'user@example.com',
      actor_name_snapshot: 'User',
      actor_role_snapshot: 'USER',
      action: 'CREATE',
      entity_type: 'documents',
      entity_id: 'doc-456',
      old_data: null,
      new_data: { title: 'User Doc' },
      ip_address: '127.0.0.1',
      user_agent: 'Jest-Test',
      correlation_id: 'req-2',
      metadata: {},
      timestamp: '2026-11-20T11:00:00Z'
    }
  ];

  function createMockSupabase() {
    return {
      from: (table) => {
        if (table === 'audit_logs') {
          return {
            select: () => {
              let filtered = [...mockLogs];
              const builder = {
                eq: (field, val) => {
                  filtered = filtered.filter(l => l[field] === val);
                  return builder;
                },
                gte: (field, val) => {
                  filtered = filtered.filter(l => l[field] >= val);
                  return builder;
                },
                lte: (field, val) => {
                  filtered = filtered.filter(l => l[field] <= val);
                  return builder;
                },
                order: () => builder,
                range: (from, to) => Promise.resolve({
                  data: filtered.slice(from, to + 1),
                  count: filtered.length,
                  error: null
                })
              };
              return builder;
            }
          };
        }
        return {};
      }
    };
  }

  beforeEach(() => {
    setMockUserResolver(async (token) => {
      if (token === 'admin-token') {
        return {
          authUser: { id: adminId, email: 'admin@example.com' },
          profile: { id: adminId, email: 'admin@example.com', display_name: 'Admin', role: 'ADMIN', status: 'ACTIVE' },
          supabase: createMockSupabase()
        };
      }
      if (token === 'auditor-token') {
        return {
          authUser: { id: auditorId, email: 'auditor@example.com' },
          profile: { id: auditorId, email: 'auditor@example.com', display_name: 'Auditor', role: 'AUDITOR', status: 'ACTIVE' },
          supabase: createMockSupabase()
        };
      }
      if (token === 'user-token') {
        return {
          authUser: { id: userId, email: 'user@example.com' },
          profile: { id: userId, email: 'user@example.com', display_name: 'User', role: 'USER', status: 'ACTIVE' },
          supabase: createMockSupabase()
        };
      }
      return null;
    });
  });

  describe('Role-Based Access Control on Audit Retrieval', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/v1/audit-logs');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('blocks ordinary USER from viewing audit logs with 403 FORBIDDEN', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs')
        .set('Authorization', 'Bearer user-token');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('permits AUDITOR role to view audit logs with 200 OK', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs')
        .set('Authorization', 'Bearer auditor-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.auditLogs).toBeDefined();
      expect(res.body.data.pagination).toEqual({
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1
      });
    });

    it('permits ADMIN role to view audit logs with 200 OK', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.auditLogs.length).toBe(2);
    });
  });

  describe('Filtering Audit Logs', () => {
    it('filters by action', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs?action=CREATE')
        .set('Authorization', 'Bearer auditor-token');

      expect(res.status).toBe(200);
      expect(res.body.data.auditLogs.length).toBe(1);
      expect(res.body.data.auditLogs[0].action).toBe('CREATE');
    });

    it('filters by entityType', async () => {
      const res = await request(app)
        .get('/api/v1/audit-logs?entityType=documents')
        .set('Authorization', 'Bearer auditor-token');

      expect(res.status).toBe(200);
      expect(res.body.data.auditLogs.length).toBe(2);
    });
  });

  describe('Audit Trail Immutability', () => {
    it('rejects POST attempts to /api/v1/audit-logs (no write route exists)', async () => {
      const res = await request(app)
        .post('/api/v1/audit-logs')
        .set('Authorization', 'Bearer admin-token')
        .send({ action: 'FORGED' });

      expect(res.status).toBe(404);
    });

    it('rejects DELETE attempts to /api/v1/audit-logs', async () => {
      const res = await request(app)
        .delete('/api/v1/audit-logs')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(404);
    });
  });
});
