-- Allow short Zikr phrases (2+ chars, e.g., الله / يا حي) in addition to full Durood texts
ALTER TABLE public.missions DROP CONSTRAINT IF EXISTS missions_durood_text_ar_check;
ALTER TABLE public.missions ADD CONSTRAINT missions_durood_text_ar_check
  CHECK (char_length(btrim(durood_text_ar)) BETWEEN 2 AND 4000);
