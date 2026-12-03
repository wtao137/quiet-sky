/* Quiet Sky — Subpath-Isolated Progressive Web App Service Worker (v4.3) */
const CACHE_PREFIX = 'quiet-sky-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v7`;
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

function getScopeUrl() {
  return new URL(self.registration.scope);
}

self.addEventListener('install', (event) => {
  const scopeUrl = getScopeUrl();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        APP_SHELL.map((asset) => {
          const assetUrl = new URL(asset, scopeUrl).href;
          return cache.add(new Request(assetUrl, { cache: 'reload' })).catch(() => {});
        })
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  // Only delete older Quiet Sky caches — never touch sibling PWAs sharing the same domain!
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const scopeUrl = getScopeUrl();

  // Strictly handle only requests inside this PWA's own subpath scope
  if (url.origin !== scopeUrl.origin || !url.pathname.startsWith(scopeUrl.pathname)) {
    return;
  }

  const indexUrl = new URL('./index.html', scopeUrl).href;
  const rootUrl = scopeUrl.href;

  // Navigation requests: network-first with subpath-scoped app-shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(indexUrl, copy));
          }
          return res;
        })
        .catch(() => caches.open(CACHE_NAME).then((cache) =>
          cache.match(indexUrl).then((r) => r || cache.match(rootUrl))
        ))
    );
    return;
  }

  // Static app shell assets: stale-while-revalidate isolated to CACHE_NAME
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    )
  );
});
