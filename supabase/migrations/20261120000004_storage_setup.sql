-- =============================================================================
-- MIGRATION: 20261120000004_storage_setup.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PURPOSE: Supabase Storage bucket initialization and private storage security policies
-- AUTHOR: Supabase PostgreSQL Security Specialist
-- =============================================================================

-- =============================================================================
-- 1. INITIALIZE PRIVATE STORAGE BUCKET
-- Bucket is explicitly PRIVATE (public = false)
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'document-attachments',
  'document-attachments',
  false,
  52428800, -- 50 Megabytes limit per file
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/csv',
    'image/png',
    'image/jpeg'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/csv',
    'image/png',
    'image/jpeg'
  ]::text[];

-- =============================================================================
-- 2. STORAGE OBJECTS ROW LEVEL SECURITY POLICIES
-- Path convention: {document_id}/{attachment_id}_{filename}
-- =============================================================================

-- 2.1 SELECT / READ POLICY
-- Permits downloading attachments only if user has authorized access to parent document
CREATE POLICY "storage_attachments_select_policy"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'document-attachments' AND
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

-- 2.2 INSERT / UPLOAD POLICY
-- Permits uploading attachments only if user owns the target document and it is active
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

-- 2.3 DELETE POLICY
-- Permits deleting attachments only if user owns the target document or is Administrator
CREATE POLICY "storage_attachments_delete_policy"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'document-attachments' AND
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
