# Phase 1: Database Foundation & Schema Specification

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Destination:** Dedicated Supabase Staging (`pvldjmhtjuluxtgfeqmv` / `audit-logger-staging`)  
**Region:** `ap-northeast-2`  
**Execution Date:** 2026-11-21  
**Status:** **VERIFIED & OPERATIONAL**  

---

## 1. Architectural Overview

The core database foundation establishes a robust PostgreSQL 17 schema under Supabase, implementing transactional document operations, atomic audit logging, row-level security (RLS), and private storage isolation.

### Core Tables & Schemas

| Table Name | Description | Constraints & Key Relationships | RLS Enabled |
| :--- | :--- | :--- | :---: |
| `public.profiles` | User identity & application roles | Foreign key to `auth.users(id)` ON DELETE CASCADE; unique email | **Yes** |
| `public.legacy_user_mapping` | Historical MySQL user ledger | Unique `legacy_user_id`; deterministic UUID | **Yes** |
| `public.documents` | Document entities & lifecycle states | Foreign key to `public.profiles(id)` via `created_by` | **Yes** |
| `public.document_versions` | Immutable revision snapshots | Composite unique `(document_id, version_number)` | **Yes** |
| `public.document_attachments`| Attachment metadata | Foreign key to `documents(id)`; path bounds | **Yes** |
| `public.audit_logs` | Append-only forensic audit trail | Immutable; non-repudiation snapshot columns | **Yes** |
| `public.user_activity_features` | ML feature store for user activity | Aggregated behavioral metrics | **Yes** |
| `public.anomaly_detections` | Isolated ML inference anomalies | Scored behavioral anomalies | **Yes** |
| `public.incidents` | Core incident reasoning entities | Status lifecycle and severity scoring | **Yes** |
| `public.incident_evidence` | Multi-source forensic artifacts | Linked to incidents & audit logs | **Yes** |
| `public.investigation_runs` | Autonomous agent reasoning traces | Execution metadata and reasoning logs | **Yes** |
| `public.incident_reports` | Formal synthesized post-mortems | Executive summaries and recommendations | **Yes** |
| `public.incident_status_history` | Incident audit trail & transitions | State transitions and actor attribution | **Yes** |

---

## 2. Table Schemas and Constraints

### 2.1 Identity and Access Management
- **Role Constraint:** `chk_profiles_role` enforces `role IN ('ADMIN', 'AUDITOR', 'USER')`.
- **Status Constraint:** `chk_profiles_status` enforces `status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED')`.
- **Default Role:** `'USER'::text`.
- **Default Status:** `'INVITED'::text`.
- **Invited Lifecycle Trigger:** The `handle_new_auth_user()` trigger initializes all accounts to `status = 'INVITED'` and `role = 'USER'`, eliminating client-controlled metadata injection.

### 2.2 Documents and Versioning
- **Status Enum:** `'DRAFT'`, `'IN_REVIEW'`, `'PUBLISHED'`.
- **Soft Deletion:** Supported via `deleted_at TIMESTAMPTZ` and `deleted_by UUID`.
- **Revision Tracking:** Every update increments `version_number` and stores full snapshot in `document_versions`.

### 2.3 Storage and Attachments
- **Private Bucket:** `document-attachments` (`public = false`, 50 MiB limit).
- **MIME Types:** Restricted to `application/pdf`, `application/msword`, `.docx`, `text/plain`, `text/csv`, `image/png`, `image/jpeg`.
- **Path Isolation:** Convention enforced as `{document_id}/{attachment_id}_{filename}`.

---

## 3. Row-Level Security Architecture

Every public table has `rowsecurity = true`. Access control is strictly enforced at the database layer:

1. **Document Visibility:** Authenticated active users can read published documents or their own documents; auditors and admins can read published and operational documents.
2. **Document Mutation:** Updating or soft-deleting a document requires ownership (`created_by = auth.uid()`) or administrator privileges. Checked with null-safe comparison `created_by IS DISTINCT FROM auth.uid()`.
3. **Hard Deletion:** Restricted exclusively to administrators (`public.is_admin()`).
4. **Audit Immutability:** `public.audit_logs` has no `UPDATE` or `DELETE` policies for authenticated callers. Direct execution of `log_audit_event` is revoked from `PUBLIC`, `anon`, and `authenticated`, restricted to `service_role` and internal `SECURITY DEFINER` RPCs.
5. **Storage Access:** Evaluates parent document permissions via `(storage.foldername(name))[1]`.

---

## 4. Deployed Helper Functions and RPCs

- `public.is_admin()`: Returns `BOOLEAN` indicating active admin status.
- `public.is_auditor()`: Returns `BOOLEAN` indicating active auditor or admin status.
- `public.is_active_user()`: Returns `BOOLEAN` indicating account is in `ACTIVE` status.
- `public.create_document_with_audit()`: Atomically registers document, version 1, and audit log.
- `public.update_document_with_audit()`: Null-safe, fail-closed (`IS NOT TRUE`), version-incrementing update with pre-mutation snapshot.
- `public.delete_document_with_audit()`: Null-safe, author or admin soft-delete; admin-only hard delete with audit logging.
- `public.log_audit_event()`: Centralized, append-only forensic event persistence with caller attribution.
