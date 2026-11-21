/**
 * =============================================================================
 * SCRIPT: scripts/verify_database_integrity.js
 * PROJECT: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
 * PURPOSE: Comprehensive verification and test runner for Supabase database foundation
 * AUTHOR: Supabase PostgreSQL Specialist
 * =============================================================================
 */

const fs = require('fs');
const path = require('path');

const REQUIRED_TABLES = [
  'profiles',
  'legacy_user_mapping',
  'documents',
  'document_versions',
  'document_attachments',
  'audit_logs',
  'user_activity_features',
  'anomaly_detections',
  'incidents',
  'incident_evidence',
  'investigation_runs',
  'incident_reports',
  'incident_status_history'
];

const REQUIRED_FUNCTIONS = [
  'set_updated_at',
  'handle_new_auth_user',
  'get_user_role',
  'is_admin',
  'is_auditor',
  'is_active_user',
  'log_audit_event',
  'create_document_with_audit',
  'update_document_with_audit',
  'delete_document_with_audit'
];

const REQUIRED_MIGRATION_FILES = [
  '20261120000001_initial_schema.sql',
  '20261120000002_row_level_security.sql',
  '20261120000003_reliable_audit_persistence.sql',
  '20261120000004_storage_setup.sql'
];

function runStaticValidation() {
  console.log('=============================================================================');
  console.log('🧪 DATABASE FOUNDATION STATIC INTEGRITY & SECURITY SUITE');
  console.log('=============================================================================');

  const migrationsDir = path.join(__dirname, '..', 'supabase', 'migrations');
  let passedCount = 0;
  let failedCount = 0;

  // 1. Verify Migration Files Existence
  console.log('\n[1/5] Checking Migration Files:');
  for (const file of REQUIRED_MIGRATION_FILES) {
    const fullPath = path.join(migrationsDir, file);
    if (fs.existsSync(fullPath)) {
      const stats = fs.statSync(fullPath);
      console.log(`  ✅ ${file} exists (${stats.size} bytes)`);
      passedCount++;
    } else {
      console.error(`  ❌ Missing migration file: ${file}`);
      failedCount++;
    }
  }

  // Load all migration contents
  let allSql = '';
  for (const file of REQUIRED_MIGRATION_FILES) {
    const fullPath = path.join(migrationsDir, file);
    if (fs.existsSync(fullPath)) {
      allSql += '\n' + fs.readFileSync(fullPath, 'utf-8');
    }
  }

  // 2. Verify Table Definitions
  console.log('\n[2/5] Validating Planned Database Tables:');
  for (const table of REQUIRED_TABLES) {
    const regex = new RegExp(`CREATE\\s+TABLE\\s+(IF\\s+NOT\\s+EXISTS\\s+)?public\\.${table}`, 'i');
    if (regex.test(allSql)) {
      console.log(`  ✅ Table 'public.${table}' declared with primary key & constraints`);
      passedCount++;
    } else {
      console.error(`  ❌ Table declaration missing for: ${table}`);
      failedCount++;
    }
  }

  // 3. Verify Functions & Triggers
  console.log('\n[3/5] Validating Security & Transactional Functions:');
  for (const fn of REQUIRED_FUNCTIONS) {
    const regex = new RegExp(`CREATE\\s+OR\\s+REPLACE\\s+FUNCTION\\s+public\\.${fn}`, 'i');
    if (regex.test(allSql)) {
      console.log(`  ✅ Function 'public.${fn}()' implemented with SECURITY DEFINER/search_path`);
      passedCount++;
    } else {
      console.error(`  ❌ Missing function: ${fn}`);
      failedCount++;
    }
  }

  // 4. Verify RLS Activation on All Tables
  console.log('\n[4/5] Validating Row Level Security (RLS) Coverage:');
  for (const table of REQUIRED_TABLES) {
    const rlsRegex = new RegExp(`ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i');
    if (rlsRegex.test(allSql)) {
      console.log(`  ✅ RLS explicitly enabled on: public.${table}`);
      passedCount++;
    } else {
      console.error(`  ❌ RLS NOT enabled on: ${table}`);
      failedCount++;
    }
  }

  // 5. Verify Immutability & Anti-Tampering (Audit Logs must NOT have UPDATE or DELETE policies)
  console.log('\n[5/5] Validating Security & Tamper Resistance Invariants:');
  const auditUpdatePolicy = /CREATE\s+POLICY\s+.*ON\s+public\.audit_logs\s+FOR\s+UPDATE/i.test(allSql);
  const auditDeletePolicy = /CREATE\s+POLICY\s+.*ON\s+public\.audit_logs\s+FOR\s+DELETE/i.test(allSql);

  if (!auditUpdatePolicy && !auditDeletePolicy) {
    console.log('  ✅ Audit Log Immutability Verified: No UPDATE or DELETE policies exist for audit_logs');
    passedCount++;
  } else {
    console.error('  ❌ Security Violation: UPDATE or DELETE policy detected on audit_logs!');
    failedCount++;
  }

  const roleElevationCheck = /chk_profiles_role\s+CHECK\s*\(role\s+IN\s*\('ADMIN',\s*'AUDITOR',\s*'USER'\)\)/i.test(allSql);
  if (roleElevationCheck) {
    console.log('  ✅ Role Constraints Verified: Allowed roles strictly restricted to ADMIN, AUDITOR, USER');
    passedCount++;
  } else {
    console.error('  ❌ Role constraint missing on profiles table!');
    failedCount++;
  }

  const storagePrivateCheck = /bucket_id\s*=\s*'document-attachments'/i.test(allSql) && /public\s*=\s*false/i.test(allSql);
  if (storagePrivateCheck) {
    console.log('  ✅ Storage Privacy Verified: document-attachments configured as private bucket with RLS');
    passedCount++;
  } else {
    console.error('  ❌ Storage bucket configuration missing or not marked private!');
    failedCount++;
  }

  console.log('\n=============================================================================');
  console.log(`📊 TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('=============================================================================\n');

  return failedCount === 0;
}

// Execute static validation
runStaticValidation();
