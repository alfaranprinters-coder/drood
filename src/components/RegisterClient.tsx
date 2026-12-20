"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, Check, AlertTriangle, ArrowLeft, Download, KeyRound } from "lucide-react";

export function RegisterClient() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [registeredName, setRegisteredName] = useState("");
  const [copied, setCopied] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setError("براہ کرم کم از کم 2 حروف کا نام درج کریں۔");
      return;
    }

    setSubmitting(true);
    try {
      let deviceFingerprint = "";
      try {
        deviceFingerprint = localStorage.getItem("durood_device_id") || "";
        if (!deviceFingerprint) {
          deviceFingerprint = crypto.randomUUID();
          localStorage.setItem("durood_device_id", deviceFingerprint);
        }
      } catch {
        // Optional browser storage
      }

      const res = await fetch("/api/member/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: trimmed, deviceFingerprint }),
      });

      const data = await res.json();

      if (res.status === 409 && data.alreadyRegistered) {
        router.push("/dashboard");
        return;
      }

      if (!res.ok) {
        setError(data.error || "رجسٹریشن مکمل نہیں ہو سکی۔");
        return;
      }

      setRegisteredName(data.member?.display_name || trimmed);
      setRecoveryCode(data.recoveryCode);
    } catch {
      setError("انٹرنیٹ کنکشن دستیاب نہیں ہے۔ رجسٹریشن کے لیے انٹرنیٹ ضروری ہے۔");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!recoveryCode) return;
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("کاپی نہیں ہو سکا، براہ کرم کوڈ ہاتھ سے لکھ لیں۔");
    }
  };

  const handleDownload = () => {
    if (!recoveryCode) return;
    const content = `درود شریف مشن - ذاتی ریکوری کوڈ\nنام: ${registeredName}\nریکوری کوڈ: ${recoveryCode}\nتاریخ: ${new Date().toLocaleString("ur-PK")}\n\nاس کوڈ کو محفوظ رکھیں۔ براؤزر ڈیٹا یا ڈیوائس تبدیل ہونے کی صورت میں اسی کوڈ سے آپ کا اکاؤنٹ بحال ہوگا۔\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "durood-recovery-code.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (recoveryCode) {
    return (
      <div className="mx-auto w-full max-w-lg rounded-2xl border border-[#dfe8e2] bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e9f5ee] text-[#0f5132]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0f2419]">
              خوش آمدید، {registeredName}
            </h1>
            <p className="text-xs text-[#41594c]">آپ کا اکاؤنٹ کامیابی سے بن گیا ہے</p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-7 text-amber-950">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            اہم ہدایت: اپنا ذاتی ریکوری کوڈ محفوظ کر لیں
          </div>
          <p className="mt-1 text-xs leading-6">
            یہ کوڈ صرف ایک مرتبہ دکھایا جا رہا ہے۔ چونکہ ہم ای میل یا فون نمبر نہیں لیتے، اس لیے
            اگر براؤزر ڈیٹا حذف ہو جائے یا آپ نئی ڈیوائس استعمال کریں تو اپنا ریکارڈ واپس پانے
            کے لیے یہی ریکوری کوڈ درکار ہوگا۔ اسے کسی دوسرے کو نہ دیں۔
          </p>
        </div>

        <div className="mt-5 rounded-xl border-2 border-dashed border-[#0f5132]/40 bg-[#f6f9f7] p-5 text-center">
          <div className="text-xs font-medium text-[#41594c]">آپ کا نجی ریکوری کوڈ</div>
          <div
            dir="ltr"
            data-testid="recovery-code-value"
            className="font-mono mt-2 select-all text-2xl font-bold tracking-widest text-[#0f5132] sm:text-3xl"
          >
            {recoveryCode}
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0f5132]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#0f5132] transition hover:bg-[#e9f5ee]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "کاپی ہو گیا" : "کوڈ کاپی کریں"}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe8e2] bg-white px-3.5 py-2 text-xs font-semibold text-[#0f2419] transition hover:bg-[#f6f9f7]"
            >
              <Download className="h-3.5 w-3.5" />
              فائل محفوظ کریں
            </button>
          </div>
        </div>

        <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-xs leading-6 text-[#41594c]">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#0f5132]"
          />
          <span>میں نے اپنا ریکوری کوڈ محفوظ جگہ پر لکھ یا سیو کر لیا ہے۔</span>
        </label>

        <button
          type="button"
          disabled={!acknowledged}
          onClick={() => router.push("/dashboard")}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f5132] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#0b3d26] disabled:cursor-not-allowed disabled:opacity-50"
        >
          ڈیش بورڈ پر جائیں
          <ArrowLeft className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[#dfe8e2] bg-white p-6 shadow-xs sm:p-8">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0f5132] text-base font-bold text-white">
          درود
        </div>
        <h1 className="mt-4 text-2xl font-bold text-[#0f2419]">نئی شمولیت</h1>
        <p className="mt-1.5 text-sm leading-6 text-[#41594c]">
          صرف اپنا نام درج کریں — کوئی فون نمبر یا ای میل درکار نہیں۔
        </p>
      </div>

      <form onSubmit={handleRegister} className="mt-6 space-y-4">
        <div>
          <label htmlFor="displayName" className="block text-sm font-semibold text-[#0f2419]">
            آپ کا نام
          </label>
          <input
            id="displayName"
            name="displayName"
            type="text"
            required
            minLength={2}
            maxLength={60}
            autoComplete="name"
            placeholder="مثال: محمد احمد"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-2 min-h-[50px] w-full rounded-2xl border border-[#cbd7d0] bg-white px-4 py-3 text-base text-[#0f2419] placeholder:text-[#869a8e] focus:border-[#0f5132] focus:outline-none focus:ring-2 focus:ring-[#0f5132]/15"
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
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#0b3d26] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        >
          {submitting ? "اکاؤنٹ بنایا جا رہا ہے..." : "شمولیت اختیار کریں"}
        </button>
      </form>

      <div className="mt-6 rounded-xl border border-[#dfe8e2] bg-[#f6f9f7] p-3.5 text-xs leading-6 text-[#41594c]">
        آپ کی شناخت ایک منفرد خفیہ کوڈ (UUID) سے محفوظ رکھی جاتی ہے۔ نام کبھی بھی لاگ ان پاس ورڈ کے طور پر استعمال نہیں ہوتا۔
      </div>

      <div className="mt-5 flex items-center justify-between text-xs text-[#41594c]">
        <Link href="/recover" className="font-semibold text-[#0f5132] hover:underline">
          پہلے سے ریکوری کوڈ موجود ہے؟
        </Link>
        <Link href="/" className="hover:text-[#0f2419]">
          مرکزی صفحہ
        </Link>
      </div>
    </div>
  );
}
