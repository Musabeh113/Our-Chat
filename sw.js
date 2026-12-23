/* Our chat Service Worker — the files stored on the phone + Push Notifications */
var CACHE_NAME = 'ourchat-shell-2026-12-23-v121';
/* The app writes here what the alerts need: the language, the muted chats, and the last ring */
var PREFS_CACHE = 'ourchat-prefs';
/* The app's own files. This one stays from one version to the next: a file that did not change is not downloaded again */
var FILES_CACHE = 'ourchat-files';
var PAGE_ASSETS = ['./manifest.json', './icons/icon-192.png'];
/* The next three are written by tools/bump.sh. The mark in ?v= is made from the content of the file (tools/marks.js) */
var APP_VER = '2026-12-23-v116';
var FILES = [
  './index.html?v=28f4fbad3a98',
  './css/app.css?v=633d4ba31d23',
  './js/core.js?v=74fae6c14fa6',
  './js/app.js?v=1ce1d85e250e',
  './js/chat.js?v=2c6e1c4cecfa',
  './js/unsent.js?v=60b38f22b64d',
  './js/timer.js?v=e99569524f81',
  './js/family.js?v=675614dd6bce',
  './js/groups.js?v=de227d901d5b',
  './js/calls.js?v=94c94f8236f3',
  './js/i18n.js?v=c2872f78febd',
  './js/stories.js?v=55272c278381',
  './js/backup.js?v=ae900d93df82',
  './js/speed.js?v=fc8698974767',
  './js/wallpaper.js?v=4e3ffde6d47f',
  './js/qrart.js?v=6cc0a2c3f8a9',
  './js/prayer.js?v=640adf0836bb',
  './js/block.js?v=aafbac87be18',
  './js/e2e.js?v=652aae3ecd15',
  './js/security.js?v=c387ebc39788',
  './js/poll.js?v=e98c0ec45716',
  './js/checklist.js?v=9f681954db93',
  './js/viewonce.js?v=1e85617a78bb',
  './js/board.js?v=112d945b9d5b',
  './js/roomtools.js?v=8d40664907e0',
  './js/groupmap.js?v=f2762b380e3d',
  './secretary.js?v=30ec48d8b0cf',
  './theme.js?v=6eebe7b9a16b',
  './games.js?v=ea5eb5f43e5d',
  './js/shapes.js?v=ca4b690af772',
  './js/chess-engine.js?v=c9a3d419cb3d',
  './js/vendor/qrcode.js?v=18ae399f8118'
];
/* Only for phones that use the app in that language */
var LANG_FILES = [
  './js/i18n-en.js?v=128c269d1258',
  './js/i18n-am.js?v=9c64b199024a'
];
var MARK = /^\?v=([0-9a-f]{12})$/;

function full(u) { return new URL(u, self.location).href; }
function pathOf(u) { return u.split('?')[0]; }

/* Is this really the content the mark was made from? */
function isRight(res, url) {
  if (!res || res.status !== 200) return Promise.resolve(false);
  return res.clone().arrayBuffer().then(function(buf) {
    return crypto.subtle.digest('SHA-256', buf);
  }).then(function(sum) {
    var hex = '', mark = MARK.exec(new URL(url).search)[1];
    new Uint8Array(sum).forEach(function(b) { hex += (b < 16 ? '0' : '') + b.toString(16); });
    return hex.slice(0, mark.length) === mark;
  });
}
function keep(url, res) {
  var copy = res.clone();
  return caches.open(FILES_CACHE).then(function(cache) { return cache.put(url, copy); }).catch(function() {}).then(function() { return res; });
}
/* Right after an update the server may still answer with the old file for a moment. That answer is used, but never kept:
   it would stay on the phone under the new mark. The page and the install often want the same file together: one download. */
var onTheWay = {};
function download(url) {
  if (!onTheWay[url]) {
    onTheWay[url] = fetch(url).then(function(res) {
      return isRight(res, url).then(function(ok) {
        if (ok) return keep(url, res);
        return fetch(url, { cache: 'reload' }).then(function(again) {
          return isRight(again, url).then(function(ok2) { return ok2 ? keep(url, again) : again; });
        });
      });
    });
    var done = function() { delete onTheWay[url]; };
    onTheWay[url].then(done, done);
  }
  return onTheWay[url].then(function(res) { return res.clone(); });
}
function stored(url) {
  return caches.open(FILES_CACHE).then(function(cache) { return cache.match(url, { ignoreVary: true }); }).catch(function() {});
}

/* Bring what is missing from this version, and only that */
function storeFiles() {
  return caches.open(FILES_CACHE).then(function(cache) { return cache.keys(); }).then(function(keys) {
    var have = {}, langs = {};
    keys.forEach(function(k) { have[k.url] = 1; langs[pathOf(k.url)] = 1; });
    var want = FILES.map(full).concat(LANG_FILES.map(full).filter(function(u) { return langs[pathOf(u)]; }));
    return Promise.all(want.filter(function(u) { return !have[u]; }).map(download));
  });
}

/* If the connection breaks here, the version already on the phone stays whole, and the next opening goes on from where it stopped */
self.addEventListener('install', function(event) {
  self.skipWaiting();
  event.waitUntil(Promise.all([
    storeFiles(),
    caches.open(CACHE_NAME).then(function(cache) { return cache.addAll(PAGE_ASSETS).catch(function() {}); })
  ]));
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME && k !== PREFS_CACHE && k !== FILES_CACHE; }).map(function(k) { return caches.delete(k); })
      );
    }).then(function() {
      return caches.open(FILES_CACHE);
    }).then(function(cache) {
      var now = FILES.concat(LANG_FILES).map(full);
      return cache.keys().then(function(keys) {
        return Promise.all(keys.filter(function(k) { return now.indexOf(k.url) < 0; }).map(function(k) { return cache.delete(k); }));
      });
    }).then(function() {
      return self.clients.claim();
    }).then(function() {
      return self.clients.matchAll({ type: 'window' });
    }).then(function(list) {
      /* An open page that is older than this starts again (js/core.js) */
      list.forEach(function(c) { c.postMessage({ type: 'APP_VERSION', ver: APP_VER }); });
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

  /* A marked file never changes, so the copy on the phone is as good as a new one */
  if (MARK.test(url.search)) {
    event.respondWith(stored(url.href).then(function(hit) {
      return hit || download(url.href).catch(function() { return caches.match(req, { ignoreSearch: true }); });
    }));
    return;
  }

  /* The page itself comes from the network first, so installed home-screen apps always get the newest version when online */
  var answer = fetch(req, { cache: 'no-store' }).then(function(res) {
    if (res && res.status === 200) {
      var copy = res.clone();
      caches.open(CACHE_NAME).then(function(cache) { cache.put(req, copy); });
    }
    return res;
  });
  /* Each opening also brings back a stored file that went missing (the phone cleared it, or it could not be stored before) */
  if (req.mode === 'navigate') event.waitUntil(answer.then(storeFiles).catch(function() {}));
  event.respondWith(answer.catch(function() {
    /* No internet: the page that was stored together with these files, so the two always belong to one version */
    var home = req.mode === 'navigate' && (url.pathname === new URL('./', self.location).pathname || /\/index\.html$/.test(url.pathname));
    return (home ? stored(full(FILES[0])) : Promise.resolve()).then(function(hit) {
      return hit || caches.match(req, { ignoreSearch: true });
    });
  }));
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
