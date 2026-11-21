# Phase 1.1 — Security Remediation Report

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Target:** Supabase PostgreSQL 17 (`uaelvqspfadmivpsmgca`)  
**Scope:** Security Advisor Findings, Least-Privilege Grants, Function Search Paths, Audit Integrity, and RBAC Invariants.

---

## 1. Security Advisor Findings Overview

The Supabase Security Advisor flagged 25 initial warnings categorized under three specific rules:
1. `function_search_path_mutable` (3 findings)
2. `anon_security_definer_function_executable` (11 findings)
3. `authenticated_security_definer_function_executable` (11 findings)

In addition, an architectural audit of the active SQL routines identified two critical security risks:
4. **Audit Actor Identity Forgery:** In `log_audit_event`, the caller could provide an arbitrary `p_actor_id` to attribute audit events to other users.
5. **Legacy Role Self-Escalation:** The prototype function `handle_new_user` permitted user-editable `raw_user_meta_data->>'role'` to dictate system roles.

---

## 2. In-Depth Remediation Analysis

### 2.1 Least-Privilege EXECUTE Permissions

#### Problem Statement
In PostgreSQL, when a new function is created without explicit revocation, execution privilege is automatically granted to the pseudo-role `PUBLIC`. Under Supabase's PostgREST architecture, `PUBLIC` includes both `anon` and `authenticated` roles. This resulted in two major issues:
1. Unauthenticated (`anon`) users could invoke `SECURITY DEFINER` document mutation RPCs (`create_document_with_audit`, `update_document_with_audit`, `delete_document_with_audit`, `log_audit_event`) via `/rest/v1/rpc/...`.
2. Internal database trigger functions (`handle_new_auth_user`, `prevent_profile_role_self_escalation`, `enforce_audit_immutability`, `set_updated_at`) were unnecessarily exposed as callable RPC endpoints.

#### Remediation Implemented
1. **Trigger Functions Isolated:**
   ```sql
   REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
   REVOKE ALL ON FUNCTION public.prevent_profile_role_self_escalation() FROM PUBLIC, anon, authenticated;
   REVOKE ALL ON FUNCTION public.enforce_audit_immutability() FROM PUBLIC, anon, authenticated;
   REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
   ```
   *Impact:* Trigger functions are completely inaccessible from HTTP/REST endpoints. The PostgreSQL trigger engine executes them with internal owner permissions.
2. **Anonymous Access Revoked on Protected RPCs:**
   ```sql
   REVOKE ALL ON FUNCTION public.create_document_with_audit(...) FROM PUBLIC, anon;
   GRANT EXECUTE ON FUNCTION public.create_document_with_audit(...) TO authenticated;

   REVOKE ALL ON FUNCTION public.update_document_with_audit(...) FROM PUBLIC, anon;
   GRANT EXECUTE ON FUNCTION public.update_document_with_audit(...) TO authenticated;

   REVOKE ALL ON FUNCTION public.delete_document_with_audit(...) FROM PUBLIC, anon;
   GRANT EXECUTE ON FUNCTION public.delete_document_with_audit(...) TO authenticated;

   REVOKE ALL ON FUNCTION public.log_audit_event(...) FROM PUBLIC, anon;
   GRANT EXECUTE ON FUNCTION public.log_audit_event(...) TO authenticated, service_role;
   ```
   *Impact:* Unauthenticated calls to document mutation or audit endpoints return HTTP 401/403.
3. **Helper Functions Scoped:**
   `get_user_role()`, `is_admin()`, `is_auditor()`, `is_active_user()` had `EXECUTE` revoked from `anon` and `PUBLIC`. They remain granted to `authenticated` because RLS policies require execution rights when filtering queries for signed-in users.

---

### 2.2 Audit Event Integrity & Actor Attribution (`log_audit_event`)

#### Vulnerability Analysis
The initial implementation of `log_audit_event` accepted an optional parameter `p_actor_id`:
```sql
v_actor_id := COALESCE(p_actor_id, auth.uid());
```
If an authenticated user with ID `user-123` called `log_audit_event` passing `p_actor_id = 'admin-999'`, the function prioritized `p_actor_id`, attributing an action to the administrator without verification.

#### Hardened Attribution Logic
The function was re-implemented with caller validation:
1. **Authenticated Client Calls:** If `auth.uid()` is present, the function strictly derives `v_actor_id` from `auth.uid()`. If `p_actor_id` is supplied and does not match `auth.uid()`, the function throws a security exception:
   `RAISE EXCEPTION 'Security violation: Actor identity forgery detected. Authenticated callers cannot specify a mismatched actor_id.';`
