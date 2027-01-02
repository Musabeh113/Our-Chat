/* Our chat Service Worker — the files stored on the phone + Push Notifications */
var CACHE_NAME = 'ourchat-shell-2027-01-02-v210';
/* The app writes here what the alerts need: the language, the muted chats, and the last ring */
var PREFS_CACHE = 'ourchat-prefs';
/* The app's own files. This one stays from one version to the next: a file that did not change is not downloaded again */
var FILES_CACHE = 'ourchat-files';
/* Photos of friends. Every new photo gets a new address, so the copy on the phone is good for as long as it is asked for.
   Signing out wipes them (js/offline.js) */
var FACES_CACHE = 'ourchat-faces';
/* What the phone's own share menu sent us, until the app takes it out (takeShared) */
var SHARED_CACHE = 'ourchat-shared';
/* What someone added from the store (add-ons and sticker packs) stays from one version to the next too */
var ADDED = /^ourchat-(addons|packs)-/;
/* Packs whose pictures were taken away. Written by tools/remove-addon.js, here and in js/addons.js */
var GONE = [];
var FACE = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/chat-media\/(custom-)?avatars\/[^?#]+$/;
var PAGE_ASSETS = ['./manifest.json', './icons/icon-192.png'];
/* The next three are written by tools/bump.sh. The mark in ?v= is made from the content of the file (tools/marks.js) */
var APP_VER = '2027-01-02-v205';
var FILES = [
  './index.html?v=c51a5814f6f7',
  './css/app.css?v=4e783f5ad7a6',
  './js/core.js?v=9ac453100c91',
  './js/app.js?v=45f5c1556314',
  './js/addons.js?v=7b356d9bdbb6',
  './js/ratings.js?v=61934b2b0635',
  './js/chat.js?v=18b846de0cfb',
  './js/unsent.js?v=c0f387ab402f',
  './js/offline.js?v=2c83f47fc98f',
  './js/kept.js?v=f7a0d94aba55',
  './js/reads.js?v=640de54fb6d7',
  './js/timer.js?v=2d59d07b5eb0',
  './js/family.js?v=d38587740946',
  './js/groups.js?v=11a5370f448c',
  './js/group-rules.js?v=3a0a1c140d2f',
  './js/group-make.js?v=14c258d4bca8',
  './js/group-door.js?v=398652660a75',
  './js/group-people.js?v=20060ce046e3',
  './js/group-quiet.js?v=c5ccbeb177c2',
  './js/calls.js?v=d4d7ae2c47c3',
  './js/callaudio.js?v=9cf46c042fbb',
  './js/threeway.js?v=1584046a25fd',
  './js/joinbell.js?v=54c1fe7100c9',
  './js/calllog.js?v=1b26a4dcbcf6',
  './js/i18n.js?v=74f0acd38a3a',
  './js/stories.js?v=af50d2dc9546',
  './js/backup.js?v=bd7737eae6f9',
  './js/speed.js?v=93e8c295094d',
  './js/wallpaper.js?v=f9ff0ada993c',
  './js/qrart.js?v=9dd9ce9a7484',
  './js/block.js?v=84ada532a13f',
  './js/e2e.js?v=911c03410735',
  './js/security.js?v=132071ab4443',
  './js/poll.js?v=341a066853ca',
  './js/checklist.js?v=0aca98578fd0',
  './js/viewonce.js?v=03d825ae9f69',
  './js/board.js?v=4d29ccea90a4',
  './js/roomtools.js?v=f1de8091fbbb',
  './js/groupmap.js?v=a0ee33c116c3',
  './js/extras.js?v=69f7a5ed3e56',
  './js/shared.js?v=7e548a762b2d',
  './js/vendor/supabase.js?v=2e557c6c1caa',
  './secretary.js?v=bef2ee75aa52',
  './theme.js?v=5ae89a6e4386',
  './games.js?v=31fa81a152fe',
  './js/shapes.js?v=7adb51454ab1',
  './js/chess-engine.js?v=7a9893ddb33d',
  './js/vendor/qrcode.js?v=18ae399f8118',
  './addons/catalog.json?v=7442d929d91a',
  './js/find.js?v=8a89e1c23589',
  './js/phone.js?v=5e78ed2c705e',
  './js/friendmap.js?v=fe8d03e229ce',
  './js/media.js?v=58ca930c17b1',
  './js/posts.js?v=e99fe7e54f06',
  './js/ambient.js?v=b699534d274e',
  './js/screentime.js?v=0cc03c0ef82f',
  './js/appemoji.js?v=bda60758152a',
  './js/faces.js?v=f28a7c150e40'
];
/* Only for phones that use the app in that language */
var LANG_FILES = [
  './js/i18n-en.js?v=7ff352117b98',
  './js/i18n-am.js?v=8e5de1714d36'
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
        keys.filter(function(k) { return [CACHE_NAME, PREFS_CACHE, FILES_CACHE, FACES_CACHE, SHARED_CACHE].indexOf(k) < 0 && !ADDED.test(k); }).map(function(k) { return caches.delete(k); })
      );
    }).then(function() {
      return caches.open(FILES_CACHE);
    }).then(function(cache) {
      var now = FILES.concat(LANG_FILES).map(full);
      return cache.keys().then(function(keys) {
        return Promise.all(keys.filter(function(k) { return now.indexOf(k.url) < 0; }).map(function(k) { return cache.delete(k); }));
      });
    }).then(dropPictures).then(function() {
      return self.clients.claim();
    }).then(function() {
      return self.clients.matchAll({ type: 'window' });
    }).then(function(list) {
      /* An open page that is older than this starts again (js/core.js) */
      list.forEach(function(c) { c.postMessage({ type: 'APP_VERSION', ver: APP_VER }); });
    })
  );
});

