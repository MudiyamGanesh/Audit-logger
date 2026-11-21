/**
 * CI Security Guard: Legacy Quarantine Verification
 * 
 * CommandCode SEC-P2A-002:
 * Guarantees that the modern backend never imports, mounts, or references
 * the quarantined legacy MySQL prototype routes, middleware, or database pool.
 */

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../../src/app');

describe('Security Guard: Legacy Quarantine Verification', () => {
  it('confirms quarantined legacy files exist exclusively within quarantine directory', () => {
    const legacyRoutesDir = path.join(__dirname, '../../quarantine/legacy-mysql/routes');
    const legacyDbFile = path.join(__dirname, '../../quarantine/legacy-mysql/db.js');
    const legacyMiddleware = path.join(__dirname, '../../quarantine/legacy-mysql/middleware/auditLogger.js');

    expect(fs.existsSync(legacyRoutesDir)).toBe(true);
    expect(fs.existsSync(legacyDbFile)).toBe(true);
    expect(fs.existsSync(legacyMiddleware)).toBe(true);

    // Confirm that old paths in backend root are absent
    expect(fs.existsSync(path.join(__dirname, '../../routes'))).toBe(false);
    expect(fs.existsSync(path.join(__dirname, '../../middleware'))).toBe(false);
    expect(fs.existsSync(path.join(__dirname, '../../db.js'))).toBe(false);
  });

  it('verifies src/ files do NOT import mysql2 or quarantined modules', () => {
    const srcDir = path.join(__dirname, '../../src');

    function scanFiles(dir) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanFiles(fullPath);
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
          const content = fs.readFileSync(fullPath, 'utf8');
          expect(content).not.toMatch(/require\(['"]mysql2/);
          expect(content).not.toMatch(/require\(['"].*quarantine/);
          expect(content).not.toMatch(/x-user-id/);
        }
      }
    }

    scanFiles(srcDir);
  });

  it('rejects unversioned legacy route requests with 400 API_VERSION_REQUIRED', async () => {
    const res = await request(app).get('/api/users');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('API_VERSION_REQUIRED');
  });
});
