-- =============================================================================
-- Durood Shareef Mission (درود شریف مشن)
-- Migration 00001: Core Schema, Immutable Ledger, RLS Policies & RPC Engine
-- =============================================================================

-- Enable pgcrypto for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Helper: Updated timestamp trigger
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Administrators Table (authoritative source of admin privilege)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.administrators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin')),
  is_active boolean NOT NULL DEFAULT true,
  display_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_administrators_updated_at ON public.administrators;
CREATE TRIGGER trg_administrators_updated_at
  BEFORE UPDATE ON public.administrators
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper function to check active admin safely (never trusts client metadata)
CREATE OR REPLACE FUNCTION public.is_active_admin(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.administrators a
    WHERE a.user_id = p_user_id
      AND a.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_admin(uuid) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Member Profiles Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 60),
  recovery_code_hash text NOT NULL UNIQUE,
  recovery_code_hint text NOT NULL,
  device_fingerprint_hash text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  suspended_reason text,
  suspended_at timestamptz,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);
CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON public.profiles(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_device_fp ON public.profiles(device_fingerprint_hash)
  WHERE device_fingerprint_hash IS NOT NULL;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Missions Table (collective target & Durood Shareef text)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  durood_text_ar text NOT NULL CHECK (char_length(btrim(durood_text_ar)) BETWEEN 5 AND 4000),
  target_count bigint NOT NULL CHECK (target_count > 0 AND target_count <= 9000000000000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  is_current boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Ensure at most one mission is marked is_current = true
CREATE UNIQUE INDEX IF NOT EXISTS idx_missions_single_current
  ON public.missions(is_current)
  WHERE is_current = true;

DROP TRIGGER IF EXISTS trg_missions_updated_at ON public.missions;
CREATE TRIGGER trg_missions_updated_at
  BEFORE UPDATE ON public.missions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Recitation Entries Table (Immutable Append-Only Accounting Ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recitation_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_submission_id uuid NOT NULL UNIQUE,
  member_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  mission_id uuid NOT NULL REFERENCES public.missions(id) ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity <> 0 AND abs(quantity) <= 10000000),
  entry_type text NOT NULL DEFAULT 'submission'
    CHECK (entry_type IN ('submission', 'reversal', 'adjustment')),
  reversed_entry_id uuid UNIQUE REFERENCES public.recitation_entries(id) ON DELETE RESTRICT,
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'reversed')),
  client_submitted_at timestamptz NOT NULL,
  server_created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT chk_recitation_entry_shape CHECK (
    (entry_type = 'submission' AND quantity > 0 AND reversed_entry_id IS NULL)
    OR (entry_type = 'reversal' AND quantity < 0 AND reversed_entry_id IS NOT NULL)
    OR (entry_type = 'adjustment' AND quantity <> 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_recitation_mission_created
  ON public.recitation_entries(mission_id, server_created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recitation_member_created
  ON public.recitation_entries(member_id, server_created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recitation_mission_member
  ON public.recitation_entries(mission_id, member_id);
CREATE INDEX IF NOT EXISTS idx_recitation_mission_type_status
  ON public.recitation_entries(mission_id, entry_type, status);

-- Prevent DELETE and immutable field mutations on recitation_entries
CREATE OR REPLACE FUNCTION public.protect_recitation_entries()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Recitation ledger entries cannot be deleted; use a reversal entry.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id
      OR NEW.client_submission_id <> OLD.client_submission_id
      OR NEW.member_id <> OLD.member_id
      OR NEW.mission_id <> OLD.mission_id
      OR NEW.quantity <> OLD.quantity
      OR NEW.entry_type <> OLD.entry_type
      OR NEW.reversed_entry_id IS DISTINCT FROM OLD.reversed_entry_id
      OR NEW.client_submitted_at <> OLD.client_submitted_at
      OR NEW.server_created_at <> OLD.server_created_at
      OR NEW.created_by <> OLD.created_by
    THEN
      RAISE EXCEPTION 'Immutable recitation ledger fields cannot be modified.'
        USING ERRCODE = '42501';
    END IF;

    -- Only allowed status transition is accepted -> reversed
    IF OLD.status = 'reversed' AND NEW.status <> 'reversed' THEN
      RAISE EXCEPTION 'Reversed entries cannot be reverted to accepted.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_recitation_entries ON public.recitation_entries;
CREATE TRIGGER trg_protect_recitation_entries
  BEFORE UPDATE OR DELETE ON public.recitation_entries
  FOR EACH ROW EXECUTE FUNCTION public.protect_recitation_entries();

-- -----------------------------------------------------------------------------
-- 6. Correction Requests Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.correction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entry_id uuid NOT NULL REFERENCES public.recitation_entries(id) ON DELETE RESTRICT,
  request_type text NOT NULL CHECK (request_type IN ('reverse', 'adjust')),
  requested_quantity bigint CHECK (
    (request_type = 'reverse' AND requested_quantity IS NULL)
    OR (request_type = 'adjust' AND requested_quantity IS NOT NULL AND requested_quantity > 0 AND requested_quantity <= 10000000)
  ),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note text CHECK (admin_note IS NULL OR char_length(admin_note) <= 500),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  reversal_entry_id uuid REFERENCES public.recitation_entries(id) ON DELETE RESTRICT,
  adjustment_entry_id uuid REFERENCES public.recitation_entries(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_corrections_status_created
  ON public.correction_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_corrections_member
  ON public.correction_requests(member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_corrections_entry
  ON public.correction_requests(entry_id);

-- Only one pending correction request per entry at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_corrections_one_pending_per_entry
  ON public.correction_requests(entry_id)
  WHERE status = 'pending';

DROP TRIGGER IF EXISTS trg_correction_requests_updated_at ON public.correction_requests;
CREATE TRIGGER trg_correction_requests_updated_at
  BEFORE UPDATE ON public.correction_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. Audit Logs Table (Immutable Append-Only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('admin', 'member', 'system')),
  action text NOT NULL CHECK (char_length(action) BETWEEN 2 AND 100),
  entity_type text NOT NULL CHECK (char_length(entity_type) BETWEEN 2 AND 60),
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);

CREATE OR REPLACE FUNCTION public.protect_audit_logs()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable and cannot be modified or deleted.'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_audit_logs ON public.audit_logs;
CREATE TRIGGER trg_protect_audit_logs
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.protect_audit_logs();

-- -----------------------------------------------------------------------------
-- 8. Rate Limits Table (Durable PostgreSQL Rate Limiter for Vercel Serverless)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start ON public.rate_limits(window_start);

-- -----------------------------------------------------------------------------
-- 9. Row Level Security (RLS) on ALL tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.administrators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recitation_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.correction_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Administrators policies
DROP POLICY IF EXISTS "admins_select_own" ON public.administrators;
CREATE POLICY "admins_select_own" ON public.administrators
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND is_active = true);

-- Profiles policies (strict privacy: member sees ONLY own profile)
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (select auth.uid()) OR public.is_active_admin((select auth.uid())));

-- Missions policies (public read of mission config; admin-only write)
DROP POLICY IF EXISTS "missions_select_public" ON public.missions;
CREATE POLICY "missions_select_public" ON public.missions
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "missions_insert_admin" ON public.missions;
CREATE POLICY "missions_insert_admin" ON public.missions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_admin((select auth.uid())));

DROP POLICY IF EXISTS "missions_update_admin" ON public.missions;
CREATE POLICY "missions_update_admin" ON public.missions
  FOR UPDATE TO authenticated
  USING (public.is_active_admin((select auth.uid())))
  WITH CHECK (public.is_active_admin((select auth.uid())));

-- Recitation entries policies (strict privacy: member sees ONLY own entries)
-- Direct INSERT/UPDATE/DELETE blocked for clients; submissions go through submit_recitation RPC
DROP POLICY IF EXISTS "recitation_select_own_or_admin" ON public.recitation_entries;
CREATE POLICY "recitation_select_own_or_admin" ON public.recitation_entries
  FOR SELECT TO authenticated
  USING (member_id = (select auth.uid()) OR public.is_active_admin((select auth.uid())));

-- Correction requests policies
DROP POLICY IF EXISTS "corrections_select_own_or_admin" ON public.correction_requests;
CREATE POLICY "corrections_select_own_or_admin" ON public.correction_requests
  FOR SELECT TO authenticated
  USING (member_id = (select auth.uid()) OR public.is_active_admin((select auth.uid())));

DROP POLICY IF EXISTS "corrections_insert_own" ON public.correction_requests;
CREATE POLICY "corrections_insert_own" ON public.correction_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    member_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.recitation_entries e
      WHERE e.id = entry_id
        AND e.member_id = (select auth.uid())
        AND e.entry_type = 'submission'
        AND e.status = 'accepted'
    )
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND p.status = 'active'
    )
  );

