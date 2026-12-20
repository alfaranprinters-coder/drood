import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const admin = createServiceRoleClient();
  const startedAt = Date.now();

  const [
    aggregateRes,
    membersRes,
    datewiseRes,
    pendingCorrectionsRes,
    totalEntriesRes,
    suspendedMembersRes,
  ] = await Promise.all([
    admin.rpc("get_public_mission_aggregate"),
    admin.rpc("admin_get_member_stats", { p_admin_id: adminAuth.user.id }),
    admin.rpc("admin_get_datewise_report", {
      p_days: 30,
      p_admin_id: adminAuth.user.id,
    }),
    admin
      .from("correction_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    admin
      .from("recitation_entries")
      .select("id", { count: "exact", head: true })
      .eq("entry_type", "submission"),
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("status", "suspended"),
  ]);

  if (aggregateRes.error) {
    return NextResponse.json(
      { error: "مشن کا خلاصہ حاصل نہیں ہو سکا۔" },
      { status: 500 }
    );
  }

  const members = (membersRes.data ?? []).map((m: Record<string, unknown>) => ({
    ...m,
    total_recitations: String(m.total_recitations ?? "0"),
    accepted_entries_count: Number(m.accepted_entries_count ?? 0),
    reversed_entries_count: Number(m.reversed_entries_count ?? 0),
  }));

  const datewise = (datewiseRes.data ?? []).map((r: Record<string, unknown>) => ({
    ...r,
    net_quantity: String(r.net_quantity ?? "0"),
    submissions_count: Number(r.submissions_count ?? 0),
    reversals_count: Number(r.reversals_count ?? 0),
    unique_members: Number(r.unique_members ?? 0),
  }));

  return NextResponse.json({
    admin: {
      id: adminAuth.user.id,
      role: adminAuth.role,
    },
    aggregate: aggregateRes.data,
    members,
    datewise,
    metrics: {
      totalMembers: members.length,
      suspendedMembers: suspendedMembersRes.count ?? 0,
      totalSubmissions: totalEntriesRes.count ?? 0,
      pendingCorrections: pendingCorrectionsRes.count ?? 0,
    },
    health: {
      database: "connected",
      latencyMs: Date.now() - startedAt,
      serverTime: new Date().toISOString(),
    },
  });
}
