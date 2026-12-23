import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { adminUpdateReflectionSchema, uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "غلط شناختی کوڈ۔" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = adminUpdateReflectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ڈیٹا درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  const updateData: Record<string, unknown> = {
    updated_by: adminAuth.user.id,
  };
  if (payload.category !== undefined) updateData.category = payload.category;
  if (payload.publishDate !== undefined) updateData.publish_date = payload.publishDate;
  if (payload.title !== undefined) updateData.title = payload.title;
  if (payload.arabicText !== undefined) updateData.arabic_text = payload.arabicText;
  if (payload.urduText !== undefined) updateData.urdu_text = payload.urduText;
  if (payload.reference !== undefined) updateData.reference = payload.reference;
  if (payload.isPublished !== undefined) updateData.is_published = payload.isPublished;
  if (payload.isPinned !== undefined) updateData.is_pinned = payload.isPinned;

  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from("daily_reflections")
    .update(updateData)
    .eq("id", id)
    .select(
      "id, category, publish_date, title, arabic_text, urdu_text, reference, is_published, is_pinned, created_at, updated_at"
    )
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "تبدیلی محفوظ نہیں ہو سکی۔" },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json({ error: "یہ پیغام موجود نہیں ہے۔" }, { status: 404 });
  }

  await admin.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: "daily_reflection.updated",
    entity_type: "daily_reflection",
    entity_id: data.id,
    metadata: {
      category: data.category,
      publish_date: data.publish_date,
      is_published: data.is_published,
      is_pinned: data.is_pinned,
    },
  });

  return NextResponse.json({ item: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "غلط شناختی کوڈ۔" }, { status: 400 });
  }

  const admin = createServiceRoleClient();
  const { data: existing, error: fetchError } = await admin
    .from("daily_reflections")
    .select("id, category, publish_date")
    .eq("id", id)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json(
      { error: "ریکارڈ کی جانچ نہیں ہو سکی۔" },
      { status: 500 }
    );
  }

  if (!existing) {
    return NextResponse.json({ error: "یہ پیغام موجود نہیں ہے۔" }, { status: 404 });
  }

  const { error } = await admin.from("daily_reflections").delete().eq("id", id);
  if (error) {
    return NextResponse.json(
      { error: "پیغام حذف نہیں ہو سکا۔" },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: "daily_reflection.deleted",
    entity_type: "daily_reflection",
    entity_id: id,
    metadata: {
      category: existing.category,
      publish_date: existing.publish_date,
    },
  });

  return NextResponse.json({ deleted: true, id });
}
