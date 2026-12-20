import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = isSupabaseFullyConfigured();
  if (!configured) {
    return NextResponse.json(
      {
        status: "degraded",
        database: "not_configured",
        message: "Supabase environment variables are missing.",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }

  const startedAt = Date.now();
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase.rpc("get_public_mission_aggregate");

    if (error) {
      return NextResponse.json(
        {
          status: "error",
          database: "unreachable",
          latencyMs: Date.now() - startedAt,
          timestamp: new Date().toISOString(),
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: "ok",
      database: "connected",
      missionStatus: data?.status ?? "none",
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: "error",
        database: "unreachable",
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
