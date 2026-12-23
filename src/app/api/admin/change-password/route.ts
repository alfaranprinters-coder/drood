import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveAdmin } from "@/lib/security/api";

export const dynamic = "force-dynamic";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "موجودہ پاس ورڈ درج کریں۔"),
    newPassword: z
      .string()
      .min(8, "نیا پاس ورڈ کم از کم 8 حروف کا ہونا چاہیے۔")
      .max(128, "پاس ورڈ بہت طویل ہے۔"),
    confirmPassword: z.string().min(1, "نیا پاس ورڈ دوبارہ درج کریں۔"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "نیا پاس ورڈ اور تصدیقی پاس ورڈ ایک جیسے نہیں ہیں۔",
    path: ["confirmPassword"],
  });

export async function POST(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  // Strictly restricted to super_admin only (and strictly their own account)
  if (adminAuth.role !== "super_admin") {
    return NextResponse.json(
      { error: "پاس ورڈ تبدیل کرنے کی سہولت صرف سپر ایڈمن کے لیے مخصوص ہے۔" },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ڈیٹا درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const email = adminAuth.user.email;
  if (!email) {
    return NextResponse.json(
      { error: "اکاؤنٹ کا ای میل موجود نہیں ہے۔" },
      { status: 400 }
    );
  }

  // Verify the current password first using an ephemeral stateless client
  const { url, anonKey } = getSupabasePublicConfig();
  const verifier = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: signInError } = await verifier.auth.signInWithPassword({
    email,
    password: parsed.data.currentPassword,
  });

  if (signInError) {
    return NextResponse.json(
      { error: "موجودہ پاس ورڈ درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const adminClient = createServiceRoleClient();
  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    adminAuth.user.id,
    { password: parsed.data.newPassword }
  );

  if (updateError) {
    return NextResponse.json(
      { error: "پاس ورڈ تبدیل نہیں ہو سکا۔" },
      { status: 500 }
    );
  }

  await adminClient.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: "admin.password_changed",
    entity_type: "administrator",
    entity_id: adminAuth.user.id,
    metadata: { self: true },
  });

  return NextResponse.json({ changed: true });
}
