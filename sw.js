/* Service worker Inspector handbook: zorgt dat de app offline werkt.
   - De pagina (index.html) wordt eerst online opgehaald (zo krijg je altijd de nieuwste versie);
     lukt dat niet binnen 4 seconden of ben je offline, dan komt hij uit de opslag op je telefoon.
   - Icoontjes, manifest en lettertypen komen uit de opslag (snel, ook zonder bereik).
   Bij een nieuwe versie van index.html hoef je hier niets te veranderen.
   Alleen als je icoontjes of manifest vervangt: verhoog VERSIE hieronder met 1. */
const VERSIE = 1;
const CACHE = 'inspector-handbook-v' + VERSIE;
const BESTANDEN = ['./', './index.html', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const FONTS = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+Condensed:wght@600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(BESTANDEN.map(u => new Request(u, { cache: 'reload' })));
    try { await c.add(FONTS); } catch (err) { /* lettertypen zijn optioneel */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('inspector-handbook-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const metTijdslimiet = (p, ms) => new Promise((ok, nok) => {
  const t = setTimeout(() => nok(new Error('timeout')), ms);
  p.then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); nok(err); });
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // De pagina zelf: eerst online (nieuwste versie), anders uit de opslag.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const netwerk = fetch(req, { cache: 'no-cache' }).then(r => {
        if (r && r.ok) c.put('./index.html', r.clone());
        return r;
      });
      try { return await metTijdslimiet(netwerk, 4000); }
      catch (err) {
        e.waitUntil(netwerk.catch(() => {}));
        return (await c.match('./index.html')) || (await c.match('./')) || netwerk;
      }
    })());
    return;
  }

  // Lettertypen van Google: uit de opslag, en bewaren zodra ze één keer geladen zijn.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }
      catch (err) { return new Response('', { status: 504 }); }
    })());
    return;
  }

  // Overige bestanden van deze site: uit de opslag, anders online (en bewaren).
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const r = await fetch(req);
      if (r && r.ok) c.put(req, r.clone());
      return r;
    })());
  }
});
