-- =============================================================================
-- Migration: 20261124000001_notifications_table.sql
-- Description: Authoritative Notification Persistence Table and RLS Policies
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_role TEXT NULL CHECK (target_role IN ('ADMIN', 'AUDITOR', 'USER')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO')),
  category TEXT NOT NULL CHECK (category IN ('CRITICAL_SECURITY', 'INVESTIGATION', 'INCIDENT_MANAGEMENT', 'SYSTEM')),
  action_path TEXT NULL,
  resource_type TEXT NULL,
  resource_id TEXT NULL,
  dedup_key TEXT UNIQUE NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_id);
CREATE INDEX IF NOT EXISTS idx_notifications_target_role ON public.notifications(target_role);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_dedup_key ON public.notifications(dedup_key);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications(recipient_id, is_read) WHERE is_read = false;

-- Enable Row Level Security
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Service role has full access
CREATE POLICY "Service role full access on notifications"
  ON public.notifications
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read notifications targeted to them or their role
CREATE POLICY "Users can read own or role-targeted notifications"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (
    recipient_id = auth.uid()
    OR (
      recipient_id IS NULL
      AND (
        target_role IS NULL
        OR target_role = (SELECT role FROM public.profiles WHERE id = auth.uid())
        OR (target_role = 'AUDITOR' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN')
      )
    )
  );

-- Authenticated users can mark their own notifications as read
CREATE POLICY "Users can update own notification read state"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (
    recipient_id = auth.uid()
    OR (
      recipient_id IS NULL
      AND (
        target_role IS NULL
        OR target_role = (SELECT role FROM public.profiles WHERE id = auth.uid())
        OR (target_role = 'AUDITOR' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'ADMIN')
      )
    )
  )
  WITH CHECK (
    recipient_id = auth.uid()
    OR recipient_id IS NULL
  );
