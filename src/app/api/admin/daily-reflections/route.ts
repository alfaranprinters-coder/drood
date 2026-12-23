import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { adminCreateReflectionSchema } from "@/lib/validation";
import { getCurrentPktDate } from "@/lib/dailyReflections";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");

  const admin = createServiceRoleClient();
  let query = admin
    .from("daily_reflections")
    .select(
      "id, category, publish_date, title, arabic_text, urdu_text, reference, is_published, is_pinned, created_at, updated_at"
    )
    .order("publish_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (category === "ayah" || category === "hadith" || category === "quote") {
    query = query.eq("category", category);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json(
      {
        error:
          "روزانہ کے پیغامات لوڈ نہیں ہو سکے۔ براہ کرم یقینی بنائیں کہ نئی ڈیٹا بیس مائیگریشن چل چکی ہے۔",
        code: error.code,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    today: getCurrentPktDate(),
    items: data ?? [],
  });
}

export async function POST(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = adminCreateReflectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ڈیٹا درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const admin = createServiceRoleClient();
  const payload = parsed.data;
  const publishDate = payload.publishDate ?? getCurrentPktDate();

  const { data, error } = await admin
    .from("daily_reflections")
    .insert({
      category: payload.category,
      publish_date: publishDate,
      title: payload.title ?? null,
      arabic_text: payload.arabicText ?? null,
      urdu_text: payload.urduText,
      reference: payload.reference ?? null,
      is_published: payload.isPublished ?? true,
      is_pinned: payload.isPinned ?? false,
      created_by: adminAuth.user.id,
      updated_by: adminAuth.user.id,
    })
    .select(
      "id, category, publish_date, title, arabic_text, urdu_text, reference, is_published, is_pinned, created_at, updated_at"
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "نیا پیغام محفوظ نہیں ہو سکا۔" },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: "daily_reflection.created",
    entity_type: "daily_reflection",
    entity_id: data.id,
    metadata: {
      category: data.category,
      publish_date: data.publish_date,
      is_published: data.is_published,
      is_pinned: data.is_pinned,
    },
  });

  return NextResponse.json({ item: data }, { status: 201 });
}
