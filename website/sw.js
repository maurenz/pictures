/* Pictures · Service Worker: nur Mitteilungen (kein Zwischenspeichern von Inhalten) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { text: e.data ? e.data.text() : '' }; }
  const arbeit = [self.registration.showNotification(d.titel || 'Pictures', {
    body: d.text || '',
    icon: 'assets/icon-192.png',
    badge: 'assets/icon-192.png',
    tag: d.tag || undefined,
    data: { url: d.url || './' },
  })];
  // Zahl am App-Symbol
  if (typeof d.badge === 'number' && self.navigator && 'setAppBadge' in self.navigator) {
    arbeit.push(d.badge > 0 ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge());
  }
  e.waitUntil(Promise.all(arbeit).catch(() => {}));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(liste => {
    for (const c of liste) {
      if ('focus' in c) { if ('navigate' in c) c.navigate(ziel); return c.focus(); }
    }
    return self.clients.openWindow(ziel);
  }));
});
