"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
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
  getPendingSubmissions,
  getSyncedHistory,
  replaceSyncedHistory,
  runPendingSync,
} from "@/lib/offline/syncEngine";
import { formatCount, formatDateTime } from "@/lib/ledger";
import { parseQuantityInput } from "@/lib/validation";
import { AppLogo } from "@/components/AppLogo";
import { BrandWordmark } from "@/components/BrandWordmark";
import { CollectiveProgressCard } from "@/components/CollectiveProgressCard";
import { DailyReflectionsSection } from "@/components/DailyReflectionsSection";
import { PrayerTimesCard } from "@/components/PrayerTimesCard";
import { QuickHubNav, type HubSection } from "@/components/QuickHubNav";
import { WelcomeMessageCard } from "@/components/WelcomeMessageCard";
import { SyncStatusBadge } from "@/components/SyncStatusBadge";
import { TopAutoDate } from "@/components/TopAutoDate";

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
  const [sessionExpired, setSessionExpired] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(!initialSummary);

  const [quantityInput, setQuantityInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // null = clean minimal opening screen (brand + 4 main buttons)
  const [activeHub, setActiveHub] = useState<HubSection | null>(null);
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
      return pending;
    } catch {
      return [];
    }
  }, []);

  const fetchServerDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/member/me", { cache: "no-store" });
      if (res.status === 401) {
        setSessionExpired(true);
        return null;
      }
      if (res.status === 503) {
        return null;
      }
      if (!res.ok) return null;

      setSessionExpired(false);
      setIsOnline(true);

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

        if (result.authExpired) {
          setSessionExpired(true);
        } else if (result.synced > 0) {
          setSessionExpired(false);
          setIsOnline(true);
        }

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

        if (result.synced > 0 || force) {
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

        if (pending.length > 0 && serverSummary) {
          await triggerSync(false, true);
        }
      } else if (pending.length > 0 && active) {
        setSyncState("offline");
      }

      if (active) setLoadingInitial(false);
    };

    init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void triggerSync(false, true);
      void fetchServerDashboard();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncState("offline");
    };
    const onWake = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void triggerSync(false, true);
        void fetchServerDashboard();
      }
    };
    const onNetworkChange = () => {
      if (navigator.onLine) {
        setIsOnline(true);
        void triggerSync(false, true);
      }
    };
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "TRIGGER_SYNC" && navigator.onLine) {
        void triggerSync(false, true);
      }
    };

    const connection = (
      navigator as Navigator & {
        connection?: {
          addEventListener?: (type: string, listener: () => void) => void;
          removeEventListener?: (type: string, listener: () => void) => void;
        };
      }
    ).connection;

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("pageshow", onWake);
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    connection?.addEventListener?.("change", onNetworkChange);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }

    const interval = window.setInterval(() => {
      if (navigator.onLine && pendingEntries.some((p) => !p.permanentFailure)) {
        void triggerSync(false);
      }
    }, 10_000);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("pageshow", onWake);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
      connection?.removeEventListener?.("change", onNetworkChange);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
      window.clearInterval(interval);
    };
  }, [fetchServerDashboard, pendingEntries, triggerSync]);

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
      setFeedback({ kind: "error", text: "اکاؤنٹ معطل ہے" });
      return;
    }

    const parsed = parseQuantityInput(quantityInput);
    if (!parsed) {
      setFeedback({ kind: "error", text: "درست عدد درج کریں" });
      return;
    }

    setSubmitting(true);
    try {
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
        setFeedback({ kind: "local", text: `${formatCount(parsed)} محفوظ (آف لائن)` });
        return;
      }

      setIsSyncing(true);
      setSyncState("syncing");
      const res = await runPendingSync({
        memberId: summary.member.id,
        force: false,
        ignoreBackoff: true,
      });
      const remaining = await refreshLocalQueue(summary.member.id);

      if (res.authExpired) {
        setSessionExpired(true);
      } else if (res.synced > 0) {
        setSessionExpired(false);
        setIsOnline(true);
      }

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
        setFeedback({ kind: "success", text: `+${formatCount(parsed)} شامل ہو گیا` });
      } else if (remaining.some((r) => r.syncStatus === "failed")) {
        setSyncState("failed");
        setFeedback({ kind: "local", text: `${formatCount(parsed)} محفوظ (منتظر)` });
      } else {
        setSyncState("pending");
        setFeedback({ kind: "local", text: `${formatCount(parsed)} محفوظ (ہم آہنگی منتظر)` });
      }
    } catch {
      setFeedback({ kind: "error", text: "محفوظ نہیں ہو سکا" });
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
          setFeedback({ kind: "error", text: "درست عدد درج کریں" });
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
        setFeedback({ kind: "error", text: data.error || "ناکامی ہوئی" });
        return;
      }

      setCorrectionTarget(null);
      setCorrectionQty("");
      setCorrectionReason("");
      setFeedback({ kind: "success", text: "درخواست ارسال کر دی گئی" });
      await fetchServerDashboard();
    } catch {
      setFeedback({ kind: "error", text: "انٹرنیٹ دستیاب نہیں ہے" });
    } finally {
      setCorrectionSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (pendingEntries.length > 0) {
      const confirmed = window.confirm(`${pendingEntries.length} اندراجات منتظر ہیں۔ لاگ آؤٹ کریں؟`);
      if (!confirmed) return;
    }
    await fetch("/api/member/logout", { method: "POST" }).catch(() => {});
    router.push("/");
    router.refresh();
  };

  if (loadingInitial) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9f7]">
        <RefreshCw className="h-5 w-5 animate-spin text-[#0f5132]" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9f7] p-6">
        <div className="surface-card w-full max-w-sm rounded-3xl p-8 text-center">
          <Link
            href="/register"
            className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#0f5132] px-6 py-3 text-base font-bold text-white"
          >
            شامل ہوں
          </Link>
        </div>
      </div>
    );
  }

  const missionPaused = summary.aggregate.status !== "active";
  const pendingCount = pendingEntries.length;
  const aggregate: MissionAggregate = summary.aggregate;

  return (
    <div className="pb-safe min-h-screen bg-[#f4f8f5]">
      <header className="sticky top-0 z-20 border-b border-[#d5e3db] bg-white/95 shadow-[0_1px_12px_-6px_rgba(15,81,50,0.18)] backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveHub(null)}
              className="flex min-w-0 items-center gap-2 text-right"
            >
              <AppLogo size={42} priority />
              <div className="min-w-0">
                <BrandWordmark variant="emerald" height={32} priority />
                <p className="truncate text-[11px] font-semibold text-[#7c5d1e]">
                  {summary.member.display_name}
                </p>
              </div>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleLogout}
              title="لاگ آؤٹ"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d5e3db] bg-white text-[#41594c] transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:scale-95"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-4 sm:space-y-5 sm:px-6 sm:py-6">
        {activeHub === null ? (
          <div className="space-y-5 sm:space-y-6">
            {/* Clean White Royal Brand Centerpiece */}
            <section className="relative overflow-hidden rounded-[2rem] border-2 border-[#b8944f]/55 bg-white px-5 py-7 text-center shadow-[0_12px_34px_-18px_rgba(15,81,50,0.22)] sm:px-8 sm:py-9">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l from-[#0f5132] via-[#b8944f] to-[#0f5132]"
              />
              <div className="relative flex flex-col items-center justify-center gap-3">
                <AppLogo
                  size={82}
                  priority
                  className="ring-2 ring-[#b8944f]/55 shadow-[0_6px_18px_rgba(15,81,50,0.16)]"
                />
                <TopAutoDate variant="light" />
                <BrandWordmark variant="emerald" height={54} priority />
                <p className="text-xs font-bold text-[#7c5d1e]">
                  خوش آمدید، {summary.member.display_name}
                </p>
              </div>
            </section>

            {/* Primary Featured Durood Sharif Button */}
            <QuickHubNav
              active="durood"
              onSelect={(sec) => setActiveHub(sec)}
              neutralMode
              hideSecondaryRow
            />

            {/* Introductory Message in Jameel Noori Nastaleeq */}
            <WelcomeMessageCard />

            {/* Location-Aware Prayer Times */}
            <PrayerTimesCard />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveHub(null)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c9ddd1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f5132] shadow-2xs transition hover:bg-[#e9f5ee] active:scale-[0.98]"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              مرکزی صفحہ
            </button>
          </div>
        )}

        {activeHub !== null && activeHub !== "durood" && (
          <QuickHubNav active={activeHub} onSelect={setActiveHub} />
        )}

        {/* Compact Status Strip (no bottom date) */}
        <div className="surface-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 sm:px-4">
          <SyncStatusBadge
            isOnline={isOnline}
            syncState={syncState}
            pendingCount={pendingCount}
            isSyncing={isSyncing}
            onSyncNow={() => void triggerSync(true)}
          />
        </div>

        {sessionExpired && (
          <div
            role="alert"
            data-testid="session-expired-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                سیشن ختم ہو چکا ہے۔ آپ کے منتظر اندراجات موبائل میں محفوظ ہیں، دوبارہ لاگ ان / شامل ہوں۔
              </span>
            </div>
            <Link
              href="/register"
              className="inline-flex min-h-[34px] shrink-0 items-center rounded-xl bg-red-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-800"
            >
              دوبارہ شامل ہوں
            </Link>
          </div>
        )}

        {pendingCount > 0 && (
          <div
            data-testid="unsynced-warning-banner"
            className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>{pendingCount} منتظر</span>
          </div>
        )}

        {summary.member.status === "suspended" && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>اکاؤنٹ معطل ہے</span>
          </div>
        )}

        {activeHub === null ? null : activeHub !== "durood" ? (
          <DailyReflectionsSection
            initialItems={[]}
            supabaseConfigured={supabaseConfigured}
            controlledCategory={activeHub}
            onCategoryChange={(cat) => setActiveHub(cat)}
            hideHeaderTabs
          />
        ) : (
          <>
        <CollectiveProgressCard aggregate={aggregate} />

        {/* Input Card + Personal Total */}
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-5">
          <section className="relative overflow-hidden rounded-3xl border border-[#c9ddd1] bg-white p-4 shadow-[0_2px_10px_rgba(15,36,25,0.04),0_14px_30px_-18px_rgba(15,81,50,0.2)] md:col-span-3 sm:p-6">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#0f5132] via-[#b8944f] to-[#0f5132]"
            />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0b2e1e]">
                اپنا درود شریف شامل کریں
              </h2>
              <span className="rounded-full border border-[#e0cfa6] bg-[#fbf6ea] px-2.5 py-0.5 text-[10px] font-bold text-[#7c5d1e]">
                آف لائن محفوظ
              </span>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {PRESET_COUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={missionPaused || summary.member.status === "suspended"}
                    onClick={() => setQuantityInput(String(preset))}
                    className="font-sans min-h-[44px] rounded-xl border border-[#d6e4dc] bg-gradient-to-b from-[#f8fbf9] to-[#eef6f1] px-2 py-2 text-sm font-bold text-[#0f5132] tabular-nums transition hover:border-[#b8944f] hover:from-[#fbf6ea] hover:to-[#f5ebd2] hover:text-[#684e19] active:scale-[0.97] disabled:opacity-50"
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
                  placeholder="100"
                  disabled={missionPaused || summary.member.status === "suspended"}
                  value={quantityInput}
                  onChange={(e) => setQuantityInput(e.target.value)}
                  className="font-sans min-h-[54px] flex-1 rounded-2xl border border-[#c5d4cb] bg-[#fafcfb] px-4 py-3 text-center text-2xl font-bold text-[#0b2e1e] tabular-nums placeholder:text-[#98aa9f] focus:border-[#0f5132] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b8944f]/30 disabled:bg-[#f6f9f7]"
                />
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    missionPaused ||
                    summary.member.status === "suspended"
                  }
                  data-testid="submit-recitation-btn"
                  className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#0b3d26] to-[#12623c] px-7 py-3 text-base font-bold text-white shadow-[0_8px_20px_-8px_rgba(15,81,50,0.65)] transition hover:from-[#09321f] hover:to-[#0f5132] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:text-sm"
                >
                  <Plus className="h-5 w-5 sm:h-4 sm:w-4" />
                  {submitting ? "..." : "شامل کریں"}
                </button>
              </div>

              {feedback && (
                <div
                  role="status"
                  data-testid="submission-feedback"
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    feedback.kind === "success"
                      ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                      : feedback.kind === "local"
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  {feedback.kind === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : feedback.kind === "local" ? (
                    <Clock className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}
            </form>
          </section>

          <section className="relative flex flex-col items-center justify-center overflow-hidden rounded-3xl border border-[#0b3b24] bg-gradient-to-br from-[#0e4e30] via-[#0b3b24] to-[#072617] p-6 text-center text-white shadow-[0_14px_30px_-14px_rgba(11,59,36,0.7)] md:col-span-2">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#b8944f] via-[#f0d89d] to-[#b8944f]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-10 -right-10 h-32 w-32 rounded-full bg-[#d4b16a]/15 blur-2xl"
            />
            <div className="relative text-xs font-semibold text-[#e9d29b]">
              میرا کل درود شریف
            </div>
            <div
              data-testid="personal-total"
              className="font-sans relative mt-2 break-all text-4xl font-bold tracking-tight text-white tabular-nums drop-shadow-sm sm:text-5xl"
            >
              {formatCount(summary.personal_total)}
            </div>
            <div className="relative mt-2.5 h-0.5 w-12 rounded-full bg-[#d4b16a]/70" />
          </section>
        </div>
          </>
        )}

        {/* Pending Queue */}
        {pendingEntries.length > 0 && (
          <section className="surface-card rounded-3xl border-amber-300 p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-amber-950">منتظر</h2>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void triggerSync(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                ہم آہنگ کریں
              </button>
            </div>
            <div className="divide-y divide-[#eef3f0]">
              {pendingEntries.map((item) => (
                <div
                  key={item.clientSubmissionId}
                  data-testid="pending-entry-row"
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <div className="font-sans font-bold text-[#0f2419] tabular-nums">
                      {formatCount(item.quantity)}
                    </div>
                    <div className="text-xs text-[#6b7d72]">
                      {formatDateTime(item.clientSubmittedAt)}
                    </div>
                    {item.lastError && (
                      <div className="mt-1 text-[11px] font-medium text-red-700">
                        {item.lastError}
                      </div>
                    )}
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
                        ? "جاری"
                        : item.syncStatus === "failed"
                        ? "ناکام"
                        : "منتظر"}
                    </span>
                    {item.permanentFailure && (
                      <button
                        type="button"
                        onClick={async () => {
                          await dismissPermanentFailedSubmission(item.clientSubmissionId);
                          await refreshLocalQueue(summary.member.id);
                        }}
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

        {/* Personal History */}
        <section className="surface-card rounded-3xl p-4 sm:p-6">
          <h2 className="mb-3 text-sm font-bold text-[#0f2419] sm:text-base">تاریخ</h2>

          {syncedEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#dde7e0] bg-[#f8fbf9] py-8 text-center text-xs text-[#6b7d72]">
              —
            </div>
          ) : (
            <div className="divide-y divide-[#eef3f0]">
              {syncedEntries.map((entry) => {
                const isReversal = entry.entry_type === "reversal";
                const isReversed = entry.status === "reversed";
                const isAdjustment = entry.entry_type === "adjustment";
                return (
                  <div
                    key={entry.id}
                    data-testid="synced-entry-row"
                    className="flex items-center justify-between gap-3 py-3 text-sm"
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
                        {(isReversal || isReversed || isAdjustment) && (
                          <span className="text-[11px] font-medium text-[#6b7d72]">
                            {isReversal
                              ? "واپسی"
                              : isAdjustment
                              ? "درست شدہ"
                              : "واپس شدہ"}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#6b7d72]">
                        {formatDateTime(entry.server_created_at)}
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
                        className="min-h-[34px] rounded-xl border border-[#dde7e0] px-3 py-1 text-xs font-medium text-[#41594c] transition hover:border-[#0f5132] hover:text-[#0f5132]"
                      >
                        درستگی
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Correction Requests */}
        {corrections.length > 0 && (
          <section className="surface-card rounded-3xl p-4 sm:p-6">
            <h2 className="mb-3 text-sm font-bold text-[#0f2419]">درخواستیں</h2>
            <div className="divide-y divide-[#eef3f0]">
              {corrections.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#0f2419]">
                      {req.request_type === "reverse"
                        ? "واپسی"
                        : formatCount(req.requested_quantity || "0")}
                    </span>
                    <span className="mr-2 text-[#41594c]">— {req.reason}</span>
                    {req.admin_note && (
                      <div className="mt-0.5 text-[#0f5132]">{req.admin_note}</div>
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

      {/* Correction Modal */}
      {correctionTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
          <div className="pb-safe w-full max-w-md rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0f2419]">درستگی</h3>
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                className="rounded-lg p-1.5 text-[#41594c] hover:bg-[#f6f9f7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCorrectionSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCorrectionType("reverse")}
                  className={`min-h-[42px] rounded-xl border text-xs font-semibold ${
                    correctionType === "reverse"
                      ? "border-[#0f5132] bg-[#e9f5ee] text-[#0f5132]"
                      : "border-[#dfe8e2] text-[#41594c]"
                  }`}
                >
                  واپسی
                </button>
                <button
                  type="button"
                  onClick={() => setCorrectionType("adjust")}
                  className={`min-h-[42px] rounded-xl border text-xs font-semibold ${
                    correctionType === "adjust"
                      ? "border-[#0f5132] bg-[#e9f5ee] text-[#0f5132]"
                      : "border-[#dfe8e2] text-[#41594c]"
                  }`}
                >
                  تبدیلی
                </button>
              </div>

              {correctionType === "adjust" && (
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  value={correctionQty}
                  onChange={(e) => setCorrectionQty(e.target.value)}
                  placeholder="نئی تعداد"
                  className="font-sans min-h-[48px] w-full rounded-2xl border border-[#cbd7d0] px-3 py-2 text-center text-base font-semibold tabular-nums focus:border-[#0f5132] focus:outline-none"
                />
              )}

              <textarea
                required
                minLength={3}
                maxLength={500}
                rows={3}
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="وجہ"
                className="w-full rounded-2xl border border-[#cbd7d0] px-3.5 py-2.5 text-base focus:border-[#0f5132] focus:outline-none sm:text-sm"
              />

              <button
                type="submit"
                disabled={correctionSubmitting}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0b3d26] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {correctionSubmitting ? "..." : "ارسال"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
