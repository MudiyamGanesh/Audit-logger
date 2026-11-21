/**
 * Remote migration runner via Supabase Management API
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');

const PROJECT_REF = 'uaelvqspfadmivpsmgca';

// Read access token from ~/.supabase/access-token or env
function getAccessToken() {
  if (process.env.SUPABASE_ACCESS_TOKEN) {
    return process.env.SUPABASE_ACCESS_TOKEN.trim();
  }
  const tokenFile = path.join(os.homedir(), '.supabase', 'access-token');
  if (fs.existsSync(tokenFile)) {
    return fs.readFileSync(tokenFile, 'utf-8').trim();
  }
  throw new Error('Supabase access token not found');
}

function executeQuery(token, sql) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ query: sql });
    const options = {
      hostname: 'api.supabase.com',
      port: 443,
      path: `/v1/projects/${PROJECT_REF}/database/query`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve(data);
          }
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.write(payload);
    req.end();
  });
}

async function run() {
  const token = getAccessToken();
  console.log(`📡 Connected to Supabase Management API for project: ${PROJECT_REF}`);

  const migrations = [
    '20261120000001_initial_schema.sql',
    '20261120000002_row_level_security.sql',
    '20261120000003_reliable_audit_persistence.sql',
    '20261120000004_storage_setup.sql'
  ];

  for (const filename of migrations) {
    const version = filename.split('_')[0];
    const name = filename.replace('.sql', '').substring(version.length + 1);
    const filePath = path.join(__dirname, '..', 'supabase', 'migrations', filename);
    const sql = fs.readFileSync(filePath, 'utf-8');

    console.log(`\n🚀 Applying migration: ${filename}...`);
    try {
      await executeQuery(token, sql);
      
      // Record migration in schema_migrations
      const recordSql = `INSERT INTO supabase_migrations.schema_migrations (version, name, statements) VALUES ('${version}', '${name}', ARRAY[${JSON.stringify(filename)}]::text[]) ON CONFLICT (version) DO NOTHING;`;
      await executeQuery(token, recordSql);

      console.log(`✅ Successfully applied and recorded: ${filename}`);
    } catch (err) {
      console.error(`❌ Migration failed on ${filename}:`, err.message);
      process.exit(1);
    }
  }

  console.log('\n🎉 ALL 4 PHASE 1 MIGRATIONS APPLIED SUCCESSFULLY!');
}

run();
