SELECT json_build_object(
  'routines', (
    SELECT json_agg(json_build_object(
      'routine_name', routine_name,
      'routine_type', routine_type,
      'security_type', security_type,
      'grants', (
        SELECT json_agg(json_build_object('grantee', grantee, 'privilege', privilege_type))
        FROM information_schema.routine_privileges rp
        WHERE rp.routine_schema = 'public' AND rp.routine_name = r.routine_name
      )
    ) ORDER BY routine_name)
    FROM information_schema.routines r
    WHERE routine_schema = 'public' AND routine_name IN (
      'create_document_with_audit', 'update_document_with_audit', 'delete_document_with_audit',
      'log_audit_event', 'get_user_role', 'is_active_user', 'is_admin', 'is_auditor'
    )
  ),
  'policies_referencing_helpers', (
    SELECT json_agg(json_build_object(
      'table', tablename,
      'policy', policyname,
      'uses_is_admin', (qual LIKE '%is_admin%' OR with_check LIKE '%is_admin%'),
      'uses_is_auditor', (qual LIKE '%is_auditor%' OR with_check LIKE '%is_auditor%'),
      'uses_is_active_user', (qual LIKE '%is_active_user%' OR with_check LIKE '%is_active_user%'),
      'uses_get_user_role', (qual LIKE '%get_user_role%' OR with_check LIKE '%get_user_role%')
    ))
    FROM pg_policies
    WHERE schemaname = 'public' AND (
      qual LIKE '%is_admin%' OR with_check LIKE '%is_admin%' OR
      qual LIKE '%is_auditor%' OR with_check LIKE '%is_auditor%' OR
      qual LIKE '%is_active_user%' OR with_check LIKE '%is_active_user%' OR
      qual LIKE '%get_user_role%' OR with_check LIKE '%get_user_role%'
    )
  )
) AS inspection;
