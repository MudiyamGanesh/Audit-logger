SELECT json_build_object(
    'migration_staging_exists', (
        SELECT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'migration_staging')
    ),
    'migration_staging_routines', (
        SELECT json_agg(routine_name)
        FROM information_schema.routines 
        WHERE routine_schema = 'migration_staging'
    ),
    'handle_new_user_def', (
        SELECT pg_get_functiondef(p.oid)
        FROM pg_proc p 
        JOIN pg_namespace n ON n.oid = p.pronamespace 
        WHERE n.nspname = 'public' AND p.proname = 'handle_new_user'
    ),
    'handle_new_auth_user_def', (
        SELECT pg_get_functiondef(p.oid)
        FROM pg_proc p 
        JOIN pg_namespace n ON n.oid = p.pronamespace 
        WHERE n.nspname = 'public' AND p.proname = 'handle_new_auth_user'
    ),
    'triggers_using_handle_new', (
        SELECT json_agg(json_build_object('table', event_object_table, 'trigger', trigger_name, 'action', action_statement))
        FROM information_schema.triggers 
        WHERE action_statement LIKE '%handle_new%'
    ),
    'foreign_keys_to_index', (
        SELECT json_agg(json_build_object('table', tc.table_name, 'constraint', tc.constraint_name, 'column', kcu.column_name))
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
        AND kcu.column_name IN ('uploader_id', 'author_id', 'deleted_by', 'created_by', 'investigation_run_id', 'changed_by', 'supabase_user_id')
    )
) AS inspection;
