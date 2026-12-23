-- =============================================================================
-- Daily Spiritual Reflections (آج کی آیت، آج کی حدیث، آج کی بات)
-- Migration 20261223000001: Isolated additive table for daily content
-- Does NOT modify any existing Durood Shareef mission or ledger tables/RPCs.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.daily_reflections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('ayah', 'hadith', 'quote')),
  publish_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Karachi')::date),
  title text CHECK (title IS NULL OR char_length(btrim(title)) BETWEEN 2 AND 120),
  arabic_text text CHECK (arabic_text IS NULL OR char_length(btrim(arabic_text)) BETWEEN 2 AND 3000),
  urdu_text text NOT NULL CHECK (char_length(btrim(urdu_text)) BETWEEN 4 AND 2000),
  reference text CHECK (reference IS NULL OR char_length(btrim(reference)) BETWEEN 2 AND 160),
  is_published boolean NOT NULL DEFAULT true,
  is_pinned boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Hot-path index for public reads: latest published per category up to today
CREATE INDEX IF NOT EXISTS idx_daily_reflections_public_lookup
  ON public.daily_reflections (category, is_pinned DESC, publish_date DESC, created_at DESC)
  WHERE is_published = true;

-- Index for admin management list ordered by publish_date
CREATE INDEX IF NOT EXISTS idx_daily_reflections_admin_list
  ON public.daily_reflections (publish_date DESC, created_at DESC);

-- Reuse existing updated_at trigger helper
DROP TRIGGER IF EXISTS trg_daily_reflections_updated_at ON public.daily_reflections;
CREATE TRIGGER trg_daily_reflections_updated_at
  BEFORE UPDATE ON public.daily_reflections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable Row Level Security (strict least privilege)
ALTER TABLE public.daily_reflections ENABLE ROW LEVEL SECURITY;

-- Public can only read published items whose publish_date is today or earlier (PKT)
DROP POLICY IF EXISTS daily_reflections_public_read ON public.daily_reflections;
CREATE POLICY daily_reflections_public_read
  ON public.daily_reflections
  FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    AND publish_date <= ((now() AT TIME ZONE 'Asia/Karachi')::date)
  );

-- Active admins can read all rows (drafts & scheduled)
DROP POLICY IF EXISTS daily_reflections_admin_read ON public.daily_reflections;
CREATE POLICY daily_reflections_admin_read
  ON public.daily_reflections
  FOR SELECT
  TO authenticated
  USING (public.is_active_admin(auth.uid()));

-- Active admins can insert rows
DROP POLICY IF EXISTS daily_reflections_admin_insert ON public.daily_reflections;
CREATE POLICY daily_reflections_admin_insert
  ON public.daily_reflections
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin(auth.uid()));

-- Active admins can update rows
DROP POLICY IF EXISTS daily_reflections_admin_update ON public.daily_reflections;
CREATE POLICY daily_reflections_admin_update
  ON public.daily_reflections
  FOR UPDATE
  TO authenticated
  USING (public.is_active_admin(auth.uid()))
  WITH CHECK (public.is_active_admin(auth.uid()));

-- Active admins can delete rows
DROP POLICY IF EXISTS daily_reflections_admin_delete ON public.daily_reflections;
CREATE POLICY daily_reflections_admin_delete
  ON public.daily_reflections
  FOR DELETE
  TO authenticated
  USING (public.is_active_admin(auth.uid()));

-- Explicit grants (defense in depth)
REVOKE ALL ON public.daily_reflections FROM PUBLIC;
GRANT SELECT ON public.daily_reflections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_reflections TO authenticated;
GRANT ALL ON public.daily_reflections TO service_role;

-- Seed 3 initial respectful entries (idempotent via fixed UUIDs)
INSERT INTO public.daily_reflections (
  id,
  category,
  publish_date,
  title,
  arabic_text,
  urdu_text,
  reference,
  is_published,
  is_pinned
)
VALUES
  (
    '00000000-0000-4000-8000-000000000101',
    'ayah',
    (now() AT TIME ZONE 'Asia/Karachi')::date,
    'آج کی آیت',
    'إِنَّ اللَّهَ وَمَلَائِكَتَهُ يُصَلُّونَ عَلَى النَّبِيِّ ۚ يَا أَيُّهَا الَّذِينَ آمَنُوا صَلُّوا عَلَيْهِ وَسَلِّمُوا تَسْلِيمًا',
    'بیشک اللہ اور اس کے فرشتے نبی ﷺ پر درود بھیجتے ہیں۔ اے ایمان والو! تم بھی ان پر درود اور خوب سلام بھیجو۔',
    'سورۃ الأحزاب: 56',
    true,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    'hadith',
    (now() AT TIME ZONE 'Asia/Karachi')::date,
    'آج کی حدیث',
    'مَنْ صَلَّى عَلَيَّ وَاحِدَةً صَلَّى اللَّهُ عَلَيْهِ عَشْرًا',
    'جو شخص مجھ پر ایک مرتبہ درود بھیجے، اللہ تعالیٰ اس پر دس رحمتیں نازل فرماتا ہے۔',
    'صحیح مسلم: 408',
    true,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000103',
    'quote',
    (now() AT TIME ZONE 'Asia/Karachi')::date,
    'آج کی بات',
    NULL,
    'دل کا سکون اور زندگی کی برکت ذکرِ الٰہی اور نبی کریم ﷺ پر کثرت سے درود بھیجنے میں ہے۔ ہر روز تھوڑا وقت خاموشی اور اخلاص کے ساتھ ذکر کے لیے ضرور نکالیں۔',
    'اصلاح و ارشاد',
    true,
    false
  )
ON CONFLICT (id) DO NOTHING;
