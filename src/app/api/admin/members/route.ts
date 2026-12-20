import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const admin = createServiceRoleClient();
  const { data, error } = await admin.rpc("admin_get_member_stats", {
    p_admin_id: adminAuth.user.id,
  });

  if (error) {
    return NextResponse.json(
      { error: "اراکین کی فہرست حاصل نہیں ہو سکی۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    members: (data ?? []).map((m: Record<string, unknown>) => ({
      ...m,
      total_recitations: String(m.total_recitations ?? "0"),
      accepted_entries_count: Number(m.accepted_entries_count ?? 0),
      reversed_entries_count: Number(m.reversed_entries_count ?? 0),
    })),
  });
}
