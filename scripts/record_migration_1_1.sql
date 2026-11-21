INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES ('20261121000001', 'security_performance_hardening', ARRAY['20261121000001_security_performance_hardening.sql'])
ON CONFLICT (version) DO NOTHING;

SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
