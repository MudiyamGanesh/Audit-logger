/**
 * ============================================================================
 * DATABASE BACKUP GENERATOR & INTEGRITY VERIFIER
 * PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
 * TARGET: Supabase Project uaelvqspfadmivpsmgca (audit-logger)
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const BACKUP_DIR = path.resolve(__dirname, '..', 'backups');

function ensureBackupDirectory() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function generateBackup() {
  ensureBackupDirectory();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFileName = `backup_uaelvqspfadmivpsmgca_${timestamp}.json`;
  const backupFilePath = path.join(BACKUP_DIR, backupFileName);

  console.log(`[Backup] Initiating remote database backup for project uaelvqspfadmivpsmgca...`);

  // SQL Query to extract complete schema metadata, policies, functions, storage, and migrations
  const backupQuery = `
  SELECT json_build_object(
    'backup_metadata', json_build_object(
      'project_ref', 'uaelvqspfadmivpsmgca',
      'created_at', NOW(),
      'format_version', '1.1'
    ),
    'migrations', (
      SELECT json_agg(json_build_object('version', version, 'name', name) ORDER BY version)
      FROM supabase_migrations.schema_migrations
    ),
    'tables', (
      SELECT json_agg(json_build_object(
        'table_name', t.table_name,
        'columns', (
          SELECT json_agg(json_build_object(
            'column_name', c.column_name,
            'data_type', c.data_type,
            'is_nullable', c.is_nullable,
            'column_default', c.column_default
          ) ORDER BY c.ordinal_position)
          FROM information_schema.columns c
          WHERE c.table_schema = 'public' AND c.table_name = t.table_name
        )
      ) ORDER BY t.table_name)
      FROM information_schema.tables t
      WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
    ),
    'constraints', (
      SELECT json_agg(json_build_object(
        'table_name', tc.table_name,
        'constraint_name', tc.constraint_name,
        'constraint_type', tc.constraint_type
      ) ORDER BY tc.table_name, tc.constraint_name)
      FROM information_schema.table_constraints tc
      WHERE tc.table_schema = 'public'
    ),
    'indexes', (
      SELECT json_agg(json_build_object(
        'tablename', tablename,
        'indexname', indexname,
        'indexdef', indexdef
      ) ORDER BY tablename, indexname)
      FROM pg_indexes
      WHERE schemaname = 'public'
    ),
    'policies', (
      SELECT json_agg(json_build_object(
        'tablename', tablename,
        'policyname', policyname,
        'cmd', cmd,
        'roles', roles,
        'qual', qual,
        'with_check', with_check
      ) ORDER BY tablename, policyname)
      FROM pg_policies
      WHERE schemaname = 'public'
    ),
    'functions', (
      SELECT json_agg(json_build_object(
        'routine_name', routine_name,
        'routine_type', routine_type,
        'security_type', security_type
      ) ORDER BY routine_name)
      FROM information_schema.routines
      WHERE routine_schema = 'public'
    ),
    'storage_buckets', (
      SELECT json_agg(json_build_object(
        'id', id,
        'name', name,
        'public', public,
        'file_size_limit', file_size_limit,
        'allowed_mime_types', allowed_mime_types
      ))
      FROM storage.buckets
      WHERE id = 'document-attachments'
    )
  ) AS backup_payload;
  `;

  const queryFile = path.join(BACKUP_DIR, 'temp_backup_query.sql');
  fs.writeFileSync(queryFile, backupQuery, 'utf8');

  try {
    const stdout = execSync(`npx supabase db query --remote --yes -f "${queryFile}"`, {
      encoding: 'utf8',
      timeout: 60000,
      env: process.env
    });

    // Parse the output JSON from Supabase CLI
    const parsed = JSON.parse(stdout);
    if (!parsed.rows || parsed.rows.length === 0 || !parsed.rows[0].backup_payload) {
      throw new Error('Supabase CLI did not return expected backup_payload structure.');
    }

    const payload = parsed.rows[0].backup_payload;
    const jsonString = JSON.stringify(payload, null, 2);
    fs.writeFileSync(backupFilePath, jsonString, 'utf8');

    // Clean up temporary query file
    if (fs.existsSync(queryFile)) {
      fs.unlinkSync(queryFile);
    }

    // Compute checksum
    const hash = crypto.createHash('sha256').update(jsonString).digest('hex');
    const stats = fs.statSync(backupFilePath);

    console.log(`[Backup] ✅ Backup successfully generated!`);
    console.log(`  File: ${backupFilePath}`);
    console.log(`  Size: ${stats.size} bytes`);
    console.log(`  SHA-256: ${hash}`);
    console.log(`  Recorded Migrations: ${payload.migrations.length}`);
    console.log(`  Tables: ${payload.tables.length}`);
    console.log(`  Policies: ${payload.policies.length}`);
    console.log(`  Indexes: ${payload.indexes.length}`);

    // Verify integrity
    const isValid = verifyBackupIntegrity(payload);
    if (!isValid) {
      throw new Error('Backup integrity verification failed!');
    }

    return {
      filePath: backupFilePath,
      size: stats.size,
      checksum: hash,
      tablesCount: payload.tables.length,
      policiesCount: payload.policies.length,
      migrationsCount: payload.migrations.length
    };
  } catch (err) {
    if (fs.existsSync(queryFile)) {
      try { fs.unlinkSync(queryFile); } catch (_) {}
    }
    console.error(`[Backup Error]: ${err.message}`);
    throw err;
  }
}

function verifyBackupIntegrity(payload) {
  const requiredTables = [
    'profiles', 'legacy_user_mapping', 'documents', 'document_versions',
    'document_attachments', 'audit_logs', 'user_activity_features',
    'anomaly_detections', 'incidents', 'incident_evidence',
    'investigation_runs', 'incident_reports', 'incident_status_history'
  ];

  const existingTableNames = (payload.tables || []).map(t => t.table_name);
  for (const table of requiredTables) {
    if (!existingTableNames.includes(table)) {
      console.error(`  ❌ Missing required table in backup: ${table}`);
      return false;
    }
  }

  if (!payload.migrations || payload.migrations.length < 5) {
    console.error(`  ❌ Incomplete migration history in backup: found ${payload.migrations?.length}`);
    return false;
  }

  if (!payload.storage_buckets || payload.storage_buckets.length === 0) {
    console.error(`  ❌ Missing storage bucket configuration in backup`);
    return false;
  }

  console.log(`[Backup Verification] ✅ All 13 tables, 5 migrations, and storage bucket configuration verified in backup.`);
  return true;
}

if (require.main === module) {
  try {
    generateBackup();
  } catch (e) {
    process.exit(1);
  }
}

module.exports = { generateBackup, verifyBackupIntegrity };
