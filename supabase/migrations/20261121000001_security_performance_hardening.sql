-- =============================================================================
-- MIGRATION: 20261121000001_security_performance_hardening.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PHASE: Phase 1.1 Remediation
-- PURPOSE: Remediate Security and Performance Advisor findings:
--          1. Clean up obsolete prototype objects (handle_new_user, migration_staging)
--          2. Set explicit immutable search_path on all functions
--          3. Revoke public/anon EXECUTE on protected RPCs and trigger functions
--          4. Secure audit event actor attribution (prevent actor ID forgery)
--          5. Add covering indexes for 7 unindexed foreign keys
--          6. Optimize RLS evaluation plans (auth_rls_initplan: (SELECT auth.uid()))
--          7. Consolidate overlapping permissive policies (multiple_permissive_policies)
-- =============================================================================

-- =============================================================================
-- 1. CLEAN UP OBSOLETE PROTOTYPE & STAGING OBJECTS
-- =============================================================================

-- Drop obsolete prototype user creation function that permitted unverified role escalation
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- Drop obsolete prototype staging procedure and empty staging schema
DROP PROCEDURE IF EXISTS migration_staging.execute_mysql_migration() CASCADE;
DROP TABLE IF EXISTS migration_staging.legacy_users CASCADE;
DROP TABLE IF EXISTS migration_staging.legacy_documents CASCADE;
DROP TABLE IF EXISTS migration_staging.legacy_audit_logs CASCADE;
DROP TABLE IF EXISTS migration_staging.id_mapping CASCADE;
DROP SCHEMA IF EXISTS migration_staging CASCADE;

-- =============================================================================
-- 2. HARDEN FUNCTION SEARCH PATHS & INVARIANT TRIGGERS
-- =============================================================================

-- 2.1 Set explicit search_path on temporal trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2.2 Set explicit search_path on audit immutability trigger function and attach trigger
CREATE OR REPLACE FUNCTION public.enforce_audit_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable. UPDATE and DELETE operations are strictly prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_audit_immutability();

-- 2.3 Set explicit search_path on role self-escalation trigger function
CREATE OR REPLACE FUNCTION public.prevent_profile_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- If role or status is being changed, verify caller is ADMIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status) THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized: Only system administrators may alter user roles or account status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 2.4 Set explicit search_path and least-privilege on auth user creation trigger
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, role, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    'USER',   -- Strict default: always least-privileged role
    'ACTIVE'  -- Active status upon verified invitation
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 3. AUDIT EVENT INTEGRITY & SECURE ACTOR ATTRIBUTION
-- =============================================================================

CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT,
  p_old_data JSONB DEFAULT NULL,
  p_new_data JSONB DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_correlation_id TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_uid UUID;
  v_actor_id UUID;
  v_email_snapshot TEXT := NULL;
  v_name_snapshot TEXT := NULL;
  v_role_snapshot TEXT := NULL;
  v_legacy_user_id INT := NULL;
  v_log_id UUID;
  v_is_service_role BOOLEAN;
