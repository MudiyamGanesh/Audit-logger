-- =============================================================================
-- SCRIPT: database/legacy_migration_seed.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PURPOSE: Migration of authentic baseline seed records from MySQL to Supabase PostgreSQL
-- MAPPINGS:
--   MySQL users -> public.legacy_user_mapping (Pending invitation, no fake credentials)
--   MySQL documents -> public.documents & public.document_versions
--   MySQL audit_logs -> public.audit_logs (Retaining historical actor attribution)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. LEGACY USERS -> public.legacy_user_mapping
-- -----------------------------------------------------------------------------

-- Legacy User #1 (Alice Smith (Admin))
INSERT INTO public.legacy_user_mapping (
  id, legacy_user_id, supabase_user_id, legacy_name, legacy_email, legacy_role, migration_status, notes, created_at
) VALUES (
  'acc3a766-bbc1-4273-a683-b4907b629b3e',
  1,
  NULL, -- Pending real invitation in Supabase Auth
  'Alice Smith (Admin)',
  'alice.admin@company.com',
  'ADMIN',
  'PENDING_INVITATION',
  'Preserved during Phase 1 migration without fabricating credentials',
  '2026-07-29T10:00:00.000Z'
) ON CONFLICT (legacy_user_id) DO UPDATE SET
  legacy_name = EXCLUDED.legacy_name,
  legacy_email = EXCLUDED.legacy_email,
  legacy_role = EXCLUDED.legacy_role;

-- Legacy User #2 (Bob Jones (Member))
INSERT INTO public.legacy_user_mapping (
  id, legacy_user_id, supabase_user_id, legacy_name, legacy_email, legacy_role, migration_status, notes, created_at
) VALUES (
  '03c940d9-b223-42e1-872f-5d66d4ca9d54',
  2,
  NULL,
  'Bob Jones (Member)',
  'bob.member@company.com',
  'MEMBER',
  'PENDING_INVITATION',
  'Preserved during Phase 1 migration without fabricating credentials',
  '2026-07-30T10:00:00.000Z'
) ON CONFLICT (legacy_user_id) DO UPDATE SET
  legacy_name = EXCLUDED.legacy_name,
  legacy_email = EXCLUDED.legacy_email,
  legacy_role = EXCLUDED.legacy_role;

-- Legacy User #3 (Charlie Brown (Member))
INSERT INTO public.legacy_user_mapping (
  id, legacy_user_id, supabase_user_id, legacy_name, legacy_email, legacy_role, migration_status, notes, created_at
) VALUES (
  'e659b8b0-a35e-4bb5-a82f-85669b36d01e',
  3,
  NULL,
  'Charlie Brown (Member)',
  'charlie.member@company.com',
  'MEMBER',
  'PENDING_INVITATION',
  'Preserved during Phase 1 migration without fabricating credentials',
  '2026-07-30T11:00:00.000Z'
) ON CONFLICT (legacy_user_id) DO UPDATE SET
  legacy_name = EXCLUDED.legacy_name,
  legacy_email = EXCLUDED.legacy_email,
  legacy_role = EXCLUDED.legacy_role;


-- -----------------------------------------------------------------------------
-- 2. LEGACY DOCUMENTS -> public.documents & public.document_versions
-- -----------------------------------------------------------------------------

-- Document #1 (Q3 Cloud Infrastructure Strategy)
INSERT INTO public.documents (
  id, title, content, status, created_by, legacy_created_by, metadata, created_at, updated_at
) VALUES (
  'c3aaee81-d4ba-4340-8aa8-18e0a169bdf3',
  'Q3 Cloud Infrastructure Strategy',
  'Proposal for migrating core microservices to Kubernetes clusters with automated scaling.',
  'PUBLISHED',
  NULL,
  1,
  jsonb_build_object('legacy_id', 1, 'creator_name', 'Alice Smith (Admin)'),
  '2026-07-29T11:00:00.000Z',
  '2026-07-29T11:00:00.000Z'
) ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  content = EXCLUDED.content,
  status = EXCLUDED.status,
  updated_at = EXCLUDED.updated_at;

INSERT INTO public.document_versions (
  id, document_id, version_number, title, content, status, author_id, change_summary, metadata, created_at
) VALUES (
  '86bbf5ad-60cb-4652-9854-c9b583f7a1f5',
  'c3aaee81-d4ba-4340-8aa8-18e0a169bdf3',
  1,
  'Q3 Cloud Infrastructure Strategy',
  'Proposal for migrating core microservices to Kubernetes clusters with automated scaling.',
  'PUBLISHED',
  NULL,
  'Migrated from legacy MySQL document store',
  jsonb_build_object('legacy_id', 1),
  '2026-07-29T11:00:00.000Z'
) ON CONFLICT (document_id, version_number) DO NOTHING;

-- Document #2 (Role-Based Access Control Spec)
INSERT INTO public.documents (
  id, title, content, status, created_by, legacy_created_by, metadata, created_at, updated_at
) VALUES (
  '903e1e95-71bb-4d7d-8ef7-18c66baad4f9',
  'Role-Based Access Control Spec',
  'Detailed specification for RBAC middleware implementation across API gateways.',
  'IN_REVIEW',
  NULL,
  2,
  jsonb_build_object('legacy_id', 2, 'creator_name', 'Bob Jones (Member)'),
  '2026-07-30T12:00:00.000Z',
  '2026-07-31T08:00:00.000Z'
) ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  content = EXCLUDED.content,
  status = EXCLUDED.status,
  updated_at = EXCLUDED.updated_at;

