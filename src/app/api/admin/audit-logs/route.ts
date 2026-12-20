import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from("audit_logs")
    .select("id, actor_id, actor_role, action, entity_type, entity_id, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { error: "آڈٹ لاگ لوڈ نہیں ہو سکے۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({ logs: data ?? [] });
}
