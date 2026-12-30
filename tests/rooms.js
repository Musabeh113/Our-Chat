'use strict';
/* A group call between several real copies of the app, side by side in one browser: who has a line to whom, who hears whom, and how much of it
   goes through the server. The server's part of a call (its channel, call_enter, call_people, the row of the group) is played here. */
const assert = require('assert');
const { startMockServers } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Runs inside each copy, before it comes into the call */
function play(user) {
  /* eslint-disable no-undef */
  /* On a slow machine the app may still be starting here. It is not to take its own name and groups back in the middle of a call */
  Object.defineProperty(window, 'me', { value: Object.assign({}, me, { user, name: user }), writable: false });
  if (isGuestName(user)) { isGuestMode = true; guestSessionId = 'gst_' + user.slice(6); }
  loadGroups = () => Promise.resolve(true);
  roomSelfPeerId = '';
  window.__sent = 0;
  window.__toasts = [];
  const realToast = toast;
  toast = function (t) { window.__toasts.push(t); return realToast.apply(this, arguments); };
  let heard = [];
  let wire = null;
  const channel = {
    on(type, filter, fn) { heard.push([filter.event, fn]); return channel; },
    subscribe(fn) {
      wire = new BroadcastChannel('room');
      wire.onmessage = (e) => heard.forEach((h) => { if (h[0] === e.data.event) h[1]({ payload: e.data.payload }); });
      setTimeout(() => fn('SUBSCRIBED'), 50);
      return channel;
    },
    send(m) { window.__sent++; if (wire) wire.postMessage(JSON.parse(JSON.stringify({ event: m.event, payload: m.payload }))); return Promise.resolve('ok'); },
  };
  const realChannel = db.channel.bind(db);
  db.channel = (name, o) => { if (!String(name).startsWith('room_av_')) return realChannel(name, o); heard = []; if (wire) wire.close(); return channel; };
  const realRemove = db.removeChannel.bind(db);
  db.removeChannel = (c) => { if (c !== channel) return realRemove(c); if (wire) wire.close(); return Promise.resolve('ok'); };
  const S = top.server;
  const realRpc = db.rpc.bind(db);
  db.rpc = (name, a) => {
    if (name === 'call_people') return Promise.resolve({ data: Object.keys(S.peers).map((peer) => ({ peer, who: S.peers[peer], at: S.came[peer] })) });
    if (name !== 'call_enter') return realRpc(name, a);
    if (S.full && a.p_on !== false) return Promise.resolve({ error: { code: 'P0001', message: 'full' } });
    Object.keys(S.peers).forEach((k) => { if (S.peers[k] === me.user) delete S.peers[k]; });
    if (a.p_on !== false) { S.peers[a.p_peer] = me.user; S.came[a.p_peer] = S.came[a.p_peer] || new Date().toISOString(); }
    return Promise.resolve({ data: me.user });
  };
  window.__row = () => { myGroups = [JSON.parse(JSON.stringify(S.group))]; roomRules(); };
  window.__row();
}

/* The people it has a line to, and those whose sound came in and was played since the last look */
async function look() {
  const o = { lines: [], hears: [], mic: !roomMicMuted, sent: window.__sent };
  window.__e = window.__e || {};
  for (const id of Object.keys(roomPcs)) {
    const who = (window._roomPeerUserKeys[id] || id).replace(/^acc_/, '');
    let energy = 0;
    (await roomPcs[id].getStats()).forEach((s) => { if (s.type === 'inbound-rtp' && s.kind === 'audio') energy += s.totalAudioEnergy || 0; });
    const a = document.getElementById('grp-aud-' + id.replace(/[^a-zA-Z0-9_-]/g, '_'));
    if (roomPcs[id].connectionState === 'connected') o.lines.push(who);
    if (a && !a.muted && energy - (window.__e[id] || 0) > 1e-6) o.hears.push(who);
    window.__e[id] = energy;
  }
  o.lines.sort(); o.hears.sort();
  return JSON.stringify(o);
}

