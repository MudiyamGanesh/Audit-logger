-- =============================================================================
-- Migration: 20261121000004_fix_document_ownership_and_storage_policies.sql
-- Project: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- Phase: Phase 2C Security and Reliability Remediation
--
-- Objective:
-- 1. Fix nullable created_by ownership check in update_document_with_audit and
--    delete_document_with_audit using null-safe IS DISTINCT FROM comparison.
-- 2. Enforce fail-closed SQL three-valued logic checks (IS NOT TRUE) on
--    public.is_active_user() and public.is_admin() in protected RPCs.
-- 3. Enforce active-user requirement (public.is_active_user()) consistently across
--    all Storage policies (SELECT, INSERT, DELETE) on storage.objects for the
--    private 'document-attachments' bucket.
-- 4. Align Storage deletion and document_attachments deletion permissions so only
--    the parent document author (active) or administrator can delete attachments.
-- 5. Restrict document_attachments INSERT to active users where uploader_id matches
--    the authenticated caller (or caller is admin).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. FIX NULL-SAFE OWNERSHIP & FAIL-CLOSED CHECKS IN update_document_with_audit
-- -----------------------------------------------------------------------------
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

  -- Fail-closed active user evaluation (safe against NULL in three-valued logic)
  IF public.is_active_user() IS NOT TRUE THEN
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

  -- Null-safe authorization check: only document author or administrator may update
  -- Using IS DISTINCT FROM and IS NOT TRUE ensures documents with created_by IS NULL
  -- or NULL admin evaluation cannot be updated by non-admins
  IF (v_old_doc.created_by IS DISTINCT FROM v_user_id) AND (public.is_admin() IS NOT TRUE) THEN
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

REVOKE ALL ON FUNCTION public.update_document_with_audit(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_document_with_audit(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. FIX NULL-SAFE OWNERSHIP & FAIL-CLOSED CHECKS IN delete_document_with_audit
-- -----------------------------------------------------------------------------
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

  -- Fail-closed active user evaluation (safe against NULL in three-valued logic)
  IF public.is_active_user() IS NOT TRUE THEN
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

  -- Null-safe authorization check: only document author or administrator may delete
  -- Using IS DISTINCT FROM and IS NOT TRUE ensures documents with created_by IS NULL
  -- or NULL admin evaluation cannot be deleted by non-admins
  IF (v_doc.created_by IS DISTINCT FROM v_user_id) AND (public.is_admin() IS NOT TRUE) THEN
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
    -- Hard Deletion: Admin-only privilege with fail-closed check
    IF public.is_admin() IS NOT TRUE THEN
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

REVOKE ALL ON FUNCTION public.delete_document_with_audit(UUID, BOOLEAN, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_document_with_audit(UUID, BOOLEAN, TEXT, TEXT, TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. HARDEN STORAGE RLS POLICIES WITH is_active_user()
-- -----------------------------------------------------------------------------

-- Drop existing storage policies on storage.objects for document-attachments
DROP POLICY IF EXISTS "storage_attachments_select_policy" ON storage.objects;
DROP POLICY IF EXISTS "storage_attachments_insert_policy" ON storage.objects;
DROP POLICY IF EXISTS "storage_attachments_delete_policy" ON storage.objects;

-- Recreate storage_attachments_select_policy requiring active account
CREATE POLICY "storage_attachments_select_policy"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'document-attachments' AND
    public.is_active_user() AND
    (
      public.is_auditor() OR
      EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id::text = (storage.foldername(name))[1]
          AND d.deleted_at IS NULL
          AND (d.status = 'PUBLISHED' OR d.created_by = auth.uid())
      )
    )
  );

-- Recreate storage_attachments_insert_policy requiring active account and author or admin
CREATE POLICY "storage_attachments_insert_policy"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'document-attachments' AND
    public.is_active_user() AND
    (
      public.is_admin() OR
      EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id::text = (storage.foldername(name))[1]
          AND d.created_by = auth.uid()
          AND d.deleted_at IS NULL
      )
    )
  );

-- Recreate storage_attachments_delete_policy requiring active account and author or admin
CREATE POLICY "storage_attachments_delete_policy"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'document-attachments' AND
    public.is_active_user() AND
    (
      public.is_admin() OR
      EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id::text = (storage.foldername(name))[1]
          AND d.created_by = auth.uid()
          AND d.deleted_at IS NULL
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 4. HARDEN document_attachments RLS POLICIES WITH is_active_user()
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS "doc_attachments_select_policy" ON public.document_attachments;
DROP POLICY IF EXISTS "doc_attachments_insert_policy" ON public.document_attachments;
DROP POLICY IF EXISTS "doc_attachments_delete_policy" ON public.document_attachments;

CREATE POLICY "doc_attachments_select_policy"
  ON public.document_attachments
  FOR SELECT
  TO authenticated
  USING (
    public.is_active_user() AND
    (
      public.is_auditor() OR
      EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = document_id
          AND d.deleted_at IS NULL
          AND (d.status = 'PUBLISHED' OR d.created_by = auth.uid())
      )
    )
  );

CREATE POLICY "doc_attachments_insert_policy"
  ON public.document_attachments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user() AND
    (
      public.is_admin() OR
      (
        uploader_id = auth.uid() AND
        EXISTS (
          SELECT 1 FROM public.documents d
          WHERE d.id = document_id
            AND d.created_by = auth.uid()
            AND d.deleted_at IS NULL
        )
      )
    )
  );

CREATE POLICY "doc_attachments_delete_policy"
  ON public.document_attachments
  FOR DELETE
  TO authenticated
  USING (
    public.is_active_user() AND
    (
      public.is_admin() OR
      EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = document_id
          AND d.created_by = auth.uid()
          AND d.deleted_at IS NULL
      )
    )
  );
