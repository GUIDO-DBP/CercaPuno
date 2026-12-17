const version = 'cerca-offline'
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) =>
        c.addAll(['/offline.html', '/marca.svg', '/identidad/B-firma.svg', '/icon-192.png', '/icon-512.png']),
      )
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('cerca-') && k !== version).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  ),
)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')))
    return
  }
  if (/^\/(assets|demo)\//.test(u.pathname) || /\.(svg|webp|png)$/.test(u.pathname))
    e.respondWith(
      caches.match(e.request).then(
        (hit) =>
          hit ||
          fetch(e.request).then((r) => {
            if (r.ok) {
              const copy = r.clone()
              caches.open(version).then((c) => c.put(e.request, copy))
            }
            return r
          }),
      ),
    )
})