INSERT INTO public.document_versions (
  id, document_id, version_number, title, content, status, author_id, change_summary, metadata, created_at
) VALUES (
  'fa901bfd-2ee1-477c-a49d-3a5f97374b5c',
  '903e1e95-71bb-4d7d-8ef7-18c66baad4f9',
  1,
  'Role-Based Access Control Spec',
  'Detailed specification for RBAC middleware implementation across API gateways.',
  'IN_REVIEW',
  NULL,
  'Migrated from legacy MySQL document store',
  jsonb_build_object('legacy_id', 2),
  '2026-07-30T12:00:00.000Z'
) ON CONFLICT (document_id, version_number) DO NOTHING;

-- Document #3 (Zero-Trust Security Policies)
INSERT INTO public.documents (
  id, title, content, status, created_by, legacy_created_by, metadata, created_at, updated_at
) VALUES (
  '9fbc3efd-e18e-4a6c-b258-297746765275',
  'Zero-Trust Security Policies',
  'Drafting guidelines for internal API key rotation and mutual TLS verification.',
  'DRAFT',
  NULL,
  2,
  jsonb_build_object('legacy_id', 3, 'creator_name', 'Bob Jones (Member)'),
  '2026-07-30T13:00:00.000Z',
  '2026-07-30T13:00:00.000Z'
) ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  content = EXCLUDED.content,
  status = EXCLUDED.status,
  updated_at = EXCLUDED.updated_at;

INSERT INTO public.document_versions (
  id, document_id, version_number, title, content, status, author_id, change_summary, metadata, created_at
) VALUES (
  'b2803b9b-0010-47b2-a4f6-0dfef59d28ae',
  '9fbc3efd-e18e-4a6c-b258-297746765275',
  1,
  'Zero-Trust Security Policies',
  'Drafting guidelines for internal API key rotation and mutual TLS verification.',
  'DRAFT',
  NULL,
  'Migrated from legacy MySQL document store',
  jsonb_build_object('legacy_id', 3),
  '2026-07-30T13:00:00.000Z'
) ON CONFLICT (document_id, version_number) DO NOTHING;


-- -----------------------------------------------------------------------------
-- 3. LEGACY AUDIT LOGS -> public.audit_logs
-- -----------------------------------------------------------------------------

-- Audit Log #1
INSERT INTO public.audit_logs (
  id, actor_id, actor_email_snapshot, actor_name_snapshot, actor_role_snapshot,
  legacy_user_id, action, entity_type, entity_id, old_data, new_data,
  ip_address, user_agent, correlation_id, metadata, timestamp
) VALUES (
  'eb1d91ea-07d0-40e8-971c-3b0201a08b5f',
  NULL,
  'alice.admin@company.com',
  'Alice Smith (Admin)',
  'ADMIN',
  1,
  'CREATE',
  'documents',
  'c3aaee81-d4ba-4340-8aa8-18e0a169bdf3',
  NULL,
  '{"id": 1, "title": "Q3 Cloud Infrastructure Strategy", "status": "PUBLISHED", "created_by": 1}'::jsonb,
  '192.168.1.10',
  'Legacy MySQL Client',
  'legacy-migration-1',
  jsonb_build_object('migrated', true, 'legacy_log_id', 1),
  '2026-07-29T11:00:00.000Z'
) ON CONFLICT (id) DO NOTHING;

-- Audit Log #2
INSERT INTO public.audit_logs (
  id, actor_id, actor_email_snapshot, actor_name_snapshot, actor_role_snapshot,
  legacy_user_id, action, entity_type, entity_id, old_data, new_data,
  ip_address, user_agent, correlation_id, metadata, timestamp
) VALUES (
  '1fa195ca-5a0c-4fa2-9f33-1df72eb1bf3e',
  NULL,
  'bob.member@company.com',
  'Bob Jones (Member)',
  'USER',
  2,
  'CREATE',
  'documents',
  '903e1e95-71bb-4d7d-8ef7-18c66baad4f9',
  NULL,
  '{"id": 2, "title": "Role-Based Access Control Spec", "status": "DRAFT", "created_by": 2}'::jsonb,
  '192.168.1.15',
  'Legacy MySQL Client',
  'legacy-migration-2',
  jsonb_build_object('migrated', true, 'legacy_log_id', 2),
  '2026-07-30T12:00:00.000Z'
) ON CONFLICT (id) DO NOTHING;

-- Audit Log #3
INSERT INTO public.audit_logs (
  id, actor_id, actor_email_snapshot, actor_name_snapshot, actor_role_snapshot,
  legacy_user_id, action, entity_type, entity_id, old_data, new_data,
  ip_address, user_agent, correlation_id, metadata, timestamp
) VALUES (
  '3aebfd36-1e96-48ce-bd79-99a38f38d011',
  NULL,
  'bob.member@company.com',
  'Bob Jones (Member)',
  'USER',
  2,
  'UPDATE',
  'documents',
  '903e1e95-71bb-4d7d-8ef7-18c66baad4f9',
  '{"id": 2, "title": "Role-Based Access Control Spec", "status": "DRAFT"}'::jsonb,
  '{"id": 2, "title": "Role-Based Access Control Spec", "status": "IN_REVIEW"}'::jsonb,
  '192.168.1.15',
  'Legacy MySQL Client',
  'legacy-migration-3',
  jsonb_build_object('migrated', true, 'legacy_log_id', 3),
  '2026-07-31T08:00:00.000Z'
) ON CONFLICT (id) DO NOTHING;

COMMIT;
