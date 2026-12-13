// Service Worker — Radar do Estudante (App Local / PWA + Notificações)
// Mantém a interface disponível offline no celular/PC e nunca armazena chamadas de login/API.
const CACHE_NAME = 'radar-estudante-ifmg-pwa-v72';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './suap-oauth.js',
  './manifest.json',
  './logo-radar.png',
  './logo-radar.svg',
  './logo-radar-maskable.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).catch(() => {})
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Recebe notificações push via Firebase Cloud Messaging (FCM / Web Push) mesmo com o app fechado
self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { notification: { title: 'Radar do Estudante', body: event.data ? event.data.text() : 'Nova atualização acadêmica.' } };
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

// Ao tocar na notificação no celular, abre o app direto na aba correspondente (Boletim ou Moodle)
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
        return self.clients.openWindow('./index.html?tab=' + encodeURIComponent(targetTab));
      }
    })
  );
});

// Suporte a Periodic Background Sync no Chrome Android quando o PWA está instalado
self.addEventListener('periodicsync', event => {
  if (event.tag === 'radar-check-updates') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
        clientList.forEach(client => client.postMessage({ type: 'RADAR_BG_CHECK' }));
      })
    );
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // Nunca intercepta requisições externas, login, APIs do SUAP/AVA ou relay
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/relay/') ||
    url.pathname.startsWith('/__ping') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.endsWith('/suap-retorno.html') ||
    url.pathname.endsWith('/firebase-applet-config.json') ||
    url.pathname.endsWith('/firebase-messaging-sw.js') ||
    /suap\.ifmg\.edu\.br|ava\.betim\.ifmg\.edu\.br/i.test(url.hostname)
  ) {
    return;
  }

  // Network-first para a aplicação local/online sempre pegar atualizações, caindo para cache offline
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then(hit => {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        })
      )
  );
});
