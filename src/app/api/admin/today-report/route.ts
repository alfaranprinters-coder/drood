import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { getCurrentPktDate } from "@/lib/dailyReflectionsShared";

export const dynamic = "force-dynamic";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Computes UTC start/end ISO strings covering a single calendar day in Asia/Karachi (UTC+05:00).
 * Pakistan does not observe daylight saving time.
 */
function getPktDayUtcBounds(dateStr: string): { startIso: string; endIso: string } {
  const start = new Date(`${dateStr}T00:00:00.000+05:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const { searchParams } = new URL(request.url);
  const requestedDate = searchParams.get("date")?.trim();
  const reportDate =
    requestedDate && ISO_DATE_RE.test(requestedDate)
      ? requestedDate
      : getCurrentPktDate();

  const { startIso, endIso } = getPktDayUtcBounds(reportDate);
  const admin = createServiceRoleClient();

  const { data: entries, error } = await admin
    .from("recitation_entries")
    .select(
      "id, member_id, quantity, entry_type, status, server_created_at, profiles(display_name, status)"
    )
    .gte("server_created_at", startIso)
    .lt("server_created_at", endIso)
    .order("server_created_at", { ascending: false })
    .limit(5000);

  if (error) {
    return NextResponse.json(
      { error: "آج کی رپورٹ لوڈ نہیں ہو سکی۔" },
      { status: 500 }
    );
  }

  type MemberAgg = {
    member_id: string;
    display_name: string;
    member_status: string;
    total_quantity: bigint;
    entries_count: number;
    last_entry_at: string;
  };

  const map = new Map<string, MemberAgg>();
  let grandTotal = BigInt(0);
  let totalEntries = 0;

  for (const row of entries ?? []) {
    if (row.status === "reversed") continue;
    const qty = BigInt(String(row.quantity ?? "0"));
    if (row.entry_type === "reversal") {
      // Signed reversal reduces total; skip if already handled by status check
      grandTotal -= qty;
    } else {
      grandTotal += qty;
    }
    totalEntries += 1;

    const memberId = String(row.member_id);
    const profileRaw = row.profiles as
      | { display_name?: string; status?: string }
      | Array<{ display_name?: string; status?: string }>
      | null;
    const profile = Array.isArray(profileRaw) ? profileRaw[0] : profileRaw;

    const existing = map.get(memberId);
    const delta = row.entry_type === "reversal" ? -qty : qty;

    if (existing) {
      existing.total_quantity += delta;
      existing.entries_count += 1;
      if (row.server_created_at > existing.last_entry_at) {
        existing.last_entry_at = row.server_created_at;
      }
    } else {
      map.set(memberId, {
        member_id: memberId,
        display_name: profile?.display_name || "نامعلوم رکن",
        member_status: profile?.status || "active",
        total_quantity: delta,
        entries_count: 1,
        last_entry_at: row.server_created_at,
      });
    }
  }

  const rows = Array.from(map.values())
    .sort((a, b) => (b.total_quantity > a.total_quantity ? 1 : b.total_quantity < a.total_quantity ? -1 : 0))
    .map((r) => ({
      member_id: r.member_id,
      display_name: r.display_name,
      member_status: r.member_status,
      total_quantity: r.total_quantity.toString(),
      entries_count: r.entries_count,
      last_entry_at: r.last_entry_at,
    }));

  return NextResponse.json({
    date: reportDate,
    today: getCurrentPktDate(),
    grand_total: grandTotal.toString(),
    active_members_count: rows.length,
    total_entries: totalEntries,
    rows,
  });
}
