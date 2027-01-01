'use strict';
/* End-to-end test for every add-on in addons/catalog.json:
   1. Install each add-on from the store, one by one.
   2. Open it from its real place in the app and verify it works.
   3. Cut the internet (CDP offline + mock server offline), reload the app, and verify it still opens.
   4. Remove it from the store and verify nothing remains: no button/UI, no files in
      ourchat-addons-v1 cache, and no data in ourchat_ax_<id> (IndexedDB or localStorage). */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { startMockServers, CHAT_ID, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const ROOT = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    console.log(`  PASS ${name} (${Date.now() - t}ms)`);
  } catch (err) {
    console.error(`  FAIL ${name} (${Date.now() - t}ms): ${err.message}`);
    throw err;
  }
}

async function signIn(page, appUrl) {
  await page.goto(`${appUrl}/index.html`);
  await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden)")', 'welcome visible');
  await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
  await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login visible');
  await page.type('#i-lu', 'testuser');
  await page.type('#i-lp', TEST_PASSWORD);
  await page.click('#btnLogin');
  await page.waitFor(
    'document.getElementById("app").classList.contains("on") && !!window.me',
    'app opened'
  );
  await page.waitFor(
    `!!document.querySelector('#tgChatList .chat-item[data-chat="${CHAT_ID}"]')`,
    'friend chat item visible'
  );
  await page.waitFor(
    'typeof window.openGamesModal === "function" && typeof window.renderStoreAddons === "function"',
    'store scripts loaded'
  );
  await page.waitFor(
    `(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.getRegistration();
      return !!(reg && reg.active && navigator.serviceWorker.controller);
    })()`,
    'service worker active and controlling',
    25000
  );
  await page.waitFor('!!localStorage.getItem("ourchat_note")', 'offline note saved', 15000);
}

/* The store has three parts (games.js, theme.js): an add-on is in the one that storeTabFor names */
const TAB_BTN = { stickers: '#stTabStickers', look: '#stTabLook', games: '#stTabGames' };
const TAB_SEC = { stickers: '#storeStickersTab', look: '#storeLookTab', games: '#storeGamesSection' };
async function openAddonsStore(page, addon) {
  await page.evalJS('if (typeof hideEmoji === "function") hideEmoji(); 1');
  const inChat = await page.evalJS(
    'document.getElementById("app").classList.contains("in-chat") && !document.getElementById("activeChatBox").classList.contains("hidden")'
  );
  if (inChat) {
    await page.click('.chat-hdr button[onclick="onChatBack()"]');
    await page.waitFor('!document.getElementById("app").classList.contains("in-chat")', 'back to chats');
  }
  await page.click('#tab-games');
  await page.waitFor('document.getElementById("gamesModal")?.classList.contains("on")', 'store modal open');
  const tab = await page.evalJS(`storeTabFor(${JSON.stringify(addon)})`);
  await page.click(TAB_BTN[tab]);
  await page.waitFor(
    `!!document.querySelector("${TAB_SEC[tab]}:not(.hidden)") && document.querySelectorAll("${TAB_SEC[tab]} .store-ax-list .shop-perk-card").length > 0`,
    `store tab ${tab} rendered`
  );
}

async function closeStore(page) {
  const open = await page.evalJS('!!document.getElementById("gamesModal")?.classList.contains("on")');
  if (open) {
    await page.click('#gamesModal .x-btn');
    await page.waitFor('!document.getElementById("gamesModal").classList.contains("on")', 'store modal closed');
  }
}

async function openFriendChat(page) {
  const already = await page.evalJS(
    `document.getElementById("app").classList.contains("in-chat") && typeof activeChat !== "undefined" && activeChat === ${JSON.stringify(CHAT_ID)}`
  );
  if (already) return;
  await page.click(`#tgChatList .chat-item[data-chat="${CHAT_ID}"]`);
  await page.waitFor(
    '!!document.querySelector("#activeChatBox:not(.hidden)") && (document.getElementById("chat-title") || {}).textContent.includes("سارة")',
    'friend chat opened'
  );
}

async function closeFriendChat(page) {
  await page.evalJS('if (typeof hideEmoji === "function") hideEmoji(); 1');
  const inChat = await page.evalJS('document.getElementById("app").classList.contains("in-chat")');
  if (!inChat) return;
  await page.click('.chat-hdr button[onclick="onChatBack()"]');
  await page.waitFor('!document.getElementById("app").classList.contains("in-chat")', 'returned from chat');
}

async function installFromStore(page, addon) {
  await openAddonsStore(page, addon);
  const idQ = JSON.stringify(addon.id);
  const addSel = `#gamesModal .store-ax-list button[onclick*='addAddon("${addon.id}"']`;
  await page.click(addSel);
  await page.waitFor(
    `!!document.querySelector('#gamesModal .store-ax-list button[onclick*=\\'removeAddon("${addon.id}"\\']') && !!Addons.state().on[${idQ}]`,
    `addon ${addon.id} installed in store`
  );
  const cached = await page.evalJS(`(async () => {
    const c = await caches.open('ourchat-addons-v1');
    return (await c.keys()).map(k => k.url).filter(u => u.includes('/addons/' + ${idQ} + '/'));
  })()`);
  const expectedFiles = Object.keys(addon.integrityHash || {});
  for (const f of expectedFiles) {
    assert.ok(
      cached.some((u) => u.endsWith(`/addons/${addon.id}/${addon.version}/${f}`)),
      `${addon.id}: expected ${f} in ourchat-addons-v1 cache, got ${JSON.stringify(cached)}`
    );
  }
  await closeStore(page);
}

