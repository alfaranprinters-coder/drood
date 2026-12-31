// اصلاح و ارشاد - Production Service Worker
// Strategy:
//  - Precaches core offline app shell & offline fallback page.
//  - Network-first for HTML navigations (falls back to cached shell or /offline).
//  - Stale-while-revalidate for static assets (_next/static, icons, fonts).
//  - NEVER caches /api/* responses (protects privacy, auth sessions, & live totals).
//  - Triggers Background Sync notification to clients when supported.

const CACHE_VERSION = "durood-shell-v15";
const STATIC_CACHE = "durood-static-v15";

const PRECACHE_URLS = [
  "/",
  "/dashboard",
  "/register",
  "/offline",
  "/manifest.webmanifest",
  "/icons/logo-256.webp",
  "/icons/wordmark-emerald.webp",
  "/icons/wordmark-gold.webp",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION && key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Strictly NEVER cache API routes or admin routes with sensitive data
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) {
    return;
  }

  // Navigation requests: Network-first with cached route or /offline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(request, copy).catch(() => {});
            });
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const dashboardCached = await caches.match("/dashboard");
          if (url.pathname === "/dashboard" && dashboardCached) return dashboardCached;
          const offlineFallback = await caches.match("/offline");
          return (
            offlineFallback ||
            new Response(
              "<!doctype html><html lang='ur' dir='rtl'><meta charset='utf-8'><title>آف لائن</title><body style='font-family:sans-serif;text-align:center;padding:40px;color:#0f5132'><h1>آپ اس وقت آف لائن ہیں</h1><p>انٹرنیٹ بحال ہونے پر دوبارہ کوشش کریں۔</p></body></html>",
              { headers: { "Content-Type": "text/html; charset=utf-8" } }
            )
          );
        })
    );
    return;
  }

  // Static Next.js build assets, icons, and fonts: Stale-while-revalidate
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".woff") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js");

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => {
                cache.put(request, copy).catch(() => {});
              });
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});

// Background Sync API (when browser supports it)
self.addEventListener("sync", (event) => {
  if (event.tag === "durood-sync") {
    event.waitUntil(
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((clients) => {
          clients.forEach((client) => {
            client.postMessage({ type: "TRIGGER_SYNC" });
          });
        })
    );
  }
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
