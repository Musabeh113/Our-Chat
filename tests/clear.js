'use strict';
/* What people feel before anything else (issues #194 and #165):
   1. The app opens without waiting for what the first screen does not show.
   2. What is on the screen can be read, pressed, and told apart by a screen reader. */
const assert = require('assert');
const { startMockServers, CHAT_ID, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHAT = '#tgChatList .chat-item';
const LISTED = `document.getElementById("app").classList.contains("on") && !!document.querySelector(${JSON.stringify(CHAT)})`;

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

/* Runs in the page */
function tools() {
  const rgb = (s) => { const p = /rgba?\(([^)]+)\)/.exec(s)[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const under = (el) => {
    const list = [];
    for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3]) list.push(c); if (c[3] === 1) break; }
    return list.reverse().reduce((out, c) => over(c, out), [255, 255, 255, 1]);
  };
  window.T = {
    /* the contrast of the words of an element, or of its ::placeholder, with what is behind them */
    contrast(el, part) {
      const cs = getComputedStyle(el, part || null), c = rgb(cs.color), bg = under(el);
      c[3] *= parseFloat(cs.opacity);
      const a = lum(over(c, bg)), b = lum(bg);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    },
    /* the place where a finger still hits it: width and height */
    hit(el) {
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const on = (px, py) => { const h = document.elementFromPoint(px, py); return !!h && (h === el || el.contains(h)); };
      const go = (dx, dy) => { let n = 0; while (n < 200 && on(x + dx * (n + 0.5), y + dy * (n + 0.5))) n += 0.5; return n; };
      return [go(-1, 0) + go(1, 0), go(0, -1) + go(0, 1)];
    },
  };
  return 1;
}

async function typeSignIn(page) {
  await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden),#pg-login:not(.hidden)")', 'the sign-in page');
  if (await page.evalJS('!!document.querySelector("#pg-welcome:not(.hidden)")')) await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
  await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login visible');
  await page.type('#i-lu', 'testuser');
  await page.type('#i-lp', TEST_PASSWORD);
  await page.click('#btnLogin');
}

/* As on a phone that kept the sign-in and nothing else */
async function forget(page) {
  await page.evalJS(`(async function(){
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    localStorage.removeItem('ourchat_note'); return 1;
  })()`);
}

