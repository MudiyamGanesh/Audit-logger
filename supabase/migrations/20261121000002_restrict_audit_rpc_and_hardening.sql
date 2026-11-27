-- =============================================================================
-- MIGRATION: 20261121000002_restrict_audit_rpc_and_hardening.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PHASE: Phase 1.2 Security Advisor Remediation
-- PURPOSE: Restrict log_audit_event from direct client execution.
--          Only service_role (backend workers) and internal SECURITY DEFINER RPCs
--          (create/update/delete_document_with_audit) can invoke audit logging.
--          Ordinary authenticated browser users cannot submit arbitrary audit events.
-- =============================================================================

-- 1. REVOKE DIRECT EXECUTION OF log_audit_event FROM AUTHENTICATED AND PUBLIC
REVOKE ALL ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- 2. GRANT EXCLUSIVE EXECUTE TO SERVICE_ROLE (FOR BACKEND WORKERS & INGEST)
GRANT EXECUTE ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) TO service_role;
