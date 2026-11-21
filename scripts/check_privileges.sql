SELECT json_build_object(
  'log_audit_event_authenticated', has_function_privilege('authenticated', 'public.log_audit_event(text,text,text,jsonb,jsonb,jsonb,text,text,text,uuid)', 'EXECUTE'),
  'log_audit_event_anon', has_function_privilege('anon', 'public.log_audit_event(text,text,text,jsonb,jsonb,jsonb,text,text,text,uuid)', 'EXECUTE'),
  'log_audit_event_service_role', has_function_privilege('service_role', 'public.log_audit_event(text,text,text,jsonb,jsonb,jsonb,text,text,text,uuid)', 'EXECUTE'),
  'create_document_authenticated', has_function_privilege('authenticated', 'public.create_document_with_audit(text,text,text,jsonb,text,text,text)', 'EXECUTE'),
  'update_document_authenticated', has_function_privilege('authenticated', 'public.update_document_with_audit(uuid,text,text,text,text,jsonb,text,text,text)', 'EXECUTE'),
  'delete_document_authenticated', has_function_privilege('authenticated', 'public.delete_document_with_audit(uuid,boolean,text,text,text)', 'EXECUTE'),
  'is_admin_authenticated', has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE'),
  'is_auditor_authenticated', has_function_privilege('authenticated', 'public.is_auditor()', 'EXECUTE'),
  'is_active_user_authenticated', has_function_privilege('authenticated', 'public.is_active_user()', 'EXECUTE'),
  'get_user_role_authenticated', has_function_privilege('authenticated', 'public.get_user_role()', 'EXECUTE')
) AS privilege_checks;
