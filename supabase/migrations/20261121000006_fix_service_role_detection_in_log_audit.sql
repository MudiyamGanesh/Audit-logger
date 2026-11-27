-- =============================================================================
-- MIGRATION: 20261121000006_fix_service_role_detection_in_log_audit.sql
-- PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
-- PHASE: Phase 2 Acceptance — Service Role Detection in log_audit_event
-- PURPOSE: Ensure log_audit_event detects service_role callers when PostgREST
--          passes role via auth.role() or request.jwt.claims JSON in PostgreSQL 17.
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
  v_claims_raw TEXT;
  v_jwt_role TEXT := '';
BEGIN
  v_caller_uid := auth.uid();
  
  -- Check auth.role()
  BEGIN
    v_jwt_role := COALESCE(auth.role(), '');
  EXCEPTION WHEN OTHERS THEN
    v_jwt_role := '';
  END;

  -- Fallback to request.jwt.claim.role or request.jwt.claims JSON
  IF v_jwt_role = '' THEN
    v_jwt_role := COALESCE(current_setting('request.jwt.claim.role', true), '');
  END IF;
  IF v_jwt_role = '' THEN
    v_claims_raw := NULLIF(current_setting('request.jwt.claims', true), '');
    IF v_claims_raw IS NOT NULL THEN
      BEGIN
        v_jwt_role := COALESCE((v_claims_raw::jsonb ->> 'role'), '');
      EXCEPTION WHEN OTHERS THEN
        v_jwt_role := '';
      END;
    END IF;
  END IF;

  -- Check if caller is backend service role or superuser
  v_is_service_role := (v_jwt_role = 'service_role')
                       OR (session_user IN ('service_role', 'postgres'))
                       OR (current_user = 'service_role')
                       OR (session_user = 'postgres' AND v_jwt_role NOT IN ('authenticated', 'anon'));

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

-- Preserve execution permissions
REVOKE ALL ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) TO service_role;
