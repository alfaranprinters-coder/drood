"use client";

import { BookOpen, Quote, ScrollText, Sparkles } from "lucide-react";

export type HubSection = "durood" | "ayah" | "hadith" | "quote";

interface QuickHubNavProps {
  active: HubSection;
  onSelect: (section: HubSection) => void;
  neutralMode?: boolean;
  hideSecondaryRow?: boolean;
}

const HUB_ITEMS: Array<{
  id: HubSection;
  label: string;
  subtitle: string;
  icon: typeof Sparkles;
  activeClass: string;
  iconActiveClass: string;
}> = [
  {
    id: "durood",
    label: "درود شریف",
    subtitle: "اجتماعی ذکر",
    icon: Sparkles,
    activeClass:
      "border-[#0f5132] bg-gradient-to-br from-[#0f5132] to-[#08341f] text-white shadow-[0_8px_20px_-10px_rgba(15,81,50,0.65)]",
    iconActiveClass: "bg-[#d4b16a]/20 text-[#f3dca8] border-[#d4b16a]/40",
  },
  {
    id: "ayah",
    label: "آج کی آیت",
    subtitle: "قرآنی پیغام",
    icon: BookOpen,
    activeClass:
      "border-[#0f5132] bg-gradient-to-br from-[#0f5132] to-[#146c43] text-white shadow-[0_8px_20px_-10px_rgba(15,81,50,0.55)]",
    iconActiveClass: "bg-white/15 text-[#f3dca8] border-white/25",
  },
  {
    id: "hadith",
    label: "آج کی حدیث",
    subtitle: "فرمانِ نبوی ﷺ",
    icon: ScrollText,
    activeClass:
      "border-[#8c6b28] bg-gradient-to-br from-[#8c6b28] to-[#684e19] text-white shadow-[0_8px_20px_-10px_rgba(140,107,40,0.6)]",
    iconActiveClass: "bg-white/15 text-[#fdf0cf] border-white/30",
  },
  {
    id: "quote",
    label: "آج کی بات",
    subtitle: "روحانی نصیحت",
    icon: Quote,
    activeClass:
      "border-[#1c4b37] bg-gradient-to-br from-[#1c4b37] to-[#0f2f21] text-white shadow-[0_8px_20px_-10px_rgba(15,47,33,0.6)]",
    iconActiveClass: "bg-[#d4b16a]/20 text-[#f3dca8] border-[#d4b16a]/35",
  },
];

export function QuickHubNav({
  active,
  onSelect,
  neutralMode = false,
  hideSecondaryRow = false,
}: QuickHubNavProps) {
  const [duroodItem, ...secondaryItems] = HUB_ITEMS;
  const DuroodIcon = duroodItem.icon;
  const isDuroodActive = !neutralMode && active === duroodItem.id;

  return (
    <nav aria-label="مرکزی حصے" className="space-y-3 sm:space-y-3.5">
      {/* Primary Featured Card: Durood Sharif */}
      <button
        type="button"
        onClick={() => onSelect(duroodItem.id)}
        aria-pressed={isDuroodActive}
        className={`group relative flex min-h-[88px] w-full items-center justify-center gap-3.5 overflow-hidden rounded-2xl border-2 px-5 py-4 transition duration-200 active:scale-[0.99] sm:min-h-[96px] sm:gap-4 sm:px-6 ${
          isDuroodActive
            ? duroodItem.activeClass
            : neutralMode
              ? "durood-cta-glow durood-cta-shimmer text-[#0b2e1e] hover:border-[#b8944f]"
              : "border-[#d8e5dd] bg-white text-[#0f2419] shadow-[0_2px_6px_rgba(15,36,25,0.05)] hover:border-[#b8944f]/60 hover:bg-[#fcfdfc]"
        }`}
      >
        {isDuroodActive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-l from-transparent via-[#e5c984] to-transparent"
          />
        )}

        {!isDuroodActive && neutralMode && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 flex h-3 w-3 items-center justify-center"
          >
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#198754] opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0f5132]" />
          </span>
        )}

        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition sm:h-13 sm:w-13 ${
            isDuroodActive
              ? duroodItem.iconActiveClass
              : neutralMode
                ? "durood-cta-icon border-[#198754] bg-[#c6e8d4] text-[#0b3d26]"
                : "border-[#e0ece5] bg-[#f4f9f6] text-[#0f5132] group-hover:border-[#b8944f]/40 group-hover:bg-[#fbf6ea] group-hover:text-[#7c5d1e]"
          }`}
        >
          <DuroodIcon className="h-5.5 w-5.5 sm:h-6 sm:w-6" />
        </div>

        <div className="min-w-0 text-right">
          <div className="text-base font-bold leading-snug sm:text-lg">
            {duroodItem.label}
          </div>
          <div
            className={`text-xs font-medium sm:text-[13px] ${
              isDuroodActive ? "text-white/85" : "text-[#587063]"
            }`}
          >
            {duroodItem.subtitle}
          </div>
        </div>
      </button>

      {/* Secondary Row: 3 Equal Justified Cards */}
      {!hideSecondaryRow && (
      <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
        {secondaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = !neutralMode && active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-pressed={isActive}
              className={`group relative flex min-h-[92px] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border px-2 py-3 text-center transition duration-200 active:scale-[0.98] sm:min-h-[84px] sm:flex-row sm:gap-3 sm:px-4 sm:py-3 sm:text-right ${
                isActive
                  ? item.activeClass
                  : neutralMode
                    ? "border-[#c9ddd1] bg-white text-[#0b2e1e] shadow-[0_4px_16px_-10px_rgba(15,81,50,0.22)] hover:border-[#b8944f] hover:bg-[#fffdf8]"
                    : "border-[#d8e5dd] bg-white text-[#0f2419] shadow-[0_1px_3px_rgba(15,36,25,0.04)] hover:border-[#b8944f]/60 hover:bg-[#fcfdfc]"
              }`}
            >
              {/* Subtle top gold line on active card */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-l from-transparent via-[#e5c984] to-transparent"
                />
              )}

              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition sm:h-10 sm:w-10 ${
                  isActive
                    ? item.iconActiveClass
                    : "border-[#e0ece5] bg-[#f4f9f6] text-[#0f5132] group-hover:border-[#b8944f]/40 group-hover:bg-[#fbf6ea] group-hover:text-[#7c5d1e]"
                }`}
              >
                <Icon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
              </div>

              <div className="min-w-0">
                <div className="text-[12px] font-bold leading-snug sm:text-sm">
                  {item.label}
                </div>
                <div
                  className={`text-[10px] font-medium leading-tight sm:text-[11px] ${
                    isActive ? "text-white/80" : "text-[#587063]"
                  }`}
                >
                  {item.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      )}
    </nav>
  );
}
