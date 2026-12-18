/* InversiónIA 2026 - Fase 113 */
const VERSION = '113';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', event => {
  if (
    event.data?.type === 'INVERSIONIA_F113_VERSION' &&
    event.ports?.[0]
  ) {
    event.ports[0].postMessage({ version: VERSION });
  }
});

self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data?.json() || {};
  } catch (_) {}

  const title = typeof data.title === 'string'
    ? data.title.slice(0, 75)
    : 'InversiónIA · Aviso';

  const body = typeof data.body === 'string'
    ? data.body.slice(0, 200)
    : 'Nueva notificación de InversiónIA.';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: typeof data.tag === 'string'
        ? data.tag.slice(0, 60)
        : 'inversionia-push'
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const ventana of ventanas) {
      if ('focus' in ventana) {
        await ventana.focus();
        return;
      }
    }

    if (self.clients.openWindow) {
      await self.clients.openWindow('./');
    }
  })());
});

