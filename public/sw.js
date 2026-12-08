const CACHE = 'devpilot-shell-v3';
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/HG.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('devpilot-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch { payload = { title: 'DevPilot', body: event.data ? event.data.text() : 'You have a new update.' }; }
  const title = payload.title || 'DevPilot';
  const options = {
    body: payload.body || 'You have a new update.',
    icon: '/HG.png',
    badge: '/icon.svg',
    tag: payload.source_id ? `devpilot-${payload.source_type || 'update'}-${payload.source_id}` : 'devpilot-update',
    renotify: false,
    data: {
      url: typeof payload.url === 'string' && payload.url.startsWith('/') && !payload.url.startsWith('//') ? payload.url : '/',
      source_type: payload.source_type || 'system',
      source_id: payload.source_id || null,
      metadata: payload.metadata || {},
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/';
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        client.postMessage({
          type: 'DEVPILOT_OPEN_NOTIFICATION',
          source_type: data.source_type || 'system',
          source_id: data.source_id || null,
          metadata: data.metadata || {},
        });
        return;
      }
    }
    const target = new URL(url, self.location.origin);
    if (["task", "inbox", "project", "calendar"].includes(data.source_type)) {
      target.searchParams.set("notificationSource", data.source_type);
      if (data.source_id) target.searchParams.set("notificationId", data.source_id);
      if (typeof data.metadata?.date === "string") target.searchParams.set("notificationDate", data.metadata.date);
    }
    await self.clients.openWindow(target.href);
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put('/', copy));
      return response;
    }).catch(() => caches.match('/')));
    return;
  }
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
    if (response.ok) caches.open(CACHE).then((cache) => cache.put(event.request, response.clone()));
    return response;
  })));
});
