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
  me = Object.assign({}, me, { user, name: user });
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
    if (name === 'call_people') return Promise.resolve({ data: Object.keys(S.peers).map((peer) => ({ peer, who: S.peers[peer] })) });
    if (name !== 'call_enter') return realRpc(name, a);
    Object.keys(S.peers).forEach((k) => { if (S.peers[k] === me.user) delete S.peers[k]; });
    if (a.p_on !== false) S.peers[a.p_peer] = me.user;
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
  await E(`document.body.innerHTML = ''; window.server = { peers: {}, group: ${JSON.stringify(R.group)} };
    for (let i = 0; i < ${people.length}; i++) { const f = document.createElement('iframe'); f.allow = 'camera;microphone;autoplay'; f.style.cssText = 'width:360px;height:640px'; f.src = '/index.html'; document.body.appendChild(f); } 1`);
  for (let i = 0; i < people.length; i++) await page.waitFor(`!!(frames[${i}].document && frames[${i}].document.querySelector('#app.on'))`, 'copy ' + i + ' of the app', 60000);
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
    }
    { // Only the speaker
      const people = ['teacher', 'ali', 'noor', 'zed'];
      const R = await room(page, mock.appUrl, people, { rules: { type: 'class', speak: 'stage' } });
      for (const u of ['ali', 'noor', 'zed', 'teacher']) await R.join(u);
      await R.lines(each(people, (u) => (u === 'teacher' ? 'ali noor zed' : 'teacher')));
      assert.deepStrictEqual(await R.hear(), each(people, (u) => (u === 'teacher' ? '' : 'teacher')));
      step('while only the speaker speaks: one line each, and all hear the teacher');
      await R.on('ali', 'toggleRoomMic(); 1');
      assert.strictEqual((await R.look('ali')).mic, false);
      assert.strictEqual(await R.on('ali', '__toasts.pop()'), 'المتحدث فقط يتكلم الآن. ارفع يدك.');
      step('the others cannot open the microphone, and are told why');
      await R.set({ speakers: ['ali'] });
      assert.strictEqual((await R.look('ali')).mic, false, 'nobody opens it for them');
      await R.on('ali', 'toggleRoomMic(); 1');
      await R.on('teacher', 'toggleRoomMic(); 1');
      await sleep(1200);
      assert.deepStrictEqual(await R.hear(), { teacher: 'ali', ali: '', noor: 'teacher', zed: 'teacher' });
      step('who has the floor is heard by all, through the phone of the teacher');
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
      step('taken out of the group: out of the call');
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
