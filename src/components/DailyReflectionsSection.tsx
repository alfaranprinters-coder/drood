"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  Check,
  Copy,
  Pin,
  Quote,
  ScrollText,
  Share2,
} from "lucide-react";
import type {
  DailyReflection,
  DailyReflectionsPayload,
  ReflectionCategory,
} from "@/lib/types";
import {
  formatUrduDisplayDate,
  REFLECTION_CATEGORY_META,
} from "@/lib/dailyReflectionsShared";

const CACHE_KEY = "daily_reflections_cache_v1";

const CATEGORY_ICONS: Record<ReflectionCategory, typeof BookOpen> = {
  ayah: BookOpen,
  hadith: ScrollText,
  quote: Quote,
};

interface DailyReflectionsSectionProps {
  initialItems: DailyReflection[];
  supabaseConfigured: boolean;
  controlledCategory?: ReflectionCategory | null;
  onCategoryChange?: (category: ReflectionCategory) => void;
  hideHeaderTabs?: boolean;
}

function formatShareText(item: DailyReflection): string {
  const meta = REFLECTION_CATEGORY_META[item.category];
  const lines: string[] = [item.title || meta.label];
  if (item.arabic_text) {
    lines.push("", item.arabic_text);
  }
  lines.push("", item.urdu_text);
  if (item.reference) {
    lines.push("", `— ${item.reference}`);
  }
  lines.push("", "اصلاح و ارشاد");
  return lines.join("\n");
}