2. **Trusted Service Role Calls:** Only when the caller is verified as `service_role` (via `request.jwt.claim.role = 'service_role'` or backend superuser without an authenticated user JWT) is an explicit `p_actor_id` permitted (e.g. for backend background workers or legacy migration ingest).
3. **Anonymous Invocations:** If neither `auth.uid()` nor `service_role` is present, the function throws:
   `RAISE EXCEPTION 'Authentication required to log audit events';`
4. **Trusted Snapshots:** Actor email, display name, and role snapshots are fetched directly from `public.profiles` using the verified `v_actor_id`, ensuring historical audit snapshots cannot be spoofed.
5. **Database Immutability Trigger:** Attached `trg_audit_logs_immutable` to `public.audit_logs`:
   ```sql
   CREATE TRIGGER trg_audit_logs_immutable
     BEFORE UPDATE OR DELETE ON public.audit_logs
     FOR EACH ROW
     EXECUTE FUNCTION public.enforce_audit_immutability();
   ```
   Even if a database superuser attempts an `UPDATE` or `DELETE`, the trigger aborts the transaction with `'Audit logs are immutable. UPDATE and DELETE operations are strictly prohibited.'`

---

### 2.3 Legacy Function Decommissioning

#### Vulnerabilities in Prototype Code
During initial inspection, two obsolete prototype artifacts from October 4, 2026 were discovered:
1. `public.handle_new_user()`:
   - Handled user metadata using:
     ```sql
     IF NEW.raw_user_meta_data->>'role' IS NOT NULL THEN
         assigned_role := (NEW.raw_user_meta_data->>'role')::public.app_role;
     ```
   - This permitted any user signing up to assign themselves administrative roles by simply passing `{"role": "admin"}` in their user metadata.
   - It also referenced an obsolete enum `public.app_role`.
2. `migration_staging.execute_mysql_migration()`:
   - Hardcoded temporary passwords (`crypt('MigratedTemporaryPass2026!')`) directly into `auth.users`.
   - Lacked an immutable `search_path`.
   - Referenced dropped prototype types (`doc_status`, `audit_action`).

#### Remediation
Verified that no active database triggers or application components depended on either object. Both were dropped cleanly:
```sql
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP PROCEDURE IF EXISTS migration_staging.execute_mysql_migration() CASCADE;
DROP SCHEMA IF EXISTS migration_staging CASCADE;
```
The active Auth trigger remains `public.handle_new_auth_user()`, which strictly hardcodes `role = 'USER'` for all new registrations.

---

### 2.4 Function Search Path Pinning

#### Vulnerability Analysis
PostgreSQL functions defined without an explicit `search_path` inherit the search path of the calling session. A malicious actor with table creation privileges could create malicious objects (e.g. a fake `NOW()` or table) in a prior schema in the path, leading to search-path hijacking during function execution.

#### Remediation
All database functions now explicitly specify an immutable search path:
```sql
SET search_path = public, pg_temp;
```
Verified across all 8 core application functions:
- `set_updated_at`
- `enforce_audit_immutability`
- `prevent_profile_role_self_escalation`
- `handle_new_auth_user`
- `log_audit_event`
- `create_document_with_audit`
- `update_document_with_audit`
- `delete_document_with_audit`

---

## 3. Storage Privacy & Access Control

- **Bucket Privacy:** The bucket `document-attachments` has `public = false`. Direct CDN access without a signed URL or authenticated session is denied.
- **Storage Policies:**
  - `storage_attachments_select_policy`: Requires authentication and verifies document read access via SQL subquery.
  - `storage_attachments_insert_policy`: Restricted to active authenticated users who own the document or hold `ADMIN` privileges.
  - `storage_attachments_delete_policy`: Restricted to document owners or administrators.
- **File Restrictions:**
  - 50 MiB (`52,428,800 bytes`) hard upload limit.
  - Allowed MIME types strictly enforced: PDF, DOC, DOCX, TXT, CSV, PNG, JPEG.

---

## 4. Verification Proof

- Automated verification script `scripts/verify_phase_1_1_hardening.js` confirmed:
  - `anon_grants`: **null** (No execution rights for unauthenticated users)
  - `trigger_authenticated_grants`: **null** (No REST exposure for trigger routines)
  - Function search paths: **All 8 verified** (`search_path=public, pg_temp`)
  - Prototype decommissioning: **Both dropped**
  - Actor forgery test: **Attacks rejected with security exception**
  - Storage privacy: **Verified private with 50 MiB limit**
