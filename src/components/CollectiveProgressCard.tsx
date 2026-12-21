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
    text: "جاری",
    cls: "bg-[#e9f5ee] text-[#0f5132] border-[#b8dcc6]",
    dot: "bg-[#198754]",
  },
  paused: {
    text: "موقوف",
    cls: "bg-amber-50 text-amber-900 border-amber-200",
    dot: "bg-amber-500",
  },
  completed: {
    text: "مکمل",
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
        <div className="relative overflow-hidden rounded-3xl border border-[#c6ded0] bg-gradient-to-b from-[#fefefd] via-[#f7fbf8] to-[#edf6f0] p-2.5 shadow-[0_2px_8px_rgba(15,36,25,0.04),0_14px_34px_-18px_rgba(15,81,50,0.22)] sm:p-3.5">
          {/* Top emerald & gold accent bar */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#0f5132] via-[#b8944f] to-[#0f5132]"
          />

          {/* Inner ornamental manuscript frame */}
          <div className="relative overflow-hidden rounded-[1.25rem] border border-[#b8944f]/35 bg-white/60 px-4 py-6 text-center backdrop-blur-[2px] sm:px-8 sm:py-9">
            {/* Subtle radial halo behind the blessed text */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(184,148,79,0.09)_0%,rgba(25,135,84,0.03)_45%,transparent_75%)]"
            />

            {/* Corner geometric accents */}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="pointer-events-none absolute top-2.5 right-2.5 h-5 w-5 text-[#b8944f]/55"
              fill="none"
            >
              <path d="M22 2H10M22 2V14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="18" cy="6" r="1.5" fill="currentColor" />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="pointer-events-none absolute top-2.5 left-2.5 h-5 w-5 text-[#b8944f]/55"
              fill="none"
            >
              <path d="M2 2H14M2 2V14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="6" cy="6" r="1.5" fill="currentColor" />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="pointer-events-none absolute bottom-2.5 right-2.5 h-5 w-5 text-[#b8944f]/55"
              fill="none"
            >
              <path d="M22 22H10M22 22V10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="18" cy="18" r="1.5" fill="currentColor" />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="pointer-events-none absolute bottom-2.5 left-2.5 h-5 w-5 text-[#b8944f]/55"
              fill="none"
            >
              <path d="M2 22H14M2 22V10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="6" cy="18" r="1.5" fill="currentColor" />
            </svg>

            {/* Status badge */}
            <div className="relative mb-4 flex justify-center">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold shadow-2xs ${statusMeta.cls}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                {statusMeta.text}
              </span>
            </div>

            {/* Top ornamental divider */}
            <div aria-hidden="true" className="relative mx-auto mb-4 flex max-w-xs items-center justify-center gap-3">
              <span className="h-px flex-1 bg-gradient-to-l from-[#b8944f]/60 to-transparent" />
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#b8944f]" fill="currentColor">
                <path d="M12 2L14.5 7.5L20 6L16.5 11L22 12L16.5 13L20 18L14.5 16.5L12 22L9.5 16.5L4 18L7.5 13L2 12L7.5 11L4 6L9.5 7.5L12 2Z" />
              </svg>
              <span className="h-px flex-1 bg-gradient-to-r from-[#b8944f]/60 to-transparent" />
            </div>

            {/* Blessed Durood text */}
            <p
              lang="ar"
              dir="rtl"
              data-testid="durood-text-display"
              className="font-arabic relative mx-auto max-w-3xl text-balance text-[1.65rem] font-bold leading-[2.25] tracking-normal text-[#0b2e1e] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)] sm:text-[2.25rem] sm:leading-[2.3] md:text-[2.5rem]"
            >
              {aggregate.durood_text_ar}
            </p>

            {/* Bottom ornamental divider */}
            <div aria-hidden="true" className="relative mx-auto mt-5 flex max-w-xs items-center justify-center gap-3">
              <span className="h-px flex-1 bg-gradient-to-l from-[#0f5132]/35 to-transparent" />
              <span className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-[#b8944f]" />
              <span className="h-2 w-2 rotate-45 rounded-[1px] border border-[#0f5132]/50 bg-[#e9f5ee]" />
              <span className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-[#b8944f]" />
              <span className="h-px flex-1 bg-gradient-to-r from-[#0f5132]/35 to-transparent" />
            </div>
          </div>
        </div>
      )}

      <div className="surface-card rounded-3xl p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0f2419] sm:text-base">پیش رفت</h2>
          <span
            data-testid="progress-percentage"
            className="font-sans rounded-full bg-[#e9f5ee] px-3 py-0.5 text-sm font-bold text-[#0f5132] tabular-nums"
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

        <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:grid-cols-3 sm:gap-4">
          <div className="col-span-2 rounded-2xl border border-[#b8dcc6] bg-gradient-to-b from-[#f0f8f3] to-[#e9f5ee]/70 px-4 py-4 text-center sm:col-span-1 sm:py-5">
            <div className="text-xs font-semibold text-[#2d5742]">مکمل</div>
            <div
              data-testid="collective-total"
              className="font-sans mt-1 break-all text-[2.2rem] leading-tight font-bold tracking-tight text-[#0f5132] tabular-nums sm:text-3xl md:text-[2.25rem]"
            >
              {formatCount(aggregate.total_completed)}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#dde7e0] bg-[#fafcfb] px-3 py-3.5 text-center sm:px-4 sm:py-5">
            <div className="text-xs font-medium text-[#41594c]">ہدف</div>
            <div
              data-testid="collective-target"
              className="font-sans mt-1.5 break-all text-xl font-bold tracking-tight text-[#0f2419] tabular-nums sm:text-2xl md:text-3xl"
            >
              {formatCount(aggregate.target_count)}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#dde7e0] bg-[#fafcfb] px-3 py-3.5 text-center sm:px-4 sm:py-5">
            <div className="text-xs font-medium text-[#41594c]">
              {overCompleted ? "زائد" : "باقی"}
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
