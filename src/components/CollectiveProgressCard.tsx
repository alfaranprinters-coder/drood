"use client";

import type { MissionAggregate } from "@/lib/types";
import { formatCount } from "@/lib/ledger";

interface CollectiveProgressCardProps {
  aggregate: MissionAggregate;
  showDuroodText?: boolean;
}

const STATUS_LABELS: Record<
  MissionAggregate["status"],
  { text: string; cls: string; dot: string }
> = {
  active: {
    text: "مشن جاری ہے",
    cls: "bg-[#e9f5ee] text-[#0f5132] border-[#b8dcc6]",
    dot: "bg-[#198754]",
  },
  paused: {
    text: "عارضی طور پر موقوف",
    cls: "bg-amber-50 text-amber-900 border-amber-200",
    dot: "bg-amber-500",
  },
  completed: {
    text: "ہدف مکمل ہو گیا",
    cls: "bg-[#0f5132] text-white border-[#0f5132]",
    dot: "bg-[#c9e6d5]",
  },
};

export function CollectiveProgressCard({
  aggregate,
  showDuroodText = true,
}: CollectiveProgressCardProps) {
  const statusMeta = STATUS_LABELS[aggregate.status] ?? STATUS_LABELS.active;
  const overCompleted = BigInt(aggregate.over_completed_by || "0") > BigInt(0);
  const pct = Math.min(Math.max(Number(aggregate.progress_percent), 0), 100);

  return (
    <section className="space-y-4 sm:space-y-5">
      {showDuroodText && (
        <div className="surface-card relative overflow-hidden rounded-3xl px-4 py-6 text-center sm:px-8 sm:py-9">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#0f5132] via-[#198754] to-[#0f5132]"
          />

          <div className="mb-4 flex justify-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold ${statusMeta.cls}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
              {statusMeta.text}
            </span>
          </div>

          <p
            lang="ar"
            dir="rtl"
            data-testid="durood-text-display"
            className="font-arabic mx-auto max-w-3xl text-[1.45rem] font-normal leading-[2.3] text-[#0f2419] sm:text-3xl sm:leading-[2.35] md:text-[2.05rem]"
          >
            {aggregate.durood_text_ar}
          </p>

          {aggregate.description && (
            <>
              <div
                aria-hidden="true"
                className="mx-auto my-4 h-px w-16 bg-[#b8944f]/45"
              />
              <p className="mx-auto max-w-2xl text-[13px] leading-7 text-[#41594c] sm:text-sm">
                {aggregate.description}
              </p>
            </>
          )}
        </div>
      )}

      <div className="surface-card rounded-3xl p-4 sm:p-7">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0f2419] sm:text-base">
            اجتماعی پیش رفت
          </h2>
          <span
            data-testid="progress-percentage"
            className="font-sans rounded-full bg-[#e9f5ee] px-3 py-0.5 text-sm font-bold text-[#0f5132] tabular-nums sm:text-base"
          >
            {Number(aggregate.actual_progress_percent).toFixed(2)}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-3.5 w-full overflow-hidden rounded-full bg-[#e6f1eb]"
        >
          <div
            className="h-full rounded-full bg-gradient-to-l from-[#0f5132] to-[#198754] transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Mobile-first stat grid: 1 prominent hero card + 2 clean side-by-side cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:grid-cols-3 sm:gap-4">
          <div className="col-span-2 rounded-2xl border border-[#b8dcc6] bg-gradient-to-b from-[#f0f8f3] to-[#e9f5ee]/70 px-4 py-4 text-center sm:col-span-1 sm:py-5">
            <div className="text-xs font-semibold text-[#2d5742]">
              مکمل شدہ تعداد
            </div>
            <div
              data-testid="collective-total"
              className="font-sans mt-1 break-all text-[2.1rem] leading-tight font-bold tracking-tight text-[#0f5132] tabular-nums sm:text-3xl md:text-[2.25rem]"
            >
              {formatCount(aggregate.total_completed)}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#dde7e0] bg-[#fafcfb] px-3 py-3.5 text-center sm:px-4 sm:py-5">
            <div className="text-xs font-medium text-[#41594c]">مرکزی ہدف</div>
            <div
              data-testid="collective-target"
              className="font-sans mt-1.5 break-all text-xl font-bold tracking-tight text-[#0f2419] tabular-nums sm:text-2xl md:text-3xl"
            >
              {formatCount(aggregate.target_count)}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#dde7e0] bg-[#fafcfb] px-3 py-3.5 text-center sm:px-4 sm:py-5">
            <div className="text-xs font-medium text-[#41594c]">
              {overCompleted ? "ہدف سے زائد" : "باقی ہدف"}
            </div>
            <div
              data-testid="collective-remaining"
              className={`font-sans mt-1.5 break-all text-xl font-bold tracking-tight tabular-nums sm:text-2xl md:text-3xl ${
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
