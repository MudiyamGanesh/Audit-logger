-- =============================================================================
-- SCRIPT: database/legacy_migration_rollback.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PURPOSE: Rollback script for legacy migration records in Supabase PostgreSQL
-- =============================================================================

BEGIN;

-- 1. Remove imported legacy audit logs
DELETE FROM public.audit_logs 
WHERE id IN (
  'eb1d91ea-07d0-40e8-971c-3b0201a08b5f',
  '1fa195ca-5a0c-4fa2-9f33-1df72eb1bf3e',
  '3aebfd36-1e96-48ce-bd79-99a38f38d011'
);

-- 2. Remove imported document versions
DELETE FROM public.document_versions 
WHERE document_id IN (
  'c3aaee81-d4ba-4340-8aa8-18e0a169bdf3',
  '903e1e95-71bb-4d7d-8ef7-18c66baad4f9',
  '9fbc3efd-e18e-4a6c-b258-297746765275'
);

-- 3. Remove imported legacy documents
DELETE FROM public.documents 
WHERE id IN (
  'c3aaee81-d4ba-4340-8aa8-18e0a169bdf3',
  '903e1e95-71bb-4d7d-8ef7-18c66baad4f9',
  '9fbc3efd-e18e-4a6c-b258-297746765275'
);

-- 4. Remove imported legacy user mappings
DELETE FROM public.legacy_user_mapping 
WHERE legacy_user_id IN (1, 2, 3);

COMMIT;
