import type { ReflectionCategory } from "@/lib/types";

export const REFLECTION_CATEGORIES: readonly ReflectionCategory[] = [
  "ayah",
  "hadith",
  "quote",
] as const;

export const REFLECTION_CATEGORY_META: Record<
  ReflectionCategory,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    arabicPlaceholder: string;
    referencePlaceholder: string;
  }
> = {
  ayah: {
    label: "آج کی آیت",
    shortLabel: "آیت",
    badgeClass: "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]",
    arabicPlaceholder: "قرآنی آیت عربی میں درج کریں (اختیاری)...",
    referencePlaceholder: "مثال: سورۃ الأحزاب: 56",
  },
  hadith: {
    label: "آج کی حدیث",
    shortLabel: "حدیث",
    badgeClass: "border-[#e0cfa6] bg-[#fbf6ea] text-[#7c5d1e]",
    arabicPlaceholder: "حدیثِ مبارکہ عربی میں درج کریں (اختیاری)...",
    referencePlaceholder: "مثال: صحیح مسلم: 408",
  },
  quote: {
    label: "آج کی بات",
    shortLabel: "آج کی بات",
    badgeClass: "border-[#cbd7d0] bg-[#f4f7f5] text-[#284235]",
    arabicPlaceholder: "عربی عبارت (اختیاری)...",
    referencePlaceholder: "مثال: اصلاح و ارشاد / قول",
  },
};

/** Current date in Pakistan Standard Time (YYYY-MM-DD). */
export function getCurrentPktDate(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

export function formatUrduDisplayDate(isoDate: string): string {
  try {
    const [year, month, day] = isoDate.split("-").map(Number);
    if (!year || !month || !day) return isoDate;
    const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return new Intl.DateTimeFormat("ur-PK", {
      timeZone: "Asia/Karachi",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(dt);
  } catch {
    return isoDate;
  }
}
