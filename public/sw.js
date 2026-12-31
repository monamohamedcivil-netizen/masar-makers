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
