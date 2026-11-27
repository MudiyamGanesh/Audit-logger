const request = require('supertest');
const path = require('path');
const fs = require('fs');
const app = require('../../src/app');
const auth = require('../../src/middleware/auth');
const notificationsRoute = require('../../src/routes/notifications');
const { NotificationService, PRIORITY_LEVELS } = require('../../src/services/notificationService');

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const AUDITOR_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

function createMockDatabase() {
  const state = {
    incidents: [
      {
        id: 'inc-crit-1',
        title: 'Critical Breach Attempt',
        severity: 'CRITICAL',
        status: 'OPEN',
        category: 'UNAUTHORIZED_ACCESS',
        created_at: new Date('2026-11-24T10:00:00Z').toISOString(),
        assigned_to: ADMIN_ID
      },
      {
        id: 'inc-med-1',
        title: 'Rate Limit Warning',
        severity: 'MEDIUM',
        status: 'OPEN',
        category: 'RATE_ANOMALY',
        created_at: new Date('2026-11-24T09:00:00Z').toISOString(),
        assigned_to: USER_ID
      }
    ],
    incident_status_history: [
      {
        id: 'hist-1',
        incident_id: 'inc-crit-1',
        previous_status: 'OPEN',
        new_status: 'IN_INVESTIGATION',
        reason: 'Forensic reasoning launched',
        changed_at: new Date('2026-11-24T10:05:00Z').toISOString()
      }
    ],
    investigation_runs: [
      {
        id: 'run-fail-1',
        incident_id: 'inc-crit-1',
        status: 'FAILED',
        started_at: new Date('2026-11-24T10:05:00Z').toISOString(),
        ended_at: new Date('2026-11-24T10:05:30Z').toISOString(),
        error_details: { message: 'Inference timeout' }
      },
      {
        id: 'run-comp-1',
        incident_id: 'inc-crit-1',
        status: 'COMPLETED',
        started_at: new Date('2026-11-24T10:10:00Z').toISOString(),
        ended_at: new Date('2026-11-24T10:10:45Z').toISOString(),
        error_details: null
      }
    ],
    anomaly_detections: [
      {
        id: 'anom-high-1',
        anomaly_score: 0.95,
        severity: 'CRITICAL',
        detected_at: new Date('2026-11-24T08:30:00Z').toISOString()
      },
      {
        id: 'anom-low-1',
        anomaly_score: 0.20,
        severity: 'LOW',
        detected_at: new Date('2026-11-24T08:00:00Z').toISOString()
      }
    ]
  };

  const client = {
    from(table) {
      const records = state[table] || [];
      let limitVal = null;

      const builder = {
        select() {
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
          let matched = [...records];
          if (limitVal) {
            matched = matched.slice(0, limitVal);
          }
          return resolve({ data: matched, error: null });
        }
      };

      return builder;
    }
  };

  return { client, state };
}

