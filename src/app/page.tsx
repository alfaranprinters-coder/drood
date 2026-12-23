import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import { fetchActiveDailyReflections } from "@/lib/dailyReflections";
import type { DailyReflection, MissionAggregate } from "@/lib/types";
import { PublicHomeClient } from "@/components/PublicHomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseFullyConfigured();
  let initialAggregate: MissionAggregate | null = null;
  let initialReflections: DailyReflection[] = [];

  if (configured) {
    const [aggregateResult, reflectionsResult] = await Promise.allSettled([
      (async () => {
        const supabase = createServiceRoleClient();
        const { data } = await supabase.rpc("get_public_mission_aggregate");
        return (data as MissionAggregate) ?? null;
      })(),
      fetchActiveDailyReflections(),
    ]);

    if (aggregateResult.status === "fulfilled") {
      initialAggregate = aggregateResult.value;
    }
    if (reflectionsResult.status === "fulfilled") {
      initialReflections = reflectionsResult.value;
    }
  }

  return (
    <PublicHomeClient
      initialAggregate={initialAggregate}
      initialReflections={initialReflections}
      supabaseConfigured={configured}
    />
  );
}
