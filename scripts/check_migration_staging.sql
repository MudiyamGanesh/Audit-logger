SELECT 
    table_schema, 
    table_name 
FROM information_schema.tables 
WHERE table_schema = 'migration_staging';

SELECT 
    routine_name, 
    pg_get_functiondef(p.oid) AS definition
FROM information_schema.routines r
JOIN pg_proc p ON p.proname = r.routine_name
JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = r.routine_schema
WHERE r.routine_schema = 'migration_staging';
