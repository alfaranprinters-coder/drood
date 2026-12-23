"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, LocateFixed, MapPin, RefreshCw } from "lucide-react";

type PrayerKey = "Fajr" | "Sunrise" | "Dhuhr" | "Asr" | "Maghrib" | "Isha";
type JuristicSchool = 1 | 0; // 1 = Hanafi, 0 = Shafi'i / Standard
type LocationSource = "gps" | "ip" | "timezone";

interface StoredPrayerData {
  dateKey: string;
  cityLabel: string;
  timings: Record<PrayerKey, string>;
  school: JuristicSchool;
  source: LocationSource;
  lat: number;
  lon: number;
}

const STORAGE_KEY = "prayer_times_cache_v2";
const SCHOOL_KEY = "prayer_juristic_school_v1";

const PRAYER_META: Array<{ key: PrayerKey; label: string; isObligatory: boolean }> = [
  { key: "Fajr", label: "فجر", isObligatory: true },
  { key: "Sunrise", label: "طلوع", isObligatory: false },
  { key: "Dhuhr", label: "ظہر", isObligatory: true },
  { key: "Asr", label: "عصر", isObligatory: true },
  { key: "Maghrib", label: "مغرب", isObligatory: true },
  { key: "Isha", label: "عشاء", isObligatory: true },
];

const TIMEZONE_FALLBACKS: Record<
  string,
  { label: string; lat: number; lon: number }
> = {
  "Asia/Karachi": { label: "پاکستان", lat: 30.3753, lon: 69.3451 },
  "Asia/Riyadh": { label: "ریاض", lat: 24.7136, lon: 46.6753 },
  "Asia/Dubai": { label: "دبئی", lat: 25.2048, lon: 55.2708 },
  "Asia/Kolkata": { label: "بھارت", lat: 28.6139, lon: 77.209 },
  "Asia/Dhaka": { label: "ڈھاکہ", lat: 23.8103, lon: 90.4125 },
  "Asia/Kabul": { label: "کابل", lat: 34.5553, lon: 69.2075 },
  "Europe/London": { label: "لندن", lat: 51.5072, lon: -0.1276 },
  "Europe/Paris": { label: "پیرس", lat: 48.8566, lon: 2.3522 },
  "Europe/Berlin": { label: "برلن", lat: 52.52, lon: 13.405 },
  "America/New_York": { label: "نیو یارک", lat: 40.7128, lon: -74.006 },
  "America/Chicago": { label: "شکاگو", lat: 41.8781, lon: -87.6298 },
  "America/Toronto": { label: "ٹورنٹو", lat: 43.6532, lon: -79.3832 },
  "Australia/Sydney": { label: "سڈنی", lat: -33.8688, lon: 151.2093 },
};

function getTodayLocalKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function cleanTimeString(raw: string): string {
  return (raw || "").split(" ")[0].trim();
}

function formatTo12Hour(hhmm: string): string {
  const parts = hhmm.split(":").map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return hhmm;
  }
  const [h, m] = parts;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function getNextPrayer(
  timings: Record<PrayerKey, string>,
  now: Date
): { key: PrayerKey; label: string; minutesLeft: number } | null {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  for (const item of PRAYER_META) {
    if (!item.isObligatory) continue;
    const [h, m] = cleanTimeString(timings[item.key]).split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) continue;
    const prayerMinutes = h * 60 + m;
    if (prayerMinutes > currentMinutes) {
      return {
        key: item.key,
        label: item.label,
        minutesLeft: prayerMinutes - currentMinutes,
      };
    }
  }

  const [fh, fm] = cleanTimeString(timings.Fajr).split(":").map(Number);
  if (!Number.isNaN(fh) && !Number.isNaN(fm)) {
    return {
      key: "Fajr",
      label: "فجر",
      minutesLeft: 24 * 60 - currentMinutes + fh * 60 + fm,
    };
  }
  return null;
}

function formatRemaining(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs} گھنٹہ ${mins} منٹ`;
  if (hrs > 0) return `${hrs} گھنٹہ`;
  return `${mins} منٹ`;
}

function readStoredPrayerData(): StoredPrayerData | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredPrayerData;
  } catch {
    return null;
  }
}

function readStoredSchool(): JuristicSchool {
  try {
    const raw = window.localStorage.getItem(SCHOOL_KEY);
    if (raw === "0") return 0;
  } catch {
    // ignore
  }
  return 1;
}

async function resolveUrduCityName(
  lat: number,
  lon: number,
  fallbackLabel: string
): Promise<string> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat.toFixed(3)
      )}&longitude=${encodeURIComponent(lon.toFixed(3))}&localityLanguage=ur`
    );
    if (res.ok) {
      const geo = await res.json();
      const name = geo?.city || geo?.locality || geo?.principalSubdivision;
      if (name && String(name).trim()) return String(name).trim();
    }
  } catch {
    // Fall back silently
  }
  return fallbackLabel;
}

