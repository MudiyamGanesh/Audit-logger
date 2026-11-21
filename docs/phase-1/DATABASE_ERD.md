# Database Entity-Relationship Diagram (ERD)

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Phase:** Phase 1 — Supabase Foundation & Database Architecture  
**Database Engine:** PostgreSQL 15 (Supabase)  

---

## 1. Complete Entity-Relationship Diagram

```mermaid
erDiagram
    auth_users ||--|| profiles : "extends via id (1:1)"
    auth_users |o--o| legacy_user_mapping : "claims mapping (0..1:1)"

    profiles ||--o{ documents : "creates (1:N)"
    profiles ||--o{ document_versions : "authors (1:N)"
    profiles ||--o{ document_attachments : "uploads (1:N)"
    profiles ||--o{ audit_logs : "acts in (1:N, ON DELETE SET NULL)"
    profiles ||--o{ user_activity_features : "aggregates (1:N)"
    profiles ||--o{ anomaly_detections : "scores (1:N)"
    profiles ||--o{ incidents : "assigned to (0..1:N)"
    profiles ||--o{ incident_reports : "authored by (0..1:N)"
    profiles ||--o{ incident_status_history : "transitioned by (0..1:N)"

    documents ||--o{ document_versions : "versioned as (1:N, CASCADE)"
    documents ||--o{ document_attachments : "has attachments (1:N, CASCADE)"

    incidents ||--o{ incident_evidence : "contains evidence (1:N, CASCADE)"
    incidents ||--o{ investigation_runs : "triggers runs (1:N, CASCADE)"
    incidents ||--o{ incident_reports : "generates reports (1:N, CASCADE)"
    incidents ||--o{ incident_status_history : "tracks state changes (1:N, CASCADE)"

    investigation_runs |o--o{ incident_reports : "produces (0..1:N)"

    profiles {
        uuid id PK
        text email UK
        text display_name
        text role
        text status
        int legacy_user_id UK
        jsonb metadata
        timestamptz created_at
        timestamptz updated_at
    }

    legacy_user_mapping {
        uuid id PK
        int legacy_user_id UK
        uuid supabase_user_id FK
        text legacy_name
        text legacy_email
        text legacy_role
        text migration_status
        text notes
        timestamptz created_at
        timestamptz mapped_at
    }

    documents {
        uuid id PK
        text title
        text content
        text status
        uuid created_by FK
        int legacy_created_by
        timestamptz deleted_at
        uuid deleted_by FK
        jsonb metadata
        timestamptz created_at
        timestamptz updated_at
    }

    document_versions {
        uuid id PK
        uuid document_id FK
        int version_number
        text title
        text content
        text status
        uuid author_id FK
        text change_summary
        jsonb metadata
        timestamptz created_at
    }

    document_attachments {
        uuid id PK
        uuid document_id FK
        text bucket_id
        text storage_path
        text filename
        text mime_type
        bigint file_size
        text checksum
        uuid uploader_id FK
        jsonb metadata
        timestamptz uploaded_at
    }

    audit_logs {
        uuid id PK
        uuid actor_id FK
        text actor_email_snapshot
        text actor_name_snapshot
        text actor_role_snapshot
        int legacy_user_id
        text action
        text entity_type
        text entity_id
        jsonb old_data
        jsonb new_data
        text ip_address
        text user_agent
        text correlation_id
        jsonb metadata
        timestamptz timestamp
    }

    user_activity_features {
        uuid id PK
        uuid user_id FK
        int legacy_user_id
        timestamptz window_start
        timestamptz window_end
        jsonb activity_counts
        jsonb feature_vector
        jsonb metadata
        timestamptz computed_at
    }

    anomaly_detections {
        uuid id PK
        uuid user_id FK
        float anomaly_score
        text severity
        text status
        text model_name
        text model_version
        jsonb feature_snapshot
        jsonb supporting_evidence
        jsonb metadata
        timestamptz detected_at
    }

    incidents {
        uuid id PK
        text title
        text description
        text severity
        text status
        text category
        uuid assigned_to FK
        timestamptz resolved_at
        jsonb metadata
        timestamptz created_at
        timestamptz updated_at
    }

    incident_evidence {
        uuid id PK
        uuid incident_id FK
        text evidence_type
        text source_record_id
        jsonb evidence_snapshot
        timestamptz created_at
    }

    investigation_runs {
        uuid id PK
        uuid incident_id FK
        text status
        text model_provider
        text model_name
        text workflow_version
        jsonb input_parameters
        jsonb output_summary
        jsonb error_details
        timestamptz started_at
        timestamptz ended_at
    }

    incident_reports {
        uuid id PK
        uuid incident_id FK
        uuid investigation_run_id FK
        int version
        text title
        text summary
        text detailed_findings
        text root_cause_analysis
        jsonb recommended_remediations
        jsonb threat_indicators
        uuid created_by FK
        timestamptz created_at
    }

    incident_status_history {
        uuid id PK
        uuid incident_id FK
        text previous_status
        text new_status
        uuid changed_by FK
        text reason
        timestamptz changed_at
    }
```

---

## 2. Referential Integrity & Cascade Semantics

| Parent Table | Child Table | Foreign Key Column | `ON DELETE` Action | Forensic Rationale |
| :--- | :--- | :--- | :--- | :--- |
| `auth.users` | `public.profiles` | `id` | `CASCADE` | User account lifecycle termination cascades to profile. |
| `auth.users` | `public.legacy_user_mapping` | `supabase_user_id` | `SET NULL` | Unlinking a Supabase user preserves historical legacy mapping. |
| `public.profiles` | `public.documents` | `created_by` | `SET NULL` | Deleting a profile does **NOT** destroy documents; authorship persists in metadata. |
| `public.profiles` | `public.audit_logs` | `actor_id` | `SET NULL` | **Critical:** Deleting a user **NEVER** deletes audit history. Snapshots preserve actor identity. |
| `public.profiles` | `public.incidents` | `assigned_to` | `SET NULL` | Deleting an analyst unassigns incident without deleting the security record. |
| `public.documents` | `public.document_versions` | `document_id` | `CASCADE` | Versions are direct composite children of a document. |
| `public.documents` | `public.document_attachments`| `document_id` | `CASCADE` | Attachment metadata deleted if document is permanently purged. |
| `public.incidents` | `public.incident_evidence` | `incident_id` | `CASCADE` | Evidence linkages are owned by the incident container. |
| `public.incidents` | `public.investigation_runs` | `incident_id` | `CASCADE` | AI investigation runs are owned by the incident container. |
| `public.incidents` | `public.incident_reports` | `incident_id` | `CASCADE` | Reports are owned by the incident container. |
| `public.incidents` | `public.incident_status_history`| `incident_id` | `CASCADE` | Status history is owned by the incident container. |
| `investigation_runs` | `public.incident_reports` | `investigation_run_id`| `SET NULL` | Deleting a specific run preserves published reports. |
