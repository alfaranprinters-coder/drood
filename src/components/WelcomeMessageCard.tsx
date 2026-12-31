"use client";

import Image from "next/image";

export function WelcomeMessageCard() {
  return (
    <section
      aria-label="تعارفی پیغام"
      className="relative overflow-hidden rounded-[2rem] border border-[#c9ddd1] bg-gradient-to-b from-[#fffdf9] via-[#ffffff] to-[#f8f5ec] px-5 py-7 text-center shadow-[0_10px_30px_-18px_rgba(15,81,50,0.22)] sm:px-9 sm:py-9"
    >
      {/* Top royal emerald & gold accent bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#0f5132] via-[#b8944f] to-[#0f5132]"
      />

      {/* Subtle corner flourishes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-3 right-3 h-7 w-7 rounded-tr-xl border-t-2 border-r-2 border-[#b8944f]/45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-3 h-7 w-7 rounded-tl-xl border-t-2 border-l-2 border-[#b8944f]/45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-3 bottom-3 h-7 w-7 rounded-br-xl border-r-2 border-b-2 border-[#b8944f]/45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-3 h-7 w-7 rounded-bl-xl border-b-2 border-l-2 border-[#b8944f]/45"
      />

      <div className="relative mx-auto max-w-2xl space-y-5">
        {/* Greeting in Royal Islamic Calligraphy */}
        <div className="flex justify-center">
          <Image
            src="/icons/salam-calligraphy.png"
            alt="السلام علیکم و رحمۃ اللہ و برکاتہ"
            width={1850}
            height={297}
            priority
            className="h-auto w-full max-w-[310px] mix-blend-multiply select-none sm:max-w-[460px]"
          />
        </div>

        {/* Illuminated Quranic Ayah */}
        <div className="flex flex-col items-center justify-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex w-full max-w-xs items-center justify-center gap-3"
          >
            <span className="h-px flex-1 bg-gradient-to-l from-[#b8944f]/80 to-transparent" />
            <span className="h-1.5 w-1.5 rotate-45 bg-[#b8944f]" />
            <span className="h-px flex-1 bg-gradient-to-r from-[#b8944f]/80 to-transparent" />
          </div>

          <p
            dir="rtl"
            lang="ar"
            className="font-arabic inline-block rounded-2xl border border-[#e0cfa6] bg-[#fbf6ea]/90 px-5 py-1.5 text-[1.35rem] font-bold text-[#0b3d26] shadow-[0_2px_10px_-6px_rgba(140,107,40,0.35)] sm:px-7 sm:text-[1.65rem]"
          >
            و تعاونوا علی البر و التقویٰ{" "}
            <span className="font-nastaleeq text-[0.95rem] font-normal text-[#7c5d1e] sm:text-[1.05rem]">
              (الآیہ)
            </span>
          </p>

          <div
            aria-hidden="true"
            className="flex w-full max-w-xs items-center justify-center gap-3"
          >
            <span className="h-px flex-1 bg-gradient-to-l from-[#b8944f]/80 to-transparent" />
            <span className="h-1.5 w-1.5 rotate-45 bg-[#b8944f]" />
            <span className="h-px flex-1 bg-gradient-to-r from-[#b8944f]/80 to-transparent" />
          </div>
        </div>

        {/* Main Message Body in Jameel Noori Nastaleeq */}
        <div
          dir="rtl"
          lang="ur"
          className="font-nastaleeq space-y-3 text-[1.15rem] leading-[2.45] text-[#1a3326] sm:text-[1.35rem] sm:leading-[2.5]"
        >
          <p>
            یہ ایک بابرکت اجتماعی کاوش ہے جو خصوصی طور پر اللہ کے ذکر میں ایک
            دوسرے کے ساتھ تعاون کرنے ، امت مسلمہ کی کشائش و نجات اور پوری امت
            مسلمہ کی خیر و عافیت کے لیے دعا کرنے کی غرض سے شروع کی گئی ہے ۔
          </p>

          <p className="text-[#264636]">
            ہم ہر بار کسی ایک ذکر کو دس لاکھ مرتبہ پڑھنے کے ہدف سے آغاز کرتے ہیں
          </p>
        </div>

        {/* Highlighted First Goal */}
        <div className="pt-1">
          <span
            dir="rtl"
            lang="ur"
            className="font-nastaleeq inline-flex items-center gap-2.5 rounded-full border border-[#0f5132]/25 bg-gradient-to-l from-[#0b3d26] to-[#12623c] px-6 py-1.5 text-[1.2rem] text-[#f8efd7] shadow-[0_8px_18px_-10px_rgba(15,81,50,0.55)] sm:px-8 sm:text-[1.38rem]"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rotate-45 bg-[#e5c984]"
            />
            درود پاک ہمارا پہلا ہدف ہے
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rotate-45 bg-[#e5c984]"
            />
          </span>
        </div>
      </div>
    </section>
  );
}
