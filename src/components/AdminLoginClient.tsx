"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";

export function AdminLoginClient() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "داخل ہونے میں ناکامی ہوئی۔");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("سرور سے رابطہ قائم نہیں ہو سکا۔");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[#dfe8e2] bg-white p-6 shadow-xs sm:p-8">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0f5132] text-white">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-[#0f2419]">منتظم لاگ ان</h1>
        <p className="mt-1.5 text-xs leading-6 text-[#41594c]">
          یہ صفحہ صرف مجاز منتظمین کے لیے محفوظ کیا گیا ہے۔
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="admin-email" className="block text-sm font-semibold text-[#0f2419]">
            ای میل ایڈریس
          </label>
          <input
            id="admin-email"
            type="email"
            dir="ltr"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
            className="font-sans mt-1.5 min-h-[50px] w-full rounded-2xl border border-[#cbd7d0] bg-white px-4 py-3 text-base text-[#0f2419] focus:border-[#0f5132] focus:outline-none focus:ring-2 focus:ring-[#0f5132]/15 sm:text-sm"
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="block text-sm font-semibold text-[#0f2419]">
            پاس ورڈ
          </label>
          <input
            id="admin-password"
            type="password"
            dir="ltr"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="font-sans mt-1.5 min-h-[50px] w-full rounded-2xl border border-[#cbd7d0] bg-white px-4 py-3 text-base text-[#0f2419] focus:border-[#0f5132] focus:outline-none focus:ring-2 focus:ring-[#0f5132]/15 sm:text-sm"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[50px] w-full rounded-2xl bg-[#0f5132] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#0b3d26] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        >
          {submitting ? "تصدیق جاری ہے..." : "منتظم پینل کھولیں"}
        </button>
      </form>

      <div className="mt-6 text-center text-xs text-[#41594c]">
        <Link href="/" className="hover:text-[#0f5132] hover:underline">
          مرکزی صفحے پر واپس جائیں
        </Link>
      </div>
    </div>
  );
}
