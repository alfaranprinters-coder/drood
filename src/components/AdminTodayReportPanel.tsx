"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, RefreshCw, Sparkles, Users } from "lucide-react";
import { formatCount, formatDateTime } from "@/lib/ledger";
import { getCurrentPktDate } from "@/lib/dailyReflectionsShared";

interface TodayMemberRow {
  member_id: string;
  display_name: string;
  member_status: string;
  total_quantity: string;
  entries_count: number;
  last_entry_at: string;
}

interface TodayReportPayload {
  date: string;
  today: string;
  grand_total: string;
  active_members_count: number;
  total_entries: number;
  rows: TodayMemberRow[];
}

export function AdminTodayReportPanel() {
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getCurrentPktDate()
  );
  const [report, setReport] = useState<TodayReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async (dateStr: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/today-report?date=${encodeURIComponent(dateStr)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "رپورٹ لوڈ نہیں ہو سکی۔");
        return;
      }
      setReport(data as TodayReportPayload);
    } catch {
      setError("سرور سے رابطہ نہیں ہو سکا۔");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(selectedDate);
  }, [loadReport, selectedDate]);

  const isToday = report ? report.date === report.today : true;

  return (
    <div className="space-y-5">
      {/* Date Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dfe8e2] bg-white p-4 sm:p-5">
        <div>
          <h2 className="text-base font-bold text-[#0f2419]">
            {isToday ? "آج کس نے کتنا درود پڑھا" : `${selectedDate} کی رپورٹ`}
          </h2>
          <p className="mt-0.5 text-xs text-[#41594c]">
            پاکستان کے وقت کے مطابق ہر رکن کی دن بھر کی کل تسبیح (زیادہ سے کم ترتیب)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Calendar className="pointer-events-none absolute right-3 h-4 w-4 text-[#0f5132]" />
            <input
              type="date"
              dir="ltr"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="font-sans min-h-[40px] rounded-xl border border-[#cbd7d0] bg-[#fafcfb] pr-9 pl-3 text-xs font-semibold text-[#0f2419] focus:border-[#0f5132] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(getCurrentPktDate())}
            className="min-h-[40px] rounded-xl border border-[#b8dcc6] bg-[#e9f5ee] px-3.5 text-xs font-bold text-[#0f5132] hover:bg-[#dceee3]"
          >
            آج
          </button>
          <button
            type="button"
            onClick={() => void loadReport(selectedDate)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#dfe8e2] bg-white px-3 text-xs font-semibold text-[#0f2419] hover:bg-[#f6f9f7]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            تازہ کریں
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      {report && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="rounded-2xl border border-[#b8dcc6] bg-gradient-to-br from-[#0f5132] to-[#0b3b24] p-5 text-white">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e9d29b]">
              <Sparkles className="h-3.5 w-3.5" />
              {isToday ? "آج کا کل درود شریف" : "اس دن کا کل درود شریف"}
            </div>
            <div className="font-sans mt-1.5 text-3xl font-bold tabular-nums">
              {formatCount(report.grand_total)}
            </div>
          </div>

          <div className="rounded-2xl border border-[#dfe8e2] bg-white p-5">
            <div className="flex items-center gap-1.5 text-xs text-[#41594c]">
              <Users className="h-3.5 w-3.5 text-[#0f5132]" />
              حصہ لینے والے اراکین
            </div>
            <div className="font-sans mt-1.5 text-3xl font-bold text-[#0f2419] tabular-nums">
              {formatCount(report.active_members_count)}
            </div>
          </div>

          <div className="rounded-2xl border border-[#dfe8e2] bg-white p-5">
            <div className="text-xs text-[#41594c]">کل اندراجات</div>
            <div className="font-sans mt-1.5 text-3xl font-bold text-[#0f2419] tabular-nums">
              {formatCount(report.total_entries)}
            </div>
          </div>
        </div>
      )}

      {/* Member Breakdown Table */}
      <section className="rounded-2xl border border-[#dfe8e2] bg-white p-4 sm:p-6">
        {loading && !report ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#41594c]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#0f5132]" />
            رپورٹ لوڈ ہو رہی ہے...
          </div>
        ) : !report || report.rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cbd7d0] bg-[#fafcfb] px-4 py-12 text-center text-xs text-[#41594c]">
            اس تاریخ میں ابھی تک کسی رکن نے درود شریف درج نہیں کیا۔
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#dfe8e2] text-[#41594c]">
                  <th className="py-3 pr-2 font-semibold">#</th>
                  <th className="py-3 font-semibold">رکن کا نام</th>
                  <th className="py-3 font-semibold">پڑھا ہوا درود</th>
                  <th className="py-3 font-semibold">مرتبہ</th>
                  <th className="py-3 pl-2 font-semibold">آخری وقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef3f0]">
                {report.rows.map((row, idx) => (
                  <tr key={row.member_id} className="hover:bg-[#f8fbf9]">
                    <td className="font-sans py-3 pr-2 font-bold text-[#7c5d1e] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 font-bold text-[#0f2419]">
                      {row.display_name}
                      {row.member_status === "suspended" && (
                        <span className="mr-2 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                          معطل
                        </span>
                      )}
                    </td>
                    <td className="font-sans py-3 text-base font-bold text-[#0f5132] tabular-nums">
                      {formatCount(row.total_quantity)}
                    </td>
                    <td className="font-sans py-3 text-[#41594c] tabular-nums">
                      {row.entries_count}
                    </td>
                    <td className="py-3 pl-2 text-xs text-[#6b7d72]">
                      {formatDateTime(row.last_entry_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
