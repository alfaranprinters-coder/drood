"use client";

import { Megaphone } from "lucide-react";

const ANNOUNCEMENT_TEXT =
  "درود پاک ہمارا پہلا ہدف ہے — دس لاکھ مرتبہ درود شریف کے اس بابرکت اجتماعی ہدف میں شامل ہوں اور امت مسلمہ کی خیر و عافیت کے لیے دعا کریں۔";

export function AnnouncementTicker({
  text = ANNOUNCEMENT_TEXT,
}: {
  text?: string;
}) {
  return (
    <div
      role="region"
      aria-label="اہم اعلان"
      dir="rtl"
      className="relative flex w-full items-center overflow-hidden rounded-2xl border border-[#b8944f]/60 bg-gradient-to-l from-[#fffdf8] via-[#fbf6ea] to-[#f4f9f6] shadow-[0_6px_18px_-12px_rgba(15,81,50,0.28)]"
    >
      {/* Fixed side badge: اہم اعلان */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5 bg-gradient-to-l from-[#0b3d26] to-[#12623c] px-3 py-2.5 text-xs font-bold text-[#f8efd7] shadow-[0_0_12px_rgba(11,61,38,0.22)] sm:gap-2 sm:px-4 sm:text-[13px]">
        <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#e5c984] sm:h-4 sm:w-4" />
        <span className="font-nastaleeq whitespace-nowrap text-[14px] leading-none sm:text-[15px]">
          اہم اعلان
        </span>
      </div>

      {/* Scrolling text moving left-to-right */}
      <div className="relative flex-1 overflow-hidden py-2">
        <div className="announcement-marquee-ltr inline-flex whitespace-nowrap">
          <span
            dir="rtl"
            lang="ur"
            className="font-nastaleeq px-6 text-[1.02rem] leading-normal text-[#0f3523] sm:text-[1.12rem]"
          >
            {text}
          </span>
          <span
            dir="rtl"
            lang="ur"
            aria-hidden="true"
            className="font-nastaleeq px-6 text-[1.02rem] leading-normal text-[#0f3523] sm:text-[1.12rem]"
          >
            {text}
          </span>
        </div>
      </div>
    </div>
  );
}
