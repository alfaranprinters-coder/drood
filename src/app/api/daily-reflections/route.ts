import { NextResponse } from "next/server";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import {
  fetchActiveDailyReflections,
  getCurrentPktDate,
} from "@/lib/dailyReflections";
import type { DailyReflectionsPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const date = getCurrentPktDate();
  if (!isSupabaseFullyConfigured()) {
    return NextResponse.json(
      { date, items: [] } satisfies DailyReflectionsPayload,
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  try {
    const items = await fetchActiveDailyReflections();
    return NextResponse.json(
      { date, items } satisfies DailyReflectionsPayload,
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch {
    // Graceful empty fallback so the main Durood Shareef experience is never disrupted
    return NextResponse.json(
      { date, items: [] } satisfies DailyReflectionsPayload,
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
