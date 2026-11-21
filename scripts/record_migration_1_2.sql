INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES ('20261121000002', 'restrict_audit_rpc_and_hardening', ARRAY['20261121000002_restrict_audit_rpc_and_hardening.sql'])
ON CONFLICT (version) DO NOTHING;

SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
