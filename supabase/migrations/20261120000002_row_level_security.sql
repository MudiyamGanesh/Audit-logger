-- =============================================================================
-- MIGRATION: 20261120000002_row_level_security.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PURPOSE: Implement Row Level Security (RLS) policies and security helpers
-- AUTHOR: Supabase PostgreSQL Security Specialist
-- =============================================================================

-- =============================================================================
-- 1. SECURITY DEFINER HELPER FUNCTIONS
-- Explicit search_path prevents search_path hijacking vulnerabilities
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND status = 'ACTIVE';
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'ADMIN' AND status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_auditor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('ADMIN', 'AUDITOR') AND status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'ACTIVE'
  );
$$;

-- Revoke public execution and restrict to authenticated accounts
REVOKE ALL ON FUNCTION public.get_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_auditor() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_auditor() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

-- =============================================================================
-- 2. ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legacy_user_mapping ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anomaly_detections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investigation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_status_history ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 3. PROFILES POLICIES
-- =============================================================================

-- Read: Admins and Auditors can see all profiles; users can see their own profile
CREATE POLICY "profiles_select_policy"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    public.is_auditor() OR id = auth.uid()
  );

-- Self-update: Users can update their display_name, but CANNOT self-elevate role or status
CREATE POLICY "profiles_self_update_policy"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = auth.uid() AND public.is_active_user()
  )
  WITH CHECK (
    id = auth.uid() AND
    role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()) AND
    status = (SELECT p.status FROM public.profiles p WHERE p.id = auth.uid())
  );

-- Admin full management
CREATE POLICY "profiles_admin_update_policy"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "profiles_admin_insert_policy"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "profiles_admin_delete_policy"
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- =============================================================================
-- 4. LEGACY USER MAPPING POLICIES
-- =============================================================================
CREATE POLICY "legacy_mapping_select_policy"
  ON public.legacy_user_mapping
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "legacy_mapping_admin_all_policy"
  ON public.legacy_user_mapping
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- 5. DOCUMENTS POLICIES
-- =============================================================================

-- Select:
-- - Admins & Auditors: see all documents
-- - Active Users: see non-deleted PUBLISHED documents, or their own documents (DRAFT/IN_REVIEW)
CREATE POLICY "documents_select_policy"
  ON public.documents
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin() OR
    (
      public.is_auditor() AND deleted_at IS NULL
    ) OR
    (
      public.is_active_user() AND
      deleted_at IS NULL AND
      (status = 'PUBLISHED' OR created_by = auth.uid())
    )
  );

-- Insert: Active users can create documents for themselves; Admins can create for anyone
CREATE POLICY "documents_insert_policy"
  ON public.documents
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user() AND
    (created_by = auth.uid() OR public.is_admin())
  );

-- Update: Admins can update any non-deleted doc; Users can update only their own non-deleted doc
CREATE POLICY "documents_update_policy"
  ON public.documents
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin() OR
    (
      public.is_active_user() AND
      created_by = auth.uid() AND
      deleted_at IS NULL
    )
  )
  WITH CHECK (
    public.is_admin() OR
    (
      public.is_active_user() AND
      created_by = auth.uid() AND
      deleted_at IS NULL
    )
  );

-- Delete (Hard Delete): Reserved for Admins. Ordinary users perform soft deletion via UPDATE.
CREATE POLICY "documents_delete_policy"
  ON public.documents
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- =============================================================================
-- 6. DOCUMENT VERSIONS POLICIES
-- =============================================================================
CREATE POLICY "doc_versions_select_policy"
  ON public.document_versions
  FOR SELECT
  TO authenticated
  USING (
    public.is_auditor() OR
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.deleted_at IS NULL
        AND (d.status = 'PUBLISHED' OR d.created_by = auth.uid())
    )
  );

CREATE POLICY "doc_versions_insert_policy"
  ON public.document_versions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.created_by = auth.uid()
        AND d.deleted_at IS NULL
    )
  );

-- =============================================================================
-- 7. DOCUMENT ATTACHMENTS POLICIES
-- =============================================================================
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
        AND (d.status = 'PUBLISHED' OR d.created_by = auth.uid())
    )
  );

CREATE POLICY "doc_attachments_insert_policy"
  ON public.document_attachments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.created_by = auth.uid()
        AND d.deleted_at IS NULL
    )
  );

CREATE POLICY "doc_attachments_delete_policy"
  ON public.document_attachments
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_id
        AND d.created_by = auth.uid()
        AND d.deleted_at IS NULL
    )
  );

-- =============================================================================
-- 8. AUDIT LOGS POLICIES (APPEND-ONLY)
-- No UPDATE or DELETE policies are declared. Immutability is enforced.
-- =============================================================================

-- Select: Restricted strictly to ADMIN and AUDITOR roles. Ordinary users cannot inspect audit logs.
CREATE POLICY "audit_logs_select_policy"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

-- Insert: Active authenticated users can record audit entries for their own actions.
CREATE POLICY "audit_logs_insert_policy"
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user() AND
    (actor_id = auth.uid() OR public.is_admin())
  );

-- =============================================================================
-- 9. USER ACTIVITY FEATURES & ANOMALY DETECTIONS
-- =============================================================================
CREATE POLICY "user_features_select_policy"
  ON public.user_activity_features
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "user_features_admin_all_policy"
  ON public.user_activity_features
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "anomalies_select_policy"
  ON public.anomaly_detections
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "anomalies_admin_all_policy"
  ON public.anomaly_detections
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- 10. INCIDENT MANAGEMENT & INVESTIGATION POLICIES
-- =============================================================================

-- Incidents
CREATE POLICY "incidents_select_policy"
  ON public.incidents
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "incidents_insert_policy"
  ON public.incidents
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_auditor());

CREATE POLICY "incidents_update_policy"
  ON public.incidents
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin() OR
    (public.is_auditor() AND assigned_to = auth.uid())
  )
  WITH CHECK (
    public.is_admin() OR
    (public.is_auditor() AND assigned_to = auth.uid())
  );

CREATE POLICY "incidents_delete_policy"
  ON public.incidents
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Incident Evidence
CREATE POLICY "incident_evidence_select_policy"
  ON public.incident_evidence
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "incident_evidence_admin_all_policy"
  ON public.incident_evidence
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Investigation Runs
CREATE POLICY "investigation_runs_select_policy"
  ON public.investigation_runs
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "investigation_runs_admin_all_policy"
  ON public.investigation_runs
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Incident Reports
CREATE POLICY "incident_reports_select_policy"
  ON public.incident_reports
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "incident_reports_admin_all_policy"
  ON public.incident_reports
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Incident Status History (Append-only)
CREATE POLICY "incident_status_hist_select_policy"
  ON public.incident_status_history
  FOR SELECT
  TO authenticated
  USING (public.is_auditor());

CREATE POLICY "incident_status_hist_insert_policy"
  ON public.incident_status_history
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_auditor());
