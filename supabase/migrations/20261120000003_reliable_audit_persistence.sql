-- =============================================================================
-- MIGRATION: 20261120000003_reliable_audit_persistence.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PURPOSE: Atomic transactional mutation & audit persistence functions
-- AUTHOR: Supabase PostgreSQL Security Specialist
-- =============================================================================

-- =============================================================================
-- 1. GENERIC AUDIT EVENT LOGGER RPC
-- Can be called securely by Express backend or database triggers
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
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
  v_email_snapshot TEXT := NULL;
  v_name_snapshot TEXT := NULL;
  v_role_snapshot TEXT := NULL;
  v_legacy_user_id INT := NULL;
  v_log_id UUID;
BEGIN
  -- Determine actor: explicit parameter (for system/service role) or current auth user
  v_actor_id := COALESCE(p_actor_id, auth.uid());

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

GRANT EXECUTE ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) TO authenticated, service_role;

-- =============================================================================
-- 2. TRANSACTIONAL DOCUMENT CREATION WITH GUARANTEED AUDIT LOGGING
-- Inserts document + version 1 + audit log atomically
-- =============================================================================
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
SET search_path = public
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

GRANT EXECUTE ON FUNCTION public.create_document_with_audit(TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) TO authenticated;

-- =============================================================================
-- 3. TRANSACTIONAL DOCUMENT UPDATE WITH GUARANTEED AUDIT LOGGING
-- Captures pre-mutation state, updates document + creates version + logs audit atomically
-- =============================================================================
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
SET search_path = public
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

GRANT EXECUTE ON FUNCTION public.update_document_with_audit(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) TO authenticated;

-- =============================================================================
-- 4. TRANSACTIONAL DOCUMENT DELETION WITH GUARANTEED AUDIT LOGGING
-- Supports soft deletion (default) or hard deletion (admin only) with atomic audit logging
-- =============================================================================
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
SET search_path = public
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

GRANT EXECUTE ON FUNCTION public.delete_document_with_audit(UUID, BOOLEAN, TEXT, TEXT, TEXT) TO authenticated;