function dropPictures() {
  if (!GONE.length) return;
  return caches.open('ourchat-packs-v1').then(function(cache) {
    return cache.keys().then(function(keys) {
      return Promise.all(keys.filter(function(k) { return GONE.some(function(p) { return k.url.indexOf('/addons/packs/' + p + '/') > 0; }); }).map(function(k) { return cache.delete(k); }));
    });
  }).catch(function() {});
}

self.addEventListener('message', function(event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  /* The language this phone uses (keepFile in js/core.js) */
  if (event.data && event.data.type === 'KEEP' && LANG_FILES.map(full).indexOf(event.data.url) >= 0) {
    event.waitUntil(stored(event.data.url).then(function(hit) { return hit || download(event.data.url); }).catch(function() {}));
  }
});

function face(req) {
  return caches.open(FACES_CACHE).then(function(cache) {
    return cache.match(req.url).then(function(hit) {
      return hit || fetch(req.url, { mode: 'cors', credentials: 'omit' }).then(function(res) {
        if (res.status === 200) {
          cache.put(req.url, res.clone()).then(function() { return cache.keys(); }).then(function(keys) {
            return Promise.all(keys.slice(0, Math.max(0, keys.length - 300)).map(function(k) { return cache.delete(k); }));
          }).catch(function() {});
        }
        return res;
      });
    });
  }).catch(function() { return fetch(req); });
}
/* Add-ons and stickers (js/addons.js). The version is in the address, so such a file never changes. The code of an add-on is put on the
   phone by the app, which checks it first. A sticker is kept once it was seen, the last 300 that were seen: one seen again goes to the end
   of the list (once in the life of this worker), so the ones in use stay, and the oldest unused go first. */
