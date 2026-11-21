INSERT INTO supabase_migrations.schema_migrations (version, name, statements) VALUES
  ('20261120000001', 'initial_schema', ARRAY['20261120000001_initial_schema.sql']::text[]),
  ('20261120000002', 'row_level_security', ARRAY['20261120000002_row_level_security.sql']::text[]),
  ('20261120000003', 'reliable_audit_persistence', ARRAY['20261120000003_reliable_audit_persistence.sql']::text[]),
  ('20261120000004', 'storage_setup', ARRAY['20261120000004_storage_setup.sql']::text[])
ON CONFLICT (version) DO NOTHING;
