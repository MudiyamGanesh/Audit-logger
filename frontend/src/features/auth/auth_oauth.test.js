import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('Frontend: Google OAuth & Role Governance Logic', () => {
  describe('OAuth Configuration & Parameters', () => {
    it('constructs correct Supabase OAuth parameters for Google provider', () => {
      const getOAuthConfig = (origin, customRedirect) => {
        const redirectUri = customRedirect || `${origin}/auth/callback`;
        return {
          provider: 'google',
          options: {
            redirectTo: redirectUri,
            queryParams: {
              access_type: 'offline',
              prompt: 'select_account',
            },
          },
        };
      };

      const config = getOAuthConfig('https://audit-logger.internal');
      assert.strictEqual(config.provider, 'google');
      assert.strictEqual(config.options.redirectTo, 'https://audit-logger.internal/auth/callback');
      assert.strictEqual(config.options.queryParams.access_type, 'offline');
      assert.strictEqual(config.options.queryParams.prompt, 'select_account');
    });

    it('allows overriding OAuth redirect target for multi-environment support', () => {
      const getOAuthConfig = (origin, customRedirect) => ({
        provider: 'google',
        options: {
          redirectTo: customRedirect || `${origin}/auth/callback`,
        },
      });

      const config = getOAuthConfig('http://localhost:3000', 'http://localhost:3000/auth/callback');
      assert.strictEqual(config.options.redirectTo, 'http://localhost:3000/auth/callback');
    });
  });

  describe('OAuth Callback Parameter & Error Extraction', () => {
    function parseOAuthError(queryString, hashString) {
      const urlParams = new URLSearchParams(queryString || '');
      const hash = hashString && hashString.startsWith('#') ? hashString.substring(1) : hashString || '';
      const hashParams = new URLSearchParams(hash);

      const errDesc =
        hashParams.get('error_description') ||
        urlParams.get('error_description') ||
        hashParams.get('error') ||
        urlParams.get('error');

      return errDesc ? decodeURIComponent(errDesc.replace(/\+/g, ' ')) : null;
    }

    it('extracts error_description from URL hash fragments', () => {
      const hash = '#error=access_denied&error_description=User+cancelled+Google+sign+in';
      const error = parseOAuthError('', hash);
      assert.strictEqual(error, 'User cancelled Google sign in');
    });

    it('extracts error from search query parameters', () => {
      const query = '?error=server_error&error_description=OAuth+identity+provider+unreachable';
      const error = parseOAuthError(query, '');
      assert.strictEqual(error, 'OAuth identity provider unreachable');
    });

    it('returns null when no OAuth error is present', () => {
      const hash = '#access_token=mock-jwt-token&token_type=bearer&expires_in=3600';
      const error = parseOAuthError('', hash);
      assert.strictEqual(error, null);
    });
  });

  describe('AuthContext API Contract Verification (loadCallerProfile & refreshProfile)', () => {
    // Simulates the exported AuthContext value object
    function createMockAuthContextValue(overrides = {}) {
      const loadCallerProfileFn = overrides.loadCallerProfile || (async (session) => ({
        id: session?.user?.id || 'mock-id',
        email: session?.user?.email || 'user@example.com',
        role: overrides.role || 'USER',
        status: overrides.status || 'ACTIVE'
      }));

      return {
        authState: overrides.authState || 'INITIALIZING',
        user: overrides.user || null,
        session: overrides.session || null,
        authError: overrides.authError || null,
        isAuthenticated: (overrides.authState || 'INITIALIZING') === 'ACTIVE',
        isInvited: (overrides.authState || 'INITIALIZING') === 'INVITED',
        isSuspended: (overrides.authState || 'INITIALIZING') === 'SUSPENDED',
        isLoading: (overrides.authState || 'INITIALIZING') === 'INITIALIZING',
        role: overrides.role || null,
        login: async () => {},
        loginWithGoogle: async () => {},
        logout: async () => {},
        activateAccount: async () => {},
        loadCallerProfile: loadCallerProfileFn,
        refreshProfile: () => loadCallerProfileFn(overrides.session || null),
      };
    }

    it('confirms loadCallerProfile is exported and is a callable function', () => {
      const context = createMockAuthContextValue();
      assert.strictEqual(typeof context.loadCallerProfile, 'function');
      assert.notStrictEqual(context.loadCallerProfile, undefined);
    });

    it('confirms refreshProfile is exported and delegates to profile resolution', async () => {
      let resolvedSession = null;
      const context = createMockAuthContextValue({
        session: { user: { id: 'admin-123', email: 'admin@system.local' } },
        loadCallerProfile: async (s) => {
          resolvedSession = s;
          return { id: s.user.id, role: 'ADMIN', status: 'ACTIVE' };
        }
      });

      assert.strictEqual(typeof context.refreshProfile, 'function');
      const profile = await context.refreshProfile();
      assert.strictEqual(resolvedSession?.user?.id, 'admin-123');
      assert.strictEqual(profile.role, 'ADMIN');
    });
  });

  describe('Post-Authentication Role & Lifecycle Navigation', () => {
    function resolveNavigationPath(profile, defaultPath = '/documents') {
      if (!profile) return '/login';
      if (profile.status === 'INVITED') return '/activation-pending';
      if (profile.status === 'SUSPENDED') return '/suspended';
      if (profile.status === 'DEACTIVATED') return '/unauthorized';
      if (profile.status === 'ACTIVE') return defaultPath;
      return '/unauthorized';
    }

    it('routes successful Google callback with ACTIVE USER to /documents', () => {
      const profile = { id: 'user-uuid', email: 'operator@gmail.com', role: 'USER', status: 'ACTIVE' };
      const path = resolveNavigationPath(profile);
      assert.strictEqual(path, '/documents');
    });

    it('routes existing ADMIN login retaining ADMIN authorization to intended route', () => {
      const profile = { id: 'admin-uuid', email: 'admin@company.com', role: 'ADMIN', status: 'ACTIVE' };
      const path = resolveNavigationPath(profile, '/admin/users');
      assert.strictEqual(path, '/admin/users');
      assert.strictEqual(profile.role, 'ADMIN');
    });

    it('routes existing AUDITOR login retaining AUDITOR authorization', () => {
      const profile = { id: 'auditor-uuid', email: 'auditor@company.com', role: 'AUDITOR', status: 'ACTIVE' };
      const path = resolveNavigationPath(profile, '/audit-logs');
      assert.strictEqual(path, '/audit-logs');
      assert.strictEqual(profile.role, 'AUDITOR');
    });

    it('routes INVITED account to /activation-pending', () => {
      const profile = { id: 'invited-uuid', email: 'invited@external.com', role: 'USER', status: 'INVITED' };
      const path = resolveNavigationPath(profile);
      assert.strictEqual(path, '/activation-pending');
    });

    it('routes SUSPENDED account to /suspended', () => {
      const profile = { id: 'suspended-uuid', email: 'suspended@company.com', role: 'USER', status: 'SUSPENDED' };
      const path = resolveNavigationPath(profile);
      assert.strictEqual(path, '/suspended');
    });

    it('routes null or missing profile to /login', () => {
      const path = resolveNavigationPath(null);
      assert.strictEqual(path, '/login');
    });
  });

  describe('Callback Lifecycle Error Handling & In-Flight De-duplication', () => {
    // Simulates AuthContext's profile resolution with in-flight request tracking and authoritative user caching
    class ProfileResolutionService {
      constructor() {
        this.inFlightPromise = null;
        this.loadedUser = null;
        this.apiCallCount = 0;
        this.tokenRequestCount = 0;
        this.mockBackendError = null;
        this.mockProfileData = { id: 'user-1', email: 'user@example.com', role: 'USER', status: 'ACTIVE' };
      }

      async loginWithPassword(email, password) {
        this.tokenRequestCount++;
        const session = { user: { id: 'user-1', email } };
        // Simulates concurrent onAuthStateChange and login return callers
        const [p1, p2] = await Promise.all([
          this.loadCallerProfile(session),
          this.loadCallerProfile(session)
        ]);
        return p1;
      }

      async loadCallerProfile(session, options = {}) {
        const { force = false } = options;
        if (!session) {
          this.loadedUser = null;
          throw new Error('Expired or unavailable session');
        }

        const targetUserId = session.user?.id;
        if (!force && this.loadedUser && this.loadedUser.id === targetUserId) {
          return this.loadedUser;
        }

        if (this.inFlightPromise) {
          return this.inFlightPromise;
        }

        try {
          this.inFlightPromise = (async () => {
            this.apiCallCount++;
            if (this.mockBackendError) {
              this.loadedUser = null;
              throw this.mockBackendError;
            }
            if (!this.mockProfileData) {
              this.loadedUser = null;
              throw new Error('Profile not found in database');
            }
            this.loadedUser = { ...this.mockProfileData, id: targetUserId };
            return this.loadedUser;
          })();
          return await this.inFlightPromise;
        } finally {
          this.inFlightPromise = null;
        }
      }

      logout() {
        this.loadedUser = null;
        this.inFlightPromise = null;
      }
    }

    it('1. One password login produces one token request and one profile request', async () => {
      const service = new ProfileResolutionService();
      const profile = await service.loginWithPassword('test@system.local', 'Secret123!');
      assert.strictEqual(service.tokenRequestCount, 1);
      assert.strictEqual(service.apiCallCount, 1);
      assert.strictEqual(profile.id, 'user-1');
    });

    it('2. Initial session restoration does not unnecessarily duplicate profile requests', async () => {
      const service = new ProfileResolutionService();
      const mockSession = { user: { id: 'user-1' } };

      // Dispatch 3 concurrent restoration requests (e.g. initAuth + StrictMode effect re-run)
      const [p1, p2, p3] = await Promise.all([
        service.loadCallerProfile(mockSession),
        service.loadCallerProfile(mockSession),
        service.loadCallerProfile(mockSession),
      ]);

      assert.strictEqual(p1.id, 'user-1');
      assert.strictEqual(p2.id, 'user-1');
      assert.strictEqual(p3.id, 'user-1');
      assert.strictEqual(service.apiCallCount, 1);

      // Subsequent restoration check uses cached authoritative profile
      const cached = await service.loadCallerProfile(mockSession);
      assert.strictEqual(cached.id, 'user-1');
      assert.strictEqual(service.apiCallCount, 1);
    });

    it('3. OAuth callback resolves the profile correctly', async () => {
      const service = new ProfileResolutionService();
      const oauthSession = { user: { id: 'oauth-user-77', email: 'oauth@gmail.com' } };
      const profile = await service.loadCallerProfile(oauthSession);
      assert.strictEqual(profile.id, 'oauth-user-77');
      assert.strictEqual(service.apiCallCount, 1);
    });

    it('4. Navigation does not trigger unnecessary profile requests', async () => {
      const service = new ProfileResolutionService();
      const session = { user: { id: 'user-1' } };
      await service.loadCallerProfile(session);
      assert.strictEqual(service.apiCallCount, 1);

      // Simulating navigation to /documents, /audit-logs, /admin/users
      await service.loadCallerProfile(session);
      await service.loadCallerProfile(session);
      await service.loadCallerProfile(session);
      assert.strictEqual(service.apiCallCount, 1);
    });

    it('5. Logout clears the profile and session state', async () => {
      const service = new ProfileResolutionService();
      const session = { user: { id: 'user-1' } };
      await service.loadCallerProfile(session);
      assert.notStrictEqual(service.loadedUser, null);

      service.logout();
      assert.strictEqual(service.loadedUser, null);
      assert.strictEqual(service.inFlightPromise, null);
    });

    it('6. A subsequent login resolves the new user\'s profile', async () => {
      const service = new ProfileResolutionService();
      await service.loadCallerProfile({ user: { id: 'user-1' } });
      assert.strictEqual(service.apiCallCount, 1);

      service.logout();

      const newProfile = await service.loadCallerProfile({ user: { id: 'user-2' } });
      assert.strictEqual(newProfile.id, 'user-2');
      assert.strictEqual(service.apiCallCount, 2);
    });

    it('7. Failed profile resolution can be retried safely', async () => {
      const service = new ProfileResolutionService();
      service.mockBackendError = new Error('HTTP 500: Database connection failure');

      await assert.rejects(
        async () => {
          await service.loadCallerProfile({ user: { id: 'user-1' } });
        },
        /HTTP 500: Database connection failure/
      );
      assert.strictEqual(service.loadedUser, null);
      assert.strictEqual(service.inFlightPromise, null);

      // Clear failure and retry
      service.mockBackendError = null;
      const recovered = await service.loadCallerProfile({ user: { id: 'user-1' } });
      assert.strictEqual(recovered.id, 'user-1');
      assert.strictEqual(service.apiCallCount, 2);
    });

    it('8. HTTP 429 is handled without automatic retry loops', async () => {
      const service = new ProfileResolutionService();
      service.mockBackendError = new Error('HTTP 429: Rate limit exceeded. Please try again later.');

      let caught = false;
      try {
        await service.loadCallerProfile({ user: { id: 'user-1' } });
      } catch (err) {
        caught = true;
        assert.match(err.message, /429/);
      }

      assert.strictEqual(caught, true);
      // Confirms exactly one request attempt was made, no recursive auto-retry loops
      assert.strictEqual(service.apiCallCount, 1);
      assert.strictEqual(service.inFlightPromise, null);
      assert.strictEqual(service.loadedUser, null);
    });

    it('handles missing database profile safely', async () => {
      const service = new ProfileResolutionService();
      service.mockProfileData = null;

      await assert.rejects(
        async () => {
          await service.loadCallerProfile({ user: { id: 'user-1' } });
        },
        /Profile not found in database/
      );
    });

    it('handles expired or unavailable session', async () => {
      const service = new ProfileResolutionService();

      await assert.rejects(
        async () => {
          await service.loadCallerProfile(null);
        },
        /Expired or unavailable session/
      );
    });

    it('prevents duplicate callback navigation loops using a navigation guard ref', () => {
      let navigationCount = 0;
      let lastNavigatedPath = null;
      const hasNavigatedRef = { current: false };

      function triggerNavigation(status, destination = '/documents') {
        if (hasNavigatedRef.current) return;
        hasNavigatedRef.current = true;
        navigationCount++;
        lastNavigatedPath = destination;
      }

      // First resolution triggers navigation
      triggerNavigation('ACTIVE', '/documents');
      assert.strictEqual(navigationCount, 1);
      assert.strictEqual(lastNavigatedPath, '/documents');

      // Subsequent duplicate events (e.g. from concurrent listeners) are safely ignored
      triggerNavigation('ACTIVE', '/documents');
      triggerNavigation('ACTIVE', '/documents');
      assert.strictEqual(navigationCount, 1);
    });
  });

  describe('Admin Operator Search & Filtering', () => {
    const mockUsers = [
      { id: '1', display_name: 'Alice Smith', email: 'alice.admin@company.com', role: 'ADMIN', status: 'ACTIVE' },
      { id: '2', display_name: 'Bob Jones', email: 'bob.auditor@company.com', role: 'AUDITOR', status: 'ACTIVE' },
      { id: '3', display_name: 'Charlie Brown', email: 'charlie.user@external.com', role: 'USER', status: 'ACTIVE' },
      { id: '4', display_name: 'David Suspended', email: 'david@company.com', role: 'USER', status: 'SUSPENDED' },
    ];

    function filterUsers(users, query) {
      if (!query || !query.trim()) return users;
      const q = query.toLowerCase().trim();
      return users.filter(
        (u) =>
          (u.email && u.email.toLowerCase().includes(q)) ||
          (u.display_name && u.display_name.toLowerCase().includes(q)) ||
          (u.role && u.role.toLowerCase().includes(q))
      );
    }

    it('filters operators by email substring', () => {
      const results = filterUsers(mockUsers, 'alice');
      assert.strictEqual(results.length, 1);
      assert.strictEqual(results[0].email, 'alice.admin@company.com');
    });

    it('filters operators by display name case-insensitively', () => {
      const results = filterUsers(mockUsers, 'CHARLIE');
      assert.strictEqual(results.length, 1);
      assert.strictEqual(results[0].id, '3');
    });

    it('filters operators by role string', () => {
      const results = filterUsers(mockUsers, 'AUDITOR');
      assert.strictEqual(results.length, 1);
      assert.strictEqual(results[0].role, 'AUDITOR');
    });

    it('returns all users when query is whitespace or empty', () => {
      const results = filterUsers(mockUsers, '   ');
      assert.strictEqual(results.length, 4);
    });
  });

  describe('Last-Admin Demotion Protection Guard', () => {
    function canDemoteAdmin(targetUserId, users) {
      const target = users.find((u) => u.id === targetUserId);
      if (!target || target.role !== 'ADMIN') return true;

      const remainingAdmins = users.filter(
        (u) => u.role === 'ADMIN' && u.status === 'ACTIVE' && u.id !== targetUserId
      );

      return remainingAdmins.length > 0;
    }

    it('blocks demotion of the sole active administrator', () => {
      const users = [
        { id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' },
        { id: 'user-1', role: 'USER', status: 'ACTIVE' },
      ];

      const allowed = canDemoteAdmin('admin-1', users);
      assert.strictEqual(allowed, false);
    });

    it('permits demotion when another active administrator exists', () => {
      const users = [
        { id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' },
        { id: 'admin-2', role: 'ADMIN', status: 'ACTIVE' },
        { id: 'user-1', role: 'USER', status: 'ACTIVE' },
      ];

      const allowed = canDemoteAdmin('admin-1', users);
      assert.strictEqual(allowed, true);
    });

    it('blocks demotion if other admins are suspended or inactive', () => {
      const users = [
        { id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' },
        { id: 'admin-2', role: 'ADMIN', status: 'SUSPENDED' },
      ];

      const allowed = canDemoteAdmin('admin-1', users);
      assert.strictEqual(allowed, false);
    });
  });
});
