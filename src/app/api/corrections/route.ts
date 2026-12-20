import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { enforceRateLimit, requireAuthenticatedUser } from "@/lib/security/api";
import { createCorrectionRequestSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("correction_requests")
    .select(
      "id, member_id, entry_id, request_type, requested_quantity, reason, status, admin_note, created_at, reviewed_at"
    )
    .eq("member_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      { error: "درستگی کی درخواستیں لوڈ نہیں ہو سکیں۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    requests: (data ?? []).map((r) => ({
      ...r,
      requested_quantity:
        r.requested_quantity === null ? null : String(r.requested_quantity),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  const limited = await enforceRateLimit(
    request,
    "correction-request",
    20,
    3600,
    auth.user.id
  );
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط درخواست کا فارمیٹ۔" }, { status: 400 });
  }

  const parsed = createCorrectionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "درخواست کا ڈیٹا درست نہیں ہے۔" },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const { entryId, requestType, requestedQuantity, reason } = parsed.data;

  const { data, error } = await supabase
    .from("correction_requests")
    .insert({
      member_id: auth.user.id,
      entry_id: entryId,
      request_type: requestType,
      requested_quantity: requestType === "adjust" ? requestedQuantity : null,
      reason,
    })
    .select(
      "id, member_id, entry_id, request_type, requested_quantity, reason, status, admin_note, created_at, reviewed_at"
    )
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "اس اندراج کے لیے پہلے ہی ایک درخواست زیرِ غور ہے۔" },
        { status: 409 }
      );
    }
    if (error.code === "42501") {
      return NextResponse.json(
        { error: "آپ صرف اپنے قبول شدہ اندراج کی درستگی کی درخواست دے سکتے ہیں۔" },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { error: "درخواست جمع نہیں ہو سکی۔" },
      { status: 500 }
    );
  }

  return NextResponse.json({ request: data }, { status: 201 });
}
