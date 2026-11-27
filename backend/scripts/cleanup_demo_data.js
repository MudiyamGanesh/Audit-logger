/**
 * Demo Data Cleanup Utility
 * 
 * Safely removes all demonstration documents, versions, attachments, and provides
 * instructions to purge demo audit logs when original/real-time data arrives.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { getServiceRoleClient } = require('../src/config/supabase');

async function runCleanup() {
  console.log('================================================================');
  console.log('Enterprise Audit Logger - Demo Data Cleanup');
  console.log('Purging records tagged with metadata: { is_demo: true }');
  console.log('================================================================\n');

  const client = getServiceRoleClient();

  // 1. Delete Demo Attachments
  console.log('Step 1: Removing demo document attachments...');
  const { error: attErr } = await client
    .from('document_attachments')
    .delete()
    .eq('metadata->>is_demo', 'true');
  if (attErr) console.warn('Attachments notice:', attErr.message);
  else console.log('  [✓] Demo document attachments purged.');

  // 2. Delete Demo Versions
  console.log('Step 2: Removing demo document versions...');
  const { error: verErr } = await client
    .from('document_versions')
    .delete()
    .eq('metadata->>is_demo', 'true');
  if (verErr) console.warn('Versions notice:', verErr.message);
  else console.log('  [✓] Demo document versions purged.');

  // 3. Delete Demo Documents
  console.log('Step 3: Removing demo documents...');
  const { error: docErr } = await client
    .from('documents')
    .delete()
    .eq('metadata->>is_demo', 'true');
  if (docErr) console.warn('Documents notice:', docErr.message);
  else console.log('  [✓] Demo documents purged.');

  console.log('\n================================================================');
  console.log('AUDIT LOG IMMUTABILITY NOTICE:');
  console.log('================================================================');
  console.log('By SOC 2 / ISO 27001 regulatory design, public.audit_logs has an');
  console.log('immutability trigger ("trg_audit_logs_immutable") that prevents');
  console.log('accidental DELETE commands via standard client API calls.');
  console.log('');
  console.log('To purge demo audit logs when ready, execute this in Supabase SQL editor:');
  console.log('');
  console.log('  ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;');
  console.log("  DELETE FROM public.audit_logs WHERE metadata->>'is_demo' = 'true';");
  console.log('  ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;');
  console.log('================================================================\n');
}

runCleanup().catch(console.error);
