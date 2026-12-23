"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Download,
  FileText,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import type {
  AdminAuditLog,
  AdminDatewiseRow,
  AdminMemberStat,
  CorrectionRequestItem,
  MissionAggregate,
  MissionStatus,
} from "@/lib/types";
import { formatCount, formatDateTime } from "@/lib/ledger";
import { AdminDailyReflectionsPanel } from "@/components/AdminDailyReflectionsPanel";
import { AdminTodayReportPanel } from "@/components/AdminTodayReportPanel";
import { AdminChangePasswordCard } from "@/components/AdminChangePasswordCard";
import { AppLogo } from "@/components/AppLogo";
import { BrandWordmark } from "@/components/BrandWordmark";

type AdminTab =
  | "overview"
  | "today"
  | "mission"
  | "reflections"
  | "members"
  | "ledger"
  | "corrections"
  | "admins"
  | "audit";

interface AdminUserRow {
  user_id: string;
  email: string;
  role: "admin" | "super_admin";
  is_active: boolean;
  display_label: string | null;
  created_at: string;
  is_self: boolean;
}

const ZIKR_TEMPLATES: Array<{
  label: string;
  title: string;
  description: string;
  duroodTextAr: string;
}> = [
  {
    label: "درود و سلام",
    title: "اصلاح و ارشاد",
    description: "اجتماعی طور پر درود و سلام پڑھنے اور ایک مرکزی ہدف کی طرف آگے بڑھنے کی بابرکت کاوش۔",
    duroodTextAr: "اللھم صل و سلم و بارک علی سیدنا محمد",
  },
  {
    label: "درود ابراہیمی",
    title: "اصلاح و ارشاد",
    description: "اجتماعی طور پر درود ابراہیمی پڑھنے اور ایک مرکزی ہدف کی طرف آگے بڑھنے کی بابرکت کاوش۔",
    duroodTextAr:
      "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ ۝ اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ",
  },
  {
    label: "مختصر درود شریف",
    title: "مختصر درود شریف مہم",
    description: "کثرت سے درود شریف پڑھنے کی اجتماعی کاوش۔ ہر رکن کا اندراج محفوظ اور نجی رہتا ہے۔",
    duroodTextAr: "صَلَّى اللَّهُ عَلَيْهِ وَآلِهِ وَسَلَّمَ",
  },
  {
    label: "استغفار",
    title: "اجتماعی استغفار مشن",
    description: "توبہ و استغفار کی اجتماعی کاوش۔ ہر رکن اپنی پڑھی ہوئی تعداد محفوظ طریقے سے شامل کرے۔",
    duroodTextAr: "أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ",
  },
  {
    label: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
    title: "تسبیح و تحمید مشن",
    description: "اجتماعی طور پر اللہ کی حمد و ثنا بیان کرنے کی بابرکت مہم۔",
    duroodTextAr: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ سُبْحَانَ اللَّهِ الْعَظِيمِ",
  },
  {
    label: "کلمہ طیبہ",
    title: "کلمہ طیبہ مشن",
    description: "اجتماعی طور پر کلمہ طیبہ کے ورد کی بابرکت کاوش۔",
    duroodTextAr: "لَا إِلَٰهَ إِلَّا اللَّهُ مُحَمَّدٌ رَسُولُ اللَّهِ",
  },
];

const TARGET_PRESETS = [10000, 100000, 313000, 1000000, 10000000];

interface LedgerAdminEntry {
  id: string;
  client_submission_id: string;
  member_id: string;
  member_name: string;
  quantity: string;
  entry_type: "submission" | "reversal" | "adjustment";
  status: "accepted" | "reversed";
  reason: string | null;
  server_created_at: string;
}

interface OverviewPayload {
  admin: {
    id: string;
    role: "admin" | "super_admin";
  };
  aggregate: MissionAggregate;
  members: AdminMemberStat[];
  datewise: AdminDatewiseRow[];
  metrics: {
    totalMembers: number;
    suspendedMembers: number;
    totalSubmissions: number;
    pendingCorrections: number;
  };
  health: {
    database: string;
    latencyMs: number;
    serverTime: string;
  };
}

