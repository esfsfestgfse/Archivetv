// Keep only the app shell within this installation's scope. Never cache
// media, API calls, unrelated Pages projects or per-viewer URL variants.
const CACHE = "archive-tv-v5";
const SHELL = ["the_dial_mobile.html", "manifest.json", "icon-192.png", "icon-512.png"];
const scope = new URL(self.registration.scope);
const shellKeys = new Map(SHELL.map(file => [new URL(file, scope).pathname, file]));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => /^archive-tv-v[1-4]$/.test(key))
    .map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  const key = shellKeys.get(url.pathname) || (/^assets\/[\w-]+\.(?:css|js)$/.test(path) && path);
  if (!key) return;

  const network = fetch(request);
  const cache = caches.open(CACHE);
  // Clone before responding and keep writes alive without delaying an online response.
  event.waitUntil(network.then(response => {
    if (response.status !== 200 || response.redirected || /no-store/i.test(response.headers.get("cache-control") || "")) return;
    const copy = response.clone();
    return cache.then(store => store.put(key, copy));
  }).catch(() => {}));
  event.respondWith(network.catch(async () => (await (await cache).match(key)) || Response.error()));
});
