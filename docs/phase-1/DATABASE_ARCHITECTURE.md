# Database Architecture Specification

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Phase:** Phase 1 — Supabase Foundation & Database Architecture  
**Database Engine:** PostgreSQL 15 (Supabase)  
**Schema:** `public`, `storage`, `auth`  

---

## 1. Architectural Philosophy & Design Principles

The database architecture is designed for high-assurance audit logging, non-repudiation, behavioral anomaly detection, and AI-driven incident reasoning:

1. **UUID Identity Standard:** All primary keys utilize RFC 4122 UUIDs (`UUID DEFAULT gen_random_uuid()`), decoupling internal storage from predictable sequential IDs and mitigating Insecure Direct Object Reference (IDOR) attacks.
2. **Temporal Precision (`TIMESTAMPTZ`):** All timestamps are stored with timezone awareness (`TIMESTAMPTZ`) normalized to UTC, eliminating timezone ambiguity across distributed clients and microservices.
3. **Structured Document & State Snapshots (`JSONB`):** Complex structures, such as diff snapshots, feature vectors, LLM parameters, and structured findings, are modeled with PostgreSQL `jsonb` to enable GIN indexing and high-performance querying.
4. **Referential Preservation & Non-Destructive Cascades:** In strict compliance with forensic audit standards, deleting a user account or document **never cascades into the destruction of audit logs or incident records**. Foreign keys on `audit_logs` use `ON DELETE SET NULL`, while actor snapshots (`actor_name_snapshot`, `actor_email_snapshot`, `actor_role_snapshot`, `legacy_user_id`) remain permanently preserved.
5. **Atomic Audit Persistence:** Mutations to critical business entities are coupled with audit event insertion inside atomic database transactions (`public.create_document_with_audit`, `public.update_document_with_audit`, `public.delete_document_with_audit`). If the audit log fails, the business mutation rolls back.
6. **Append-Only Immutability:** The `audit_logs` and `incident_status_history` tables are strictly append-only. No `UPDATE` or `DELETE` Row Level Security policies are declared, making audit log tampering impossible via public API endpoints.

---

## 2. Table Catalog & Detailed Specifications

### 2.1 Identity & Access Management

#### `public.profiles`
Extends Supabase `auth.users` with application-specific RBAC roles and operational status.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK`, `FK -> auth.users(id) ON DELETE CASCADE` | Matches Supabase Auth user ID. |
| `email` | `TEXT` | `NOT NULL UNIQUE` | User email address. |
| `display_name` | `TEXT` | `NOT NULL` | User full name or display handle. |
| `role` | `TEXT` | `NOT NULL DEFAULT 'USER'`, `CHECK (role IN ('ADMIN', 'AUDITOR', 'USER'))` | RBAC role. |
| `status` | `TEXT` | `NOT NULL DEFAULT 'ACTIVE'`, `CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED'))` | Account lifecycle state. |
| `legacy_user_id`| `INT` | `NULL UNIQUE` | Preserves historical MySQL integer ID. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Extensible profile attributes. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Account creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Auto-managed by `trg_profiles_updated_at`. |

#### `public.legacy_user_mapping`
Maintains a deterministic record of historical MySQL user IDs and their migration lifecycle without fabricating credentials.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Mapping surrogate key. |
| `legacy_user_id`| `INT` | `NOT NULL UNIQUE` | Original MySQL `users.id`. |
| `supabase_user_id` | `UUID` | `NULL FK -> auth.users(id) ON DELETE SET NULL` | Linked when user accepts official invitation. |
| `legacy_name` | `TEXT` | `NOT NULL` | Historical name snapshot. |
| `legacy_email`| `TEXT` | `NOT NULL` | Historical email snapshot. |
| `legacy_role` | `TEXT` | `NOT NULL DEFAULT 'MEMBER'` | Historical role in MySQL. |
| `migration_status` | `TEXT` | `NOT NULL DEFAULT 'PENDING_INVITATION'`, `CHECK (migration_status IN ('PENDING_INVITATION', 'INVITED', 'CLAIMED', 'HISTORICAL_ONLY'))` | Invitation tracking. |
| `notes` | `TEXT` | `NULL` | Migration audit notes. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Migration timestamp. |
| `mapped_at` | `TIMESTAMPTZ` | `NULL` | Timestamp when user accepted invitation. |

