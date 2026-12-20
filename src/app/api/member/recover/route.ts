import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import { configMissingResponse, enforceRateLimit } from "@/lib/security/api";
import { recoverMemberSchema } from "@/lib/validation";
import { generateStrongPassword, hashRecoveryCode } from "@/lib/security/recovery";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSupabaseFullyConfigured()) {
    return configMissingResponse();
  }

  // Strict rate limit to defeat recovery code guessing
  const limited = await enforceRateLimit(request, "member-recover", 6, 900);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "غلط درخواست کا فارمیٹ۔" },
      { status: 400 }
    );
  }

  const parsed = recoverMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ریکوری کوڈ درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const recoveryHash = hashRecoveryCode(parsed.data.recoveryCode);
  const admin = createServiceRoleClient();

  try {
    const { data: profile, error: lookupError } = await admin
      .from("profiles")
      .select("id, display_name, recovery_code_hint, status")
      .eq("recovery_code_hash", recoveryHash)
      .maybeSingle();

    if (lookupError || !profile) {
      return NextResponse.json(
        { error: "یہ ریکوری کوڈ درست نہیں ہے یا موجود نہیں ہے۔" },
        { status: 401 }
      );
    }

    const { data: authUserData, error: getUserError } =
      await admin.auth.admin.getUserById(profile.id);

    if (getUserError || !authUserData?.user?.email) {
      return NextResponse.json(
        { error: "اکاؤنٹ بحال نہیں ہو سکا۔" },
        { status: 500 }
      );
    }

    // Rotate strong random internal password and establish fresh session cookies
    const freshPassword = generateStrongPassword();
    const { error: updatePassError } = await admin.auth.admin.updateUserById(
      profile.id,
      { password: freshPassword }
    );

    if (updatePassError) {
      return NextResponse.json(
        { error: "سیشن بحال کرنے میں دشواری پیش آئی۔" },
        { status: 500 }
      );
    }

    const serverSupabase = await createServerSupabaseClient();
    const { error: signInError } = await serverSupabase.auth.signInWithPassword({
      email: authUserData.user.email,
      password: freshPassword,
    });

    if (signInError) {
      return NextResponse.json(
        { error: "لاگ ان سیشن قائم نہیں ہو سکا۔" },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_id: profile.id,
      actor_role: "member",
      action: "member.recovered",
      entity_type: "profile",
      entity_id: profile.id,
      metadata: {
        recovery_code_hint: profile.recovery_code_hint,
      },
    });

    return NextResponse.json({
      recovered: true,
      member: profile,
    });
  } catch (err) {
    console.error("Recover error:", err);
    return NextResponse.json(
      { error: "سرور میں عارضی خرابی پیدا ہو گئی۔" },
      { status: 500 }
    );
  }
}
