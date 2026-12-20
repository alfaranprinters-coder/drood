import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? "100");
  const safeLimit = Number.isFinite(limitParam)
    ? Math.min(Math.max(Math.trunc(limitParam), 1), 300)
    : 100;

  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from("recitation_entries")
    .select(
      "id, client_submission_id, member_id, mission_id, quantity, entry_type, status, reversed_entry_id, reason, client_submitted_at, server_created_at, profiles!recitation_entries_member_id_fkey(display_name)"
    )
    .order("server_created_at", { ascending: false })
    .limit(safeLimit);

  if (error) {
    return NextResponse.json(
      { error: "اندراجات لوڈ نہیں ہو سکے۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    entries: (data ?? []).map((row) => {
      const profileRel = row.profiles as unknown as
        | { display_name?: string }
        | Array<{ display_name?: string }>
        | null;
      const memberName = Array.isArray(profileRel)
        ? profileRel[0]?.display_name
        : profileRel?.display_name;

      return {
        id: row.id,
        client_submission_id: row.client_submission_id,
        member_id: row.member_id,
        member_name: memberName ?? "نامعلوم",
        mission_id: row.mission_id,
        quantity: String(row.quantity),
        entry_type: row.entry_type,
        status: row.status,
        reversed_entry_id: row.reversed_entry_id,
        reason: row.reason,
        client_submitted_at: row.client_submitted_at,
        server_created_at: row.server_created_at,
      };
    }),
  });
}
