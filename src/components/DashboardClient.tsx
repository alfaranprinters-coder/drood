"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import type {
  CorrectionRequestItem,
  MemberDashboardSummary,
  MissionAggregate,
  RecitationEntry,
  SyncState,
} from "@/lib/types";
import type { PendingSubmissionRecord, SyncedEntryRecord } from "@/lib/offline/db";
import {
  cacheMemberSummary,
  cachePublicAggregate,
  dismissPermanentFailedSubmission,
  enqueueLocalSubmission,
  getCachedMemberSummary,
  getLastSyncTime,
  getPendingSubmissions,
  getSyncedHistory,
  replaceSyncedHistory,
  runPendingSync,
} from "@/lib/offline/syncEngine";
import { formatCount, formatDateTime } from "@/lib/ledger";
import { parseQuantityInput } from "@/lib/validation";
import { CollectiveProgressCard } from "@/components/CollectiveProgressCard";
import { SyncStatusBadge } from "@/components/SyncStatusBadge";

interface DashboardClientProps {
  initialSummary: MemberDashboardSummary | null;
  initialEntries: RecitationEntry[];
  supabaseConfigured: boolean;
}

const PRESET_COUNTS = [10, 33, 100, 313, 500, 1000];

export function DashboardClient({
  initialSummary,
  initialEntries,
  supabaseConfigured,
}: DashboardClientProps) {
  const router = useRouter();

  const [summary, setSummary] = useState<MemberDashboardSummary | null>(initialSummary);
  const [syncedEntries, setSyncedEntries] = useState<SyncedEntryRecord[]>(() =>
    initialSummary
      ? initialEntries.map((e) => ({
          ...e,
          memberId: initialSummary.member.id,
          syncedAt: Date.now(),
        }))
      : []
  );
  const [pendingEntries, setPendingEntries] = useState<PendingSubmissionRecord[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRequestItem[]>([]);

  const [isOnline, setIsOnline] = useState(true);
  const [syncState, setSyncState] = useState<SyncState>("online");
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(!initialSummary);

  const [quantityInput, setQuantityInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "local" | "error";
    text: string;
  } | null>(null);

  // Correction modal state
  const [correctionTarget, setCorrectionTarget] = useState<RecitationEntry | null>(null);
  const [correctionType, setCorrectionType] = useState<"reverse" | "adjust">("reverse");
  const [correctionQty, setCorrectionQty] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionSubmitting, setCorrectionSubmitting] = useState(false);

  // Recovery code rotation modal state
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [rotatingCode, setRotatingCode] = useState(false);

  const memberIdRef = useRef<string | undefined>(initialSummary?.member.id);
  memberIdRef.current = summary?.member.id;

  const refreshLocalQueue = useCallback(async (memberId?: string) => {
    const id = memberId ?? memberIdRef.current;
    try {
      const pending = await getPendingSubmissions(id);
      setPendingEntries(pending);
      if (id) {
        const history = await getSyncedHistory(id);
        setSyncedEntries(history);
      }
      const last = await getLastSyncTime();
      if (last) setLastSyncAt(last);
      return pending;
    } catch {
      return [];
    }
  }, []);

  const fetchServerDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/member/me", { cache: "no-store" });
      if (res.status === 401 || res.status === 503) {
        // Check if we still have cached member summary (stay readable offline or notify)
        return null;
      }
      if (!res.ok) return null;

      const data = (await res.json()) as MemberDashboardSummary & {
        entries: RecitationEntry[];
      };

      const cleanSummary: MemberDashboardSummary = {
        member: data.member,
        aggregate: data.aggregate,
        personal_total: data.personal_total,
        pending_corrections: data.pending_corrections,
        server_time: data.server_time,
      };

      setSummary(cleanSummary);
      await cacheMemberSummary(cleanSummary);
      await cachePublicAggregate(cleanSummary.aggregate);
      await replaceSyncedHistory(data.member.id, data.entries ?? []);
      setSyncedEntries(
        (data.entries ?? []).map((e) => ({
          ...e,
          memberId: data.member.id,
          syncedAt: Date.now(),
        }))
      );

      // Load own correction requests
      const corrRes = await fetch("/api/corrections", { cache: "no-store" }).catch(() => null);
      if (corrRes?.ok) {
        const corrData = await corrRes.json();
        setCorrections(corrData.requests ?? []);
      }

      return cleanSummary;
    } catch {
      return null;
    }
  }, []);

  const triggerSync = useCallback(
    async (force = false, ignoreBackoff = false) => {
      if (!navigator.onLine && !force) {
        setIsOnline(false);
        setSyncState("offline");
        return;
      }

      setIsSyncing(true);
      setSyncState("syncing");

      try {
        const result = await runPendingSync({
          memberId: memberIdRef.current,
          force,
          ignoreBackoff,
        });

        const remainingPending = await refreshLocalQueue(memberIdRef.current);

        if (result.latestSummary) {
          setSummary((prev) =>
            prev
              ? {
                  ...prev,
                  aggregate: result.latestSummary!.aggregate,
                  personal_total: result.latestSummary!.personalTotal,
                }
              : prev
          );
        }

        if (result.synced > 0) {
          await fetchServerDashboard();
        }

        if (!navigator.onLine) {
          setSyncState("offline");
        } else if (remainingPending.some((p) => p.syncStatus === "failed")) {
          setSyncState("failed");
        } else if (remainingPending.length > 0) {
          setSyncState("pending");
        } else if (result.synced > 0) {
          setSyncState("synced");
        } else {
          setSyncState("online");
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [fetchServerDashboard, refreshLocalQueue]
  );

  // Initial load: hydrate from SSR or IndexedDB cache, then sync pending queue
  useEffect(() => {
    let active = true;
    const online = typeof navigator === "undefined" ? true : navigator.onLine;
    setIsOnline(online);
    if (!online) setSyncState("offline");

    const init = async () => {
      let currentSummary = initialSummary;

      if (initialSummary) {
        await cacheMemberSummary(initialSummary).catch(() => {});
        await cachePublicAggregate(initialSummary.aggregate).catch(() => {});
        await replaceSyncedHistory(initialSummary.member.id, initialEntries).catch(() => {});
      } else {
        const cached = await getCachedMemberSummary().catch(() => null);
        if (cached && active) {
          currentSummary = cached;
          setSummary(cached);
        }
      }

      const pending = await refreshLocalQueue(currentSummary?.member.id);

      if (online) {
        const serverSummary = await fetchServerDashboard();
        if (serverSummary && active) {
          currentSummary = serverSummary;
        } else if (!currentSummary && active && supabaseConfigured) {
          setLoadingInitial(false);
          router.replace("/register");
          return;
        }

        if (pending.length > 0) {
          await triggerSync(false);
        }
      } else if (pending.length > 0 && active) {
        setSyncState(online ? "pending" : "offline");
      }

      if (active) setLoadingInitial(false);
    };

    init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatic sync triggers: online event, visibilitychange, service worker message, retry timer
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      // Immediately retry non-permanent pending records when connectivity returns
      void triggerSync(false, true);
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncState("offline");
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void triggerSync(false);
      }
    };
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "TRIGGER_SYNC" && navigator.onLine) {
        void triggerSync(false);
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }

    // Backoff poll every 10s when pending items exist and online
    const interval = window.setInterval(() => {
      if (navigator.onLine && pendingEntries.some((p) => !p.permanentFailure)) {
        void triggerSync(false);
      }
    }, 10_000);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
      window.clearInterval(interval);
    };
  }, [pendingEntries, triggerSync]);

  // Warn before closing tab if unsynchronized entries exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingEntries.length > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [pendingEntries.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!summary) return;
    if (summary.member.status === "suspended") {
      setFeedback({
        kind: "error",
        text: "آپ کا اکاؤنٹ فی الحال معطل ہے۔ اندراج کی اجازت نہیں ہے۔",
      });
      return;
    }

    const parsed = parseQuantityInput(quantityInput);
    if (!parsed) {
      setFeedback({
        kind: "error",
        text: "براہ کرم صرف درست مثبت مکمل عدد درج کریں (1 سے 10,000,000 تک)۔",
      });
      return;
    }

    setSubmitting(true);
    try {
      // ALWAYS save to IndexedDB FIRST (offline-first architecture)
      await enqueueLocalSubmission({
        memberId: summary.member.id,
        missionId: summary.aggregate.mission_id,
        quantity: parsed,
      });

      setQuantityInput("");
      await refreshLocalQueue(summary.member.id);

      if (!navigator.onLine) {
        setIsOnline(false);
        setSyncState("offline");
        setFeedback({
          kind: "local",
          text: `${formatCount(parsed)} مقامی طور پر محفوظ کر لیا گیا۔ انٹرنیٹ بحال ہوتے ہی خودکار طور پر سرور پر ہم آہنگ ہو جائے گا۔`,
        });
        return;
      }

      setFeedback({
        kind: "local",
        text: `${formatCount(parsed)} مقامی طور پر محفوظ، سرور سے تصدیق جاری ہے...`,
      });

      setIsSyncing(true);
      setSyncState("syncing");
      const res = await runPendingSync({ memberId: summary.member.id, force: false });
      const remaining = await refreshLocalQueue(summary.member.id);

      if (res.latestSummary) {
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                aggregate: res.latestSummary!.aggregate,
                personal_total: res.latestSummary!.personalTotal,
              }
            : prev
        );
      }

      if (res.synced > 0 && remaining.length === 0) {
        setSyncState("synced");
        setFeedback({
          kind: "success",
          text: `${formatCount(parsed)} کامیابی سے مرکزی گنتی میں شامل ہو گیا۔`,
        });
      } else if (remaining.some((r) => r.syncStatus === "failed")) {
        setSyncState("failed");
        setFeedback({
          kind: "local",
          text: `${formatCount(parsed)} مقامی طور پر محفوظ ہے۔ سرور سے فوری رابطہ نہیں ہو سکا، خودکار دوبارہ کوشش کی جائے گی۔`,
        });
      } else {
        setSyncState("pending");
      }
    } catch {
      setFeedback({
        kind: "error",
        text: "اندراج محفوظ کرنے میں دشواری پیش آئی۔ براہ کرم دوبارہ کوشش کریں۔",
      });
    } finally {
      setSubmitting(false);
      setIsSyncing(false);
    }
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionTarget) return;
    setCorrectionSubmitting(true);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        entryId: correctionTarget.id,
        requestType: correctionType,
        reason: correctionReason.trim(),
      };
      if (correctionType === "adjust") {
        const qty = parseQuantityInput(correctionQty);
        if (!qty) {
          setFeedback({ kind: "error", text: "نئی تعداد درست مثبت عدد ہونی چاہیے۔" });
          setCorrectionSubmitting(false);
          return;
        }
        payload.requestedQuantity = qty;
      }

      const res = await fetch("/api/corrections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data.error || "درخواست جمع نہیں ہو سکی۔" });
        return;
      }

      setCorrectionTarget(null);
      setCorrectionQty("");
      setCorrectionReason("");
      setFeedback({
        kind: "success",
        text: "درستگی کی درخواست منتظم کو ارسال کر دی گئی ہے۔",
      });
      await fetchServerDashboard();
    } catch {
      setFeedback({
        kind: "error",
        text: "درستگی کی درخواست کے لیے انٹرنیٹ کنکشن درکار ہے۔",
      });
    } finally {
      setCorrectionSubmitting(false);
    }
  };

  const handleRotateRecoveryCode = async () => {
    setRotatingCode(true);
    try {
      const res = await fetch("/api/member/rotate-recovery", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.recoveryCode) {
        setNewRecoveryCode(data.recoveryCode);
        await fetchServerDashboard();
      } else {
        setFeedback({ kind: "error", text: data.error || "ریکوری کوڈ تبدیل نہیں ہو سکا۔" });
      }
    } catch {
      setFeedback({ kind: "error", text: "انٹرنیٹ کنکشن دستیاب نہیں ہے۔" });
    } finally {
      setRotatingCode(false);
    }
  };

  const handleLogout = async () => {
    if (pendingEntries.length > 0) {
      const confirmed = window.confirm(
        `آپ کے ${pendingEntries.length} اندراجات ابھی ہم آہنگ نہیں ہوئے۔ کیا آپ واقعی لاگ آؤٹ کرنا چاہتے ہیں؟`
      );
      if (!confirmed) return;
    }
    await fetch("/api/member/logout", { method: "POST" }).catch(() => {});
    router.push("/");
    router.refresh();
  };

  if (loadingInitial) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#41594c]">
        <RefreshCw className="ml-2 h-4 w-4 animate-spin text-[#0f5132]" />
        ڈیش بورڈ لوڈ ہو رہا ہے...
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9f7] p-6">
        <div className="max-w-md rounded-2xl border border-[#dfe8e2] bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-[#0f2419]">درود شریف مشن</h1>
          <p className="mt-2 text-sm text-[#41594c]">
            ڈیش بورڈ دیکھنے کے لیے براہ کرم نام سے شمولیت اختیار کریں یا ریکوری کوڈ استعمال کریں۔
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/register"
              className="rounded-xl bg-[#0f5132] px-5 py-2.5 text-sm font-bold text-white"
            >
              شمولیت
            </Link>
            <Link
              href="/recover"
              className="rounded-xl border border-[#dfe8e2] px-5 py-2.5 text-sm font-semibold text-[#0f5132]"
            >
              بحالی
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const missionPaused = summary.aggregate.status !== "active";
  const pendingCount = pendingEntries.length;
  const aggregate: MissionAggregate = summary.aggregate;

  return (
    <div className="pb-safe min-h-screen bg-[#f6f9f7]">
      {/* Sleek Mobile-First Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-[#dde7e0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0f5132] to-[#198754] text-sm font-bold text-white shadow-xs"
            >
              ذکر
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-[#0f2419] sm:text-lg">
                {aggregate.title}
              </h1>
              <p className="truncate text-xs text-[#41594c]">
                خوش آمدید،{" "}
                <span className="font-semibold text-[#0f2419]">
                  {summary.member.display_name}
                </span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleLogout}
              title="لاگ آؤٹ"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#dde7e0] bg-white text-[#41594c] transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:scale-95"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-7">
        {/* Clean Connection & Sync Status Bar */}
        <div className="surface-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 sm:px-4">
          <SyncStatusBadge
            isOnline={isOnline}
            syncState={syncState}
            pendingCount={pendingCount}
            isSyncing={isSyncing}
            onSyncNow={() => void triggerSync(true)}
          />
          {lastSyncAt && (
            <span className="text-[11px] text-[#6b7d72]">
              آخری ہم آہنگی: {formatDateTime(lastSyncAt)}
            </span>
          )}
        </div>
        {/* Warning when unsynchronized local records exist */}
        {pendingCount > 0 && (
          <div
            data-testid="unsynced-warning-banner"
            className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs leading-6 text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <strong className="font-bold">
                آپ کے {pendingCount} اندراجات ابھی ہم آہنگی کے منتظر ہیں۔
              </strong>{" "}
              براہ کرم براؤزر کا ڈیٹا یا کیشے صاف نہ کریں جب تک تمام اندراجات کامیابی سے
              سرور پر محفوظ نہ ہو جائیں۔
            </div>
          </div>
        )}

        {summary.member.status === "suspended" && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs leading-6 text-red-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              آپ کا اکاؤنٹ فی الحال منتظم کی جانب سے معطل ہے۔ نئے اندراجات عارضی طور پر بند ہیں۔
            </div>
          </div>
        )}

        {/* Mission Text + Collective Target / Total / Remaining / Progress Bar */}
        <CollectiveProgressCard aggregate={aggregate} />

        {/* Mobile-first two-column row: Submission Form + Personal Total */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-5">
          {/* Submission Form */}
          <section className="surface-card rounded-3xl p-5 md:col-span-3 sm:p-6">
            <h2 className="text-base font-bold text-[#0f2419]">
              اپنی تعداد شامل کریں
            </h2>
            <p className="mt-1 text-xs leading-6 text-[#41594c]">
              {missionPaused
                ? "مشن فی الحال موقوف یا مکمل ہے۔ نئے اندراجات قبول نہیں کیے جا رہے۔"
                : "منتخب ذکر یا درود کی پڑھی ہوئی تعداد درج کریں۔ انٹرنیٹ نہ ہونے پر بھی آپ کا اندراج محفوظ رہے گا۔"}
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {PRESET_COUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={missionPaused || summary.member.status === "suspended"}
                    onClick={() => setQuantityInput(String(preset))}
                    className="font-sans min-h-[44px] rounded-xl border border-[#d6e4dc] bg-[#f4f8f5] px-2 py-2 text-sm font-bold text-[#0f5132] tabular-nums transition hover:border-[#0f5132] hover:bg-[#e6f3eb] active:scale-[0.97] disabled:opacity-50"
                  >
                    +{preset}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  data-testid="quantity-input"
                  placeholder="تعداد لکھیں (مثلاً 100)"
                  disabled={missionPaused || summary.member.status === "suspended"}
                  value={quantityInput}
                  onChange={(e) => setQuantityInput(e.target.value)}
                  className="font-sans min-h-[54px] flex-1 rounded-2xl border border-[#c5d4cb] bg-white px-4 py-3 text-center text-2xl font-bold text-[#0f2419] tabular-nums placeholder:text-sm placeholder:font-normal placeholder:text-[#869a8e] focus:border-[#0f5132] focus:outline-none focus:ring-2 focus:ring-[#0f5132]/15 disabled:bg-[#f6f9f7]"
                />
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    missionPaused ||
                    summary.member.status === "suspended"
                  }
                  data-testid="submit-recitation-btn"
                  className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-7 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#0b3d26] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:text-sm"
                >
                  <Plus className="h-5 w-5 sm:h-4 sm:w-4" />
                  {submitting ? "محفوظ ہو رہا ہے..." : "شامل کریں"}
                </button>
              </div>

              {feedback && (
                <div
                  role="status"
                  data-testid="submission-feedback"
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-6 ${
                    feedback.kind === "success"
                      ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                      : feedback.kind === "local"
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  {feedback.kind === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : feedback.kind === "local" ? (
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}
            </form>
          </section>

          {/* Personal Total Card */}
          <section className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#0f5132] to-[#0b3b24] p-5 text-white shadow-sm md:col-span-2 sm:p-6">
            <div>
              <div className="text-xs font-medium text-[#cbe8d8]">آپ کا ذاتی کل (تصدیق شدہ)</div>
              <div
                data-testid="personal-total"
                className="font-sans mt-2 text-4xl font-bold tracking-tight tabular-nums"
              >
                {formatCount(summary.personal_total)}
              </div>
              <p className="mt-2 text-xs leading-6 text-[#d6ede0]">
                یہ تعداد براہِ راست مرکزی ڈیٹا بیس کے تصدیق شدہ کھاتے سے شمار کی جاتی ہے۔
              </p>
            </div>

            <div className="mt-5 space-y-2 border-t border-white/15 pt-4 text-xs text-[#d6ede0]">
              <div className="flex items-center justify-between">
                <span>ریکوری کوڈ:</span>
                <span dir="ltr" className="font-mono font-semibold text-white">
                  {summary.member.recovery_code_hint}
                </span>
              </div>
              {lastSyncAt && (
                <div className="flex items-center justify-between">
                  <span>آخری ہم آہنگی:</span>
                  <span>{formatDateTime(lastSyncAt)}</span>
                </div>
              )}
              <button
                type="button"
                disabled={rotatingCode || !isOnline}
                onClick={handleRotateRecoveryCode}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {rotatingCode ? "تبدیل ہو رہا ہے..." : "نیا ریکوری کوڈ حاصل کریں"}
              </button>
            </div>
          </section>
        </div>

        {/* Newly rotated recovery code modal/banner */}
        {newRecoveryCode && (
          <div className="rounded-2xl border-2 border-[#0f5132] bg-[#e9f5ee] p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0f5132]">
                  آپ کا نیا ریکوری کوڈ جاری کر دیا گیا ہے
                </h3>
                <p className="mt-1 text-xs text-[#41594c]">
                  پرانا کوڈ غیر فعال ہو گیا ہے۔ اسے محفوظ جگہ پر نوٹ کر لیں۔
                </p>
                <div
                  dir="ltr"
                  className="font-mono mt-3 inline-block select-all rounded-lg bg-white px-4 py-2 text-lg font-bold tracking-widest text-[#0f5132]"
                >
                  {newRecoveryCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNewRecoveryCode(null)}
                className="rounded-lg p-1 text-[#0f5132] hover:bg-white/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Pending Offline Queue */}
        {pendingEntries.length > 0 && (
          <section className="rounded-2xl border border-amber-300 bg-white p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-amber-950">
                مقامی طور پر محفوظ (ہم آہنگی کے منتظر)
              </h2>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void triggerSync(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                دوبارہ کوشش کریں
              </button>
            </div>
            <div className="divide-y divide-[#dfe8e2]">
              {pendingEntries.map((item) => (
                <div
                  key={item.clientSubmissionId}
                  data-testid="pending-entry-row"
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <div className="font-sans font-bold text-[#0f2419] tabular-nums">
                      {formatCount(item.quantity)}
                    </div>
                    <div className="text-xs text-[#41594c]">
                      {formatDateTime(item.clientSubmittedAt)}
                      {item.lastError && (
                        <span className="mr-2 text-red-700">— {item.lastError}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        item.syncStatus === "syncing"
                          ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                          : item.syncStatus === "failed"
                          ? "border-red-300 bg-red-50 text-red-800"
                          : "border-amber-300 bg-amber-50 text-amber-900"
                      }`}
                    >
                      {item.syncStatus === "syncing"
                        ? "ہم آہنگی جاری"
                        : item.syncStatus === "failed"
                        ? "ناکام (محفوظ ہے)"
                        : "منتظر"}
                    </span>
                    {item.permanentFailure && (
                      <button
                        type="button"
                        onClick={async () => {
                          await dismissPermanentFailedSubmission(item.clientSubmissionId);
                          await refreshLocalQueue(summary.member.id);
                        }}
                        title="مسترد شدہ اندراج ہٹائیں"
                        className="rounded-lg p-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Personal Confirmed History */}
        <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0f2419]">آپ کی ذاتی تاریخ</h2>
            <span className="text-xs text-[#41594c]">صرف آپ کو نظر آتی ہے</span>
          </div>

          {syncedEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#dfe8e2] bg-[#f6f9f7] py-10 text-center text-sm text-[#41594c]">
              ابھی تک کوئی تصدیق شدہ اندراج موجود نہیں ہے۔
            </div>
          ) : (
            <div className="divide-y divide-[#dfe8e2]">
              {syncedEntries.map((entry) => {
                const isReversal = entry.entry_type === "reversal";
                const isReversed = entry.status === "reversed";
                const isAdjustment = entry.entry_type === "adjustment";
                return (
                  <div
                    key={entry.id}
                    data-testid="synced-entry-row"
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-sans text-base font-bold tabular-nums ${
                            isReversal
                              ? "text-red-700"
                              : isReversed
                              ? "text-[#6b7d72] line-through"
                              : "text-[#0f5132]"
                          }`}
                        >
                          {isReversal ? "" : "+"}
                          {formatCount(entry.quantity)}
                        </span>
                        <span className="text-xs text-[#41594c]">
                          {isReversal
                            ? "واپسی/منسوخی اندراج"
                            : isAdjustment
                            ? "درست شدہ اندراج"
                            : isReversed
                            ? "واپس کر دیا گیا"
                            : "تصدیق شدہ"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[#6b7d72]">
                        {formatDateTime(entry.server_created_at)}
                        {entry.reason && <span className="mr-2">({entry.reason})</span>}
                      </div>
                    </div>

                    {entry.entry_type === "submission" && entry.status === "accepted" && (
                      <button
                        type="button"
                        onClick={() => {
                          setCorrectionTarget(entry);
                          setCorrectionType("reverse");
                          setCorrectionQty("");
                          setCorrectionReason("");
                        }}
                        className="rounded-lg border border-[#dfe8e2] px-2.5 py-1 text-xs font-medium text-[#41594c] transition hover:border-[#0f5132] hover:text-[#0f5132]"
                      >
                        درستگی کی درخواست
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Member's Correction Requests */}
        {corrections.length > 0 && (
          <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
            <h2 className="mb-3 text-base font-bold text-[#0f2419]">
              میری درستگی کی درخواستیں
            </h2>
            <div className="divide-y divide-[#dfe8e2]">
              {corrections.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#0f2419]">
                      {req.request_type === "reverse"
                        ? "واپسی کی درخواست"
                        : `تبدیلی تا ${formatCount(req.requested_quantity || "0")}`}
                    </span>
                    <span className="mr-2 text-[#41594c]">— {req.reason}</span>
                    {req.admin_note && (
                      <div className="mt-0.5 text-[#0f5132]">
                        منتظم کا نوٹ: {req.admin_note}
                      </div>
                    )}
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                      req.status === "approved"
                        ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                        : req.status === "rejected"
                        ? "border-red-200 bg-red-50 text-red-800"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    {req.status === "approved"
                      ? "منظور"
                      : req.status === "rejected"
                      ? "مسترد"
                      : "زیرِ غور"}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Correction Request Modal */}
      {correctionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0f2419]">درستگی کی درخواست</h3>
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                className="rounded-lg p-1 text-[#41594c] hover:bg-[#f6f9f7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#41594c]">
              اصل تعداد:{" "}
              <strong className="font-sans text-[#0f5132] tabular-nums">
                {formatCount(correctionTarget.quantity)}
              </strong>{" "}
              — منتظم کی منظوری کے بعد آڈٹ شدہ واپسی/تبدیلی درج ہوگی۔
            </p>

            <form onSubmit={handleCorrectionSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCorrectionType("reverse")}
                  className={`rounded-xl border py-2 text-xs font-semibold ${
                    correctionType === "reverse"
                      ? "border-[#0f5132] bg-[#e9f5ee] text-[#0f5132]"
                      : "border-[#dfe8e2] text-[#41594c]"
                  }`}
                >
                  مکمل واپس کریں
                </button>
                <button
                  type="button"
                  onClick={() => setCorrectionType("adjust")}
                  className={`rounded-xl border py-2 text-xs font-semibold ${
                    correctionType === "adjust"
                      ? "border-[#0f5132] bg-[#e9f5ee] text-[#0f5132]"
                      : "border-[#dfe8e2] text-[#41594c]"
                  }`}
                >
                  تعداد تبدیل کریں
                </button>
              </div>

              {correctionType === "adjust" && (
                <div>
                  <label className="block text-xs font-semibold text-[#0f2419]">
                    درست تعداد
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    required
                    value={correctionQty}
                    onChange={(e) => setCorrectionQty(e.target.value)}
                    placeholder="نئی تعداد"
                    className="font-sans mt-1 w-full rounded-xl border border-[#cbd7d0] px-3 py-2 text-center text-base font-semibold tabular-nums focus:border-[#0f5132] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0f2419]">
                  وجہ
                </label>
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="مثال: غلطی سے دو مرتبہ اندراج ہو گیا تھا"
                  className="mt-1 w-full rounded-xl border border-[#cbd7d0] px-3 py-2 text-sm focus:border-[#0f5132] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={correctionSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0b3d26] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {correctionSubmitting ? "ارسال ہو رہا ہے..." : "درخواست ارسال کریں"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