export function AdminDashboardClient() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [entries, setEntries] = useState<LedgerAdminEntry[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRequestItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminLabel, setNewAdminLabel] = useState("");
  const [newAdminRole, setNewAdminRole] = useState<"admin" | "super_admin">("admin");
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Mission edit form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duroodTextAr, setDuroodTextAr] = useState("");
  const [targetCount, setTargetCount] = useState("");
  const [missionStatus, setMissionStatus] = useState<MissionStatus>("active");
  const [savingMission, setSavingMission] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const ovRes = await fetch("/api/admin/overview", { cache: "no-store" });
      if (ovRes.status === 401 || ovRes.status === 403) {
        router.replace("/admin/login");
        return;
      }
      if (!ovRes.ok) {
        setMessage({ kind: "err", text: "منتظم ڈیٹا لوڈ نہیں ہو سکا۔" });
        return;
      }

      const ovData = (await ovRes.json()) as OverviewPayload;
      setOverview(ovData);
      setTitle(ovData.aggregate.title);
      setDescription(ovData.aggregate.description);
      setDuroodTextAr(ovData.aggregate.durood_text_ar);
      setTargetCount(ovData.aggregate.target_count);
      setMissionStatus(ovData.aggregate.status);

      const [enRes, coRes, auRes, adRes] = await Promise.all([
        fetch("/api/admin/entries?limit=100", { cache: "no-store" }),
        fetch("/api/admin/corrections", { cache: "no-store" }),
        fetch("/api/admin/audit-logs", { cache: "no-store" }),
        ovData.admin?.role === "super_admin"
          ? fetch("/api/admin/admins", { cache: "no-store" })
          : Promise.resolve(null),
      ]);

      if (enRes.ok) setEntries((await enRes.json()).entries ?? []);
      if (coRes.ok) setCorrections((await coRes.json()).requests ?? []);
      if (auRes.ok) setAuditLogs((await auRes.json()).logs ?? []);
      if (adRes?.ok) setAdminUsers((await adRes.json()).admins ?? []);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveMission = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSavingMission(true);
    try {
      const numericTarget = Number(targetCount.replace(/[,\s]/g, ""));
      const res = await fetch("/api/admin/mission", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          missionId: overview?.aggregate.mission_id,
          title,
          description,
          duroodTextAr,
          targetCount: numericTarget,
          status: missionStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ kind: "err", text: data.error || "تبدیلیاں محفوظ نہ ہو سکیں۔" });
        return;
      }
      setMessage({ kind: "ok", text: "مشن کی ترتیبات کامیابی سے محفوظ ہو گئیں۔" });
      await loadAll();
    } finally {
      setSavingMission(false);
    }
  };

  const handleToggleMemberStatus = async (member: AdminMemberStat) => {
    const nextStatus = member.status === "active" ? "suspended" : "active";
    const reason =
      nextStatus === "suspended"
        ? window.prompt(`"${member.display_name}" کو معطل کرنے کی وجہ درج کریں:`) ?? ""
        : "";
    if (nextStatus === "suspended" && reason === null) return;

    const res = await fetch(`/api/admin/members/${member.member_id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus, reason: reason || undefined }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ kind: "err", text: data.error || "کارروائی ناکام ہوئی۔" });
      return;
    }
    setMessage({
      kind: "ok",
      text:
        nextStatus === "suspended"
          ? `${member.display_name} کو معطل کر دیا گیا۔`
          : `${member.display_name} کو دوبارہ بحال کر دیا گیا۔`,
    });
    await loadAll();
  };

  const handleReverseEntry = async (entry: LedgerAdminEntry) => {
    const reason = window.prompt(
      `${formatCount(entry.quantity)} درود شریف کے اندراج کی واپسی کی وجہ درج کریں:`
    );
    if (!reason || reason.trim().length < 3) return;

    const res = await fetch(`/api/admin/entries/${entry.id}/reverse`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ kind: "err", text: data.error || "واپسی ناکام ہوئی۔" });
      return;
    }
    setMessage({
      kind: "ok",
      text: "آڈٹ شدہ واپسی اندراج (Reversal) کامیابی سے شامل کر دیا گیا۔",
    });
    await loadAll();
  };

  const handleReviewCorrection = async (
    reqItem: CorrectionRequestItem,
    decision: "approve" | "reject"
  ) => {
    const promptText =
      decision === "approve"
        ? "منظوری کا نوٹ/وجہ درج کریں (کم از کم 3 حروف):"
        : "مسترد کرنے کی وجہ درج کریں:";
    const adminNote = window.prompt(promptText);
    if (adminNote === null) return;
    if (decision === "approve" && adminNote.trim().length < 3) {
      setMessage({ kind: "err", text: "منظوری کے لیے مختصر نوٹ ضروری ہے۔" });
      return;
    }

    const res = await fetch(`/api/admin/corrections/${reqItem.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, adminNote: adminNote.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ kind: "err", text: data.error || "فیصلہ محفوظ نہیں ہو سکا۔" });
      return;
    }
    setMessage({
      kind: "ok",
      text: decision === "approve" ? "درخواست منظور کر لی گئی۔" : "درخواست مسترد کر دی گئی۔",
    });
    await loadAll();
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setAddingAdmin(true);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newAdminEmail.trim(),
          password: newAdminPassword,
          displayLabel: newAdminLabel.trim() || undefined,
          role: newAdminRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ kind: "err", text: data.error || "ایڈمن شامل نہیں ہو سکا" });
        return;
      }
      setNewAdminEmail("");
      setNewAdminPassword("");
      setNewAdminLabel("");
      setNewAdminRole("admin");
      setMessage({ kind: "ok", text: `${data.admin?.email} ایڈمن بن گیا` });
      await loadAll();
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleToggleAdminActive = async (target: AdminUserRow) => {
    const res = await fetch(`/api/admin/admins/${target.user_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !target.is_active }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ kind: "err", text: data.error || "تبدیلی ناکام" });
      return;
    }
    setMessage({
      kind: "ok",
      text: !target.is_active ? "ایڈمن فعال کر دیا گیا" : "ایڈمن معطل کر دیا گیا",
    });
    await loadAll();
  };

  const handleLogout = async () => {
    await fetch("/api/member/logout", { method: "POST" }).catch(() => {});
    router.push("/admin/login");
    router.refresh();
  };

  const handlePanelNotify = useCallback(
    (msg: { kind: "ok" | "err"; text: string }) => {
      setMessage(msg);
    },
    []
  );

  if (loading && !overview) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9f7] text-sm text-[#41594c]">
        <RefreshCw className="ml-2 h-4 w-4 animate-spin text-[#0f5132]" />
        منتظم پینل لوڈ ہو رہا ہے...
      </div>
    );
  }

  if (!overview) return null;

  const tabs: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: "overview", label: "جائزہ" },
    { id: "today", label: "آج کی رپورٹ" },
    { id: "mission", label: "ذکر و ہدف" },
    { id: "reflections", label: "روزانہ کا پیغام" },
    { id: "members", label: "اراکین", badge: overview.metrics.totalMembers },
    { id: "ledger", label: "کھاتہ" },
    {
      id: "corrections",
      label: "درخواستیں",
      badge: overview.metrics.pendingCorrections,
    },
    ...(overview.admin?.role === "super_admin"
      ? [{ id: "admins" as AdminTab, label: "ایڈمنز", badge: adminUsers.length }]
      : []),
    { id: "audit", label: "لاگ" },
  ];

  return (
    <div className="min-h-screen bg-[#f6f9f7]">
      <header className="border-b border-[#dfe8e2] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <AppLogo size={42} priority />
            <BrandWordmark variant="emerald" height={32} priority />
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-lg border border-[#dfe8e2] px-3 py-1.5 text-xs font-semibold text-[#0f5132] hover:bg-[#e9f5ee]"
            >
              عوامی صفحہ
            </Link>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#dfe8e2] px-3 py-1.5 text-xs font-semibold text-[#0f2419] hover:bg-[#f6f9f7]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              تازہ کریں
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              لاگ آؤٹ
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 sm:px-6">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
                activeTab === tab.id
                  ? "border-[#0f5132] text-[#0f5132]"
                  : "border-transparent text-[#41594c] hover:text-[#0f2419]"
              }`}
            >
              {tab.label}
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="font-sans rounded-full bg-[#e9f5ee] px-1.5 py-0.5 text-[10px] font-bold text-[#0f5132] tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {message && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
              message.kind === "ok"
                ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* OVERVIEW & REPORTS TAB */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#dfe8e2] bg-white p-5">
                <div className="text-xs text-[#41594c]">مکمل شدہ تعداد</div>
                <div className="font-sans mt-1.5 text-2xl font-bold text-[#0f5132] tabular-nums">
                  {formatCount(overview.aggregate.total_completed)}
                </div>
                <div className="font-sans mt-1 text-xs text-[#6b7d72] tabular-nums">
                  ہدف: {formatCount(overview.aggregate.target_count)}
                </div>
              </div>
              <div className="rounded-2xl border border-[#dfe8e2] bg-white p-5">
                <div className="text-xs text-[#41594c]">کل اراکین</div>
                <div className="font-sans mt-1.5 text-2xl font-bold text-[#0f2419] tabular-nums">
                  {formatCount(overview.metrics.totalMembers)}
                </div>
                <div className="mt-1 text-xs text-[#6b7d72]">
                  معطل: {overview.metrics.suspendedMembers}
                </div>
              </div>
              <div className="rounded-2xl border border-[#dfe8e2] bg-white p-5">
                <div className="text-xs text-[#41594c]">کل اندراجات</div>
                <div className="font-sans mt-1.5 text-2xl font-bold text-[#0f2419] tabular-nums">
                  {formatCount(overview.metrics.totalSubmissions)}
                </div>
                <div className="mt-1 text-xs text-[#6b7d72]">
                  زیرِ غور اصلاحات: {overview.metrics.pendingCorrections}
                </div>
              </div>
              <div className="rounded-2xl border border-[#dfe8e2] bg-white p-5">
                <div className="flex items-center gap-1.5 text-xs text-[#41594c]">
                  <Activity className="h-3.5 w-3.5 text-[#0f5132]" />
                  سسٹم کی صحت
                </div>
                <div className="mt-1.5 text-lg font-bold text-[#0f5132]">فعال اور محفوظ</div>
                <div className="font-sans mt-1 text-xs text-[#6b7d72] tabular-nums">
                  DB Latency: {overview.health.latencyMs} ms
                </div>
              </div>
            </div>

            {/* CSV Exports */}
            <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
              <h2 className="text-base font-bold text-[#0f2419]">CSV</h2>
              <div className="mt-3 flex flex-wrap gap-3">
                <a
                  href="/api/admin/export?type=entries"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f5132] px-4 py-2 text-xs font-bold text-white hover:bg-[#0b3d26]"
                >
                  <Download className="h-3.5 w-3.5" />
                  مکمل کھاتہ (Ledger CSV)
                </a>
                <a
                  href="/api/admin/export?type=members"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#0f5132]/30 bg-white px-4 py-2 text-xs font-bold text-[#0f5132] hover:bg-[#e9f5ee]"
                >
                  <Users className="h-3.5 w-3.5" />
                  اراکین کی رپورٹ (CSV)
                </a>
                <a
                  href="/api/admin/export?type=daily"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#0f5132]/30 bg-white px-4 py-2 text-xs font-bold text-[#0f5132] hover:bg-[#e9f5ee]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  تاریخ وار رپورٹ (CSV)
                </a>
              </div>
            </section>

            {/* Date-wise Report */}
            <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
              <h2 className="mb-4 text-base font-bold text-[#0f2419]">
                تاریخ وار خلاصہ (آخری 30 دن)
              </h2>
              {overview.datewise.length === 0 ? (
                <p className="text-xs text-[#41594c]">ابھی تک کوئی تاریخ وار ریکارڈ نہیں ہے۔</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="border-b border-[#dfe8e2] text-[#41594c]">
                        <th className="py-2.5 font-semibold">تاریخ</th>
                        <th className="py-2.5 font-semibold">خالص تعداد</th>
                        <th className="py-2.5 font-semibold">اندراجات</th>
                        <th className="py-2.5 font-semibold">واپسیاں</th>
                        <th className="py-2.5 font-semibold">فعال اراکین</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef3f0]">
                      {overview.datewise.map((row) => (
                        <tr key={row.report_date}>
                          <td dir="ltr" className="font-sans py-2.5 text-right tabular-nums">
                            {row.report_date}
                          </td>
                          <td className="font-sans py-2.5 font-bold text-[#0f5132] tabular-nums">
                            {formatCount(row.net_quantity)}
                          </td>
                          <td className="font-sans py-2.5 tabular-nums">{row.submissions_count}</td>
                          <td className="font-sans py-2.5 tabular-nums">{row.reversals_count}</td>
                          <td className="font-sans py-2.5 tabular-nums">{row.unique_members}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* MISSION / ZIKR CONFIGURATION TAB */}
        {activeTab === "mission" && (
          <section className="surface-card rounded-3xl p-4 sm:p-6">
            <h2 className="text-base font-bold text-[#0f2419]">ذکر و ہدف</h2>

            <div className="mt-4 flex flex-wrap gap-2">
              {ZIKR_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setTitle(tpl.title);
                    setDescription(tpl.description);
                    setDuroodTextAr(tpl.duroodTextAr);
                  }}
                  className="min-h-[38px] rounded-xl border border-[#b8dcc6] bg-[#f8fbf9] px-3 py-1.5 text-xs font-semibold text-[#0f5132] transition hover:bg-[#e9f5ee] active:scale-[0.98]"
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSaveMission} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#0f2419]">
                    مشن / ذکر کا عنوان
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثلاً: اصلاح و ارشاد"
                    className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0f2419]">
                    مرکزی ہدف (تعداد)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    required
                    value={targetCount}
                    onChange={(e) => setTargetCount(e.target.value)}
                    className="font-sans mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-base font-bold tabular-nums focus:border-[#0f5132] focus:outline-none"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {TARGET_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTargetCount(String(preset))}
                        className="font-sans rounded-lg border border-[#dde7e0] bg-[#f6f9f7] px-2.5 py-1 text-[11px] font-semibold text-[#0f5132] tabular-nums hover:border-[#0f5132] hover:bg-[#e9f5ee]"
                      >
                        {formatCount(preset)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0f2419]">مشن کی تفصیل</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0f2419]">
                  درود شریف یا ذکر کا مستند عربی متن
                </label>
                <textarea
                  lang="ar"
                  dir="rtl"
                  required
                  rows={4}
                  value={duroodTextAr}
                  onChange={(e) => setDuroodTextAr(e.target.value)}
                  className="font-arabic mt-1.5 w-full rounded-2xl border border-[#cbd7d0] px-4 py-3 text-xl focus:border-[#0f5132] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0f2419]">مشن کی حیثیت</label>
                <select
                  value={missionStatus}
                  onChange={(e) => setMissionStatus(e.target.value as MissionStatus)}
                  className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#cbd7d0] bg-white px-4 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:w-64 sm:text-sm"
                >
                  <option value="active">فعال (Active)</option>
                  <option value="paused">عارضی موقوف (Paused)</option>
                  <option value="completed">مکمل (Completed)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={savingMission}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0b3d26] active:scale-[0.99] disabled:opacity-60 sm:w-auto"
              >
                <Save className="h-4 w-4" />
                {savingMission ? "محفوظ ہو رہا ہے..." : "تبدیلیاں محفوظ کریں"}
              </button>
            </form>
          </section>
        )}

        {/* MEMBERS TAB */}
        {activeTab === "members" && (
          <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
            <h2 className="mb-4 text-base font-bold text-[#0f2419]">
              تمام اراکین اور ان کا حصہ
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-[#dfe8e2] text-[#41594c]">
                    <th className="py-2.5 font-semibold">نام</th>
                    <th className="py-2.5 font-semibold">کل تلاوت</th>
                    <th className="py-2.5 font-semibold">اندراجات</th>
                    <th className="py-2.5 font-semibold">واپسیاں</th>
                    <th className="py-2.5 font-semibold">حیثیت</th>
                    <th className="py-2.5 font-semibold">عمل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef3f0]">
                  {overview.members.map((m) => (
                    <tr key={m.member_id}>
                      <td className="py-3 font-semibold text-[#0f2419]">{m.display_name}</td>
                      <td className="font-sans py-3 font-bold text-[#0f5132] tabular-nums">
                        {formatCount(m.total_recitations)}
                      </td>
                      <td className="font-sans py-3 tabular-nums">{m.accepted_entries_count}</td>
                      <td className="font-sans py-3 tabular-nums">{m.reversed_entries_count}</td>
                      <td className="py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            m.status === "active"
                              ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                              : "border-red-200 bg-red-50 text-red-800"
                          }`}
                        >
                          {m.status === "active" ? "فعال" : "معطل"}
                        </span>
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleMemberStatus(m)}
                          className="rounded-lg border border-[#dfe8e2] px-2.5 py-1 text-[11px] font-semibold text-[#0f2419] hover:bg-[#f6f9f7]"
                        >
                          {m.status === "active" ? "معطل کریں" : "بحال کریں"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* LEDGER TAB */}
        {activeTab === "ledger" && (
          <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
            <h2 className="mb-4 text-base font-bold text-[#0f2419]">
              حالیہ اندراجات (Immutable Ledger)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-[#dfe8e2] text-[#41594c]">
                    <th className="py-2.5 font-semibold">رکن</th>
                    <th className="py-2.5 font-semibold">تعداد</th>
                    <th className="py-2.5 font-semibold">قسم</th>
                    <th className="py-2.5 font-semibold">وقت</th>
                    <th className="py-2.5 font-semibold">حیثیت</th>
                    <th className="py-2.5 font-semibold">عمل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef3f0]">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-3 font-medium text-[#0f2419]">{entry.member_name}</td>
                      <td
                        className={`font-sans py-3 font-bold tabular-nums ${
                          entry.entry_type === "reversal" ? "text-red-700" : "text-[#0f5132]"
                        }`}
                      >
                        {formatCount(entry.quantity)}
                      </td>
                      <td className="py-3">
                        {entry.entry_type === "submission"
                          ? "اندراج"
                          : entry.entry_type === "reversal"
                          ? "واپسی"
                          : "درستگی"}
                      </td>
                      <td className="py-3 text-[#41594c]">
                        {formatDateTime(entry.server_created_at)}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            entry.status === "reversed"
                              ? "border-amber-200 bg-amber-50 text-amber-900"
                              : "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                          }`}
                        >
                          {entry.status === "reversed" ? "واپس شدہ" : "قبول شدہ"}
                        </span>
                      </td>
                      <td className="py-3">
                        {entry.entry_type === "submission" && entry.status === "accepted" && (
                          <button
                            type="button"
                            onClick={() => void handleReverseEntry(entry)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            واپس کریں
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* CORRECTIONS TAB */}
        {activeTab === "corrections" && (
          <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
            <h2 className="mb-4 text-base font-bold text-[#0f2419]">درستگی کی درخواستیں</h2>
            {corrections.length === 0 ? (
              <p className="text-xs text-[#41594c]">اس وقت کوئی درخواست موجود نہیں ہے۔</p>
            ) : (
              <div className="divide-y divide-[#eef3f0]">
                {corrections.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-[#0f2419]">
                        {req.member_name} — اصل تعداد:{" "}
                        <span className="font-sans text-[#0f5132] tabular-nums">
                          {formatCount(req.entry_quantity || "0")}
                        </span>
                        {req.request_type === "adjust" && req.requested_quantity && (
                          <span> ← نئی تعداد: {formatCount(req.requested_quantity)}</span>
                        )}
                      </div>
                      <div className="text-[#41594c]">وجہ: {req.reason}</div>
                      {req.admin_note && (
                        <div className="text-[#0f5132]">نوٹ: {req.admin_note}</div>
                      )}
                    </div>

                    {req.status === "pending" ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReviewCorrection(req, "approve")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0f5132] px-3 py-1.5 font-semibold text-white hover:bg-[#0b3d26]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          منظور
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewCorrection(req, "reject")}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          مسترد
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                          req.status === "approved"
                            ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                            : "border-red-200 bg-red-50 text-red-800"
                        }`}
                      >
                        {req.status === "approved" ? "منظور" : "مسترد"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ADMINS TAB (super_admin only) */}
        {activeTab === "admins" && overview.admin?.role === "super_admin" && (
          <div className="space-y-4">
            <AdminChangePasswordCard onNotify={handlePanelNotify} />
            <section className="surface-card rounded-3xl p-4 sm:p-6">
              <h2 className="mb-4 text-base font-bold text-[#0f2419]">نیا ایڈمن</h2>
              <form onSubmit={handleAddAdmin} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="font-sans min-h-[48px] rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:text-sm"
                />
                <input
                  type="password"
                  dir="ltr"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="پاس ورڈ (نئے اکاؤنٹ کے لیے، کم از کم 8 حروف)"
                  className="font-sans min-h-[48px] rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:text-sm"
                />
                <input
                  type="text"
                  value={newAdminLabel}
                  onChange={(e) => setNewAdminLabel(e.target.value)}
                  placeholder="نام (اختیاری)"
                  className="min-h-[48px] rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:text-sm"
                />
                <select
                  value={newAdminRole}
                  onChange={(e) => setNewAdminRole(e.target.value as "admin" | "super_admin")}
                  className="min-h-[48px] rounded-2xl border border-[#cbd7d0] bg-white px-4 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:text-sm"
                >
                  <option value="admin">ایڈمن</option>
                  <option value="super_admin">سپر ایڈمن</option>
                </select>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addingAdmin}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#0b3d26] disabled:opacity-60 sm:w-auto"
                  >
                    <UserPlus className="h-4 w-4" />
                    {addingAdmin ? "..." : "ایڈمن بنائیں"}
                  </button>
                </div>
              </form>
            </section>

            <section className="surface-card rounded-3xl p-4 sm:p-6">
              <h2 className="mb-3 text-base font-bold text-[#0f2419]">ایڈمنز</h2>
              <div className="divide-y divide-[#eef3f0] text-xs">
                {adminUsers.map((adm) => (
                  <div
                    key={adm.user_id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <div dir="ltr" className="font-sans text-right text-sm font-semibold text-[#0f2419]">
                        {adm.email}
                      </div>
                      <div className="mt-0.5 text-[#41594c]">
                        {adm.display_label ? `${adm.display_label} • ` : ""}
                        {adm.role === "super_admin" ? "سپر ایڈمن" : "ایڈمن"}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                          adm.is_active
                            ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                            : "border-red-200 bg-red-50 text-red-800"
                        }`}
                      >
                        {adm.is_active ? "فعال" : "معطل"}
                      </span>
                      {!adm.is_self && (
                        <button
                          type="button"
                          onClick={() => void handleToggleAdminActive(adm)}
                          className="min-h-[34px] rounded-xl border border-[#dde7e0] px-3 py-1 font-semibold text-[#0f2419] hover:bg-[#f6f9f7]"
                        >
                          {adm.is_active ? "معطل" : "فعال"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TODAY'S MEMBER REPORT TAB */}
        {activeTab === "today" && <AdminTodayReportPanel />}

        {/* DAILY REFLECTIONS TAB */}
        {activeTab === "reflections" && (
          <AdminDailyReflectionsPanel onNotify={handlePanelNotify} />
        )}

        {/* AUDIT LOG TAB */}
        {activeTab === "audit" && (
          <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
            <h2 className="mb-4 text-base font-bold text-[#0f2419]">آڈٹ لاگ (غیر متغیر ریکارڈ)</h2>
            <div className="divide-y divide-[#eef3f0] text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span dir="ltr" className="font-mono font-semibold text-[#0f5132]">
                      {log.action}
                    </span>
                    <span className="mr-2 text-[#41594c]">
                      ({log.actor_role} • {log.entity_type})
                    </span>
                  </div>
                  <div className="text-[#6b7d72]">{formatDateTime(log.created_at)}</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
