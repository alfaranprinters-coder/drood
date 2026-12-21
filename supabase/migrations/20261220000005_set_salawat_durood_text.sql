-- =============================================================================
-- اصلاح و ارشاد
-- Migration 00005: Set default title to اصلاح و ارشاد and Durood text
-- =============================================================================

UPDATE public.missions
SET
  title = 'اصلاح و ارشاد',
  durood_text_ar = 'اللھم صل و سلم و بارک علی سیدنا محمد',
  updated_at = now()
WHERE is_current = true;
