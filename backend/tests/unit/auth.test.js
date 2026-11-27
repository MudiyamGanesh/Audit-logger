const {
  requireAuth,
  requireActiveUser,
  requireRole,
  requireAdmin,
  requireAuditorOrAdmin,
  setMockUserResolver
} = require('../../src/middleware/auth');
const { UnauthorizedError, ForbiddenError } = require('../../src/utils/errors');

describe('Middleware: Authentication & Authorization (Unit)', () => {
  afterEach(() => {
    setMockUserResolver(null);
  });

  describe('requireAuth', () => {
    it('throws UnauthorizedError when Authorization header is missing', async () => {
      const req = { headers: {} };
      const res = {};
      const next = jest.fn();

      await requireAuth(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
      expect(next.mock.calls[0][0].message).toMatch(/Authentication token required/);
    });

    it('throws UnauthorizedError when Authorization header is not Bearer', async () => {
      const req = { headers: { authorization: 'Basic dXNlcjpwYXNz' } };
      const res = {};
      const next = jest.fn();

      await requireAuth(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });

    it('rejects tokens provided in query parameters (URL leakage protection)', async () => {
      const req = { headers: {}, query: { token: 'valid.token.xyz' } };
      const res = {};
      const next = jest.fn();

      await requireAuth(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
      expect(next.mock.calls[0][0].message).toMatch(/Authentication token required/);
    });

    it('throws UnauthorizedError when token is invalid or expired', async () => {
      setMockUserResolver(async () => null); // Simulate invalid token verification
      const req = { headers: { authorization: 'Bearer invalid.token.xyz' } };
      const res = {};
      const next = jest.fn();

      await requireAuth(req, res, next);
      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
      expect(next.mock.calls[0][0].message).toMatch(/Invalid or expired authentication token/);
    });

    it('attaches verified user context, token, and scoped client when token is valid', async () => {
      const mockProfile = {
        id: '12345678-1234-1234-1234-123456789012',
        email: 'alice@example.com',
        display_name: 'Alice',
        role: 'USER',
        status: 'ACTIVE',
        confirmedAt: null,
        invitedAt: null
      };

      setMockUserResolver(async (token) => {
        if (token === 'valid.jwt.token') {
          return {
            authUser: { id: mockProfile.id, email: mockProfile.email },
            profile: mockProfile
          };
        }
        return null;
      });

      const req = { headers: { authorization: 'Bearer valid.jwt.token' } };
      const res = {};
      const next = jest.fn();

      await requireAuth(req, res, next);
      expect(next).toHaveBeenCalledWith(); // Called without error
      expect(req.user).toEqual(mockProfile);
      expect(req.token).toBe('valid.jwt.token');
      expect(req.supabase).toBeDefined();
    });
  });

  describe('requireActiveUser', () => {
    it('allows ACTIVE users to pass', () => {
      const req = { user: { status: 'ACTIVE' } };
      const next = jest.fn();

      requireActiveUser(req, {}, next);
      expect(next).toHaveBeenCalledWith();
    });

    it('rejects INVITED accounts with 403 Forbidden', () => {
      const req = { user: { status: 'INVITED' } };
      const next = jest.fn();

      requireActiveUser(req, {}, next);
      expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
      expect(next.mock.calls[0][0].message).toMatch(/Account invitation pending activation/);
    });

    it('rejects SUSPENDED accounts with 403 Forbidden', () => {
      const req = { user: { status: 'SUSPENDED' } };
      const next = jest.fn();

      requireActiveUser(req, {}, next);
      expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
      expect(next.mock.calls[0][0].message).toMatch(/Account is suspended/);
    });

    it('rejects DEACTIVATED accounts with 403 Forbidden', () => {
      const req = { user: { status: 'DEACTIVATED' } };
      const next = jest.fn();

      requireActiveUser(req, {}, next);
      expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
      expect(next.mock.calls[0][0].message).toMatch(/Account has been deactivated/);
    });
  });

  describe('requireRole', () => {
    it('permits authorized role access', () => {
      const req = { user: { role: 'ADMIN' } };
      const next = jest.fn();

      requireAdmin(req, {}, next);
      expect(next).toHaveBeenCalledWith();
    });

    it('blocks unauthorized role access with 403 Forbidden', () => {
      const req = { user: { role: 'USER' } };
      const next = jest.fn();

      requireAdmin(req, {}, next);
      expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
      expect(next.mock.calls[0][0].message).toMatch(/Access forbidden: requires one of roles \[ADMIN\]/);
    });

    it('permits AUDITOR or ADMIN for requireAuditorOrAdmin', () => {
      const auditorReq = { user: { role: 'AUDITOR' } };
      const adminReq = { user: { role: 'ADMIN' } };
      const userReq = { user: { role: 'USER' } };

      const next1 = jest.fn();
      const next2 = jest.fn();
      const next3 = jest.fn();

      requireAuditorOrAdmin(auditorReq, {}, next1);
      expect(next1).toHaveBeenCalledWith();

      requireAuditorOrAdmin(adminReq, {}, next2);
      expect(next2).toHaveBeenCalledWith();

      requireAuditorOrAdmin(userReq, {}, next3);
      expect(next3).toHaveBeenCalledWith(expect.any(ForbiddenError));
    });
  });
});
