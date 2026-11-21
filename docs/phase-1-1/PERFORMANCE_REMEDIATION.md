# Phase 1.1 — Performance Remediation Report

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Target:** Supabase PostgreSQL 17 (`uaelvqspfadmivpsmgca`)  
**Scope:** Performance Advisor Findings, RLS InitPlan Optimization, Multiple Permissive Policy Elimination, Foreign Key Indexing, and Unused Index Evaluation.

---

## 1. Performance Advisor Findings Overview

The Supabase Performance Advisor flagged three categories of performance issues:
1. `auth_rls_initplan` (12 warnings) — Repeated function re-evaluation in RLS policies.
2. `multiple_permissive_policies` (7 warnings) — Multiple permissive policies evaluated per row.
3. `unindexed_foreign_keys` (7 findings) — Foreign key constraints lacking covering B-Tree indexes.
4. `unused_index` (28 informational findings) — Zero index usage statistics on newly migrated tables.

---

## 2. RLS InitPlan Optimization (`auth_rls_initplan`)

### 2.1 The Per-Row Evaluation Bottleneck
In PostgreSQL, Row Level Security policies evaluate expressions against each candidate row. When a policy references `auth.uid()` or `auth.role()` directly:
```sql
-- Suboptimal per-row evaluation
CREATE POLICY "documents_select_policy" ON public.documents
  FOR SELECT TO authenticated
  USING (created_by = auth.uid());
```
Because `auth.uid()` is a function call that PostgreSQL treats as volatile or stable within a transaction, the query planner executes `auth.uid()` **once for every single row** scanned during a `SELECT`, `UPDATE`, or `DELETE`. In tables containing hundreds of thousands of documents or millions of audit logs, this per-row function overhead causes severe CPU degradation and eliminates index efficiency.

### 2.2 The Scalar Subquery InitPlan Pattern
By wrapping `auth.uid()` in a scalar subquery:
```sql
-- Optimized InitPlan evaluation
CREATE POLICY "documents_select_policy" ON public.documents
  FOR SELECT TO authenticated
  USING (created_by = (SELECT auth.uid()));
```
PostgreSQL's query optimizer recognizes the expression as a non-correlated scalar subquery. It evaluates `(SELECT auth.uid())` **exactly once** at the beginning of query execution as an `InitPlan`, caches the resulting UUID, and uses that constant scalar value throughout index scans and filtering.

### 2.3 Remediated Policies
All 12 flagged policies were rewritten and deployed with `(SELECT auth.uid())` and `(SELECT auth.role())`:
1. `profiles`: `profiles_select_policy`
2. `profiles`: `profiles_update_policy` (consolidated)
3. `documents`: `documents_select_policy`
4. `documents`: `documents_insert_policy`
5. `documents`: `documents_update_policy`
6. `document_versions`: `doc_versions_select_policy`
7. `document_versions`: `doc_versions_insert_policy`
8. `document_attachments`: `doc_attachments_select_policy`
9. `document_attachments`: `doc_attachments_insert_policy`
10. `document_attachments`: `doc_attachments_delete_policy`
11. `audit_logs`: `audit_logs_insert_policy`
12. `incidents`: `incidents_update_policy`

---

## 3. Multiple Permissive Policy Elimination (`multiple_permissive_policies`)

### 3.1 The Performance Overhead of Multiple Permissive Rules
When multiple `PERMISSIVE` policies are applied to the same table for the same role and action (e.g. `SELECT` for role `authenticated`), PostgreSQL must evaluate **every permissive policy with an `OR` condition**.
In Phase 1, tables like `user_activity_features`, `anomaly_detections`, `incident_evidence`, `investigation_runs`, `incident_reports`, and `legacy_user_mapping` had two overlapping policies:
- Policy 1: `FOR SELECT USING (public.is_auditor())`
- Policy 2: `FOR ALL USING (public.is_admin())`

Since `FOR ALL` includes `SELECT`, an admin running a query triggered both Policy 1 and Policy 2. Furthermore, since `is_auditor()` already checks `role IN ('ADMIN', 'AUDITOR')`, Policy 2 was completely redundant for `SELECT`.

Similarly, on `profiles`, two separate `FOR UPDATE` policies existed:
- `profiles_admin_update_policy`
- `profiles_self_update_policy`

### 3.2 Policy Consolidation Architecture
To eliminate redundant evaluations without altering authorization semantics:
1. **Profiles UPDATE Consolidation:**
   Combined admin update and self-update into a single policy:
   ```sql
   CREATE POLICY "profiles_update_policy"
     ON public.profiles
     FOR UPDATE
     TO authenticated
     USING (
       public.is_admin() OR (id = (SELECT auth.uid()) AND public.is_active_user())
     )
     WITH CHECK (
       public.is_admin() OR (
         id = (SELECT auth.uid()) AND
         role = (SELECT p.role FROM public.profiles p WHERE p.id = (SELECT auth.uid())) AND
         status = (SELECT p.status FROM public.profiles p WHERE p.id = (SELECT auth.uid()))
       )
     );
   ```
2. **Investigation & Anomaly Tables Splitting:**
   On `user_activity_features`, `anomaly_detections`, `incident_evidence`, `investigation_runs`, `incident_reports`, and `legacy_user_mapping`:
   - Kept a single `FOR SELECT` policy using `public.is_auditor()`.
   - Replaced `FOR ALL` with explicit, non-overlapping `INSERT`, `UPDATE`, and `DELETE` policies for `public.is_admin()`.

