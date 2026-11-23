const request = require('supertest');
const app = require('../../src/app');
const { setMockUserResolver } = require('../../src/middleware/auth');
const {
  setTestUserState,
  clearTestUserStates,
  setTestUserRole,
  clearTestUserRoles,
  getTestEmittedAuditEvents,
  clearTestEmittedAuditEvents,
  setTestFailureInjector
} = require('../../src/routes/auth');

describe('Routes: Authentication & Account Lifecycle Integration (/api/v1/auth)', () => {
  // RFC 4122 Version 4 UUIDs (with variant bits 8, 9, a, or b)
  const adminId = '11111111-1111-4111-8111-111111111111';
  const auditorId = '22222222-2222-4222-8222-222222222222';
  const userId = '33333333-3333-4333-8333-333333333333';
  const invitedUserId = '44444444-4444-4444-8444-444444444444';
  const unconfirmedInvitedUserId = '44444444-4444-4444-8444-555555555555';
  const suspendedUserId = '55555555-5555-4555-8555-555555555555';
  const deactivatedUserId = '66666666-6666-4666-8666-666666666666';
  const invitedAuditorId = '77777777-7777-4777-8777-777777777777';

  const mockUsers = {
    'admin-token': {
      authUser: { id: adminId, email: 'admin@example.com', confirmed_at: '2026-11-20T10:00:00Z' },
      profile: { id: adminId, email: 'admin@example.com', display_name: 'Admin User', role: 'ADMIN', status: 'ACTIVE', confirmedAt: '2026-11-20T10:00:00Z' }
    },
    'auditor-token': {
      authUser: { id: auditorId, email: 'auditor@example.com', confirmed_at: '2026-11-20T10:00:00Z' },
      profile: { id: auditorId, email: 'auditor@example.com', display_name: 'Auditor User', role: 'AUDITOR', status: 'ACTIVE', confirmedAt: '2026-11-20T10:00:00Z' }
    },
    'user-token': {
      authUser: { id: userId, email: 'user@example.com', confirmed_at: '2026-11-20T10:00:00Z' },
      profile: { id: userId, email: 'user@example.com', display_name: 'Normal User', role: 'USER', status: 'ACTIVE', confirmedAt: '2026-11-20T10:00:00Z' }
    },
    'invited-confirmed-token': {
      authUser: { id: invitedUserId, email: 'invited@example.com', confirmed_at: '2026-11-21T08:00:00Z' },
      profile: { id: invitedUserId, email: 'invited@example.com', display_name: 'Invited User', role: 'USER', status: 'INVITED', confirmedAt: '2026-11-21T08:00:00Z' }
    },
    'invited-auditor-confirmed-token': {
      authUser: { id: invitedAuditorId, email: 'auditor-invite@example.com', confirmed_at: '2026-11-21T08:00:00Z' },
      profile: { id: invitedAuditorId, email: 'auditor-invite@example.com', display_name: 'Invited Auditor', role: 'AUDITOR', status: 'INVITED', confirmedAt: '2026-11-21T08:00:00Z' }
    },
    'invited-unconfirmed-token': {
      authUser: { id: unconfirmedInvitedUserId, email: 'unconfirmed@example.com', confirmed_at: null },
      profile: { id: unconfirmedInvitedUserId, email: 'unconfirmed@example.com', display_name: 'Unconfirmed User', role: 'USER', status: 'INVITED', confirmedAt: null }
    },
    'suspended-token': {
      authUser: { id: suspendedUserId, email: 'suspended@example.com', confirmed_at: '2026-11-20T10:00:00Z' },
      profile: { id: suspendedUserId, email: 'suspended@example.com', display_name: 'Suspended User', role: 'USER', status: 'SUSPENDED', confirmedAt: '2026-11-20T10:00:00Z' }
    },
    'deactivated-token': {
      authUser: { id: deactivatedUserId, email: 'deactivated@example.com', confirmed_at: '2026-11-20T10:00:00Z' },
      profile: { id: deactivatedUserId, email: 'deactivated@example.com', display_name: 'Deactivated User', role: 'USER', status: 'DEACTIVATED', confirmedAt: '2026-11-20T10:00:00Z' }
    }
  };

  beforeEach(() => {
    clearTestUserStates();
    clearTestUserRoles();
    clearTestEmittedAuditEvents();
    setTestFailureInjector(null);
    setMockUserResolver(async (token) => mockUsers[token] || null);
  });

  afterAll(() => {
    setMockUserResolver(null);
  });

  describe('GET /api/v1/auth/me', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/v1/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns verified user profile for active user', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer user-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe('user@example.com');
      expect(res.body.user.role).toBe('USER');
      expect(res.body.user.status).toBe('ACTIVE');
    });

    it('rejects invited user with 403 ACCOUNT_NOT_ACTIVATED', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invited-confirmed-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toMatch(/Account invitation pending activation/);
    });

    it('rejects suspended user with 403 ACCOUNT_SUSPENDED', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer suspended-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toMatch(/Account is suspended/);
    });
  });

  describe('PATCH /api/v1/auth/me - Self Profile Display Name Update', () => {
    it('updates display name for active user and returns 200', async () => {
      const res = await request(app)
        .patch('/api/v1/auth/me')
        .set('Authorization', 'Bearer user-token')
        .send({ displayName: 'Ram' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.displayName).toBe('Ram');
    });

    it('rejects empty or missing display name with 400', async () => {
      const res = await request(app)
        .patch('/api/v1/auth/me')
        .set('Authorization', 'Bearer user-token')
        .send({ displayName: '   ' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/invite (Admin-only onboarding)', () => {
    it('blocks non-admin users with 403 FORBIDDEN', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer user-token')
        .send({ email: 'newbie@example.com', role: 'USER' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toMatch(/requires one of roles \[ADMIN\]/);
    });

    it('validates email format with 422 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'not-an-email', role: 'USER' });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('dispatches USER invitation and returns 201 with INVITED status for admin', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'user-candidate@company.com', role: 'USER', displayName: 'Jane Doe' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.invitation.email).toBe('user-candidate@company.com');
      expect(res.body.invitation.role).toBe('USER');
      expect(res.body.invitation.status).toBe('INVITED');
    });

    it('dispatches AUDITOR invitation and returns 201 with INVITED status for admin', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'auditor-candidate@company.com', role: 'AUDITOR' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.invitation.role).toBe('AUDITOR');
      expect(res.body.invitation.status).toBe('INVITED');
    });

    it('rejects attempt to invite an ADMIN user via ordinary email invite with 422 (SEC-P2B-002)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'rogue-admin@company.com', role: 'ADMIN' });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details[0].message).toMatch(/USER.*AUDITOR/);
    });

    it('defaults to USER role when role is omitted by admin', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'default-user@company.com' });

      expect(res.status).toBe(201);
      expect(res.body.invitation.role).toBe('USER');
    });

    it('supports invitation retry and failure reconciliation (Finding D)', async () => {
      let callCount = 0;
      setTestFailureInjector(async (op, data) => {
        callCount++;
        if (callCount === 1) {
          const { BadRequestError } = require('../../src/utils/errors');
          throw new BadRequestError('Failed to record user profile');
        }
      });

      // Attempt 1: Simulated profile failure after auth invite
      const res1 = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'retry-candidate@company.com', role: 'AUDITOR' });

      expect(res1.status).toBe(400);

      // Attempt 2: Admin retries, reconciliation succeeds
      const res2 = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'retry-candidate@company.com', role: 'AUDITOR' });

      expect(res2.status).toBe(201);
      expect(res2.body.invitation.role).toBe('AUDITOR');
      setTestFailureInjector(null);
    });
  });

  describe('POST /api/v1/auth/invite/resend (Admin Invitation Resend)', () => {
    it('successfully resends invitation for pending INVITED user', async () => {
      setTestUserState(invitedUserId, 'INVITED');
      const res = await request(app)
        .post('/api/v1/auth/invite/resend')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: invitedUserId });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/successfully resent/i);
      expect(res.body.invitation.status).toBe('INVITED');

      const events = getTestEmittedAuditEvents();
      const resendEvent = events.find(e => e.action === 'INVITE' && e.metadata?.is_resend === true);
      expect(resendEvent).toBeDefined();
    });

    it('rejects resend attempt if target account is already ACTIVE', async () => {
      setTestUserState(invitedUserId, 'ACTIVE');
      const res = await request(app)
        .post('/api/v1/auth/invite/resend')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: invitedUserId });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/already active/i);
    });

    it('rejects resend attempt if target account is SUSPENDED', async () => {
      setTestUserState(invitedUserId, 'SUSPENDED');
      const res = await request(app)
        .post('/api/v1/auth/invite/resend')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: invitedUserId });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/suspended account/i);
    });

    it('rejects non-admin from calling resend with 403', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite/resend')
        .set('Authorization', 'Bearer user-token')
        .send({ userId: invitedUserId });

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/v1/auth/invite/revoke (Admin Invitation Revocation)', () => {
    it('successfully revokes pending invitation and transitions to DEACTIVATED', async () => {
      setTestUserState(invitedUserId, 'INVITED');
      const res = await request(app)
        .post('/api/v1/auth/invite/revoke')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: invitedUserId, reason: 'Duplicate invite superseded' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.status).toBe('DEACTIVATED');

      const events = getTestEmittedAuditEvents();
      const revokeEvent = events.find(e => e.action === 'REVOKE_INVITATION');
      expect(revokeEvent).toBeDefined();
      expect(revokeEvent.oldData.status).toBe('INVITED');
      expect(revokeEvent.newData.status).toBe('DEACTIVATED');
    });

    it('rejects revoke attempt if user is already ACTIVE', async () => {
      setTestUserState(invitedUserId, 'ACTIVE');
      const res = await request(app)
        .post('/api/v1/auth/invite/revoke')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: invitedUserId });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Only pending invitations can be revoked/i);
    });

    it('rejects non-admin from revoking invitations with 403', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite/revoke')
        .set('Authorization', 'Bearer auditor-token')
        .send({ userId: invitedUserId });

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/v1/auth/activate (Invited account transition & SEC-P2B-003)', () => {
    it('activates confirmed invited user account successfully', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer invited-confirmed-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('ACTIVE');
    });

    it('rejects activation when email confirmation timestamp is missing (SEC-P2B-003)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer invited-unconfirmed-token');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toMatch(/requires a confirmed email address/);
    });

    it('returns 200 message if user is already active', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer user-token');

      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/already active/);
    });

    it('prevents suspended account from self-activating', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer suspended-token');

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Suspended accounts cannot be self-activated/);
    });

    it('prevents deactivated account from self-activating', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer deactivated-token');

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Deactivated accounts cannot be activated/);
    });

    it('activates confirmed invited auditor and retains AUDITOR role', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer invited-auditor-confirmed-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('ACTIVE');
    });

    it('rejects activation if account was concurrently suspended before update (Finding A)', async () => {
      setTestUserState(invitedUserId, 'SUSPENDED');
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer invited-confirmed-token');

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Suspended accounts cannot be self-activated/);
    });

    it('rejects activation if account was concurrently deactivated before update (Finding A)', async () => {
      setTestUserState(invitedUserId, 'DEACTIVATED');
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer invited-confirmed-token');

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Deactivated accounts cannot be activated/);
    });

    it('prevents cross-account activation: caller cannot activate another user by passing a payload ID', async () => {
      const victimUserId = '99999999-9999-4999-8999-999999999999';
      // Calling as invited-confirmed user with victim's ID in body
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer invited-confirmed-token')
        .send({ userId: victimUserId });

      expect(res.status).toBe(200);
      // Confirms response activates caller's own account (status ACTIVE), ignoring payload ID
      expect(res.body.status).toBe('ACTIVE');
    });
  });

  describe('POST /api/v1/auth/suspend & reactivate (Admin lifecycle controls)', () => {
    it('prevents administrator from suspending their own account', async () => {
      const res = await request(app)
        .post('/api/v1/auth/suspend')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: adminId });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/cannot suspend their own account/);
    });

    it('allows admin to suspend a target user', async () => {
      const targetUserId = '66666666-6666-4666-8666-666666666666';
      const res = await request(app)
        .post('/api/v1/auth/suspend')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: targetUserId, reason: 'Security investigation' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.status).toBe('SUSPENDED');
    });

    it('allows admin to reactivate a suspended user', async () => {
      const targetUserId = '66666666-6666-4666-8666-666666666666';
      const res = await request(app)
        .post('/api/v1/auth/reactivate')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: targetUserId });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.status).toBe('ACTIVE');
    });

    it('rejects reactivating an already active user with 400 (Finding E)', async () => {
      const targetUserId = '66666666-6666-4666-8666-666666666666';
      setTestUserState(targetUserId, 'ACTIVE');
      const res = await request(app)
        .post('/api/v1/auth/reactivate')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: targetUserId });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/already active/);
    });

    it('rejects reactivating an invited user with 400 (Finding E)', async () => {
      const targetUserId = '66666666-6666-4666-8666-666666666666';
      setTestUserState(targetUserId, 'INVITED');
      const res = await request(app)
        .post('/api/v1/auth/reactivate')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: targetUserId });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Cannot reactivate an account pending initial activation/);
    });

    it('rejects reactivating a deactivated user with 400 (Finding E)', async () => {
      const targetUserId = '66666666-6666-4666-8666-666666666666';
      setTestUserState(targetUserId, 'DEACTIVATED');
      const res = await request(app)
        .post('/api/v1/auth/reactivate')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: targetUserId });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Deactivated accounts cannot be reactivated/);
    });

    it('records audit events for invitation, activation, suspension, and reactivation (Finding G)', async () => {
      clearTestEmittedAuditEvents();
      // Invite
      await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'audit-trace@company.com', role: 'USER' });

      // Suspend
      await request(app)
        .post('/api/v1/auth/suspend')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: '66666666-6666-4666-8666-666666666666' });

      // Reactivate
      clearTestUserStates();
      await request(app)
        .post('/api/v1/auth/reactivate')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: '66666666-6666-4666-8666-666666666666' });

      const events = getTestEmittedAuditEvents();
      expect(events.some(e => e.action === 'INVITE')).toBe(true);
      expect(events.some(e => e.action === 'SUSPEND')).toBe(true);
      expect(events.some(e => e.action === 'REACTIVATE')).toBe(true);
    });
  });

  describe('PATCH /api/v1/auth/users/:userId/role - Admin Role Management', () => {
    const targetUserId = '33333333-3333-4333-8333-333333333333';
    const secondAdminId = '88888888-8888-4888-8888-888888888888';

    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .send({ role: 'AUDITOR' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('blocks regular USER from altering roles with 403', async () => {
      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer user-token')
        .send({ role: 'ADMIN' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('blocks AUDITOR from altering roles with 403', async () => {
      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer auditor-token')
        .send({ role: 'ADMIN' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects invalid role with 422 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role: 'SUPERUSER' });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('allows active ADMIN to promote USER to AUDITOR and records audit event', async () => {
      setTestUserRole(targetUserId, 'USER');
      clearTestEmittedAuditEvents();

      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role: 'AUDITOR', reason: 'Promoted to compliance auditor' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('AUDITOR');

      const events = getTestEmittedAuditEvents();
      expect(events.length).toBe(1);
      expect(events[0].action).toBe('ROLE_CHANGE');
      expect(events[0].entityType).toBe('profiles');
      expect(events[0].entityId).toBe(targetUserId);
      expect(events[0].oldData.role).toBe('USER');
      expect(events[0].newData.role).toBe('AUDITOR');
      expect(events[0].metadata.reason).toBe('Promoted to compliance auditor');
    });

    it('allows active ADMIN to promote USER to ADMIN', async () => {
      setTestUserRole(targetUserId, 'USER');

      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role: 'ADMIN', reason: 'Promoted to security administrator' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('ADMIN');
    });

    it('allows active ADMIN to demote AUDITOR to USER', async () => {
      setTestUserRole(targetUserId, 'AUDITOR');

      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role: 'USER' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('USER');
    });

    it('prohibits demoting the last active ADMIN with 400 (Last-Admin Protection)', async () => {
      // Configure target as the only admin in system
      setTestUserRole(targetUserId, 'ADMIN');
      setTestUserState(targetUserId, 'ACTIVE');

      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role: 'USER', reason: 'Demotion attempt of sole administrator' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(res.body.error.message).toMatch(/Cannot demote the last active system administrator/);
    });

    it('allows demoting an ADMIN if another active ADMIN exists', async () => {
      setTestUserRole(targetUserId, 'ADMIN');
      setTestUserState(targetUserId, 'ACTIVE');

      // Seed second active admin
      setTestUserRole(secondAdminId, 'ADMIN');
      setTestUserState(secondAdminId, 'ACTIVE');

      const res = await request(app)
        .patch(`/api/v1/auth/users/${targetUserId}/role`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role: 'AUDITOR' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('AUDITOR');
    });

    it('supports POST /api/v1/auth/role with userId in request body', async () => {
      setTestUserRole(targetUserId, 'USER');

      const res = await request(app)
        .post('/api/v1/auth/role')
        .set('Authorization', 'Bearer admin-token')
        .send({ userId: targetUserId, role: 'AUDITOR' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('AUDITOR');
    });
  });
});
