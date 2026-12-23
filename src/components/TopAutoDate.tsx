"use client";

import { useEffect, useState } from "react";
import { Calendar } from "lucide-react";

function getFormattedDates(now: Date): { gregorian: string; hijri: string } {
  let gregorian = "";
  let hijri = "";

  try {
    gregorian = new Intl.DateTimeFormat("ur-PK", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
  } catch {
    gregorian = now.toDateString();
  }

  try {
    hijri = new Intl.DateTimeFormat("ur-PK-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
  } catch {
    hijri = "";
  }

  return { gregorian, hijri };
}

interface TopAutoDateProps {
  variant?: "light" | "gold";
  className?: string;
}

export function TopAutoDate({
  variant = "gold",
  className = "",
}: TopAutoDateProps) {
  const [dates, setDates] = useState<{ gregorian: string; hijri: string } | null>(
    null
  );

  useEffect(() => {
    const update = () => setDates(getFormattedDates(new Date()));
    update();
    // Refresh once per minute so midnight rollover happens automatically
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!dates) {
    return <div className={`h-5 ${className}`} aria-hidden="true" />;
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] font-semibold sm:text-xs ${
        variant === "gold" ? "text-[#f3dca8]" : "text-[#41594c]"
      } ${className}`}
    >
      <span className="inline-flex items-center gap-1">
        <Calendar className="h-3 w-3 shrink-0" />
        <span>{dates.gregorian}</span>
      </span>
      {dates.hijri && (
        <>
          <span aria-hidden="true" className="opacity-50">
            •
          </span>
          <span>{dates.hijri}</span>
        </>
      )}
    </div>
  );
}
