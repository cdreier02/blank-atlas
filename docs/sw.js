// Blank Atlas service worker: the whole app is cached on first visit so it opens offline.
// Everything is served cache-first and refreshed in the background, so a new deploy shows up on the next launch.
// Bump VERSION only when the ASSETS list changes.
const VERSION = 'v1';
const CORE = 'blank-atlas-core-' + VERSION;
const FONTS = 'blank-atlas-fonts';
const ASSETS = ['./', 'atlas-data.js', 'vendor/d3.min.js', 'vendor/topojson-client.min.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const FONT_HOSTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CORE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('blank-atlas-core-') && k !== CORE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isFont = FONT_HOSTS.includes(url.origin);
  const scopePath = new URL(self.registration.scope).pathname;
  if (!isFont && (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath))) return;
  event.respondWith(staleWhileRevalidate(event, isFont ? FONTS : CORE));
});

async function staleWhileRevalidate(event, cacheName) {
  const req = event.request;
  const cache = await caches.open(cacheName);
  // every page load inside the app is the one app shell
  const key = req.mode === 'navigate' ? self.registration.scope : req;
  const cached = await cache.match(key);
  const fresh = fetch(req).then(res => {
    if (res && !res.redirected && (res.ok || res.type === 'opaque')) cache.put(key, res.clone());
    return res;
  });
  if (cached) {
    event.waitUntil(fresh.catch(() => {}));
    return cached;
  }
  return fresh;
}