---

### 2.2 Document Management

#### `public.documents`
Primary document entity supporting collaborative editing, ownership, and soft deletion.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Document identifier. |
| `title` | `TEXT` | `NOT NULL` | Document title. |
| `content` | `TEXT` | `NULL` | Full-text content. |
| `status` | `TEXT` | `NOT NULL DEFAULT 'DRAFT'`, `CHECK (status IN ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'))` | Document workflow state. |
| `created_by` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | Author user profile ID. |
| `legacy_created_by` | `INT` | `NULL` | Historical MySQL author ID. |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` | Soft deletion timestamp (NULL if active). |
| `deleted_by` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | User who soft-deleted document. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Tags, classification, custom attributes. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Auto-managed by `trg_documents_updated_at`. |

#### `public.document_versions`
Immutable record of document revisions for auditing and differential comparisons.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Version record ID. |
| `document_id`| `UUID` | `NOT NULL FK -> documents(id) ON DELETE CASCADE` | Associated document. |
| `version_number` | `INT` | `NOT NULL` | Monotonically increasing revision counter. |
| `title` | `TEXT` | `NOT NULL` | Document title at revision. |
| `content` | `TEXT` | `NULL` | Content snapshot at revision. |
| `status` | `TEXT` | `NOT NULL` | Document status at revision. |
| `author_id` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | User who made revision. |
| `change_summary` | `TEXT` | `NULL` | Human or automated summary of changes. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Field diffs and revision metadata. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Timestamp of revision. |

#### `public.document_attachments`
Metadata for binary documents stored in the private Supabase Storage bucket `document-attachments`.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Attachment record ID. |
| `document_id`| `UUID` | `NOT NULL FK -> documents(id) ON DELETE CASCADE` | Associated document. |
| `bucket_id` | `TEXT` | `NOT NULL DEFAULT 'document-attachments'` | Supabase Storage bucket. |
| `storage_path` | `TEXT` | `NOT NULL` | Path inside bucket (`{doc_id}/{filename}`). |
| `filename` | `TEXT` | `NOT NULL` | Original uploaded file name. |
| `mime_type` | `TEXT` | `NOT NULL` | Validated MIME type (PDF, DOCX, TXT, etc.). |
| `file_size` | `BIGINT` | `NOT NULL` | Size in bytes (max 50 MiB). |
| `checksum` | `TEXT` | `NULL` | SHA-256 integrity hash. |
| `uploader_id`| `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | User who uploaded file. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Extracted metadata. |
| `uploaded_at`| `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Upload timestamp. |

---

### 2.3 Audit & Anomaly Detection

#### `public.audit_logs`
The central append-only security ledger capturing all mutating, read, and security events.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Event ID. |
| `actor_id` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | Performing user ID. |
| `actor_email_snapshot` | `TEXT` | `NULL` | Permanent email snapshot. |
| `actor_name_snapshot` | `TEXT` | `NULL` | Permanent name snapshot. |
| `actor_role_snapshot` | `TEXT` | `NULL` | Permanent role snapshot. |
| `legacy_user_id` | `INT` | `NULL` | Legacy MySQL user ID reference. |
| `action` | `TEXT` | `NOT NULL` | Event type (`CREATE`, `UPDATE`, `SOFT_DELETE`, `HARD_DELETE`, `READ`, `EXPORT`, `LOGIN`, `ACCESS_DENIED`). |
| `entity_type` | `TEXT` | `NOT NULL` | Target resource (`documents`, `profiles`, `attachments`, `incidents`). |
| `entity_id` | `TEXT` | `NOT NULL` | Target resource identifier. |
| `old_data` | `JSONB`| `NULL` | Pre-mutation state snapshot. |
| `new_data` | `JSONB`| `NULL` | Post-mutation state snapshot. |
| `ip_address` | `TEXT` | `NULL` | Client IP address. |
| `user_agent` | `TEXT` | `NULL` | Client HTTP User-Agent. |
| `correlation_id` | `TEXT` | `NULL` | Distributed trace ID or request correlation ID. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Security context, query params, diff summary. |
| `timestamp` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Authoritative UTC event timestamp. |

#### `public.user_activity_features`
Sliding-window behavioral metrics aggregated from `audit_logs` for input into unsupervised anomaly detection models.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Feature record ID. |
| `user_id` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | Target user profile. |
| `legacy_user_id` | `INT` | `NULL` | Legacy MySQL user ID. |
| `window_start` | `TIMESTAMPTZ` | `NOT NULL` | Aggregation window start. |
| `window_end` | `TIMESTAMPTZ` | `NOT NULL` | Aggregation window end. |
| `activity_counts` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | Counts by action: `{"reads": 30, "mutations": 12, "deletes": 0}`. |
| `feature_vector` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | Normalized numerical vector for Isolation Forest. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Contextual features (after-hours flag, IP novelty). |
| `computed_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Computation timestamp. |

