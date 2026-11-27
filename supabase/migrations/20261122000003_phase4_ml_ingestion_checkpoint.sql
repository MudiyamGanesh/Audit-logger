-- Phase 4 Stage 2: durable, idempotent ML ingestion state.
-- Adds deterministic per-user/hour keys to derived rows and a service-only cursor.
-- The immutable audit_logs table is intentionally not changed.

ALTER TABLE public.user_activity_features
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

ALTER TABLE public.anomaly_detections
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_activity_features_idempotency_key
  ON public.user_activity_features (idempotency_key);

CREATE UNIQUE INDEX IF NOT EXISTS uq_anomaly_detections_idempotency_key
  ON public.anomaly_detections (idempotency_key);

CREATE TABLE IF NOT EXISTS public.ml_ingestion_checkpoints (
  stream_name TEXT PRIMARY KEY,
  high_water_timestamp TIMESTAMPTZ NOT NULL,
  high_water_id UUID NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ml_ingestion_checkpoints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ml_ingestion_checkpoints FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.ml_ingestion_checkpoints TO service_role;

COMMENT ON COLUMN public.user_activity_features.idempotency_key IS
  'Deterministic key for one actor and closed audit time window; used by the Express ML ingestion pipeline.';
COMMENT ON COLUMN public.anomaly_detections.idempotency_key IS
  'Deterministic key matching the source feature window; prevents duplicate detections on retries.';
COMMENT ON TABLE public.ml_ingestion_checkpoints IS
  'Durable high-water cursor for manual, service-role-only audit-to-ML batch ingestion.';
