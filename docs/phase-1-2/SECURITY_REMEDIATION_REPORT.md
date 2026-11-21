# Phase 1.2 — Security Remediation Report

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Target:** Supabase PostgreSQL 17 (`uaelvqspfadmivpsmgca`)  
**Scope:** Final Security Advisor Remediation, Function Execution Permissions, Audit Injection Prevention, and RLS Helper Justification.

---

## 1. Security Advisor Findings Overview

The Supabase Security Advisor flagged **8 warnings** under:
`authenticated_security_definer_function_executable` (Linter Rule: `0029_authenticated_security_definer_function_executable`).

The eight flagged functions were:
1. `public.create_document_with_audit`
2. `public.update_document_with_audit`
3. `public.delete_document_with_audit`
4. `public.log_audit_event`
5. `public.get_user_role`
6. `public.is_active_user`
7. `public.is_admin`
8. `public.is_auditor`

### Core Context & Architectural Principle
In Supabase/PostgREST, any function in the `public` schema that is granted `EXECUTE` to `authenticated` is exposed as an HTTP RPC endpoint at `/rest/v1/rpc/<function_name>`.
The Security Advisor flags all `SECURITY DEFINER` functions callable by signed-in users because a poorly written function running with owner privileges can become a privilege-escalation vector.

However, as emphasized by the architecture instructions:
> **Do not blindly remove all eight warnings. Some authenticated RPC permissions may be intentional. The objective is secure permissions, not simply a zero-warning dashboard.**

---

## 2. In-Depth Function-by-Function Analysis & Decisions

Each of the eight functions was audited across five security dimensions:
1. Is authenticated execution genuinely required?
2. Does the function independently enforce authentication, ownership, and input validation?
3. Can the function be abused by an ordinary user to forge data, escalate privileges, or bypass RLS?
4. Is it required by Row Level Security policies?
5. Does it maintain an immutable, pinned `search_path`?

### 2.1 Audit Logging: `public.log_audit_event`
- **Initial State:** `GRANT EXECUTE TO authenticated, service_role`.
- **Vulnerability Analysis:**
  Although Phase 1.1 hardened `log_audit_event` to prevent actor UUID spoofing (binding `v_actor_id` to `auth.uid()`), allowing ordinary web users to directly call `POST /rest/v1/rpc/log_audit_event` presented a significant integrity risk. An authenticated user could submit arbitrary audit events (e.g. `action = 'PURGED_DATABASE'`, `entity_type = 'system'`, arbitrary metadata), polluting the audit trail with fabricated entries.
- **Remediation Decision:** **REVOKED FROM `authenticated`**.
  - Direct execution was revoked from `authenticated`, `anon`, and `PUBLIC`.
  - Execution rights were granted exclusively to `service_role` (for trusted backend workers, ML ingest, and microservices).
- **Internal Call Preserved:**
  Document mutation functions (`create_document_with_audit`, `update_document_with_audit`, `delete_document_with_audit`) are themselves `SECURITY DEFINER` functions owned by `postgres`. Therefore, they continue to invoke `log_audit_event` internally without encountering permission errors.
- **Result:** Arbitrary client-side audit injection is 100% eliminated.

---

### 2.2 Document Mutation RPCs: `create_document_with_audit`, `update_document_with_audit`, `delete_document_with_audit`
- **Current State:** `GRANT EXECUTE TO authenticated`.
- **Vulnerability Analysis:**
  Can signed-in users safely invoke these three RPCs?
  - `create_document_with_audit`:
    - Checks `v_user_id := auth.uid(); IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required...'`.
    - Checks `IF NOT public.is_active_user() THEN RAISE EXCEPTION 'Account is not active'`.
    - Validates input: `IF p_title IS NULL OR trim(p_title) = '' THEN RAISE EXCEPTION 'Document title is required'`.
    - Automatically creates initial version (v1) and atomically writes audit log.
    - Pinned search path: `SET search_path = public, pg_temp;`.
  - `update_document_with_audit`:
    - Checks authentication and active user status.
    - Locks row with `FOR UPDATE` to eliminate race conditions.
    - Enforces strict ownership check: `IF v_old_doc.created_by != v_user_id AND NOT public.is_admin() THEN RAISE EXCEPTION 'Permission denied: only document author or administrator may update this document'`.
    - Automatically creates version snapshot and records pre-mutation diff in audit log.
  - `delete_document_with_audit`:
    - Checks authentication and active user status.
    - Enforces ownership: only author or Admin may soft-delete.
    - Enforces strict administrative check for hard deletion: `IF NOT public.is_admin() THEN RAISE EXCEPTION 'Hard deletion is restricted to administrators only'`.
