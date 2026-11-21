# Phase 1: MySQL to PostgreSQL Entity Mapping Specification

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Destination:** Supabase PostgreSQL 17 (`pvldjmhtjuluxtgfeqmv` / `audit-logger-staging`)  
**Source:** Historical MySQL 8.x Prototype Database (`audit_logging_db`)  

---

## 1. Mapping Strategy & Principles

1. **Deterministic Identity Preservation:**
   Legacy MySQL numeric IDs (`INT AUTO_INCREMENT`) are mapped to RFC 4122 UUIDs using SHA-256 with the deterministic namespace seed `audit-logger-legacy-mysql-migration-v1`. Idempotent migrations re-run without UUID drift.
2. **Forensic Non-Repudiation:**
   Legacy user accounts are recorded in `public.legacy_user_mapping`. Historical audit logs maintain snapshot actor attribution (`actor_name_snapshot`, `actor_email_snapshot`, `actor_role_snapshot`, `legacy_user_id`), preserving evidentiary integrity prior to account invitation.
3. **Zero Credential Fabrication:**
   We never create mock passwords or fake accounts in `auth.users`. Migrated users enter `PENDING_INVITATION` status until explicitly invited.

---

## 2. Detailed Table and Column Mappings

### 2.1 Users (`users` -> `legacy_user_mapping`)

| MySQL Source Column | MySQL Type | PostgreSQL Target Column | Target Type | Transformation / Business Rule |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` (PK) | `legacy_user_id` | `INT` (Unique) | Exact integer preserved. |
| — | — | `id` | `UUID` (PK) | Deterministic UUID: `hash('user:' + id)`. |
| — | — | `supabase_user_id` | `UUID` | `NULL` (Linked upon Supabase Auth signup). |
| `name` | `VARCHAR(100)` | `legacy_name` | `TEXT` | Direct string transfer. |
| `email` | `VARCHAR(255)` | `legacy_email` | `TEXT` | Normalized lowercase string. |
| `role` | `ENUM('ADMIN', 'MEMBER')` | `legacy_role` | `TEXT` | Preserved (`ADMIN` -> `ADMIN`, `MEMBER` -> `MEMBER`). |
| — | — | `migration_status` | `TEXT` | Initialized to `'PENDING_INVITATION'`. |
| `created_at` | `DATETIME` | `created_at` | `TIMESTAMPTZ` | Converted to UTC ISO 8601 timestamp. |

### 2.2 Documents (`documents` -> `documents` & `document_versions`)

| MySQL Source Column | MySQL Type | PostgreSQL Target Column | Target Type | Transformation / Business Rule |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` (PK) | `id` | `UUID` (PK) | Deterministic UUID: `hash('document:' + id)`. |
| `title` | `VARCHAR(255)` | `title` | `TEXT` | Trimmed string preserved. |
| `content` | `TEXT` | `content` | `TEXT` | Preserved verbatim. |
| `status` | `ENUM` | `status` | `TEXT` | Direct mapping (`DRAFT`, `IN_REVIEW`, `PUBLISHED`). |
| `created_by` | `INT` (FK) | `created_by` | `UUID` | Set to `NULL` (Auth user unlinked). |
| `created_by` | `INT` (FK) | `legacy_created_by` | `INT` | Preserved foreign integer reference. |
| — | — | `metadata` | `JSONB` | Embedded: `{"legacy_id": id, "creator_name": name}`. |
| `created_at` | `DATETIME` | `created_at` | `TIMESTAMPTZ` | UTC converted. |
| `updated_at` | `DATETIME` | `updated_at` | `TIMESTAMPTZ` | UTC converted. |

#### Document Revision Auto-Registration (`document_versions`):
- `id`: Deterministic UUID `hash('document_version:' + id + ':1')`.
- `document_id`: Target document UUID.
- `version_number`: `1`.
- `author_id`: `NULL`.
- `change_summary`: `'Migrated from legacy MySQL document store'`.
- `metadata`: `{"legacy_id": id}`.

### 2.3 Audit Logs (`audit_logs` -> `audit_logs`)

| MySQL Source Column | MySQL Type | PostgreSQL Target Column | Target Type | Transformation / Business Rule |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` (PK) | `id` | `UUID` (PK) | Deterministic UUID: `hash('audit_log:' + id)`. |
| `user_id` | `INT` | `actor_id` | `UUID` | `NULL` (No Supabase auth profile yet). |
| `user_id` | `INT` | `legacy_user_id` | `INT` | Preserved integer reference. |
| `users.name` | `VARCHAR` | `actor_name_snapshot` | `TEXT` | Forensic denormalized snapshot. |
| `users.email` | `VARCHAR` | `actor_email_snapshot` | `TEXT` | Forensic denormalized snapshot. |
| `users.role` | `ENUM` | `actor_role_snapshot` | `TEXT` | Forensic denormalized snapshot (`USER`/`ADMIN`). |
| `action` | `ENUM` | `action` | `TEXT` | Preserved (`CREATE`, `UPDATE`, `DELETE`). |
| `resource_type` | `VARCHAR(50)` | `entity_type` | `TEXT` | Preserved (e.g., `'documents'`). |
| `resource_id` | `INT` | `entity_id` | `TEXT` | Mapped to parent document deterministic UUID. |
| `old_data` | `JSON` | `old_data` | `JSONB` | Converted to valid PostgreSQL JSONB. |
| `new_data` | `JSON` | `new_data` | `JSONB` | Converted to valid PostgreSQL JSONB. |
| `ip_address` | `VARCHAR(45)` | `ip_address` | `TEXT` | Preserved network IP. |
| — | — | `user_agent` | `TEXT` | `'Legacy MySQL Client'`. |
| — | — | `correlation_id` | `TEXT` | `'legacy-migration-' + id`. |
| — | — | `metadata` | `JSONB` | `{"migrated": true, "legacy_log_id": id}`. |
| `timestamp` | `DATETIME` | `timestamp` | `TIMESTAMPTZ` | UTC converted. |
