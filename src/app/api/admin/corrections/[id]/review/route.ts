import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { adminReviewCorrectionSchema, uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "غلط درخواست UUID۔" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = adminReviewCorrectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "غلط تفصیلات۔" },
      { status: 400 }
    );
  }

  const admin = createServiceRoleClient();
  const { data: reqRow, error: lookupError } = await admin
    .from("correction_requests")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (lookupError || !reqRow) {
    return NextResponse.json({ error: "درخواست نہیں ملی۔" }, { status: 404 });
  }

  if (reqRow.status !== "pending") {
    return NextResponse.json(
      { error: "اس درخواست پر پہلے ہی فیصلہ ہو چکا ہے۔" },
      { status: 409 }
    );
  }

  const note = parsed.data.adminNote?.trim() || "";

  if (parsed.data.decision === "reject") {
    const { error: rejectError } = await admin
      .from("correction_requests")
      .update({
        status: "rejected",
        admin_note: note || "منتظم کی جانب سے مسترد کر دیا گیا۔",
        reviewed_by: adminAuth.user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("status", "pending");

    if (rejectError) {
      return NextResponse.json(
        { error: "درخواست مسترد نہیں ہو سکی۔" },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_id: adminAuth.user.id,
      actor_role: "admin",
      action: "correction.rejected",
      entity_type: "correction_request",
      entity_id: id,
      metadata: { entry_id: reqRow.entry_id, admin_note: note },
    });

    return NextResponse.json({ status: "rejected" });
  }

  // APPROVE: perform atomic reversal or adjustment via PostgreSQL RPC
  if (reqRow.request_type === "reverse") {
    const { data, error } = await admin.rpc("admin_reverse_entry", {
      p_entry_id: reqRow.entry_id,
      p_reason: note,
      p_correction_request_id: id,
      p_admin_id: adminAuth.user.id,
    });

    if (error) {
      return NextResponse.json(
        { error: "اندراج کی واپسی مکمل نہیں ہو سکی۔" },
        { status: 400 }
      );
    }

    return NextResponse.json({ status: "approved", result: data });
  }

  const newQty = parsed.data.adjustedQuantity ?? Number(reqRow.requested_quantity);
  if (!Number.isSafeInteger(newQty) || newQty < 1) {
    return NextResponse.json(
      { error: "نئی تعداد درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const { data, error } = await admin.rpc("admin_adjust_entry", {
    p_entry_id: reqRow.entry_id,
    p_new_quantity: newQty,
    p_reason: note,
    p_correction_request_id: id,
    p_admin_id: adminAuth.user.id,
  });

  if (error) {
    return NextResponse.json(
      { error: "تعداد کی درستگی مکمل نہیں ہو سکی۔" },
      { status: 400 }
    );
  }

  return NextResponse.json({ status: "approved", result: data });
}