- **Remediation Decision:** **INTENTIONALLY RETAINED (VERIFIED SAFE)**.
  These RPCs are the core transactional API endpoints designed for the client application. They independently enforce authentication, status, authorization, ownership, and input validation. Revoking them would break document creation, versioning, and editing in Phase 2.

---

### 2.3 RLS Role Helper Functions: `get_user_role`, `is_active_user`, `is_admin`, `is_auditor`
- **Current State:** `GRANT EXECUTE TO authenticated`.
- **Vulnerability Analysis:**
  - Are these functions dangerous if called via `/rest/v1/rpc/<func>`?
    - `is_admin()`: Executes `SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'ADMIN' AND status = 'ACTIVE')`. It returns a boolean for the calling user. It takes zero user input, accesses only the caller's profile row, and reveals no information about other users.
    - `is_auditor()`: Returns boolean for caller (`role IN ('ADMIN', 'AUDITOR')`). Safe.
    - `is_active_user()`: Returns boolean for caller (`status = 'ACTIVE'`). Safe.
    - `get_user_role()`: Returns text (`role`) for caller. Safe.
  - **RLS Dependency Analysis:**
    A live catalog inspection revealed that these functions are evaluated in **dozens of Row Level Security policies** across all 13 application tables:
    - `is_admin()` is referenced in policies on `profiles`, `documents`, `incidents`, `incident_evidence`, `investigation_runs`, `incident_reports`, `user_activity_features`, `anomaly_detections`, and `legacy_user_mapping`.
    - `is_auditor()` is referenced in policies on `audit_logs`, `incidents`, `documents`, `profiles`, `user_activity_features`, etc.
    - `is_active_user()` is referenced in all mutation policies.
  - When an authenticated user performs a standard `SELECT`, `INSERT`, `UPDATE`, or `DELETE`, PostgreSQL executes these functions to evaluate RLS `USING` and `WITH CHECK` clauses.
  - If `EXECUTE` privilege is revoked from `authenticated`, every subsequent application query fails with `ERROR: permission denied for function is_admin`.
- **Remediation Decision:** **INTENTIONALLY RETAINED (MANDATORY FOR RLS)**.
  Granting `EXECUTE` to `authenticated` for these read-only, non-mutating helpers is architecturally required. They are marked `STABLE`, have pinned search paths, and present zero security risk.

---

## 3. Applied Migration: `20261121000002_restrict_audit_rpc_and_hardening.sql`

```sql
-- 1. REVOKE DIRECT EXECUTION OF log_audit_event FROM AUTHENTICATED AND PUBLIC
REVOKE ALL ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- 2. GRANT EXCLUSIVE EXECUTE TO SERVICE_ROLE (FOR BACKEND WORKERS & INGEST)
GRANT EXECUTE ON FUNCTION public.log_audit_event(TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT, UUID) TO service_role;
```

---

## 4. Final Security Advisor Post-Remediation Status

| Function | Final Status | Justification |
| :--- | :---: | :--- |
| `log_audit_event` | **REMEDIATED (No warning)** | `EXECUTE` revoked from `authenticated`. Only `service_role` and internal RPCs can execute. |
| `create_document_with_audit` | **Justified Warning** | Required client mutation RPC; independently enforces auth, status, input validation. |
| `update_document_with_audit` | **Justified Warning** | Required client mutation RPC; independently enforces author ownership and row locking. |
| `delete_document_with_audit` | **Justified Warning** | Required client mutation RPC; enforces author ownership and admin-only hard delete. |
| `is_admin` | **Justified Warning** | Required helper for RLS policy evaluation; read-only, zero user input. |
| `is_auditor` | **Justified Warning** | Required helper for RLS policy evaluation; read-only, zero user input. |
| `is_active_user` | **Justified Warning** | Required helper for RLS policy evaluation; read-only, zero user input. |
| `get_user_role` | **Justified Warning** | Required helper for RBAC resolution; read-only, zero user input. |
