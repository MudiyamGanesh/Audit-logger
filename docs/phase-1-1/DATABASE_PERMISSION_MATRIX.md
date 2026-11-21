# Phase 1.1 — Database Permission Matrix

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Target:** Supabase PostgreSQL 17 (`uaelvqspfadmivpsmgca`)  
**Scope:** Table RLS Policies, Function Execution Grants, and Storage Bucket Access Control.

---

## 1. Table Access & Row Level Security (RLS) Matrix

All 13 tables have Row Level Security explicitly enabled (`ENABLE ROW LEVEL SECURITY`). Access is controlled through 45 strictly scoped, non-overlapping policies.

| Table Name | Anonymous (`anon`) | Authenticated `USER` | Authenticated `AUDITOR` | Authenticated `ADMIN` | Service Role (`service_role`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`profiles`** | Denied | **SELECT**: Own profile (`id = auth.uid()`)<br>**UPDATE**: Display name only (role/status locked) | **SELECT**: All profiles<br>**UPDATE**: Own profile | **SELECT**: All profiles<br>**UPDATE**: All profiles (can change roles/status) | Full Access (Bypasses RLS) |
| **`documents`** | Denied | **SELECT**: Published OR Own created<br>**INSERT**: Own (`created_by = auth.uid()`)<br>**UPDATE**: Own created<br>**DELETE**: Soft-delete own | **SELECT**: All documents (incl. unpublished)<br>**INSERT/UPDATE/DELETE**: Own | **SELECT**: All documents<br>**INSERT**: Any<br>**UPDATE**: Any<br>**DELETE**: Hard/Soft delete any | Full Access |
| **`document_versions`** | Denied | **SELECT**: Permitted parent documents<br>**INSERT**: Permitted parent documents | **SELECT**: All versions<br>**INSERT**: Permitted parent | **SELECT**: All versions<br>**INSERT**: Any parent version | Full Access |
| **`document_attachments`**| Denied | **SELECT**: Permitted parent documents<br>**INSERT**: Permitted parent documents<br>**DELETE**: Own uploaded | **SELECT**: All attachments<br>**DELETE**: Own | **SELECT**: All attachments<br>**INSERT**: Any<br>**DELETE**: Any | Full Access |
| **`audit_logs`** | Denied | **SELECT**: Denied<br>**INSERT**: Own actions via RPC | **SELECT**: Full read-only access<br>**INSERT**: Own actions via RPC | **SELECT**: Full read-only access<br>**INSERT**: Permitted | **SELECT**: Full access<br>**INSERT**: System/Worker events<br>**UPDATE/DELETE**: Blocked by Trigger |
| **`user_activity_features`**| Denied| Denied | **SELECT**: Full read-only access | **SELECT**: Full access<br>**INSERT/UPDATE/DELETE**: Full | Full Access (ML Worker Ingest) |
| **`anomaly_detections`** | Denied | Denied | **SELECT**: Full read-only access | **SELECT**: Full access<br>**INSERT/UPDATE/DELETE**: Full | Full Access (ML Worker Ingest) |
| **`incidents`** | Denied | Denied | **SELECT**: Full read access<br>**INSERT**: Can create incident<br>**UPDATE**: If assigned to self | **SELECT/INSERT/UPDATE/DELETE**: Full access | Full Access |
| **`incident_evidence`** | Denied | Denied | **SELECT**: Full read access | **SELECT/INSERT/UPDATE/DELETE**: Full access | Full Access |
| **`investigation_runs`** | Denied | Denied | **SELECT**: Full read access | **SELECT/INSERT/UPDATE/DELETE**: Full access | Full Access (Agent Runner) |
| **`incident_reports`** | Denied | Denied | **SELECT**: Full read access | **SELECT/INSERT/UPDATE/DELETE**: Full access | Full Access |
| **`incident_status_history`**| Denied| Denied | **SELECT**: Full read access<br>**INSERT**: Can append transition | **SELECT/INSERT**: Full access<br>**UPDATE/DELETE**: Denied (Append-only) | Full Access |
| **`legacy_user_mapping`** | Denied | Denied | **SELECT**: Full read access | **SELECT/INSERT/UPDATE/DELETE**: Full access | Full Access |

---

## 2. Stored Procedure & RPC Execution Grants

All functions are configured with explicit `SET search_path = public, pg_temp;`.

| Routine Name | Security Context | `anon` | `authenticated` | `service_role` | Exposed via HTTP RPC? | Intended Usage |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`create_document_with_audit`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | **Yes** (`/rpc/create_document_with_audit`) | Atomic document creation, v1 versioning, and CREATE audit log. Enforces user active status. |
| **`update_document_with_audit`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | **Yes** (`/rpc/update_document_with_audit`) | Atomic document update, version increment, and UPDATE audit log with pre-mutation snapshot. |
| **`delete_document_with_audit`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | **Yes** (`/rpc/delete_document_with_audit`) | Atomic soft/hard delete and audit log. Enforces Admin check for hard deletes. |
| **`log_audit_event`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | **Yes** (`/rpc/log_audit_event`) | Secure audit logging. Strictly binds actor to `auth.uid()` for authenticated callers. Rejects forgery. |
| **`get_user_role`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | Internal / RPC | Resolves caller's role (`ADMIN`, `AUDITOR`, `USER`) from active profile. |
| **`is_admin`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | Internal / RLS | Returns boolean `true` if caller is active `ADMIN`. |
| **`is_auditor`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | Internal / RLS | Returns boolean `true` if caller is active `ADMIN` or `AUDITOR`. |
| **`is_active_user`** | `SECURITY DEFINER` | **REVOKED** | **GRANTED** | **GRANTED** | Internal / RLS | Returns boolean `true` if caller account status is `ACTIVE`. |
| **`handle_new_auth_user`** | `SECURITY DEFINER` | **REVOKED** | **REVOKED** | **REVOKED** | **NO (Trigger only)** | Automatically provisions `public.profiles` on `auth.users` insert. Defaults to `USER` role. |
| **`prevent_profile_role_self_escalation`** | `SECURITY DEFINER` | **REVOKED** | **REVOKED** | **REVOKED** | **NO (Trigger only)** | Blocks non-admin callers from modifying user roles or account status on `profiles`. |
| **`enforce_audit_immutability`** | `SECURITY INVOKER` | **REVOKED** | **REVOKED** | **REVOKED** | **NO (Trigger only)** | Triggers exception on any `UPDATE` or `DELETE` attempt against `public.audit_logs`. |
| **`set_updated_at`** | `SECURITY INVOKER` | **REVOKED** | **REVOKED** | **REVOKED** | **NO (Trigger only)** | Automatically updates `updated_at` timestamp on modified rows. |

---

## 3. Storage Bucket & Object Permission Matrix

- **Bucket Name:** `document-attachments`
- **Bucket ID:** `document-attachments`
- **Bucket Type:** **PRIVATE** (`public = false`)
- **Max File Size:** `52,428,800 bytes` (50 MiB)
- **Allowed MIME Types:** `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `text/csv`, `image/png`, `image/jpeg`

| Storage Action | `anon` | Authenticated `USER` | Authenticated `AUDITOR` | Authenticated `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| **Read (`SELECT`)** | Denied | Granted if user has read access to parent document | Granted for all document attachments | Granted for all attachments |
| **Upload (`INSERT`)** | Denied | Granted if user is document author and account is active | Granted if document author | Granted for any document |
| **Delete (`DELETE`)** | Denied | Granted only if user uploaded the attachment | Denied (unless uploader) | Granted for any attachment |
