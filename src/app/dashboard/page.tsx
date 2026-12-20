import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import type { MemberDashboardSummary, RecitationEntry } from "@/lib/types";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "میرا ڈیش بورڈ — درود شریف مشن",
};

export default async function DashboardPage() {
  const configured = isSupabaseFullyConfigured();
  let initialSummary: MemberDashboardSummary | null = null;
  let initialEntries: RecitationEntry[] = [];

  if (configured) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const [{ data: summary }, { data: entries }] = await Promise.all([
          supabase.rpc("get_member_dashboard_summary"),
          supabase
            .from("recitation_entries")
            .select(
              "id, client_submission_id, mission_id, quantity, entry_type, status, reversed_entry_id, reason, client_submitted_at, server_created_at"
            )
            .eq("member_id", user.id)
            .order("server_created_at", { ascending: false })
            .limit(50),
        ]);

        if (summary) {
          initialSummary = summary as MemberDashboardSummary;
          initialEntries = (entries ?? []).map((e) => ({
            ...e,
            quantity: String(e.quantity),
          })) as RecitationEntry[];
        }
      }
    } catch {
      // Offline / transient server error: DashboardClient gracefully hydrates from IndexedDB
    }
  }

  return (
    <DashboardClient
      initialSummary={initialSummary}
      initialEntries={initialEntries}
      supabaseConfigured={configured}
    />
  );
}
