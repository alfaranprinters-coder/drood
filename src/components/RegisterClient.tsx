"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";

export function RegisterClient() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setError("نام کم از کم 2 حروف کا ہونا چاہیے");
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
        router.refresh();
        return;
      }

      if (!res.ok) {
        setError(data.error || "دوبارہ کوشش کریں");
        return;
      }

      // Go straight to Dashboard — zero recovery code steps
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("انٹرنیٹ دستیاب نہیں ہے");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="surface-card mx-auto w-full max-w-md rounded-3xl p-6 sm:p-8">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0f5132] to-[#198754] text-white shadow-xs">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-[#0f2419]">شامل ہوں</h1>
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
            placeholder="نام لکھیں"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-2 min-h-[52px] w-full rounded-2xl border border-[#cbd7d0] bg-white px-4 py-3 text-base text-[#0f2419] placeholder:text-[#869a8e] focus:border-[#0f5132] focus:outline-none focus:ring-2 focus:ring-[#0f5132]/15"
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
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#0b3d26] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{submitting ? "..." : "شروع کریں"}</span>
          {!submitting && <ArrowLeft className="h-4 w-4" />}
        </button>
      </form>

      <div className="mt-5 text-center text-xs text-[#41594c]">
        <Link href="/" className="hover:text-[#0f5132] hover:underline">
          واپس
        </Link>
      </div>
    </div>
  );
}
