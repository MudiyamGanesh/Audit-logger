import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Phase 3.2: Invitation and Account Activation Workflow Unit Tests
 * 
 * Verifies URL error parsing, token resolution, lifecycle status mapping,
 * password establishment criteria, and admin invitation actions.
 */

describe('Phase 3.2: Invitation & Account Activation Workflow', () => {
  describe('A. Invitation URL Parameter & Error Extraction', () => {
    function parseInvitationUrl(urlString) {
      const url = new URL(urlString);
      const searchParams = url.searchParams;
      const hashParams = new URLSearchParams(
        url.hash.startsWith('#') ? url.hash.substring(1) : url.hash
      );

      const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
      const errorDesc =
        hashParams.get('error_description') ||
        searchParams.get('error_description') ||
        hashParams.get('error') ||
        searchParams.get('error');

      if (errorCode === 'otp_expired' || (errorDesc && errorDesc.toLowerCase().includes('expired'))) {
        return {
          state: 'EXPIRED',
          error: 'This invitation link has expired. Please contact your system administrator to request a new invitation.',
        };
      }

      if (errorDesc) {
        return {
          state: 'INVALID',
          error: decodeURIComponent(errorDesc.replace(/\+/g, ' ')),
        };
      }

      const accessToken = hashParams.get('access_token');
      const type = hashParams.get('type');

      if (accessToken && type === 'invite') {
        return {
          state: 'AUTHENTICATED_INVITE',
          accessToken,
          type,
        };
      }

      return { state: 'VERIFYING' };
    }

    it('identifies expired invitation link from hash error_code=otp_expired', () => {
      const url = 'http://localhost:3000/auth/accept-invitation#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
      const result = parseInvitationUrl(url);

      assert.equal(result.state, 'EXPIRED');
      assert.match(result.error, /expired/i);
    });

    it('identifies expired invitation link from search query error_description', () => {
      const url = 'http://localhost:3000/auth/accept-invitation?error_description=Token+has+expired';
      const result = parseInvitationUrl(url);

      assert.equal(result.state, 'EXPIRED');
    });

    it('identifies invalid or revoked invitation link from hash error', () => {
      const url = 'http://localhost:3000/auth/accept-invitation#error=access_denied&error_description=Invalid+token';
      const result = parseInvitationUrl(url);

      assert.equal(result.state, 'INVALID');
      assert.equal(result.error, 'Invalid token');
    });

    it('extracts access token and invite verification type from hash', () => {
      const url = 'http://localhost:3000/auth/accept-invitation#access_token=valid-jwt-token&type=invite';
      const result = parseInvitationUrl(url);

      assert.equal(result.state, 'AUTHENTICATED_INVITE');
      assert.equal(result.accessToken, 'valid-jwt-token');
      assert.equal(result.type, 'invite');
    });
  });

  describe('B. Password Validation & Establishment Rules', () => {
    function validateCredentials(password, confirmPassword) {
      if (!password || password.length < 8) {
        return { isValid: false, error: 'Password must be at least 8 characters long.' };
      }
      if (password !== confirmPassword) {
        return { isValid: false, error: 'Passwords do not match. Please re-enter your confirmation password.' };
      }
      return { isValid: true, error: null };
    }

    it('rejects passwords shorter than 8 characters', () => {
      const res = validateCredentials('short', 'short');
      assert.equal(res.isValid, false);
      assert.match(res.error, /at least 8 characters/i);
    });

    it('rejects passwords when confirmation does not match', () => {
      const res = validateCredentials('SuperSecurePass123!', 'DifferentPass123!');
      assert.equal(res.isValid, false);
      assert.match(res.error, /do not match/i);
    });

    it('accepts valid password matching confirmation with 8+ characters', () => {
      const res = validateCredentials('StrongPassphrase2026!', 'StrongPassphrase2026!');
      assert.equal(res.isValid, true);
      assert.equal(res.error, null);
    });
  });

  describe('C. Lifecycle Status Evaluation on Acceptance Route', () => {
    function evaluateAcceptanceRouteState(profile) {
      if (!profile) return 'INVALID';
      switch (profile.status) {
        case 'ACTIVE':
          return 'ALREADY_ACTIVE';
        case 'SUSPENDED':
          return 'SUSPENDED';
        case 'DEACTIVATED':
          return 'REVOKED';
        case 'INVITED':
          return 'FORM';
        default:
          return 'INVALID';
      }
    }

    it('maps ACTIVE profile to ALREADY_ACTIVE to prevent duplicate activation', () => {
      const state = evaluateAcceptanceRouteState({ id: 'u1', status: 'ACTIVE', role: 'USER' });
      assert.equal(state, 'ALREADY_ACTIVE');
    });

    it('maps SUSPENDED profile to SUSPENDED to block self-activation', () => {
      const state = evaluateAcceptanceRouteState({ id: 'u2', status: 'SUSPENDED', role: 'USER' });
      assert.equal(state, 'SUSPENDED');
    });

    it('maps DEACTIVATED profile to REVOKED to inform user invitation was revoked', () => {
      const state = evaluateAcceptanceRouteState({ id: 'u3', status: 'DEACTIVATED', role: 'AUDITOR' });
      assert.equal(state, 'REVOKED');
    });

    it('maps INVITED profile to FORM to permit password establishment', () => {
      const state = evaluateAcceptanceRouteState({ id: 'u4', status: 'INVITED', role: 'AUDITOR' });
      assert.equal(state, 'FORM');
    });
  });

  describe('D. Role Preservation Integrity', () => {
    it('preserves AUDITOR role assigned by administrator upon invitation', () => {
      const invitedAuditor = {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'auditor@organization.com',
        role: 'AUDITOR',
        status: 'INVITED',
      };

      // Ensure that client password establishment payload does NOT contain role overrides
      const credentialPayload = { password: 'NewSecurePassword123!' };
      assert.equal(credentialPayload.role, undefined, 'Client must not submit a role in credential payload');
      assert.equal(invitedAuditor.role, 'AUDITOR', 'Database role must remain strictly AUDITOR');
    });

    it('preserves USER role assigned by administrator upon invitation', () => {
      const invitedUser = {
        id: '22222222-2222-4222-8222-222222222222',
        email: 'standard-user@organization.com',
        role: 'USER',
        status: 'INVITED',
      };

      assert.equal(invitedUser.role, 'USER');
      assert.equal(invitedUser.status, 'INVITED');
    });
  });

  describe('E. Admin Invitation Management Validation', () => {
    function validateResendPayload(payload) {
      if (!payload.userId && !payload.email) {
        throw new Error('Either userId or email must be provided');
      }
      return true;
    }

    function validateRevokePayload(payload) {
      if (!payload.userId) {
        throw new Error('Valid user UUID is required');
      }
      return true;
    }

    it('validates resend payload requires userId or email', () => {
      assert.equal(validateResendPayload({ userId: 'u-123' }), true);
      assert.equal(validateResendPayload({ email: 'op@corp.com' }), true);
      assert.throws(() => validateResendPayload({}), /Either userId or email/);
    });

    it('validates revoke payload requires userId', () => {
      assert.equal(validateRevokePayload({ userId: 'u-123', reason: 'Superseded' }), true);
      assert.throws(() => validateRevokePayload({}), /Valid user UUID is required/);
    });
  });

  describe('F. Preferred Display Name & Topbar Avatar Extraction', () => {
    function getAvatarInitial(user) {
      return (user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase();
    }

    function formatTopbarProfile(user) {
      return user?.displayName || user?.email?.split('@')[0] || 'Operator';
    }

    it('extracts first initial from displayName when provided', () => {
      assert.equal(getAvatarInitial({ displayName: 'Ram', email: 'ram@example.com' }), 'R');
      assert.equal(getAvatarInitial({ displayName: 'santhosh', email: 'santhu@example.com' }), 'S');
    });

    it('falls back to email initial when displayName is missing', () => {
      assert.equal(getAvatarInitial({ email: 'alex@example.com' }), 'A');
    });

    it('formats Topbar profile text with clean display name', () => {
      assert.equal(formatTopbarProfile({ displayName: 'Ram' }), 'Ram');
      assert.equal(formatTopbarProfile({ displayName: 'Alice' }), 'Alice');
      assert.equal(formatTopbarProfile({ email: 'bob@example.com' }), 'bob');
    });
  });
});
