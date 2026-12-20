import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import { configMissingResponse } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isSupabaseFullyConfigured()) {
    return configMissingResponse();
  }

  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase.rpc("get_public_mission_aggregate");

    if (error) {
      return NextResponse.json(
        { error: "مشن کی مجموعی تفصیلات حاصل نہیں ہو سکیں۔" },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "ابھی کوئی فعال مشن ترتیب نہیں دیا گیا۔" },
        { status: 404 }
      );
    }

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch {
    return NextResponse.json(
      { error: "سرور سے رابطہ قائم نہیں ہو سکا۔" },
      { status: 500 }
    );
  }
}
