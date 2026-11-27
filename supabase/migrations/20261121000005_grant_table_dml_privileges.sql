-- =============================================================================
-- MIGRATION: 20261121000005_grant_table_dml_privileges.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PHASE: Phase 2 Acceptance — SEC-P2-01 Staging Table Privilege Remediation
-- PURPOSE: Grant baseline table DML privileges (SELECT, INSERT, UPDATE, DELETE)
--          to authenticated and service_role on public schema tables.
--          Row-Level Security (RLS) policies remain active and are the definitive
--          authorization and access control boundary for every row.
-- =============================================================================

-- 1. Ensure schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 2. Grant table-level DML privileges to authenticated and service_role
-- Note: All 13 tables have rowsecurity = true; RLS policies govern row-level access.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;

-- 3. Sequences usage for auto-incrementing/serial identifiers
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- 4. Audit logs are append-only; immutability trigger prevents UPDATE/DELETE.
-- Revoke UPDATE and DELETE on audit_logs from authenticated for defense-in-depth.
REVOKE UPDATE, DELETE ON TABLE public.audit_logs FROM authenticated;

-- 5. Configure default privileges for any future tables created by postgres in schema public
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO authenticated, service_role;
