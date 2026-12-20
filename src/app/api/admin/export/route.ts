import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";
import { buildCsvDocument } from "@/lib/security/csv";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  const type = request.nextUrl.searchParams.get("type") ?? "entries";
  const admin = createServiceRoleClient();
  const dateTag = new Date().toISOString().slice(0, 10);

  let csv = "";
  let filename = `durood-report-${dateTag}.csv`;

  if (type === "members") {
    const { data, error } = await admin.rpc("admin_get_member_stats", {
      p_admin_id: adminAuth.user.id,
    });
    if (error) {
      return NextResponse.json({ error: "رپورٹ تیار نہیں ہو سکی۔" }, { status: 500 });
    }
    filename = `durood-members-${dateTag}.csv`;
    csv = buildCsvDocument(
      [
        "Member UUID",
        "Display Name",
        "Status",
        "Total Recitations",
        "Accepted Entries",
        "Reversed Entries",
        "Last Submission At",
        "Registered At",
      ],
      (data ?? []).map((m: Record<string, unknown>) => [
        m.member_id,
        m.display_name,
        m.status,
        m.total_recitations,
        m.accepted_entries_count,
        m.reversed_entries_count,
        m.last_submission_at ?? "",
        m.created_at,
      ])
    );
  } else if (type === "daily") {
    const { data, error } = await admin.rpc("admin_get_datewise_report", {
      p_days: 365,
      p_admin_id: adminAuth.user.id,
    });
    if (error) {
      return NextResponse.json({ error: "رپورٹ تیار نہیں ہو سکی۔" }, { status: 500 });
    }
    filename = `durood-daily-${dateTag}.csv`;
    csv = buildCsvDocument(
      ["Date (UTC)", "Net Quantity", "Submissions Count", "Reversals Count", "Unique Members"],
      (data ?? []).map((r: Record<string, unknown>) => [
        r.report_date,
        r.net_quantity,
        r.submissions_count,
        r.reversals_count,
        r.unique_members,
      ])
    );
  } else {
    const { data, error } = await admin
      .from("recitation_entries")
      .select(
        "id, client_submission_id, member_id, mission_id, quantity, entry_type, status, reversed_entry_id, reason, client_submitted_at, server_created_at, profiles!recitation_entries_member_id_fkey(display_name)"
      )
      .order("server_created_at", { ascending: false })
      .limit(10000);

    if (error) {
      return NextResponse.json({ error: "رپورٹ تیار نہیں ہو سکی۔" }, { status: 500 });
    }

    filename = `durood-ledger-${dateTag}.csv`;
    csv = buildCsvDocument(
      [
        "Entry ID",
        "Client Submission UUID",
        "Member UUID",
        "Member Name",
        "Mission ID",
        "Quantity",
        "Entry Type",
        "Status",
        "Reversed Entry ID",
        "Reason",
        "Client Submitted At",
        "Server Created At",
      ],
      (data ?? []).map((row) => {
        const pRel = row.profiles as unknown as
          | { display_name?: string }
          | Array<{ display_name?: string }>
          | null;
        const memberName = Array.isArray(pRel)
          ? pRel[0]?.display_name ?? ""
          : pRel?.display_name ?? "";
        return [
          row.id,
          row.client_submission_id,
          row.member_id,
          memberName,
          row.mission_id,
          row.quantity,
          row.entry_type,
          row.status,
          row.reversed_entry_id ?? "",
          row.reason ?? "",
          row.client_submitted_at,
          row.server_created_at,
        ];
      })
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: adminAuth.user.id,
    actor_role: "admin",
    action: "report.exported",
    entity_type: "csv_export",
    entity_id: type,
    metadata: { filename },
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
