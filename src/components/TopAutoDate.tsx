"use client";

import { useEffect, useState } from "react";
import { Calendar } from "lucide-react";

const URDU_WEEKDAYS = [
  "اتوار",
  "پیر",
  "منگل",
  "بدھ",
  "جمعرات",
  "جمعہ",
  "ہفتہ",
];

const URDU_MONTHS = [
  "جنوری",
  "فروری",
  "مارچ",
  "اپریل",
  "مئی",
  "جون",
  "جولائی",
  "اگست",
  "ستمبر",
  "اکتوبر",
  "نومبر",
  "دسمبر",
];

const HIJRI_MONTHS_UR = [
  "محرم",
  "صفر",
  "ربیع الاول",
  "ربیع الثانی",
  "جمادی الاول",
  "جمادی الثانی",
  "رجب",
  "شعبان",
  "رمضان",
  "شوال",
  "ذوالقعدہ",
  "ذوالحجہ",
];

function getFormattedDates(now: Date): { gregorian: string; hijri: string } {
  const weekday = URDU_WEEKDAYS[now.getDay()] ?? "";
  const day = now.getDate();
  const month = URDU_MONTHS[now.getMonth()] ?? "";
  const year = now.getFullYear();
  const gregorian = `${weekday}، ${day} ${month} ${year}`;

  let hijri = "";
  try {
    // Use numeric parts in English locale with Islamic Umm al-Qura calendar
    // so browsers NEVER emit incorrect Urdu era labels like "قبل مسیح" (BC).
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
    }).formatToParts(now);

    const hDay = Number(parts.find((p) => p.type === "day")?.value);
    const hMonth = Number(parts.find((p) => p.type === "month")?.value);
    const hYear = Number(parts.find((p) => p.type === "year")?.value);

    if (
      Number.isInteger(hDay) &&
      hDay >= 1 &&
      hDay <= 30 &&
      Number.isInteger(hMonth) &&
      hMonth >= 1 &&
      hMonth <= 12 &&
      Number.isInteger(hYear) &&
      hYear >= 1400 &&
      hYear <= 1600
    ) {
      hijri = `${hDay} ${HIJRI_MONTHS_UR[hMonth - 1]} ${hYear}ھ`;
    }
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
  variant = "light",
  className = "",
}: TopAutoDateProps) {
  const [dates, setDates] = useState<{ gregorian: string; hijri: string } | null>(
    null
  );

  useEffect(() => {
    const update = () => setDates(getFormattedDates(new Date()));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!dates) {
    return <div className={`h-5 ${className}`} aria-hidden="true" />;
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-bold sm:text-[13px] ${
        variant === "gold" ? "text-[#f3dca8]" : "text-[#0f5132]"
      } ${className}`}
    >
      <span className="inline-flex items-center gap-1.5">
        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#b8944f]" />
        <span>{dates.gregorian}</span>
      </span>
      {dates.hijri && (
        <>
          <span aria-hidden="true" className="text-[#b8944f]">
            •
          </span>
          <span className={variant === "gold" ? "text-[#f3dca8]" : "text-[#7c5d1e]"}>
            {dates.hijri}
          </span>
        </>
      )}
    </div>
  );
}
