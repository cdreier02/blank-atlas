// Blank Atlas service worker.
// The whole app is cached on first visit, so it opens instantly and works offline.
// Every time the app is opened (or brought back to the front) it asks the server whether any file has
// changed. If one has, all files are refreshed together and the page is told, so the update shows within
// seconds instead of several launches later.
// Bump VERSION only when the ASSETS list changes.
const VERSION = 'v2';
const CORE = 'blank-atlas-core-' + VERSION;
const FONTS = 'blank-atlas-fonts';
const ASSETS = ['./', 'atlas-data.js', 'vendor/d3.min.js', 'vendor/topojson-client.min.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const FONT_HOSTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];
const urlOf = path => new URL(path, self.registration.scope).href;
// 'no-cache' makes the browser check with the server rather than trust its own (up to 10-minute-old) copy
const fresh = url => fetch(url, { cache: 'no-cache' });

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE);
    await Promise.all(ASSETS.map(async path => {
      const res = await fresh(urlOf(path));
      if (!res.ok) throw new Error('could not fetch ' + path);
      await cache.put(urlOf(path), res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k.startsWith('blank-atlas-core-') && k !== CORE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (!old.length) return;
    reloadOld = old.includes('blank-atlas-core-v1');
    if (!old.includes('blank-atlas-core-v1')) await announce();
  })().then(reloadOldPages));
});

// Pages opened under the first version of this worker cannot hear "updated", so they are reloaded directly.
// This must not be awaited inside the activate event: the reload needs this worker to finish activating first.
let reloadOld = false;
function reloadOldPages() {
  if (!reloadOld) return;
  reloadOld = false;
  self.clients.matchAll({ type: 'window' }).then(list => list.forEach(c => c.navigate(c.url).catch(() => {})));
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scopePath = new URL(self.registration.scope).pathname;
  if (FONT_HOSTS.includes(url.origin)) { event.respondWith(fontFirst(event)); return; }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath)) return;
  event.respondWith(cacheFirst(event));
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'check') event.waitUntil(checkForUpdate());
});

async function cacheFirst(event) {
  const req = event.request;
  const cache = await caches.open(CORE);
  // every page load inside the app is the one app shell
  const key = req.mode === 'navigate' ? self.registration.scope : req.url;
  const cached = await cache.match(key);
  if (req.mode === 'navigate' && cached) event.waitUntil(checkForUpdate());
  if (cached) return cached;
  const res = await fetch(req);
  if (res && res.ok && !res.redirected) cache.put(key, res.clone());
  return res;
}

async function fontFirst(event) {
  const cache = await caches.open(FONTS);
  const cached = await cache.match(event.request);
  const net = fetch(event.request).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(event.request, res.clone());
    return res;
  });
  if (cached) { event.waitUntil(net.catch(() => {})); return cached; }
  return net;
}

// Ask the server for every file. Only if all of them arrive are they swapped in, together, so the app
// can never end up as a mix of old and new files. Tells open pages when something actually changed.
let checking = null, lastCheck = 0;
function checkForUpdate() {
  if (checking) return checking;
  if (Date.now() - lastCheck < 15000) return Promise.resolve(false);
  lastCheck = Date.now();
  checking = (async () => {
    try {
      const cache = await caches.open(CORE);
      const got = await Promise.all(ASSETS.map(async path => {
        const res = await fresh(urlOf(path));
        if (!res.ok || res.redirected) throw new Error('bad response');
        return { url: urlOf(path), res, old: await cache.match(urlOf(path)) };
      }));
      let changed = false;
      for (const g of got) if (!g.old || !(await same(g.old, g.res.clone()))) changed = true;
      if (!changed) return false;
      await Promise.all(got.map(g => cache.put(g.url, g.res)));
      await announce();
      return true;
    } catch (e) {
      return false;   // offline or a failed download: keep what we have
    } finally {
      checking = null;
    }
  })();
  return checking;
}

async function same(a, b) {
  const ea = a.headers.get('etag'), eb = b.headers.get('etag');
  if (ea && eb) return ea.replace(/^W\//, '') === eb.replace(/^W\//, '');
  const [x, y] = await Promise.all([a.clone().arrayBuffer(), b.arrayBuffer()]);
  if (x.byteLength !== y.byteLength) return false;
  const u = new Uint8Array(x), v = new Uint8Array(y);
  for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
  return true;
}

async function announce() {
  for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage({ type: 'updated' });
}
