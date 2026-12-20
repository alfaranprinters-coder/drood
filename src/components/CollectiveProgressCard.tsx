"use client";

import type { MissionAggregate } from "@/lib/types";
import { formatCount } from "@/lib/ledger";

interface CollectiveProgressCardProps {
  aggregate: MissionAggregate;
  showDuroodText?: boolean;
}

const STATUS_LABELS: Record<MissionAggregate["status"], { text: string; cls: string }> = {
  active: { text: "مشن جاری ہے", cls: "bg-[#e9f5ee] text-[#0f5132] border-[#b8dcc6]" },
  paused: { text: "مشن عارضی طور پر موقوف", cls: "bg-amber-50 text-amber-900 border-amber-200" },
  completed: { text: "ہدف مکمل ہو گیا", cls: "bg-[#0f5132] text-white border-[#0f5132]" },
};

export function CollectiveProgressCard({
  aggregate,
  showDuroodText = true,
}: CollectiveProgressCardProps) {
  const statusMeta = STATUS_LABELS[aggregate.status] ?? STATUS_LABELS.active;
  const overCompleted = BigInt(aggregate.over_completed_by || "0") > BigInt(0);

  return (
    <section className="space-y-5">
      {showDuroodText && (
        <div className="rounded-2xl border border-[#dfe8e2] bg-[#f6f9f7] px-5 py-6 text-center sm:px-8 sm:py-8">
          <div className="mb-3 flex justify-center">
            <span className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${statusMeta.cls}`}>
              {statusMeta.text}
            </span>
          </div>
          <p
            lang="ar"
            dir="rtl"
            data-testid="durood-text-display"
            className="font-arabic mx-auto max-w-3xl text-2xl font-normal text-[#0f2419] sm:text-3xl md:text-[2rem]"
          >
            {aggregate.durood_text_ar}
          </p>
          {aggregate.description && (
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-[#41594c]">
              {aggregate.description}
            </p>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-[#dfe8e2] bg-white p-5 shadow-xs sm:p-7">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold text-[#0f2419]">اجتماعی پیش رفت</h2>
          <span
            data-testid="progress-percentage"
            className="font-sans text-lg font-bold text-[#0f5132] tabular-nums"
          >
            {Number(aggregate.actual_progress_percent).toFixed(2)}%
          </span>
        </div>

        {/* Crisp flat progress bar */}
        <div
          role="progressbar"
          aria-valuenow={Math.round(Number(aggregate.progress_percent))}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-3.5 w-full overflow-hidden rounded-full bg-[#e9f5ee]"
        >
          <div
            className="h-full rounded-full bg-[#0f5132] transition-[width] duration-300"
            style={{ width: `${Math.min(Math.max(Number(aggregate.progress_percent), 0), 100)}%` }}
          />
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#dfe8e2] bg-[#f6f9f7] p-4 text-center">
            <div className="text-xs font-medium text-[#41594c]">مکمل شدہ درود شریف</div>
            <div
              data-testid="collective-total"
              className="font-sans mt-1.5 text-3xl font-bold tracking-tight text-[#0f5132] tabular-nums sm:text-4xl"
            >
              {formatCount(aggregate.total_completed)}
            </div>
          </div>

          <div className="rounded-xl border border-[#dfe8e2] bg-white p-4 text-center">
            <div className="text-xs font-medium text-[#41594c]">مرکزی ہدف</div>
            <div
              data-testid="collective-target"
              className="font-sans mt-1.5 text-2xl font-bold tracking-tight text-[#0f2419] tabular-nums sm:text-3xl"
            >
              {formatCount(aggregate.target_count)}
            </div>
          </div>

          <div className="rounded-xl border border-[#dfe8e2] bg-white p-4 text-center">
            <div className="text-xs font-medium text-[#41594c]">
              {overCompleted ? "ہدف سے زائد" : "باقی ہدف"}
            </div>
            <div
              data-testid="collective-remaining"
              className={`font-sans mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
                overCompleted ? "text-[#198754]" : "text-[#0f2419]"
              }`}
            >
              {overCompleted
                ? `+${formatCount(aggregate.over_completed_by)}`
                : formatCount(aggregate.remaining_count)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
