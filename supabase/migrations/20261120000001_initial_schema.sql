-- =============================================================================
-- MIGRATION: 20261120000001_initial_schema.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PURPOSE: Complete planned PostgreSQL schema foundation
-- AUTHOR: Supabase Database Architecture Specialist
-- =============================================================================

-- Enable required cryptographic and UUID extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 0. TRIGGER FUNCTION: set_updated_at
-- Automatically maintains updated_at column on record modification
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 1. IDENTITY & ACCESS MANAGEMENT
-- =============================================================================

-- 1.1 PROFILES TABLE
-- Extends Supabase auth.users with application roles and account lifecycle status
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER'
    CONSTRAINT chk_profiles_role CHECK (role IN ('ADMIN', 'AUDITOR', 'USER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CONSTRAINT chk_profiles_status CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED')),
  legacy_user_id INT NULL UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 1.2 LEGACY USER MAPPING TABLE
-- Preserves relationship between legacy MySQL numeric IDs and Supabase UUIDs
CREATE TABLE IF NOT EXISTS public.legacy_user_mapping (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_user_id INT NOT NULL UNIQUE,
  supabase_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  legacy_name TEXT NOT NULL,
  legacy_email TEXT NOT NULL,
  legacy_role TEXT NOT NULL DEFAULT 'MEMBER',
  migration_status TEXT NOT NULL DEFAULT 'PENDING_INVITATION'
    CONSTRAINT chk_migration_status CHECK (migration_status IN ('PENDING_INVITATION', 'INVITED', 'CLAIMED', 'HISTORICAL_ONLY')),
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  mapped_at TIMESTAMPTZ NULL
);

-- =============================================================================
-- 2. DOCUMENT MANAGEMENT
-- =============================================================================

-- 2.1 DOCUMENTS TABLE
-- Primary document entity supporting ownership, versioning, and soft deletion
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  content TEXT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CONSTRAINT chk_documents_status CHECK (status IN ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED')),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  legacy_created_by INT NULL,
  deleted_at TIMESTAMPTZ NULL,
  deleted_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.2 DOCUMENT VERSIONS TABLE
-- Preserves immutable historical snapshots of document revisions
CREATE TABLE IF NOT EXISTS public.document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NULL,
  status TEXT NOT NULL,
  author_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  change_summary TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_document_version UNIQUE (document_id, version_number)
);

-- 2.3 DOCUMENT ATTACHMENTS TABLE
-- Metadata for binary attachments stored in Supabase Storage
CREATE TABLE IF NOT EXISTS public.document_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  bucket_id TEXT NOT NULL DEFAULT 'document-attachments',
  storage_path TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  checksum TEXT NULL,
  uploader_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 3. AUDIT & ANOMALY DETECTION
-- =============================================================================

-- 3.1 AUDIT LOGS TABLE
-- Append-only application activity history for security auditing and ML ingestion
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email_snapshot TEXT NULL,
  actor_name_snapshot TEXT NULL,
  actor_role_snapshot TEXT NULL,
  legacy_user_id INT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  old_data JSONB NULL,
  new_data JSONB NULL,
  ip_address TEXT NULL,
  user_agent TEXT NULL,
  correlation_id TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.2 USER ACTIVITY FEATURES TABLE
-- Aggregated temporal behavioral features for ML anomaly detection
CREATE TABLE IF NOT EXISTS public.user_activity_features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  legacy_user_id INT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  window_end TIMESTAMPTZ NOT NULL,
  activity_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  feature_vector JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.3 ANOMALY DETECTIONS TABLE
-- Unsupervised ML anomaly scores and classifications
CREATE TABLE IF NOT EXISTS public.anomaly_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  anomaly_score DOUBLE PRECISION NOT NULL,
  severity TEXT NOT NULL
    CONSTRAINT chk_anomaly_severity CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'DETECTED'
    CONSTRAINT chk_anomaly_status CHECK (status IN ('DETECTED', 'INVESTIGATING', 'CONFIRMED_INCIDENT', 'FALSE_POSITIVE', 'RESOLVED')),
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  feature_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 4. INCIDENT MANAGEMENT & AI INVESTIGATION
-- =============================================================================

-- 4.1 INCIDENTS TABLE
-- Security incidents generated from anomaly detections or manual escalations
CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL
    CONSTRAINT chk_incident_severity CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'OPEN'
    CONSTRAINT chk_incident_status CHECK (status IN ('OPEN', 'IN_INVESTIGATION', 'CONTAINED', 'RESOLVED', 'CLOSED')),
  category TEXT NOT NULL
    CONSTRAINT chk_incident_category CHECK (category IN (
      'UNAUTHORIZED_ACCESS', 'DATA_EXFILTRATION', 'SUSPICIOUS_MUTATION',
      'PRIVILEGE_ABUSE', 'RATE_ANOMALY', 'OTHER'
    )),
  assigned_to UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_incidents_updated_at
  BEFORE UPDATE ON public.incidents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.2 INCIDENT EVIDENCE TABLE
