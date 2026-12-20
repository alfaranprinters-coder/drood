-- =============================================================================
-- Administrator Provisioning Helper Script
-- =============================================================================
-- Instructions:
-- 1. Go to Supabase Dashboard -> Authentication -> Users -> Add user.
-- 2. Create an administrator account with a STRONG unique email & password.
-- 3. Copy the newly created user's UUID.
-- 4. Replace 'YOUR-ADMIN-USER-UUID-HERE' below and run in SQL Editor.
-- =============================================================================

INSERT INTO public.administrators (user_id, role, is_active, display_label)
VALUES (
  'YOUR-ADMIN-USER-UUID-HERE'::uuid,
  'super_admin',
  true,
  'Primary Administrator'
)
ON CONFLICT (user_id) DO UPDATE
  SET role = EXCLUDED.role,
      is_active = true,
      updated_at = now();

-- Verify administrator row
SELECT user_id, role, is_active, display_label, created_at
FROM public.administrators;