BEGIN
  v_caller_uid := auth.uid();
  
  -- Check if caller is backend service role or superuser
  v_is_service_role := (COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role')
                       OR (session_user = 'service_role')
                       OR (session_user = 'postgres' AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('authenticated', 'anon'));

  IF v_caller_uid IS NOT NULL THEN
    -- Authenticated client session: ALWAYS bind actor to caller's verified auth.uid()
    -- Reject any attempt to forge a different actor ID
    IF p_actor_id IS NOT NULL AND p_actor_id <> v_caller_uid AND NOT v_is_service_role THEN
      RAISE EXCEPTION 'Security violation: Actor identity forgery detected. Authenticated callers cannot specify a mismatched actor_id.';
    END IF;
    v_actor_id := v_caller_uid;
  ELSIF v_is_service_role THEN
    -- Trusted service_role / backend worker: can specify explicit actor or NULL (system)
    v_actor_id := p_actor_id;
  ELSE
    -- Unauthenticated / anonymous caller: Strictly forbidden from inserting audit logs
    RAISE EXCEPTION 'Authentication required to log audit events';
  END IF;

  -- Obtain actor snapshots strictly from trusted profiles record
  IF v_actor_id IS NOT NULL THEN
    SELECT email, display_name, role, legacy_user_id
    INTO v_email_snapshot, v_name_snapshot, v_role_snapshot, v_legacy_user_id
    FROM public.profiles
    WHERE id = v_actor_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_email_snapshot,
    actor_name_snapshot,
    actor_role_snapshot,
    legacy_user_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data,
    ip_address,
    user_agent,
    correlation_id,
    metadata,
    timestamp
  ) VALUES (
    v_actor_id,
    v_email_snapshot,
    v_name_snapshot,
    v_role_snapshot,
    v_legacy_user_id,
    p_action,
    p_entity_type,
    p_entity_id,
    p_old_data,
    p_new_data,
    p_ip_address,
    p_user_agent,
    p_correlation_id,
    p_metadata,
    NOW()
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- Harden transactional document mutation functions
CREATE OR REPLACE FUNCTION public.create_document_with_audit(
  p_title TEXT,
  p_content TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'DRAFT',
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_correlation_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_new_doc public.documents%ROWTYPE;
  v_audit_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to create documents';
  END IF;

  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;

  IF p_title IS NULL OR trim(p_title) = '' THEN
    RAISE EXCEPTION 'Document title is required';
  END IF;

  -- 1. Insert Document
  INSERT INTO public.documents (
    title,
    content,
    status,
    created_by,
    metadata
  ) VALUES (
    trim(p_title),
    p_content,
    COALESCE(p_status, 'DRAFT'),
    v_user_id,
    p_metadata
  )
  RETURNING * INTO v_new_doc;

  -- 2. Insert Initial Version (v1)
  INSERT INTO public.document_versions (
    document_id,
    version_number,
    title,
    content,
    status,
    author_id,
    change_summary,
    metadata
  ) VALUES (
    v_new_doc.id,
    1,
    v_new_doc.title,
    v_new_doc.content,
    v_new_doc.status,
    v_user_id,
    'Initial document creation',
    v_new_doc.metadata
  );

  -- 3. Atomically Record Audit Event
  v_audit_id := public.log_audit_event(
    p_action => 'CREATE',
    p_entity_type => 'documents',
    p_entity_id => v_new_doc.id::TEXT,
    p_old_data => NULL,
    p_new_data => to_jsonb(v_new_doc),
    p_metadata => jsonb_build_object('version', 1),
    p_ip_address => p_ip_address,
    p_user_agent => p_user_agent,
    p_correlation_id => p_correlation_id,
    p_actor_id => v_user_id
  );

  RETURN to_jsonb(v_new_doc);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_document_with_audit(
  p_document_id UUID,
  p_title TEXT DEFAULT NULL,
  p_content TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_change_summary TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT NULL,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_correlation_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_old_doc public.documents%ROWTYPE;
  v_updated_doc public.documents%ROWTYPE;
  v_next_version INT;
  v_audit_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to update documents';
  END IF;

  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;

  -- Fetch and lock document row for update to eliminate race conditions
  SELECT * INTO v_old_doc
  FROM public.documents
  WHERE id = p_document_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_old_doc.id IS NULL THEN
    RAISE EXCEPTION 'Document not found or has been deleted';
  END IF;

  -- Authorization check: creator or Admin
  IF v_old_doc.created_by != v_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied: only document author or administrator may update this document';
  END IF;

  -- 1. Apply Document Updates
  UPDATE public.documents
  SET
    title = COALESCE(NULLIF(trim(p_title), ''), title),
    content = COALESCE(p_content, content),
    status = COALESCE(p_status, status),
    metadata = CASE WHEN p_metadata IS NOT NULL THEN metadata || p_metadata ELSE metadata END,
    updated_at = NOW()
  WHERE id = p_document_id
  RETURNING * INTO v_updated_doc;

  -- 2. Determine Next Version Number & Record Revision
  SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_version
  FROM public.document_versions
  WHERE document_id = p_document_id;

  INSERT INTO public.document_versions (
    document_id,
    version_number,
    title,
    content,
    status,
    author_id,
    change_summary,
    metadata
  ) VALUES (
    v_updated_doc.id,
    v_next_version,
    v_updated_doc.title,
    v_updated_doc.content,
    v_updated_doc.status,
    v_user_id,
    p_change_summary,
    v_updated_doc.metadata
  );

  -- 3. Atomically Record Audit Event with accurate Pre-Mutation Snapshot
  v_audit_id := public.log_audit_event(
    p_action => 'UPDATE',
    p_entity_type => 'documents',
    p_entity_id => p_document_id::TEXT,
    p_old_data => to_jsonb(v_old_doc),
    p_new_data => to_jsonb(v_updated_doc),
    p_metadata => jsonb_build_object('version', v_next_version, 'change_summary', p_change_summary),
    p_ip_address => p_ip_address,
    p_user_agent => p_user_agent,
    p_correlation_id => p_correlation_id,
    p_actor_id => v_user_id
  );

  RETURN to_jsonb(v_updated_doc);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_document_with_audit(
  p_document_id UUID,
  p_soft_delete BOOLEAN DEFAULT TRUE,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_correlation_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_doc public.documents%ROWTYPE;
  v_audit_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete documents';
  END IF;

  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;

  -- Lock row for deletion
  SELECT * INTO v_doc
  FROM public.documents
  WHERE id = p_document_id
  FOR UPDATE;

  IF v_doc.id IS NULL THEN
    RAISE EXCEPTION 'Document not found';
  END IF;

  -- Authorization check: author or Admin
  IF v_doc.created_by != v_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied: only document author or administrator may delete this document';
  END IF;

  IF p_soft_delete THEN
    -- Soft Deletion: Mark timestamp and deleted_by user
    UPDATE public.documents
    SET deleted_at = NOW(),
        deleted_by = v_user_id,
        updated_at = NOW()
    WHERE id = p_document_id;

    v_audit_id := public.log_audit_event(
      p_action => 'SOFT_DELETE',
      p_entity_type => 'documents',
      p_entity_id => p_document_id::TEXT,
      p_old_data => to_jsonb(v_doc),
      p_new_data => jsonb_build_object('deleted_at', NOW(), 'deleted_by', v_user_id),
      p_metadata => jsonb_build_object('type', 'soft_delete'),
      p_ip_address => p_ip_address,
      p_user_agent => p_user_agent,
      p_correlation_id => p_correlation_id,
      p_actor_id => v_user_id
    );

    RETURN jsonb_build_object('success', true, 'id', p_document_id, 'action', 'SOFT_DELETE');
  ELSE
    -- Hard Deletion: Admin-only privilege
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Hard deletion is restricted to administrators only';
    END IF;

    DELETE FROM public.documents WHERE id = p_document_id;

    v_audit_id := public.log_audit_event(
      p_action => 'HARD_DELETE',
      p_entity_type => 'documents',
      p_entity_id => p_document_id::TEXT,
      p_old_data => to_jsonb(v_doc),
      p_new_data => NULL,
      p_metadata => jsonb_build_object('type', 'hard_delete'),
      p_ip_address => p_ip_address,
      p_user_agent => p_user_agent,
      p_correlation_id => p_correlation_id,
      p_actor_id => v_user_id
    );

    RETURN jsonb_build_object('success', true, 'id', p_document_id, 'action', 'HARD_DELETE');
  END IF;
END;
$$;

-- =============================================================================
-- 4. STRICT LEAST-PRIVILEGE FUNCTION PERMISSIONS (REVOKE EXECUTE)
-- =============================================================================

-- 4.1 Trigger-only functions: NEVER exposed to public API, anon, or authenticated
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_profile_role_self_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_audit_immutability() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

-- 4.2 Helper functions: Revoke anon execution, retain authenticated for RLS
REVOKE ALL ON FUNCTION public.get_user_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.is_auditor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_auditor() TO authenticated;

REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

-- 4.3 Transactional RPCs: Strictly revoke anon execution
REVOKE ALL ON FUNCTION public.create_document_with_audit(TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_document_with_audit(TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.update_document_with_audit(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_document_with_audit(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_document_with_audit(UUID, BOOLEAN, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_document_with_audit(UUID, BOOLEAN, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) TO authenticated, service_role;

-- =============================================================================
-- 5. COVERING INDEXES FOR UNINDEXED FOREIGN KEYS
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_doc_attachments_uploader_id
  ON public.document_attachments(uploader_id);

CREATE INDEX IF NOT EXISTS idx_doc_versions_author_id
  ON public.document_versions(author_id);

CREATE INDEX IF NOT EXISTS idx_documents_deleted_by
  ON public.documents(deleted_by);

CREATE INDEX IF NOT EXISTS idx_incident_reports_created_by
  ON public.incident_reports(created_by);

CREATE INDEX IF NOT EXISTS idx_incident_reports_investigation_run_id
  ON public.incident_reports(investigation_run_id);

CREATE INDEX IF NOT EXISTS idx_incident_status_hist_changed_by
  ON public.incident_status_history(changed_by);

CREATE INDEX IF NOT EXISTS idx_legacy_user_map_supabase_user_id
  ON public.legacy_user_mapping(supabase_user_id);

-- =============================================================================
-- 6. RLS POLICY PERFORMANCE OPTIMIZATION (auth_rls_initplan)
-- & POLICY CONSOLIDATION (multiple_permissive_policies)
-- =============================================================================

-- 6.1 PROFILES POLICIES
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_self_update_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_update_policy" ON public.profiles;

CREATE POLICY "profiles_select_policy"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    public.is_auditor() OR id = (SELECT auth.uid())
  );

-- Consolidated single UPDATE policy to eliminate multiple permissive policies warning
CREATE POLICY "profiles_update_policy"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin() OR (id = (SELECT auth.uid()) AND public.is_active_user())
  )
  WITH CHECK (
    public.is_admin() OR (
      id = (SELECT auth.uid()) AND
      role = (SELECT p.role FROM public.profiles p WHERE p.id = (SELECT auth.uid())) AND
      status = (SELECT p.status FROM public.profiles p WHERE p.id = (SELECT auth.uid()))
    )
  );

-- 6.2 DOCUMENTS POLICIES
DROP POLICY IF EXISTS "documents_select_policy" ON public.documents;
DROP POLICY IF EXISTS "documents_insert_policy" ON public.documents;
DROP POLICY IF EXISTS "documents_update_policy" ON public.documents;

CREATE POLICY "documents_select_policy"
  ON public.documents
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL AND
    (status = 'PUBLISHED' OR created_by = (SELECT auth.uid()) OR public.is_auditor())
  );

CREATE POLICY "documents_insert_policy"
  ON public.documents
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = (SELECT auth.uid()) AND
    public.is_active_user()
  );

CREATE POLICY "documents_update_policy"
  ON public.documents
  FOR UPDATE
  TO authenticated
  USING (
    deleted_at IS NULL AND
    (created_by = (SELECT auth.uid()) OR public.is_admin()) AND
    public.is_active_user()
  )
  WITH CHECK (
    deleted_at IS NULL AND
    (created_by = (SELECT auth.uid()) OR public.is_admin()) AND
    public.is_active_user()
  );

-- 6.3 DOCUMENT VERSIONS POLICIES
DROP POLICY IF EXISTS "doc_versions_select_policy" ON public.document_versions;
DROP POLICY IF EXISTS "doc_versions_insert_policy" ON public.document_versions;

CREATE POLICY "doc_versions_select_policy"
  ON public.document_versions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.deleted_at IS NULL
        AND (d.status = 'PUBLISHED' OR d.created_by = (SELECT auth.uid()) OR public.is_auditor())
    )
  );

CREATE POLICY "doc_versions_insert_policy"
  ON public.document_versions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid()) AND
    public.is_active_user() AND
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.deleted_at IS NULL
        AND (d.created_by = (SELECT auth.uid()) OR public.is_admin())
    )
  );