var ADDON = /\/addons\/(packs\/)?[^\/]+\/[\d.]+\/[^\/]+$/;
var stickerSeen = {};
function stayFor(event, p) { try { event.waitUntil(p); } catch (e) {} }     // the writing goes on either way
function addon(req, sticker, event) {
  return caches.open(sticker ? 'ourchat-packs-v1' : 'ourchat-addons-v1').then(function(cache) {
    return cache.match(req.url).then(function(hit) {
      if (hit) {
        if (sticker && !stickerSeen[req.url]) {
          stickerSeen[req.url] = 1;
          stayFor(event, cache.put(req.url, hit.clone()).catch(function() {}));     // copied before it is given back
        }
        return hit;
      }
      return fetch(req).then(function(res) {
        if (sticker && res.status === 200) {
          stayFor(event, cache.put(req.url, res.clone()).then(function() { return cache.keys(); }).then(function(keys) {
            return Promise.all(keys.slice(0, Math.max(0, keys.length - 300)).map(function(k) { return cache.delete(k); }));
          }).catch(function() {}));
        }
        return res;
      });
    });
  }).catch(function() { return fetch(req); });
}
function tellNoNet(event) {
  try {
    var id = event.resultingClientId;
    if (id) event.waitUntil(self.clients.get(id).then(function(c) { if (c) c.postMessage({ type: 'NO_NET' }); }));
  } catch (e) {}
}
self.addEventListener('fetch', function(event) {
  var req = event.request;
  if (req.method === 'POST' && req.url === full('./share')) { event.respondWith(takeShared(req)); return; }
  if (req.method !== 'GET') return;
  if (FACE.test(req.url)) { event.respondWith(face(req)); return; }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var added = ADDON.exec(url.pathname);
  if (added) { event.respondWith(addon(req, !!added[1], event)); return; }

  /* A marked file never changes, so the copy on the phone is as good as a new one */
  if (MARK.test(url.search)) {
    event.respondWith(stored(url.href).then(function(hit) {
      return hit || download(url.href).catch(function() { return caches.match(req, { ignoreSearch: true }); });
    }));
    return;
  }

  /* The page itself comes from the network first, so installed home-screen apps always get the newest version when online */
  var answered = false, page = req.mode === 'navigate';
  var answer = fetch(req, { cache: 'no-store' }).then(function(res) {
    answered = true;
    if (res && res.status === 200) {
      var copy = res.clone();
      caches.open(CACHE_NAME).then(function(cache) { cache.put(req, copy); });
    }
    return res;
  });
  /* Each opening also brings back a stored file that went missing (the phone cleared it, or it could not be stored before) */
  if (page) event.waitUntil(answer.then(storeFiles).catch(function() {}));
  var fromPhone = function() { return caches.match(req, { ignoreSearch: true }); };
  if (!page || !(url.pathname === new URL('./', self.location).pathname || /\/index\.html$/.test(url.pathname))) {
    event.respondWith(answer.catch(fromPhone));
    return;
  }
  /* If it does not come quickly, the page that was stored together with these files, so the two always belong to one version. A newer
     version then comes by itself (js/core.js). If there is no answer, or none in four seconds, the page is told, so it does not wait
     for the server as well (js/offline.js). */
  var own = stored(full(FILES[0])), told = false;
  var tell = function() { if (!told) { told = true; tellNoNet(event); } };
  setTimeout(function() { if (!answered) tell(); }, 4000);
  event.respondWith(Promise.race([
    answer.catch(function() {
      return own.then(function(hit) { return hit || fromPhone(); }).then(function(hit) { tell(); return hit; });
    }),
    new Promise(function(ok) {
      setTimeout(function() { own.then(function(hit) { if (hit && !answered) ok(hit); }); }, 700);
    })
  ]));
});

/* ---------- From the phone's own share menu ----------
   A photo, a file, words or a link, from the gallery or from another app (share_target in manifest.json). It is put in a box on this
   phone, and the app asks who gets it (js/shared.js). Nothing leaves the phone here. */
