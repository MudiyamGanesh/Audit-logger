-- Transactional work discovery for Phase 4 ML ingestion.
-- Queue rows commit atomically with their immutable audit_logs source row.

CREATE TABLE IF NOT EXISTS public.ml_ingestion_queue (
  audit_event_id UUID PRIMARY KEY
    REFERENCES public.audit_logs(id) ON DELETE RESTRICT,
  event_timestamp TIMESTAMPTZ NOT NULL,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  processed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_ml_ingestion_queue_pending
  ON public.ml_ingestion_queue (event_timestamp, audit_event_id)
  WHERE processed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.ml_ingestion_window_leases (
  window_start TIMESTAMPTZ PRIMARY KEY,
  lease_token UUID NOT NULL,
  lease_expires_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE public.ml_ingestion_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ml_ingestion_window_leases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ml_ingestion_queue FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ml_ingestion_window_leases FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.ml_ingestion_queue TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ml_ingestion_window_leases TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_audit_log_for_ml()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.ml_ingestion_queue (audit_event_id, event_timestamp)
  VALUES (NEW.id, NEW.timestamp)
  ON CONFLICT (audit_event_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_audit_log_for_ml() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enqueue_audit_log_for_ml ON public.audit_logs;
CREATE TRIGGER trg_enqueue_audit_log_for_ml
  AFTER INSERT ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_audit_log_for_ml();

-- Cover records created before the trigger was installed. New inserts are queued
-- by the trigger in the same transaction as the corresponding audit row.
INSERT INTO public.ml_ingestion_queue (audit_event_id, event_timestamp)
SELECT id, timestamp
FROM public.audit_logs
ON CONFLICT (audit_event_id) DO NOTHING;

COMMENT ON TABLE public.ml_ingestion_queue IS
  'Transactional pending-work markers for ML ingestion; rows become visible atomically with immutable audit logs.';
COMMENT ON TABLE public.ml_ingestion_checkpoints IS
  'Legacy advisory timestamp checkpoint retained for compatibility; pending-event queue is authoritative for ingestion completeness.';

CREATE OR REPLACE FUNCTION public.claim_ml_ingestion_window(
  p_window_start TIMESTAMPTZ,
  p_lease_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_claimed UUID;
  v_role TEXT;
BEGIN
  v_role := COALESCE(
    auth.role(),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    current_setting('request.jwt.claim.role', true),
    ''
  );
  IF v_role <> 'service_role' THEN
    RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.ml_ingestion_window_leases AS current_lease (window_start, lease_token, lease_expires_at)
  VALUES (p_window_start, p_lease_token, clock_timestamp() + INTERVAL '10 minutes')
  ON CONFLICT (window_start) DO UPDATE
    SET lease_token = EXCLUDED.lease_token,
        lease_expires_at = EXCLUDED.lease_expires_at
    WHERE current_lease.lease_expires_at <= clock_timestamp()
  RETURNING lease_token INTO v_claimed;

  RETURN v_claimed = p_lease_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_ml_ingestion_window(
  p_window_start TIMESTAMPTZ,
  p_lease_token UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := COALESCE(
    auth.role(),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    current_setting('request.jwt.claim.role', true),
    ''
  );
  IF v_role <> 'service_role' THEN
    RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.ml_ingestion_window_leases
  WHERE window_start = p_window_start AND lease_token = p_lease_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_ml_ingestion_window(
  p_window_start TIMESTAMPTZ,
  p_lease_token UUID,
  p_event_ids UUID[],
  p_features JSONB,
  p_detections JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_current_token UUID;
  v_expires_at TIMESTAMPTZ;
  v_processed_count INTEGER;
  v_role TEXT;
BEGIN
  v_role := COALESCE(
    auth.role(),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    current_setting('request.jwt.claim.role', true),
    ''
  );
  IF v_role <> 'service_role' THEN
    RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
  END IF;

  SELECT lease_token, lease_expires_at
  INTO v_current_token, v_expires_at
  FROM public.ml_ingestion_window_leases
  WHERE window_start = p_window_start
  FOR UPDATE;

  IF v_current_token IS DISTINCT FROM p_lease_token OR v_expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'ML ingestion lease is missing, expired, or superseded' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.user_activity_features (
    idempotency_key, user_id, window_start, window_end,
    activity_counts, feature_vector, metadata, computed_at
  )
  SELECT f.idempotency_key,
         CASE WHEN f.user_id IS NOT NULL AND EXISTS (
           SELECT 1 FROM public.profiles AS profile WHERE profile.id = f.user_id
         ) THEN f.user_id ELSE NULL END,
         f.window_start, f.window_end,
         f.activity_counts, f.feature_vector, f.metadata, f.computed_at
  FROM jsonb_to_recordset(COALESCE(p_features, '[]'::jsonb)) AS f(
    idempotency_key TEXT,
    user_id UUID,
    window_start TIMESTAMPTZ,
    window_end TIMESTAMPTZ,
    activity_counts JSONB,
    feature_vector JSONB,
    metadata JSONB,
    computed_at TIMESTAMPTZ
  )
  ON CONFLICT (idempotency_key) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    window_start = EXCLUDED.window_start,
    window_end = EXCLUDED.window_end,
    activity_counts = EXCLUDED.activity_counts,
    feature_vector = EXCLUDED.feature_vector,
    metadata = EXCLUDED.metadata,
    computed_at = EXCLUDED.computed_at;

  DELETE FROM public.anomaly_detections AS existing
  WHERE existing.idempotency_key IN (
      SELECT f.idempotency_key
      FROM jsonb_to_recordset(COALESCE(p_features, '[]'::jsonb)) AS f(idempotency_key TEXT)
    )
    AND existing.status = 'DETECTED'
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_to_recordset(COALESCE(p_detections, '[]'::jsonb)) AS incoming(idempotency_key TEXT)
      WHERE incoming.idempotency_key = existing.idempotency_key
    );

  INSERT INTO public.anomaly_detections (
    idempotency_key, user_id, anomaly_score, severity, status,
    model_name, model_version, feature_snapshot, supporting_evidence,
    metadata, detected_at
  )
  SELECT
    incoming.idempotency_key,
    CASE WHEN incoming.user_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.profiles AS profile WHERE profile.id = incoming.user_id
    ) THEN incoming.user_id ELSE NULL END,
    incoming.anomaly_score,
    incoming.severity, COALESCE(incoming.status, 'DETECTED'),
    incoming.model_name, incoming.model_version, incoming.feature_snapshot,
    incoming.supporting_evidence, incoming.metadata, incoming.detected_at
  FROM jsonb_to_recordset(COALESCE(p_detections, '[]'::jsonb)) AS incoming(
    idempotency_key TEXT,
    user_id UUID,
    anomaly_score DOUBLE PRECISION,
    severity TEXT,
    status TEXT,
    model_name TEXT,
    model_version TEXT,
    feature_snapshot JSONB,
    supporting_evidence JSONB,
    metadata JSONB,
    detected_at TIMESTAMPTZ
  )
  ON CONFLICT (idempotency_key) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    anomaly_score = EXCLUDED.anomaly_score,
    severity = EXCLUDED.severity,
    model_name = EXCLUDED.model_name,
    model_version = EXCLUDED.model_version,
    feature_snapshot = EXCLUDED.feature_snapshot,
    supporting_evidence = EXCLUDED.supporting_evidence,
    metadata = EXCLUDED.metadata,
    detected_at = EXCLUDED.detected_at;

  UPDATE public.ml_ingestion_queue
  SET processed_at = clock_timestamp()
  WHERE audit_event_id = ANY(p_event_ids)
    AND event_timestamp >= p_window_start
    AND event_timestamp < p_window_start + INTERVAL '1 hour'
    AND processed_at IS NULL;
  GET DIAGNOSTICS v_processed_count = ROW_COUNT;

  DELETE FROM public.ml_ingestion_window_leases
  WHERE window_start = p_window_start AND lease_token = p_lease_token;

  RETURN v_processed_count;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_ml_ingestion_window(TIMESTAMPTZ, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_ml_ingestion_window(TIMESTAMPTZ, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_ml_ingestion_window(TIMESTAMPTZ, UUID, UUID[], JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ml_ingestion_window(TIMESTAMPTZ, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_ml_ingestion_window(TIMESTAMPTZ, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_ml_ingestion_window(TIMESTAMPTZ, UUID, UUID[], JSONB, JSONB) TO service_role;
