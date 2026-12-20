"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound } from "lucide-react";

export function RecoverClient() {
  const router = useRouter();
  const [recoveryCode, setRecoveryCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/member/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recoveryCode: recoveryCode.trim().toUpperCase() }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ریکوری کوڈ درست نہیں ہے۔");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("انٹرنیٹ کنکشن دستیاب نہیں ہے۔ بحالی کے لیے انٹرنیٹ ضروری ہے۔");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[#dfe8e2] bg-white p-6 shadow-xs sm:p-8">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#e9f5ee] text-[#0f5132]">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-[#0f2419]">اکاؤنٹ بحال کریں</h1>
        <p className="mt-1.5 text-sm leading-6 text-[#41594c]">
          اپنا محفوظ کردہ ذاتی ریکوری کوڈ درج کریں تاکہ آپ کا سابقہ ریکارڈ بحال ہو سکے۔
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="recoveryCode" className="block text-sm font-semibold text-[#0f2419]">
            ریکوری کوڈ
          </label>
          <input
            id="recoveryCode"
            type="text"
            dir="ltr"
            required
            placeholder="DRD-XXXX-XXXX-XXXX"
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
            className="font-mono mt-2 min-h-[50px] w-full rounded-2xl border border-[#cbd7d0] bg-white px-4 py-3 text-center text-base font-semibold tracking-wider text-[#0f2419] placeholder:text-[#98aa9f] focus:border-[#0f5132] focus:outline-none focus:ring-2 focus:ring-[#0f5132]/15"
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
          {submitting ? "تصدیق جاری ہے..." : "اکاؤنٹ بحال کریں"}
        </button>
      </form>

      <div className="mt-6 flex items-center justify-between text-xs text-[#41594c]">
        <Link href="/register" className="font-semibold text-[#0f5132] hover:underline">
          نیا اکاؤنٹ بنائیں
        </Link>
        <Link href="/" className="hover:text-[#0f2419]">
          مرکزی صفحہ
        </Link>
      </div>
    </div>
  );
}
