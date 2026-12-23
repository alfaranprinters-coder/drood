"use client";

import { useState } from "react";
import { KeyRound, Save } from "lucide-react";

interface AdminChangePasswordCardProps {
  onNotify: (msg: { kind: "ok" | "err"; text: string }) => void;
}

export function AdminChangePasswordCard({
  onNotify,
}: AdminChangePasswordCardProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      onNotify({
        kind: "err",
        text: "نیا پاس ورڈ کم از کم 8 حروف کا ہونا چاہیے۔",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify({
        kind: "err",
        text: "نیا پاس ورڈ اور تصدیقی پاس ورڈ ایک جیسے نہیں ہیں۔",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify({
          kind: "err",
          text: data.error || "پاس ورڈ تبدیل نہیں ہو سکا۔",
        });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onNotify({
        kind: "ok",
        text: "آپ کا پاس ورڈ کامیابی سے تبدیل ہو گیا ہے۔",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="surface-card rounded-3xl p-4 sm:p-6">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e0cfa6] bg-[#fbf6ea] text-[#7c5d1e]">
          <KeyRound className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-base font-bold text-[#0f2419]">
            اپنا پاس ورڈ تبدیل کریں
          </h2>
          <p className="text-xs text-[#41594c]">
            یہ سہولت صرف سپر ایڈمن (آپ) کے لیے مخصوص ہے۔
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-3">
        <input
          type="password"
          dir="ltr"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="موجودہ پاس ورڈ"
          className="font-sans min-h-[46px] rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-sm focus:border-[#0f5132] focus:outline-none"
        />
        <input
          type="password"
          dir="ltr"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="نیا پاس ورڈ (کم از کم 8 حروف)"
          className="font-sans min-h-[46px] rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-sm focus:border-[#0f5132] focus:outline-none"
        />
        <input
          type="password"
          dir="ltr"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="نیا پاس ورڈ دوبارہ لکھیں"
          className="font-sans min-h-[46px] rounded-2xl border border-[#cbd7d0] px-4 py-2.5 text-sm focus:border-[#0f5132] focus:outline-none"
        />
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#0b3d26] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "محفوظ ہو رہا ہے..." : "پاس ورڈ محفوظ کریں"}
          </button>
        </div>
      </form>
    </section>
  );
}
