-- =============================================================================
-- Migration: 20261122000001_google_oauth_and_role_management.sql
-- Description: Phase 3.1 Google OAuth Open Registration, Profile Lifecycle & Admin Role Management
-- 
-- Requirements:
-- 1. Google OAuth identities verified by Google automatically receive role = 'USER' and status = 'ACTIVE'.
-- 2. Email invitation onboarding retains role = 'USER' (or admin-specified role) and status = 'INVITED'.
-- 3. On subsequent logins or conflict, existing role and status are NEVER overwritten (ADMIN/AUDITOR preserved).
-- 4. Last-Admin Protection: Prevent demoting, deactivating, or deleting the last active system administrator.
-- 5. Defense-in-depth trigger prevents privilege escalation and ensures immutable roles for non-admins.
-- =============================================================================

-- 1. Update auth user creation trigger
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_display_name TEXT;
  v_provider TEXT;
  v_is_google BOOLEAN;
  v_status TEXT;
  v_existing_id UUID;
BEGIN
  -- Extract display name with sensible fallbacks
  v_display_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    NEW.raw_user_meta_data->>'display_name',
    split_part(NEW.email, '@', 1)
  );

  -- Determine if identity was authenticated via Google OAuth
  v_provider := COALESCE(NEW.raw_app_meta_data->>'provider', '');
  v_is_google := (
    v_provider = 'google' OR
    (NEW.raw_app_meta_data->'providers') ? 'google'
  );

  -- Approved Phase 3.1 Policy:
  -- Verified Google registration receives status = 'ACTIVE' and role = 'USER'.
  -- Email/password invitation workflow retains status = 'INVITED'.
  IF v_is_google AND (
    NEW.email_confirmed_at IS NOT NULL OR
    NEW.confirmed_at IS NOT NULL OR
    (NEW.raw_user_meta_data->>'email_verified')::boolean IS TRUE
  ) THEN
    v_status := 'ACTIVE';
  ELSE
    v_status := 'INVITED';
  END IF;

  -- Defense against duplicate inserts and preservation of existing roles
  SELECT id INTO v_existing_id
  FROM public.profiles
  WHERE id = NEW.id;

  IF v_existing_id IS NOT NULL THEN
    -- Existing profile: update non-sensitive metadata only.
    -- NEVER overwrite role or status on subsequent OAuth sign-ins!
    UPDATE public.profiles
    SET email = NEW.email,
        display_name = COALESCE(v_display_name, display_name),
        updated_at = NOW()
    WHERE id = NEW.id;
  ELSE
    -- Check for email collision (e.g. pre-existing email account)
    SELECT id INTO v_existing_id
    FROM public.profiles
    WHERE email = NEW.email;

    IF v_existing_id IS NOT NULL THEN
      -- Email already registered under a different identity
      -- Update display name if unset, but preserve existing identity and role
      UPDATE public.profiles
      SET updated_at = NOW()
      WHERE id = v_existing_id;
    ELSE
      -- Insert new profile with least-privileged USER role
      INSERT INTO public.profiles (id, email, display_name, role, status)
      VALUES (
        NEW.id,
        NEW.email,
        v_display_name,
        'USER',   -- Strictly least-privileged USER role; role elevation is via Admin Role Management
        v_status  -- ACTIVE for verified Google OAuth; INVITED for email onboarding
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Ensure execution privileges remain revoked from unauthenticated callers
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- 2. Update role & status self-escalation prevention trigger with Last-Admin Protection
CREATE OR REPLACE FUNCTION public.prevent_profile_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_active_admin_count INT;
BEGIN
  -- Last-Admin Protection:
  -- If an active ADMIN is being demoted (role != 'ADMIN') or deactivated/suspended (status != 'ACTIVE')
  IF OLD.role = 'ADMIN' AND OLD.status = 'ACTIVE' AND (NEW.role IS DISTINCT FROM 'ADMIN' OR NEW.status IS DISTINCT FROM 'ACTIVE') THEN
    SELECT COUNT(*) INTO v_active_admin_count
    FROM public.profiles
    WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id != OLD.id;

    IF v_active_admin_count = 0 THEN
      RAISE EXCEPTION 'Cannot demote, suspend, or deactivate the last active system administrator.';
    END IF;
  END IF;

  -- Authorization check for role or status modification
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status) THEN
    -- Allow trusted backend service_role and database superusers
    IF current_user IN ('postgres', 'supabase_admin') OR auth.role() = 'service_role' THEN
      RETURN NEW;
    END IF;

    -- For authenticated callers, require ADMIN role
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

-- 3. Last-Admin Deletion Protection trigger
CREATE OR REPLACE FUNCTION public.prevent_last_admin_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_active_admin_count INT;
BEGIN
  IF OLD.role = 'ADMIN' AND OLD.status = 'ACTIVE' THEN
    SELECT COUNT(*) INTO v_active_admin_count
    FROM public.profiles
    WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id != OLD.id;

    IF v_active_admin_count = 0 THEN
      RAISE EXCEPTION 'Cannot delete the last active system administrator.';
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_last_admin_deletion ON public.profiles;
CREATE TRIGGER trg_prevent_last_admin_deletion
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_last_admin_deletion();

REVOKE ALL ON FUNCTION public.prevent_last_admin_deletion() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.prevent_last_admin_deletion() IS 
  'Guarantees system survivability by prohibiting deletion of the last remaining active system administrator.';
