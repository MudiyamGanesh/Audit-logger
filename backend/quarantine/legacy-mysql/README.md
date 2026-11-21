# Quarantined Legacy MySQL Prototype Modules

## Status: QUARANTINED (CommandCode SEC-P2A-002)

These modules represent the original, unauthenticated MySQL prototype implementation.
They have been removed from the application load path and quarantined here for historical reference.

### Quarantined Components:
1. `routes/documents.js`: Unauthenticated MySQL document CRUD.
2. `routes/users.js`: Unauthenticated MySQL user directory.
3. `routes/auditLogs.js`: Unauthenticated MySQL audit log retrieval.
4. `middleware/auditLogger.js`: Header-based `x-user-id` audit logger.
5. `db.js`: MySQL connection pool.

### Security Invariants:
- The modern Express backend (`src/app.js` and `src/server.js`) strictly uses Supabase PostgreSQL and Supabase Auth.
- No file under `src/` may require or import modules from this quarantine folder or `mysql2`.
- Enforced by automated test suite: `backend/tests/security/legacy_quarantine.test.js`.
