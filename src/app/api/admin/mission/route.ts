import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { adminUpdateMissionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = adminUpdateMissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "مشن کا ڈیٹا درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const admin = createServiceRoleClient();
  const { missionId, title, description, duroodTextAr, targetCount, status } =
    parsed.data;

  let targetMissionId = missionId;
  if (!targetMissionId) {
    const { data: current } = await admin
      .from("missions")
      .select("id")
      .eq("is_current", true)
      .maybeSingle();
    targetMissionId = current?.id;
  }

  if (!targetMissionId) {
    return NextResponse.json(
      { error: "ترمیم کے لیے کوئی فعال مشن نہیں ملا۔" },
      { status: 404 }
    );
  }

  const { data: previous } = await admin
    .from("missions")
    .select("title, target_count, status")
    .eq("id", targetMissionId)
    .maybeSingle();

  const { error: updateError } = await admin
    .from("missions")
    .update({
      title,
      description,
      durood_text_ar: duroodTextAr,
      target_count: targetCount,
      status,
      updated_by: adminAuth.user.id,
    })
    .eq("id", targetMissionId);

  if (updateError) {
    return NextResponse.json(
      { error: "مشن کی ترتیبات محفوظ نہیں ہو سکیں۔" },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: "mission.updated",
    entity_type: "mission",
    entity_id: targetMissionId,
    metadata: {
      previous_title: previous?.title,
      new_title: title,
      previous_target: previous?.target_count,
      new_target: targetCount,
      previous_status: previous?.status,
      new_status: status,
    },
  });

  const { data: aggregate } = await admin.rpc("get_public_mission_aggregate", {
    p_mission_id: targetMissionId,
  });

  return NextResponse.json({ updated: true, aggregate });
}
