'use strict';
/* The faces and the stickers (js/faces.js): what someone wants to say, the packs, what was sent last, and the favourites */
const assert = require('assert');
const { startMockServers, CHAT_ID, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEPT = `JSON.parse(localStorage.getItem('ourchat_ax_faces_testuser') || '{}')`;
const SHUT = `document.getElementById('emojiPanel').classList.contains('hidden')`;
const STK = '#emojiPanel .fp-body [data-stk]';

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

async function main() {
  const mock = await startMockServers();
  let page = null;
  try {
    page = await launchMobilePage({ mockOrigin: mock.mockOrigin, mockWsOrigin: mock.mockWsOrigin, initLang: 'ar' });
    const E = (x) => page.evalJS(x);
    await page.goto(`${mock.appUrl}/index.html`);
    await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden)")', 'the sign-in page');
    await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
    await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login visible');
    await page.type('#i-lu', 'testuser');
    await page.type('#i-lp', TEST_PASSWORD);
    await page.click('#btnLogin');
    await page.waitFor('document.getElementById("app").classList.contains("on") && !!document.querySelector("#tgChatList .chat-item")', 'the chats');
    await page.waitFor('typeof renderStoreAddons === "function" && typeof storeSetStoreTab === "function"', 'the store');
    await page.click(`#tgChatList .chat-item[data-chat="${CHAT_ID}"]`);
    await page.waitFor('!!document.querySelector("#activeChatBox:not(.hidden)")', 'the chat');

    const open = async () => { if (await E(SHUT)) { await page.click('#emojiBtn'); await page.waitFor(`!${SHUT} && !!document.querySelector('#emojiPanel [aria-selected="true"]')`, 'the panel'); } };
    const go = async (tab) => { await open(); await page.click(`#emojiPanel [data-tab="${tab}"]`); await page.waitFor(`document.querySelector('#emojiPanel [data-tab="${tab}"]').getAttribute('aria-selected') === 'true'`, tab); };
    const keys = () => E(`[...document.querySelectorAll('${STK}')].map((b) => b.getAttribute('aria-label'))`);
    // A finger that stays. el: how to find it, in the page
    const press = (el, ms = 620) => E(`(async () => {
      const b = ${el}, r = b.getBoundingClientRect(), o = { bubbles: true, composed: true, clientX: r.x + 9, clientY: r.y + 9, pointerType: 'touch', button: 0 };
      b.dispatchEvent(new PointerEvent('pointerdown', o)); await new Promise((r) => setTimeout(r, ${ms}));
      b.dispatchEvent(new PointerEvent('pointerup', o)); b.dispatchEvent(new MouseEvent('click', o)); })()`);
    const first = (sel) => `document.querySelector(${JSON.stringify(sel)})`;

    await step('without a pack there are the faces, and a way to the stickers', async () => {
      await open();
      assert.strictEqual(await E(`emojiTab`), '=all', 'the first time it opens with the faces');
      assert.ok(await E(`document.querySelectorAll('.fp-faces [data-face]').length`) > 50);
      await go('=yay');
      assert.ok(await E(`document.querySelectorAll('.fp-faces [data-face]').length`) >= 5, 'the faces of a page');
      await page.click('.fp-none [data-do="store"]');
      await page.waitFor('document.getElementById("gamesModal").classList.contains("on") && storeTabNow === "stickers"', 'the stickers of the store');
      await E('hideModal("gamesModal"); 1');
      await page.waitFor('!document.getElementById("gamesModal").classList.contains("on")', 'the store is closed');
    });

    await E(`(async () => { for (const m of await Addons.catalog()) if (!m.gone && m.ui && m.ui.emoji) await Addons.install(m); return 1; })()`);

    await step('every sticker of every pack says something, and is on the page of it', async () => {
      await open();
      const r = await E(`(async () => {
        const none = [], on = Addons.state().on; let n = 0;
        for (const id of Object.keys(on)) if (on[id].integrityHash['pack.json'])
          for (const s of (await (await fetch('./addons/' + id + '/' + on[id].version + '/pack.json')).json()).list) { n++; if (!Faces.means(id, s[1]).length) none.push(id + '/' + s[0]); }
        return { n, none };
      })()`);
      assert.ok(r.n > 90); assert.deepStrictEqual(r.none, [], 'these are only in their pack. Give their emoji a page in MEANS (js/faces.js)');
      await go('=yay'); await page.waitFor(`document.querySelectorAll('${STK}').length > 5`, 'the stickers');
      const yay = await keys();
      assert.ok(yay.filter((w) => w === '🎉 مبروك').length >= 3, 'from several packs: ' + yay);
      assert.ok(!yay.some((w) => /أبكي|في اجتماع/.test(w)), yay.join());
      assert.strictEqual(await E(`Faces.means('x', '😊 سعيدة').includes('hi')`), false, 'there is an Eid in «سعيدة», and it is not one');
    });

    await step('a pack shows its own stickers and no others, and a tap sends one', async () => {
      await go('stk-saqr'); await page.waitFor(`document.querySelectorAll('${STK}').length === 10`, 'the ten of the falcon');
      assert.ok(await E(`[...document.querySelectorAll('${STK} img')].every((i) => i.src.includes('/packs/stk-saqr/'))`));
      const n = mock.getInsertedMessages().length;
      await page.click('#emojiPanel [data-stk="1"]');
      for (let i = 0; i < 60 && mock.getInsertedMessages().length === n; i++) await sleep(50);
      assert.ok(/␟stk1␟stk-saqr@1\/yadhak\+a$/.test(mock.getInsertedMessages()[n].text), mock.getInsertedMessages()[n].text);
      assert.strictEqual(await E(SHUT), true, 'it closes');
    });

    await step('the clock has the last ones first: faces above, stickers under them', async () => {
      await go('=love'); await page.click('#emojiPanel .fp-row [data-face]');
      assert.strictEqual(await E(`document.getElementById('i-msg').value`), '❤️');
      assert.strictEqual(await E(SHUT), false, 'a face leaves it open');
      await E(`document.getElementById('i-msg').value = ''; 1`);
      await go('=last'); await page.waitFor(`document.querySelectorAll('${STK}').length === 1`, 'the sticker');
      assert.deepStrictEqual(await keys(), ['😂 أضحك']);
      assert.strictEqual(await E(`document.querySelector('.fp-row [data-face]').dataset.face`), '❤️');
    });

    await step('a long press keeps a favourite and sends nothing; a short one, or a finger that moves, keeps nothing', async () => {
      await go('=yay'); await page.waitFor(`document.querySelectorAll('${STK}').length > 5`, 'the stickers');
      const n = mock.getInsertedMessages().length;
      await press(first('.fp-row [data-face]')); await press(first(STK));
      assert.deepStrictEqual(await E(`[${KEPT}.fav, ${KEPT}.favFaces]`), [['majlis/mabrook'], ['🎉']]);
      assert.strictEqual(mock.getInsertedMessages().length, n); assert.strictEqual(await E(`document.getElementById('i-msg').value`), '');
      assert.strictEqual(await E(SHUT), false, 'it stays open');
      await E(`(async () => { const b = ${first('#emojiPanel [data-stk="2"]')}, o = { bubbles: true, pointerType: 'touch', button: 0, clientX: 100 };
        b.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientY: 400 })); b.dispatchEvent(new PointerEvent('pointermove', { ...o, clientY: 360 })); await new Promise((r) => setTimeout(r, 620)); })()`);
      assert.strictEqual(await E(`${KEPT}.fav.length`), 1, 'scrolling is not a long press');
      await go('=fav'); await page.waitFor(`document.querySelectorAll('${STK}').length === 1`, 'the favourite');
      await press(first(STK)); await page.waitFor(`!document.querySelector('${STK}')`, 'taken out again');
      await E(`[...document.querySelectorAll('.toast button')].pop().click(); 1`);
      await page.waitFor(`document.querySelectorAll('${STK}').length === 1`, 'and back, with undo');
    });

    await step('one of «ملصقاتي» is kept and remembered like the others', async () => {
      await E(`(async () => {
        const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillRect(20, 20, 160, 160);
        const b = await new Promise((r) => c.toBlob(r, 'image/webp')), was = picOf; picOf = async () => b;
        await Addons.open('mystickers', 'msg:menu', { text: 'x␟stkp␟bounce' }); picOf = was; })()`);
      await go('mystickers');
      const own = `document.querySelector('#emojiPanel [data-addon="mystickers"]').shadowRoot.querySelector('.g button')`;
      await page.waitFor(`!!document.querySelector('#emojiPanel [data-addon="mystickers"]') && !!${own}`, 'its page');
      await press(own);
      assert.ok(/^mine\/[0-9a-f]{32}-bounce$/.test(await E(`${KEPT}.fav[0]`)), 'a favourite');
      const n = mock.getInsertedMessages().length;
      await E(`${own}.click(); 1`); await page.waitFor(`${SHUT} && /^mine/.test(${KEPT}.last[0])`, 'sent, and remembered');
      assert.strictEqual(await E(`${KEPT}.last[0] === ${KEPT}.fav[0]`), true, 'under one name');
      await go('=last'); await page.waitFor(`document.querySelectorAll('${STK}').length === 2 && ${first(STK + ' img')}.naturalWidth > 0`, 'its picture');
      await page.click(STK); await page.waitFor(SHUT, 'closed');
      for (let i = 0; i < 80 && mock.getInsertedMessages().length < n + 2; i++) await sleep(50);
      assert.deepStrictEqual(mock.getInsertedMessages().slice(n).map((m) => m.msg_type), ['image', 'image'], 'sent from its page, and again from the clock');
    });

    await step('a pack that is taken off leaves the panel, and what was kept of it is back with it', async () => {
      await go('stk-saqr'); await E(`hideEmoji(); Addons.remove('stk-saqr')`);
      await open();
      assert.strictEqual(await E(`!!document.querySelector('[data-tab="stk-saqr"]')`), false);
      assert.strictEqual(await E('emojiTab'), '=last', 'it opens somewhere else');
      await page.waitFor(`document.querySelectorAll('${STK}').length === 1`, 'without its sticker');
      await E(`hideEmoji(); Addons.catalog().then((l) => Addons.install(l.find((m) => m.id === 'stk-saqr')))`);
      await go('=last'); await page.waitFor(`document.querySelectorAll('${STK}').length === 2`, 'with it');
    });

    await step('what was kept goes when someone signs out', async () => {
      await E('hideEmoji(); Addons.logout(); 1');
      assert.strictEqual(await E(`localStorage.getItem('ourchat_ax_faces_testuser')`), null);
    });

    const errors = page.getErrors();
    assert.deepStrictEqual(errors, [], 'errors in the page');
    console.log('The faces and the stickers: all passed.');
  } finally {
    if (page) await page.close();
    await mock.close();
  }
}

main().catch((err) => { console.error('\nFaces test FAILED:', err.stack || err); process.exit(1); });
