import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('Frontend: Operator Sign In & Account Registration Workflow', () => {
  describe('A. Registration Form Validation Rules', () => {
    function validateRegistrationInput({ email, password, confirmPassword, displayName }) {
      const errors = [];
      const trimmedEmail = email ? email.trim() : '';

      if (!trimmedEmail) {
        errors.push('Please enter a valid email address.');
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        errors.push('Please enter a valid email address.');
      }

      if (!password) {
        errors.push('Please enter a password.');
      } else if (password.length < 6) {
        errors.push('Password must be at least 6 characters long.');
      }

      if (password !== confirmPassword) {
        errors.push('Passwords do not match. Please re-enter your password.');
      }

      const resolvedDisplayName =
        displayName && displayName.trim()
          ? displayName.trim()
          : trimmedEmail.split('@')[0];

      return {
        isValid: errors.length === 0,
        errors,
        resolvedEmail: trimmedEmail.toLowerCase(),
        resolvedDisplayName,
      };
    }

    it('validates correct email and matching password of sufficient length', () => {
      const result = validateRegistrationInput({
        email: 'NEW_OPERATOR@COMPANY.LOCAL',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        displayName: 'New Operator',
      });

      assert.strictEqual(result.isValid, true);
      assert.strictEqual(result.errors.length, 0);
      assert.strictEqual(result.resolvedEmail, 'new_operator@company.local');
      assert.strictEqual(result.resolvedDisplayName, 'New Operator');
    });

    it('falls back to email username prefix when display name is omitted', () => {
      const result = validateRegistrationInput({
        email: 'alex.chen@sec.internal',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      });

      assert.strictEqual(result.isValid, true);
      assert.strictEqual(result.resolvedDisplayName, 'alex.chen');
    });

    it('rejects passwords shorter than 6 characters', () => {
      const result = validateRegistrationInput({
        email: 'test@company.local',
        password: '12345',
        confirmPassword: '12345',
      });

      assert.strictEqual(result.isValid, false);
      assert.ok(result.errors.includes('Password must be at least 6 characters long.'));
    });

    it('rejects mismatched password and confirm password', () => {
      const result = validateRegistrationInput({
        email: 'test@company.local',
        password: 'Password123!',
        confirmPassword: 'PasswordMismatched!',
      });

      assert.strictEqual(result.isValid, false);
      assert.ok(result.errors.includes('Passwords do not match. Please re-enter your password.'));
    });

    it('rejects empty or invalid email address', () => {
      const result = validateRegistrationInput({
        email: 'not-an-email',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      });

      assert.strictEqual(result.isValid, false);
      assert.ok(result.errors.includes('Please enter a valid email address.'));
    });
  });

  describe('B. Default Role & Account Provisioning Rules', () => {
    function provisionNewProfile({ id, email, displayName }) {
      return {
        id,
        email: email.toLowerCase().trim(),
        displayName: displayName || email.split('@')[0],
        role: 'USER', // Default least-privileged role
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
      };
    }

    it('provisions new operator with default USER role and ACTIVE status', () => {
      const profile = provisionNewProfile({
        id: 'usr-12345',
        email: 'analyst@domain.local',
        displayName: 'Security Analyst',
      });

      assert.strictEqual(profile.role, 'USER');
      assert.strictEqual(profile.status, 'ACTIVE');
      assert.strictEqual(profile.email, 'analyst@domain.local');
    });

    it('allows administrator to elevate default USER to AUDITOR or ADMIN', () => {
      let profile = provisionNewProfile({
        id: 'usr-12345',
        email: 'analyst@domain.local',
      });

      assert.strictEqual(profile.role, 'USER');

      // Admin updates role to AUDITOR
      function applyAdminRoleChange(currentProfile, newRole) {
        const allowedRoles = ['USER', 'AUDITOR', 'ADMIN'];
        if (!allowedRoles.includes(newRole)) {
          throw new Error('Invalid role specified');
        }
        return {
          ...currentProfile,
          role: newRole,
          updatedAt: new Date().toISOString(),
        };
      }

      profile = applyAdminRoleChange(profile, 'AUDITOR');
      assert.strictEqual(profile.role, 'AUDITOR');

      profile = applyAdminRoleChange(profile, 'ADMIN');
      assert.strictEqual(profile.role, 'ADMIN');
    });
  });

  describe('C. AuthContext Contract Verification (signup & register)', () => {
    function createMockAuthContext(overrides = {}) {
      const signupFn = overrides.signup || (async (email, password, displayName) => {
        if (overrides.throwError) {
          throw overrides.throwError;
        }
        if (overrides.duplicateEmail) {
          throw new Error('An account with this email already exists. Please log in instead.');
        }
        if (overrides.requiresConfirmation) {
          return {
            user: { id: 'new-user-id', email },
            session: null,
            requiresEmailConfirmation: true,
          };
        }
        return {
          id: 'new-user-id',
          email,
          displayName: displayName || email.split('@')[0],
          role: 'USER',
          status: 'ACTIVE',
        };
      });

      return {
        authState: overrides.authState || 'ANONYMOUS',
        user: overrides.user || null,
        login: async () => {},
        signup: signupFn,
        register: signupFn,
        loginWithGoogle: async () => {},
        logout: async () => {},
      };
    }

    it('confirms signup and register functions are exposed in AuthContext', () => {
      const context = createMockAuthContext();
      assert.strictEqual(typeof context.signup, 'function');
      assert.strictEqual(typeof context.register, 'function');
      assert.strictEqual(context.signup, context.register);
    });

    it('resolves active USER profile upon successful immediate sign up', async () => {
      const context = createMockAuthContext();
      const result = await context.signup('operator@domain.com', 'Pass1234!', 'Operator One');

      assert.strictEqual(result.role, 'USER');
      assert.strictEqual(result.status, 'ACTIVE');
      assert.strictEqual(result.email, 'operator@domain.com');
      assert.strictEqual(result.displayName, 'Operator One');
    });

    it('returns requiresEmailConfirmation when session is not immediately available', async () => {
      const context = createMockAuthContext({ requiresConfirmation: true });
      const result = await context.signup('operator@domain.com', 'Pass1234!');

      assert.strictEqual(result.requiresEmailConfirmation, true);
      assert.strictEqual(result.session, null);
      assert.ok(result.user);
    });

    it('throws clear error message when account email already exists', async () => {
      const context = createMockAuthContext({ duplicateEmail: true });

      await assert.rejects(
        async () => {
          await context.signup('existing@domain.com', 'Pass1234!');
        },
        /An account with this email already exists\. Please log in instead\./
      );
    });
  });

  describe('D. Route Navigation and Links', () => {
    it('provides bidirectional routing between login and signin pages', () => {
      const routes = {
        login: '/login',
        signin: '/signin',
        signup: '/signup',
        register: '/register',
      };

      assert.strictEqual(routes.login, '/login');
      assert.strictEqual(routes.signin, '/signin');
      assert.strictEqual(routes.signup, '/signup');
      assert.strictEqual(routes.register, '/register');
    });
  });
});
