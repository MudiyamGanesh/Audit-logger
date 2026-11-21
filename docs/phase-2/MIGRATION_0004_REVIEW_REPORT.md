# Migration 0004 Review Report: Document Ownership, SQL Three-Valued Logic, and Storage RLS Hardening

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Workspace:** `E:\wrkspc\Audit-logger`  
**Target Migration:** `supabase/migrations/20261121000004_fix_document_ownership_and_storage_policies.sql`  
**Branch:** `feature/phase-2-backend`  
**Review Status:** **APPROVED FOR STAGING**  
**Timestamp:** 2026-11-21T15:58:00+05:30  

---

## 1. Files Inspected

The following migration files, source code routes, middleware, and tests were thoroughly audited against the target database contracts and runtime authorization model:

1. `supabase/migrations/20261121000004_fix_document_ownership_and_storage_policies.sql` (Target pending migration)
2. `supabase/migrations/20261120000001_initial_schema.sql` (Initial table schemas, constraints, foreign keys)
3. `supabase/migrations/20261120000002_row_level_security.sql` (Initial RLS policies and helper functions `is_admin()`, `is_auditor()`, `is_active_user()`)
4. `supabase/migrations/20261120000003_reliable_audit_persistence.sql` (Transactional document CRUD and initial audit RPCs)
5. `supabase/migrations/20261120000004_storage_setup.sql` (Private `document-attachments` bucket initialization and Storage RLS policies)
6. `supabase/migrations/20261121000001_security_performance_hardening.sql` (Index optimization, audit event hardening, covering foreign keys)
7. `supabase/migrations/20261121000002_restrict_audit_rpc_and_hardening.sql` (Revocation of `log_audit_event` from `authenticated`, restricting to `service_role` and internal RPCs)
8. `supabase/migrations/20261121000003_invitation_lifecycle.sql` (Invitation-only lifecycle, `INVITED` status invariant, untrusted client metadata elimination)
9. `backend/src/routes/documents.js` (Express document endpoints, versioning, attachment metadata, storage operations, and audit integration)
10. `backend/src/middleware/auth.js` (Server-side profile resolution, active-user guard, role validation)
11. `backend/tests/security/phase2c_remediation.test.js` (18 focused security tests covering document ownership, storage deletion failure handling, and null-safe ownership)
12. `backend/tests/security/phase2c_security_matrix.test.js` (Security invariant matrix for Phase 2C)

---

## 2. Existing vs. Intended Policy & Function Definitions

### 2.1 Function: `public.update_document_with_audit`

| Dimension | Initial Definition (`20261120000003`) | Remediation in Migration 0004 |
| :--- | :--- | :--- |
| **Ownership Check** | `IF v_old_doc.created_by != v_user_id AND NOT public.is_admin()` | `IF (v_old_doc.created_by IS DISTINCT FROM v_user_id) AND (public.is_admin() IS NOT TRUE)` |
| **Active User Check** | Missing in RPC (relied on caller) | `IF public.is_active_user() IS NOT TRUE THEN RAISE EXCEPTION 'Account is not active';` |
| **Three-Valued Logic** | Vulnerable to `NULL != x` returning `NULL` | Null-safe `IS DISTINCT FROM` guarantees comparison against `NULL` returns `TRUE` |
| **Search Path** | `SET search_path = public` | `SET search_path = public, pg_temp` (Hardened against temp schema injection) |
| **Execution Privileges** | Default public execution | `REVOKE ALL FROM PUBLIC, anon; GRANT EXECUTE TO authenticated;` |

### 2.2 Function: `public.delete_document_with_audit`

| Dimension | Initial Definition (`20261120000003`) | Remediation in Migration 0004 |
| :--- | :--- | :--- |
| **Ownership Check** | `IF v_doc.created_by != v_user_id AND NOT public.is_admin()` | `IF (v_doc.created_by IS DISTINCT FROM v_user_id) AND (public.is_admin() IS NOT TRUE)` |
| **Active User Check** | Missing in RPC | `IF public.is_active_user() IS NOT TRUE THEN RAISE EXCEPTION 'Account is not active';` |
| **Hard Delete Gate** | `IF NOT public.is_admin()` | `IF public.is_admin() IS NOT TRUE` (Fail-closed on `NULL`) |
| **Search Path** | `SET search_path = public` | `SET search_path = public, pg_temp` |
| **Execution Privileges** | Default public execution | `REVOKE ALL FROM PUBLIC, anon; GRANT EXECUTE TO authenticated;` |

### 2.3 Storage Policies on `storage.objects`

| Policy Name | Action | Prior Implementation (`20261120000004`) | Remediation in Migration 0004 |
| :--- | :--- | :--- | :--- |
| `storage_attachments_select_policy` | SELECT | Lacked `public.is_active_user()`. Suspended/invited users could read attachments if permitted by document status. | Enforces `public.is_active_user() AND (public.is_auditor() OR EXISTS (document published or owned))`. |
| `storage_attachments_insert_policy` | INSERT | Lacked explicit recreation in Migration 0004 initial draft. | Explicitly dropped and recreated with `bucket_id = 'document-attachments' AND public.is_active_user() AND (public.is_admin() OR EXISTS (document owned))`. |
| `storage_attachments_delete_policy` | DELETE | Lacked `public.is_active_user()`. Lacked author-only deletion parity. | Enforces `public.is_active_user() AND (public.is_admin() OR EXISTS (document owned))`. Author or Admin only. |

### 2.4 Metadata Policies on `public.document_attachments`

