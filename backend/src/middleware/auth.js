/**
 * Authentication and Role-Based Authorization Middleware
 * 
 * Rules:
 * 1. Supabase Auth is the identity provider.
 * 2. Verifies Bearer JWT tokens via Supabase Auth API before granting access.
 * 3. Never trusts client-supplied user IDs, roles, or status headers.
 * 4. Resolves authoritative identity, role (ADMIN, AUDITOR, USER), and status (INVITED, ACTIVE, SUSPENDED)
 *    from the PostgreSQL profiles table.
 * 5. Attaches verified user context (req.user) and scopes user Supabase client (req.supabase)
 *    preserving the caller's JWT for RLS and audit attribution.
 */

const { UnauthorizedError, ForbiddenError } = require('../utils/errors');
const { getAnonClient, getServiceRoleClient, createUserClient } = require('../config/supabase');
const { logger } = require('../utils/logger');

// Mock user resolver hook for deterministic unit testing
let mockUserResolver = null;

function setMockUserResolver(fn) {
  mockUserResolver = fn;
}

/**
 * Verifies Supabase Bearer JWT and establishes verified request context
 */
async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Authentication token required');
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      throw new UnauthorizedError('Authentication token missing or empty');
    }

    let authUser = null;

    // Check for test mock resolver in test environment
    if (process.env.NODE_ENV === 'test' && typeof mockUserResolver === 'function') {
      const mockResult = await mockUserResolver(token);
      if (!mockResult) {
        throw new UnauthorizedError('Invalid or expired authentication token');
      }
      authUser = mockResult.authUser;
      req.user = {
        ...mockResult.profile,
        confirmedAt: mockResult.authUser?.confirmed_at || mockResult.profile?.confirmedAt || null,
        invitedAt: mockResult.authUser?.invited_at || mockResult.profile?.invitedAt || null
      };
      req.token = token;
      try {
        req.supabase = mockResult.supabase || createUserClient(token);
      } catch {
        req.supabase = null;
      }
      return next();
    }

    // 1. Verify token with Supabase Auth
    const anonClient = getAnonClient();
    const { data: authData, error: authError } = await anonClient.auth.getUser(token);

    if (authError || !authData?.user) {
      logger.warn(`Failed token verification: ${authError?.message || 'User not found'}`);
      throw new UnauthorizedError('Invalid or expired authentication token');
    }

    authUser = authData.user;

    // 2. Create user-scoped Supabase client that carries caller JWT context
    const userClient = createUserClient(token);

    // 3. Resolve user's own profile using user-scoped client (adhering strictly to RLS)
    const { data: profile, error: profileError } = await userClient
      .from('profiles')
      .select('id, email, display_name, role, status')
      .eq('id', authUser.id)
      .single();

    if (profileError || !profile) {
      logger.warn(`Authenticated user ${authUser.id} has no accessible profile: ${profileError?.message || 'not found'}`);
      throw new UnauthorizedError('User profile not found or uninitialized');
    }

    // 4. Attach trusted context
    req.user = {
      id: profile.id,
      email: profile.email,
      displayName: profile.display_name,
      role: profile.role,
      status: profile.status,
      confirmedAt: authUser.confirmed_at || authUser.email_confirmed_at || null,
      invitedAt: authUser.invited_at || null,
      authMetadata: authUser.app_metadata || {}
    };

    req.token = token;
    req.supabase = userClient;

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Enforces that authenticated user has ACTIVE account lifecycle status
 */
function requireActiveUser(req, res, next) {
  if (!req.user) {
    return next(new UnauthorizedError('Authentication required'));
  }

  const { status } = req.user;

  if (status === 'ACTIVE') {
    return next();
  }

  if (status === 'INVITED') {
    return next(new ForbiddenError('Account invitation pending activation. Please complete account activation.', {
      status,
      role: req.user.role,
      email: req.user.email,
      displayName: req.user.displayName
    }));
  }

  if (status === 'SUSPENDED') {
    return next(new ForbiddenError('Account is suspended. Please contact an administrator.', { status }));
  }

  if (status === 'DEACTIVATED') {
    return next(new ForbiddenError('Account has been deactivated.', { status }));
  }

  return next(new ForbiddenError(`Account status '${status}' is not permitted to access this resource.`, { status }));
}

/**
 * Role-Based Access Control (RBAC) middleware factory
 * @param  {...string} allowedRoles - e.g. 'ADMIN', 'AUDITOR', 'USER'
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      logger.warn(`Forbidden role access attempt: User ${req.user.id} (${req.user.role}) requested endpoint requiring [${allowedRoles.join(', ')}]`);
      return next(new ForbiddenError(
        `Access forbidden: requires one of roles [${allowedRoles.join(', ')}]. Current role: '${req.user.role}'`,
        { requiredRoles: allowedRoles, currentRole: req.user.role }
      ));
    }

    next();
  };
}

const requireAdmin = requireRole('ADMIN');
const requireAuditorOrAdmin = requireRole('ADMIN', 'AUDITOR');

module.exports = {
  requireAuth,
  requireActiveUser,
  requireRole,
  requireAdmin,
  requireAuditorOrAdmin,
  setMockUserResolver
};
