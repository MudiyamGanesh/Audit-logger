# Row Level Security (RLS) & Access Control Specification

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Phase:** Phase 1 — Supabase Foundation & Database Architecture  
**Security Standard:** Zero-Trust Database Authorization  

---

## 1. Role-Based Authorization Model

The application enforces a three-tier hierarchical role model stored in `public.profiles.role`:

```
┌─────────────────────────────────────────────────────────────────┐
│                           ADMIN                                 │
│  - Complete system management and user invitation               │
│  - Hard document deletion, profile management, role assignment  │
│  - Full incident management, triage, and resolution             │
│  - Complete access to all audit logs, anomalies, and reports    │
└────────────────────────────────┬────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────┐
│                          AUDITOR                                │
│  - Read-only inspection of all documents and version history    │
│  - Full read access to application audit logs & anomalies       │
│  - Incident reporting and investigation report inspection       │
│  - No administrative mutation or user privilege management     │
└────────────────────────────────┬────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────┐
│                           USER                                  │
│  - Own document CRUD operations (Draft, In-Review, Published)   │
│  - Read access to PUBLISHED documents and own drafts            │
│  - Self profile update (display name only; cannot change role)  │
│  - Strictly NO access to global audit logs or security anomalies│
│  - Soft document deletion for own documents only                │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Secure Role Resolution (Preventing Recursive Policies)

To avoid infinite recursion during RLS evaluation, roles are resolved through `STABLE`, `SECURITY DEFINER` helper functions with explicit search paths:

```sql
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'ADMIN' AND status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_auditor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('ADMIN', 'AUDITOR') AND status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'ACTIVE'
  );
$$;
```

### Security Safeguards Implemented:
1. **Explicit Search Path:** `SET search_path = public` prevents schema poisoning and privilege escalation attacks.
2. **Account Status Check:** Inactive (`SUSPENDED` or `DEACTIVATED`) accounts immediately fail all authorization checks, revoking access without waiting for JWT token expiration.
3. **Execution Restrictions:** Public execution is revoked; only `authenticated` accounts may execute role helper functions.

---

## 3. Table-Level Policy Matrix

| Table | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
| :--- | :--- | :--- | :--- | :--- |
| **`profiles`** | `is_auditor()` OR `id = auth.uid()` | `is_admin()` | `is_admin()` OR (`id = auth.uid()` WITHOUT role elevation) | `is_admin()` |
| **`legacy_user_mapping`** | `is_auditor()` | `is_admin()` | `is_admin()` | `is_admin()` |
| **`documents`** | `is_auditor()` OR (`is_active_user()` AND not deleted AND (published OR creator)) | `is_active_user()` (creator) OR `is_admin()` | `is_admin()` OR (creator AND not deleted) | `is_admin()` (hard delete) |
| **`document_versions`** | Document read access | `is_admin()` OR document author | **DENIED** (Immutable) | **DENIED** (Cascade with doc) |
| **`document_attachments`**| Document read access | `is_admin()` OR document author | **DENIED** (Immutable) | `is_admin()` OR document author |
| **`audit_logs`** | `is_auditor()` (Admins/Auditors only) | `is_active_user()` (actor = uid) | **DENIED** (Append-only) | **DENIED** (Append-only) |
| **`user_activity_features`** | `is_auditor()` | `is_admin()` | `is_admin()` | `is_admin()` |
| **`anomaly_detections`** | `is_auditor()` | `is_admin()` | `is_admin()` | `is_admin()` |
| **`incidents`** | `is_auditor()` | `is_auditor()` | `is_admin()` OR assigned auditor | `is_admin()` |
| **`incident_evidence`** | `is_auditor()` | `is_admin()` | `is_admin()` | `is_admin()` |
| **`investigation_runs`** | `is_auditor()` | `is_admin()` | `is_admin()` | `is_admin()` |
| **`incident_reports`** | `is_auditor()` | `is_admin()` | `is_admin()` | `is_admin()` |
| **`incident_status_history`**| `is_auditor()` | `is_auditor()` | **DENIED** (Immutable) | **DENIED** (Immutable) |

---

## 4. Key Security Invariants Verified

### 1. Zero Self-Elevation of Roles
When a regular user updates their own profile via `profiles_self_update_policy`, the policy's `WITH CHECK` clause verifies:
```sql
role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()) AND
status = (SELECT p.status FROM public.profiles p WHERE p.id = auth.uid())
```
Any attempt by a user to change their role to `ADMIN` or `AUDITOR` fails at the database level.

### 2. Immutability of Audit Logs (Anti-Tampering)
Neither `ADMIN` nor any other role can modify or delete existing audit logs via client APIs:
- `UPDATE`: No policy exists. PostgreSQL default is to deny all updates.
- `DELETE`: No policy exists. PostgreSQL default is to deny all deletes.
- Audit records can only be created via authorized append operations.

### 3. Isolation of Audit Log Reading
Ordinary `USER` accounts have **zero SELECT access** to `public.audit_logs`. Security logs containing IP addresses, user activity histories, and anomaly markers cannot be exfiltrated by unprivileged users.

### 4. Storage Bucket Authorization
Storage downloads through `storage_attachments_select_policy` verify that the caller is either an `AUDITOR`/`ADMIN` or is permitted to read the document matching the object path (`{document_id}/{filename}`).
