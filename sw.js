// Metsakaart – service worker.
// Hoiab äpi enda telefonis alles ja annab allalaetud kaardiruudud ette ka ilma internetita.
// Kui muudad index.html-i, pole siin midagi vaja muuta. Kui muudad SIIA faili, suurenda versiooninumbrit.
const SHELL = 'mk-shell-v1';
const TILES = 'mk-tiles';
const LEAF = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
const SHELL_FILES = ['./', './index.html', LEAF + 'leaflet.css', LEAF + 'leaflet.js',
                     LEAF + 'images/layers.png', LEAF + 'images/layers-2x.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('mk-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Kaardiruudud: Maa- ja Ruumiameti teenused ning metsaregistri/katastri WMS-pildid
const isTile = u => u.hostname === 'tiles.maaamet.ee' || u.hostname === 'kaart.maaamet.ee'
  || (u.hostname === 'gsavalik.envir.ee' && /request=getmap/i.test(u.search));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);

  // Kaardiruut: kõigepealt telefoni mälust, puudumisel internetist
  if (isTile(u)) {
    e.respondWith(caches.open(TILES)
      .then(c => c.match(req, { ignoreVary: true }))
      .then(hit => hit || fetch(req)));
    return;
  }

  // Äpp ise (index.html, Leaflet): kohe mälust, taustal värskendatakse
  const own = u.origin === self.location.origin || u.href.startsWith(LEAF);
  if (req.mode === 'navigate' || own) {
    e.respondWith(caches.open(SHELL).then(async c => {
      const hit = (await c.match(req, { ignoreSearch: req.mode === 'navigate', ignoreVary: true }))
        || (req.mode === 'navigate' ? await c.match('./') : undefined);
      const net = fetch(req).then(r => {
        if (r && r.ok && own) c.put(req, r.clone());
        return r;
      }).catch(() => undefined);
      if (hit) { e.waitUntil(net); return hit; }
      return (await net) || new Response('Võrguühendus puudub ja äppi pole veel telefoni salvestatud.',
        { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }));
  }
  // Muu (nt eraldise päring kaardil klõpsates) läheb otse internetti
});
