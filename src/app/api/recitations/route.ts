import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { enforceRateLimit, requireAuthenticatedUser } from "@/lib/security/api";
import { submitRecitationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  // Durable per-IP + per-user rate limit (allows healthy offline queue bursts)
  const limited = await enforceRateLimit(
    request,
    "submit-recitation",
    120,
    60,
    auth.user.id
  );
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

  const parsed = submitRecitationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "درست مثبت عدد درج کریں۔",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { clientSubmissionId, missionId, quantity, clientSubmittedAt } = parsed.data;

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("submit_recitation", {
      p_client_submission_id: clientSubmissionId,
      p_mission_id: missionId,
      p_quantity: quantity,
      p_client_submitted_at: clientSubmittedAt ?? new Date().toISOString(),
    });

    if (error) {
      const code = error.code ?? "";
      if (code === "42501") {
        const isSuspended = error.message.toLowerCase().includes("suspended");
        return NextResponse.json(
          {
            error: isSuspended
              ? "آپ کا اکاؤنٹ فی الحال معطل ہے۔ منتظم سے رابطہ کریں۔"
              : "اس اندراج کی اجازت نہیں ہے۔",
            code: isSuspended ? "MEMBER_SUSPENDED" : "FORBIDDEN",
          },
          { status: 403 }
        );
      }
      if (code === "P0001") {
        return NextResponse.json(
          {
            error: "مشن فی الحال موقوف یا مکمل ہو چکا ہے۔ نئے اندراجات بند ہیں۔",
            code: "MISSION_NOT_ACTIVE",
          },
          { status: 403 }
        );
      }
      if (code === "22023") {
        return NextResponse.json(
          { error: "درج کردہ تعداد یا معلومات درست نہیں ہیں۔", code: "INVALID_INPUT" },
          { status: 400 }
        );
      }
      if (code === "P0002") {
        return NextResponse.json(
          { error: "مشن یا رکن کا ریکارڈ نہیں ملا۔", code: "NOT_FOUND" },
          { status: 404 }
        );
      }
      console.error("submit_recitation RPC error:", error.message);
      return NextResponse.json(
        { error: "اندراج محفوظ کرنے میں عارضی خرابی پیدا ہوئی۔", code: "SERVER_ERROR" },
        { status: 500 }
      );
    }

    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error("Recitation POST error:", err);
    return NextResponse.json(
      { error: "سرور سے رابطہ منقطع ہو گیا۔", code: "NETWORK_ERROR" },
      { status: 500 }
    );
  }
}
