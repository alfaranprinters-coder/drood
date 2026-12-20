import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import type { MissionAggregate } from "@/lib/types";
import { PublicHomeClient } from "@/components/PublicHomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseFullyConfigured();
  let initialAggregate: MissionAggregate | null = null;

  if (configured) {
    try {
      const supabase = createServiceRoleClient();
      const { data } = await supabase.rpc("get_public_mission_aggregate");
      if (data) {
        initialAggregate = data as MissionAggregate;
      }
    } catch {
      initialAggregate = null;
    }
  }

  return (
    <PublicHomeClient
      initialAggregate={initialAggregate}
      supabaseConfigured={configured}
    />
  );
}
