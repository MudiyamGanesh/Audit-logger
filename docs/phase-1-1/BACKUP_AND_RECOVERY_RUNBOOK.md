# Phase 1.1 — Backup & Disaster Recovery Runbook

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Target:** Supabase Project `uaelvqspfadmivpsmgca` (audit-logger)  
**Classification:** Disaster Recovery & Operational Runbook

---

## 1. Overview & Objectives

This runbook defines the exact step-by-step procedure to:
1. Generate logical database backups and verify their integrity.
2. Export physical files from the private `document-attachments` Storage bucket.
3. Perform a clean, end-to-end restoration into a recovery target (local environment or secondary Supabase project).
4. Verify schema, RLS, functions, triggers, and relational consistency post-recovery.

---

## 2. Backup Procedures

### 2.1 Database Logical Backup (Method A — Automated Script)

To generate an immediate, verified snapshot of the remote PostgreSQL database:

```powershell
# Execute the automated backup script from the repository root
node scripts/backup_database.js
```

**Expected Output:**
```
[Backup] Initiating remote database backup for project uaelvqspfadmivpsmgca...
[Backup] ✅ Backup successfully generated!
  File: E:\wrkspc\Audit-logger\backups\backup_uaelvqspfadmivpsmgca_2026-11-21T00-11-25-682Z.json
  Size: 69531 bytes
  SHA-256: 150347e63463fd360f0c45d856d60505739e5946075466bce54e22a76920bcd4
  Recorded Migrations: 5
  Tables: 13
  Policies: 45
  Indexes: 55
[Backup Verification] ✅ All 13 tables, 5 migrations, and storage bucket configuration verified in backup.
```

### 2.2 Database Logical Backup (Method B — Native pg_dump via Supabase CLI)

If a raw SQL DDL/Data dump is required:

```powershell
# Dump schema DDL to timestamped SQL file
npx supabase db dump --remote -f "backups/schema_dump_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"

# Dump data records (if any)
npx supabase db dump --remote --data-only --use-copy -f "backups/data_dump_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"
```

### 2.3 Storage Object Backup

To back up attachment files from the private bucket `document-attachments`:

1. Query all object paths from `storage.objects`:
   ```sql
   SELECT name, id, bucket_id, metadata FROM storage.objects WHERE bucket_id = 'document-attachments';
   ```
2. Download each object path via the Supabase Storage client or curl:
   ```javascript
   const { data, error } = await supabase.storage
     .from('document-attachments')
     .download(objectPath);
   ```
3. Store downloaded binaries in a timestamped folder: `backups/storage/<timestamp>/<document_id>/<file_name>`.

---

## 3. Disaster Recovery & Restoration Runbook

### 3.1 Step 1: Identify the Latest Valid Backup
1. Navigate to `backups/`.
2. Inspect the most recent `backup_uaelvqspfadmivpsmgca_*.json` or `.sql` file.
3. Compute the SHA-256 checksum:
   ```powershell
   Get-FileHash -Algorithm SHA256 backups\backup_uaelvqspfadmivpsmgca_*.json
   ```
4. Verify that the file size is non-zero and contains the expected tables and migrations.

### 3.2 Step 2: Prepare the Recovery Target
> [!CAUTION]
> **Never restore directly over a functioning production database without an emergency rollback plan.** Always restore into a clean staging project or local environment first to verify integrity.

1. If restoring to a new Supabase project:
   ```powershell
   npx supabase link --project-ref <new-recovery-project-ref>
   ```
2. Verify connectivity:
   ```powershell
   npx supabase db query --remote "SELECT version();"
   ```

### 3.3 Step 3: Apply Database Migrations
All database DDL, RLS policies, indexes, and transactional RPCs are fully versioned in `supabase/migrations/`:

```powershell
# Apply all 5 versioned migrations sequentially
npx supabase db query --remote --yes -f supabase/migrations/20261120000001_initial_schema.sql
npx supabase db query --remote --yes -f supabase/migrations/20261120000002_row_level_security.sql
npx supabase db query --remote --yes -f supabase/migrations/20261120000003_reliable_audit_persistence.sql
npx supabase db query --remote --yes -f supabase/migrations/20261120000004_storage_setup.sql
npx supabase db query --remote --yes -f supabase/migrations/20261121000001_security_performance_hardening.sql
```

### 3.4 Step 4: Record Migration History
Ensure `supabase_migrations.schema_migrations` reflects all 5 versions:

```sql
INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES 
  ('20261120000001', 'initial_schema', ARRAY['20261120000001_initial_schema.sql']),
  ('20261120000002', 'row_level_security', ARRAY['20261120000002_row_level_security.sql']),
  ('20261120000003', 'reliable_audit_persistence', ARRAY['20261120000003_reliable_audit_persistence.sql']),
  ('20261120000004', 'storage_setup', ARRAY['20261120000004_storage_setup.sql']),
  ('20261121000001', 'security_performance_hardening', ARRAY['20261121000001_security_performance_hardening.sql'])
ON CONFLICT (version) DO NOTHING;
```

### 3.5 Step 5: Restore Storage Bucket & Objects
1. Verify bucket creation:
   ```sql
   SELECT id, name, public FROM storage.buckets WHERE id = 'document-attachments';
   ```
2. For each archived file in `backups/storage/<timestamp>/`:
   Upload the file back to the bucket preserving the exact path `<document_id>/<file_name>` using the Supabase Service-Role Key.

### 3.6 Step 6: Execute Automated Verification Suite
Run the test suite to verify that all tables, RLS policies, trigger immutability, and functions are intact:

```powershell
node scripts/verify_phase_1_1_hardening.js
```

**Passing Criteria:** 27/27 tests passed, 0 failures.

### 3.7 Step 7: Post-Recovery Health Checklist
- [ ] All 13 tables exist with RLS enabled.
- [ ] 45 RLS policies are active.
- [ ] `document-attachments` bucket is private (`public = false`).
- [ ] `auth.users` trigger `on_auth_user_created` is attached to `handle_new_auth_user()`.
- [ ] Public self-signup is disabled in Supabase Auth console.
- [ ] Express backend `.env` updated with target Supabase URL and anon/service keys.
- [ ] Express server starts and successfully queries document RPCs.