async function room(page, appUrl, people, group) {
  const E = (x) => page.evalJS(x);
  const on = (user, x) => E(`frames[${people.indexOf(user)}].eval(${JSON.stringify(x)})`);
  const R = { on, group: Object.assign({ id: 7, name: 'فصل خامس', code: 'GRP-1', owner: people[0], members: people, admins: [], rules: {}, speakers: [], muted: {} }, group) };
  await page.goto(appUrl + '/privacy.html');
  /* What the copies before these kept for the next start is of the people played there, and the app would start over (js/offline.js) */
  await E(`document.body.innerHTML = ''; localStorage.removeItem('ourchat_note'); window.server = { peers: {}, came: {}, group: ${JSON.stringify(R.group)} };
    for (let i = 0; i < ${people.length}; i++) { const f = document.createElement('iframe'); f.allow = 'camera;microphone;autoplay'; f.style.cssText = 'width:360px;height:640px'; f.src = '/index.html'; document.body.appendChild(f); } 1`);
  for (let i = 0; i < people.length; i++) await page.waitFor(`!!(frames[${i}].document && frames[${i}].document.querySelector('#app.on') && frames[${i}].eval("typeof db !== 'undefined' && db && me && typeof roomRules === 'function'"))`, 'copy ' + i + ' of the app', 60000);
  await sleep(500);
  for (const u of people) await on(u, `(${play})(${JSON.stringify(u)}); 1`);
  R.join = async (u) => { await on(u, 'if (!activeGrpId) openGroup(7); joinRoomCall(true); 1'); await sleep(120); };
  R.set = async (change) => { Object.assign(R.group, change); await E(`server.group = ${JSON.stringify(R.group)}; 1`); for (const u of people) await on(u, '__row(); 1'); };
  R.look = async (u) => JSON.parse(await on(u, `(${look})()`));
  /* what each of them hears within two seconds */
  R.hear = async () => { const o = {}; for (const u of people) await R.look(u); await sleep(2300); for (const u of people) o[u] = (await R.look(u)).hears.join(' '); return o; };
  R.lines = async (want) => {
    let have = {};
    for (const end = Date.now() + 15000; Date.now() < end; await sleep(200)) {
      have = {};
      for (const u of people) have[u] = (await R.look(u)).lines.join(' ');
      if (JSON.stringify(have) === JSON.stringify(want)) return;
    }
    assert.deepStrictEqual(have, want, 'the lines');
  };
  return R;
}
const each = (people, f) => Object.fromEntries(people.map((u) => [u, f(u)]));