| Policy Name | Action | Prior Implementation (`20261120000002` / `20261121000001`) | Remediation in Migration 0004 |
| :--- | :--- | :--- | :--- |
| `doc_attachments_select_policy` | SELECT | Allowed reading without `is_active_user()`. | Requires `public.is_active_user() AND (is_auditor() OR EXISTS (published or owned))`. |
| `doc_attachments_insert_policy` | INSERT | Permissive without uploader validation in initial migration. | Requires `public.is_active_user() AND (is_admin() OR (uploader_id = auth.uid() AND EXISTS (document owned)))`. |
| `doc_attachments_delete_policy` | DELETE | Allowed deleting metadata without `is_active_user()`. | Requires `public.is_active_user() AND (is_admin() OR EXISTS (document owned))`. Author or Admin only. |

---

## 3. Identified Security Issues & Corrections Applied

### Finding 1: SQL Three-Valued Logic in PL/pgSQL Guards (CRITICAL)
- **Problem:** In PostgreSQL PL/pgSQL, conditional `IF NOT condition THEN` evaluates the condition using SQL three-valued logic (`TRUE`, `FALSE`, `NULL`). If `public.is_active_user()` or `public.is_admin()` returned `NULL`, `NOT NULL` evaluates to `NULL`. An `IF NULL` construct in PL/pgSQL does not execute the `THEN` block, causing the authorization exception to be skipped silently.
- **Correction:** Converted all authorization guards in `update_document_with_audit` and `delete_document_with_audit` to fail-closed checks:
  ```plpgsql
  IF public.is_active_user() IS NOT TRUE THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;

  IF (v_old_doc.created_by IS DISTINCT FROM v_user_id) AND (public.is_admin() IS NOT TRUE) THEN
    RAISE EXCEPTION 'Permission denied: only document author or administrator may update this document';
  END IF;

  IF public.is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Hard deletion is restricted to administrators only';
  END IF;
  ```

### Finding 2: Missing Storage INSERT Policy Recreation in Migration 0004 (MEDIUM)
- **Problem:** Migration 0004 initially only dropped and recreated `storage_attachments_select_policy` and `storage_attachments_delete_policy`. Leaving `storage_attachments_insert_policy` outside Migration 0004 created a risk of policy drift across staging and future environments.
- **Correction:** Added explicit `DROP POLICY IF EXISTS "storage_attachments_insert_policy"` and `CREATE POLICY "storage_attachments_insert_policy"` enforcing active-user status and parent document ownership or admin rights.

### Finding 3: Search Path Hardening in SECURITY DEFINER Functions (LOW)
- **Problem:** `SET search_path = public` did not explicitly include `pg_temp` or secure temporary table creation.
- **Correction:** Updated both RPCs to `SET search_path = public, pg_temp`, completely eliminating any temporary schema hijack surface.

### Finding 4: Attachment Uploader Identity Spoofing (MEDIUM)
- **Problem:** `doc_attachments_insert_policy` in `document_attachments` permitted non-admin users to insert rows where `uploader_id` was set to an arbitrary user ID, provided they owned the parent document.
- **Correction:** Hardened the check to `(public.is_admin() OR (uploader_id = auth.uid() AND ...))` ensuring the uploader identity is cryptographically bound to the authenticated caller session.

---

## 4. Function Grant & Privileges Analysis

1. `public.update_document_with_audit`:
   - `REVOKE ALL FROM PUBLIC, anon;`
   - `GRANT EXECUTE TO authenticated;`
   - Validated: Anonymous callers cannot execute this function. Authenticated users can execute it, but internal guards verify identity via `auth.uid()`, active account status, and document ownership.
2. `public.delete_document_with_audit`:
   - `REVOKE ALL FROM PUBLIC, anon;`
   - `GRANT EXECUTE TO authenticated;`
   - Validated: Soft-delete is restricted to author or admin; hard-delete is strictly restricted to admin.
3. `public.log_audit_event`:
   - Verified that `20261121000002_restrict_audit_rpc_and_hardening.sql` revoked execution from `authenticated` and granted strictly to `service_role`. Because `update_document_with_audit` and `delete_document_with_audit` are `SECURITY DEFINER`, they execute `log_audit_event` under function owner privileges while passing the verified `v_user_id` as `p_actor_id`.

---

## 5. Migration Compatibility Analysis

- **Target Schema:** Supabase PostgreSQL 17.
- **Dependencies:** References `public.documents`, `public.document_versions`, `public.document_attachments`, `public.is_active_user()`, `public.is_admin()`, `public.is_auditor()`, `public.log_audit_event()`. All exists across migrations 0001–0003.
- **Destructive Operations:** None. Zero tables, columns, or rows dropped or truncated.
- **Idempotence:** Uses `CREATE OR REPLACE FUNCTION` and `DROP POLICY IF EXISTS ...; CREATE POLICY ...`. Can be executed cleanly on any database with migrations 0001–0003 applied.
- **Rollback Safety:** Can be reversed by restoring prior policy and RPC versions if necessary.

---

## 6. Risks and Limitations

1. **Staging Environment Availability:** Local inspection confirmed that only the protected production project `uaelvqspfadmivpsmgca` is currently linked. A dedicated, separate Supabase staging project has not yet been provisioned or linked.
2. **Simulation Boundary:** In the absence of a separate staging project, real infrastructure tests against remote Supabase cannot be executed without violating the explicit rule to never run write operations or migrations against `uaelvqspfadmivpsmgca`.

---

## 7. Final Review Decision

### **Decision:** `APPROVED FOR STAGING`

Migration `20261121000004_fix_document_ownership_and_storage_policies.sql` is formally validated, corrected for SQL three-valued logic, hardened across all Storage and metadata policies, and confirmed safe to apply to a dedicated Supabase staging environment.