async function removeFromStore(page, addon) {
  await openAddonsStore(page, addon);
  const idQ = JSON.stringify(addon.id);
  await page.click(`#gamesModal .store-ax-list button[onclick*='removeAddon("${addon.id}"']`);
  await page.waitFor('!!document.querySelector("#dialogModal.on")', `confirm dialog for removing ${addon.id}`);
  await page.click('#dlgOk');
  await page.waitFor(
    `!document.querySelector("#dialogModal.on") && !!document.querySelector('#gamesModal .store-ax-list button[onclick*=\\'addAddon("${addon.id}"\\']') && !Addons.state().on[${idQ}]`,
    `addon ${addon.id} removed in store`
  );
  await closeStore(page);
}

async function goOfflineAndReload(page, mock) {
  await page.setOffline(true);
  mock.setOffline(true);
  await page.goto(`${mock.appUrl}/index.html`);
  await page.waitFor(
    'document.getElementById("app").classList.contains("on") && !!window.me && navigator.onLine === false',
    'app reopened offline',
    20000
  );
  await page.waitFor(
    'typeof window.Addons === "object" && typeof window.openGamesModal === "function"',
    'offline app scripts ready',
    15000
  );
}

async function goOnlineAndReload(page, mock) {
  mock.setOffline(false);
  await page.setOffline(false);
  await page.goto(`${mock.appUrl}/index.html`);
  await page.waitFor(
    'document.getElementById("app").classList.contains("on") && !!window.me && navigator.onLine === true && !isOffline()',
    'app reopened online',
    20000
  );
  await page.waitFor(
    'typeof window.openGamesModal === "function" && typeof window.renderStoreAddons === "function"',
    'online store scripts ready',
    15000
  );
}

async function inspectCleanup(page, addon) {
  const idQ = JSON.stringify(addon.id);

  // Check store has neither remove nor open button
  const storeState = await page.evalJS(`({
    on: !!Addons.state().on[${idQ}],
    live: Addons.live().includes(${idQ}),
    hasRemove: !!document.querySelector('#gamesModal .store-ax-list button[onclick*=\\'removeAddon("${addon.id}"\\']'),
    hasOpen: !!document.querySelector('#gamesModal .store-ax-list button[onclick*=\\'openAddon("${addon.id}"\\']')
  })`);
  assert.strictEqual(storeState.on, false, `${addon.id}: still marked on in Addons.state()`);
  assert.strictEqual(storeState.live, false, `${addon.id}: still in Addons.live()`);
  assert.strictEqual(storeState.hasRemove, false, `${addon.id}: remove button still in store`);
  assert.strictEqual(storeState.hasOpen, false, `${addon.id}: open button still in store`);

  // Check UI entry points based on catalog hooks/ui
  const hooks = addon.hooks || [];
  const ui = addon.ui || {};

  if (hooks.includes('profile')) {
    await page.click('#top-my-av-btn');
    await page.waitFor('document.getElementById("myProfileModal").classList.contains("on")', 'profile opened');
    await page.click('#myProfileModal .mp-tab[data-tab="settings"]');
    await sleep(150);
    const profState = await page.evalJS(`({
      sec: !!document.querySelector('#axProfile [data-addon=${idQ}]'),
      stripShown: !document.getElementById('topStrip').classList.contains('hidden') && document.getElementById('topStrip').dataset.by === ${idQ}
    })`);
    await page.click('#myProfileModal .x-btn');
    await page.waitFor('!document.getElementById("myProfileModal").classList.contains("on")', 'profile closed');
    assert.strictEqual(profState.sec, false, `${addon.id}: profile section still present after removal`);
    assert.strictEqual(profState.stripShown, false, `${addon.id}: top strip still visible after removal`);
  }

  if (ui.emoji) {
    await openFriendChat(page);
    await page.click('#emojiBtn');
    await page.waitFor('!document.getElementById("emojiPanel").classList.contains("hidden")', 'emoji panel opened');
    const emojiState = await page.evalJS(`({
      tab: !!document.querySelector('#emojiPanel [data-tab=${idQ}]'),
      host: !!document.querySelector('#emojiPanel [data-addon=${idQ}]'),
      axsBox: ${addon.id === 'mystickers' ? '!!document.getElementById("axsBox")' : 'false'},
      items: Addons.items('emoji').some(x => x.addon === ${idQ})
    })`);
    await page.evalJS('hideEmoji(); 1');
    await closeFriendChat(page);
    assert.strictEqual(emojiState.tab, false, `${addon.id}: emoji tab button still present after removal`);
    assert.strictEqual(emojiState.host, false, `${addon.id}: emoji panel host still present after removal`);
    assert.strictEqual(emojiState.axsBox, false, `${addon.id}: editor modal still in DOM after removal`);
    assert.strictEqual(emojiState.items, false, `${addon.id}: still returned by Addons.items("emoji")`);
  }

  if (ui['msg:menu']) {
    const menuItems = await page.evalJS(`({
      img: Addons.items('msg:menu', 'image').some(x => x.addon === ${idQ}),
      stk: Addons.items('msg:menu', 'sticker').some(x => x.addon === ${idQ})
    })`);
    assert.strictEqual(menuItems.img, false, `${addon.id}: still in msg:menu for image`);
    assert.strictEqual(menuItems.stk, false, `${addon.id}: still in msg:menu for sticker`);
  }

  if (ui.rec) {
    await openFriendChat(page);
    await page.click('#mainActBtn');
    await page.waitFor('!document.getElementById("recBar").classList.contains("hidden")', 'rec bar opened');
    const recState = await page.evalJS(`({
      btn: !!document.querySelector('#recAx button[onclick*=${JSON.stringify(addon.id)}]'),
      recItems: Addons.items('rec').some(x => x.addon === ${idQ}),
      axvBox: ${addon.id === 'voice' ? '!!document.getElementById("axvBox")' : 'false'}
    })`);
    await page.evalJS('cancelVoiceIfRecording(); 1');
    await page.waitFor('document.getElementById("recBar").classList.contains("hidden")', 'rec bar closed');
    await closeFriendChat(page);
    assert.strictEqual(recState.btn, false, `${addon.id}: button still in #recAx after removal`);
    assert.strictEqual(recState.recItems, false, `${addon.id}: still returned by Addons.items("rec")`);
    assert.strictEqual(recState.axvBox, false, `${addon.id}: voice modal still in DOM after removal`);
  }

  if (ui.call) {
    const callItems = await page.evalJS(`Addons.items('call').some(x => x.addon === ${idQ})`);
    assert.strictEqual(callItems, false, `${addon.id}: still returned by Addons.items("call")`);
  }

  if (ui.attach) {
    const attachItems = await page.evalJS(`Addons.items('attach').some(x => x.addon === ${idQ})`);
    assert.strictEqual(attachItems, false, `${addon.id}: still returned by Addons.items("attach")`);
    const windows = await page.evalJS('document.querySelectorAll("#axpSix, #axpEdit, #axpHand").length');
    assert.strictEqual(windows, 0, `${addon.id}: its windows are still in DOM after removal`);
  }

  // Check cache ourchat-addons-v1 and storage ourchat_ax_<id> (IndexedDB + localStorage)
  // Wait briefly for any async IndexedDB deleteDatabase or cache.delete to settle
  await sleep(250);
  const leftovers = await page.evalJS(`(async () => {
    const id = ${idQ};
    const c = await caches.open('ourchat-addons-v1');
    const cacheUrls = (await c.keys()).map(k => k.url).filter(u => u.includes('/addons/' + id + '/'));
    let dbs = [];
    if (indexedDB.databases) {
      dbs = (await indexedDB.databases())
        .map(d => d.name)
        .filter(n => n === 'ourchat_ax_' + id || (n && n.startsWith('ourchat_ax_' + id + '_')));
    }
    const lsKeys = Object.keys(localStorage).filter(
      k => k === 'ourchat_ax_' + id || k.startsWith('ourchat_ax_' + id + '_')
    );
    return { cacheUrls, dbs, lsKeys };
  })()`);

  assert.deepStrictEqual(
    leftovers.cacheUrls,
    [],
    `${addon.id}: files left in ourchat-addons-v1 cache: ${JSON.stringify(leftovers.cacheUrls)}`
  );
  assert.deepStrictEqual(
    leftovers.dbs,
    [],
    `${addon.id}: IndexedDB databases left for ourchat_ax_${addon.id}: ${JSON.stringify(leftovers.dbs)}`
  );
  assert.deepStrictEqual(
    leftovers.lsKeys,
    [],
    `${addon.id}: localStorage keys left for ourchat_ax_${addon.id}: ${JSON.stringify(leftovers.lsKeys)}`
  );
}

