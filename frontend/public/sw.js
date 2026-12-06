/*
 * Djibouti Map — service worker of the pages used in the field, registered twice:
 * scope "/terrain" (address survey) and scope "/concours/participant" (contest participants).
 * It only makes those pages open without network:
 * - the pages of its scope: network first, cached copy when offline;
 * - the page's scripts and styles (/_next/static, content-hashed): cache first.
 * API requests (another origin) are never cached: surveys are kept in IndexedDB by the page.
 */
const CACHE = "dm-terrain-v2";
const SCOPE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
/** Pages kept for offline use, per registration. */
const PAGES = SCOPE === "/concours/participant" ? [SCOPE, `${SCOPE}/photo`, `${SCOPE}/envois`] : [SCOPE];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PAGES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("dm-terrain-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const page = url.pathname.replace(/\/$/, "");
  if (request.mode === "navigate" && PAGES.includes(page)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          if (response.ok) caches.open(CACHE).then((cache) => cache.put(page, copy));
          return response;
        })
        .catch(() => caches.match(page).then((cached) => cached ?? Response.error())),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            const copy = response.clone();
            if (response.ok) caches.open(CACHE).then((cache) => cache.put(request, copy));
            return response;
          }),
      ),
    );
  }
});