async function main() {
  const mock = await startMockServers();
  const S = mock.state;
  let page = null;
  try {
    page = await launchMobilePage({ mockOrigin: mock.mockOrigin, mockWsOrigin: mock.mockWsOrigin, initLang: 'ar' });
    const E = (x) => page.evalJS(x);
    const app = `${mock.appUrl}/index.html`;

    // ---------- opening ----------
    await step('the chats do not wait for the e-mail, and the account is asked for with the two steps', async () => {
      await page.goto(app);
      S.hold = { account_private: 4000, tfa_status: 700 };
      S.asked.length = 0;
      await typeSignIn(page);
      await page.waitFor(LISTED, 'the chats, while the e-mail is still on its way', 3500);
      assert.strictEqual(await E('me.email || ""'), '', 'the e-mail came too early for this test to say anything');
      const q = S.asked.filter((x) => x === 'tfa_status' || x === 'my_account' || x === 'groups');
      assert.deepStrictEqual(q.slice(0, 2).sort(), ['my_account', 'tfa_status'], q.join());
      assert.strictEqual(q.filter((x) => x === 'my_account').length, 1, 'the account was asked for once');
      await page.waitFor('document.getElementById("i-email").value === "testuser@example.com" || !!me.email', 'the e-mail, later', 6000);
      assert.strictEqual(await E('document.getElementById("i-email").value'), await E('me.email'));
      S.hold = {};
    });

    await step('the reader of square codes comes with its page, not with the app', async () => {
      const scripts = '[...document.scripts].filter(function(s){return /jsqr/i.test(s.src)}).length';
      assert.strictEqual(await E(scripts), 0, 'it was fetched when the app opened');
      await E('window.__got = []; window.__ls = loadScript; loadScript = function (u, ok) { __got.push(String(u[0])); setTimeout(function () { window.jsQR = function () {}; ok(); }, 60); }; 1');
      await E('openAddFriendModal("code"); 1');
      assert.strictEqual(await E('__got.length'), 0);
      await E('switchAddFriendMode("qr"); window.__ran = 0; loadJsQr(function () { __ran++; }); loadJsQr(function () { __ran++; }); 1');
      await page.waitFor('__ran === 2', 'both get it');
      assert.strictEqual(await E('__got.length'), 1, 'it is fetched once');
      await E('loadScript = __ls; closeAddFriendModal(); 1');
    });

    await step('two steps: nothing opens before the second password, and then the account is asked for again', async () => {
      await sleep(600);
      await forget(page);
      S.tfa = { on: true, ok: false };
      await page.goto(app);
      await page.waitFor('!!document.querySelector("#pg-tfa:not(.hidden)")', 'the second password');
      await sleep(500);
      assert.strictEqual(await E('!me && !document.getElementById("app").classList.contains("on")'), true, 'something of the account opened');
      await page.type('#i-tfa', 'another-password');
      await page.click('#btnTfa');
      await page.waitFor(LISTED, 'the chats');
      assert.strictEqual(await E('me.user'), 'testuser');
      S.tfa = { on: false, ok: true };
    });

    // ---------- what is seen, pressed and heard ----------
    await E(`(${tools})()`);

    await step('the faces: all in sight at every size of the screen and of the text, eight in a row at most', async () => {
      await page.click(`${CHAT}[data-chat="${CHAT_ID}"]`);
      await page.waitFor('!!document.querySelector("#activeChatBox:not(.hidden)") && !!document.querySelector("#msgs .mwrap")', 'the chat');
      for (const w of [320, 360, 390, 430]) {
        await page.setViewport(w, 640);
        for (const fs of ['n', 'l', 'xl']) {
          await E(`applyFontScale(${JSON.stringify(fs)}, true); hideEmoji(); 1`);
          await page.click('#emojiBtn');
          await page.waitFor('!document.getElementById("emojiPanel").classList.contains("hidden") && !!document.querySelector(".fp-side [data-tab]")', 'the faces');
          await page.click('.fp-side [data-tab="=all"]');
          await page.waitFor('!!document.querySelector(".fp-faces button")', 'all of them');
          const r = await E(`(function(){
            var p = document.getElementById('emojiPanel'), b = [...p.querySelectorAll('.fp-faces button')].map(function (x) { return x.getBoundingClientRect(); }), q = p.getBoundingClientRect();
            return { n: b.length, out: b.filter(function (x) { return x.left < q.left || x.right > q.right + 0.5 || x.left < 0 || x.right > innerWidth; }).length, wide: p.querySelector('.fp-page').scrollWidth - p.querySelector('.fp-page').clientWidth,
              row: b.filter(function (x) { return Math.abs(x.top - b[0].top) < 2; }).length, w: b[0].width, h: b[0].height, gap: Math.abs(b[0].left - b[1].left) - b[0].width };
          })()`);
          const at = `${w}px, text ${fs}: ${JSON.stringify(r)}`;
          assert.strictEqual(r.out, 0, `a face is cut off at ${at}`);
          assert.ok(r.wide <= 0, `it moves sideways at ${at}`);
          assert.ok(r.row <= 8 && r.row >= 5, `faces in a row at ${at}`);
          assert.ok(r.w >= 38 && r.h >= 43.5 && Math.abs(r.gap) < 1, `too small for a finger at ${at}`);
        }
      }
      await E('hideEmoji(); applyFontScale("n", true); 1');
      await page.setViewport(360, 640);
    });

    await step('words and signs that were too pale', async () => {
      const looks = ['', 'night', 'sunset', 'garden', 'candy', 'coffee', 'winter', 'sakura', 'desert', 'ocean', 'neon', 'gamer', 'lanterns', 'galaxy', 'blackgold', 'flash', 'meadow', 'sky', 'basic'];
      for (const look of looks) {
        const r = await E(`(function(){
          var d = document.documentElement; if (${JSON.stringify(look)}) d.setAttribute('data-look', ${JSON.stringify(look)}); else d.removeAttribute('data-look');
          var x = document.createElement('div'); x.innerHTML = '<button class="m-icon-btn pinned">x</button>'; document.body.appendChild(x);
          var o = { hint: T.contrast(document.getElementById('i-msg'), '::placeholder'), pin: T.contrast(x.firstChild) }; x.remove(); return o;
        })()`);
        assert.ok(r.hint >= 4, `the hint in the message box, look ${look || 'original'}: ${r.hint.toFixed(2)}`);
        assert.ok(r.pin >= 3, `the pin, look ${look || 'original'}: ${r.pin.toFixed(2)}`);
      }
      await E('document.documentElement.removeAttribute("data-look"); 1');
      const dots = await E('T.contrast(document.querySelector("#msgs .dots-btn"))');
      assert.ok(dots >= 3, `the three dots beside a message: ${dots.toFixed(2)}`);
      await E('closeChat(); 1');
    });

    await step('the name of the day does not stay on top of a message that is being read', async () => {
      const day = 86400e3, now = Date.now();
      const old = S.messages.splice(0);
      let id = 5000;
      for (const ago of [9, 1, 0]) for (let i = 0; i < 14; i++) S.messages.push({ id: id++, chat_id: CHAT_ID, from_user: i % 2 ? 'testuser' : 'frienduser', text: 'رسالة ' + i, msg_type: 'text', delivered: true, reactions: {}, created_at: new Date(now - ago * day - 1800e3 + i * 60000).toISOString() });
      await E('openChat("FAM-PEER01"); 1');
      await page.waitFor('document.querySelectorAll("#msgs .mwrap").length >= 40', 'the messages');
      const days = () => E(`[...document.querySelectorAll('#msgs .day-sep')].map(function (d) { var r = d.getBoundingClientRect(), n = d.nextElementSibling.getBoundingClientRect(); return { over: n.top < r.bottom - 1, seen: +getComputedStyle(d).opacity }; })`);
      await sleep(500);
      let d = await days();
      assert.strictEqual(d.length, 3);
      assert.ok(d.every((x) => !(x.over && x.seen > 0.01)), 'at the end, right after it opened: ' + JSON.stringify(d));
      await E('var sc = document.getElementById("msgsScroll"); sc.scrollTop -= 120; 1');
      await sleep(350);
      d = await days();
      assert.deepStrictEqual(d.map((x) => x.over && x.seen > 0.9), [false, false, true], 'while they move, the day that is being looked at, and no other: ' + JSON.stringify(d));
      await sleep(1700);
      d = await days();
      assert.ok(d.every((x) => !(x.over && x.seen > 0.01)), 'they stand still: ' + JSON.stringify(d));
      await E('sc.scrollTop = 0; 1');
      await sleep(1900);
      d = await days();
      assert.ok(d.every((x) => !x.over && x.seen === 1), 'each in its own place: ' + JSON.stringify(d));
      await E('closeChat(); 1');
      S.messages.splice(0, S.messages.length, ...old);
    });

    await step('a win against a friend in the numbers game is counted, once', async () => {
      await page.waitFor('typeof startFriendNumTrackGame === "function" && typeof recordStoreGameWin === "function"', 'the games');
      const round = (mine, theirs) => E(`(function(){
        ntMode = 'friend'; ntFriendCode = 'FAM-PEER01'; ntDecided = false; ntMyDone = ntOppDone = true; ntMyOut = ntOppOut = false; ntMyTime = ${mine}; ntOppTime = ${theirs};
        ntDecideIfDone(); ntDecideIfDone(); return 1; })()`);
      const wins = () => S.asked.filter((x) => x === 'record_game_win').length;
      const before = wins();
      await round(12.5, 14); await sleep(300);
      assert.strictEqual(wins() - before, 1, 'won');
      await round(15, 14); await round(14, 14); await sleep(300);
      assert.strictEqual(wins() - before, 1, 'lost, and nobody won');
      assert.ok(await E(`gameWinsHTML([{ game: 'numtrack', wins: 3 }], true).indexOf('تتبّع الأرقام') > 0`), 'it is in the list of wins');
      await E('ntMode = "solo"; 1');
    });

    await step('small buttons are easy to hit', async () => {
      await page.waitFor(`!!document.querySelector('.sc-chip')`, 'the shortcuts');
      const at = async (sel) => { const h = await E(`T.hit(document.querySelector(${JSON.stringify(sel)}))`); assert.ok(h[0] >= 43 && h[1] >= 43, `${sel}: ${h.join('×')}`); };
      for (const sel of ['#topStarsBtn', '#top-my-av-btn', '.sc-chip']) await at(sel);
      await E('toggleMyProfile(true, "code"); 1');
      await page.waitFor('document.getElementById("myProfileModal").classList.contains("on")', 'the profile');
      await sleep(500);
      await at('#winsToggle');
      await E('mpTab("settings"); 1');
      await sleep(200);
      await at('#soundToggle');
    });

    await step('each part of the profile opens at its beginning', async () => {
      for (const from of ['look', 'code', 'settings', 'security', 'account']) {
        for (const to of ['look', 'code', 'settings', 'security', 'account']) {
          if (from === to) continue;
          await page.click(`#myProfileModal .mp-tab[data-tab="${from}"]`);
          await E('(function(){ var c = document.querySelector("#myProfileModal .modal-card"); c.scrollTop = c.scrollHeight; })(); 1');
          await page.click(`#myProfileModal .mp-tab[data-tab="${to}"]`);
          const hidden = await E(`(function(){ var b = document.getElementById('myProfileModal'), p = b.querySelector('.mp-pane:not(.hidden)').getBoundingClientRect(); return b.querySelector('.mp-tabs').getBoundingClientRect().bottom - p.top; })()`);
          assert.ok(hidden < 2, `from ${from} to ${to}: ${Math.round(hidden)}px of it are hidden above`);
        }
      }
    });

    await step('what a screen reader is told', async () => {
      const looks = await E(`[...document.querySelectorAll('#looksRow .look-card')].map(function (b) { return [b.getAttribute('aria-label'), b.getAttribute('aria-pressed'), b.textContent.trim()]; })`);
      assert.ok(looks.length > 5 && looks.every((x) => x[0] === null && x[2]), 'a theme says its name and its price');
      assert.strictEqual(looks.filter((x) => x[1] === 'true').length, 1, 'one theme is on');
      assert.strictEqual(await E(`document.querySelectorAll('#wallRow .wall-card[aria-pressed="true"]').length`), 1, 'one wallpaper is on');
      await E('toggleMyProfile(false); 1');
      assert.strictEqual(await E('document.getElementById("topStarsBtn").hasAttribute("aria-label")'), false, 'the stars say how many');
      assert.strictEqual(await E(`document.querySelectorAll('.sc-chip[role]').length`), 0, 'a shortcut is a button');
      await E('openCreateGrpModal("perm"); 1');
      await page.waitFor('document.getElementById("createGrpModal").classList.contains("on")', 'a new group');
      await page.type('#i-gname', 'العائلة');
      await page.click('#btnCreateGrp');
      await page.waitFor('myGroups.some(function (g) { return g.name === "العائلة"; })', 'the group');
      await sleep(400);
      await E('hideModal("grpMembersModal"); switchTab("rooms"); 1');
      await page.waitFor('!!document.querySelector("#roomsList .room-card")', 'its card');
      assert.strictEqual(await E(`document.querySelectorAll('#roomsList [role="button"] button').length`), 0, 'no button inside a button');
      assert.strictEqual(await E(`(function(){ var c = document.querySelector('#roomsList .room-card'); return document.getElementById(c.getAttribute('aria-labelledby')).textContent.trim(); })()`), 'العائلة');
      const pin = `document.querySelector('#roomsList .m-icon-btn[aria-pressed]').getAttribute('aria-pressed')`;
      assert.strictEqual(await E(pin), 'false');
      await page.click('#roomsList .m-icon-btn[aria-pressed]');
      assert.strictEqual(await E(pin), 'true', 'it says that the group is pinned');
      assert.deepStrictEqual(await E(`['ic-temp-url', 'gm-temp-url'].map(function (id) { var l = document.getElementById(document.getElementById(id).getAttribute('aria-labelledby')); return !!l && l.textContent.trim().length > 3; })`), [true, true], 'the two links have a name');
    });

    assert.deepStrictEqual(page.getErrors(), [], 'errors in the console');
  } finally {
    if (page) await page.close();
    await mock.close();
  }
  console.log('clear.js: all passed');
}

main().catch((err) => { console.error(err.stack || err); process.exit(1); });