*Verification:* Remote query confirmed **0** multiple permissive policy warnings remaining across all tables.

---

## 4. Foreign Key Covering Indexes (`unindexed_foreign_keys`)

### 4.1 Indexing Rationale
PostgreSQL does not automatically create indexes on foreign key columns. Without covering indexes, operations that delete or update parent rows require a full table scan on the child table to verify foreign key integrity. Furthermore, joins between parent and child tables (e.g. joining `documents` with `document_versions` on `author_id`) suffer table scan penalties.

### 4.2 Indexes Created
Seven dedicated B-Tree indexes were added:
```sql
CREATE INDEX IF NOT EXISTS idx_doc_attachments_uploader_id
  ON public.document_attachments(uploader_id);

CREATE INDEX IF NOT EXISTS idx_doc_versions_author_id
  ON public.document_versions(author_id);

CREATE INDEX IF NOT EXISTS idx_documents_deleted_by
  ON public.documents(deleted_by);

CREATE INDEX IF NOT EXISTS idx_incident_reports_created_by
  ON public.incident_reports(created_by);

CREATE INDEX IF NOT EXISTS idx_incident_reports_investigation_run_id
  ON public.incident_reports(investigation_run_id);

CREATE INDEX IF NOT EXISTS idx_incident_status_hist_changed_by
  ON public.incident_status_history(changed_by);

CREATE INDEX IF NOT EXISTS idx_legacy_user_map_supabase_user_id
  ON public.legacy_user_mapping(supabase_user_id);
```

---

## 5. Unused Index Evaluation & Justification (`unused_index`)

### 5.1 Analysis of the 28 Advisor Findings
The Performance Advisor reported that 28 indexes have not yet been queried.
**Evaluation:**
- The Supabase database was deployed within the last 24 hours and has not yet received production traffic from the frontend or Express backend.
- PostgreSQL tracks index usage via `pg_stat_user_indexes.idx_scan`. When a database has zero application queries, `idx_scan` is 0 for all indexes.
- Dropping these indexes would be a severe error of premature optimization.

### 5.2 Architectural Categorization & Retention Matrix

| Index Name | Table | Workload Purpose & Retention Justification |
| :--- | :--- | :--- |
| `idx_profiles_role` | `profiles` | Required for RBAC authorization checks and `is_admin()` / `is_auditor()` helper lookups. |
| `idx_profiles_status` | `profiles` | Required for filtering active accounts (`is_active_user()`). |
| `idx_profiles_email` | `profiles` | Required for user lookup by email during authentication and invite flows. |
| `idx_documents_created_by` | `documents` | Primary access pattern for "My Documents" dashboard and document ownership checks. |
| `idx_documents_status` | `documents` | High-frequency filter for public published document feeds. |
| `idx_documents_deleted_at` | `documents` | Filter for soft-deleted documents across all document queries. |
| `idx_documents_updated_at` | `documents` | Ordering for document change feeds and audit synchronization. |
| `idx_doc_versions_doc_id` | `document_versions`| Critical foreign key index for retrieving complete document revision histories. |
| `idx_doc_attachments_doc_id` | `document_attachments` | Critical foreign key index for loading document file attachments. |
| `idx_audit_logs_actor_id` | `audit_logs` | Security analyst search filter by actor and user activity timeline generation. |
| `idx_audit_logs_action` | `audit_logs` | Filtering audit events by verb (CREATE, UPDATE, DELETE, LOGIN). |
| `idx_audit_logs_entity` | `audit_logs` | Entity audit history lookup (`entity_type` + `entity_id`). |
| `idx_audit_logs_timestamp` | `audit_logs` | Core time-series index for chronological audit navigation and ML windowing. |
| `idx_audit_logs_correlation_id`| `audit_logs` | Microservice trace lookup across multiple distributed actions. |
| `idx_audit_logs_actor_action`| `audit_logs` | Composite index for behavioral anomaly detection aggregation queries. |
| `idx_user_features_user_window`| `user_activity_features` | Sliding window temporal lookup for Isolation Forest inference service. |
| `idx_anomaly_user_id` | `anomaly_detections` | Security analyst dashboard user anomaly history filter. |
| `idx_anomaly_severity` | `anomaly_detections` | Alert prioritization and triaging by severity (HIGH, CRITICAL). |
| `idx_anomaly_status` | `anomaly_detections` | Incident management workflow filter (NEW, INVESTIGATING, RESOLVED). |
| `idx_anomaly_detected_at` | `anomaly_detections` | Real-time security incident alert sorting. |
| `idx_incidents_status` | `incidents` | Incident triage board column filtering. |
| `idx_incidents_severity` | `incidents` | Priority incident resolution sorting. |
| `idx_incidents_assigned_to` | `incidents` | "Assigned to me" analyst workload view. |
| `idx_incidents_created_at` | `incidents` | Incident lifecycle reporting and SLA tracking. |
| `idx_incident_evidence_incident_id` | `incident_evidence` | Incident detail view evidence linking. |
| `idx_investigation_runs_incident_id` | `investigation_runs` | LLM incident investigation history and agent reasoning traces. |
| `idx_incident_reports_incident_id` | `incident_reports` | Incident executive report generation and exports. |
| `idx_incident_status_hist_incident` | `incident_status_history` | Audit trail of incident lifecycle state transitions. |

**Decision:** 100% of the 28 indexes are retained. None will be dropped prior to production traffic benchmarking in Phase 3.
