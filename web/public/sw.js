const version = 'kb-SHELL_VERSION'
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      await cache.addAll(SHELL_FILES)
      if (!self.registration.active) await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('kb-') && key !== version) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    url.origin !== location.origin ||
    url.pathname.startsWith('/api/') ||
    event.request.method !== 'GET'
  )
    return
  if (url.pathname.endsWith('-small.jpg')) {
    event.respondWith(caches.match(url.pathname).then((hit) => hit || fetch(event.request)))
    return
  }
  event.respondWith(
    fetch(event.request).catch(async () => (await caches.match(url.pathname)) || Response.error()),
  )
})
self.addEventListener('push', (event) =>
  event.waitUntil(
    self.registration.showNotification('Wicket! · Krikbuzz Live', {
      body: event.data.json().text,
      icon: '/icon-192.png',
      tag: 'wicket',
    }),
  ),
)
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(clients.openWindow('/#/match/demo'))
})

self.addEventListener('message', (event) => {
  if (event.data === 'activate') event.waitUntil(self.skipWaiting())
})
