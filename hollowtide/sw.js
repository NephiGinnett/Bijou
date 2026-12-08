// Hollowtide's service worker: the game plays with no signal once it has been opened once.
//
// Network first, saved copy second. Every file the game loads is saved as it arrives, so the
// offline copy is always the last one that worked, and a new deploy shows up on the next launch
// with no version to bump here. With no signal (or a network that hangs), the saved copy answers.
// The list below is saved on install so even the first launch offline has everything.
const CACHE = 'hollowtide';
const WAIT_MS = 4000;          // a network that hasn't answered by then counts as offline

const CORE = [
  './', './index.html', './manifest.webmanifest', './icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './css/style.css',
  './js/main.js', './js/ui.js', './js/state.js', './js/data.js', './js/theme.js', './js/world.js',
  './js/models.js', './js/models_grove.js', './js/audio.js', './js/ads.js',
  './vendor/three.module.min.js', './vendor/GLTFLoader.js', './vendor/BufferGeometryUtils.js',
  './models/manifest.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;   // only the game's own files
  const page = req.mode === 'navigate';
  const key = page ? './index.html' : req;       // the page is saved once, whatever its ?query
  const net = fetch(req);
  // save what arrives, even if the saved copy already answered because the network was slow
  e.waitUntil(net.then((r) => (r.ok && r.type === 'basic'
    ? caches.open(CACHE).then((c) => c.put(key, r.clone())) : null)).catch(() => {}));
  e.respondWith((async () => {
    try {
      return await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), WAIT_MS))]);
    } catch (err) {
      const cache = await caches.open(CACHE);
      const r = (await cache.match(key, { ignoreSearch: page })) || (page && await cache.match('./'));
      // nothing saved yet: keep waiting for the network (the same download, not a second one)
      return r || net;
    }
  })());
});