#### `public.anomaly_detections`
Outputs from the machine learning anomaly detection pipeline (Isolation Forest).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Detection ID. |
| `user_id` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | Target user profile. |
| `anomaly_score` | `DOUBLE PRECISION` | `NOT NULL` | Continuous anomaly score (higher/negative = anomalous). |
| `severity` | `TEXT` | `NOT NULL`, `CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'))` | Risk level. |
| `status` | `TEXT` | `NOT NULL DEFAULT 'DETECTED'`, `CHECK (status IN ('DETECTED', 'INVESTIGATING', 'CONFIRMED_INCIDENT', 'FALSE_POSITIVE', 'RESOLVED'))` | Triage status. |
| `model_name` | `TEXT` | `NOT NULL` | Model identifier (e.g. `IsolationForest-v1.0`). |
| `model_version` | `TEXT` | `NOT NULL` | Model version or training checkpoint. |
| `feature_snapshot` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | Snapshot of input features driving the score. |
| `supporting_evidence` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | References to anomalous audit log IDs. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Model hyperparameters and decision path. |
| `detected_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Detection timestamp. |

---

### 2.4 Incident Management & AI Investigation

#### `public.incidents`
Security incidents generated from anomaly detections or escalated by security analysts.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Incident ID. |
| `title` | `TEXT` | `NOT NULL` | Incident headline. |
| `description` | `TEXT` | `NOT NULL` | Detailed incident summary. |
| `severity` | `TEXT` | `NOT NULL`, `CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'))` | Incident severity rating. |
| `status` | `TEXT` | `NOT NULL DEFAULT 'OPEN'`, `CHECK (status IN ('OPEN', 'IN_INVESTIGATION', 'CONTAINED', 'RESOLVED', 'CLOSED'))` | Lifecycle state. |
| `category` | `TEXT` | `NOT NULL`, `CHECK (category IN ('UNAUTHORIZED_ACCESS', 'DATA_EXFILTRATION', 'SUSPICIOUS_MUTATION', 'PRIVILEGE_ABUSE', 'RATE_ANOMALY', 'OTHER'))` | Threat classification. |
| `assigned_to` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | Assigned analyst. |
| `resolved_at` | `TIMESTAMPTZ` | `NULL` | Resolution timestamp. |
| `metadata` | `JSONB`| `NOT NULL DEFAULT '{}'::jsonb` | Incident context. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Auto-managed by `trg_incidents_updated_at`. |