-- 6.4 DOCUMENT ATTACHMENTS POLICIES
DROP POLICY IF EXISTS "doc_attachments_select_policy" ON public.document_attachments;
DROP POLICY IF EXISTS "doc_attachments_insert_policy" ON public.document_attachments;
DROP POLICY IF EXISTS "doc_attachments_delete_policy" ON public.document_attachments;

CREATE POLICY "doc_attachments_select_policy"
  ON public.document_attachments
  FOR SELECT
  TO authenticated
  USING (
    public.is_auditor() OR
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.deleted_at IS NULL
        AND (d.status = 'PUBLISHED' OR d.created_by = (SELECT auth.uid()))
    )
  );

CREATE POLICY "doc_attachments_insert_policy"
  ON public.document_attachments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    uploader_id = (SELECT auth.uid()) AND
    public.is_active_user() AND
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.deleted_at IS NULL
        AND (d.created_by = (SELECT auth.uid()) OR public.is_admin())
    )
  );

CREATE POLICY "doc_attachments_delete_policy"
  ON public.document_attachments
  FOR DELETE
  TO authenticated
  USING (
    public.is_active_user() AND
    (uploader_id = (SELECT auth.uid()) OR public.is_admin())
  );

-- 6.5 AUDIT LOGS POLICIES
DROP POLICY IF EXISTS "audit_logs_insert_policy" ON public.audit_logs;

