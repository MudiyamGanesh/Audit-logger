SELECT json_build_object(
    'tables', (
        SELECT json_agg(table_name ORDER BY table_name)
        FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ),
    'rls', (
        SELECT json_agg(json_build_object('table', tablename, 'rls_enabled', rowsecurity) ORDER BY tablename)
        FROM pg_tables 
        WHERE schemaname = 'public'
    ),
    'functions', (
        SELECT json_agg(json_build_object('name', routine_name, 'type', routine_type, 'security', security_type) ORDER BY routine_name)
        FROM information_schema.routines 
        WHERE routine_schema = 'public'
    ),
    'triggers', (
        SELECT json_agg(json_build_object('table', event_object_table, 'trigger', trigger_name, 'event', event_manipulation) ORDER BY event_object_table, trigger_name)
        FROM information_schema.triggers 
        WHERE trigger_schema = 'public'
    ),
    'enums', (
        SELECT json_agg(json_build_object('enum', t.typname, 'values', labels.vals) ORDER BY t.typname)
        FROM pg_type t 
        JOIN pg_namespace n ON n.oid = t.typnamespace 
        JOIN LATERAL (
            SELECT string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder) AS vals
            FROM pg_enum e 
            WHERE e.enumtypid = t.oid
        ) labels ON true
        WHERE n.nspname = 'public'
    ),
    'policies_count', (
        SELECT json_agg(json_build_object('table', p.tablename, 'policies', p.cnt) ORDER BY p.tablename)
        FROM (
            SELECT tablename, count(*) AS cnt 
            FROM pg_policies 
            WHERE schemaname = 'public' 
            GROUP BY tablename
        ) p
    ),
    'storage_bucket', (
        SELECT json_agg(json_build_object('id', id, 'name', name, 'public', public, 'size_limit', file_size_limit, 'allowed_types', allowed_mime_types))
        FROM storage.buckets 
        WHERE id = 'document-attachments'
    ),
    'storage_policies', (
        SELECT json_agg(json_build_object('policy', policyname, 'cmd', cmd) ORDER BY policyname)
        FROM pg_policies 
        WHERE schemaname = 'storage' AND tablename = 'objects'
    ),
    'migrations', (
        SELECT json_agg(json_build_object('version', version, 'name', name) ORDER BY version)
        FROM supabase_migrations.schema_migrations
    )
) AS verification_report;
