import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const updateAdminSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(["admin", "super_admin"]).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  if (adminAuth.role !== "super_admin") {
    return NextResponse.json(
      { error: "صرف سپر ایڈمن کے لیے مخصوص ہے", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "غلط UUID" }, { status: 400 });
  }

  if (id === adminAuth.user.id) {
    return NextResponse.json(
      { error: "آپ اپنا اکاؤنٹ خود معطل نہیں کر سکتے" },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط فارمیٹ" }, { status: 400 });
  }

  const parsed = updateAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "غلط تفصیلات" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.isActive !== undefined) updates.is_active = parsed.data.isActive;
  if (parsed.data.role !== undefined) updates.role = parsed.data.role;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "کوئی تبدیلی نہیں" }, { status: 400 });
  }

  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from("administrators")
    .update(updates)
    .eq("user_id", id)
    .select("user_id, role, is_active, display_label")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "ایڈمن نہیں ملا" }, { status: 404 });
  }

  await admin.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: "admin.updated",
    entity_type: "administrator",
    entity_id: id,
    metadata: updates,
  });

  return NextResponse.json({ admin: data });
}
