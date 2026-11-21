SELECT json_build_object(
    'handle_new_user_exists', (
        SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'handle_new_user')
    ),
    'migration_staging_exists', (
        SELECT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'migration_staging')
    ),
    'function_search_paths', (
        SELECT json_agg(json_build_object('name', p.proname, 'config', p.proconfig))
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname IN (
            'set_updated_at', 'enforce_audit_immutability', 'prevent_profile_role_self_escalation',
            'handle_new_auth_user', 'log_audit_event', 'create_document_with_audit',
            'update_document_with_audit', 'delete_document_with_audit'
        )
    ),
    'new_fk_indexes', (
        SELECT json_agg(indexname ORDER BY indexname)
        FROM pg_indexes
        WHERE schemaname = 'public' AND indexname IN (
            'idx_doc_attachments_uploader_id',
            'idx_doc_versions_author_id',
            'idx_documents_deleted_by',
            'idx_incident_reports_created_by',
            'idx_incident_reports_investigation_run_id',
            'idx_incident_status_hist_changed_by',
            'idx_legacy_user_map_supabase_user_id'
        )
    ),
    'anon_function_grants', (
        SELECT json_agg(json_build_object('routine', routine_name, 'grantee', grantee, 'privilege', privilege_type))
        FROM information_schema.routine_privileges
        WHERE routine_schema = 'public' AND grantee IN ('anon', 'PUBLIC')
        AND routine_name IN (
            'create_document_with_audit', 'update_document_with_audit', 'delete_document_with_audit',
            'log_audit_event', 'handle_new_auth_user', 'prevent_profile_role_self_escalation',
            'enforce_audit_immutability', 'set_updated_at', 'is_admin', 'is_auditor', 'is_active_user'
        )
    ),
    'multiple_permissive_policies_remaining', (
        SELECT json_agg(json_build_object('table', tablename, 'cmd', cmd, 'roles', roles, 'count', cnt))
        FROM (
            SELECT tablename, cmd, roles, count(*) AS cnt
            FROM pg_policies
            WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
            GROUP BY tablename, cmd, roles
            HAVING count(*) > 1
        ) sub
    ),
    'total_policies_public', (
        SELECT count(*) FROM pg_policies WHERE schemaname = 'public'
    )
) AS verification;
