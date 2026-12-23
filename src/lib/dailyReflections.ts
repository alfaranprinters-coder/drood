import { createServiceRoleClient } from "@/lib/supabase/admin";
import type { DailyReflection } from "@/lib/types";
import {
  formatUrduDisplayDate,
  getCurrentPktDate,
  REFLECTION_CATEGORIES,
  REFLECTION_CATEGORY_META,
} from "@/lib/dailyReflectionsShared";

export {
  formatUrduDisplayDate,
  getCurrentPktDate,
  REFLECTION_CATEGORIES,
  REFLECTION_CATEGORY_META,
};

/**
 * Fetches at most one active reflection per category (pinned first, then latest
 * publish_date <= today PKT). Fails gracefully if the migration has not been run yet,
 * ensuring the Durood Shareef system is never disrupted.
 */
export async function fetchActiveDailyReflections(): Promise<DailyReflection[]> {
  const today = getCurrentPktDate();
  const supabase = createServiceRoleClient();

  const results = await Promise.all(
    REFLECTION_CATEGORIES.map(async (category) => {
      const { data, error } = await supabase
        .from("daily_reflections")
        .select(
          "id, category, publish_date, title, arabic_text, urdu_text, reference, is_published, is_pinned, created_at, updated_at"
        )
        .eq("category", category)
        .eq("is_published", true)
        .lte("publish_date", today)
        .order("is_pinned", { ascending: false })
        .order("publish_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) return null;
      return data as DailyReflection;
    })
  );

  return results.filter((item): item is DailyReflection => item !== null);
}