describe('Notification Service & Routes (Authoritative Notifications)', () => {
  let mockDb;
  let service;
  const testStoragePath = path.resolve(__dirname, '../../data/test_notification_reads.json');

  beforeEach(() => {
    mockDb = createMockDatabase();
    service = new NotificationService({
      serviceClientFactory: () => mockDb.client,
      storagePath: testStoragePath
    });

    notificationsRoute.setServiceFactory(() => service);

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
    notificationsRoute.setServiceFactory(null);
    auth.setMockUserResolver(null);
    try {
      if (fs.existsSync(testStoragePath)) fs.unlinkSync(testStoragePath);
    } catch {}
  });

  describe('Service Logic', () => {
    it('gathers all high-value events and excludes low-value anomaly events', async () => {
      const result = await service.getNotifications({
        user: { id: ADMIN_ID },
        role: 'ADMIN',
        client: mockDb.client
      });

      const { notifications, pagination } = result;
      expect(notifications.length).toBeGreaterThan(0);
      expect(pagination.total).toBe(notifications.length);

      // Low confidence anomaly (0.20 score) must be excluded
      const lowAnom = notifications.find((n) => n.id.includes('anom-low-1'));
      expect(lowAnom).toBeUndefined();

      // High confidence anomaly must be included
      const highAnom = notifications.find((n) => n.id.includes('anom-high-1'));
      expect(highAnom).toBeDefined();
      expect(highAnom.category).toBe('CRITICAL_SECURITY');
    });

    it('orders events with critical security and investigation failure events prioritized', async () => {
      const result = await service.getNotifications({
        user: { id: ADMIN_ID },
        role: 'ADMIN',
        client: mockDb.client
      });

      const notifications = result.notifications;
      expect(notifications[0].priority).toBe(PRIORITY_LEVELS.CRITICAL_SECURITY);
      expect(notifications[0].severity).toBe('CRITICAL');
    });

    it('enforces RBAC so non-privileged USER only sees assigned notifications', async () => {
      const result = await service.getNotifications({
        user: { id: USER_ID },
        role: 'USER',
        client: mockDb.client
      });

      for (const notif of result.notifications) {
        expect(notif.assignedTo).toBe(USER_ID);
      }
      expect(result.notifications.find((n) => n.id.includes('inc-crit-1'))).toBeUndefined();
    });

    it('accurately tracks per-user mark-as-read and unread count', async () => {
      const initial = await service.getUnreadCount({
        user: { id: ADMIN_ID },
        role: 'ADMIN',
        client: mockDb.client
      });
      expect(initial.unreadCount).toBeGreaterThan(0);

      const list = await service.getNotifications({
        user: { id: ADMIN_ID },
        role: 'ADMIN',
        client: mockDb.client
      });
      const targetId = list.notifications[0].id;

      await service.markAsRead({ user: { id: ADMIN_ID }, notificationId: targetId });

      const updated = await service.getUnreadCount({
        user: { id: ADMIN_ID },
        role: 'ADMIN',
        client: mockDb.client
      });
      expect(updated.unreadCount).toBe(initial.unreadCount - 1);
    });

    it('markAllAsRead sets all user notifications as read', async () => {
      await service.markAllAsRead({
        user: { id: ADMIN_ID },
        role: 'ADMIN',
        client: mockDb.client
      });

      const updated = await service.getUnreadCount({
        user: { id: ADMIN_ID },
        role: 'ADMIN',
        client: mockDb.client
      });
      expect(updated.unreadCount).toBe(0);
    });
  });

  describe('HTTP API Endpoints', () => {
    it('GET /api/v1/notifications rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/v1/notifications');
      expect(res.status).toBe(401);
    });

    it('GET /api/v1/notifications returns notifications for authenticated ADMIN', async () => {
      const res = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', 'Bearer admin');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data.notifications)).toBe(true);
      expect(res.body.data.pagination).toHaveProperty('unreadCount');
    });

    it('GET /api/v1/notifications/unread-count returns unread count', async () => {
      const res = await request(app)
        .get('/api/v1/notifications/unread-count')
        .set('Authorization', 'Bearer auditor');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(typeof res.body.data.unreadCount).toBe('number');
    });

    it('PATCH /api/v1/notifications/:id/read marks notification as read', async () => {
      const listRes = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', 'Bearer admin');

      const targetId = listRes.body.data.notifications[0].id;

      const res = await request(app)
        .patch(`/api/v1/notifications/${encodeURIComponent(targetId)}/read`)
        .set('Authorization', 'Bearer admin');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.read).toBe(true);
    });

    it('POST /api/v1/notifications/read-all marks all notifications as read', async () => {
      const res = await request(app)
        .post('/api/v1/notifications/read-all')
        .set('Authorization', 'Bearer admin');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(typeof res.body.data.markedCount).toBe('number');

      const countRes = await request(app)
        .get('/api/v1/notifications/unread-count')
        .set('Authorization', 'Bearer admin');
      expect(countRes.body.data.unreadCount).toBe(0);
    });
  });
});
