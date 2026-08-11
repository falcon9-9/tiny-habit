/** 离线缓存：cache-first for same-origin，安装时预缓存核心资源 */
const VERSION = 'th-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(['.', 'manifest.webmanifest'])),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))),
    ),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== location.origin) return
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok && e.request.method === 'GET') {
            const clone = res.clone()
            caches.open(VERSION).then((c) => c.put(e.request, clone))
          }
          return res
        }),
    ),
  )
})
