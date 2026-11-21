-- =============================================================================
-- Migration: 20261121000003_invitation_lifecycle.sql
-- Description: Phase 2B Invitation Lifecycle & Role-Based Onboarding Hardening
-- Lifecycle: INVITED -> ACTIVE -> SUSPENDED (or DEACTIVATED)
-- =============================================================================

-- 1. Expand profiles status check constraint to include 'INVITED'
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_status;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_status
  CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'));

-- 2. Update auth integration trigger to support invited status and assigned role
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role TEXT;
  v_display_name TEXT;
BEGIN
  -- Extract and validate requested role from metadata (only permitted values)
  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'USER');
  IF v_role NOT IN ('ADMIN', 'AUDITOR', 'USER') THEN
    v_role := 'USER';
  END IF;

  v_display_name := COALESCE(
    NEW.raw_user_meta_data->>'display_name',
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, email, display_name, role, status)
  VALUES (
    NEW.id,
    NEW.email,
    v_display_name,
    v_role,
    -- Default to INVITED status unless email is confirmed at creation
    CASE
      WHEN NEW.confirmed_at IS NOT NULL THEN 'ACTIVE'
      ELSE 'INVITED'
    END
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = EXCLUDED.display_name,
        updated_at = NOW();

  RETURN NEW;
END;
$$;

-- Ensure execution privileges remain strictly revoked from unauthenticated callers
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- Comment for schema documentation
COMMENT ON CONSTRAINT chk_profiles_status ON public.profiles IS 
  'Enforces account onboarding lifecycle: INVITED -> ACTIVE -> SUSPENDED/DEACTIVATED';
