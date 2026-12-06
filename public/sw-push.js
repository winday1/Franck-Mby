/* WeScore Background Push Notification Worker (imported by PWA Service Worker) */

self.addEventListener('push', function (event) {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch (e) {
    payload = {
      title: 'WeScore',
      body: event.data.text(),
    };
  }

  var title = payload.title || 'WeScore';
  var body = payload.body || 'Nouvelle alerte en direct sur WeScore';
  var icon = payload.icon || '/pwa-192x192.png';
  var badge = payload.badge || '/wescore-badge.png';
  var tag = payload.tag || 'wescore-' + Date.now();
  var data = payload.data || {};

  var options = {
    body: body,
    icon: icon,
    badge: badge,
    tag: tag,
    renotify: true,
    requireInteraction: payload.category === 'goals' || payload.category === 'chat',
    vibrate: payload.category === 'goals' ? [200, 80, 220, 80, 260] : [140, 60, 140],
    data: data,
    timestamp: payload.timestamp || Date.now(),
  };

  if (payload.image) {
    options.image = payload.image;
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = event.notification.data || {};

  var targetParams = new URLSearchParams();
  if (data.category) targetParams.set('notifCat', String(data.category));
  if (data.matchId) targetParams.set('matchId', String(data.matchId));
  if (data.targetTab) targetParams.set('tab', String(data.targetTab));
  if (data.playerName) targetParams.set('player', String(data.playerName));
  if (data.clubName) targetParams.set('club', String(data.clubName));
  if (data.senderId) targetParams.set('sender', String(data.senderId));

  var qs = targetParams.toString();
  var targetUrl = qs ? '/?' + qs : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'WESCORE_NOTIFICATION_CLICK',
            data: data,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
