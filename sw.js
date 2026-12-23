/* Our chat Service Worker — Network-First for App Shell + Push Notifications */
var CACHE_NAME = 'ourchat-shell-2026-12-23-v119';
/* The app writes here what the alerts need: the language, the muted chats, and the last ring */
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

/* ---------- Alerts while the app is closed ----------
   The server says what happened and who did it (supabase/functions/notify). The words are made here, in this phone's language.
   What a message says is never in it. */
var IOS = /iPad|iPhone|iPod/.test(self.navigator.userAgent) || (self.navigator.platform === 'MacIntel' && self.navigator.maxTouchPoints > 1);
var RINGS = ['call', 'vcall', 'gcall', 'game', 'chal'];
var SAY = {
  ar: { msg: 'رسالة جديدة', two: 'رسالتان جديدتان', few: '{n} رسائل جديدة', many: '{n} رسالة جديدة', by: 'رسالة جديدة من {p}',
    call: '📞 مكالمة صوتية', vcall: '📹 مكالمة فيديو', gcall: '📞 مكالمة جماعية من {p}', ginv: 'أضافك {p} إلى المجموعة', game: '🎮 دعوة لعبة {g}', chal: '🎮 قبل تحديك في {g}',
    test: 'التنبيهات تعمل ✓', testb: 'هكذا يصلك تنبيه المكالمات والرسائل.', other: 'لديك إشعار جديد' },
  en: { msg: 'New message', many: '{n} new messages', by: 'New message from {p}',
    call: '📞 Voice call', vcall: '📹 Video call', gcall: '📞 Group call from {p}', ginv: '{p} added you to the group', game: '🎮 {g} game invite', chal: '🎮 Accepted your challenge in {g}',
    test: 'Notifications are on ✓', testb: 'This is how calls and messages will reach you.', other: 'You have a new notification' },
  am: { msg: 'አዲስ መልዕክት', many: '{n} አዲስ መልዕክቶች', by: 'አዲስ መልዕክት ከ{p}',
    call: '📞 የድምጽ ጥሪ', vcall: '📹 የቪዲዮ ጥሪ', gcall: '📞 የቡድን ጥሪ ከ{p}', ginv: '{p} ወደ ቡድኑ ጨምሮዎታል', game: '🎮 የ{g} ጨዋታ ግብዣ', chal: '🎮 በ{g} ፈተናዎን ተቀብሏል',
    test: 'ማሳወቂያዎች በርተዋል ✓', testb: 'የጥሪና የመልዕክት ማሳወቂያ እንዲህ ይደርስዎታል።', other: 'አዲስ ማሳወቂያ አለዎት' }
};
var GAME_NAMES = {
  xo: ['إكس أو', 'Tic-tac-toe', 'ኤክስ ኦ'], uno: ['أونو', 'UNO', 'UNO'], snakes: ['السلم والثعبان', 'Snakes and ladders', 'እባብና መሰላል'],
  chess: ['الشطرنج', 'Chess', 'ቼዝ'], blockblast: ['بلوك بلاست', 'Block Blast', 'ብሎክ ብላስት'], memory: ['الذاكرة', 'Memory', 'ትውስታ'], numtrack: ['تتبّع الأرقام', 'Follow the Numbers', 'ቁጥሮችን ተከተል']
};
/* What the app wrote down for us: the language, and the chats muted on this phone */
function readPrefs() {
  return caches.open(PREFS_CACHE).then(function(c) { return c.match('./__prefs/mutes'); })
    .then(function(r) { return r ? r.json() : null; }).catch(function() { return null; });
}
function isMutedPush(p, d) {
  if (!p || !p.mutes || typeof p.mutes !== 'object') return false;
  var ids = [];
  if (d.chat) ids.push(d.chat);
  if (d.group) ids.push('group_' + d.group);
  if (d.code && p.code) ids.push([String(p.code), String(d.code)].sort().join('_'));
  var now = Date.now();
  return ids.some(function(id) {
    var u = p.mutes[id];
    return u === 0 || (typeof u === 'number' && u > now);
  });
}
function pushTag(d) {
  if (d.k === 'msg') return 'chat-' + d.chat;
  if (d.k === 'call' || d.k === 'vcall') return 'call-' + d.code;
  if (d.k === 'game' || d.k === 'chal') return 'game-' + d.code;
  if (d.k === 'gcall' || d.k === 'ginv') return d.k + '-' + d.group;
  return 'ourchat-' + (d.k || 'notif');
}
function pushWords(d, lang, n) {
  var s = SAY[lang] || SAY.ar, from = d.from || 'Our chat', place = d.gname || from, i = lang === 'en' ? 1 : lang === 'am' ? 2 : 0;
  var num = function(v) { return i ? String(v) : String(v).replace(/\d/g, function(x) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+x); }); };
  var put = function(t) { return t.replace('{p}', function() { return from; }).replace('{g}', function() { return (GAME_NAMES[d.game] || GAME_NAMES.xo)[i]; }).replace('{n}', function() { return num(n); }); };
  if (d.k === 'msg') return [place, put(n === 1 ? (d.gname ? s.by : s.msg) : n === 2 && s.two ? s.two : n < 11 && s.few ? s.few : s.many)];
  if (d.k === 'gcall' || d.k === 'ginv') return [place, put(s[d.k])];
  if (d.k === 'test') return [s.test, s.testb];
  if (s[d.k] && RINGS.indexOf(d.k) >= 0) return [from, put(s[d.k])];
  return [d.title || from, d.note || d.body || s.other];
}
function showPush(d, prefs, windows, old) {
  var open = windows.some(function(c) { return c.visibilityState === 'visible'; }) && d.k !== 'test';
  /* The app is open in front of them and says it itself. An iPhone stops the alerts of an app that keeps one to itself,
     so there it is shown and taken away at once. */
  if (open && !IOS) return;
  var now = Date.now(), ring = RINGS.indexOf(d.k) >= 0, was = (old && old.data) || {}, w;
  if (ring && !open) keepRing(d, now);
  var told = !!was.local && now - was.at < 20000;     /* the app is still awake in the background and has just told them, with the words */
  if (told && !IOS) return;
  var n = d.k === 'msg' ? (told ? was.n : (was.n || 0) + 1) : 1, lang = SAY[prefs.lang] ? prefs.lang : 'ar', muted = isMutedPush(prefs, d);
  w = told ? [old.title, old.body] : pushWords(d, lang, n);
  var o = {
    body: w[1], tag: pushTag(d), icon: './icons/icon-192.png', badge: './icons/badge-96.png', lang: lang, dir: lang === 'ar' ? 'rtl' : 'ltr',
    timestamp: d.at || now, silent: muted || told || open,
    renotify: !muted && !told && !open && (ring || !(now - was.at < 10000)),     /* ten messages in a row do not buzz ten times */
    data: { k: d.k, chat: d.chat, group: d.group, code: d.code, n: n, at: now }
  };
  if (ring && !o.silent) { o.vibrate = [500, 250, 500, 250, 500]; o.requireInteraction = true; }
  return self.registration.showNotification(w[0], o).then(function() {
    if (open) return self.registration.getNotifications({ tag: o.tag }).then(function(l) { l.forEach(function(x) { x.close(); }); });
  });
}
/* The app reads this when it opens, and asks the caller to ring once more (answerMissedRing in calls.js) */
function keepRing(d, now) {
  var body = JSON.stringify({ k: d.k, code: d.code, group: d.group, gname: d.gname, from: d.from, at: now });
  return caches.open(PREFS_CACHE).then(function(c) { return c.put('./__prefs/ring', new Response(body, { headers: { 'Content-Type': 'application/json' } })); }).catch(function() {});
}
self.addEventListener('push', function(event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  event.waitUntil(Promise.all([
    readPrefs(),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }),
    self.registration.getNotifications({ tag: pushTag(d) })
  ]).then(function(r) { return showPush(d, r[0] || {}, r[1], r[2][0]); }));
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  var d = event.notification.data || {}, code = d.code || '', chat = d.chat || (d.group ? 'group_' + d.group : '');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if ('focus' in c) {
          c.postMessage(chat ? { type: 'OPEN_CHAT', chat: chat } : { type: 'OPEN_CALL', callerCode: code });
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(chat ? './?chat=' + encodeURIComponent(chat) : code ? './?call_from=' + encodeURIComponent(code) : './');
    })
  );
});
