SELECT 
    tablename, 
    policyname, 
    qual, 
    with_check 
FROM pg_policies 
WHERE schemaname = 'public' AND policyname IN ('profiles_select_policy', 'documents_select_policy', 'audit_logs_insert_policy');