-- Correlates incidents with audit logs, anomaly detections, and snapshots
CREATE TABLE IF NOT EXISTS public.incident_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL
    CONSTRAINT chk_evidence_type CHECK (evidence_type IN (
      'AUDIT_LOG', 'ANOMALY_DETECTION', 'USER_FEATURE', 'DIFF_SNAPSHOT', 'EXTERNAL_LOG'
    )),
  source_record_id TEXT NOT NULL,
  evidence_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4.3 INVESTIGATION RUNS TABLE
-- Tracks execution of LangGraph AI multi-agent investigation workflows
CREATE TABLE IF NOT EXISTS public.investigation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CONSTRAINT chk_investigation_status CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
  model_provider TEXT NOT NULL,
  model_name TEXT NOT NULL,
  workflow_version TEXT NOT NULL,
  input_parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_details JSONB NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ NULL
);

-- 4.4 INCIDENT REPORTS TABLE
-- Structured findings and AI-synthesized incident reasoning reports
CREATE TABLE IF NOT EXISTS public.incident_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  investigation_run_id UUID NULL REFERENCES public.investigation_runs(id) ON DELETE SET NULL,
  version INT NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  detailed_findings TEXT NOT NULL,
  root_cause_analysis TEXT NULL,
  recommended_remediations JSONB NOT NULL DEFAULT '[]'::jsonb,
  threat_indicators JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_incident_report_version UNIQUE (incident_id, version)
);

-- 4.5 INCIDENT STATUS HISTORY TABLE
-- Full audit trail of incident status transitions
CREATE TABLE IF NOT EXISTS public.incident_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  previous_status TEXT NULL,
  new_status TEXT NOT NULL,
  changed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 5. INDEXING STRATEGY
-- =============================================================================

-- Profiles
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- Legacy User Mapping
CREATE INDEX IF NOT EXISTS idx_legacy_user_map_status ON public.legacy_user_mapping(migration_status);
CREATE INDEX IF NOT EXISTS idx_legacy_user_map_legacy_id ON public.legacy_user_mapping(legacy_user_id);

-- Documents
CREATE INDEX IF NOT EXISTS idx_documents_created_by ON public.documents(created_by);
CREATE INDEX IF NOT EXISTS idx_documents_status ON public.documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_deleted_at ON public.documents(deleted_at);
CREATE INDEX IF NOT EXISTS idx_documents_updated_at ON public.documents(updated_at DESC);

-- Document Versions & Attachments
CREATE INDEX IF NOT EXISTS idx_doc_versions_doc_id ON public.document_versions(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_attachments_doc_id ON public.document_attachments(document_id);

-- Audit Logs (High-throughput query indexes)
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON public.audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_correlation_id ON public.audit_logs(correlation_id) WHERE correlation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_action ON public.audit_logs(actor_id, action);

-- Anomaly Detections & Features
CREATE INDEX IF NOT EXISTS idx_anomaly_user_id ON public.anomaly_detections(user_id);
CREATE INDEX IF NOT EXISTS idx_anomaly_severity ON public.anomaly_detections(severity);
CREATE INDEX IF NOT EXISTS idx_anomaly_status ON public.anomaly_detections(status);
CREATE INDEX IF NOT EXISTS idx_anomaly_detected_at ON public.anomaly_detections(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_features_user_window ON public.user_activity_features(user_id, window_start, window_end);

-- Incidents & Investigation
CREATE INDEX IF NOT EXISTS idx_incidents_status ON public.incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_severity ON public.incidents(severity);
CREATE INDEX IF NOT EXISTS idx_incidents_assigned_to ON public.incidents(assigned_to);
CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON public.incidents(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incident_evidence_incident_id ON public.incident_evidence(incident_id);
CREATE INDEX IF NOT EXISTS idx_investigation_runs_incident_id ON public.investigation_runs(incident_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_incident_id ON public.incident_reports(incident_id);
CREATE INDEX IF NOT EXISTS idx_incident_status_hist_incident ON public.incident_status_history(incident_id);

-- =============================================================================
-- 6. AUTH INTEGRATION TRIGGER
-- Handles user registration / invitation from Supabase auth.users
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, role, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    'USER',   -- Default to least-privileged role
    'ACTIVE'  -- Active status upon verified invitation
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