/* ---------- Per-addon functional checks ---------- */

async function testPrayerOnline(page) {
  await page.click('#top-my-av-btn');
  await page.waitFor('document.getElementById("myProfileModal").classList.contains("on")', 'profile opened');
  await page.click('#myProfileModal .mp-tab[data-tab="settings"]');
  await page.waitFor(
    '!!document.querySelector(\'#axProfile section[data-addon="prayer"] [data-pr="on"]\')',
    'prayer section rendered in profile'
  );

  // Turn prayer alerts on
  await page.click('#axProfile section[data-addon="prayer"] label.switch');
  await page.waitFor(
    '!!document.querySelector(\'#axProfile section[data-addon="prayer"] .pr-box:not(.hidden)\') && document.querySelectorAll(\'#axProfile section[data-addon="prayer"] .pr-row\').length === 6',
    'prayer times table shown with 6 rows'
  );

  // Change city to Abu Dhabi and verify update + top strip
  await page.evalJS(`(function(){
    const sel = document.querySelector('#axProfile section[data-addon="prayer"] select[data-pr="city"]');
    sel.value = 'auh';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await page.waitFor(
    'document.querySelector(\'#axProfile section[data-addon="prayer"] select[data-pr="city"]\').value === "auh"',
    'prayer city changed to auh'
  );
  const info = await page.evalJS(`({
    nextText: document.querySelector('#axProfile section[data-addon="prayer"] .pr-next')?.textContent || '',
    stripShown: !document.getElementById('topStrip').classList.contains('hidden'),
    stripBy: document.getElementById('topStrip').dataset.by,
    stripText: document.getElementById('topStrip').textContent
  })`);
  assert.ok(info.nextText.includes('🕌'), `expected next prayer pill, got "${info.nextText}"`);
  assert.strictEqual(info.stripShown, true, 'Maghrib top strip should be visible');
  assert.strictEqual(info.stripBy, 'prayer', 'top strip should belong to prayer addon');
  assert.ok(info.stripText.includes('أبوظبي'), `top strip should show selected city أبوظبي, got "${info.stripText}"`);

  await page.click('#myProfileModal .x-btn');
  await page.waitFor('!document.getElementById("myProfileModal").classList.contains("on")', 'profile closed');
}

async function testPrayerOffline(page) {
  await page.click('#top-my-av-btn');
  await page.waitFor('document.getElementById("myProfileModal").classList.contains("on")', 'profile opened offline');
  await page.click('#myProfileModal .mp-tab[data-tab="settings"]');
  await page.waitFor(
    '!!document.querySelector(\'#axProfile section[data-addon="prayer"] .pr-box:not(.hidden)\') && document.querySelectorAll(\'#axProfile section[data-addon="prayer"] .pr-row\').length === 6',
    'prayer section opened and rendered offline'
  );
  const city = await page.evalJS(
    'document.querySelector(\'#axProfile section[data-addon="prayer"] select[data-pr="city"]\').value'
  );
  assert.strictEqual(city, 'auh', 'saved city persisted offline');
  await page.click('#myProfileModal .x-btn');
  await page.waitFor('!document.getElementById("myProfileModal").classList.contains("on")', 'profile closed offline');
}

async function testStickersOnline(page, mock) {
  const beforeCount = mock.getInsertedMessages().length;
  await openFriendChat(page);
  await page.click('#emojiBtn');
  await page.waitFor('!!document.querySelector(\'#emojiPanel .ax-tabs button[data-tab="stickers"]\')', 'stickers tab visible');
  await page.click('#emojiPanel .ax-tabs button[data-tab="stickers"]');
  await page.waitFor(
    `(function(){
      const h = document.querySelector('#emojiPanel [data-addon="stickers"]');
      return !!(h && !h.hidden && h.shadowRoot && h.shadowRoot.querySelectorAll('.g button').length >= 4);
    })()`,
    'stickers grid rendered in shadow DOM'
  );

  // Send the first sticker
  await page.evalJS(`document.querySelector('#emojiPanel [data-addon="stickers"]').shadowRoot.querySelector('.g button').click(); 1`);
  await page.waitFor(
    '!!document.querySelector("#msgs .mwrap.me img.ax-stk")',
    'sticker message rendered in chat'
  );
  const deadline = Date.now() + 8000;
  let sent = null;
  while (Date.now() < deadline) {
    sent = mock.getInsertedMessages().slice(beforeCount).find((m) => m.msg_type === 'ax' && String(m.text).includes('stk1'));
    if (sent) break;
    await sleep(80);
  }
  assert.ok(sent, 'sticker ax message recorded by mock server');
  await closeFriendChat(page);
}

async function testStickersOffline(page) {
  await openFriendChat(page);
  await page.click('#emojiBtn');
  await page.waitFor('!!document.querySelector(\'#emojiPanel .ax-tabs button[data-tab="stickers"]\')', 'stickers tab visible offline');
  await page.click('#emojiPanel .ax-tabs button[data-tab="stickers"]');
  await page.waitFor(
    `(function(){
      const h = document.querySelector('#emojiPanel [data-addon="stickers"]');
      return !!(h && !h.hidden && h.shadowRoot && h.shadowRoot.querySelectorAll('.g button').length >= 4);
    })()`,
    'stickers grid opened offline from cache'
  );
  await page.evalJS('hideEmoji(); 1');
  await closeFriendChat(page);
}

async function testMyStickersOnline(page) {
  await openFriendChat(page);
  await page.click('#emojiBtn');
  await page.waitFor('!!document.querySelector(\'#emojiPanel .ax-tabs button[data-tab="mystickers"]\')', 'mystickers tab visible');
  await page.click('#emojiPanel .ax-tabs button[data-tab="mystickers"]');
  await page.waitFor(
    `(function(){
      const h = document.querySelector('#emojiPanel [data-addon="mystickers"]');
      return !!(h && !h.hidden && h.shadowRoot && h.shadowRoot.querySelector('.a button.n'));
    })()`,
    'mystickers panel rendered'
  );

  // Open "ملصق جديد" editor and save a generated PNG sticker
  await page.evalJS(`document.querySelector('#emojiPanel [data-addon="mystickers"]').shadowRoot.querySelector('.a button.n').click(); 1`);
  await page.waitFor('!!document.querySelector("#axsBox.on [data-in=pick]:not([hidden])")', 'mystickers picker modal opened');

  await page.evalJS(`(async () => {
    const c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#1a5fd0'; g.fillRect(8, 8, 80, 80);
    g.fillStyle = '#ffd400'; g.beginPath(); g.arc(48, 48, 24, 0, Math.PI * 2); g.fill();
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'sample.png', { type: 'image/png' }));
    const inp = document.querySelector('#axsBox input[type="file"]');
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await page.waitFor('!!document.querySelector("#axsBox.on [data-in=edit]:not([hidden])")', 'mystickers editor loaded image');
  assert.strictEqual(await page.evalJS(SEEN('[data-do="cut:"]')), false, 'a picture that has no background is not offered to have it removed');

  // Exercise motion + sound preference (ctx.set) and save to IndexedDB (ourchat_ax_mystickers)
  await page.click('#axsBox [data-do="tab:move"]');
  await page.click('#axsBox [data-do="move:bounce"]');
  await page.click('#axsBox [data-do="sound:"]');
  await page.click('#axsBox [data-do="keep"]');
  await page.waitFor('!document.getElementById("axsBox").classList.contains("on")', 'mystickers modal closed after save');

  // Reopen panel and confirm sticker is stored and listed
  await page.click('#emojiBtn');
  await page.waitFor('!!document.querySelector(\'#emojiPanel .ax-tabs button[data-tab="mystickers"]\')', 'mystickers tab visible again');
  await page.click('#emojiPanel .ax-tabs button[data-tab="mystickers"]');
  await page.waitFor(
    `(function(){
      const h = document.querySelector('#emojiPanel [data-addon="mystickers"]');
      return !!(h && !h.hidden && h.shadowRoot && h.shadowRoot.querySelectorAll('.g button').length === 1);
    })()`,
    'saved sticker shown in mystickers panel'
  );
  const hasDb = await page.evalJS(`(async () => {
    const dbs = await indexedDB.databases();
    return dbs.some(d => d.name === 'ourchat_ax_mystickers');
  })()`);
  assert.strictEqual(hasDb, true, 'ourchat_ax_mystickers IndexedDB should exist after saving sticker');
  await stickerWithoutBackground(page);
  await page.evalJS('hideEmoji(); 1');
  await closeFriendChat(page);

  // On the board of a call: one that is kept, and a new one, which is kept too
  await openBoard(page);
  await page.click('.wb-tools > .wb-tool:nth-of-type(4)');
  const mine = '[...document.querySelectorAll(".wb-one img")].filter((i) => i.src.startsWith("blob:")).length';
  await page.waitFor(`${mine} > 0 && document.querySelectorAll('.wb-one img[src*="/majlis/"]').length === 16`, 'my stickers and those of the app on the board');
  const had = await page.evalJS(mine);
  await page.click('.wb-one:nth-child(2)');
  await page.waitFor(`document.querySelectorAll('.wb-stk[src^="data:image/"]').length === 1 && !document.querySelector('.wb-hold').hidden`, 'my sticker on the board, in hand');
  await page.click('.wb-new');
  await page.waitFor('!!document.querySelector("#axsBox.top.on [data-in=pick]:not([hidden])")', 'the window of a new sticker, over the call');
  await givePhoto(page, '#axsBox input[type="file"]');
  await page.waitFor(`${SEEN('[data-do=send]')} && !${SEEN('[data-do=keep]')} && !${SEEN('[data-do="tab:move"]')}`, 'one button, and no motions');
  await page.click('#axsBox [data-do="send"]');
  await page.waitFor(`document.querySelectorAll('.wb-stk[src^="data:image/"]').length === 2 && ${mine} === ${had + 1}`, 'the new one is on the board, and one of mine');
  assert.strictEqual(await page.evalJS('SAID.join(" ")'), 'open pic stk pic stk', 'each picture goes out once, and then the sticker');
  await closeBoard(page);
}

/* The board of a call with a friend. What would go out to him is noted in SAID */
async function openBoard(page) {
  await page.evalJS(`(() => {
    const send = window.sendSigTo, stage = document.getElementById('callOverlay').classList, was = activeCallPeerCode; window.SAID = [];
    window.sendSigTo = function (to, d) { if (!d || d.type !== 'draw') return send.apply(this, arguments); SAID.push(d.act); };
    window.__hangUp = () => { wbClose(); window.sendSigTo = send; inCall = callConnected = false; activeCallPeerCode = was; stage.remove('on'); return 1; };
    activeCallPeerCode = Object.keys(namesByCode).find((k) => k !== me.code); inCall = callConnected = true; stage.add('on'); wbToggle();
  })()`);
  await page.waitFor('wbIsActive()', 'the board of a call is open');
}
const closeBoard = (page) => page.evalJS('__hangUp()');

const SEEN = (sel) => `(function(){ const e = document.querySelector('#axsBox ' + ${JSON.stringify(sel)}); return !!e && e.getClientRects().length > 0; })()`;
const IS_CUT = `${SEEN('[data-do="shape:cut"][aria-pressed="true"]')} && !document.querySelector('#axsBox [data-do="keep"]').disabled`;
// How much of the sticker is see-through, and how much of it is blue, like the edge that the test chooses
const STICKER = `(function(){
  const c = document.querySelector('#axsBox canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let clear = 0, blue = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 9) clear++; else if (d[i] < 45 && Math.abs(d[i + 1] - 122) < 14 && d[i + 2] > 210) blue++; }
  return { clear: clear * 4 / d.length, blue: blue * 4 / d.length, middle: d[(c.width * c.height / 2 + c.width / 2) * 4 + 3] };
})()`;

async function openStickerMaker(page) {
  await page.evalJS(`document.querySelector('#emojiPanel [data-addon="mystickers"]').shadowRoot.querySelector('.a button.n').click(); 1`);
  await page.waitFor('!!document.querySelector("#axsBox.on [data-in=pick]:not([hidden])")', 'sticker maker opened');
  await givePhoto(page, '#axsBox input[type="file"]');
  await page.waitFor(SEEN('[data-do="cut:"]'), '«أزل الخلفية» offered for a photo');
}

// «أزل الخلفية» brings the photo editor and its engine, and says so before
async function stickerWithoutBackground(page) {
  await openStickerMaker(page);
  assert.strictEqual(await page.evalJS('!!Addons.state().on.photo'), false, 'the photo editor is not there yet');
  assert.ok(await page.evalJS(`${SEEN('[data-in="add"]')} && ${SEEN('[data-in="weigh"]')}`), 'it says what will be added, and how large it is');

  // The internet breaks in the middle: it says so, and can be pressed again
  await page.evalJS(`(function(){
    const real = window.fetch;
    window.fetch = function (u, o) { if (!/photo\\/1\\/general\\.bin/.test(String(u))) return real(u, o); window.fetch = real; return Promise.reject(new TypeError('Failed to fetch')); };
  })()`);
  await page.click('#axsBox [data-do="cut:"]');
  await page.waitFor(`[...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('تعذّر التنزيل'))`, 'a broken download is said', 30000);
  await sleep(600);
  assert.ok(await page.evalJS(`${SEEN('[data-do="cut:"]')} && !${SEEN('[data-in="load"]')} && !document.querySelector('#axsBox [data-do="keep"]').disabled`), 'after a broken download the button is there again');

  await page.click('#axsBox [data-do="cut:"]');
  await page.waitFor(IS_CUT, 'background removed', 60000);
  const cut = await page.evalJS(STICKER);
  assert.ok(cut.clear > 0.3 && cut.middle > 200, `what stands out is left, and nothing around it: ${JSON.stringify(cut)}`);

  // The colour of the edge, how thick it is, and none at all
  await page.click('#axsBox [data-do="tab:edge"]');
  await page.click('#axsBox [data-do="ring:#1f7ae0"]');
  const usual = await page.evalJS(STICKER);
  await page.evalJS(`(function(){ const z = document.getElementById('axsZoom'); z.value = 100; z.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await page.waitFor(`${STICKER}.blue > ${usual.blue * 1.5}`, 'a thicker edge');
  await page.click('#axsBox [data-do="ring:"]');
  await page.waitFor(`${STICKER}.blue < 0.002`, 'no edge');
  await page.click('#axsBox [data-do="ring:#1f7ae0"]');
  await page.waitFor(`${STICKER}.blue > 0.02`, 'the edge is back');

  // The photo with its background is one press away, and so is the way back
  await page.click('#axsBox [data-do="tab:shape"]');
  await page.click('#axsBox [data-do="shape:circle"]');
  assert.strictEqual(await page.evalJS(SEEN('[data-do="hand:"]')), false, '«عدّل القص» only belongs to a cut-out');
  await page.click('#axsBox [data-do="shape:cut"]');

  // The finger takes over where the engine was wrong, over this window
  await page.click('#axsBox [data-do="hand:"]');
  await page.waitFor('!!document.querySelector("#axpHand.on")', 'tools for the finger opened', 15000);
  await page.click('#axpHand [data-do="done"]');
  await page.waitFor(`!document.querySelector("#axpHand.on") && ${IS_CUT}`, 'back in the sticker maker');
  await page.click('#axsBox [data-do="keep"]');
  await page.waitFor('!document.getElementById("axsBox").classList.contains("on")', 'sticker kept');
  await page.click('#emojiBtn');
  await page.click('#emojiPanel .ax-tabs button[data-tab="mystickers"]');
  await page.waitFor(
    `document.querySelector('#emojiPanel [data-addon="mystickers"]')?.shadowRoot.querySelectorAll('.g button').length === 2`,
    'both stickers in the panel'
  );
}

async function testMyStickersOffline(page) {
  await openFriendChat(page);
  await page.click('#emojiBtn');
  await page.waitFor('!!document.querySelector(\'#emojiPanel .ax-tabs button[data-tab="mystickers"]\')', 'mystickers tab visible offline');
  await page.click('#emojiPanel .ax-tabs button[data-tab="mystickers"]');
  await page.waitFor(
    `(function(){
      const h = document.querySelector('#emojiPanel [data-addon="mystickers"]');
      return !!(h && !h.hidden && h.shadowRoot && h.shadowRoot.querySelectorAll('.g button').length === 3);
    })()`,
    'mystickers panel opened offline with saved stickers'
  );
  // The engine is on the phone now: nothing more to bring, and it works without internet
  await openStickerMaker(page);
  assert.strictEqual(await page.evalJS(SEEN('[data-in="weigh"]')), false, 'nothing to download any more');
  await page.click('#axsBox [data-do="cut:"]');
  await page.waitFor(IS_CUT, 'background removed offline', 60000);
  await page.click('#axsBox [data-do="close"]');
  await page.waitFor('!document.getElementById("axsBox").classList.contains("on")', 'mystickers editor closed offline');
  await closeFriendChat(page);
  await page.evalJS('Addons.remove("photo")');     // it has a test of its own
}

async function openVoiceChangerFromRec(page, mock, effectId, labelSuffix, sendIt) {
  const beforeCount = mock ? mock.getInsertedMessages().length : 0;
  await openFriendChat(page);
  await page.click('#mainActBtn');
  await page.waitFor(
    '!document.getElementById("recBar").classList.contains("hidden") && !!document.querySelector("#recAx button")',
    `rec bar and voice addon button visible (${labelSuffix})`
  );
  // Recording must be >= 1s (Math.round(dur) >= 1 in onRecStop)
  await sleep(1250);
  await page.click('#recAx button');
  await page.waitFor(
    '!!document.querySelector("#axvBox.on") && document.querySelectorAll("#axvBox .axv-g button").length >= 10',
    `voice changer modal opened (${labelSuffix})`,
    20000
  );
  await page.click(`#axvBox .axv-g button[data-do="${effectId}"]`);
  await page.waitFor(
    `document.querySelector('#axvBox .axv-g button[data-do="${effectId}"]')?.getAttribute('aria-pressed') === 'true'`,
    `voice effect ${effectId} selected (${labelSuffix})`
  );
  if (sendIt) {
    await page.click('#axvBox [data-do="send"]');
    await page.waitFor('!document.getElementById("axvBox").classList.contains("on")', 'voice modal closed after send', 25000);
    const deadline = Date.now() + 10000;
    let sent = null;
    while (Date.now() < deadline) {
      sent = mock.getInsertedMessages().slice(beforeCount).find(
        (m) => m.msg_type === 'voice' && String(m.text).includes('fx␟' + effectId)
      );
      if (sent) break;
      await sleep(80);
    }
    assert.ok(sent, `modified voice note with effect ${effectId} recorded by mock server`);
  } else {
    await page.click('#axvBox [data-do="close"]');
    await page.waitFor('!document.getElementById("axvBox").classList.contains("on")', `voice modal closed (${labelSuffix})`);
  }
  await closeFriendChat(page);
}

// Opens the photo editor from the files menu of the chat, and gives it a photo: a sticker of the app on a plain wall.
// Without a finger the browser would not open its file window, so its place is taken by a file made here
async function openPhotoEditor(page, label) {
  await openFriendChat(page);
  await page.evalJS(`(function(){
    if (window.__noFileWindow) return; window.__noFileWindow = true;
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return click.call(this); };
  })()`);
  await page.click('#attachBtn');
  await page.waitFor('!!document.querySelector("#attachMenu:not(.hidden) .ax-item")', `editor offered in the files menu (${label})`);
  await page.click('#attachMenu .ax-item');
  await page.waitFor('!!document.querySelector("#axpSix.on [data-do=file]")', `photo editor opened (${label})`, 15000);
  await givePhoto(page, '#axpSix input[type="file"]');
  await photoResults(page, label);
}

// A photo with something in it that stands out, as if it was chosen on the phone
async function givePhoto(page, input) {
  await page.evalJS(`(async () => {
    const c = document.createElement('canvas'), x = c.getContext('2d'), i = new Image();
    c.width = 900; c.height = 700;
    i.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700"><rect width="900" height="700" fill="#cfe0ea"/><rect y="520" width="900" height="180" fill="#b9a58c"/><g transform="translate(450 390)"><ellipse cy="60" rx="130" ry="170" fill="#d2641e"/><circle cy="-130" r="115" fill="#e8782a"/><path d="M-100-190L-80-300L-20-230ZM100-190L80-300L20-230Z" fill="#c25312"/><circle cx="-42" cy="-140" r="20" fill="#16202b"/><circle cx="42" cy="-140" r="20" fill="#16202b"/></g></svg>');
    await i.decode(); x.drawImage(i, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)), dt = new DataTransfer(), inp = document.querySelector(${JSON.stringify(input)});
    dt.items.add(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
    inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
}

async function photoResults(page, label) {
  await page.waitFor(
    'document.querySelectorAll("#axpSix .axp-t canvas, #axpSix .axp-w").length === 6 && !document.querySelector("#axpSix .axp-t .btn-spin")',
    `six results (${label})`,
    60000
  );
}

async function sentPhoto(page, mock, beforeCount, sticker) {
  await page.click('#axpSix [data-do="send"]');
  await page.waitFor('!document.getElementById("axpSix").classList.contains("on")', 'photo editor closed after sending', 30000);
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const m = mock.getInsertedMessages().slice(beforeCount).find((x) => x.msg_type === 'image');
    if (m) return assert.strictEqual(String(m.text || '').includes('stkp'), sticker, sticker ? 'sent as a sticker' : 'sent as a photo');
    await sleep(80);
  }
  assert.fail('edited photo recorded by mock server');
}

async function testPhotoOnline(page, mock, addon) {
  // Words and a filter over a photo, sent from the first screen
  let before = mock.getInsertedMessages().length;
  await openPhotoEditor(page, 'online');
  await page.click('#axpSix .axp-t:nth-child(2)');
  await sentPhoto(page, mock, before, false);

  // The engine that takes the background out: 2.2 MB, only when asked for
  const engine = `(async () => (await (await caches.open('ourchat-addons-v1')).keys()).filter((k) => k.url.includes('/addons/photo/1/')).length)()`;
  assert.strictEqual(await page.evalJS(engine), 0, 'the engine does not come before someone asks for it');
  before = mock.getInsertedMessages().length;
  await openPhotoEditor(page, 'online, for a sticker');
  await page.click('#axpSix .axp-w');
  await page.waitFor('!document.querySelector("#axpSix .axp-w")', 'engine downloaded', 60000);
  await photoResults(page, 'with the engine');
  assert.strictEqual(await page.evalJS(engine), 6, 'the six files of the engine are kept on the phone');
  await sentPhoto(page, mock, before, true);
  await closeFriendChat(page);
  await photoOnBoard(page);

  // An update takes the version before away, and leaves the engine, which is the same
  const old = fs.readdirSync(path.join(ROOT, 'addons/photo')).find((v) => /^\d+\.\d+\.\d+$/.test(v) && v !== addon.version);
  if (!old) return;
  const integrityHash = Object.fromEntries(fs.readdirSync(path.join(ROOT, 'addons/photo', old)).map((f) =>
    [f, 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(ROOT, 'addons/photo', old, f))).digest('base64')]));
  const files = `(async () => (await (await caches.open('ourchat-addons-v1')).keys()).map((k) => k.url.split('/addons/photo/')[1]).filter(Boolean).map((u) => u.split('/')[0]))()`;
  for (const m of [{ ...addon, version: old, integrityHash }, addon]) {
    await page.evalJS(`Addons.install(${JSON.stringify(m)})`);
    await page.waitFor(`(${files}).then((l) => l.every((v) => v === '1' || v === ${JSON.stringify(m.version)}))`, `only ${m.version} is left on the phone`);
    assert.strictEqual(await page.evalJS(engine), 6, `the engine stays when ${m.version} comes`);
  }
}

// On the board of a call the photo passes through the editor first, and nobody sees it before that
async function photoOnBoard(page) {
  const pick = async () => {
    await page.evalJS(`[...document.querySelectorAll('.wb-sg')].find((b) => b.textContent === 'صورة').click(); 1`);
    await givePhoto(page, 'body > input[type="file"]');
    await page.waitFor('!!document.querySelector("#axpSix.top.on")', 'the editor, over the call');
    await photoResults(page, 'on the board');
  };
  const page1 = 'document.querySelector(".wb-sg.on").textContent';
  await openBoard(page);
  await pick();
  assert.strictEqual(await page.evalJS('document.querySelector("#axpSix .axp-t[aria-pressed=true]").textContent'), 'كما هي');
  await page.click('#axpSix [data-do="close"]');
  await sleep(300);
  assert.deepStrictEqual([await page.evalJS('SAID.join(" ")'), await page.evalJS(page1)], ['open', 'لوحة'], 'closed: nothing went out, and the page is as it was');
  await pick();
  await page.click('#axpSix [data-do="send"]');
  await page.waitFor(`${page1} === 'صورة' && !document.querySelector('.modal-backdrop.on')`, 'the photo is on the board');
  assert.ok(/^open( img)+$/.test(await page.evalJS('SAID.join(" ")')), 'and goes out to the friend');
  // without its background it is a sticker on the page that is there
  await pick();
  await page.evalJS(`[...document.querySelectorAll('#axpSix .axp-t')].find((t) => t.textContent === 'ملصق').click(); 1`);
  await page.click('#axpSix [data-do="send"]');
  await page.waitFor(`document.querySelectorAll('.wb-stk[src^="data:image/"]').length === 1`, 'the sticker is on the board');
  assert.ok(/ pic stk$/.test(await page.evalJS('SAID.join(" ")')), 'its picture goes out, then the sticker');
  // «ملصقاتي» is not on this phone: the board asks before it adds it
  await page.click('.wb-new');
  await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'a question first');
  assert.strictEqual(await page.evalJS('!!Addons.state().on.mystickers'), false);
  await page.click('#dlgOk');
  await page.waitFor('!!document.querySelector("#axsBox.top.on")', 'added, and its window is open', 15000);
  await page.evalJS('hideModal("axsBox"); Addons.remove("mystickers")');
  await closeBoard(page);
}

async function testPhotoOffline(page) {
  await openPhotoEditor(page, 'offline');
  assert.strictEqual(await page.evalJS('!!document.querySelector("#axpSix .axp-w")'), false, 'the engine works without internet');
  await page.click('#axpSix [data-do="edit"]');
  await page.waitFor('!!document.querySelector("#axpEdit.on") && document.querySelector("#axpEdit canvas").width > 1', 'tools opened offline', 15000);
  await page.click('#axpEdit [data-do="look:neon"]');
  await page.waitFor('document.querySelector(\'#axpEdit [data-do="look:neon"]\').getAttribute("aria-pressed") === "true"', 'filter chosen offline');
  await page.click('#axpEdit [data-do="close"]');
  await page.waitFor('!document.getElementById("axpEdit").classList.contains("on")', 'back to the six results');
  await photoResults(page, 'after the tools');
  await page.click('#axpSix [data-do="close"]');
  await page.waitFor('!document.getElementById("axpSix").classList.contains("on")', 'photo editor closed offline');
  await closeFriendChat(page);
}

const HANDLERS = {
  prayer: {
    online: (page) => testPrayerOnline(page),
    offline: (page) => testPrayerOffline(page),
  },
  stickers: {
    online: (page, mock) => testStickersOnline(page, mock),
    offline: (page) => testStickersOffline(page),
  },
  mystickers: {
    online: (page) => testMyStickersOnline(page),
    offline: (page) => testMyStickersOffline(page),
  },
  voice: {
    online: (page, mock) => openVoiceChangerFromRec(page, mock, 'robot', 'online', true),
    offline: (page) => openVoiceChangerFromRec(page, null, 'sinjab', 'offline', false),
  },
  photo: {
    online: (page, mock, addon) => testPhotoOnline(page, mock, addon),
    offline: (page) => testPhotoOffline(page),
  },
};

async function testGenericOpen(page, addon, mode) {
  const ui = addon.ui || {};
  const hooks = addon.hooks || [];
  const idQ = JSON.stringify(addon.id);
  if (hooks.includes('profile')) {
    await page.click('#top-my-av-btn');
    await page.waitFor(`!!document.querySelector('#axProfile [data-addon=${idQ}]')`, `${addon.id} profile (${mode})`);
    await page.click('#myProfileModal .x-btn');
  } else if (ui.emoji) {
    await openFriendChat(page);
    await page.click('#emojiBtn');
    await page.click(`#emojiPanel .ax-tabs button[data-tab=${idQ}]`);
    await page.waitFor(`!!document.querySelector('#emojiPanel [data-addon=${idQ}]:not([hidden])')`, `${addon.id} emoji (${mode})`);
    await page.evalJS('hideEmoji(); 1');
    await closeFriendChat(page);
  } else if (ui.attach) {
    await openFriendChat(page);
    await page.evalJS(`Addons.open(${idQ}, 'attach')`);
    await page.waitFor(`Addons.live().includes(${idQ})`, `${addon.id} attach (${mode})`);
    await closeFriendChat(page);
  } else {
    await page.evalJS(`Addons.start(${idQ})`);
    await page.waitFor(`Addons.live().includes(${idQ})`, `${addon.id} started (${mode})`);
  }
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'addons/catalog.json'), 'utf8'))
    .filter((m) => !m.gone);
  assert.ok(catalog.length > 0, 'addons/catalog.json must have at least one active add-on');

  const mock = await startMockServers();
  let page = null;
  try {
    page = await launchMobilePage({
      mockOrigin: mock.mockOrigin,
      mockWsOrigin: mock.mockWsOrigin,
      initLang: 'ar',
    });

    await step('sign_in_and_sw_ready', () => signIn(page, mock.appUrl));

    const failures = [];
    for (const addon of catalog) {
      const h = HANDLERS[addon.id];
      console.log(`\n--- Add-on: ${addon.id} (${addon.name}, v${addon.version}) ---`);
      try {
        await step(`${addon.id}:install`, () => installFromStore(page, addon));
        await step(`${addon.id}:open_and_work_online`, () => (h ? h.online(page, mock, addon) : testGenericOpen(page, addon, 'online')));
        await step(`${addon.id}:open_offline`, async () => {
          await goOfflineAndReload(page, mock);
          if (!(addon.hooks || []).includes('login')) {
            const liveBefore = await page.evalJS(`Addons.live().includes(${JSON.stringify(addon.id)})`);
            assert.strictEqual(liveBefore, false, `${addon.id}: expected cold load offline, but already live`);
          }
          await (h ? h.offline(page, mock) : testGenericOpen(page, addon, 'offline'));
        });
        await step(`${addon.id}:remove_and_cleanup`, async () => {
          await goOnlineAndReload(page, mock);
          await removeFromStore(page, addon);
          await inspectCleanup(page, addon);
        });
      } catch (err) {
        failures.push(`${addon.id}: ${err.message}`);
        // The next one starts from nothing, also when this one stopped half way
        try {
          await goOnlineAndReload(page, mock);
          await page.evalJS('(async () => { for (const id of Object.keys(Addons.state().on)) await Addons.remove(id); })()');
        } catch {}
      }
    }

    const errors = page.getErrors();
    if (errors.length) failures.push(`uncaught JS errors (${errors.length}): ${errors.join(' | ')}`);
    if (failures.length) {
      throw new Error(failures.join('\n  '));
    }
    console.log(`\nAll add-ons tests passed (${catalog.map((m) => m.id).join(', ')}).`);
  } finally {
    if (page) await page.close();
    await mock.close();
  }
}

main().catch((err) => {
  console.error('\nAdd-ons test suite FAILED:', err.message || err);
  process.exit(1);
});
