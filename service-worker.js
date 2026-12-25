'use strict';
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch (_) { data = { body: event.data ? event.data.text() : 'You have a new message.' }; }
  const title = String(data.title || 'Z Star Trader').slice(0, 80);
  const options = {
    body: String(data.body || 'You have a new message from Admin.').slice(0, 180),
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: String(data.tag || 'zstar-message').slice(0, 64),
    renotify: true,
    data: { url: '/?openChat=1' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL('/?openChat=1', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        try { await client.navigate(target); } catch (_) {}
        try { await client.focus(); } catch (_) {}
        try { client.postMessage({ type: 'OPEN_SUPPORT_CHAT' }); } catch (_) {}
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
