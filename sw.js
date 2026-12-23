/* Our chat Service Worker — Network-First for App Shell + Push Notifications */
var CACHE_NAME = 'ourchat-shell-2026-12-23-v119';
/* قائمة الكتم: البرنامج يكتبها هنا عشان نطلع تنبيه المحادثة المكتومة بدون صوت */
var PREFS_CACHE = 'ourchat-prefs';
var CORE_ASSETS = ['./', './index.html', './manifest.json', './secretary.js', './theme.js', './games.js', './css/app.css', './js/core.js', './js/app.js', './js/chat.js', './js/unsent.js', './js/timer.js', './js/family.js', './js/groups.js', './js/calls.js', './js/i18n.js', './js/stories.js', './js/backup.js', './js/speed.js', './js/wallpaper.js', './js/qrart.js', './js/vendor/qrcode.js', './js/chess-engine.js', './js/prayer.js', './js/block.js', './js/e2e.js', './js/security.js', './js/poll.js', './js/checklist.js', './js/board.js', './js/roomtools.js', './js/groupmap.js', './js/shapes.js', './icons/icon-192.png'];

self.addEventListener('install', function(event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      /* The English and Amharic files are stored on their own, so if it fails the rest of the app still works offline */
      return cache.addAll(CORE_ASSETS).catch(function() {}).then(function() {
        return cache.add('./js/i18n-en.js').catch(function() {}).then(function() {
          return cache.add('./js/i18n-am.js').catch(function() {});
        });
      });
    })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME && k !== PREFS_CACHE; }).map(function(k) { return caches.delete(k); })
      );
    }).then(function() {
      return self.clients.claim();
    })
  );
});

self.addEventListener('message', function(event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', function(event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* Network-first so installed home-screen apps always get the newest version when online */
  event.respondWith(
    fetch(req, { cache: 'no-store' }).then(function(res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function(cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function() {
      return caches.match(req, { ignoreSearch: true });
    })
  );
});

function readMutes() {
  return caches.open(PREFS_CACHE).then(function(c) { return c.match('./__prefs/mutes'); })
    .then(function(r) { return r ? r.json() : null; }).catch(function() { return null; });
}
function isMutedPush(p, data) {
  if (!p || !p.mutes || typeof p.mutes !== 'object') return false;
  var ids = [];
  if (data.group) ids.push('group_' + data.group);
  var caller = String(data.callerCode || data.caller_code || '');
  if (caller && p.code) ids.push([String(p.code), caller].sort().join('_'));
  var now = Date.now();
  return ids.some(function(id) {
    var u = p.mutes[id];
    return u === 0 || (typeof u === 'number' && u > now);
  });
}

self.addEventListener('push', function(event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {}
  var title = data.title || 'Our chat';
  var body = data.body || 'لديك إشعار جديد';
  event.waitUntil(
    readMutes().then(function(p) {
      var muted = isMutedPush(p, data);
      /* المكتوم: نطلع التنبيه بس بدون صوت ولا هزاز */
      return self.registration.showNotification(title, {
        body: body,
        tag: muted ? 'ourchat-muted' : (data.tag || 'ourchat-notif'),
        renotify: !muted,
        silent: muted,
        icon: './icons/icon-192.png',
        badge: './icons/badge-96.png',
        data: data
      });
    })
  );
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  var d = event.notification.data || {};
  if (!d.caller_code && d.callerCode) d.caller_code = d.callerCode;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if ('focus' in c) {
          c.focus();
          if (d.caller_code) c.postMessage({ type: 'OPEN_CALL', callerCode: d.caller_code });
          return;
        }
      }
      if (self.clients.openWindow) {
        var target = d.caller_code ? ('./?call_from=' + encodeURIComponent(d.caller_code)) : './';
        return self.clients.openWindow(target);
      }
    })
  );
});
