const CACHE_NAME = "krikbuzz-live-v5";
const STATIC_ASSETS = ["/", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("krikbuzz-live-") && k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const { type, path, assets } = event.data || {};
  if (type !== "cache" || !/^\/matches\/[a-zA-Z0-9_-]+$/.test(path) || !Array.isArray(assets)) return;
  const urls = assets
    .map((a) => new URL(a, self.location.origin))
    .filter((u) => u.origin === self.location.origin && u.pathname.startsWith("/_next/static/"))
    .map((u) => u.href);
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled([...new Set([path, ...urls])].map((url) => cache.add(url)))),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    request.headers.has("RSC") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/ws")
  )
    return;

  if (
    !STATIC_ASSETS.includes(url.pathname) &&
    !url.pathname.startsWith("/_next/static/") &&
    !url.pathname.startsWith("/matches/")
  )
    return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && url.origin === self.location.origin) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(request, { ignoreVary: true })
          .then((cached) => cached || (request.mode === "navigate" ? caches.match("/") : Response.error())),
      ),
  );
});

// Bonus B1: Wicket Push Notification handler
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = { title: "Krikbuzz Live", body: "Match update", url: "/" };
  try {
    data = event.data.json();
  } catch {
    data.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.matchId && data.seq ? `wicket-${data.matchId}-${data.seq}` : undefined,
      renotify: false,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url === new URL(targetUrl, self.location.origin).href && "focus" in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
