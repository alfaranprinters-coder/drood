import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import { configMissingResponse, enforceRateLimit } from "@/lib/security/api";
import { registerMemberSchema } from "@/lib/validation";
import {
  generateInternalMemberCredentials,
  generateRecoveryCode,
  getRecoveryCodeHint,
  hashIdentifier,
  hashRecoveryCode,
} from "@/lib/security/recovery";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSupabaseFullyConfigured()) {
    return configMissingResponse();
  }

  const limited = await enforceRateLimit(request, "member-register", 8, 3600);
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

  const parsed = registerMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "درست نام درج کریں۔",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { displayName, deviceFingerprint } = parsed.data;
  const admin = createServiceRoleClient();

  try {
    // Check if the caller is already authenticated as a member to prevent accidental duplicate accounts
    try {
      const serverSupabase = await createServerSupabaseClient();
      const {
        data: { user: existingUser },
      } = await serverSupabase.auth.getUser();

      if (existingUser) {
        const { data: existingProfile } = await admin
          .from("profiles")
          .select("id, display_name, recovery_code_hint, status")
          .eq("id", existingUser.id)
          .maybeSingle();

        if (existingProfile) {
          return NextResponse.json(
            {
              alreadyRegistered: true,
              error:
                "آپ کا اکاؤنٹ اس ڈیوائس پر پہلے سے موجود ہے۔ براہ کرم ڈیش بورڈ پر جائیں۔",
              member: existingProfile,
            },
            { status: 409 }
          );
        }
      }
    } catch {
      // Proceed cleanly to new member registration
    }

    const { email, password } = generateInternalMemberCredentials();
    const recoveryCode = generateRecoveryCode();
    const recoveryCodeHash = hashRecoveryCode(recoveryCode);
    const recoveryCodeHint = getRecoveryCodeHint(recoveryCode);
    const deviceFpHash = deviceFingerprint
      ? hashIdentifier(deviceFingerprint)
      : null;

    // 1. Create real Supabase Auth user (UUID becomes member's authoritative identity)
    const { data: created, error: createUserError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          account_kind: "member",
          display_name: displayName,
        },
      });

    if (createUserError || !created.user) {
      console.error("Create user error:", createUserError?.message);
      return NextResponse.json(
        { error: "اکاؤنٹ بنانے میں دشواری پیش آئی۔ دوبارہ کوشش کریں۔" },
        { status: 500 }
      );
    }

    const userId = created.user.id;

    // 2. Insert profile row with hashed recovery code only
    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      display_name: displayName,
      recovery_code_hash: recoveryCodeHash,
      recovery_code_hint: recoveryCodeHint,
      device_fingerprint_hash: deviceFpHash,
      status: "active",
    });

    if (profileError) {
      // Clean up orphaned auth user on profile insert failure
      await admin.auth.admin.deleteUser(userId);
      console.error("Profile insert error:", profileError.message);
      return NextResponse.json(
        { error: "پروفائل محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں۔" },
        { status: 500 }
      );
    }

    // 3. Record audit log (never logs recovery code or secrets!)
    await admin.from("audit_logs").insert({
      actor_id: userId,
      actor_role: "member",
      action: "member.registered",
      entity_type: "profile",
      entity_id: userId,
      metadata: {
        recovery_code_hint: recoveryCodeHint,
      },
    });

    // 4. Sign member in and establish HTTP-only Supabase Auth session cookies
    const serverSupabase = await createServerSupabaseClient();
    const { error: signInError } = await serverSupabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      console.error("Sign in error after register:", signInError.message);
      return NextResponse.json(
        { error: "رجسٹریشن مکمل ہوئی مگر لاگ ان نہیں ہو سکا۔ ریکوری کوڈ محفوظ رکھیں۔", recoveryCode },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        registered: true,
        member: {
          id: userId,
          display_name: displayName,
          recovery_code_hint: recoveryCodeHint,
          status: "active",
        },
        // Returned ONCE over HTTPS — user must save it safely!
        recoveryCode,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register route unexpected error:", err);
    return NextResponse.json(
      { error: "سرور میں عارضی خرابی پیدا ہو گئی۔" },
      { status: 500 }
    );
  }
}
