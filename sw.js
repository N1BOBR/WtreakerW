// Сначала сеть, а без интернета берём сохранённую копию
const C = 'vtempe-2', F = ['./', 'index.html', 'style.css', 'config.js', 'core.js', 'app.js', 'icon.svg', 'manifest.webmanifest', 'fonts/golos-text-cyrillic-wght-normal.woff2', 'fonts/golos-text-latin-wght-normal.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F.map(u => new Request(u, { cache: 'no-cache' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('vtempe-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; });
  const slow = new Promise(r => setTimeout(r, 3000)).then(() => caches.match(e.request, { ignoreSearch: true }));
  e.respondWith(Promise.race([net, slow.then(r => r || net)]).catch(() => caches.match(e.request, { ignoreSearch: true })).then(r => r || Response.error()));
});
