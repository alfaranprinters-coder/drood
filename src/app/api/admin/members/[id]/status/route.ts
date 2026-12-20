import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { adminMemberStatusSchema, uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "غلط رکن UUID۔" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = adminMemberStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "غلط حیثیت۔" },
      { status: 400 }
    );
  }

  const admin = createServiceRoleClient();
  const { status, reason } = parsed.data;

  const { data, error } = await admin
    .from("profiles")
    .update({
      status,
      suspended_reason: status === "suspended" ? reason || null : null,
      suspended_at: status === "suspended" ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .select("id, display_name, status")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: "رکن کی حیثیت تبدیل نہیں ہو سکی۔" },
      { status: 404 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: status === "suspended" ? "member.suspended" : "member.reactivated",
    entity_type: "profile",
    entity_id: id,
    metadata: { reason: reason || null },
  });

  return NextResponse.json({ member: data });
}
