import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import { configMissingResponse, enforceRateLimit } from "@/lib/security/api";
import { adminLoginSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSupabaseFullyConfigured()) {
    return configMissingResponse();
  }

  const limited = await enforceRateLimit(request, "admin-login", 8, 900);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "درست ای میل اور پاس ورڈ درج کریں۔" },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: "ای میل یا پاس ورڈ غلط ہے۔" },
      { status: 401 }
    );
  }

  const adminClient = createServiceRoleClient();
  const { data: adminRow } = await adminClient
    .from("administrators")
    .select("user_id, role, is_active, display_label")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (!adminRow || !adminRow.is_active) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: "اس اکاؤنٹ کو منتظم (Admin) کے اختیارات حاصل نہیں ہیں۔" },
      { status: 403 }
    );
  }

  await adminClient.from("audit_logs").insert({
    actor_id: data.user.id,
    actor_role: "admin",
    action: "admin.login",
    entity_type: "administrator",
    entity_id: data.user.id,
    metadata: { role: adminRow.role },
  });

  return NextResponse.json({
    authenticated: true,
    admin: {
      id: data.user.id,
      role: adminRow.role,
      displayLabel: adminRow.display_label,
    },
  });
}
