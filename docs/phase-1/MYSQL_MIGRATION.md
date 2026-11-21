# MySQL to Supabase PostgreSQL Migration Specification

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Phase:** Phase 1 — Supabase Foundation & Database Architecture  
**Migration Strategy:** Deterministic, Non-Destructive, Forensically Preserved  

---

## 1. Migration Strategy Overview

The legacy application prototype stored state in MySQL 8.x across three tables: `users`, `documents`, and `audit_logs`. The target architecture uses Supabase PostgreSQL 15.

### Core Migration Principles:
1. **Zero Credential Fabrication:** Existing MySQL users do not have Supabase credentials. We **never** fabricate fake passwords or accounts in `auth.users`. Instead, legacy users are recorded in `public.legacy_user_mapping` with status `PENDING_INVITATION`.
2. **Deterministic UUIDs:** All legacy integer IDs are mapped to RFC 4122-compliant UUIDs using a deterministic SHA-256 namespace hash (`audit-logger-legacy-mysql-migration-v1`). Running the migration repeatedly produces identical UUIDs, ensuring idempotency.
3. **Preservation of Forensic Attribution:** Historical audit records retain their original actor names, emails, and legacy user IDs in snapshot columns (`actor_name_snapshot`, `actor_email_snapshot`, `actor_role_snapshot`, `legacy_user_id`), guaranteeing non-repudiation even before legacy users accept invitations.
4. **Non-Destructive Execution:** The original MySQL database is never altered, dropped, or modified.

---

## 2. Entity Mapping Specifications

### 2.1 Users Mapping
- **Source:** MySQL `users` (`id`, `name`, `email`, `role`, `created_at`)
- **Destination:** PostgreSQL `public.legacy_user_mapping`

| MySQL Column | Type | PostgreSQL Target | Conversion Rule |
| :--- | :--- | :--- | :--- |
| `id` | `INT PK` | `legacy_user_id` | Integer preserved directly. |
| — | — | `id` | Deterministic UUID: `hash('user:' + id)`. |
| — | — | `supabase_user_id`| `NULL` (Linked when invited user signs up). |
| `name` | `VARCHAR` | `legacy_name` | String preserved. |
| `email` | `VARCHAR` | `legacy_email` | String preserved. |
| `role` | `ENUM` | `legacy_role` | `ADMIN` mapped to `ADMIN`; `MEMBER` mapped to `MEMBER`. |
| — | — | `migration_status`| Initialized to `'PENDING_INVITATION'`. |
| `created_at` | `DATETIME`| `created_at` | Converted to `TIMESTAMPTZ` (UTC). |

### 2.2 Documents Mapping
- **Source:** MySQL `documents` (`id`, `title`, `content`, `status`, `created_by`, `created_at`, `updated_at`)
- **Destination:** PostgreSQL `public.documents` & `public.document_versions`

| MySQL Column | Type | PostgreSQL Target | Conversion Rule |
| :--- | :--- | :--- | :--- |
| `id` | `INT PK` | `id` | Deterministic UUID: `hash('document:' + id)`. |
| `title` | `VARCHAR` | `title` | String preserved. |
| `content` | `TEXT` | `content` | String preserved. |
| `status` | `ENUM` | `status` | Preserved (`DRAFT`, `IN_REVIEW`, `PUBLISHED`). |
| `created_by` | `INT FK` | `created_by` | `NULL` initially; `legacy_created_by` stores integer. |
| — | — | `metadata` | `{"legacy_id": id, "creator_name": name}`. |
| `created_at` | `DATETIME`| `created_at` | Converted to `TIMESTAMPTZ`. |
| `updated_at` | `DATETIME`| `updated_at` | Converted to `TIMESTAMPTZ`. |

*Note:* Version 1 of each document is automatically registered in `public.document_versions`.

### 2.3 Audit Logs Mapping
- **Source:** MySQL `audit_logs` (`id`, `user_id`, `action`, `resource_type`, `resource_id`, `old_data`, `new_data`, `ip_address`, `timestamp`)
- **Destination:** PostgreSQL `public.audit_logs`

| MySQL Column | Type | PostgreSQL Target | Conversion Rule |
| :--- | :--- | :--- | :--- |
| `id` | `INT PK` | `id` | Deterministic UUID: `hash('audit_log:' + id)`. |
| `user_id` | `INT` | `legacy_user_id` | Integer preserved. `actor_id` set to `NULL`. |
| — | — | `actor_*_snapshot`| Pre-populated with author name, email, and role. |
| `action` | `ENUM` | `action` | Upper-case string preserved (`CREATE`, `UPDATE`, `DELETE`). |
| `resource_type` | `VARCHAR` | `entity_type` | Preserved (e.g. `'documents'`). |
| `resource_id` | `INT` | `entity_id` | Mapped to document deterministic UUID. |
| `old_data` | `JSON` | `old_data` | Converted to PostgreSQL `JSONB`. |
| `new_data` | `JSON` | `new_data` | Converted to PostgreSQL `JSONB`. |
| `ip_address` | `VARCHAR` | `ip_address` | String preserved. |
| `timestamp` | `DATETIME`| `timestamp` | Converted to `TIMESTAMPTZ`. |

---

## 3. Execution Procedures

### Generating Migration SQL from Data Export
If a JSON dump of the legacy database is available (or when converting `schema.sql` seed records):
```bash
node scripts/migrate_mysql_to_supabase.js path/to/legacy_export.json
```
This produces:
- `database/legacy_migration_seed.sql` (Transactional insertion script)
- `database/legacy_migration_rollback.sql` (Targeted rollback script)

### Applying to Supabase Database
1. Review generated SQL statements.
2. In Supabase SQL Editor (or via CLI `supabase db execute`), execute `database/legacy_migration_seed.sql`.
3. Verify record counts match the source dataset:
   ```sql
   SELECT 'legacy_user_mapping' AS tbl, count(*) FROM public.legacy_user_mapping
   UNION ALL
   SELECT 'documents' AS tbl, count(*) FROM public.documents
   UNION ALL
   SELECT 'audit_logs' AS tbl, count(*) FROM public.audit_logs;
   ```

---

## 4. Rollback and Disaster Recovery

If an import fails or requires reversal:
1. Execute `database/legacy_migration_rollback.sql`.
2. The rollback script targets **only the deterministic legacy UUIDs**, ensuring newly created application records remain completely unharmed.
3. The original MySQL database remains untouched throughout the entire lifecycle.
