# Phase 2B Migration Handoff Document

**File:** `supabase/migrations/20261121000003_invitation_lifecycle.sql`  
**Target Project:** `uaelvqspfadmivpsmgca` (ap-south-1)  
**Status:** **DRAFTED & READY FOR REVIEW — UNAPPLIED TO REMOTE**  
**Classification:** Schema Alteration & Trigger Hardening  

---

> [!IMPORTANT]
> **MANDATORY SAFEGUARD NOTICE:**  
> This migration has **NOT** been applied to the remote Supabase database. Per project safeguards, remote migrations must never be applied autonomously. This document provides the complete technical specification, statement-by-statement rationale, verification procedure, and rollback plan for human approval.

---

## 1. Complete Migration SQL Source

```sql
-- Migration: 20261121000003_invitation_lifecycle.sql
-- Description:
--   1. Expands chk_profiles_status to permit 'INVITED' status for invitation-only onboarding.
--   2. Sets column default for public.profiles.status to 'INVITED'.
--   3. Hardens public.handle_new_auth_user() to unconditionally default to role 'USER' and
--      status 'INVITED', decoupling role assignment from client-controlled raw_user_meta_data.
--   4. Preserves administrator-approved roles and statuses on conflict.
--   5. Attaches trg_prevent_profile_role_self_escalation on public.profiles to prevent
--      unauthorized direct profile role escalation.

-- Step 1: Update status CHECK constraint to include 'INVITED'
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_status;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_status
  CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'));

-- Step 2: Set default status to 'INVITED'
ALTER TABLE public.profiles
  ALTER COLUMN status SET DEFAULT 'INVITED';

-- Step 3: Recreate handle_new_auth_user trigger function with strict defaults
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    display_name,
    role,
    status,
    created_at,
    updated_at
  ) VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      SPLIT_PART(COALESCE(NEW.email, ''), '@', 1),
      'User'
    ),
    'USER',
    'INVITED',
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE
    SET email        = EXCLUDED.email,
        display_name = CASE
                         WHEN public.profiles.display_name IS NULL
                           OR public.profiles.display_name = ''
                           OR public.profiles.display_name = 'User'
                         THEN EXCLUDED.display_name
                         ELSE public.profiles.display_name
                       END,
        updated_at   = NOW();

  RETURN NEW;
END;
$$;

-- Step 4: Ensure trg_prevent_profile_role_self_escalation trigger is attached
DROP TRIGGER IF EXISTS trg_prevent_profile_role_self_escalation ON public.profiles;

CREATE TRIGGER trg_prevent_profile_role_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_role_self_escalation();

COMMENT ON FUNCTION public.handle_new_auth_user() IS
  'Secure Auth trigger: unconditionally assigns default role USER and status INVITED. Preserves existing role and status on conflict.';

COMMENT ON CONSTRAINT chk_profiles_status ON public.profiles IS
  'Enforces valid account lifecycle states: INVITED, ACTIVE, SUSPENDED, DEACTIVATED.';
```

---

## 2. Statement-by-Statement Rationale & Safety Analysis

### Step 1: Update `chk_profiles_status` Constraint
* **SQL:**
  ```sql
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_status;
  ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_status CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'));
  ```
* **Purpose:** The previous constraint restricted `status` to `('ACTIVE', 'SUSPENDED', 'DEACTIVATED')`. To support invitation-only onboarding where an account is invited but pending password setup and email confirmation, `'INVITED'` must be a valid state.
* **Safety:** Safe and backward-compatible. Expanding an enumeration or CHECK constraint with an additional permitted value does not invalidate any existing row data (`ACTIVE`, `SUSPENDED`, `DEACTIVATED`). Drops and re-adds the constraint cleanly.

### Step 2: Set Column Default for `status` to `'INVITED'` (Finding B)
* **SQL:**
  ```sql
  ALTER TABLE public.profiles ALTER COLUMN status SET DEFAULT 'INVITED';
  ```
* **Purpose:** Previously, the column default was `'ACTIVE'`. In an invitation-only model, any profile inserted without an explicit status must default to `'INVITED'`.
* **Safety:** Safe. Changing the column default in PostgreSQL 17 does not rewrite the table or alter existing rows; it only affects future `INSERT` statements that omit the `status` column.

