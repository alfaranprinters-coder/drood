"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, WifiOff, RefreshCw } from "lucide-react";
import type {
  DailyReflection,
  MissionAggregate,
  ReflectionCategory,
} from "@/lib/types";
import { AppLogo } from "@/components/AppLogo";
import { BrandWordmark } from "@/components/BrandWordmark";
import { CollectiveProgressCard } from "@/components/CollectiveProgressCard";
import { DailyReflectionsSection } from "@/components/DailyReflectionsSection";
import { PrayerTimesCard } from "@/components/PrayerTimesCard";
import { QuickHubNav, type HubSection } from "@/components/QuickHubNav";
import { TopAutoDate } from "@/components/TopAutoDate";
import {
  cachePublicAggregate,
  getCachedPublicAggregate,
} from "@/lib/offline/syncEngine";

interface PublicHomeClientProps {
  initialAggregate: MissionAggregate | null;
  initialReflections?: DailyReflection[];
  supabaseConfigured: boolean;
}

export function PublicHomeClient({
  initialAggregate,
  initialReflections = [],
  supabaseConfigured,
}: PublicHomeClientProps) {
  const [aggregate, setAggregate] = useState<MissionAggregate | null>(
    initialAggregate
  );
  const [loading, setLoading] = useState(!initialAggregate && supabaseConfigured);
  const [isOffline, setIsOffline] = useState(false);
  // null = clean minimal opening screen showing only brand + 4 main buttons
  const [activeHub, setActiveHub] = useState<HubSection | null>(null);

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

  const title = aggregate?.title || "اصلاح و ارشاد";

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f8f5]">
      <header className="sticky top-0 z-20 border-b border-[#d5e3db] bg-white/95 shadow-[0_1px_12px_-6px_rgba(15,81,50,0.18)] backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveHub(null)}
            className="flex min-w-0 items-center gap-2 text-right"
          >
            <AppLogo size={42} priority />
            <BrandWordmark variant="emerald" height={34} priority />
          </button>

          <div className="flex shrink-0 items-center gap-2">
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                <WifiOff className="h-3 w-3" />
                آف لائن
              </span>
            )}
            <Link
              href="/dashboard"
              className="inline-flex min-h-[38px] items-center rounded-xl border border-[#0f5132]/25 bg-gradient-to-b from-[#f0f8f3] to-[#e4f2ea] px-3.5 py-1.5 text-xs font-bold text-[#0f5132] transition hover:border-[#0f5132]/50 hover:bg-[#dceee3] active:scale-[0.98]"
            >
              ڈیش بورڈ
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-4 px-4 py-5 sm:space-y-5 sm:px-6 sm:py-7">
        {!supabaseConfigured && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center text-sm font-semibold text-amber-950">
            Supabase Configuration درکار ہے
          </div>
        )}

        {activeHub === null ? (
          <div className="space-y-5 sm:space-y-6">
            {/* Clean Royal Brand Centerpiece */}
            <section className="relative overflow-hidden rounded-[2rem] border-2 border-[#b8944f]/50 bg-gradient-to-br from-[#0b3e26] via-[#0f5132] to-[#082d1c] px-5 py-7 text-center text-white shadow-[0_18px_40px_-20px_rgba(11,59,36,0.75)] sm:px-8 sm:py-9">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 -left-16 h-44 w-44 rounded-full bg-[#d4b16a]/15 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-16 -right-16 h-44 w-44 rounded-full bg-[#198754]/20 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#b8944f] via-[#f0d89d] to-[#b8944f]"
              />

              <div className="relative flex flex-col items-center justify-center gap-3.5">
                <AppLogo
                  size={84}
                  priority
                  className="ring-2 ring-[#d4b16a]/70 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
                />
                <TopAutoDate variant="gold" />
                <BrandWordmark variant="gold" height={54} priority />
                <p className="max-w-md text-xs text-[#cde6d8] sm:text-sm">
                  درود شریف، آج کی آیت، حدیث اور روحانی بات
                </p>
              </div>
            </section>

            {/* 4 Prominent Essential Buttons */}
            <QuickHubNav
              active={"durood"}
              onSelect={(sec) => setActiveHub(sec)}
              neutralMode
            />

            {/* Location-Aware Prayer Times */}
            <PrayerTimesCard />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveHub(null)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c9ddd1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f5132] shadow-2xs transition hover:bg-[#e9f5ee] active:scale-[0.98]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                مرکزی صفحہ
              </button>
            </div>

            <QuickHubNav active={activeHub} onSelect={setActiveHub} />

            {activeHub === "durood" ? (
              <div className="space-y-4 sm:space-y-5">
                {loading && (
                  <div className="surface-card flex items-center justify-center gap-2 rounded-3xl py-14 text-sm text-[#41594c]">
                    <RefreshCw className="h-4 w-4 animate-spin text-[#0f5132]" />
                  </div>
                )}

                {aggregate && <CollectiveProgressCard aggregate={aggregate} />}

                <div className="flex justify-center pt-1">
                  <Link
                    href="/register"
                    className="inline-flex min-h-[54px] w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#0b3d26] to-[#12623c] px-8 py-3.5 text-base font-bold text-white shadow-[0_10px_24px_-10px_rgba(15,81,50,0.6)] transition hover:from-[#09321f] hover:to-[#0f5132] active:scale-[0.99]"
                  >
                    درود شریف میں شامل ہوں
                    <ArrowLeft className="h-5 w-5" />
                  </Link>
                </div>
              </div>
            ) : (
              <DailyReflectionsSection
                initialItems={initialReflections}
                supabaseConfigured={supabaseConfigured}
                controlledCategory={activeHub as ReflectionCategory}
                onCategoryChange={(cat) => setActiveHub(cat)}
                hideHeaderTabs
              />
            )}
          </div>
        )}
      </main>

      <footer className="pb-safe mt-4 border-t border-[#d5e3db] bg-white pt-3.5 text-xs text-[#41594c]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-2 truncate">
            <AppLogo size={24} />
            <span className="truncate font-semibold">{title}</span>
          </div>
          <Link
            href="/admin"
            className="shrink-0 font-semibold text-[#0f5132] underline-offset-4 hover:underline"
          >
            ایڈمن
          </Link>
        </div>
      </footer>
    </div>
  );
}
