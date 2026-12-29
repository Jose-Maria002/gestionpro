// Service worker de GestiónPro: permite instalarla como app y abrirla sin conexión.
// Al publicar una versión nueva de index.html, sube el número de VERSION.
const VERSION = 'gestionpro-v23';
const BASE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('gestionpro-v') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// «Compartir → GestiónPro» (Android): guarda lo compartido y abre la app para enviarlo a la bandeja
async function recibeCompartido(req) {
  try {
    const fd = await req.formData(), c = await caches.open('gp-compartir');
    for (const k of await c.keys()) await c.delete(k);
    const fs = fd.getAll('files').filter(f => f && f.size), lista = [];
    for (let i = 0; i < fs.length; i++) {
      await c.put('./_compartido/' + i, new Response(fs[i], { headers: { 'Content-Type': fs[i].type || 'application/octet-stream' } }));
      lista.push({ i, nombre: fs[i].name || ('archivo_' + (i + 1)), tipo: fs[i].type || '', bytes: fs[i].size });
    }
    const txt = [fd.get('title'), fd.get('text'), fd.get('url')].filter(Boolean).join(' ').trim();
    await c.put('./_compartido/lista', new Response(JSON.stringify({ lista, txt, t: Date.now() }), { headers: { 'Content-Type': 'application/json' } }));
  } catch (err) {}
  return Response.redirect('./?compartir=1', 303);
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'POST' && url.origin === location.origin && /\/compartir\/?$/.test(url.pathname)) { e.respondWith(recibeCompartido(req)); return; }
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Google, librerías: siempre por la red
  if (req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname)) {
    // La app: primero la red (para recibir mejoras); sin conexión, la copia guardada
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put('index.html', c)); return r; })
      .catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(m => m || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(req, c)); }
    return r;
  })));
});
