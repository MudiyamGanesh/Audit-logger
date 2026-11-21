SELECT 
    'legacy_users' AS tbl, COUNT(*) AS cnt FROM migration_staging.legacy_users
UNION ALL
SELECT 
    'legacy_documents' AS tbl, COUNT(*) AS cnt FROM migration_staging.legacy_documents
UNION ALL
SELECT 
    'legacy_audit_logs' AS tbl, COUNT(*) AS cnt FROM migration_staging.legacy_audit_logs
UNION ALL
SELECT 
    'id_mapping' AS tbl, COUNT(*) AS cnt FROM migration_staging.id_mapping;
