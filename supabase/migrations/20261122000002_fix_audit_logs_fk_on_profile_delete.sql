-- =============================================================================
-- Migration: 20261122000002_fix_audit_logs_fk_on_profile_delete.sql
-- Description: Drop ON DELETE SET NULL foreign key constraint from immutable audit_logs table
-- 
-- Rationale:
-- 1. In an immutable audit logging architecture, audit records are permanent historical evidence.
--    When an auth user or profile is deleted or pruned, historical audit records MUST NOT be mutated
--    to set actor_id = NULL (which destroys audit attribution and violates append-only immutability).
-- 2. Because trg_audit_logs_immutable strictly prohibits all UPDATE operations on audit_logs,
--    any profile deletion cascading an 'ON DELETE SET NULL' UPDATE causes PostgreSQL to raise
--    an exception ('Audit logs are immutable. UPDATE and DELETE operations are strictly prohibited.'),
--    which aborts user deletion with HTTP 500 'Database error deleting user'.
-- 3. Dropping this foreign key constraint allows accounts to be deleted or re-invited cleanly
--    while preserving full, unmodified audit history.
-- =============================================================================

ALTER TABLE public.audit_logs
  DROP CONSTRAINT IF EXISTS audit_logs_actor_id_fkey;
