import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? "100");
  const safeLimit = Number.isFinite(limitParam)
    ? Math.min(Math.max(Math.trunc(limitParam), 1), 200)
    : 100;

  // Never allow querying another member's ID via query parameters!
  const requestedMemberId = request.nextUrl.searchParams.get("memberId");
  if (requestedMemberId && requestedMemberId !== auth.user.id) {
    return NextResponse.json(
      { error: "آپ کسی دوسرے رکن کی تاریخ نہیں دیکھ سکتے۔", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("recitation_entries")
    .select(
      "id, client_submission_id, mission_id, quantity, entry_type, status, reversed_entry_id, reason, client_submitted_at, server_created_at"
    )
    .eq("member_id", auth.user.id)
    .order("server_created_at", { ascending: false })
    .limit(safeLimit);

  if (error) {
    return NextResponse.json(
      { error: "ذاتی تاریخ لوڈ نہیں ہو سکی۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    entries: (data ?? []).map((row) => ({ ...row, quantity: String(row.quantity) })),
  });
}
