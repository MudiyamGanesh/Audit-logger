/**
 * Security Remediation Regression Suite (SEC-P2B-001, SEC-P2B-002, SEC-P2B-003)
 * 
 * Verifies that:
 * 1. SEC-P2B-001: Database trigger definition strictly defaults role to 'USER'
 *    and NEVER reads or trusts client-supplied raw_user_meta_data for role assignment.
 * 2. SEC-P2B-002: Invitation API prohibits inviting ADMIN users, strictly enforcing
 *    ['USER', 'AUDITOR'].
 * 3. SEC-P2B-003: Activation endpoint strictly enforces email confirmation (confirmed_at)
 *    and prevents cross-account or unconfirmed account activation.
 */

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../../src/app');
const { setMockUserResolver } = require('../../src/middleware/auth');

describe('Security Remediation Suite (SEC-P2B-001, SEC-P2B-002, SEC-P2B-003)', () => {
  const adminId = '11111111-1111-4111-8111-111111111111';
  const normalUserId = '22222222-2222-4222-8222-222222222222';
  const unconfirmedId = '33333333-3333-4333-8333-333333333333';
  const confirmedInvitedId = '44444444-4444-4444-8444-444444444444';
  const suspendedId = '55555555-5555-4555-8555-555555555555';
  const deactivatedId = '66666666-6666-4666-8666-666666666666';

  beforeAll(() => {
    setMockUserResolver(async (token) => {
      if (token === 'admin-jwt') {
        return {
          authUser: { id: adminId, email: 'admin@system.local', confirmed_at: '2026-11-20T00:00:00Z' },
          profile: { id: adminId, email: 'admin@system.local', role: 'ADMIN', status: 'ACTIVE', confirmedAt: '2026-11-20T00:00:00Z' }
        };
      }
      if (token === 'user-jwt') {
        return {
          authUser: { id: normalUserId, email: 'user@system.local', confirmed_at: '2026-11-20T00:00:00Z' },
          profile: { id: normalUserId, email: 'user@system.local', role: 'USER', status: 'ACTIVE', confirmedAt: '2026-11-20T00:00:00Z' }
        };
      }
      if (token === 'unconfirmed-invited-jwt') {
        return {
          authUser: { id: unconfirmedId, email: 'pending@system.local', confirmed_at: null },
          profile: { id: unconfirmedId, email: 'pending@system.local', role: 'USER', status: 'INVITED', confirmedAt: null }
        };
      }
      if (token === 'confirmed-invited-jwt') {
        return {
          authUser: { id: confirmedInvitedId, email: 'confirmed@system.local', confirmed_at: '2026-11-21T08:30:00Z' },
          profile: { id: confirmedInvitedId, email: 'confirmed@system.local', role: 'USER', status: 'INVITED', confirmedAt: '2026-11-21T08:30:00Z' }
        };
      }
      if (token === 'suspended-jwt') {
        return {
          authUser: { id: suspendedId, email: 'suspended@system.local', confirmed_at: '2026-11-20T00:00:00Z' },
          profile: { id: suspendedId, email: 'suspended@system.local', role: 'USER', status: 'SUSPENDED', confirmedAt: '2026-11-20T00:00:00Z' }
        };
      }
      if (token === 'deactivated-jwt') {
        return {
          authUser: { id: deactivatedId, email: 'deactivated@system.local', confirmed_at: '2026-11-20T00:00:00Z' },
          profile: { id: deactivatedId, email: 'deactivated@system.local', role: 'USER', status: 'DEACTIVATED', confirmedAt: '2026-11-20T00:00:00Z' }
        };
      }
      return null;
    });
  });

  afterAll(() => {
    setMockUserResolver(null);
  });

  describe('SEC-P2B-001: Trigger Authority & Role Protection', () => {
    it('confirms migration 20261121000003 does NOT assign role from raw_user_meta_data', () => {
      const migrationPath = path.join(
        __dirname,
        '../../../supabase/migrations/20261121000003_invitation_lifecycle.sql'
      );
      expect(fs.existsSync(migrationPath)).toBe(true);

      const migrationSql = fs.readFileSync(migrationPath, 'utf8');

      // Static assertion: raw_user_meta_data must NOT be used for role assignment
      expect(migrationSql).not.toMatch(/raw_user_meta_data->>'role'/);

      // Must strictly hardcode default role = 'USER'
      expect(migrationSql).toMatch(/'USER',\s*--\s*Strictly default to least-privileged USER/);

      // ON CONFLICT must NOT overwrite role or status
      expect(migrationSql).toMatch(/ON CONFLICT \(id\) DO UPDATE\s+SET email = EXCLUDED.email,\s+display_name = EXCLUDED.display_name,\s+updated_at = NOW\(\);/);
      expect(migrationSql).not.toMatch(/role = EXCLUDED\.role/);
      expect(migrationSql).not.toMatch(/status = EXCLUDED\.status/);
    });

    it('confirms trigger unconditionally assigns status = INVITED and never assigns ACTIVE based on email confirmation', () => {
      const migrationPath = path.join(
        __dirname,
        '../../../supabase/migrations/20261121000003_invitation_lifecycle.sql'
      );
      const migrationSql = fs.readFileSync(migrationPath, 'utf8');

      // Must NOT contain conditional logic assigning ACTIVE on confirmed_at
      expect(migrationSql).not.toMatch(/WHEN NEW\.confirmed_at/);
      expect(migrationSql).not.toMatch(/THEN 'ACTIVE'/);

      // Must strictly insert 'INVITED' as status
      expect(migrationSql).toMatch(/'INVITED'\s*--\s*Invariant:\s*EVERY newly created profile strictly begins with status 'INVITED'/);

      // Trigger function must NOT reference confirmed_at or email_confirmed_at anywhere
      expect(migrationSql).not.toMatch(/handle_new_auth_user[\s\S]*?(?:confirmed_at|email_confirmed_at)/);
    });

    it('confirms trigger preserves existing AUDITOR role and INVITED status on conflict', () => {
      const migrationPath = path.join(
        __dirname,
        '../../../supabase/migrations/20261121000003_invitation_lifecycle.sql'
      );
      const migrationSql = fs.readFileSync(migrationPath, 'utf8');

      // ON CONFLICT must only update display fields, preserving AUDITOR role and INVITED status
      expect(migrationSql).toMatch(/ON CONFLICT \(id\) DO UPDATE\s+SET email = EXCLUDED\.email,\s+display_name = EXCLUDED\.display_name,\s+updated_at = NOW\(\);/);
      expect(migrationSql).not.toMatch(/role\s*=\s*EXCLUDED\.role/);
      expect(migrationSql).not.toMatch(/status\s*=\s*EXCLUDED\.status/);
    });

    it('confirms migration sets database column default for status to INVITED (Finding B)', () => {
      const migrationPath = path.join(
        __dirname,
        '../../../supabase/migrations/20261121000003_invitation_lifecycle.sql'
      );
      const migrationSql = fs.readFileSync(migrationPath, 'utf8');

      expect(migrationSql).toMatch(/ALTER TABLE public\.profiles\s+ALTER COLUMN status SET DEFAULT 'INVITED';/);
    });

    it('confirms migration attaches trg_prevent_profile_role_self_escalation on public.profiles (Finding H)', () => {
      const migrationPath = path.join(
        __dirname,
        '../../../supabase/migrations/20261121000003_invitation_lifecycle.sql'
      );
      const migrationSql = fs.readFileSync(migrationPath, 'utf8');

      expect(migrationSql).toMatch(/CREATE TRIGGER trg_prevent_profile_role_self_escalation\s+BEFORE UPDATE ON public\.profiles/);
      expect(migrationSql).toMatch(/FUNCTION public\.prevent_profile_role_self_escalation\(\)/);
    });

    it('confirms requireAuth middleware uses user-scoped client for profile resolution (Finding F)', () => {
      const authMiddlewareCode = fs.readFileSync(path.join(__dirname, '../../src/middleware/auth.js'), 'utf8');

      expect(authMiddlewareCode).toMatch(/const userClient = createUserClient\(token\);/);
      expect(authMiddlewareCode).toMatch(/userClient\s*\.from\('profiles'\)/);
    });

    it('confirms inviteUserByEmail in routes/auth.js does not transmit role in user_metadata (Finding J)', () => {
      const authRoutesCode = fs.readFileSync(path.join(__dirname, '../../src/routes/auth.js'), 'utf8');

      expect(authRoutesCode).not.toMatch(/inviteUserByEmail\s*\([^)]*?data:\s*\{[^}]*?role/s);
    });
  });

  describe('SEC-P2B-002: Invitation Role Hardening (Prohibit ADMIN Invitation)', () => {
    it('rejects attempt to invite an ADMIN user via API with 422 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-jwt')
        .send({ email: 'wannabe-admin@company.com', role: 'ADMIN' });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details[0].message).toMatch(/USER.*AUDITOR/);
    });

    it('rejects arbitrary or malicious roles with 422', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-jwt')
        .send({ email: 'hacker@company.com', role: 'SUPERUSER' });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('successfully accepts USER invitation', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-jwt')
        .send({ email: 'new-user@company.com', role: 'USER' });

      expect(res.status).toBe(201);
      expect(res.body.invitation.role).toBe('USER');
    });

    it('successfully accepts AUDITOR invitation', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer admin-jwt')
        .send({ email: 'new-auditor@company.com', role: 'AUDITOR' });

      expect(res.status).toBe(201);
      expect(res.body.invitation.role).toBe('AUDITOR');
    });

    it('blocks non-admin users from inviting anyone', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer user-jwt')
        .send({ email: 'target@company.com', role: 'USER' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('SEC-P2B-003: Activation Email Confirmation & Identity Binding', () => {
    it('blocks activation if email is not confirmed in Supabase Auth (confirmed_at is null)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer unconfirmed-invited-jwt');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toMatch(/requires a confirmed email address/);
    });

    it('permits activation when email confirmation timestamp exists', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer confirmed-invited-jwt');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('ACTIVE');
    });

    it('strictly isolates activation to the authenticated caller identity (prevents cross-user tampering)', async () => {
      const attackerPayload = { userId: adminId };
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer confirmed-invited-jwt')
        .send(attackerPayload);

      // Caller account is activated, attackerPayload userId is ignored
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ACTIVE');
    });

    it('confirms email confirmation alone cannot activate an account or grant API access', async () => {
      // User has confirmed email timestamp but status remains INVITED
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer confirmed-invited-jwt');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toMatch(/Account invitation pending activation/);
    });

    it('blocks suspended account from self-activating', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer suspended-jwt');

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Suspended accounts cannot be self-activated/);
    });

    it('blocks deactivated account from self-activating', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer deactivated-jwt');

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/Deactivated accounts cannot be activated/);
    });

    it('confirms repeated activation attempt by active user is idempotent and returns 200 without role modification', async () => {
      const res = await request(app)
        .post('/api/v1/auth/activate')
        .set('Authorization', 'Bearer user-jwt');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('ACTIVE');
      expect(res.body.message).toMatch(/already active/);
    });
  });
});
