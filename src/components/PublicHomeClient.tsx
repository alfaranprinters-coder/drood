"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, WifiOff, RefreshCw, Sparkles } from "lucide-react";
import type { DailyReflection, MissionAggregate } from "@/lib/types";
import { CollectiveProgressCard } from "@/components/CollectiveProgressCard";
import { DailyReflectionsSection } from "@/components/DailyReflectionsSection";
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
    <div className="flex min-h-screen flex-col bg-[#f6f9f7]">
      <header className="sticky top-0 z-20 border-b border-[#dde7e0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0f5132] to-[#198754] text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <h1 className="truncate text-base font-bold text-[#0f2419] sm:text-lg">
              {title}
            </h1>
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
              ڈیش بورڈ
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-9">
        {!supabaseConfigured && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center text-sm font-semibold text-amber-950">
            Supabase Configuration درکار ہے
          </div>
        )}

        {loading && (
          <div className="surface-card flex items-center justify-center gap-2 rounded-3xl py-14 text-sm text-[#41594c]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#0f5132]" />
          </div>
        )}

        {aggregate && <CollectiveProgressCard aggregate={aggregate} />}

        <div className="flex justify-center pt-1">
          <Link
            href="/register"
            className="inline-flex min-h-[54px] w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-[#0f5132] px-8 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-[#0b3d26] active:scale-[0.99]"
          >
            شامل ہوں
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </div>

        <DailyReflectionsSection
          initialItems={initialReflections}
          supabaseConfigured={supabaseConfigured}
        />
      </main>

      <footer className="pb-safe mt-4 border-t border-[#dde7e0] bg-white pt-3.5 text-xs text-[#41594c]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
          <span className="truncate font-medium">{title}</span>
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