CREATE POLICY "audit_logs_insert_policy"
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user() AND
    (actor_id = (SELECT auth.uid()) OR public.is_admin() OR (SELECT auth.role()) = 'service_role')
  );

-- 6.6 INCIDENTS POLICIES
DROP POLICY IF EXISTS "incidents_update_policy" ON public.incidents;

CREATE POLICY "incidents_update_policy"
  ON public.incidents
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin() OR
    (public.is_auditor() AND assigned_to = (SELECT auth.uid()))
  )
  WITH CHECK (
    public.is_admin() OR
    (public.is_auditor() AND assigned_to = (SELECT auth.uid()))
  );

-- 6.7 ELIMINATE MULTIPLE PERMISSIVE POLICIES ON REMAINING TABLES
-- In earlier migrations, tables had both FOR SELECT USING (is_auditor()) and FOR ALL USING (is_admin()).
-- Since is_auditor() already includes ADMIN, FOR ALL caused multiple permissive policies on SELECT.
-- Solution: Keep FOR SELECT for auditors/admins, and restrict admin mutation policies to INSERT/UPDATE/DELETE.

-- Table: user_activity_features
DROP POLICY IF EXISTS "user_features_admin_all_policy" ON public.user_activity_features;
DROP POLICY IF EXISTS "user_features_select_policy" ON public.user_activity_features;

