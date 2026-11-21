DO $$
DECLARE
  v_test_uid uuid := '99999999-9999-9999-9999-999999999999'::uuid;
  v_doc jsonb;
  v_doc_id uuid;
  v_audit_count int;
BEGIN
  -- Setup temporary test profile
  INSERT INTO public.profiles (id, email, display_name, role, status)
  VALUES (v_test_uid, 'test_user_phase12@example.com', 'Phase 1.2 Test User', 'USER', 'ACTIVE');

  -- Simulate authenticated user session
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_test_uid, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  -- Execute transactional mutation RPC
  v_doc := public.create_document_with_audit(
    p_title => 'Phase 1.2 Permission Test Document',
    p_content => 'Testing that create_document_with_audit successfully invokes log_audit_event internally',
    p_status => 'DRAFT'
  );

  v_doc_id := (v_doc->>'id')::uuid;
  RESET ROLE;

  -- Verify audit log was recorded
  SELECT count(*) INTO v_audit_count
  FROM public.audit_logs
  WHERE entity_type = 'documents' AND entity_id = v_doc_id::text;

  IF v_audit_count = 0 THEN
    RAISE EXCEPTION 'TEST_FAILED: No audit log was recorded by create_document_with_audit!';
  END IF;

  -- Clean up test records completely to preserve zero mock records invariant
  DELETE FROM public.document_versions WHERE document_id = v_doc_id;
  -- Note: audit_logs is protected by trg_audit_logs_immutable, so we temporarily disable trigger for test cleanup
  ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
  DELETE FROM public.audit_logs WHERE entity_type = 'documents' AND entity_id = v_doc_id::text;
  ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;

  DELETE FROM public.documents WHERE id = v_doc_id;
  DELETE FROM public.profiles WHERE id = v_test_uid;

  RAISE NOTICE 'SUCCESS: create_document_with_audit executed log_audit_event internally and cleanly cleaned up test records.';
END;
$$;