async function main() {
  const mock = await startMockServers();
  const page = await launchMobilePage({ mockOrigin: mock.mockOrigin, mockWsOrigin: mock.mockWsOrigin });
  const step = (t) => console.log('  PASS ' + t);
  try {
    await page.goto(mock.appUrl + '/index.html');
    await page.waitFor("!!document.querySelector('#pg-welcome:not(.hidden)')", 'welcome');
    await sleep(300);
    await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
    await page.type('#i-lu', 'testuser');
    await page.type('#i-lp', 'TestPass1234');
    await page.click('#btnLogin');
    await page.waitFor("!!document.querySelector('#app.on')", 'app');

    { // Everybody may speak
      const people = ['ali', 'noor', 'omar'];
      const others = each(people, (u) => people.filter((x) => x !== u).join(' '));
      const R = await room(page, mock.appUrl, people);
      for (const u of people) await R.join(u);
      await R.lines(others);
      assert.deepStrictEqual(await R.hear(), others);
      step('three people hear each other');
      const before = (await R.look('noor')).sent;
      await R.on('noor', 'rtToggleHand(); 1');
      await sleep(500);
      for (const u of people) assert.strictEqual(await R.on(u, "document.querySelectorAll('.rt-hand-row').length"), 1, 'the hand of noor, seen by ' + u);
      assert.strictEqual((await R.look('noor')).sent, before);
      step('a raised hand goes from phone to phone, not through the server');
      await R.on('noor', 'toggleRoomMic(); 1');
      await sleep(1200);          // the last of the sound is still on its way
      assert.deepStrictEqual(await R.hear(), { ali: 'omar', noor: 'ali omar', omar: 'ali' });
      step('a closed microphone sends nothing');
      await R.on('noor', 'toggleRoomMic(); toggleRoomMic(); toggleRoomMic(); 1');
      await sleep(800);
      assert.deepStrictEqual(await R.hear(), others);
      step('closed and opened again at once: heard');
      await R.on('ali', 'wbToggle(); 1');
      await page.waitFor("frames[1].eval('wbOpen()')", 'the board has come');
      await R.on('noor', 'if (!wbIsActive()) wbToggle(); 1');
      await sleep(200);
      const may = (u) => R.on(u, `[...document.querySelectorAll('.wb-wrap button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()).filter((t) => /^(صورة|ممحاة|مسح الكل)$/.test(t)).join()`);
      assert.deepStrictEqual([await may('ali'), await may('noor')], ['صورة,ممحاة,مسح الكل', 'ممحاة']);
      for (const u of people) await R.on(u, 'wbClose(); 1');
      step('on the board only a manager is offered another page, or to wipe it: the phones of the others take that from nobody else');
      /* the line of ali to omar is dead, and still says that it is open */
      await R.on('omar', `(() => { const p = roomPcs[Object.keys(roomPcs).find((k) => k.startsWith('ali'))]; p._line.send = () => {}; Object.defineProperty(p, 'connectionState', { get: () => 'disconnected' }); })(); 1`);
      await R.on('omar', 'rtToggleHand(); 1');
      await sleep(500);
      assert.strictEqual(await R.on('ali', 'rtHands().map((h) => h.name).join()'), 'noor,omar');
      step('over a broken line nothing is lost: it goes through the server');
    }
    { // The board: what one puts there, as the others see it
      const people = ['ali', 'noor', 'omar'];
      const R = await room(page, mock.appUrl, people);
      for (const u of ['ali', 'noor']) await R.join(u);
      await R.lines({ ali: 'noor', noor: 'ali', omar: '' });
      const press = (u, t) => R.on(u, `[...document.querySelectorAll('.wb-wrap button')].find((b) => b.getClientRects().length && (b.textContent.trim() === '${t}' || b.getAttribute('aria-label') === '${t}')).click(); 1`);
      /* the page of a phone: is there a photo on it, and its stickers, each with the place of its middle */
      const seen = (u) => R.on(u, `(() => { const c = document.querySelector('.wb-bgcv'); if (!c) return ''; const photo = c.width && c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3];
        return [photo ? 'photo' : 'white', ...[...document.querySelectorAll('.wb-stk')].map((e) => (/majlis.1.(\\w+)/.exec(e.src) || ['', e.src.slice(0, 10)])[1] + ' ' + Math.round(parseFloat(e.style.left)) + ' ' + Math.round(parseFloat(e.style.top)))].join(', '); })()`);
      const same = async (who, want, what) => {
        const have = {};
        for (const end = Date.now() + 9000; Date.now() < end; await sleep(150)) {
          for (const u of who) have[u] = await seen(u);
          if (who.every((u) => have[u] === want)) return;
        }
        assert.deepStrictEqual(have, Object.fromEntries(who.map((u) => [u, want])), what);
      };
      const finger = (u, from, to) => R.on(u, `(() => { const c = document.querySelector('.wb-cv'), r = c.getBoundingClientRect(), go = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 5, clientX: r.left + r.width * x, clientY: r.top + r.height * y }));
        const a = ${JSON.stringify(from)}, b = ${JSON.stringify(to || from)}; go('pointerdown', ...a); if (a + '' !== b + '') for (let i = 1; i <= 5; i++) go('pointermove', a[0] + (b[0] - a[0]) * i / 5, a[1] + (b[1] - a[1]) * i / 5); go('pointerup', ...b); })(); 1`);
      await R.on('ali', 'wbToggle(); 1');
      await page.waitFor("frames[1].eval('wbIsActive()')", 'the board has come');
      await R.on('ali', `(() => {
        const c = document.createElement('canvas'), x = c.getContext('2d'), click = HTMLInputElement.prototype.click;
        c.width = 900; c.height = 700; for (let i = 0; i < 4000; i++) { x.fillStyle = 'hsl(' + i * 37 % 360 + ',70%,60%)'; x.fillRect(i * 173 % 900, i * 91 % 700, 30, 30); }
        HTMLInputElement.prototype.click = function () { HTMLInputElement.prototype.click = click; c.toBlob((b) => { const d = new DataTransfer(); d.items.add(new File([b], 'a.jpg', { type: 'image/jpeg' })); this.files = d.files; this.dispatchEvent(new Event('change')); }, 'image/jpeg', .9); };
      })(); 1`);
      await press('ali', 'صورة');
      await same(['ali', 'noor'], 'photo', 'the photo');
      step('a photo on the board reaches the others in the call');
      /* a sticker of the app, and one that only the phone of ali has */
      await R.on('ali', `(() => { const c = document.createElement('canvas'); c.width = c.height = 384; const x = c.getContext('2d'); x.fillStyle = '#e33'; x.arc(192, 192, 180, 0, 7); x.fill(); const pic = () => new Promise((ok) => c.toBlob(ok, 'image/webp'));
        const items = Addons.items; Addons.items = (slot) => slot === 'stickers' ? [{ addon: 'mine' }] : items(slot); Addons.open = () => Promise.resolve([{ id: 'one', pic, still: pic }]); })(); 1`);
      await press('ali', 'ملصق');
      await page.waitFor("frames[0].eval(\"document.querySelectorAll('.wb-one').length\") > 10", 'the shelf of stickers');
      await press('ali', '👋 هلا وغلا');
      await R.on('ali', "document.querySelectorAll('.wb-one')[1].click(); 1");
      await same(['ali', 'noor'], 'photo, hala 50 42, data:image 57 49', 'the two stickers');
      await press('noor', 'ملصق');
      await finger('noor', [0.36, 0.32], [0.26, 0.22]);
      await same(['ali', 'noor'], 'photo, data:image 57 49, hala 40 32', 'moved by noor, and on top now');
      step('a sticker lies where it was put, on every phone, and whoever may draw moves it');
      await R.join('omar');
      await same(['omar'], 'photo, data:image 57 49, hala 40 32', 'the board of omar');
      step('who comes later gets the photo and the stickers, also one that a single phone had');
      await finger('noor', [0.6, 0.55]);
      await press('noor', 'حذف الملصق');
      await same(people, 'photo, hala 40 32', 'taken away');
      await press('noor', 'تراجع');
      await same(people, 'photo, hala 40 32, data:image 57 49', 'and back');
      await press('noor', 'تراجع');
      await same(people, 'photo, data:image 57 49, hala 50 42', 'hala is where it was before noor moved it');
      step('a sticker is taken away and comes back, and a move is undone');
      await R.set({ rules: { tools: 'admins' } });
      await R.on('noor', "roomSend({ wb: 1, act: 'stk', id: 'x-1', m: 'image', k: 'majlis@1/dahk', x: 0.5, y: 0.5, w: 0.3, r: 0 }); roomSend({ wb: 1, act: 'mv', id: 'x-1', m: 'image', k: 'majlis@1/dahk', x: 0.5, y: 0.5, w: 0.3, r: 0 }); 1");
      await R.on('ali', "roomSend({ wb: 1, act: 'stk', id: 'x-2', m: 'image', k: 'https://example.com/a.png', x: 0.5, y: 0.5, w: 0.3, r: 0 }); 1");
      await sleep(700);
      await same(people, 'photo, data:image 57 49, hala 50 42', 'nothing new');
      step('nobody takes a sticker from who may not draw, or a picture from outside');
    }
    { // Only the speaker
      const people = ['teacher', 'ali', 'noor', 'zed'];
      const R = await room(page, mock.appUrl, people, { rules: { type: 'class', speak: 'stage' } });
      for (const u of ['ali', 'noor', 'zed', 'teacher']) await R.join(u);
      await R.lines(each(people, (u) => (u === 'teacher' ? 'ali noor zed' : 'teacher')));
      assert.deepStrictEqual(await R.hear(), each(people, (u) => (u === 'teacher' ? '' : 'teacher')));
      step('while only the speaker speaks: one line each, and all hear the teacher');
      const here = (u) => R.on(u, 'Object.keys(roomUsersHere()).sort().join()');
      assert.deepStrictEqual([await here('teacher'), await here('noor')], ['ali,noor,zed', 'ali,teacher,zed']);
      step('everybody knows who is in the call, also of those they have no line to');
      await R.on('ali', 'toggleRoomMic(); 1');
      assert.strictEqual((await R.look('ali')).mic, false);
      assert.strictEqual(await R.on('ali', '__toasts.pop()'), 'المتحدث فقط يتكلم الآن. ارفع يدك.');
      const mic = (u) => R.on(u, "document.getElementById('grpMicBtn').textContent.trim()");
      assert.deepStrictEqual([await mic('ali'), await mic('teacher')], ['مقفل', 'المايك']);
      step('the others cannot open the microphone, and are told why');
      await R.on('zed', 'rtToggleHand(); 1');
      await sleep(200);
      await R.on('noor', 'rtToggleHand(); 1');
      await sleep(400);
      assert.strictEqual(await R.on('teacher', 'rtHands().map((h) => h.user).join()'), 'zed,noor');
      await R.on('ali', "rtLowerHand(rtHands()[0].id); 1");
      await R.on('teacher', 'rtLowerHand(rtHands()[1].id); 1');
      await sleep(400);
      for (const u of ['teacher', 'noor', 'zed']) assert.strictEqual(await R.on(u, 'rtHands().map((h) => h.name).join()'), 'zed', 'the hands, seen by ' + u);
      step('hands in their order; the teacher lowers one, and a pupil cannot');
      await R.set({ speakers: ['ali'] });
      assert.strictEqual((await R.look('ali')).mic, false, 'nobody opens it for them');
      assert.deepStrictEqual([await mic('ali'), await mic('noor')], ['المايك مغلق', 'مقفل'], 'and it is not locked any more');
      await R.on('ali', 'toggleRoomMic(); 1');
      await R.on('teacher', 'toggleRoomMic(); 1');
      await sleep(1200);
      assert.deepStrictEqual(await R.hear(), { teacher: 'ali', ali: '', noor: 'teacher', zed: 'teacher' });
      step('who has the floor is heard by all, through the phone of the teacher');
      await R.on('teacher', "roomMixCtx.back = roomMixCtx.resume; roomMixCtx.resume = () => Promise.reject(new Error('interrupted')); roomMixCtx.suspend(); toggleRoomMic(); 1");
      await sleep(1200);
      assert.strictEqual((await R.hear()).noor, 'teacher', 'a phone call came to the phone of the teacher: the voice of the teacher still goes out');
      await R.on('teacher', 'roomMixCtx.resume = roomMixCtx.back; toggleRoomMic(); roomWake(); 1');
      await sleep(1200);
      assert.strictEqual((await R.hear()).noor, 'teacher');
      step('an interruption at the teacher does not silence the class');
      await R.set({ speakers: [] });
      await sleep(1200);
      assert.deepStrictEqual(await R.hear(), each(people, () => ''));
      await R.set({ rules: { speak: 'all' }, muted: { zed: null } });
      await R.lines(each(people, (u) => people.filter((x) => x !== u).sort().join(' ')));
      for (const u of ['ali', 'zed', 'teacher']) await R.on(u, 'if (roomMicMuted) toggleRoomMic(); 1');
      await sleep(1200);
      assert.deepStrictEqual(await R.hear(), { teacher: 'ali', ali: 'teacher', noor: 'ali teacher', zed: 'ali teacher' });
      step('everybody again, but for one who is silenced');
      await R.set({ members: ['teacher', 'noor', 'zed'] });
      await R.lines({ teacher: 'noor zed', ali: '', noor: 'teacher zed', zed: 'noor teacher' });
      await page.waitFor("frames[1].eval('!inRoomCall')", 'ali is out of the call');
      assert.deepStrictEqual([await here('teacher'), await here('noor')], ['noor,zed', 'teacher,zed']);
      step('taken out of the group: out of the call');
    }
    { // Two who manage. The voice of whoever has the floor stays with the one who came first
      const people = ['zoe', 'pia', 'ann'];
      const R = await room(page, mock.appUrl, people, { rules: { type: 'class', speak: 'stage' }, admins: ['ann'], speakers: ['pia'] });
      await R.join('zoe');
      await R.join('pia');
      await sleep(600);
      await R.join('ann');
      await R.lines({ zoe: 'ann pia', pia: 'ann zoe', ann: 'pia zoe' });
      await sleep(500);
      for (const u of people) assert.strictEqual(await R.on(u, 'roomWho(roomTops[0])'), 'zoe', 'who carries it, for ' + u);
      step('a second manager comes in: nothing changes for those who listen');
      await page.evalJS('server.full = true; 1');
      await R.on('pia', 'leaveRoomCall(); 1');
      await R.join('pia');
      await page.waitFor("frames[1].eval('!inRoomCall')", 'pia is out');
      assert.strictEqual(await R.on('pia', '__toasts.pop()'), 'المكالمة ممتلئة الآن. حاول بعد قليل.');
      step('a call that is full says so');
    }
    { // A guest without an account
      const people = ['teacher', 'Guest 1'];
      const R = await room(page, mock.appUrl, people, { rules: { type: 'class', speak: 'stage' }, guest_names: { 'Guest 1': 'أبو خالد' } });
      for (const u of people) await R.join(u);
      await R.lines({ teacher: 'guest_gst_1', 'Guest 1': 'teacher' });
      assert.strictEqual(await R.on('teacher', "document.querySelector('.grp-tile-name').innerText.replace(/\\s+/g, ' ').trim()"), 'أبو خالد ضيف');
      await R.on('Guest 1', 'rtToggleHand(); 1');
      await sleep(400);
      assert.strictEqual(await R.on('teacher', 'rtHands().map((h) => h.user).join()'), 'Guest 1', 'for the server and the phones he is Guest 1');
      await R.on('Guest 1', 'leaveRoomCall(); 1');
      await sleep(600);
      assert.strictEqual(await R.on('teacher', '__toasts.pop()'), 'أبو خالد (ضيف) خرج من المكالمة');
      step('a guest is seen by the name he wrote, and always as a guest');
    }
    const errors = page.getErrors();
    assert.strictEqual(errors.length, 0, errors.join('\n'));
    console.log('\ntests/rooms.js: good');
  } finally {
    await page.close();
    await mock.close();
  }
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
