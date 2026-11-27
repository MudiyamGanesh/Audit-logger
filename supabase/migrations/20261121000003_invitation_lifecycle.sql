-- =============================================================================
-- Migration: 20261121000003_invitation_lifecycle.sql
-- Description: Phase 2B Invitation Lifecycle & Role-Based Onboarding Hardening
-- Lifecycle: INVITED -> ACTIVE -> SUSPENDED (or DEACTIVATED)
--
-- Security Fixes:
-- 1. SEC-P2B-001: Strictly hardcode role = 'USER' in the database trigger. Never
--    trust client-supplied raw_user_meta_data for role assignment.
-- 2. Invitation Lifecycle Invariant: Every newly created profile must begin with
--    status 'INVITED', regardless of email confirmation state (confirmed_at).
--    Email confirmation alone MUST NOT activate an account.
--    Only the explicitly authorized POST /api/v1/auth/activate flow transitions to 'ACTIVE'.
-- The trusted administrator-approved role (e.g. 'AUDITOR') is assigned exclusively
-- by the backend POST /api/v1/auth/invite endpoint using service-role upsert.
-- =============================================================================

-- 1. Expand profiles status check constraint to include 'INVITED' and set default to 'INVITED'
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_status;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_status
  CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'));

ALTER TABLE public.profiles
  ALTER COLUMN status SET DEFAULT 'INVITED';

-- 2. Update auth integration trigger
-- NEVER trust client-supplied metadata for role assignment!
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_display_name TEXT;
BEGIN
  v_display_name := COALESCE(
    NEW.raw_user_meta_data->>'display_name',
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, email, display_name, role, status)
  VALUES (
    NEW.id,
    NEW.email,
    v_display_name,
    'USER',   -- Strictly default to least-privileged USER; role promotion is exclusively via backend admin API
    'INVITED' -- Invariant: EVERY newly created profile strictly begins with status 'INVITED'.
              -- Email confirmation alone MUST NOT activate an account.
              -- Only the explicitly authorized POST /api/v1/auth/activate flow transitions to 'ACTIVE'.
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = EXCLUDED.display_name,
        updated_at = NOW();
    -- Note: ON CONFLICT purposefully does NOT update role or status, preserving
    -- any administrator-approved role or status already set by the backend invitation flow.

  RETURN NEW;
END;
$$;

-- Ensure execution privileges remain strictly revoked from unauthenticated callers
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- 3. Attach role & status self-escalation prevention trigger
-- Provides defense-in-depth database enforcement ensuring authenticated non-admin users
-- cannot modify role or status columns even if RLS were bypassed.
CREATE OR REPLACE FUNCTION public.prevent_profile_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status) THEN
    -- Allow trusted backend service_role and database superusers
    IF current_user IN ('postgres', 'supabase_admin') OR auth.role() = 'service_role' THEN
      RETURN NEW;
    END IF;

    -- For authenticated users, require ADMIN role
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized: Only system administrators may alter user roles or account status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_role_self_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_role_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_role_self_escalation();

REVOKE ALL ON FUNCTION public.prevent_profile_role_self_escalation() FROM PUBLIC, anon, authenticated;

-- Comment for schema documentation
COMMENT ON CONSTRAINT chk_profiles_status ON public.profiles IS 
  'Enforces account onboarding lifecycle: INVITED -> ACTIVE -> SUSPENDED/DEACTIVATED';
