// sw.js: lets the companion install as an app (Android, desktop) and open without a connection.
// Code, pages and data: network first, so an update shows on the next load; the last copy is used offline.
// Art and fonts: cache first (their file names change when the picture does). Nothing is precached beyond
// the engine, so the cache holds only what this device has opened.
const VERSION = 'b21-lab24';
const CODE = `companion-code-${VERSION}`, ART = `companion-art-${VERSION}`;
const ENGINE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'app/app.css', 'app/bestiary.js', 'app/box.js', 'app/boxunit.js', 'app/collection.js', 'app/copies.js', 'app/core.js', 'app/esperboard.js', 'app/espers.js', 'app/events.js', 'app/expeditions.js', 'app/fx-lang.js', 'app/fx-lines.js', 'app/fx.js', 'app/gearpick.js', 'app/gearview.js', 'app/handbook.js', 'app/i18n-key.js', 'app/i18n.js', 'app/itemfx.js', 'app/items.js', 'app/lab.js', 'app/lab-party.js', 'app/lab-gearof.js', 'app/lab-sim.js', 'app/lab-units.js', 'app/lab-deep.js', 'app/lab-fix.js', 'app/lab-boss.js', 'app/lab-team.js', 'app/lab-why.js', 'app/lab-score.js', 'app/lab-card.js', 'app/lab-worker.js', 'app/look.js', 'app/main.js', 'app/offline.js', 'app/partyrules.js', 'app/release.js', 'app/save.js', 'app/search-index.js', 'app/skillkey.js', 'app/skills.js', 'app/stats.js', 'app/team.js', 'app/teamscore.js', 'app/template.js', 'app/tiers.js', 'app/units.js', 'app/views.js', 'app/visioncards.js',
  'games/index.json'];

// Team Lab: on this computer the site is always at hand, and a stuck worker leaves the page at "Loading…". There this
// file only clears up after itself: its caches and its registration go, and open pages load again without it.
const HERE = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', e => {
  if (HERE) { self.skipWaiting(); return; }
  e.waitUntil(caches.open(CODE).then(c => c.addAll(ENGINE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  if (HERE) {
    e.waitUntil((async () => {
      for (const k of await caches.keys()) if (k.startsWith('companion-')) await caches.delete(k);
      await self.clients.claim();
      const open = await self.clients.matchAll({ type: 'window' });
      await self.registration.unregister();
      for (const c of open) c.navigate(c.url).catch(() => {});
    })());
    return;
  }
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('companion-') && k !== CODE && k !== ART).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const ART_RE = /\.(webp|png|jpe?g|gif|svg|woff2?)$/i;
self.addEventListener('fetch', e => {
  if (HERE) return; // straight to the server
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (ART_RE.test(url.pathname)) {
    e.respondWith(caches.open(ART).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && !/text\/html/.test(res.headers.get('content-type') || '')) c.put(req, res.clone()); // never a page a server sent instead of a missing picture
      return res;
    }));
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CODE);
    try {
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      else if (res.status >= 500) { const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' }); if (hit) return hit; } // the server is in trouble: the last good copy
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      if (req.mode === 'navigate') { const shell = await c.match('index.html'); if (shell) return shell; }
      throw err;
    }
  })());
});
