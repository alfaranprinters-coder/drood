"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldCheck, ArrowLeft, KeyRound, WifiOff, RefreshCw, Sparkles } from "lucide-react";
import type { MissionAggregate } from "@/lib/types";
import { CollectiveProgressCard } from "@/components/CollectiveProgressCard";
import {
  cachePublicAggregate,
  getCachedPublicAggregate,
} from "@/lib/offline/syncEngine";

interface PublicHomeClientProps {
  initialAggregate: MissionAggregate | null;
  supabaseConfigured: boolean;
}

export function PublicHomeClient({
  initialAggregate,
  supabaseConfigured,
}: PublicHomeClientProps) {
  const [aggregate, setAggregate] = useState<MissionAggregate | null>(
    initialAggregate
  );
  const [loading, setLoading] = useState(!initialAggregate && supabaseConfigured);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (initialAggregate) {
        await cachePublicAggregate(initialAggregate).catch(() => {});
      }
      if (!supabaseConfigured) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch("/api/mission/aggregate", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as MissionAggregate;
          if (active) {
            setAggregate(data);
            setLoading(false);
          }
          await cachePublicAggregate(data).catch(() => {});
          return;
        }
      } catch {
        // Fallback to cached snapshot offline
      }
      const cached = await getCachedPublicAggregate().catch(() => null);
      if (active) {
        if (cached) setAggregate(cached);
        setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [initialAggregate, supabaseConfigured]);

  const title = aggregate?.title || "درود شریف مشن";

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f9f7]">
      {/* Clean Sticky Mobile-First Header */}
      <header className="sticky top-0 z-20 border-b border-[#dde7e0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0f5132] to-[#198754] text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-[#0f2419] sm:text-lg">
                {title}
              </h1>
              <p className="truncate text-[11px] text-[#41594c] sm:text-xs">
                اجتماعی ذکر و درود کا محفوظ پلیٹ فارم
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                <WifiOff className="h-3 w-3" />
                آف لائن
              </span>
            )}
            <Link
              href="/dashboard"
              className="inline-flex min-h-[38px] items-center rounded-xl border border-[#b8dcc6] bg-[#f0f8f3] px-3.5 py-1.5 text-xs font-bold text-[#0f5132] transition hover:bg-[#e1f2e8] active:scale-[0.98]"
            >
              میرا ڈیش بورڈ
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-4 py-5 sm:space-y-7 sm:px-6 sm:py-10">
        {!supabaseConfigured && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-7 text-amber-950 sm:p-5">
            <div className="font-bold">سیٹ اپ درکار ہے (Supabase Configuration)</div>
            <p className="mt-1 text-xs sm:text-sm">
              اس وقت ماحولیاتی متغیرات (<code>NEXT_PUBLIC_SUPABASE_URL</code>،{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> اور{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code>) مرتب نہیں ہیں۔ براہ کرم{" "}
              <code>README.md</code> کی ہدایات کے مطابق Supabase کنفیگر کریں۔
            </p>
          </div>
        )}

        {loading && (
          <div className="surface-card flex items-center justify-center gap-2 rounded-3xl py-14 text-sm text-[#41594c]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#0f5132]" />
            اجتماعی اعداد و شمار لوڈ ہو رہے ہیں...
          </div>
        )}

        {aggregate && <CollectiveProgressCard aggregate={aggregate} />}

        {/* Thumb-friendly primary call-to-action card */}
        <section className="surface-card rounded-3xl p-5 sm:p-8">
          <div className="mx-auto max-w-xl text-center">
            <h2 className="text-lg font-bold text-[#0f2419] sm:text-xl">
              اس بابرکت مشن میں شامل ہوں
            </h2>
            <p className="mt-2 text-[13px] leading-7 text-[#41594c] sm:text-sm">
              صرف اپنا نام درج کریں — کوئی فون نمبر یا ای میل درکار نہیں۔ انٹرنیٹ بند
              ہونے پر بھی آپ کی تلاوت محفوظ رہے گی۔
            </p>

            <div className="mt-5 flex flex-col gap-3 sm:mt-6 sm:flex-row sm:justify-center">
              <Link
                href="/register"
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0b3d26] active:scale-[0.99] sm:w-auto"
              >
                نام کے ساتھ شامل ہوں
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <Link
                href="/recover"
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#b8dcc6] bg-white px-6 py-3 text-sm font-semibold text-[#0f5132] transition hover:bg-[#f0f8f3] active:scale-[0.99] sm:w-auto"
              >
                <KeyRound className="h-4 w-4" />
                ریکوری کوڈ سے بحال کریں
              </Link>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[#e5ede8] pt-5 sm:mt-8 sm:grid-cols-3 sm:gap-4 sm:pt-6">
            <div className="flex items-start gap-3 rounded-2xl bg-[#f8fbf9] p-3.5 text-xs leading-6 text-[#41594c]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5132]" />
              <span>
                <strong className="block text-[#0f2419]">مکمل رازداری</strong>
                ہر رکن کو صرف اجتماعی کل تعداد نظر آتی ہے، کسی دوسرے کا نام یا ریکارڈ نہیں۔
              </span>
            </div>
            <div className="flex items-start gap-3 rounded-2xl bg-[#f8fbf9] p-3.5 text-xs leading-6 text-[#41594c]">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5132]" />
              <span>
                <strong className="block text-[#0f2419]">آف لائن محفوظ اندراج</strong>
                بغیر انٹرنیٹ اندراج کریں؛ کنکشن بحال ہوتے ہی خودکار ہم آہنگی ہوگی۔
              </span>
            </div>
            <div className="flex items-start gap-3 rounded-2xl bg-[#f8fbf9] p-3.5 text-xs leading-6 text-[#41594c]">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5132]" />
              <span>
                <strong className="block text-[#0f2419]">ذاتی ریکوری کوڈ</strong>
                براؤزر ڈیٹا حذف ہونے کی صورت میں اپنا ریکارڈ فوراً بحال کریں۔
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="pb-safe mt-4 border-t border-[#dde7e0] bg-white pt-4 text-center text-xs text-[#41594c]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
          <span className="truncate">{title} — محفوظ اجتماعی گنتی</span>
          <Link
            href="/admin"
            className="shrink-0 font-semibold text-[#0f5132] underline-offset-4 hover:underline"
          >
            منتظم پینل
          </Link>
        </div>
      </footer>
    </div>
  );
}