### Step 3: Secure `handle_new_auth_user()` Trigger Function (Finding SEC-P2B-001 & C)
* **SQL:** `CREATE OR REPLACE FUNCTION public.handle_new_auth_user() ...`
* **Purpose:**
  1. **Role Decoupling:** Eliminates reading `NEW.raw_user_meta_data->>'role'`. Hardcodes `role` to `'USER'`. Clients cannot elevate to `ADMIN` or `AUDITOR` during signup.
  2. **Unconditional `INVITED` Status:** Eliminates `CASE WHEN NEW.confirmed_at IS NOT NULL THEN 'ACTIVE'`. Every newly created profile starts in `INVITED` status regardless of email confirmation state.
  3. **Role & Status Preservation on Conflict:** In the `ON CONFLICT (id) DO UPDATE` clause, only `email`, `display_name`, and `updated_at` are updated. The trigger **never** overwrites `role` or `status`. If an administrator pre-creates a profile with role `'AUDITOR'` and status `'INVITED'`, the trigger preserves that role upon user confirmation.
* **Safety:** Safe. `SECURITY DEFINER` with fixed `search_path = public, pg_temp` prevents search path hijacking.

### Step 4: Attach `trg_prevent_profile_role_self_escalation` Trigger (Finding H)
* **SQL:**
  ```sql
  DROP TRIGGER IF EXISTS trg_prevent_profile_role_self_escalation ON public.profiles;
  CREATE TRIGGER trg_prevent_profile_role_self_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_profile_role_self_escalation();
  ```
* **Purpose:** Function `prevent_profile_role_self_escalation()` was defined in migration `20261121000001` but was never attached as a trigger to `public.profiles`. Attaching it BEFORE UPDATE ensures that any attempt by a non-admin/non-service-role user to alter `role` raises an exception at the database level.
* **Safety:** Safe. The function explicitly permits updates when `auth.role() = 'service_role'` or when `OLD.role IS NOT DISTINCT FROM NEW.role` or when caller is an administrator. Normal profile updates (e.g. changing `display_name`) by standard users are uninhibited.

---

## 3. Rollback Procedure

If this migration needs to be reverted after application:

```sql
-- ROLLBACK SCRIPT for 20261121000003_invitation_lifecycle.sql

-- 1. Detach escalation trigger
DROP TRIGGER IF EXISTS trg_prevent_profile_role_self_escalation ON public.profiles;

-- 2. Restore previous handle_new_auth_user() definition from 20261121000001
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (
    id, email, display_name, role, status, created_at, updated_at
  ) VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      SPLIT_PART(COALESCE(NEW.email, ''), '@', 1),
      'User'
    ),
    'USER',
    CASE WHEN NEW.confirmed_at IS NOT NULL THEN 'ACTIVE' ELSE 'INVITED' END,
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE
    SET email        = EXCLUDED.email,
        display_name = CASE
                         WHEN public.profiles.display_name IS NULL
                           OR public.profiles.display_name = ''
                           OR public.profiles.display_name = 'User'
                         THEN EXCLUDED.display_name
                         ELSE public.profiles.display_name
                       END,
        updated_at   = NOW();
  RETURN NEW;
END;
$$;

-- 3. Restore column default to 'ACTIVE'
ALTER TABLE public.profiles ALTER COLUMN status SET DEFAULT 'ACTIVE';

-- 4. Revert status constraint (warning: only safe if 0 rows have status 'INVITED')
-- UPDATE public.profiles SET status = 'ACTIVE' WHERE status = 'INVITED';
-- ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_profiles_status;
-- ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_status CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED'));
```

---

## 4. Post-Application Verification Steps

Execute these read-only SQL queries in Supabase SQL Editor or via Supabase CLI after applying the migration:

```sql
-- Verification 1: Confirm status column default is 'INVITED'
SELECT column_name, column_default, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'profiles'
  AND column_name = 'status';
-- Expected: column_default is "'INVITED'::text" or "'INVITED'::character varying"

-- Verification 2: Confirm chk_profiles_status check constraint includes 'INVITED'
SELECT conname, pg_get_constraintdef(c.oid)
FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace
WHERE n.nspname = 'public'
  AND conname = 'chk_profiles_status';
-- Expected: CHECK (status = ANY (ARRAY['INVITED'::text, 'ACTIVE'::text, 'SUSPENDED'::text, 'DEACTIVATED'::text]))

-- Verification 3: Confirm trg_prevent_profile_role_self_escalation trigger is active
SELECT tgname, tgenabled, tgtype
FROM pg_trigger
WHERE tgname = 'trg_prevent_profile_role_self_escalation';
-- Expected: 1 row returned, tgenabled = 'O' (origin/enabled)

-- Verification 4: Inspect handle_new_auth_user() source code
SELECT pg_get_functiondef(oid)
FROM pg_proc
WHERE proname = 'handle_new_auth_user';
-- Expected: Contains 'USER', 'INVITED' and NO reference to raw_user_meta_data->>'role'
```