function takeShared(req) {
  return req.formData().then(function(form) {
    var files = form.getAll('files').filter(function(f) { return f.size; }), text = String(form.get('text') || ''), url = String(form.get('url') || '');
    if (url && text.indexOf(url) < 0) text = text ? text + '\n' + url : url;
    if (!text && !files.length) text = String(form.get('title') || '');
    if (!text.trim() && !files.length) throw new Error('nothing came');
    return caches.delete(SHARED_CACHE).then(function() { return caches.open(SHARED_CACHE); }).then(function(box) {
      return Promise.all(files.map(function(f, i) { return box.put('./__shared/' + i, new Response(f)); })).then(function() {
        var note = { at: Date.now(), text: text, files: files.map(function(f) { return { name: f.name, type: f.type }; }) };
        return box.put('./__shared/note', new Response(JSON.stringify(note)));     // last: with it the box is complete
      });
    });
  }).then(function() { return 1; }, function() {
    return caches.delete(SHARED_CACHE).then(function() { return 0; }, function() { return 0; });     // the phone is full, or the other app took it back
  }).then(function(ok) {
    return askOpenApp(ok).then(function(stays) {
      return stays ? new Response(null, { status: 204 }) : Response.redirect(full('./?shared=' + ok), 303);
    });
  });
}
/* Android brings the app to the front and would start it again, which ends a call and closes what is open. If the app says in time that
   it is there, it hears back that it may take the box, and the phone gets an empty answer (204), which leaves the page as it is.
   On a computer the menu opens a new window, which must not stay empty, so there the app always starts. */
function askOpenApp(ok) {
  if (!/Android/.test(self.navigator.userAgent)) return Promise.resolve(false);
  return new Promise(function(done) {
    var over = false;
    function end(stays) { over = true; done(stays); }
    setTimeout(function() { if (!over) end(false); }, 2000);
    self.clients.matchAll({ type: 'window' }).then(function(list) {
      var left = list.length;
      if (over) return;
      if (!left) return end(false);
      list.forEach(function(c) {
        var line = new MessageChannel();
        line.port1.onmessage = function(e) {
          if (over) return;
          if (e.data) { line.port1.postMessage(1); end(true); } else if (!--left) end(false);
        };
        c.postMessage({ type: 'SHARED', ok: ok }, [line.port2]);
      });
    }).catch(function() { if (!over) end(false); });
  });
}

/* ---------- Alerts while the app is closed ----------
   The server says what happened and who did it (supabase/functions/notify). The words are made here, in this phone's language.
   What a message says is never in it. */
