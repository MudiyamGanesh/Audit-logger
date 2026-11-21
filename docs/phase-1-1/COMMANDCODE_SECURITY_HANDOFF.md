# Phase 1.1 — CommandCode Security & QA Handoff

**Target Agent:** CommandCode (Security Auditor & QA Engineer)  
**Author:** Antigravity (Database Architect & Security Engineer)  
**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Repository:** `E:\wrkspc\Audit-logger`  
**Current Phase:** Phase 1.1 Completed -> Phase 2 Preparation  
**Target Environment:** Supabase PostgreSQL 17 (`uaelvqspfadmivpsmgca`)  

---

## 1. System Architecture & Trust Boundaries

The system is designed with three distinct trust domains:

```
[ UNTRUSTED ZONE ]                  [ APPLICATION TIER ]                 [ TRUSTED DATA TIER ]
+---------------------+             +----------------------+            +-----------------------+
|  Web Browser Client | ----------> | Express API Backend  | ---------> | Supabase Database     |
|  (React + Vite SPA) |             | (Node.js / Express)  |            | (PostgreSQL 17 + RLS) |
+---------------------+             +----------------------+            +-----------------------+
           |                                   |                                    |
           | JWT Bearer Token (anon / user)    | Service-Role / User Impersonation  |
           +-----------------------------------+------------------------------------+
                                               |
                                    [ AI / ML WORKERS TIER ]
                                    +----------------------+
                                    | Python FastAPI / ML  |
                                    | (Isolation Forest)   |
                                    +----------------------+
```

### Trust Boundary Rules
1. **Frontend Browser Client:** Treated as completely untrusted. Any client request can be forged, manipulated, or intercepted. The frontend communicates with Supabase Auth for login and sends JWTs to Express or PostgREST.
2. **Express API Backend:** Semi-trusted application layer. Responsible for input validation, rate limiting, and business logic orchestration. Uses Supabase Client with the user's JWT for client operations, and the `service_role` secret ONLY for background administration.
3. **Database Tier (PostgreSQL 17):** Core authority and root of trust. Row Level Security (RLS) is the final security perimeter. Even if the Express backend has a logic flaw, database RLS policies prevent unauthorized data access.

---

## 2. Role Model & Authorization Invariants

The system implements Role-Based Access Control (RBAC) with three strict application roles:
- **`ADMIN`:** Full authority over user profiles, role assignments, document management, incident response, and system investigations.
- **`AUDITOR`:** Read-only oversight authority. Can inspect all audit logs, documents, versions, attachments, user activity feature vectors, anomalies, and incident reports. Cannot alter user roles or tamper with business data.
- **`USER`:** Least-privileged participant. Can create, read, update, and soft-delete their own documents and attachments. Can read public published documents. **Zero access to audit logs, anomaly detections, or incident dashboards.**

### Enforced Invariants:
1. **Self-Escalation Prevention:** Database trigger `trg_prevent_profile_role_self_escalation` on `public.profiles` aborts any transaction where a non-admin user attempts to alter `role` or `status`.
2. **New User Safe Defaults:** Trigger `on_auth_user_created` calls `handle_new_auth_user()` which hardcodes `role = 'USER'` and `status = 'ACTIVE'`. Metadata passed by the user during signup cannot influence assigned roles.
3. **Deactivated Account Enforcement:** Helper function `is_active_user()` checks `status = 'ACTIVE'`. If an admin sets a user's status to `SUSPENDED` or `DEACTIVATED`, RLS policies immediately revoke document mutation and upload privileges.

---

## 3. Audit Log Integrity & Anti-Tampering Design

Audit logs are the evidentiary foundation of this system. They are protected by multiple complementary security controls:

1. **Anti-Forgery Caller Validation:**
   In `log_audit_event()`, if a signed-in client session invokes the function, the actor is strictly derived from `(SELECT auth.uid())`. If the caller attempts to pass a different `p_actor_id`, the function raises:
   `Security violation: Actor identity forgery detected. Authenticated callers cannot specify a mismatched actor_id.`
2. **Database Immutability Trigger:**
   Trigger `trg_audit_logs_immutable` is attached to `public.audit_logs`:
   ```sql
   CREATE TRIGGER trg_audit_logs_immutable
     BEFORE UPDATE OR DELETE ON public.audit_logs
     FOR EACH ROW
     EXECUTE FUNCTION public.enforce_audit_immutability();
   ```
   Any `UPDATE` or `DELETE` statement executed against `public.audit_logs` fails with an immediate database error.
3. **No RLS Mutation Policies:**
   In `pg_policies`, there are **zero** `UPDATE` or `DELETE` policies for `public.audit_logs`.
4. **Append-Only Incident Transitions:**
   `public.incident_status_history` is similarly append-only with no update/delete policies.

---

## 4. Key Security Changes Made in Phase 1.1

CommandCode can review the new migration:
- **`supabase/migrations/20261121000001_security_performance_hardening.sql`**
- **Changes Implemented:**
  1. Dropped `public.handle_new_user()` (removed prototype privilege escalation vector).
  2. Dropped `migration_staging` schema (removed prototype procedure with hardcoded passwords).
  3. Pinned `SET search_path = public, pg_temp` on all 8 database functions.
  4. Revoked `EXECUTE` on all protected RPCs from `PUBLIC` and `anon`.
  5. Revoked `EXECUTE` on trigger routines from `authenticated`.
  6. Added covering indexes for 7 unindexed foreign keys.
  7. Optimized 12 RLS policies with scalar InitPlan subquery `(SELECT auth.uid())`.
  8. Consolidated multiple permissive policies down to single clean policies per action.

---

## 5. Recommended Security Test Vectors for CommandCode QA (Phase 2)

CommandCode should focus penetration and integration testing on the following vectors:

1. **Actor ID Spoofing Test:**
   - Attempt to call `/rest/v1/rpc/log_audit_event` via curl using User A's JWT but passing User B's UUID in `p_actor_id`.
   - *Expected Outcome:* 400 Bad Request with "Security violation: Actor identity forgery detected".
2. **Anonymous RPC Invocation Test:**
   - Call `/rest/v1/rpc/create_document_with_audit` with no Authorization header (or anon key only).
   - *Expected Outcome:* 401 Unauthorized / 403 Forbidden ("permission denied for function").
3. **Direct Audit Modification Test:**
   - As an admin, attempt to execute `DELETE FROM public.audit_logs WHERE id = ...` or `UPDATE public.audit_logs SET action = 'ALTERED'`.
   - *Expected Outcome:* Aborted by trigger `trg_audit_logs_immutable`.
4. **Vertical Privilege Escalation Test:**
   - Logged in as `USER`, send `PATCH /rest/v1/profiles?id=eq.<user_id>` with payload `{"role": "ADMIN"}`.
   - *Expected Outcome:* Aborted by trigger `trg_prevent_profile_role_self_escalation` or rejected by RLS `profiles_update_policy`.
5. **Horizontal Document Access Test:**
   - As User A, attempt to query or update a draft document created by User B: `GET /rest/v1/documents?id=eq.<user_b_draft_doc>`.
   - *Expected Outcome:* 200 OK with empty array `[]` (RLS filter denies visibility).
6. **Storage Path Traversal Test:**
   - Attempt to upload an attachment with path `../../etc/passwd` or overwrite another user's file.
   - *Expected Outcome:* Blocked by Storage RLS and Supabase path sanitization.
