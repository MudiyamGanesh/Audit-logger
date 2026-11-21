/**
 * ============================================================================
 * PHASE 1.2 AUTOMATED VERIFICATION SUITE
 * PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
 * TARGET: Supabase Project uaelvqspfadmivpsmgca (audit-logger)
 * ============================================================================
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  ✅ ${testName}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${testName} ${details ? '(' + details + ')' : ''}`);
    failedTests++;
  }
}

function runRemoteQuery(sql) {
  const tempFile = path.join(__dirname, `temp_test_1_2_${Date.now()}.sql`);
  fs.writeFileSync(tempFile, sql, 'utf8');
  try {
    const stdout = execSync(`npx supabase db query --remote --yes -f "${tempFile}"`, {
      encoding: 'utf8',
      timeout: 60000,
      env: process.env
    });
    return JSON.parse(stdout);
  } finally {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch (_) {}
    }
  }
}

async function runPhase12VerificationSuite() {
  console.log(`=============================================================================`);
  console.log(`🛡️  PHASE 1.2 SECURITY ADVISOR & BACKUP VERIFICATION SUITE`);
  console.log(`=============================================================================`);

  // 1. Migration Synchronization
  console.log(`\n[1/6] Validating Schema Migration History (All 6 Migrations):`);
  const checkMigrationsSql = `
    SELECT json_agg(version ORDER BY version) AS versions
    FROM supabase_migrations.schema_migrations;
  `;
  const versions = runRemoteQuery(checkMigrationsSql).rows[0].versions || [];
  const expectedVersions = [
    '20261120000001', '20261120000002', '20261120000003',
    '20261120000004', '20261121000001', '20261121000002'
  ];
  for (const v of expectedVersions) {
    assert(versions.includes(v), `Migration ${v} is recorded and applied`);
  }

  // 2. Security Advisor Functions Execution Rights
  console.log(`\n[2/6] Validating Execution Privileges on 8 Security Advisor Functions:`);
  const checkPrivsSql = `
    SELECT json_build_object(
      'log_audit_anon', has_function_privilege('anon', 'public.log_audit_event(text,text,text,jsonb,jsonb,jsonb,text,text,text,uuid)', 'EXECUTE'),
      'log_audit_auth', has_function_privilege('authenticated', 'public.log_audit_event(text,text,text,jsonb,jsonb,jsonb,text,text,text,uuid)', 'EXECUTE'),
      'log_audit_service', has_function_privilege('service_role', 'public.log_audit_event(text,text,text,jsonb,jsonb,jsonb,text,text,text,uuid)', 'EXECUTE'),
      'create_doc_anon', has_function_privilege('anon', 'public.create_document_with_audit(text,text,text,jsonb,text,text,text)', 'EXECUTE'),
      'create_doc_auth', has_function_privilege('authenticated', 'public.create_document_with_audit(text,text,text,jsonb,text,text,text)', 'EXECUTE'),
      'update_doc_anon', has_function_privilege('anon', 'public.update_document_with_audit(uuid,text,text,text,text,jsonb,text,text,text)', 'EXECUTE'),
      'update_doc_auth', has_function_privilege('authenticated', 'public.update_document_with_audit(uuid,text,text,text,text,jsonb,text,text,text)', 'EXECUTE'),
      'delete_doc_anon', has_function_privilege('anon', 'public.delete_document_with_audit(uuid,boolean,text,text,text)', 'EXECUTE'),
      'delete_doc_auth', has_function_privilege('authenticated', 'public.delete_document_with_audit(uuid,boolean,text,text,text)', 'EXECUTE'),
      'is_admin_anon', has_function_privilege('anon', 'public.is_admin()', 'EXECUTE'),
      'is_admin_auth', has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE'),
      'is_auditor_anon', has_function_privilege('anon', 'public.is_auditor()', 'EXECUTE'),
      'is_auditor_auth', has_function_privilege('authenticated', 'public.is_auditor()', 'EXECUTE'),
      'is_active_anon', has_function_privilege('anon', 'public.is_active_user()', 'EXECUTE'),
      'is_active_auth', has_function_privilege('authenticated', 'public.is_active_user()', 'EXECUTE'),
      'get_role_anon', has_function_privilege('anon', 'public.get_user_role()', 'EXECUTE'),
      'get_role_auth', has_function_privilege('authenticated', 'public.get_user_role()', 'EXECUTE')
    ) AS p;
  `;
  const privs = runRemoteQuery(checkPrivsSql).rows[0].p;
  assert(!privs.log_audit_anon, 'log_audit_event: anonymous execution is DENIED');
  assert(!privs.log_audit_auth, 'log_audit_event: authenticated client execution is DENIED (mitigates audit forgery)');
  assert(privs.log_audit_service, 'log_audit_event: service_role execution is GRANTED');
  assert(!privs.create_doc_anon, 'create_document_with_audit: anonymous execution is DENIED');
  assert(privs.create_doc_auth, 'create_document_with_audit: authenticated execution is GRANTED (intentional client RPC)');
  assert(!privs.update_doc_anon, 'update_document_with_audit: anonymous execution is DENIED');
  assert(privs.update_doc_auth, 'update_document_with_audit: authenticated execution is GRANTED (intentional client RPC)');
  assert(!privs.delete_doc_anon, 'delete_document_with_audit: anonymous execution is DENIED');
  assert(privs.delete_doc_auth, 'delete_document_with_audit: authenticated execution is GRANTED (intentional client RPC)');
  assert(!privs.is_admin_anon, 'is_admin: anonymous execution is DENIED');
  assert(privs.is_admin_auth, 'is_admin: authenticated execution is GRANTED (required for RLS evaluation)');
  assert(!privs.is_auditor_anon, 'is_auditor: anonymous execution is DENIED');
  assert(privs.is_auditor_auth, 'is_auditor: authenticated execution is GRANTED (required for RLS evaluation)');
  assert(!privs.is_active_anon, 'is_active_user: anonymous execution is DENIED');
  assert(privs.is_active_auth, 'is_active_user: authenticated execution is GRANTED (required for RLS evaluation)');
  assert(!privs.get_role_anon, 'get_user_role: anonymous execution is DENIED');
  assert(privs.get_role_auth, 'get_user_role: authenticated execution is GRANTED (required for RLS evaluation)');

  // 3. Trigger Function Isolation
  console.log(`\n[3/6] Validating Trigger-Only Function Isolation:`);
  const checkTriggersSql = `
    SELECT json_build_object(
      'handle_new_auth_user_auth', has_function_privilege('authenticated', 'public.handle_new_auth_user()', 'EXECUTE'),
      'prevent_escalation_auth', has_function_privilege('authenticated', 'public.prevent_profile_role_self_escalation()', 'EXECUTE'),
      'enforce_immutability_auth', has_function_privilege('authenticated', 'public.enforce_audit_immutability()', 'EXECUTE'),
      'set_updated_at_auth', has_function_privilege('authenticated', 'public.set_updated_at()', 'EXECUTE')
    ) AS t;
  `;
  const trigPrivs = runRemoteQuery(checkTriggersSql).rows[0].t;
  assert(!trigPrivs.handle_new_auth_user_auth, 'handle_new_auth_user is trigger-only (not executable by authenticated)');
  assert(!trigPrivs.prevent_escalation_auth, 'prevent_profile_role_self_escalation is trigger-only (not executable by authenticated)');
  assert(!trigPrivs.enforce_immutability_auth, 'enforce_audit_immutability is trigger-only (not executable by authenticated)');
  assert(!trigPrivs.set_updated_at_auth, 'set_updated_at is trigger-only (not executable by authenticated)');

  // 4. Schema Integrity & RLS Verification
  console.log(`\n[4/6] Validating Tables, Policies, and FK Covering Indexes:`);
  const checkSchemaSql = `
    SELECT json_build_object(
      'tables_count', (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'),
      'rls_disabled_count', (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false),
      'policies_count', (SELECT count(*) FROM pg_policies WHERE schemaname = 'public'),
      'multiple_permissive_count', (
        SELECT count(*) FROM (
          SELECT tablename, cmd, roles FROM pg_policies
          WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
          GROUP BY tablename, cmd, roles HAVING count(*) > 1
        ) sub
      ),
      'fk_indexes_count', (
        SELECT count(*) FROM pg_indexes
        WHERE schemaname = 'public' AND indexname IN (
          'idx_doc_attachments_uploader_id', 'idx_doc_versions_author_id', 'idx_documents_deleted_by',
          'idx_incident_reports_created_by', 'idx_incident_reports_investigation_run_id',
          'idx_incident_status_hist_changed_by', 'idx_legacy_user_map_supabase_user_id'
        )
      )
    ) AS s;
  `;
  const schemaRes = runRemoteQuery(checkSchemaSql).rows[0].s;
  assert(schemaRes.tables_count === 13, `All 13 tables present in public schema (found: ${schemaRes.tables_count})`);
  assert(schemaRes.rls_disabled_count === 0, `All tables have RLS explicitly ENABLED (disabled: ${schemaRes.rls_disabled_count})`);
  assert(schemaRes.policies_count === 45, `All 45 RLS policies active (found: ${schemaRes.policies_count})`);
  assert(schemaRes.multiple_permissive_count === 0, `Zero multiple permissive policies across all tables`);
  assert(schemaRes.fk_indexes_count === 7, `All 7 foreign key covering indexes present`);

  // 5. Database Backup Verification
  console.log(`\n[5/6] Validating PostgreSQL SQL Database Backup Artifacts:`);
  const backupDir = path.resolve(__dirname, '..', 'backups');
  const sqlBackups = fs.existsSync(backupDir) ? fs.readdirSync(backupDir).filter(f => f.endsWith('.sql')) : [];
  assert(sqlBackups.length > 0, `PostgreSQL SQL dump backup exists in backups/ (found: ${sqlBackups[0]})`);

  if (sqlBackups.length > 0) {
    const backupPath = path.join(backupDir, sqlBackups[0]);
    const stats = fs.statSync(backupPath);
    assert(stats.size > 20000, `SQL dump contains complete DDL statements (size: ${stats.size} bytes)`);
    const content = fs.readFileSync(backupPath, 'utf8');
    assert(content.includes('CREATE TABLE IF NOT EXISTS public.audit_logs'), 'SQL dump contains audit_logs table definition');
    assert(content.includes('CREATE POLICY'), 'SQL dump contains RLS policy definitions');
    assert(content.includes('INSERT INTO supabase_migrations.schema_migrations'), 'SQL dump contains schema migration synchronization');
  }

  // 6. Storage Backup & Privacy Verification
  console.log(`\n[6/6] Validating Storage Backup Coverage & Bucket Privacy:`);
  const storageDir = path.join(backupDir, 'storage');
  const storageSessions = fs.existsSync(storageDir) ? fs.readdirSync(storageDir) : [];
  assert(storageSessions.length > 0, `Storage backup session directory exists in backups/storage/`);

  if (storageSessions.length > 0) {
    const manifestPath = path.join(storageDir, storageSessions[0], 'storage_manifest.json');
    assert(fs.existsSync(manifestPath), `Storage backup manifest exists: ${storageSessions[0]}`);
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      assert(manifest.bucket_id === 'document-attachments', `Storage manifest tracks bucket 'document-attachments'`);
      assert(manifest.bucket_config && manifest.bucket_config.public === false, `Storage bucket is verified PRIVATE`);
    }
  }

  // Summary
  console.log(`\n=============================================================================`);
  console.log(`📊 PHASE 1.2 TEST SUITE SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log(`=============================================================================`);

  if (failedTests > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  runPhase12VerificationSuite().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
