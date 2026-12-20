import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/security/api";
import {
  generateRecoveryCode,
  getRecoveryCodeHint,
  hashRecoveryCode,
} from "@/lib/security/recovery";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  const admin = createServiceRoleClient();
  const recoveryCode = generateRecoveryCode();
  const recoveryCodeHash = hashRecoveryCode(recoveryCode);
  const recoveryCodeHint = getRecoveryCodeHint(recoveryCode);

  const { data, error } = await admin
    .from("profiles")
    .update({
      recovery_code_hash: recoveryCodeHash,
      recovery_code_hint: recoveryCodeHint,
    })
    .eq("id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: "نیا ریکوری کوڈ محفوظ نہیں ہو سکا۔" },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: auth.user.id,
    actor_role: "member",
    action: "member.recovery_rotated",
    entity_type: "profile",
    entity_id: auth.user.id,
    metadata: { recovery_code_hint: recoveryCodeHint },
  });

  return NextResponse.json({
    recoveryCode,
    recoveryCodeHint,
  });
}