CREATE POLICY "user_features_select_policy"
  ON public.user_activity_features
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "user_features_admin_insert_policy"
  ON public.user_activity_features
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "user_features_admin_update_policy"
  ON public.user_activity_features
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "user_features_admin_delete_policy"
  ON public.user_activity_features
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: anomaly_detections
DROP POLICY IF EXISTS "anomalies_admin_all_policy" ON public.anomaly_detections;
DROP POLICY IF EXISTS "anomalies_select_policy" ON public.anomaly_detections;

CREATE POLICY "anomalies_select_policy"
  ON public.anomaly_detections
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "anomalies_admin_insert_policy"
  ON public.anomaly_detections
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "anomalies_admin_update_policy"
  ON public.anomaly_detections
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "anomalies_admin_delete_policy"
  ON public.anomaly_detections
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: incident_evidence
DROP POLICY IF EXISTS "incident_evidence_admin_all_policy" ON public.incident_evidence;
DROP POLICY IF EXISTS "incident_evidence_select_policy" ON public.incident_evidence;

CREATE POLICY "incident_evidence_select_policy"
  ON public.incident_evidence
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "incident_evidence_admin_insert_policy"
  ON public.incident_evidence
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "incident_evidence_admin_update_policy"
  ON public.incident_evidence
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "incident_evidence_admin_delete_policy"
  ON public.incident_evidence
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: investigation_runs
DROP POLICY IF EXISTS "investigation_runs_admin_all_policy" ON public.investigation_runs;
DROP POLICY IF EXISTS "investigation_runs_select_policy" ON public.investigation_runs;

CREATE POLICY "investigation_runs_select_policy"
  ON public.investigation_runs
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "investigation_runs_admin_insert_policy"
  ON public.investigation_runs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "investigation_runs_admin_update_policy"
  ON public.investigation_runs
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "investigation_runs_admin_delete_policy"
  ON public.investigation_runs
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: incident_reports
DROP POLICY IF EXISTS "incident_reports_admin_all_policy" ON public.incident_reports;
DROP POLICY IF EXISTS "incident_reports_select_policy" ON public.incident_reports;

CREATE POLICY "incident_reports_select_policy"
  ON public.incident_reports
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "incident_reports_admin_insert_policy"
  ON public.incident_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "incident_reports_admin_update_policy"
  ON public.incident_reports
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "incident_reports_admin_delete_policy"
  ON public.incident_reports
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: legacy_user_mapping
DROP POLICY IF EXISTS "legacy_mapping_admin_all_policy" ON public.legacy_user_mapping;
DROP POLICY IF EXISTS "legacy_mapping_select_policy" ON public.legacy_user_mapping;

CREATE POLICY "legacy_mapping_select_policy"
  ON public.legacy_user_mapping
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "legacy_mapping_admin_insert_policy"
  ON public.legacy_user_mapping
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "legacy_mapping_admin_update_policy"
  ON public.legacy_user_mapping
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "legacy_mapping_admin_delete_policy"
  ON public.legacy_user_mapping
  FOR DELETE
  TO authenticated
  USING (public.is_admin());
