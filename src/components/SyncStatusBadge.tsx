"use client";

import { Wifi, WifiOff, RefreshCw, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import type { SyncState } from "@/lib/types";

interface SyncStatusBadgeProps {
  isOnline: boolean;
  syncState: SyncState;
  pendingCount: number;
  onSyncNow?: () => void;
  isSyncing?: boolean;
}

export function SyncStatusBadge({
  isOnline,
  syncState,
  pendingCount,
  onSyncNow,
  isSyncing,
}: SyncStatusBadgeProps) {
  let label = "آن لائن";
  let classes = "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]";
  let Icon = Wifi;

  if (!isOnline) {
    label = "آف لائن";
    classes = "border-amber-300 bg-amber-50 text-amber-900";
    Icon = WifiOff;
  } else if (syncState === "syncing" || isSyncing) {
    label = "ہم آہنگی جاری ہے";
    classes = "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]";
    Icon = RefreshCw;
  } else if (syncState === "failed") {
    label = "ہم آہنگی ناکام";
    classes = "border-red-300 bg-red-50 text-red-900";
    Icon = AlertTriangle;
  } else if (pendingCount > 0 || syncState === "pending") {
    label = "ہم آہنگی کے منتظر";
    classes = "border-amber-300 bg-amber-50 text-amber-900";
    Icon = Clock;
  } else if (syncState === "synced") {
    label = "کامیابی سے ہم آہنگ";
    classes = "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]";
    Icon = CheckCircle2;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        data-testid="sync-status-badge"
        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${classes}`}
      >
        <Icon className={`h-3.5 w-3.5 shrink-0 ${isSyncing || syncState === "syncing" ? "animate-spin" : ""}`} />
        {label}
      </span>

      <span
        data-testid="pending-count-badge"
        className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${
          pendingCount > 0
            ? "border-amber-300 bg-amber-50 text-amber-900"
            : "border-[#dde7e0] bg-white text-[#41594c]"
        }`}
      >
        منتظر: {pendingCount}
      </span>

      {onSyncNow && (
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          data-testid="manual-sync-btn"
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#0f5132]/25 bg-white px-3 py-1 text-xs font-semibold text-[#0f5132] transition hover:bg-[#e9f5ee] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 shrink-0 ${isSyncing ? "animate-spin" : ""}`} />
          ہم آہنگ کریں
        </button>
      )}
    </div>
  );
}