var IOS = /iPad|iPhone|iPod/.test(self.navigator.userAgent) || (self.navigator.platform === 'MacIntel' && self.navigator.maxTouchPoints > 1);
var RINGS = ['call', 'vcall', 'gcall', 'game', 'chal'];
var SAY = {
  ar: { msg: 'رسالة جديدة', two: 'رسالتان جديدتان', few: '{n} رسائل جديدة', many: '{n} رسالة جديدة', by: 'رسالة جديدة من {p}', men: '{p} أشار إليك',
    call: '📞 مكالمة صوتية', vcall: '📹 مكالمة فيديو', gcall: '📞 مكالمة جماعية من {p}', ginv: 'أضافك {p} إلى المجموعة', game: '🎮 دعوة لعبة {g}', chal: '🎮 قبل تحديك في {g}',
    test: 'التنبيهات تعمل ✓', testb: 'هكذا يصلك تنبيه المكالمات والرسائل.', other: 'لديك إشعار جديد', done: 'تم على جهازك الآخر ✓', rep: '🚩 بلاغ جديد', reps: '🚩 {n} بلاغات تنتظر المراجعة',
    fask: 'يريد إضافتك. افتح لتقبل أو ترفض', gjoin: '🔔 دخل {p} المكالمة' },
  en: { msg: 'New message', many: '{n} new messages', by: 'New message from {p}', men: '{p} mentioned you',
    call: '📞 Voice call', vcall: '📹 Video call', gcall: '📞 Group call from {p}', ginv: '{p} added you to the group', game: '🎮 {g} game invite', chal: '🎮 Accepted your challenge in {g}',
    test: 'Notifications are on ✓', testb: 'This is how calls and messages will reach you.', other: 'You have a new notification', done: 'Done on your other device ✓', rep: '🚩 New report', reps: '🚩 {n} reports waiting for review',
    fask: 'Wants to add you. Open to accept or decline', gjoin: '🔔 {p} joined the call' },
  am: { msg: 'አዲስ መልዕክት', many: '{n} አዲስ መልዕክቶች', by: 'አዲስ መልዕክት ከ{p}', men: '{p} ጠቅሶዎታል',
    call: '📞 የድምጽ ጥሪ', vcall: '📹 የቪዲዮ ጥሪ', gcall: '📞 የቡድን ጥሪ ከ{p}', ginv: '{p} ወደ ቡድኑ ጨምሮዎታል', game: '🎮 የ{g} ጨዋታ ግብዣ', chal: '🎮 በ{g} ፈተናዎን ተቀብሏል',
    test: 'ማሳወቂያዎች በርተዋል ✓', testb: 'የጥሪና የመልዕክት ማሳወቂያ እንዲህ ይደርስዎታል።', other: 'አዲስ ማሳወቂያ አለዎት', done: 'በሌላው መሣሪያዎ ላይ ተከናውኗል ✓', rep: '🚩 አዲስ ሪፖርት', reps: '🚩 {n} ሪፖርቶች ግምገማ ይጠብቃሉ',
    fask: 'ሊጨምርዎ ይፈልጋል። ለመቀበል ወይም ላለመቀበል ይክፈቱ', gjoin: '🔔 {p} ጥሪውን ተቀላቀለ' }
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
  if (d.k === 'gcall' || d.k === 'ginv' || d.k === 'gjoin') return d.k + '-' + d.group;
  return 'ourchat-' + (d.k || 'notif');
}
function pushWords(d, lang, n) {
  var s = SAY[lang] || SAY.ar, from = d.from || 'Our chat', place = d.gname || from, i = lang === 'en' ? 1 : lang === 'am' ? 2 : 0;
  var num = function(v) { return i ? String(v) : String(v).replace(/\d/g, function(x) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+x); }); };
  var put = function(t) { return t.replace('{p}', function() { return from; }).replace('{g}', function() { return (GAME_NAMES[d.game] || GAME_NAMES.xo)[i]; }).replace('{n}', function() { return num(n); }); };
  if (d.k === 'msg' && d.men) return [place, put(s.men)];
  if (d.k === 'msg') return [place, put(n === 1 ? (d.gname ? s.by : s.msg) : n === 2 && s.two ? s.two : n < 11 && s.few ? s.few : s.many)];
  if (d.k === 'gcall' || d.k === 'ginv' || d.k === 'gjoin') return [place, put(s[d.k] || s.other)];
  if (d.k === 'test') return [s.test, s.testb];
  if (d.k === 'rep') { n = Number(d.n) || 1; return ['Our chat', put(n > 1 ? s.reps : s.rep)]; }     /* to an admin: a report came (js/admin.js) */
  if (d.k === 'fask') return [from, s.fask];     /* somebody who has this person's phone number asks to add them (js/family.js) */
  if (s[d.k] && RINGS.indexOf(d.k) >= 0) return [from, put(s[d.k])];
  return [d.title || from, d.note || d.body || s.other];
}
function showPush(d, prefs, windows, old) {
  var open = windows.some(function(c) { return c.visibilityState === 'visible'; }) && d.k !== 'test';
  /* The app is open in front of them and says it itself. An iPhone stops the alerts of an app that keeps one to itself,
     so there it is shown and taken away at once. */
  if (open && !IOS) return;
  var now = Date.now(), ring = RINGS.indexOf(d.k) >= 0, was = (old && old.data) || {}, w;
  if (was.done) was = {};
  if (ring && !open) keepRing(d, now);
  var told = !!was.local && now - was.at < 20000;     /* the app is still awake in the background and has just told them, with the words */
  if (told && !IOS) return;
  var n = d.k === 'msg' ? (told ? was.n : (was.n || 0) + 1) : 1, lang = SAY[prefs.lang] ? prefs.lang : 'ar', muted = !d.men && isMutedPush(prefs, d);     /* someone who was mentioned is told even in a muted group */
  w = told ? [old.title, old.body] : pushWords(d, lang, n);
  var o = {
    body: w[1], tag: pushTag(d), icon: './icons/icon-192.png', badge: './icons/badge-96.png', lang: lang, dir: lang === 'ar' ? 'rtl' : 'ltr',
    timestamp: d.at || now, silent: muted || told || open,
    renotify: !muted && !told && !open && (ring || !(now - was.at < 10000)),     /* ten messages in a row do not buzz ten times */
    data: { k: d.k, chat: d.chat, group: d.group, code: d.code, n: n, at: now, sent: d.at }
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
/* Read or answered on another device, while the app is closed here: its alert leaves. After every push the browser wants to see an alert of
   ours, or it puts up one of its own («this site was updated in the background»). So if none would be left, the last one says for a
   moment, without a sound, that it is done with, and then it goes. */
function clearPush(d) {
  var tags = (Array.isArray(d.tags) ? d.tags : []).map(String), reg = self.registration;
  return Promise.all([readPrefs(), self.clients.matchAll({ type: 'window', includeUncontrolled: true }), reg.getNotifications(), dropRing(tags)]).then(function(r) {
    var ours = r[2], gone = ours.filter(function(n) { return tags.indexOf(n.tag) >= 0 && !(n.data && n.data.sent > d.at); });     /* not one that is newer than this */
    var free = ours.length > gone.length || r[1].some(function(c) { return c.visibilityState === 'visible'; });
    var last = free ? null : gone.shift(), lang = r[0] && SAY[r[0].lang] ? r[0].lang : 'ar', tag = last ? last.tag : 'ourchat-done';
    gone.forEach(function(n) { n.close(); });
    if (free) return;
    return reg.showNotification(last ? last.title : 'Our chat', {
      body: SAY[lang].done, tag: tag, silent: true, icon: './icons/icon-192.png', badge: './icons/badge-96.png', lang: lang, dir: lang === 'ar' ? 'rtl' : 'ltr',
      data: Object.assign({}, last && last.data, { done: 1 })
    }).then(function() {
      setTimeout(function() {     /* not waited for: the push has to end while it stands */
        reg.getNotifications({ tag: tag }).then(function(l) { l.forEach(function(n) { if (n.data && n.data.done) n.close(); }); });
      }, 1500);
    });
  });
}
/* A ring that was answered elsewhere is not asked for again when the app opens (keepRing) */
function dropRing(tags) {
  return caches.open(PREFS_CACHE).then(function(c) {
    return c.match('./__prefs/ring').then(function(r) { return r ? r.json() : null; }).then(function(r) { if (r && tags.indexOf(pushTag(r)) >= 0) return c.delete('./__prefs/ring'); });
  }).catch(function() {});
}
self.addEventListener('push', function(event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  if (d.k === 'clear') { event.waitUntil(clearPush(d)); return; }
  if (d.k === 'gjoin') {
    event.waitUntil(caches.open(PREFS_CACHE).then(function(c) { return c.match('./__prefs/joinbell'); }).then(function(r) { return r ? r.text() : ''; })
      .catch(function() { return ''; }).then(function(v) {
        if (v !== '0') return Promise.all([readPrefs(), self.clients.matchAll({ type: 'window', includeUncontrolled: true }), self.registration.getNotifications({ tag: pushTag(d) })])
          .then(function(r) { return showPush(d, r[0] || {}, r[1], r[2][0]); });
        /* the bell is off here (js/joinbell.js): the browser wants an alert after each push, so one shows without a sound and goes */
        return self.registration.showNotification('Our chat', { tag: pushTag(d), silent: true }).then(function() {
          return self.registration.getNotifications({ tag: pushTag(d) }).then(function(l) { l.forEach(function(x) { x.close(); }); });
        });
      }));
    return;
  }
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
          c.postMessage(d.k === 'rep' ? { type: 'OPEN_ADMIN' } : d.k === 'fask' ? { type: 'OPEN_ASKS' } : chat ? { type: 'OPEN_CHAT', chat: chat } : { type: 'OPEN_CALL', callerCode: code });
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(d.k === 'rep' ? './?admin=reports' : chat ? './?chat=' + encodeURIComponent(chat) : code ? './?call_from=' + encodeURIComponent(code) : './');
    })
  );
});
