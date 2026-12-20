import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { adminReverseEntrySchema, uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "غلط اندراج UUID۔" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = adminReverseEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "واپسی کی وجہ درج کریں۔" },
      { status: 400 }
    );
  }

  const admin = createServiceRoleClient();
  const { data, error } = await admin.rpc("admin_reverse_entry", {
    p_entry_id: id,
    p_reason: parsed.data.reason,
    p_correction_request_id: null,
    p_admin_id: adminAuth.user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "یہ اندراج پہلے ہی منسوخ/واپس کیا جا چکا ہے۔" },
        { status: 409 }
      );
    }
    if (error.code === "P0002") {
      return NextResponse.json({ error: "اندراج نہیں ملا۔" }, { status: 404 });
    }
    return NextResponse.json(
      { error: "اندراج واپس نہیں کیا جا سکا۔" },
      { status: 400 }
    );
  }

  return NextResponse.json(data, { status: 200 });
}
