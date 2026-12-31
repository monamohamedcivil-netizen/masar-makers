/* Masar Makers — Web Push (إشعارات الأدمن + إشعارات الطلاب على الموبايل) */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "Masar Makers", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Masar Makers";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag || "wa",
      renotify: true,
      dir: "rtl",
      lang: "ar",
      icon: "/icons/icon-192.png",
      badge: "/images/branding/masar-makers-email-logo.png",
      data: { url: data.url || "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/dashboard", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        // نافذة مفتوحة من المنصة: نفتح فيها الرابط بدل نافذة جديدة.
        if (w.url.startsWith(self.location.origin) && "focus" in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

/* ---------------------------------------------------------------------------
 * المشاهدة دون اتصال (تجربة منى 31/12/2026):
 * - صفحة /offline بتتحفظ على الجهاز كل ما تتفتح وفيه إنترنت، ومعاها ملفات تشغيلها.
 * - لو التطبيق اتفتح من غير إنترنت، أي صفحة بتفتح بدلها صفحة /offline المحفوظة
 *   (فيها المحاضرات المنزّلة).
 * - غير كده الطلبات بتمشي عادي من غير أي تدخل.
 * ------------------------------------------------------------------------- */
const OFFLINE_CACHE = "mm-offline-shell-v1";
const HLS_URL_PREFIX = "https://cdn.jsdelivr.net/npm/hls.js@";

function isShellAsset(url) {
  if (url.href.startsWith(HLS_URL_PREFIX)) return true;
  if (url.origin !== self.location.origin) return false;
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/images/branding/")
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.origin === self.location.origin && url.pathname === "/offline") {
            const copy = response.clone();
            caches.open(OFFLINE_CACHE).then((cache) => cache.put("/offline", copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match("/offline");
          return (
            cached ||
            new Response(
              '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body dir="rtl" style="font-family:sans-serif;padding:24px;background:#07152E;color:#fff">لا يوجد اتصال بالإنترنت.</body>',
              { headers: { "Content-Type": "text/html; charset=utf-8" } },
            )
          );
        }),
    );
    return;
  }

  if (!isShellAsset(url)) return;

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      // بنحفظ ملفات التشغيل بس لما الطلب جاي من صفحة /offline.
      try {
        const client = event.clientId ? await self.clients.get(event.clientId) : null;
        if (client && new URL(client.url).pathname.startsWith("/offline") && (response.ok || response.type === "opaque")) {
          const cache = await caches.open(OFFLINE_CACHE);
          await cache.put(request, response.clone());
        }
      } catch (e) {
        // التخزين اختياري.
      }
      return response;
    })(),
  );
});
