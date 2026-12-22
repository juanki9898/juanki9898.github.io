// Missatges secrets: la pàgina, primer de la xarxa (i si no, de la memòria cau); la resta, primer de la memòria cau
const PREFIX = 'missatges-secrets-';
const CACHE = PREFIX + '2.1.0';
const SHELL = ["index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable.png", "apple-touch-icon.png", "fonts/atkinson-hyperlegible-latin-400-normal.woff2", "fonts/atkinson-hyperlegible-latin-700-normal.woff2", "fonts/atkinson-hyperlegible-mono-latin-400-normal.woff2", "fonts/atkinson-hyperlegible-mono-latin-700-normal.woff2", "fonts/fredoka-latin-500-normal.woff2", "fonts/fredoka-latin-600-normal.woff2"];
const INDEX = new URL('index.html', self.registration.scope).href;
const fresh = (u) => new Request(u, { cache: 'reload' }); // no refiar-se dels 10 min de memòria HTTP de GitHub Pages
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map(fresh))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
async function page(e) {
  const c = await caches.open(CACHE);
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(async (r) => { if (r.ok) await c.put(INDEX, r.clone()); return r; });
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise((ok) => setTimeout(ok, 3000));
  const r = await Promise.race([net.catch(() => null), slow]);
  if (r && r.ok) return r;
  return (await c.match(INDEX)) || net;
}
async function asset(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) await c.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const scope = new URL(self.registration.scope).pathname;
  if (e.request.mode === 'navigate') { if (url.pathname === scope || url.pathname === scope + 'index.html') e.respondWith(page(e)); return; }
  e.respondWith(asset(e.request));
});
