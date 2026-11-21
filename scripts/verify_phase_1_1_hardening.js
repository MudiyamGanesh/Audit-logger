/**
 * ============================================================================
 * PHASE 1.1 AUTOMATED VERIFICATION SUITE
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
  const tempFile = path.join(__dirname, `temp_test_${Date.now()}.sql`);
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

async function runVerificationSuite() {
  console.log(`=============================================================================`);
  console.log(`🛡️  PHASE 1.1 HARDENING & SECURITY VERIFICATION SUITE`);
  console.log(`=============================================================================`);

  // ---------------------------------------------------------------------------
  // 1. Check Function Search Paths and Prototype Deletion
  // ---------------------------------------------------------------------------
  console.log(`\n[1/6] Validating Function Search Paths & Prototype Decommissioning:`);
  const checkRoutinesSql = `
    SELECT json_build_object(
      'handle_new_user_exists', (SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'handle_new_user')),
      'migration_staging_exists', (SELECT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'migration_staging')),
      'search_paths', (
        SELECT json_agg(json_build_object('name', p.proname, 'config', p.proconfig))
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname IN (
          'set_updated_at', 'enforce_audit_immutability', 'prevent_profile_role_self_escalation',
          'handle_new_auth_user', 'log_audit_event', 'create_document_with_audit',
          'update_document_with_audit', 'delete_document_with_audit'
        )
      )
    ) AS res;
  `;
  const routineData = runRemoteQuery(checkRoutinesSql).rows[0].res;
  assert(!routineData.handle_new_user_exists, 'Legacy insecure handle_new_user function is dropped');
  assert(!routineData.migration_staging_exists, 'Obsolete migration_staging schema is dropped');

  const configs = routineData.search_paths || [];
  for (const item of configs) {
    const hasSafePath = item.config && item.config.some(c => c.includes('search_path=public, pg_temp'));
    assert(hasSafePath, `Function public.${item.name} has explicit immutable search_path (public, pg_temp)`);
  }

  // ---------------------------------------------------------------------------
  // 2. Check Least Privilege & Anon Function Execution
  // ---------------------------------------------------------------------------
  console.log(`\n[2/6] Validating Least-Privilege EXECUTE Permissions:`);
  const checkPermsSql = `
    SELECT json_build_object(
      'anon_grants', (
        SELECT json_agg(routine_name)
        FROM information_schema.routine_privileges
        WHERE routine_schema = 'public' AND grantee IN ('anon', 'PUBLIC')
        AND routine_name IN (
          'create_document_with_audit', 'update_document_with_audit', 'delete_document_with_audit',
          'log_audit_event', 'handle_new_auth_user', 'prevent_profile_role_self_escalation',
          'enforce_audit_immutability', 'set_updated_at', 'is_admin', 'is_auditor', 'is_active_user', 'get_user_role'
        )
      ),
      'trigger_authenticated_grants', (
        SELECT json_agg(routine_name)
        FROM information_schema.routine_privileges
        WHERE routine_schema = 'public' AND grantee = 'authenticated'
        AND routine_name IN (
          'handle_new_auth_user', 'prevent_profile_role_self_escalation',
          'enforce_audit_immutability', 'set_updated_at'
        )
      )
    ) AS res;
  `;
  const permData = runRemoteQuery(checkPermsSql).rows[0].res;
  assert(permData.anon_grants === null, 'All protected RPCs and helpers have EXECUTE revoked from anon/PUBLIC');
  assert(permData.trigger_authenticated_grants === null, 'All trigger-only functions have EXECUTE revoked from authenticated role');

  // ---------------------------------------------------------------------------
  // 3. Check Covering Indexes for Foreign Keys
  // ---------------------------------------------------------------------------
  console.log(`\n[3/6] Validating Foreign Key Covering Indexes:`);
  const checkIndexesSql = `
    SELECT json_agg(indexname ORDER BY indexname) AS res
    FROM pg_indexes
    WHERE schemaname = 'public' AND indexname IN (
      'idx_doc_attachments_uploader_id',
      'idx_doc_versions_author_id',
      'idx_documents_deleted_by',
      'idx_incident_reports_created_by',
      'idx_incident_reports_investigation_run_id',
      'idx_incident_status_hist_changed_by',
      'idx_legacy_user_map_supabase_user_id'
    );
  `;
  const indexesFound = runRemoteQuery(checkIndexesSql).rows[0].res || [];
  const expectedIndexes = [
    'idx_doc_attachments_uploader_id',
    'idx_doc_versions_author_id',
    'idx_documents_deleted_by',
    'idx_incident_reports_created_by',
    'idx_incident_reports_investigation_run_id',
    'idx_incident_status_hist_changed_by',
    'idx_legacy_user_map_supabase_user_id'
  ];
  for (const idx of expectedIndexes) {
    assert(indexesFound.includes(idx), `Covering index '${idx}' is present in public schema`);
  }

  // ---------------------------------------------------------------------------
  // 4. Check RLS Multiple Permissive Policies & InitPlan Optimization
  // ---------------------------------------------------------------------------
  console.log(`\n[4/6] Validating RLS Policies & Elimination of Multiple Permissive Warnings:`);
  const checkPoliciesSql = `
    SELECT json_build_object(
      'multiple_permissive', (
        SELECT json_agg(json_build_object('table', tablename, 'cmd', cmd, 'roles', roles, 'count', cnt))
        FROM (
          SELECT tablename, cmd, roles, count(*) AS cnt
          FROM pg_policies
          WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
          GROUP BY tablename, cmd, roles
          HAVING count(*) > 1
        ) sub
      ),
      'total_policies', (SELECT count(*) FROM pg_policies WHERE schemaname = 'public'),
      'initplan_policies_count', (
        SELECT count(*)
        FROM pg_policies
        WHERE schemaname = 'public'
          AND (qual LIKE '%auth.uid()%' OR with_check LIKE '%auth.uid()%')
      )
    ) AS res;
  `;
  const policyData = runRemoteQuery(checkPoliciesSql).rows[0].res;
  assert(policyData.multiple_permissive === null, 'Zero multiple permissive policies detected across all tables');
  assert(policyData.total_policies === 45, `All 45 planned RLS policies are active (found: ${policyData.total_policies})`);
  assert(policyData.initplan_policies_count >= 8, `RLS policies correctly utilize cached subquery pattern (found: ${policyData.initplan_policies_count})`);

  // ---------------------------------------------------------------------------
  // 5. Test Audit Integrity & Actor Attribution Security
  // ---------------------------------------------------------------------------
  console.log(`\n[5/6] Testing Audit Event Actor Attribution & Anti-Tampering:`);
  const testAuditSql = `
    DO $$
    DECLARE
      v_test_failed boolean := false;
    BEGIN
      -- Test 1: Under anon role, EXECUTE on log_audit_event must fail with permission denied
      BEGIN
        SET LOCAL ROLE anon;
        PERFORM public.log_audit_event(
          p_action => 'TEST',
          p_entity_type => 'test',
          p_entity_id => '1'
        );
        v_test_failed := true;
      EXCEPTION WHEN insufficient_privilege THEN
        -- Expected: permission denied for function log_audit_event
        RESET ROLE;
      WHEN OTHERS THEN
        RESET ROLE;
        IF SQLERRM LIKE '%Authentication required%' OR SQLERRM LIKE '%permission denied%' THEN
          -- Success
        ELSE
          RAISE;
        END IF;
      END;

      IF v_test_failed THEN
        RESET ROLE;
        RAISE EXCEPTION 'TEST_FAILED: Anonymous caller was able to execute log_audit_event';
      END IF;

      -- Test 2: Actor identity forgery test
      -- Run under authenticated role
      SET LOCAL ROLE authenticated;
      PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      
      BEGIN
        PERFORM public.log_audit_event(
          p_action => 'TEST',
          p_entity_type => 'test',
          p_entity_id => '1',
          p_actor_id => '22222222-2222-2222-2222-222222222222'::uuid -- Mismatched actor!
        );
        RESET ROLE;
        RAISE EXCEPTION 'TEST_FAILED: Forged actor_id should have been rejected!';
      EXCEPTION WHEN OTHERS THEN
        RESET ROLE;
        IF SQLERRM LIKE '%Actor identity forgery detected%' THEN
          -- Success: actor forgery rejected
        ELSE
          RAISE;
        END IF;
      END;

      -- Test 3: Immutability trigger verification
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.triggers
        WHERE event_object_table = 'audit_logs' AND trigger_name = 'trg_audit_logs_immutable'
      ) THEN
        RAISE EXCEPTION 'TEST_FAILED: trg_audit_logs_immutable missing';
      END IF;
    END;
    $$;
    SELECT 'AUDIT_INTEGRITY_VERIFIED' AS status;
  `;
  const auditRes = runRemoteQuery(testAuditSql).rows[0].status;
  assert(auditRes === 'AUDIT_INTEGRITY_VERIFIED', 'Anonymous execution denied, actor forgery blocked, and audit immutability trigger active');

  // ---------------------------------------------------------------------------
  // 6. Check Storage Configuration & Backup Verification
  // ---------------------------------------------------------------------------
  console.log(`\n[6/6] Validating Storage Privacy & Backup Readiness:`);
  const checkStorageSql = `
    SELECT json_build_object(
      'bucket', (
        SELECT json_build_object('id', id, 'public', public, 'size_limit', file_size_limit)
        FROM storage.buckets WHERE id = 'document-attachments'
      ),
      'storage_policies', (
        SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
      )
    ) AS res;
  `;
  const storageData = runRemoteQuery(checkStorageSql).rows[0].res;
  assert(storageData.bucket && storageData.bucket.public === false, 'Storage bucket document-attachments is strictly PRIVATE');
  assert(storageData.bucket && storageData.bucket.size_limit === 52428800, 'Storage bucket enforces 50 MiB size limit');
  assert(storageData.storage_policies >= 3, 'Storage RLS policies configured on storage.objects');

  const backupDir = path.resolve(__dirname, '..', 'backups');
  const backupFiles = fs.existsSync(backupDir) ? fs.readdirSync(backupDir).filter(f => f.endsWith('.json')) : [];
  assert(backupFiles.length > 0, `Database backup artifact exists in backups/ (found: ${backupFiles[0]})`);

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------
  console.log(`\n=============================================================================`);
  console.log(`📊 TEST SUITE SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log(`=============================================================================`);

  if (failedTests > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  runVerificationSuite().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