#### `public.incident_evidence`
Links incidents to supporting forensic evidence (audit logs, anomaly records, diff snapshots).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Evidence record ID. |
| `incident_id`| `UUID` | `NOT NULL FK -> incidents(id) ON DELETE CASCADE` | Parent incident. |
| `evidence_type` | `TEXT` | `NOT NULL`, `CHECK (evidence_type IN ('AUDIT_LOG', 'ANOMALY_DETECTION', 'USER_FEATURE', 'DIFF_SNAPSHOT', 'EXTERNAL_LOG'))` | Evidence category. |
| `source_record_id` | `TEXT` | `NOT NULL` | ID of referenced record (audit log ID, anomaly ID). |
| `evidence_snapshot` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | Point-in-time snapshot of evidence. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Evidence attachment timestamp. |

#### `public.investigation_runs`
Tracks execution state of the multi-agent LangGraph / Groq AI investigation workflows.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Execution run ID. |
| `incident_id`| `UUID` | `NOT NULL FK -> incidents(id) ON DELETE CASCADE` | Parent incident. |
| `status` | `TEXT` | `NOT NULL DEFAULT 'PENDING'`, `CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED'))` | Workflow execution state. |
| `model_provider` | `TEXT` | `NOT NULL` | LLM provider (`Groq`). |
| `model_name` | `TEXT` | `NOT NULL` | Model name (`llama-3.3-70b-versatile`). |
| `workflow_version` | `TEXT` | `NOT NULL` | LangGraph graph definition version. |
| `input_parameters` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | Target parameters and graph inputs. |
| `output_summary` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | High-level synthesis of agent outputs. |
| `error_details` | `JSONB`| `NULL` | Execution trace or API errors if failed. |
| `started_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Execution start. |
| `ended_at` | `TIMESTAMPTZ` | `NULL` | Execution completion. |

#### `public.incident_reports`
Structured investigation reports produced by the AI reasoning agent and approved by human analysts.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Report ID. |
| `incident_id`| `UUID` | `NOT NULL FK -> incidents(id) ON DELETE CASCADE` | Parent incident. |
| `investigation_run_id`| `UUID` | `NULL FK -> investigation_runs(id) ON DELETE SET NULL` | Run that generated report. |
| `version` | `INT` | `NOT NULL DEFAULT 1` | Report revision number. |
| `title` | `TEXT` | `NOT NULL` | Report title. |
| `summary` | `TEXT` | `NOT NULL` | Executive summary. |
| `detailed_findings` | `TEXT` | `NOT NULL` | Complete forensic findings. |
| `root_cause_analysis`| `TEXT` | `NULL` | Root cause determination. |
| `recommended_remediations` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | Actionable mitigation steps. |
| `threat_indicators` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | Indicators of Compromise (IoCs). |
| `created_by` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | Author or approving analyst. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Publication timestamp. |

#### `public.incident_status_history`
Append-only log of incident triage lifecycle transitions.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | Status history ID. |
| `incident_id`| `UUID` | `NOT NULL FK -> incidents(id) ON DELETE CASCADE` | Parent incident. |
| `previous_status` | `TEXT` | `NULL` | State prior to change. |
| `new_status` | `TEXT` | `NOT NULL` | State after change. |
| `changed_by` | `UUID` | `NULL FK -> profiles(id) ON DELETE SET NULL` | User who made transition. |
| `reason` | `TEXT` | `NULL` | Justification or triage note. |
| `changed_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Transition timestamp. |

---

## 3. Indexing Strategy Summary

- **Primary Lookups:** B-Tree indexes on `profiles(role, status)`, `documents(status, deleted_at, created_by)`, `documents(updated_at DESC)`.
- **Audit Analytics:** B-Tree indexes on `audit_logs(actor_id)`, `audit_logs(action)`, `audit_logs(entity_type, entity_id)`, and `audit_logs(timestamp DESC)`. Partial index on `audit_logs(correlation_id) WHERE correlation_id IS NOT NULL`.
- **Anomaly Scoring & Triage:** B-Tree indexes on `anomaly_detections(user_id)`, `anomaly_detections(severity, status)`, `anomaly_detections(detected_at DESC)`.
- **Incident Tracking:** B-Tree indexes on `incidents(status, severity)`, `incidents(assigned_to)`, `incidents(created_at DESC)`.
