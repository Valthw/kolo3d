// Kolo3D – service worker: aplikacija deluje tudi brez interneta.
// Vse datoteke aplikacije se ob namestitvi shranijo na napravo. Ob zagonu se takoj odpre shranjena
// različica (deluje brez povezave), v ozadju pa se, če je internet, prenese morebitna novejša
// (vidna ob naslednjem zagonu). Višinske ploščice terena za poti GPX se shranijo ob prvem nalaganju poti.
const VER = 'kolo3d-v1.0';
const TERRAIN = 'kolo3d-teren';
const APP = ['./', './index.html', './three.module.min.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER)
    .then(c => c.addAll(APP.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('kolo3d-') && k !== VER && k !== TERRAIN).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trimTerrain() {
  const c = await caches.open(TERRAIN), keys = await c.keys();
  for (let i = 0; i < keys.length - 400; i++) await c.delete(keys[i]);   // največ ~400 ploščic (~40 MB)
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // najprej shranjena kopija (takoj, tudi brez povezave), v ozadju osvežitev
    const net = fetch(req).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(VER).then(c => c.put(req, cp)); }
      return r;
    }).catch(() => null);
    e.waitUntil(net.then(() => {}));
    e.respondWith(caches.match(req, { ignoreSearch: true })
      .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : null))
      .then(hit => hit || net.then(r => r || new Response('Brez povezave / Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))));
  } else if (url.pathname.includes('/elevation-tiles-prod/terrarium/')) {
    e.respondWith(caches.open(TERRAIN).then(c => c.match(req).then(r => r || fetch(req).then(r2 => {
      if (r2.ok) { c.put(req, r2.clone()).then(trimTerrain); }
      return r2;
    }))));
  }
});
