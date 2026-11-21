DO $$
DECLARE
  v_test_failed boolean := false;
  v_doc jsonb;
  v_log_count int;
BEGIN
  -- Test 1: Authenticated user calling log_audit_event directly must fail with permission denied
  BEGIN
    SET LOCAL ROLE authenticated;
    PERFORM public.log_audit_event(
      p_action => 'TEST_DIRECT_CALL',
      p_entity_type => 'test',
      p_entity_id => '1'
    );
    v_test_failed := true;
  EXCEPTION WHEN insufficient_privilege THEN
    -- Expected: permission denied for function log_audit_event
    RESET ROLE;
  WHEN OTHERS THEN
    RESET ROLE;
    IF SQLERRM LIKE '%permission denied for function log_audit_event%' THEN
      -- Expected
    ELSE
      RAISE;
    END IF;
  END;

  IF v_test_failed THEN
    RESET ROLE;
    RAISE EXCEPTION 'SECURITY_VIOLATION: Authenticated user was able to directly call log_audit_event!';
  END IF;

  RAISE NOTICE 'TEST_1_PASSED: Direct execution of log_audit_event by authenticated user successfully BLOCKED';
END;
$$;
