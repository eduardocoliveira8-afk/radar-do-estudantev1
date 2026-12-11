// Firebase Cloud Messaging Service Worker — Radar do Estudante
// Mantém compatibilidade com descoberta padrão FCM enquanto sw.js gerencia o ciclo PWA principal.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {
      notification: {
        title: 'Radar do Estudante',
        body: event.data ? event.data.text() : 'Nova atualização acadêmica.'
      }
    };
  }
  const notif = payload.notification || payload.data || {};
  const data = payload.data || {};
  const title = String(notif.title || 'Radar do Estudante').slice(0, 120);
  const body = String(notif.body || 'Confira suas notas e prazos no Radar do Estudante.').slice(0, 320);
  const tab = String(data.tab || 'overview');
  const tag = String(data.tag || `radar-fcm-${tab}`);

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: './logo-radar.png',
      badge: './logo-radar.png',
      tag,
      renotify: true,
      vibrate: [140, 60, 140],
      data: { tab, source: 'fcm' }
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetTab = (event.notification.data && event.notification.data.tab) || 'overview';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'RADAR_OPEN_TAB', tab: targetTab });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./index.html');
      }
    })
  );
});
