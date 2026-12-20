import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from("correction_requests")
    .select(
      "id, member_id, entry_id, request_type, requested_quantity, reason, status, admin_note, created_at, reviewed_at, profiles!correction_requests_member_id_fkey(display_name), recitation_entries!correction_requests_entry_id_fkey(quantity)"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { error: "درستگی کی درخواستیں لوڈ نہیں ہو سکیں۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    requests: (data ?? []).map((row) => {
      const pRel = row.profiles as unknown as
        | { display_name?: string }
        | Array<{ display_name?: string }>
        | null;
      const eRel = row.recitation_entries as unknown as
        | { quantity?: number | string }
        | Array<{ quantity?: number | string }>
        | null;
      const memberName = Array.isArray(pRel)
        ? pRel[0]?.display_name
        : pRel?.display_name;
      const entryQty = Array.isArray(eRel) ? eRel[0]?.quantity : eRel?.quantity;

      return {
        id: row.id,
        member_id: row.member_id,
        member_name: memberName ?? "نامعلوم",
        entry_id: row.entry_id,
        entry_quantity: entryQty === undefined ? undefined : String(entryQty),
        request_type: row.request_type,
        requested_quantity:
          row.requested_quantity === null ? null : String(row.requested_quantity),
        reason: row.reason,
        status: row.status,
        admin_note: row.admin_note,
        created_at: row.created_at,
        reviewed_at: row.reviewed_at,
      };
    }),
  });
}