DROP POLICY IF EXISTS "corrections_update_admin" ON public.correction_requests;
CREATE POLICY "corrections_update_admin" ON public.correction_requests
  FOR UPDATE TO authenticated
  USING (public.is_active_admin((select auth.uid())))
  WITH CHECK (public.is_active_admin((select auth.uid())));

-- Audit logs policies (admin read-only)
DROP POLICY IF EXISTS "audit_logs_select_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_select_admin" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_active_admin((select auth.uid())));

-- Note: rate_limits has RLS enabled with NO policies -> strictly inaccessible to anon/authenticated

-- Revoke broad table write privileges from anon/authenticated for defense in depth
REVOKE INSERT, UPDATE, DELETE ON public.administrators FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.recitation_entries FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;
REVOKE ALL ON public.rate_limits FROM anon, authenticated;
REVOKE DELETE ON public.missions FROM anon, authenticated;
REVOKE DELETE ON public.correction_requests FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 10. Transactional Counting & Privacy-Safe Aggregate RPC Functions
-- -----------------------------------------------------------------------------

-- 10a. Public Aggregate Endpoint (ZERO personal data exposed)
CREATE OR REPLACE FUNCTION public.get_public_mission_aggregate(p_mission_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mission public.missions%ROWTYPE;
  v_total numeric := 0;
  v_remaining numeric := 0;
  v_over_completed numeric := 0;
  v_percent numeric := 0;
BEGIN
  IF p_mission_id IS NOT NULL THEN
    SELECT * INTO v_mission FROM public.missions WHERE id = p_mission_id LIMIT 1;
  ELSE
    SELECT * INTO v_mission FROM public.missions WHERE is_current = true ORDER BY updated_at DESC LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(SUM(quantity), 0)
    INTO v_total
    FROM public.recitation_entries
   WHERE mission_id = v_mission.id;

  IF v_total < 0 THEN
    v_total := 0;
  END IF;

  v_remaining := GREATEST(v_mission.target_count - v_total, 0);
  v_over_completed := GREATEST(v_total - v_mission.target_count, 0);

  IF v_mission.target_count > 0 THEN
    v_percent := ROUND((v_total * 100.0) / v_mission.target_count, 2);
  END IF;

  RETURN jsonb_build_object(
    'mission_id', v_mission.id,
    'slug', v_mission.slug,
    'title', v_mission.title,
    'description', v_mission.description,
    'durood_text_ar', v_mission.durood_text_ar,
    'target_count', v_mission.target_count::text,
    'status', v_mission.status,
    'total_completed', v_total::bigint::text,
    'remaining_count', v_remaining::bigint::text,
    'over_completed_by', v_over_completed::bigint::text,
    'progress_percent', LEAST(v_percent, 100),
    'actual_progress_percent', v_percent,
    'updated_at', v_mission.updated_at,
    'server_time', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_mission_aggregate(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_mission_aggregate(uuid) TO anon, authenticated, service_role;

-- 10b. Member Dashboard Summary (aggregate + ONLY caller's own total)
CREATE OR REPLACE FUNCTION public.get_member_dashboard_summary(p_mission_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_aggregate jsonb;
  v_mission_id uuid;
  v_personal_total numeric := 0;
  v_pending_corrections integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member profile not found' USING ERRCODE = 'P0002';
  END IF;

  v_aggregate := public.get_public_mission_aggregate(p_mission_id);
  IF v_aggregate IS NULL THEN
    RAISE EXCEPTION 'No active mission configured' USING ERRCODE = 'P0002';
  END IF;

  v_mission_id := (v_aggregate->>'mission_id')::uuid;

  SELECT COALESCE(SUM(quantity), 0)
    INTO v_personal_total
    FROM public.recitation_entries
   WHERE mission_id = v_mission_id
     AND member_id = v_uid;

  SELECT COUNT(*)::integer
    INTO v_pending_corrections
    FROM public.correction_requests
   WHERE member_id = v_uid
     AND status = 'pending';

  RETURN jsonb_build_object(
    'member', jsonb_build_object(
      'id', v_profile.id,
      'display_name', v_profile.display_name,
      'recovery_code_hint', v_profile.recovery_code_hint,
      'status', v_profile.status,
      'created_at', v_profile.created_at
    ),
    'aggregate', v_aggregate,
    'personal_total', GREATEST(v_personal_total, 0)::bigint::text,
    'pending_corrections', v_pending_corrections,
    'server_time', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_member_dashboard_summary(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_member_dashboard_summary(uuid) TO authenticated, service_role;

-- 10c. Atomic, Idempotent Recitation Submission RPC
CREATE OR REPLACE FUNCTION public.submit_recitation(
  p_client_submission_id uuid,
  p_mission_id uuid,
  p_quantity bigint,
  p_client_submitted_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_mission public.missions%ROWTYPE;
  v_existing public.recitation_entries%ROWTYPE;
  v_inserted public.recitation_entries%ROWTYPE;
  v_duplicate boolean := false;
  v_aggregate jsonb;
  v_personal_total numeric := 0;
  v_safe_client_ts timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF p_client_submission_id IS NULL THEN
    RAISE EXCEPTION 'Submission UUID is required' USING ERRCODE = '22023';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 10000000 THEN
    RAISE EXCEPTION 'Quantity must be a positive whole integer between 1 and 10000000' USING ERRCODE = '22023';
  END IF;

  -- Check if this submission UUID already exists (idempotency FIRST so retries after mission pause still acknowledge!)
  SELECT * INTO v_existing
    FROM public.recitation_entries
   WHERE client_submission_id = p_client_submission_id;

  IF FOUND THEN
    IF v_existing.member_id <> v_uid THEN
      RAISE EXCEPTION 'Forbidden submission identifier' USING ERRCODE = '42501';
    END IF;
    v_duplicate := true;
    v_inserted := v_existing;
  ELSE
    -- Validate member profile is active
    SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Member profile not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_profile.status <> 'active' THEN
      RAISE EXCEPTION 'Member account is suspended' USING ERRCODE = '42501';
    END IF;

    -- Validate mission exists and is active
    SELECT * INTO v_mission FROM public.missions WHERE id = p_mission_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Mission not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_mission.status <> 'active' THEN
      RAISE EXCEPTION 'Mission is currently not accepting submissions' USING ERRCODE = 'P0001';
    END IF;

    -- Clamp clearly corrupted future client timestamps safely while preserving real past offline timestamps
    v_safe_client_ts := COALESCE(p_client_submitted_at, now());
    IF v_safe_client_ts > now() + interval '10 minutes' THEN
      v_safe_client_ts := now();
    END IF;

    -- Atomic idempotent insert handling concurrent identical UUIDs
    INSERT INTO public.recitation_entries (
      client_submission_id,
      member_id,
      mission_id,
      quantity,
      entry_type,
      status,
      client_submitted_at,
      server_created_at,
      created_by
    )
    VALUES (
      p_client_submission_id,
      v_uid,
      p_mission_id,
      p_quantity,
      'submission',
      'accepted',
      v_safe_client_ts,
      now(),
      v_uid
    )
    ON CONFLICT (client_submission_id) DO NOTHING
    RETURNING * INTO v_inserted;

    IF NOT FOUND THEN
      -- Concurrent transaction won the race on the same client_submission_id
      SELECT * INTO v_existing
        FROM public.recitation_entries
       WHERE client_submission_id = p_client_submission_id;

      IF NOT FOUND OR v_existing.member_id <> v_uid THEN
        RAISE EXCEPTION 'Forbidden submission identifier' USING ERRCODE = '42501';
      END IF;
      v_duplicate := true;
      v_inserted := v_existing;
    ELSE
      UPDATE public.profiles SET last_active_at = now() WHERE id = v_uid;
    END IF;
  END IF;

  v_aggregate := public.get_public_mission_aggregate(v_inserted.mission_id);

  SELECT COALESCE(SUM(quantity), 0)
    INTO v_personal_total
    FROM public.recitation_entries
   WHERE mission_id = v_inserted.mission_id
     AND member_id = v_uid;

  RETURN jsonb_build_object(
    'accepted', true,
    'duplicate', v_duplicate,
    'entry', jsonb_build_object(
      'id', v_inserted.id,
      'client_submission_id', v_inserted.client_submission_id,
      'mission_id', v_inserted.mission_id,
      'quantity', v_inserted.quantity::text,
      'entry_type', v_inserted.entry_type,
      'status', v_inserted.status,
      'client_submitted_at', v_inserted.client_submitted_at,
      'server_created_at', v_inserted.server_created_at
    ),
    'personal_total', GREATEST(v_personal_total, 0)::bigint::text,
    'aggregate', v_aggregate
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_recitation(uuid, uuid, bigint, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_recitation(uuid, uuid, bigint, timestamptz) TO authenticated, service_role;

-- 10d. Admin Atomic Reversal RPC (never deletes original entry!)
CREATE OR REPLACE FUNCTION public.admin_reverse_entry(
  p_entry_id uuid,
  p_reason text,
  p_correction_request_id uuid DEFAULT NULL,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_original public.recitation_entries%ROWTYPE;
  v_reversal public.recitation_entries%ROWTYPE;
  v_clean_reason text;
BEGIN
  IF p_admin_id IS NULL OR NOT public.is_active_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  v_clean_reason := btrim(COALESCE(p_reason, ''));
  IF char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'A valid reason is required for reversal' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_original
    FROM public.recitation_entries
   WHERE id = p_entry_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_original.entry_type <> 'submission' THEN
    RAISE EXCEPTION 'Only submission entries can be reversed' USING ERRCODE = '22023';
  END IF;

  IF v_original.status = 'reversed' THEN
    RAISE EXCEPTION 'Entry is already reversed' USING ERRCODE = '23505';
  END IF;

  -- Insert compensating negative reversal record
  INSERT INTO public.recitation_entries (
    client_submission_id,
    member_id,
    mission_id,
    quantity,
    entry_type,
    reversed_entry_id,
    reason,
    status,
    client_submitted_at,
    server_created_at,
    created_by
  )
  VALUES (
    gen_random_uuid(),
    v_original.member_id,
    v_original.mission_id,
    -v_original.quantity,
    'reversal',
    v_original.id,
    v_clean_reason,
    'accepted',
    now(),
    now(),
    p_admin_id
  )
  RETURNING * INTO v_reversal;

  UPDATE public.recitation_entries
     SET status = 'reversed'
   WHERE id = v_original.id;

  IF p_correction_request_id IS NOT NULL THEN
    UPDATE public.correction_requests
       SET status = 'approved',
           admin_note = v_clean_reason,
           reviewed_by = p_admin_id,
           reviewed_at = now(),
           reversal_entry_id = v_reversal.id
     WHERE id = p_correction_request_id
       AND status = 'pending';
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    p_admin_id,
    'admin',
    'entry.reversed',
    'recitation_entry',
    v_original.id::text,
    jsonb_build_object(
      'reversal_entry_id', v_reversal.id,
      'original_quantity', v_original.quantity,
      'member_id', v_original.member_id,
      'mission_id', v_original.mission_id,
      'reason', v_clean_reason,
      'correction_request_id', p_correction_request_id
    )
  );

  RETURN jsonb_build_object(
    'reversed_entry_id', v_original.id,
    'reversal_entry', jsonb_build_object(
      'id', v_reversal.id,
      'quantity', v_reversal.quantity::text,
      'reason', v_reversal.reason,
      'server_created_at', v_reversal.server_created_at
    ),
    'aggregate', public.get_public_mission_aggregate(v_original.mission_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reverse_entry(uuid, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reverse_entry(uuid, text, uuid, uuid) TO service_role;

-- 10e. Admin Atomic Adjust Entry RPC (reverses original + inserts positive adjustment)
CREATE OR REPLACE FUNCTION public.admin_adjust_entry(
  p_entry_id uuid,
  p_new_quantity bigint,
  p_reason text,
  p_correction_request_id uuid DEFAULT NULL,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_original public.recitation_entries%ROWTYPE;
  v_rev_result jsonb;
  v_adjustment public.recitation_entries%ROWTYPE;
  v_clean_reason text;
BEGIN
  IF p_admin_id IS NULL OR NOT public.is_active_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_new_quantity IS NULL OR p_new_quantity <= 0 OR p_new_quantity > 10000000 THEN
    RAISE EXCEPTION 'New quantity must be a positive whole integer between 1 and 10000000' USING ERRCODE = '22023';
  END IF;

  v_clean_reason := btrim(COALESCE(p_reason, ''));
  IF char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'A valid reason is required for adjustment' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_original
    FROM public.recitation_entries
   WHERE id = p_entry_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry not found' USING ERRCODE = 'P0002';
  END IF;

  -- First reverse the original atomically
  v_rev_result := public.admin_reverse_entry(p_entry_id, v_clean_reason, NULL, p_admin_id);

  -- Insert the corrected positive adjustment record
  INSERT INTO public.recitation_entries (
    client_submission_id,
    member_id,
    mission_id,
    quantity,
    entry_type,
    reason,
    status,
    client_submitted_at,
    server_created_at,
    created_by
  )
  VALUES (
    gen_random_uuid(),
    v_original.member_id,
    v_original.mission_id,
    p_new_quantity,
    'adjustment',
    v_clean_reason,
    'accepted',
    now(),
    now(),
    p_admin_id
  )
  RETURNING * INTO v_adjustment;

  IF p_correction_request_id IS NOT NULL THEN
    UPDATE public.correction_requests
       SET status = 'approved',
           admin_note = v_clean_reason,
           reviewed_by = p_admin_id,
           reviewed_at = now(),
           reversal_entry_id = (v_rev_result->'reversal_entry'->>'id')::uuid,
           adjustment_entry_id = v_adjustment.id
     WHERE id = p_correction_request_id
       AND status = 'pending';
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    p_admin_id,
    'admin',
    'entry.adjusted',
    'recitation_entry',
    v_original.id::text,
    jsonb_build_object(
      'original_quantity', v_original.quantity,
      'new_quantity', p_new_quantity,
      'adjustment_entry_id', v_adjustment.id,
      'reason', v_clean_reason,
      'correction_request_id', p_correction_request_id
    )
  );

  RETURN jsonb_build_object(
    'reversed_entry_id', v_original.id,
    'adjustment_entry_id', v_adjustment.id,
    'new_quantity', p_new_quantity::text,
    'aggregate', public.get_public_mission_aggregate(v_original.mission_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_adjust_entry(uuid, bigint, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_entry(uuid, bigint, text, uuid, uuid) TO service_role;

-- 10f. Admin Member Statistics RPC
CREATE OR REPLACE FUNCTION public.admin_get_member_stats(
  p_mission_id uuid DEFAULT NULL,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS TABLE (
  member_id uuid,
  display_name text,
  status text,
  total_recitations bigint,
  accepted_entries_count bigint,
  reversed_entries_count bigint,
  last_submission_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mission_id uuid := p_mission_id;
BEGIN
  IF p_admin_id IS NULL OR NOT public.is_active_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  IF v_mission_id IS NULL THEN
    SELECT id INTO v_mission_id FROM public.missions WHERE is_current = true LIMIT 1;
  END IF;

  RETURN QUERY
  SELECT
    p.id AS member_id,
    p.display_name,
    p.status,
    COALESCE(SUM(e.quantity), 0)::bigint AS total_recitations,
    COUNT(e.id) FILTER (WHERE e.entry_type = 'submission' AND e.status = 'accepted')::bigint AS accepted_entries_count,
    COUNT(e.id) FILTER (WHERE e.entry_type = 'submission' AND e.status = 'reversed')::bigint AS reversed_entries_count,
    MAX(e.server_created_at) FILTER (WHERE e.entry_type = 'submission') AS last_submission_at,
    p.created_at
  FROM public.profiles p
  LEFT JOIN public.recitation_entries e
    ON e.member_id = p.id
   AND e.mission_id = v_mission_id
  GROUP BY p.id, p.display_name, p.status, p.created_at
  ORDER BY total_recitations DESC, p.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_member_stats(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_member_stats(uuid, uuid) TO service_role;

-- 10g. Admin Date-wise Report RPC
CREATE OR REPLACE FUNCTION public.admin_get_datewise_report(
  p_mission_id uuid DEFAULT NULL,
  p_days integer DEFAULT 30,
  p_admin_id uuid DEFAULT auth.uid()
)
RETURNS TABLE (
  report_date date,
  net_quantity bigint,
  submissions_count bigint,
  reversals_count bigint,
  unique_members bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mission_id uuid := p_mission_id;
  v_safe_days integer := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
BEGIN
  IF p_admin_id IS NULL OR NOT public.is_active_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  IF v_mission_id IS NULL THEN
    SELECT id INTO v_mission_id FROM public.missions WHERE is_current = true LIMIT 1;
  END IF;

  RETURN QUERY
  SELECT
    (e.server_created_at AT TIME ZONE 'UTC')::date AS report_date,
    COALESCE(SUM(e.quantity), 0)::bigint AS net_quantity,
    COUNT(*) FILTER (WHERE e.entry_type = 'submission')::bigint AS submissions_count,
    COUNT(*) FILTER (WHERE e.entry_type = 'reversal')::bigint AS reversals_count,
    COUNT(DISTINCT e.member_id) FILTER (WHERE e.entry_type = 'submission')::bigint AS unique_members
  FROM public.recitation_entries e
  WHERE e.mission_id = v_mission_id
    AND e.server_created_at >= now() - make_interval(days => v_safe_days)
  GROUP BY (e.server_created_at AT TIME ZONE 'UTC')::date
  ORDER BY report_date DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_datewise_report(uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_datewise_report(uuid, integer, uuid) TO service_role;

-- 10h. Durable Atomic Rate Limit Function (service_role only)
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_window_start timestamptz;
  v_count integer;
BEGIN
  IF p_bucket_key IS NULL OR char_length(p_bucket_key) = 0 THEN
    RETURN false;
  END IF;

  INSERT INTO public.rate_limits (bucket_key, window_start, request_count, updated_at)
  VALUES (p_bucket_key, v_now, 1, v_now)
  ON CONFLICT (bucket_key) DO UPDATE
    SET window_start = CASE
          WHEN public.rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
          THEN v_now
          ELSE public.rate_limits.window_start
        END,
        request_count = CASE
          WHEN public.rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
          THEN 1
          ELSE public.rate_limits.request_count + 1
        END,
        updated_at = v_now
  RETURNING window_start, request_count INTO v_window_start, v_count;

  -- Opportunistic cleanup of stale buckets (~1% of calls)
  IF random() < 0.01 THEN
    DELETE FROM public.rate_limits WHERE updated_at < v_now - interval '2 hours';
  END IF;

  RETURN v_count <= p_max_requests;
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO service_role;