function readCachedReflections(): DailyReflection[] | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyReflection[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedReflections(items: DailyReflection[]): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function DailyReflectionsSection({
  initialItems,
  supabaseConfigured,
  controlledCategory,
  onCategoryChange,
  hideHeaderTabs = false,
}: DailyReflectionsSectionProps) {
  const [items, setItems] = useState<DailyReflection[]>(initialItems);
  const [internalCategory, setInternalCategory] =
    useState<ReflectionCategory | null>(() => initialItems[0]?.category ?? null);
  const selectedCategory =
    controlledCategory !== undefined ? controlledCategory : internalCategory;
  const setSelectedCategory = (cat: ReflectionCategory) => {
    setInternalCategory(cat);
    onCategoryChange?.(cat);
  };
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (initialItems.length > 0) {
        writeCachedReflections(initialItems);
      }

      if (!supabaseConfigured) return;

      try {
        const res = await fetch("/api/daily-reflections", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as DailyReflectionsPayload;
          if (active && Array.isArray(data.items) && data.items.length > 0) {
            setItems(data.items);
            writeCachedReflections(data.items);
            setInternalCategory((prev) =>
              prev && data.items.some((i) => i.category === prev)
                ? prev
                : data.items[0].category
            );
            return;
          }
          if (active && Array.isArray(data.items) && data.items.length === 0) {
            return;
          }
        }
      } catch {
        // Fallback to cached copy when offline
      }

      const cached = readCachedReflections();
      if (active && cached && cached.length > 0) {
        setItems(cached);
        setInternalCategory((prev) =>
          prev && cached.some((i) => i.category === prev)
            ? prev
            : cached[0].category
        );
      }
    };

    void load();

    const handleRefresh = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };
    const handleOnline = () => {
      void load();
    };

    document.addEventListener("visibilitychange", handleRefresh);
    window.addEventListener("online", handleOnline);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleRefresh);
      window.removeEventListener("online", handleOnline);
    };
  }, [initialItems, supabaseConfigured]);

  const activeItem = useMemo(() => {
    if (items.length === 0) return null;
    if (selectedCategory) {
      const match = items.find((i) => i.category === selectedCategory);
      if (match) return match;
    }
    return items[0];
  }, [items, selectedCategory]);

  if (items.length === 0 || !activeItem) {
    return null;
  }

  const meta = REFLECTION_CATEGORY_META[activeItem.category];
  const ActiveIcon = CATEGORY_ICONS[activeItem.category];

  const handleCopy = async (item: DailyReflection) => {
    const text = formatShareText(item);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleShare = async (item: DailyReflection) => {
    const text = formatShareText(item);
    const title = item.title || REFLECTION_CATEGORY_META[item.category].label;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text });
        setSharedId(item.id);
        window.setTimeout(() => setSharedId(null), 2000);
        return;
      } catch {
        // User cancelled or share failed; fall back silently
      }
    }
    await handleCopy(item);
  };

  return (
    <section
      aria-label="روزانہ کا پیغام"
      data-testid="daily-reflections-section"
      className="relative overflow-hidden rounded-3xl border border-[#d6e4dc] bg-white shadow-[0_2px_8px_rgba(15,36,25,0.03),0_12px_30px_-18px_rgba(15,81,50,0.16)]"
    >
      {/* Subtle emerald-gold top accent */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-l from-[#198754] via-[#b8944f] to-[#0f5132]"
      />

      <div className="p-4 sm:p-6">
        {/* Header row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e0cfa6] bg-[#fbf6ea] text-[#7c5d1e]">
              <ActiveIcon className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0f2419] sm:text-base">
                روزانہ کی رہنمائی
              </h2>
              <div className="flex items-center gap-1 text-[11px] text-[#556d60]">
                <Calendar className="h-3 w-3" />
                <span>{formatUrduDisplayDate(activeItem.publish_date)}</span>
              </div>
            </div>
          </div>

          {/* Category pill tabs */}
          {!hideHeaderTabs && items.length > 1 && (
            <div
              role="tablist"
              aria-label="روزانہ پیغام کی اقسام"
              className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#e3ece7] bg-[#f6f9f7] p-1"
            >
              {items.map((item) => {
                const isSelected = item.category === activeItem.category;
                const itemMeta = REFLECTION_CATEGORY_META[item.category];
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedCategory(item.category)}
                    className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-bold transition ${
                      isSelected
                        ? "bg-[#0f5132] text-white shadow-2xs"
                        : "text-[#41594c] hover:bg-white hover:text-[#0f2419]"
                    }`}
                  >
                    {itemMeta.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Content body */}
        <article className="mt-4 rounded-2xl border border-[#e6eee9] bg-gradient-to-b from-[#fafcfb] to-[#f4f8f5] px-4 py-5 sm:px-7 sm:py-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
            >
              {activeItem.title || meta.label}
            </span>

            {activeItem.is_pinned && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#e0cfa6] bg-[#fbf6ea] px-2.5 py-0.5 text-[11px] font-semibold text-[#7c5d1e]">
                <Pin className="h-3 w-3" />
                نمایاں
              </span>
            )}
          </div>

          {activeItem.arabic_text && (
            <div className="mb-4 text-center">
              <p
                lang="ar"
                dir="rtl"
                className="font-arabic mx-auto max-w-3xl text-balance text-[1.35rem] font-bold leading-[2.2] text-[#0b2e1e] sm:text-[1.65rem] sm:leading-[2.3]"
              >
                {activeItem.arabic_text}
              </p>
              <div
                aria-hidden="true"
                className="mx-auto mt-3 flex max-w-[180px] items-center justify-center gap-2"
              >
                <span className="h-px flex-1 bg-gradient-to-l from-[#b8944f]/60 to-transparent" />
                <span className="h-1.5 w-1.5 rotate-45 bg-[#b8944f]" />
                <span className="h-px flex-1 bg-gradient-to-r from-[#b8944f]/60 to-transparent" />
              </div>
            </div>
          )}

          <p
            className={`mx-auto max-w-3xl text-center text-[0.98rem] leading-[2.05] text-[#1a3326] sm:text-[1.06rem] ${
              !activeItem.arabic_text ? "font-medium" : ""
            }`}
          >
            {activeItem.urdu_text}
          </p>

          {/* Footer: Reference & Actions */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e1ebe5] pt-3.5">
            <div className="text-xs font-semibold text-[#41594c]">
              {activeItem.reference ? `حوالہ: ${activeItem.reference}` : ""}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(activeItem)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#d2dfd7] bg-white px-3 py-1 text-xs font-semibold text-[#0f2419] transition hover:border-[#0f5132]/40 hover:bg-[#e9f5ee] hover:text-[#0f5132]"
              >
                {copiedId === activeItem.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#198754]" />
                    کاپی ہو گیا
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    کاپی کریں
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleShare(activeItem)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#b8dcc6] bg-[#e9f5ee] px-3 py-1 text-xs font-semibold text-[#0f5132] transition hover:bg-[#dceee3]"
              >
                {sharedId === activeItem.id ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    شیئر ہو گیا
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    شیئر کریں
                  </>
                )}
              </button>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