/**
 * Silent automatic location detection via HTTPS IP geolocation (no permission popup).
 * Tries ipwho.is first, then geojs.io, both free & CORS-enabled.
 */
async function detectLocationByIp(): Promise<{
  lat: number;
  lon: number;
  cityLabel: string;
} | null> {
  try {
    const res = await fetch("https://ipwho.is/", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      if (
        json?.success !== false &&
        typeof json?.latitude === "number" &&
        typeof json?.longitude === "number"
      ) {
        const label =
          [json.city, json.region].filter(Boolean)[0] ||
          json.country ||
          "آپ کا علاقہ";
        return {
          lat: json.latitude,
          lon: json.longitude,
          cityLabel: String(label),
        };
      }
    }
  } catch {
    // Try secondary provider
  }

  try {
    const res = await fetch("https://get.geojs.io/v1/ip/geo.json", {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      const lat = Number(json?.latitude);
      const lon = Number(json?.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const label = json.city || json.region || json.country || "آپ کا علاقہ";
        return { lat, lon, cityLabel: String(label) };
      }
    }
  } catch {
    // Both IP providers unreachable
  }

  return null;
}

export function PrayerTimesCard() {
  const [data, setData] = useState<StoredPrayerData | null>(null);
  const [school, setSchool] = useState<JuristicSchool>(1);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchByCoords = useCallback(
    async (
      lat: number,
      lon: number,
      cityLabel: string,
      targetSchool: JuristicSchool,
      source: LocationSource
    ) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [timingsRes, localizedCity] = await Promise.all([
          fetch(
            `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(
              lat.toFixed(4)
            )}&longitude=${encodeURIComponent(
              lon.toFixed(4)
            )}&method=1&school=${targetSchool}`,
            { cache: "no-store" }
          ),
          source === "timezone"
            ? Promise.resolve(cityLabel)
            : resolveUrduCityName(lat, lon, cityLabel),
        ]);

        if (!timingsRes.ok) throw new Error("fetch_failed");
        const json = await timingsRes.json();
        const t = json?.data?.timings;
        if (!t) throw new Error("invalid_response");

        const stored: StoredPrayerData = {
          dateKey: getTodayLocalKey(),
          cityLabel: localizedCity,
          timings: {
            Fajr: cleanTimeString(t.Fajr),
            Sunrise: cleanTimeString(t.Sunrise),
            Dhuhr: cleanTimeString(t.Dhuhr),
            Asr: cleanTimeString(t.Asr),
            Maghrib: cleanTimeString(t.Maghrib),
            Isha: cleanTimeString(t.Isha),
          },
          school: targetSchool,
          source,
          lat,
          lon,
        };
        setData(stored);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
        } catch {
          // ignore
        }
      } catch {
        setErrorMsg("اوقاتِ نماز لوڈ نہیں ہو سکے");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const autoDetectAndLoad = useCallback(
    async (targetSchool: JuristicSchool) => {
      setLocating(true);
      setErrorMsg(null);
      try {
        // 1. Automatically detect actual city/coordinates via IP (zero prompt!)
        const ipLoc = await detectLocationByIp();
        if (ipLoc) {
          await fetchByCoords(
            ipLoc.lat,
            ipLoc.lon,
            ipLoc.cityLabel,
            targetSchool,
            "ip"
          );
          return;
        }

        // 2. Fallback to device timezone
        const tz =
          typeof Intl !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : "Asia/Karachi";
        const fallback = TIMEZONE_FALLBACKS[tz] ?? {
          label: tz.split("/").pop()?.replace(/_/g, " ") || "آپ کا علاقہ",
          lat: 30.3753,
          lon: 69.3451,
        };
        await fetchByCoords(
          fallback.lat,
          fallback.lon,
          fallback.label,
          targetSchool,
          "timezone"
        );
      } finally {
        setLocating(false);
      }
    },
    [fetchByCoords]
  );

  const refreshLocation = useCallback(
    (targetSchool: JuristicSchool) => {
      setLocating(true);
      setErrorMsg(null);

      // Try exact GPS first when user manually taps refresh; automatically fall back to IP
      if (typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setLocating(false);
            void fetchByCoords(
              pos.coords.latitude,
              pos.coords.longitude,
              "آپ کا علاقہ",
              targetSchool,
              "gps"
            );
          },
          () => {
            void autoDetectAndLoad(targetSchool);
          },
          { enableHighAccuracy: false, timeout: 6_000, maximumAge: 600_000 }
        );
        return;
      }

      void autoDetectAndLoad(targetSchool);
    },
    [autoDetectAndLoad, fetchByCoords]
  );

  // Automatic load on mount — uses cached GPS/IP for today, otherwise auto-detects via IP
  useEffect(() => {
    const savedSchool = readStoredSchool();
    setSchool(savedSchool);

    const cached = readStoredPrayerData();
    const today = getTodayLocalKey();

    if (
      cached &&
      cached.dateKey === today &&
      cached.school === savedSchool &&
      cached.source !== "timezone"
    ) {
      setData(cached);
      return;
    }

    if (cached && (cached.source === "gps" || cached.source === "ip")) {
      setData(cached);
      void fetchByCoords(
        cached.lat,
        cached.lon,
        cached.cityLabel,
        savedSchool,
        cached.source
      );
      return;
    }

    // No valid GPS/IP location cached yet -> silently auto-detect user's real area!
    void autoDetectAndLoad(savedSchool);
  }, [autoDetectAndLoad, fetchByCoords]);

  // Live countdown ticker
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleToggleSchool = () => {
    const next: JuristicSchool = school === 1 ? 0 : 1;
    setSchool(next);
    try {
      window.localStorage.setItem(SCHOOL_KEY, String(next));
    } catch {
      // ignore
    }
    if (data?.lat !== undefined && data?.lon !== undefined) {
      void fetchByCoords(data.lat, data.lon, data.cityLabel, next, data.source);
    } else {
      void autoDetectAndLoad(next);
    }
  };

  const nextPrayer = useMemo(() => {
    if (!data?.timings) return null;
    return getNextPrayer(data.timings, now);
  }, [data, now]);

  return (
    <section
      aria-label="اوقاتِ نماز"
      className="relative overflow-hidden rounded-3xl border border-[#c9ddd1] bg-white shadow-[0_2px_10px_rgba(15,36,25,0.04),0_12px_28px_-18px_rgba(15,81,50,0.18)]"
    >
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-l from-[#0f5132] via-[#b8944f] to-[#0f5132]"
      />

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#b8dcc6] bg-[#e9f5ee] text-[#0f5132]">
              <Clock className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0b2e1e]">اوقاتِ نماز</h2>
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[#7c5d1e]">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {data?.cityLabel || "علاقہ خودکار تلاش کیا جا رہا ہے..."}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleSchool}
              className="min-h-[32px] rounded-xl border border-[#e0cfa6] bg-[#fbf6ea] px-2.5 py-1 text-[11px] font-bold text-[#7c5d1e] transition hover:bg-[#f4ebd3]"
              title="مسلک / فقہ تبدیل کریں"
            >
              {school === 1 ? "حنفی" : "شافعی"}
            </button>

            <button
              type="button"
              disabled={locating || loading}
              onClick={() => refreshLocation(school)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[#b8dcc6] bg-[#e9f5ee] px-2.5 py-1 text-[11px] font-bold text-[#0f5132] transition hover:bg-[#dceee3] disabled:opacity-60"
              title="لوکیشن تازہ کریں"
            >
              {locating || loading ? (
                <RefreshCw className="h-3 w-3 animate-spin" />
              ) : (
                <LocateFixed className="h-3 w-3" />
              )}
              اپڈیٹ
            </button>
          </div>
        </div>

        {nextPrayer && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0f5132]/20 bg-gradient-to-l from-[#0b3d26] to-[#12623c] px-4 py-2.5 text-white">
            <div className="text-xs font-semibold text-[#e9d29b]">
              اگلی نماز:{" "}
              <span className="text-sm font-bold text-white">
                {nextPrayer.label}
              </span>
            </div>
            <div className="text-xs font-bold text-white">
              {formatRemaining(nextPrayer.minutesLeft)} باقی
            </div>
          </div>
        )}

        {(loading || locating) && !data ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#41594c]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#0f5132]" />
            آپ کے علاقے کے مطابق اوقاتِ نماز لوڈ ہو رہے ہیں...
          </div>
        ) : data ? (
          <div className="mt-3.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {PRAYER_META.map((item) => {
              const isNext = nextPrayer?.key === item.key;
              return (
                <div
                  key={item.key}
                  className={`rounded-2xl border px-2 py-2.5 text-center transition ${
                    isNext
                      ? "border-[#b8944f] bg-[#fbf6ea] shadow-2xs"
                      : item.isObligatory
                        ? "border-[#e1ebe5] bg-[#fafcfb]"
                        : "border-dashed border-[#dde7e0] bg-[#f7f9f8]"
                  }`}
                >
                  <div
                    className={`text-xs font-bold ${
                      isNext
                        ? "text-[#7c5d1e]"
                        : item.isObligatory
                          ? "text-[#0f5132]"
                          : "text-[#587063]"
                    }`}
                  >
                    {item.label}
                  </div>
                  <div
                    dir="ltr"
                    className={`font-sans mt-1 text-[12px] font-bold tabular-nums sm:text-[13px] ${
                      isNext ? "text-[#0b2e1e]" : "text-[#1a3326]"
                    }`}
                  >
                    {formatTo12Hour(data.timings[item.key])}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {errorMsg && (
          <p className="mt-2.5 text-center text-[11px] font-medium text-amber-800">
            {errorMsg}
          </p>
        )}
      </div>
    </section>
  );
}
