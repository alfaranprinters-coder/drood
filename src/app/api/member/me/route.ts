import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  const supabase = await createServerSupabaseClient();

  const { data: summary, error: summaryError } = await supabase.rpc(
    "get_member_dashboard_summary"
  );

  if (summaryError || !summary) {
    return NextResponse.json(
      { error: "ممبر کی معلومات حاصل نہیں ہو سکیں۔" },
      { status: 404 }
    );
  }

  // Strictly scoped to auth.uid() by BOTH explicit filter AND PostgreSQL RLS
  const { data: entries, error: entriesError } = await supabase
    .from("recitation_entries")
    .select(
      "id, client_submission_id, mission_id, quantity, entry_type, status, reversed_entry_id, reason, client_submitted_at, server_created_at"
    )
    .eq("member_id", auth.user.id)
    .order("server_created_at", { ascending: false })
    .limit(50);

  if (entriesError) {
    return NextResponse.json(
      { error: "ذاتی ریکارڈ لوڈ نہیں ہو سکا۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ...summary,
    entries: (entries ?? []).map((e) => ({
      ...e,
      quantity: String(e.quantity),
    })),
  });
}
