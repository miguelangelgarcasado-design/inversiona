/* InversiónIA 2026 - Fase 112.
   Servicio para notificaciones locales.
   No envía alertas bursátiles automáticas. */

self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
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
