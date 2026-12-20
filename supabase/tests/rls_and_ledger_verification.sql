-- =============================================================================
-- Durood Shareef Mission: Database Verification Suite (Runs inside ROLLBACK txn)
-- Execute in Supabase SQL Editor or via psql against a test database.
-- All test data is cleanly rolled back at the end.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_mission_id uuid;
  v_admin_id uuid := gen_random_uuid();
  v_member1_id uuid := gen_random_uuid();
  v_member2_id uuid := gen_random_uuid();
  v_sub1_id uuid := gen_random_uuid();
  v_sub2_id uuid := gen_random_uuid();
  v_sub3_id uuid := gen_random_uuid();
  v_res jsonb;
  v_total_before bigint;
  v_total_after bigint;
  v_entry_id uuid;
  v_denied boolean := false;
BEGIN
  -- Setup isolated test auth users
  INSERT INTO auth.users (id, email, aud, role, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_admin_id, 'test-admin@durood.test', 'authenticated', 'authenticated', now(), '{}', '{}', now(), now()),
    (v_member1_id, 'test-m1@durood.test', 'authenticated', 'authenticated', now(), '{}', '{}', now(), now()),
    (v_member2_id, 'test-m2@durood.test', 'authenticated', 'authenticated', now(), '{}', '{}', now(), now());

  INSERT INTO public.administrators (user_id, role, is_active, display_label)
  VALUES (v_admin_id, 'super_admin', true, 'Test Admin');

  INSERT INTO public.profiles (id, display_name, recovery_code_hash, recovery_code_hint, status)
  VALUES
    (v_member1_id, 'Test Member 1', encode(digest('hash1-' || v_member1_id::text, 'sha256'), 'hex'), 'TEST-1111', 'active'),
    (v_member2_id, 'Test Member 2', encode(digest('hash2-' || v_member2_id::text, 'sha256'), 'hex'), 'TEST-2222', 'active');

  SELECT id INTO v_mission_id FROM public.missions WHERE is_current = true LIMIT 1;
  IF v_mission_id IS NULL THEN
    INSERT INTO public.missions (slug, title, description, durood_text_ar, target_count, status, is_current)
    VALUES ('test-mission', 'درود شریف مشن', 'Test', 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ', 1000, 'active', true)
    RETURNING id INTO v_mission_id;
  END IF;

  SELECT (public.get_public_mission_aggregate(v_mission_id)->>'total_completed')::bigint INTO v_total_before;

  -- TEST 1: Member 1 submits 100 -> total increases by exactly 100
  PERFORM set_config('request.jwt.claim.sub', v_member1_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_member1_id, 'role', 'authenticated')::text, true);

  v_res := public.submit_recitation(v_sub1_id, v_mission_id, 100, now());
  ASSERT (v_res->>'accepted')::boolean = true, 'Test 1 failed: submission not accepted';
  ASSERT (v_res->>'duplicate')::boolean = false, 'Test 1 failed: should not be duplicate';
  v_entry_id := (v_res->'entry'->>'id')::uuid;

  SELECT (public.get_public_mission_aggregate(v_mission_id)->>'total_completed')::bigint INTO v_total_after;
  ASSERT v_total_after = v_total_before + 100, 'Test 1 failed: expected +100';

  -- TEST 2: Same submission UUID sent 5 times -> total increases ONLY ONCE
  FOR i IN 1..5 LOOP
    v_res := public.submit_recitation(v_sub1_id, v_mission_id, 100, now());
    ASSERT (v_res->>'duplicate')::boolean = true, 'Test 2 failed: repeat must be marked duplicate';
  END LOOP;

  SELECT (public.get_public_mission_aggregate(v_mission_id)->>'total_completed')::bigint INTO v_total_after;
  ASSERT v_total_after = v_total_before + 100, 'Test 2 failed: duplicate submission inflated total';

  -- TEST 3: Two members submit -> both counted accurately
  PERFORM set_config('request.jwt.claim.sub', v_member2_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_member2_id, 'role', 'authenticated')::text, true);
  v_res := public.submit_recitation(v_sub2_id, v_mission_id, 250, now());
  ASSERT (v_res->>'accepted')::boolean = true, 'Test 3 failed: member 2 submission failed';

  SELECT (public.get_public_mission_aggregate(v_mission_id)->>'total_completed')::bigint INTO v_total_after;
  ASSERT v_total_after = v_total_before + 350, 'Test 3 failed: expected +350 combined';

  -- TEST 4 (Invalid quantity rejection): zero & negative rejected
  v_denied := false;
  BEGIN
    PERFORM public.submit_recitation(gen_random_uuid(), v_mission_id, 0, now());
  EXCEPTION WHEN OTHERS THEN
    v_denied := true;
  END;
  ASSERT v_denied = true, 'Invalid quantity 0 was not rejected';

  v_denied := false;
  BEGIN
    PERFORM public.submit_recitation(gen_random_uuid(), v_mission_id, -50, now());
  EXCEPTION WHEN OTHERS THEN
    v_denied := true;
  END;
  ASSERT v_denied = true, 'Invalid quantity -50 was not rejected';

  -- TEST 7: Member 2 cannot hijack Member 1's submission UUID
  v_denied := false;
  BEGIN
    PERFORM public.submit_recitation(v_sub1_id, v_mission_id, 100, now());
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  ASSERT v_denied = true, 'Test 7 failed: cross-member UUID replay allowed';

  -- TEST 8: Non-admin cannot reverse entries
  v_denied := false;
  BEGIN
    PERFORM public.admin_reverse_entry(v_entry_id, 'unauthorized attempt', NULL, v_member2_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  ASSERT v_denied = true, 'Test 8 failed: non-admin reversal allowed';

  -- TEST 10: Admin reverses Member 1's entry -> total returns to v_total_before + 250
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_id, 'role', 'authenticated')::text, true);
  v_res := public.admin_reverse_entry(v_entry_id, 'Duplicate test entry correction', NULL, v_admin_id);

  SELECT (public.get_public_mission_aggregate(v_mission_id)->>'total_completed')::bigint INTO v_total_after;
  ASSERT v_total_after = v_total_before + 250, 'Test 10 failed: expected +250 after reversing +100';

  -- Verify double reversal is blocked
  v_denied := false;
  BEGIN
    PERFORM public.admin_reverse_entry(v_entry_id, 'Second reversal attempt', NULL, v_admin_id);
  EXCEPTION WHEN unique_violation THEN
    v_denied := true;
  END;
  ASSERT v_denied = true, 'Double reversal was not blocked';

  -- Verify deletion of ledger row is blocked
  v_denied := false;
  BEGIN
    DELETE FROM public.recitation_entries WHERE id = v_entry_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  ASSERT v_denied = true, 'Direct DELETE on recitation_entries was not blocked';

  RAISE NOTICE 'ALL DATABASE LEDGER, IDEMPOTENCY, REVERSAL, AND SECURITY CHECKS PASSED.';
END $$;

ROLLBACK;
