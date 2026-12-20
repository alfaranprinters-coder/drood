"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldCheck, ArrowLeft, KeyRound, WifiOff, RefreshCw } from "lucide-react";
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

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-[#dfe8e2] bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f5132] text-sm font-bold text-white">
              درود
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0f2419]">
                {aggregate?.title || "درود شریف مشن"}
              </h1>
              <p className="text-xs text-[#41594c]">
                اجتماعی درود شریف کا محفوظ پلیٹ فارم
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">
                <WifiOff className="h-3.5 w-3.5" />
                آف لائن
              </span>
            )}
            <Link
              href="/dashboard"
              className="rounded-lg border border-[#dfe8e2] px-3 py-1.5 text-xs font-semibold text-[#0f5132] transition hover:bg-[#e9f5ee]"
            >
              میرا ڈیش بورڈ
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        {!supabaseConfigured && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-7 text-amber-950">
            <div className="font-bold">سیٹ اپ درکار ہے (Supabase Configuration)</div>
            <p className="mt-1">
              اس وقت ماحولیاتی متغیرات (<code>NEXT_PUBLIC_SUPABASE_URL</code>،{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> اور{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code>) مرتب نہیں ہیں۔ براہ کرم{" "}
              <code>README.md</code> کی ہدایات کے مطابق Supabase کنفیگر کریں۔
            </p>
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#dfe8e2] bg-[#f6f9f7] py-16 text-sm text-[#41594c]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#0f5132]" />
            اجتماعی اعداد و شمار لوڈ ہو رہے ہیں...
          </div>
        )}

        {aggregate && <CollectiveProgressCard aggregate={aggregate} />}

        {/* Simple, dignified action section */}
        <section className="rounded-2xl border border-[#dfe8e2] bg-white p-6 sm:p-8">
          <div className="mx-auto max-w-xl text-center">
            <h2 className="text-xl font-bold text-[#0f2419]">
              مشن میں اپنا حصہ شامل کریں
            </h2>
            <p className="mt-2 text-sm leading-7 text-[#41594c]">
              صرف اپنا نام درج کریں اور فوراً شمولیت اختیار کریں۔ ای میل یا فون نمبر
              کی ضرورت نہیں۔ انٹرنیٹ نہ ہونے پر بھی آپ کا اندراج محفوظ رہے گا۔
            </p>

            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f5132] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#0b3d26]"
              >
                نام کے ساتھ شامل ہوں
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <Link
                href="/recover"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#0f5132]/30 bg-white px-6 py-3 text-sm font-semibold text-[#0f5132] transition hover:bg-[#e9f5ee]"
              >
                <KeyRound className="h-4 w-4" />
                ریکوری کوڈ سے بحال کریں
              </Link>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[#dfe8e2] pt-6 sm:grid-cols-3">
            <div className="flex items-start gap-2.5 text-xs leading-6 text-[#41594c]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5132]" />
              <span>
                <strong className="block text-[#0f2419]">مکمل رازداری</strong>
                ہر رکن کو صرف اجتماعی کل تعداد نظر آتی ہے، کسی دوسرے کا نام یا ریکارڈ نہیں۔
              </span>
            </div>
            <div className="flex items-start gap-2.5 text-xs leading-6 text-[#41594c]">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5132]" />
              <span>
                <strong className="block text-[#0f2419]">آف لائن محفوظ اندراج</strong>
                بغیر انٹرنیٹ اندراج کریں؛ کنکشن بحال ہونے پر خودکار ہم آہنگی ہوگی۔
              </span>
            </div>
            <div className="flex items-start gap-2.5 text-xs leading-6 text-[#41594c]">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#0f5132]" />
              <span>
                <strong className="block text-[#0f2419]">ذاتی ریکوری کوڈ</strong>
                براؤزر ڈیٹا حذف ہونے کی صورت میں اپنا ریکارڈ آسانی سے بحال کریں۔
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#dfe8e2] bg-[#f6f9f7] py-5 text-center text-xs text-[#41594c]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>درود شریف مشن — اجتماعی و محفوظ گنتی پلیٹ فارم</span>
          <Link href="/admin" className="text-[#0f5132] underline-offset-4 hover:underline">
            منتظم پینل
          </Link>
        </div>
      </footer>
    </div>
  );
}
