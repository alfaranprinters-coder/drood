"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Eye,
  EyeOff,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { DailyReflection, ReflectionCategory } from "@/lib/types";
import {
  formatUrduDisplayDate,
  getCurrentPktDate,
  REFLECTION_CATEGORIES,
  REFLECTION_CATEGORY_META,
} from "@/lib/dailyReflectionsShared";

interface AdminDailyReflectionsPanelProps {
  onNotify: (msg: { kind: "ok" | "err"; text: string }) => void;
}

export function AdminDailyReflectionsPanel({
  onNotify,
}: AdminDailyReflectionsPanelProps) {
  const [items, setItems] = useState<DailyReflection[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState<"all" | ReflectionCategory>("all");
  const [saving, setSaving] = useState(false);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<ReflectionCategory>("hadith");
  const [publishDate, setPublishDate] = useState<string>(() => getCurrentPktDate());
  const [title, setTitle] = useState("");
  const [arabicText, setArabicText] = useState("");
  const [urduText, setUrduText] = useState("");
  const [reference, setReference] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [isPinned, setIsPinned] = useState(false);

  const resetForm = useCallback((nextCategory?: ReflectionCategory) => {
    setEditingId(null);
    setCategory(nextCategory ?? "hadith");
    setPublishDate(getCurrentPktDate());
    setTitle("");
    setArabicText("");
    setUrduText("");
    setReference("");
    setIsPublished(true);
    setIsPinned(false);
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        filterCategory === "all"
          ? ""
          : `?category=${encodeURIComponent(filterCategory)}`;
      const res = await fetch(`/api/admin/daily-reflections${qs}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify({
          kind: "err",
          text: data.error || "روزانہ کے پیغامات لوڈ نہیں ہو سکے۔",
        });
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      if (data.today && !editingId) {
        setPublishDate(data.today);
      }
    } finally {
      setLoading(false);
    }
  }, [editingId, filterCategory, onNotify]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (urduText.trim().length < 4) {
      onNotify({ kind: "err", text: "اردو متن / ترجمہ کم از کم 4 حروف کا ہونا چاہیے۔" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        category,
        publishDate,
        title: title.trim() || null,
        arabicText: arabicText.trim() || null,
        urduText: urduText.trim(),
        reference: reference.trim() || null,
        isPublished,
        isPinned,
      };

      const url = editingId
        ? `/api/admin/daily-reflections/${editingId}`
        : "/api/admin/daily-reflections";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify({ kind: "err", text: data.error || "پیغام محفوظ نہیں ہو سکا۔" });
        return;
      }

      onNotify({
        kind: "ok",
        text: editingId
          ? "پیغام کامیابی سے اپڈیٹ ہو گیا۔"
          : "نیا روزانہ کا پیغام محفوظ ہو گیا۔",
      });
      resetForm(category);
      await loadItems();
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: DailyReflection) => {
    setEditingId(item.id);
    setCategory(item.category);
    setPublishDate(item.publish_date);
    setTitle(item.title ?? "");
    setArabicText(item.arabic_text ?? "");
    setUrduText(item.urdu_text);
    setReference(item.reference ?? "");
    setIsPublished(item.is_published);
    setIsPinned(item.is_pinned);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleField = async (
    item: DailyReflection,
    field: "isPublished" | "isPinned"
  ) => {
    const nextValue =
      field === "isPublished" ? !item.is_published : !item.is_pinned;
    const res = await fetch(`/api/admin/daily-reflections/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: nextValue }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      onNotify({ kind: "err", text: data.error || "تبدیلی محفوظ نہیں ہو سکی۔" });
      return;
    }
    onNotify({
      kind: "ok",
      text:
        field === "isPublished"
          ? nextValue
            ? "پیغام شائع کر دیا گیا۔"
            : "پیغام کو ڈرافٹ میں منتقل کر دیا گیا۔"
          : nextValue
            ? "پیغام نمایاں (Pin) کر دیا گیا۔"
            : "پیغام سے پِن ہٹا دیا گیا۔",
    });
    await loadItems();
  };

  const handleDelete = async (item: DailyReflection) => {
    const label = item.title || REFLECTION_CATEGORY_META[item.category].label;
    if (!window.confirm(`کیا آپ واقعی "${label}" کو حذف کرنا چاہتے ہیں؟`)) {
      return;
    }

    const res = await fetch(`/api/admin/daily-reflections/${item.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      onNotify({ kind: "err", text: data.error || "پیغام حذف نہیں ہو سکا۔" });
      return;
    }
    if (editingId === item.id) {
      resetForm();
    }
    onNotify({ kind: "ok", text: "پیغام حذف کر دیا گیا۔" });
    await loadItems();
  };

  const activeMeta = REFLECTION_CATEGORY_META[category];

  return (
    <div className="space-y-6">
      {/* Add / Edit Form */}
      <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0f2419]">
              {editingId ? "روزانہ پیغام میں ترمیم" : "نیا روزانہ کا پیغام شامل کریں"}
            </h2>
            <p className="mt-0.5 text-xs text-[#41594c]">
              یہ حصہ درود شریف کے کھاتے اور تعداد سے مکمل طور پر الگ ہے؛ یہاں سے روزانہ کی آیت، حدیث یا آج کی بات اپڈیٹ یا شیڈول کریں۔
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="inline-flex items-center gap-1 rounded-xl border border-[#dde7e0] px-3 py-1.5 text-xs font-semibold text-[#41594c] hover:bg-[#f6f9f7]"
            >
              <X className="h-3.5 w-3.5" />
              ترمیم منسوخ
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Category selector */}
          <div className="flex flex-wrap gap-2">
            {REFLECTION_CATEGORIES.map((cat) => {
              const meta = REFLECTION_CATEGORY_META[cat];
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] rounded-xl border px-4 py-1.5 text-xs font-bold transition ${
                    selected
                      ? "border-[#0f5132] bg-[#0f5132] text-white"
                      : "border-[#d2dfd7] bg-[#f6f9f7] text-[#0f2419] hover:border-[#0f5132]/40"
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0f2419]">
                تاریخِ اشاعت (پاکستان وقت)
              </label>
              <input
                type="date"
                dir="ltr"
                required
                value={publishDate}
                onChange={(e) => setPublishDate(e.target.value)}
                className="font-sans min-h-[46px] w-full rounded-xl border border-[#cbd7d0] bg-white px-3.5 py-2 text-sm text-[#0f2419] focus:border-[#0f5132] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0f2419]">
                عنوان (اختیاری)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`مثال: ${activeMeta.label}`}
                maxLength={120}
                className="min-h-[46px] w-full rounded-xl border border-[#cbd7d0] px-3.5 py-2 text-sm text-[#0f2419] focus:border-[#0f5132] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0f2419]">
              عربی متن (اختیاری)
            </label>
            <textarea
              lang="ar"
              dir="rtl"
              rows={2}
              value={arabicText}
              onChange={(e) => setArabicText(e.target.value)}
              placeholder={activeMeta.arabicPlaceholder}
              maxLength={3000}
              className="font-arabic w-full rounded-xl border border-[#cbd7d0] px-4 py-2.5 text-lg leading-[2] text-[#0f2419] focus:border-[#0f5132] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0f2419]">
              اردو ترجمہ / پیغام <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={urduText}
              onChange={(e) => setUrduText(e.target.value)}
              placeholder="مکمل اردو ترجمہ، حدیث کا مفہوم، یا آج کی نصیحت یہاں لکھیں..."
              maxLength={2000}
              className="w-full rounded-xl border border-[#cbd7d0] px-4 py-2.5 text-sm leading-7 text-[#0f2419] focus:border-[#0f5132] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0f2419]">
                حوالہ / ماخذ (اختیاری)
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={activeMeta.referencePlaceholder}
                maxLength={160}
                className="min-h-[46px] w-full rounded-xl border border-[#cbd7d0] px-3.5 py-2 text-sm text-[#0f2419] focus:border-[#0f5132] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-end gap-4 pb-1.5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0f2419]">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="h-4 w-4 accent-[#0f5132]"
                />
                شائع کریں (Publish)
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#7c5d1e]">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-4 w-4 accent-[#b8944f]"
                />
                نمایاں رکھیں (Pin)
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0f5132] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#0b3d26] disabled:opacity-60"
            >
              {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {saving
                ? "محفوظ ہو رہا ہے..."
                : editingId
                  ? "تبدیلیاں محفوظ کریں"
                  : "پیغام محفوظ کریں"}
            </button>
          </div>
        </form>
      </section>

      {/* Saved List */}
      <section className="rounded-2xl border border-[#dfe8e2] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0f2419]">
            محفوظ شدہ پیغامات ({items.length})
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", ...REFLECTION_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`rounded-lg border px-3 py-1 text-xs font-bold transition ${
                  filterCategory === cat
                    ? "border-[#0f5132] bg-[#e9f5ee] text-[#0f5132]"
                    : "border-[#dde7e0] text-[#41594c] hover:bg-[#f6f9f7]"
                }`}
              >
                {cat === "all" ? "سب" : REFLECTION_CATEGORY_META[cat].shortLabel}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void loadItems()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#dde7e0] px-2.5 py-1 text-xs font-semibold text-[#41594c] hover:bg-[#f6f9f7]"
              title="تازہ کریں"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#41594c]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#0f5132]" />
            لوڈ ہو رہا ہے...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cbd7d0] bg-[#fafcfb] px-4 py-10 text-center text-xs text-[#41594c]">
            ابھی اس زمرے میں کوئی پیغام موجود نہیں ہے۔
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const meta = REFLECTION_CATEGORY_META[item.category];
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#e3ece7] bg-[#fafcfb] p-4 transition hover:border-[#c6ded0]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        {item.title || meta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#556d60]">
                        <Calendar className="h-3 w-3" />
                        {formatUrduDisplayDate(item.publish_date)}
                      </span>
                      {!item.is_published && (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          ڈرافٹ
                        </span>
                      )}
                      {item.is_pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e0cfa6] bg-[#fbf6ea] px-2 py-0.5 text-[11px] font-semibold text-[#7c5d1e]">
                          <Pin className="h-3 w-3" />
                          نمایاں
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleField(item, "isPinned")}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                          item.is_pinned
                            ? "border-[#e0cfa6] bg-[#fbf6ea] text-[#7c5d1e]"
                            : "border-[#dde7e0] bg-white text-[#556d60] hover:text-[#7c5d1e]"
                        }`}
                        title={item.is_pinned ? "پِن ہٹائیں" : "نمایاں کریں"}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleField(item, "isPublished")}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                          item.is_published
                            ? "border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]"
                            : "border-[#dde7e0] bg-white text-[#556d60] hover:text-[#0f5132]"
                        }`}
                        title={item.is_published ? "ڈرافٹ کریں" : "شائع کریں"}
                      >
                        {item.is_published ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#dde7e0] bg-white text-[#0f2419] hover:bg-[#e9f5ee] hover:text-[#0f5132]"
                        title="ترمیم کریں"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50"
                        title="حذف کریں"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {item.arabic_text && (
                    <p
                      lang="ar"
                      dir="rtl"
                      className="font-arabic mt-3 text-base font-semibold leading-[2] text-[#0b2e1e]"
                    >
                      {item.arabic_text}
                    </p>
                  )}
                  <p className="mt-2 text-xs leading-6 text-[#1a3326]">
                    {item.urdu_text}
                  </p>
                  {item.reference && (
                    <div className="mt-2 text-[11px] font-semibold text-[#556d60]">
                      حوالہ: {item.reference}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
