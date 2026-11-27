/**
 * Phase 2A Adversarial Security Tests (Command Code review)
 *
 * Scope: Express foundation at e1a6c85. Auth/document/audit HTTP APIs are not
 * implemented yet — those cases are asserted as "not exposed" (404/308) rather
 * than live RBAC failures. Tests exercise the real Express app in-process via
 * Supertest (no live Supabase project).
 */

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../../src/app');
const { createUserClient, getServiceRoleClient } = require('../../src/config/supabase');
const { sanitize } = require('../../src/utils/logger');

const FUTURE_PROTECTED = [
  '/api/v1/auth',
  '/api/v1/documents',
  '/api/v1/documents/00000000-0000-0000-0000-000000000001',
  '/api/v1/audit-logs',
  '/api/v1/attachments',
  '/api/v1/attachments/00000000-0000-0000-0000-000000000001'
];

const LEGACY_PATHS = [
  '/api/documents',
  '/api/documents/1',
  '/api/users',
  '/api/audit-logs'
];

describe('Phase 2A Adversarial Security Matrix', () => {
  describe('TC-01 Unauthenticated access to protected surfaces', () => {
    it.each(FUTURE_PROTECTED)('GET %s rejects unauthenticated access (401 or 404)', async (url) => {
      const res = await request(app).get(url);
      expect([401, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
      expect(res.body.requestId).toBeDefined();
    });

    it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
      '%s /api/v1/documents rejects unauthenticated callers with 401 or 404',
      async (method) => {
        const res = await request(app)[method.toLowerCase()]('/api/v1/documents')
          .send({ title: 'spoof', status: 'PUBLISHED', role: 'ADMIN' });
        expect([401, 404]).toContain(res.status);
        expect(res.body.success).toBe(false);
      }
    );
  });

  describe('TC-02 Forged identity headers and JWT-shaped payloads', () => {
    it('ignores x-user-id / role spoof headers on public catalog (no elevation surface)', async () => {
      const res = await request(app)
        .get('/api/v1')
        .set('x-user-id', '1')
        .set('x-user-role', 'ADMIN')
        .set('x-actor-id', '00000000-0000-0000-0000-000000000099')
        .set('Authorization', 'Bearer forged.jwt.token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('operational');
      // Response must not echo spoofed identity
      expect(JSON.stringify(res.body)).not.toMatch(/ADMIN|00000000-0000-0000-0000-000000000099/);
    });

    it('createUserClient accepts any non-empty token string (no local JWT verify — 2B gap)', () => {
      // Documents the current contract: factory does NOT validate signature/expiry.
      // Milestone 2B MUST call supabase.auth.getUser(token) before trusting identity.
      const client = createUserClient('not-a-real-jwt.definitely.forged');
      expect(client).toBeDefined();
      expect(client.auth).toBeDefined();
    });

    it('createUserClient rejects empty/missing token', () => {
      expect(() => createUserClient('')).toThrow(/JWT token is required/);
      expect(() => createUserClient(null)).toThrow(/JWT token is required/);
      expect(() => createUserClient(undefined)).toThrow(/JWT token is required/);
    });
  });

  describe('TC-03 Legacy unauthenticated stack isolation', () => {
    it.each(LEGACY_PATHS)(
      'legacy path %s is not mounted — returns 400 or 308 API_VERSION_REQUIRED',
      async (url) => {
        const res = await request(app).get(url);
        expect([308, 400]).toContain(res.status);
        expect(res.body.error.code).toBe('API_VERSION_REQUIRED');
      }
    );

    it('legacy document mutation paths are not reachable via POST/PUT/DELETE', async () => {
      const post = await request(app)
        .post('/api/documents')
        .set('x-user-id', '999')
        .send({ title: 'legacy-idor', content: 'x' });
      expect([308, 400]).toContain(post.status);

      const put = await request(app)
        .put('/api/documents/1')
        .set('x-user-id', '999')
        .send({ title: 'hijack' });
      expect([308, 400]).toContain(put.status);

      const del = await request(app)
        .delete('/api/documents/1')
        .set('x-user-id', '1');
      expect([308, 400]).toContain(del.status);
    });

    it('src/app.js does not require legacy route modules', () => {
      const appSource = fs.readFileSync(
        path.join(__dirname, '../../src/app.js'),
        'utf8'
      );
      expect(appSource).not.toMatch(/routes\/documents/);
      expect(appSource).not.toMatch(/routes\/users/);
      expect(appSource).not.toMatch(/routes\/auditLogs/);
      expect(appSource).not.toMatch(/middleware\/auditLogger/);
      expect(appSource).not.toMatch(/require\(['"]\.\.\/db['"]\)/);
    });
  });

  describe('TC-04 Malformed and oversized request bodies', () => {
    it('rejects malformed JSON with 400 MALFORMED_JSON and no stack leak', async () => {
      const res = await request(app)
        .post('/api/v1')
        .set('Content-Type', 'application/json')
        .send('{"title":');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('MALFORMED_JSON');
      expect(JSON.stringify(res.body)).not.toMatch(/stack|node_modules|SyntaxError/i);
    });

    it('rejects body larger than 10mb limit (does not accept payload)', async () => {
      // 10mb + 1kb of JSON string payload
      const oversized = `"${'A'.repeat(10 * 1024 * 1024 + 1024)}"`;
      const res = await request(app)
        .post('/api/v1/health')
        .set('Content-Type', 'application/json')
        .send(oversized);

      // body-parser raises PayloadTooLargeError. errorHandler does not map it to 413 yet
      // (falls through as unhandled → 500 in non-prod). Limit itself still rejects the body.
      expect(res.status).not.toBe(200);
      expect([413, 400, 500]).toContain(res.status);
      if (res.body && res.body.error) {
        expect(JSON.stringify(res.body.error)).not.toMatch(/password|service_role|SECRET/i);
      }
    }, 30000);
  });

  describe('TC-05 CORS, security headers, rate-limit surface', () => {
    it('blocks disallowed Origin on GET', async () => {
      const res = await request(app)
        .get('/api/v1/health')
        .set('Origin', 'https://evil.example');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('emits restrictive security headers on health', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['content-security-policy']).toBeDefined();
    });

    it('authLimiter is exported but not mounted on /api/v1/auth (route absent)', async () => {
      const { authLimiter, apiLimiter } = require('../../src/middleware/rateLimiter');
      expect(typeof authLimiter).toBe('function');
      expect(typeof apiLimiter).toBe('function');

      const appSource = fs.readFileSync(
        path.join(__dirname, '../../src/app.js'),
        'utf8'
      );
      expect(appSource).toMatch(/apiLimiter/);
      expect(appSource).not.toMatch(/authLimiter/);
    });
  });

  describe('TC-06 Error / secret leakage controls', () => {
    it('health response does not expose service role key or connection strings', async () => {
      const res = await request(app).get('/api/v1/health');
      const raw = JSON.stringify(res.body);
      expect(raw).not.toMatch(/service_role|eyJhbGci|postgres:\/\//i);
      // environment name is exposed (documented low finding)
      expect(res.body.environment).toBeDefined();
    });

    it('ready probe in test mode does not leak credentials', async () => {
      const res = await request(app).get('/api/v1/health/ready');
      expect(res.status).toBe(200);
      const raw = JSON.stringify(res.body);
      expect(raw).not.toMatch(/service_role_key|eyJhbGci|password/i);
      expect(res.body.checks.database).toBe('healthy');
    });

    it('logger sanitize redacts nested service_role_key and authorization', () => {
      const cleaned = sanitize({
        authorization: 'Bearer super-secret',
        nested: { service_role_key: 'sr-key', token: 't' },
        message: 'Bearer abcdef.ghij.klmn'
      });
      expect(cleaned.authorization).toBe('[REDACTED]');
      expect(cleaned.nested.service_role_key).toBe('[REDACTED]');
      expect(cleaned.nested.token).toBe('[REDACTED]');
      expect(cleaned.message).toMatch(/\[REDACTED\]/);
    });

    it('service role client factory does not embed key into exported module surface', () => {
      const client = getServiceRoleClient();
      expect(client).toBeDefined();
      // Ensure we are not accidentally exporting raw env secrets from the module
      const mod = require('../../src/config/supabase');
      expect(mod.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
      expect(JSON.stringify(Object.keys(mod))).toBe(
        JSON.stringify(['createUserClient', 'getServiceRoleClient', 'getAnonClient'])
      );
    });
  });

  describe('TC-07 SQL injection / unsafe query construction (static)', () => {
    it('Phase 2 src tree has no raw SQL drivers or string-built queries', () => {
      const srcRoot = path.join(__dirname, '../../src');
      const files = [];
      function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (entry.name.endsWith('.js')) files.push(full);
        }
      }
      walk(srcRoot);

      const offenders = [];
      for (const file of files) {
        const text = fs.readFileSync(file, 'utf8');
        // Phase 2 must not pull mysql2 / pg / knex raw query builders into src/
        if (/require\(['"]mysql2['"]\)|require\(['"]pg['"]\)|require\(['"]knex['"]\)/.test(text)) {
          offenders.push(`${path.relative(srcRoot, file)}:sql-driver`);
        }
        // Flag clear dynamic SQL assembly patterns (SQL DML inside template strings with interpolation or .query/.execute calls)
        const sqlTemplateRegex = /`[^`]*\b(?:SELECT\s+[^`]+?\s+FROM|INSERT\s+INTO\s+[^`]+|UPDATE\s+[^`]+?\s+SET|DELETE\s+FROM\s+[^`]+)[^`]*\$\{[^`]+?\}[^`]*`/i;
        const queryCallRegex = /\.(?:query|execute)\s*\(\s*[`'"][^)]*\$\{/i;
        if (sqlTemplateRegex.test(text) || queryCallRegex.test(text)) {
          offenders.push(`${path.relative(srcRoot, file)}:dynamic-sql`);
        }
      }
      expect(offenders).toEqual([]);
    });
  });

  describe('TC-08 Future IDOR / RBAC / audit cases — not yet testable via HTTP', () => {
    const blockedCases = [
      'USER reads another user restricted document',
      'USER updates/deletes another user document',
      'USER self-assigns ADMIN or AUDITOR',
      'AUDITOR performs prohibited write',
      'Inactive account accesses protected API',
      'Forged actor_id on audit insert via API',
      'Private attachment access without authz',
      'Failed mutation incorrectly persists audit row',
      'Successful mutation missing audit row'
    ];

    it.each(blockedCases)('BLOCKED until 2B/2C: %s', (name) => {
      expect(name.length).toBeGreaterThan(0);
      // Explicit marker for the security matrix — no Express surface exists yet.
      expect(FUTURE_PROTECTED.length).toBeGreaterThan(0);
    });
  });
});
