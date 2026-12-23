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

function CornerRosette({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      className={`pointer-events-none absolute h-7 w-7 text-[#b8944f] sm:h-9 sm:w-9 ${className}`}
      fill="none"
    >
      {/* Outer Arabic L-frame with stepped notch */}
      <path
        d="M34 2H12L10 6H6L2 10V34"
        stroke="#0f5132"
        strokeOpacity="0.45"
        strokeWidth="1.25"
      />
      <path
        d="M30 6H14L12 9H9L6 12V30"
        stroke="currentColor"
        strokeWidth="1"
        strokeOpacity="0.8"
      />
      {/* 8-point Islamic star rosette */}
      <g transform="translate(13 13)" fill="currentColor">
        <rect x="-4" y="-4" width="8" height="8" rx="0.5" fillOpacity="0.85" />
        <rect
          x="-4"
          y="-4"
          width="8"
          height="8"
          rx="0.5"
          transform="rotate(45)"
          fillOpacity="0.85"
        />
        <circle cx="0" cy="0" r="2.1" fill="#0f5132" />
        <circle cx="0" cy="0" r="0.9" fill="#f3dca8" />
      </g>
    </svg>
  );
}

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
        <div className="relative overflow-hidden rounded-[2rem] border-2 border-[#b8944f]/65 bg-gradient-to-b from-[#0c3f27] via-[#0f5132] to-[#09321f] p-2 shadow-[0_18px_40px_-20px_rgba(11,59,36,0.7)] sm:p-3">
          {/* Outer royal gold filigree border inside emerald band */}
          <div className="relative rounded-[1.5rem] border border-[#e5c984]/60 bg-gradient-to-b from-[#fffdf8] via-[#f9f4e7] to-[#f4ecda] p-1.5 sm:p-2">
            {/* Inner double manuscript border */}
            <div className="relative overflow-hidden rounded-[1.2rem] border border-[#0f5132]/35 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.92)_0%,rgba(247,241,226,0.78)_68%,rgba(232,220,190,0.42)_100%)] px-4 py-8 text-center sm:px-9 sm:py-11">
              {/* Four geometric Islamic corner rosettes */}
              <CornerRosette className="top-1.5 right-1.5" />
              <CornerRosette className="top-1.5 left-1.5 -scale-x-100" />
              <CornerRosette className="bottom-1.5 right-1.5 -scale-y-100" />
              <CornerRosette className="bottom-1.5 left-1.5 -scale-x-100 -scale-y-100" />

              {/* Subtle decorative vertical side rails */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-14 right-3 w-px bg-gradient-to-b from-transparent via-[#b8944f]/55 to-transparent sm:right-4"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-14 left-3 w-px bg-gradient-to-b from-transparent via-[#b8944f]/55 to-transparent sm:left-4"
              />

              {/* Top Arabic Shamsa / Taj crest with status */}
              <div className="relative mb-5 flex items-center justify-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#b8944f]/65 bg-white/90 px-4 py-1 shadow-[0_2px_8px_rgba(15,81,50,0.08)]">
                  <span className="h-1.5 w-1.5 rotate-45 bg-[#b8944f]" />
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      aggregate.status === "paused"
                        ? "text-amber-800"
                        : "text-[#0f5132]"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                    {statusMeta.text}
                  </span>
                  <span className="h-1.5 w-1.5 rotate-45 bg-[#b8944f]" />
                </div>
              </div>

              {/* Top illuminated divider */}
              <div
                aria-hidden="true"
                className="relative mx-auto mb-5 flex max-w-sm items-center justify-center gap-3"
              >
                <span className="h-px flex-1 bg-gradient-to-l from-[#b8944f] via-[#0f5132]/40 to-transparent" />
                <svg
                  viewBox="0 0 40 16"
                  className="h-4 w-10 text-[#b8944f]"
                  fill="none"
                >
                  <path
                    d="M2 8C8 8 11 2 20 2C29 2 32 8 38 8C32 8 29 14 20 14C11 14 8 8 2 8Z"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    fill="#fbf6ea"
                  />
                  <circle cx="20" cy="8" r="2.6" fill="#0f5132" />
                  <circle cx="20" cy="8" r="1.1" fill="#e5c984" />
                </svg>
                <span className="h-px flex-1 bg-gradient-to-r from-[#b8944f] via-[#0f5132]/40 to-transparent" />
              </div>

              {/* Blessed Durood Sharif Arabic Calligraphy */}
              <p
                lang="ar"
                dir="rtl"
                data-testid="durood-text-display"
                className="font-arabic relative mx-auto max-w-3xl text-balance text-[1.85rem] font-bold leading-[2.35] tracking-normal text-[#09321f] drop-shadow-[0_1px_0_rgba(255,255,255,0.95)] sm:text-[2.45rem] sm:leading-[2.35] md:text-[2.75rem]"
              >
                {aggregate.durood_text_ar}
              </p>

              {/* Bottom illuminated divider */}
              <div
                aria-hidden="true"
                className="relative mx-auto mt-6 flex max-w-sm items-center justify-center gap-2.5"
              >
                <span className="h-px flex-1 bg-gradient-to-l from-[#b8944f] via-[#0f5132]/40 to-transparent" />
                <span className="h-1.5 w-1.5 rotate-45 bg-[#b8944f]" />
                <span className="h-2.5 w-2.5 rotate-45 border border-[#b8944f] bg-[#0f5132]" />
                <span className="h-1.5 w-1.5 rotate-45 bg-[#b8944f]" />
                <span className="h-px flex-1 bg-gradient-to-r from-[#b8944f] via-[#0f5132]/40 to-transparent" />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="surface-card rounded-3xl p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0f2419] sm:text-base">پیش رفت</h2>
          <span
            data-testid="progress-percentage"
            className="font-sans rounded-full border border-[#b8dcc6] bg-[#e9f5ee] px-3 py-0.5 text-sm font-bold text-[#0f5132] tabular-nums"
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
            className="h-full rounded-full bg-gradient-to-l from-[#0b3d26] via-[#198754] to-[#b8944f] transition-[width] duration-500"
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
