/// <reference lib="webworker" />

const STATIC_CACHE = "cartsync-static-v4";
const PAGES_CACHE = "cartsync-pages-v4";
const ALLOWED_CACHES = new Set([STATIC_CACHE, PAGES_CACHE]);
const IS_LOCAL_DEV =
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1";

const PRECACHE_URLS = [
  "/dashboard",
  "/dashboard/orders",
  "/dashboard/products",
  "/pos",
  "/offline",
];

const STATIC_ASSET_REGEX =
  /\.(?:js|css|woff2?|ttf|otf|eot|png|jpg|jpeg|gif|svg|webp|ico)$/i;

const isStaticAsset = (url) => {
  if (url.pathname === "/sw.js" || url.pathname === "/manifest.json") return false;
  if (url.pathname.startsWith("/_next/static/")) return true;
  if (url.pathname.startsWith("/_next/image")) return true;
  return STATIC_ASSET_REGEX.test(url.pathname);
};

const isCacheablePage = (url) =>
  url.pathname === "/pos" ||
  url.pathname.startsWith("/pos/") ||
  url.pathname === "/dashboard" ||
  url.pathname.startsWith("/dashboard/") ||
  url.pathname === "/admin" ||
  url.pathname.startsWith("/admin/") ||
  url.pathname === "/inventory" ||
  url.pathname.startsWith("/inventory/") ||
  url.pathname === "/offline";

const isValidCacheResponse = (response) =>
  Boolean(
    response &&
      response.ok &&
      !response.redirected &&
      (response.type === "basic" || response.type === "default")
  );

// ── Install: pre-cache critical app shell & activate immediately ─────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES_CACHE);
      await Promise.allSettled(
        PRECACHE_URLS.map(async (path) => {
          try {
            const response = await fetch(path, { credentials: "same-origin" });
            if (isValidCacheResponse(response)) {
              await cache.put(path, response);
            }
          } catch {
            // Ignore precache failures (e.g. redirects to /signin before login)
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

// ── Activate: clean stale caches & take control of open tabs ─────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !ALLOWED_CACHES.has(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

// ── Fetch Strategies ─────────────────────────────────────────────────────────
async function handleStaticAsset(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (isValidCacheResponse(response)) {
    await cache.put(request, response.clone());
  }
  return response;
}

async function handleNavigation(request, url) {
  const cache = await caches.open(PAGES_CACHE);

  // For installed PWA shell routes, serve cached shell fast if network is slow,
  // while refreshing in the background; otherwise try network with quick fallback.
  const cachedPromise = cache.match(request).then(async (exact) => {
    if (exact) return exact;
    return cache.match(url.pathname);
  });

  const networkPromise = fetch(request)
    .then(async (response) => {
      if (isValidCacheResponse(response) && isCacheablePage(url)) {
        await cache.put(request, response.clone());
        if (url.search) {
          await cache.put(url.pathname, response.clone());
        }
      }
      return response;
    })
    .catch(() => null);

  try {
    // Race network against a 1.5s timeout if we already have a cached shell,
    // ensuring instant (<200ms after cache hit) launch on weak mobile data.
    const cached = await cachedPromise;
    if (cached && isCacheablePage(url)) {
      const quickNetwork = await Promise.race([
        networkPromise,
        new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (quickNetwork) return quickNetwork;
      return cached;
    }

    const networkResponse = await networkPromise;
    if (networkResponse) return networkResponse;

    if (cached) return cached;

    if (url.pathname.startsWith("/pos")) {
      const posMatch = await cache.match("/pos");
      if (posMatch) return posMatch;
    }

    if (
      url.pathname.startsWith("/dashboard") ||
      url.pathname.startsWith("/admin") ||
      url.pathname.startsWith("/inventory")
    ) {
      const dashMatch =
        (await cache.match("/dashboard")) ||
        (await cache.match("/admin/dashboard")) ||
        (await cache.match("/pos"));
      if (dashMatch) return dashMatch;
    }

    const offlineMatch = await cache.match("/offline");
    if (offlineMatch) return offlineMatch;

    return new Response(
      "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>CartSync Offline</title></head><body style='font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;padding:24px'><div><h1 style='font-size:20px;font-weight:700;margin-bottom:8px'>CartSync is Offline</h1><p style='font-size:14px;color:#64748b'>Reconnect to the internet or open a previously cached POS or Dashboard session.</p></div></body></html>",
      {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }
    );
  } catch {
    const offlineMatch = await cache.match("/offline");
    if (offlineMatch) return offlineMatch;
    return Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API calls pass straight through to the network (handled by IndexedDB offline queue)
  if (url.pathname.startsWith("/api/")) return;

  // HTML page navigation: Network-First with fast Cache Fallback
  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, url));
    return;
  }

  // Static assets (_next/static/*, fonts, icons): Network-only on localhost dev to avoid stale HMR chunks, Cache-First in production
  if (isStaticAsset(url)) {
    if (IS_LOCAL_DEV) return;
    event.respondWith(handleStaticAsset(request));
  }
});

// ── Web Push Notifications ───────────────────────────────────────────────────
self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Notification", body: event.data.text() };
  }

  const title = payload.title || "Notification";
  const options = {
    body: payload.body || "",
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.icon || "/icons/icon-192.png",
    data: {
      link: payload.link || "/dashboard",
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl =
    (event.notification.data && event.notification.data.link) || "/dashboard";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            if (client.url.includes(targetUrl)) {
              return client.focus();
            }
          }
        }

        if (clientList.length > 0 && "focus" in clientList[0]) {
          const firstClient = clientList[0];
          if ("navigate" in firstClient) {
            return firstClient.navigate(targetUrl).then((c) => c?.focus());
          }
          return firstClient.focus();
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
