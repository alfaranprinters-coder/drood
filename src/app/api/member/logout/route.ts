import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!isSupabaseFullyConfigured()) {
    return NextResponse.json({ ok: true });
  }
  try {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
