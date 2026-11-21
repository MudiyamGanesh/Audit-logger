# Phase 1.1 — Codex ML & Data Engineering Handoff

**Target Agent:** Codex (Machine Learning & Data Engineer)  
**Author:** Antigravity (Database Architect & System Integrator)  
**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Repository:** `E:\wrkspc\Audit-logger`  
**Current Phase:** Phase 1.1 Completed -> Phase 3/4 ML Preparation  
**Target Database:** Supabase PostgreSQL 17 (`uaelvqspfadmivpsmgca`)  

---

## 1. Objective & Scope

This document provides Codex with the complete data model, telemetry format, query patterns, and integration boundaries for implementing the Machine Learning pipeline (Isolation Forest, temporal feature aggregation, and anomaly detection services).

> [!NOTE]
> Implementation of FastAPI, scikit-learn, and model training occurs in Phase 3/4. This handoff defines the data contracts and database schemas already established in Phase 1 & 1.1.

---

## 2. Core Telemetry Schema: `public.audit_logs`

The `audit_logs` table is the primary data source for behavioral feature engineering.

### 2.1 Column Definitions

| Column | Type | Nullable | Description | ML Use Case |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `UUID` | No | Primary Key (`gen_random_uuid()`) | Unique event identifier |
| `actor_id` | `UUID` | Yes | Foreign Key -> `profiles(id)` | Entity behavioral grouping key |
| `actor_email_snapshot` | `TEXT` | Yes | Snapshot of actor email at event time | Categorical feature / reporting |
| `actor_name_snapshot` | `TEXT` | Yes | Snapshot of actor display name | Categorical feature / reporting |
| `actor_role_snapshot` | `TEXT` | Yes | Role (`ADMIN`, `AUDITOR`, `USER`) | Critical feature: role-based behavioral baselining |
| `legacy_user_id` | `INT` | Yes | Legacy MySQL user ID (if migrated) | Longitudinal tracking across legacy data |
| `action` | `TEXT` | No | Action verb (`CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `FAILED_LOGIN`, etc.) | One-hot encoded action distribution |
| `entity_type` | `TEXT` | No | Target entity (`documents`, `profiles`, `attachments`, `auth`) | Target domain categorical feature |
| `entity_id` | `TEXT` | No | ID of mutated entity | Correlation & cardinality analysis |
| `old_data` | `JSONB` | Yes | Pre-mutation row snapshot | Change magnitude / diff analysis |
| `new_data` | `JSONB` | Yes | Post-mutation row snapshot | Payload size & field variance analysis |
| `ip_address` | `TEXT` | Yes | Client IP address | Geolocation & IP entropy analysis |
| `user_agent` | `TEXT` | Yes | Client User-Agent string | Device / browser anomaly detection |
| `correlation_id` | `TEXT` | Yes | Distributed request trace ID | Multi-event attack graph reconstruction |
| `metadata` | `JSONB` | No | Structured event metadata (e.g. `{"version": 2}`) | Custom contextual features |
| `timestamp` | `TIMESTAMPTZ`| No | Event UTC timestamp (`NOW()`) | Temporal windowing, inter-arrival time calculation |

### 2.2 Standard Action Verbs & Entity Types
- **Actions:** `CREATE`, `UPDATE`, `SOFT_DELETE`, `HARD_DELETE`, `RESTORE`, `ATTACHMENT_UPLOAD`, `ATTACHMENT_DELETE`, `LOGIN_SUCCESS`, `LOGIN_FAILURE`, `PERMISSION_CHANGE`.
- **Entity Types:** `documents`, `document_versions`, `document_attachments`, `profiles`, `auth_session`.

---

## 3. Aggregated Feature Store: `public.user_activity_features`

The `user_activity_features` table stores sliding-window behavioral vectors computed by the feature engineering pipeline.

### 3.1 Column Definitions

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `UUID` | Primary Key (`gen_random_uuid()`) |
| `user_id` | `UUID` | Foreign Key -> `profiles(id)` |
| `legacy_user_id` | `INT` | Legacy identifier if applicable |
| `window_start` | `TIMESTAMPTZ` | Start of observation window (e.g. UTC timestamp) |
| `window_end` | `TIMESTAMPTZ` | End of observation window (e.g. `window_start + 1 hour`) |
| `activity_counts` | `JSONB` | Frequency breakdown by action: `{"CREATE": 5, "UPDATE": 12, "DELETE": 0}` |
| `feature_vector` | `JSONB` | Normalized numerical array for Isolation Forest: `[12.0, 0.45, 1.2, 0.0, ...]` |
| `metadata` | `JSONB` | Window configuration: `{"window_size_minutes": 60, "model_version": "v1.0"}` |
| `computed_at` | `TIMESTAMPTZ` | Timestamp when features were generated |

### 3.2 Key Index
- `idx_user_features_user_window` on `(user_id, window_start, window_end)` for sub-millisecond sliding window retrieval.

---

## 4. Anomaly Detections Output Schema: `public.anomaly_detections`

When the Isolation Forest model flags an outlier, inference results are written to `public.anomaly_detections`.

### 4.1 Column Definitions

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `UUID` | Primary Key (`gen_random_uuid()`) |
| `user_id` | `UUID` | Foreign Key -> `profiles(id)` |
| `legacy_user_id` | `INT` | Legacy user mapping |
| `anomaly_type` | `TEXT` | Categorical classification: `RAPID_DELETION`, `UNUSUAL_VOLUME`, `OFF_HOURS_ACCESS`, `PRIVILEGE_ABUSE` |
| `severity` | `TEXT` | Severity classification: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| `score` | `NUMERIC(5,4)` | Raw anomaly score / outlier probability (e.g. `-0.8250` or `0.9421`) |
| `contributing_features`| `JSONB` | SHAP or feature weight breakdown: `{"deletion_rate": 0.65, "ip_entropy": 0.25}` |
| `baseline_metrics` | `JSONB` | User's historical mean/stddev: `{"avg_hourly_actions": 3.2, "std_dev": 1.1}` |
| `current_metrics` | `JSONB` | Anomaly window values: `{"observed_hourly_actions": 48}` |
| `status` | `TEXT` | Workflow state: `NEW`, `TRIAGED`, `INVESTIGATING`, `DISMISSED`, `RESOLVED` |
| `detected_at` | `TIMESTAMPTZ` | Timestamp when anomaly was flagged |

---

## 5. Optimized Query Patterns for ML Ingestion

### 5.1 Extracting Chronological Audit Events for User Window
```sql
SELECT 
  id,
  actor_id,
  action,
  entity_type,
  timestamp,
  ip_address,
  old_data,
  new_data
FROM public.audit_logs
WHERE actor_id = $1
  AND timestamp >= $2
  AND timestamp < $3
ORDER BY timestamp ASC;
```
*Optimized By:* Composite index `idx_audit_logs_actor_action` and temporal index `idx_audit_logs_timestamp`.

### 5.2 Extracting Unprocessed Audit Logs Since High-Water Mark
```sql
SELECT 
  id,
  actor_id,
  action,
  entity_type,
  timestamp,
  ip_address
FROM public.audit_logs
WHERE timestamp > $1
ORDER BY timestamp ASC
LIMIT 1000;
```
*Optimized By:* B-Tree index `idx_audit_logs_timestamp`.

---

## 6. Security & Service-Role Connection Boundaries

1. **Authentication Mode:** The ML ingestion and inference worker will connect using the Supabase **Service-Role Key** (server-to-server).
2. **Access Rights:** Service-role connections bypass RLS, allowing batch reading of `audit_logs` across all users and writing to `user_activity_features` and `anomaly_detections`.
3. **Secret Isolation:** The service-role key must NEVER be passed to client browsers or committed to source control. It must be provided via `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`.
4. **Audit Immutability Invariant:** The ML service cannot edit or delete audit logs. Trigger `trg_audit_logs_immutable` will reject any accidental `UPDATE` or `DELETE` statements from any role.
