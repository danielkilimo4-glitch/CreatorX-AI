const CACHE = 'creatorx-__VERSION__'
const FILES = __FILES__
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('creatorx-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  const engine = url.pathname.includes('/ffmpeg/') || url.pathname.includes('/@ffmpeg/core@')
  if (e.request.method !== 'GET' || (url.origin !== location.origin && !engine)) return
  // The video engine is large: keep it after first use, across app updates.
  if (engine) {
    e.respondWith(caches.open('ffmpeg-0.13.0').then(async c => {
      const hit = await c.match(e.request, { ignoreVary: true })
      if (hit) return hit
      const res = await fetch(e.request)
      if (res.ok) await c.put(e.request, res.clone())
      return res
    }))
    return
  }
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./', { ignoreVary: true })))
    return
  }
  e.respondWith(caches.match(e.request, { ignoreVary: true }).then(hit => hit || fetch(e.request)))
})
