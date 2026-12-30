'use strict';
/* Search inside a chat (js/find.js): what is found, how the chat folds and opens again, and what may happen in the middle of it */
const assert = require('assert');
const { startMockServers, CHAT_ID, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HE = 'frienduser', ME = 'testuser', DAY = 86400e3;

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

function say(state, id, ago, from, text, more) {
  state.messages.push(Object.assign({ id, chat_id: CHAT_ID, from_user: from, text, msg_type: 'text', delivered: true, reactions: {}, created_at: new Date(Date.now() - ago * DAY - 3 * 3600e3 + id * 60e3).toISOString() }, more));
}

async function main() {
  const mock = await startMockServers();
  const S = mock.state;
  let page = null;
  try {
    S.messages.length = 0;
    say(S, 1, 9, HE, 'أين البيت الجديد؟');
    say(S, 2, 9, ME, 'العنوان: الشارقة، الخان، شارع ١٢، بيت ٧');
    say(S, 3, 9, HE, 'رقم السائق 050-123 4567');
    say(S, 4, 6, HE, 'شوفي هذا المكان https://example.com/Khan');
    say(S, 5, 6, HE, 'صورة من الشُّرفة', { msg_type: 'image', attachment_url: 'https://example.com/a.png' });
    say(S, 6, 6, HE, '', { msg_type: 'image', attachment_url: 'https://example.com/b.png' });
    say(S, 7, 3, HE, '0:14', { msg_type: 'voice', attachment_url: 'https://example.com/a.webm' });
    say(S, 8, 3, HE, 'قائمة المشتريات.pdf', { msg_type: 'file', attachment_url: 'https://example.com/b.pdf' });
    say(S, 9, 3, ME, '25.32,55.37', { msg_type: 'location' });
    say(S, 10, 1, HE, 'أرسل لي العنوان الجديد لو سمحت');
    say(S, 11, 1, HE, 'نُحضِر القَهْوة معنا؟');
    say(S, 12, 1, ME, 'كلمة السر هي ||زعفران||');
    say(S, 13, 1, HE, 'ፀሐይ ወጣች');
    for (let i = 0; i < 14; i++) say(S, 20 + i, 0, i % 2 ? ME : HE, `رسالة عادية ${i}`);
    S.nextMsgId = 900;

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

    const ready = 'document.querySelectorAll("#msgs [data-id]").length >= 27 && !above.length';
    const openChat = async () => { await E('openChat("FAM-PEER01"); 1'); await page.waitFor(ready, 'the messages'); await sleep(300); };
    const openFind = async () => {
      await E('openChatMenu(); 1');
      await page.waitFor('document.getElementById("chatMenuModal").classList.contains("on")', 'the menu');
      await E(`[].filter.call(document.querySelectorAll('#chatMenuOpts button'), function (b) { return b.textContent.indexOf('بحث في المحادثة') >= 0; })[0].click(); 1`);
      await page.waitFor('!!window.Find && Find.on() && document.activeElement.id === "i-find"', 'the search');
    };
    const type = async (words) => { await E(`(function(){ var f = document.getElementById('i-find'); f.value = ${JSON.stringify(words)}; f.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`); await sleep(220); };
    /* what is in sight in the chat */
    const seen = () => E(`[].filter.call(document.querySelectorAll('#msgs>[data-id]'), function (e) { return e.getClientRects().length > 0; }).map(function (e) { return +e.dataset.id; })`);
    const inView = (id) => E(`(function(){ var a = msgEl('${id}').getBoundingClientRect(), b = document.getElementById('msgsScroll').getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1; })()`);
    const back = async () => { await E('history.back(); 1'); await sleep(350); };

    await step('the menu of the chat opens it, in the place of the message box', async () => {
      await openChat();
      await openFind();
      assert.strictEqual(await E('getComputedStyle(document.getElementById("chatbar")).display'), 'none');
      assert.strictEqual((await seen()).length, 27, 'nothing is folded before something is looked for');
      await type('ق');
      assert.strictEqual((await seen()).length, 27, 'nor for one letter');
    });

    await step('words are found however they were written', async () => {
      for (const [words, ids] of [['العنوان', [2, 10]], ['عنوان', [2, 10]], ['قهوه', [11]], ['القهوة', [11]], ['نحضر', [11]], ['شرفة', [5]], ['ارسل', [10]], ['أرسل الجديد', [10]],
        ['بيت 7', [2]], ['0501234567', [3]], ['٠٥٠ ١٢٣', [3]], ['khan', [4]], ['المشتريات', [8]], ['زعفران', [12]], ['ጸሀይ', [13]], ['البيوت', []]]) {
        await type(words);
        assert.deepStrictEqual(await seen(), ids, words);
      }
      assert.strictEqual(await E('document.getElementById("findNone").getClientRects().length > 0'), true, 'it says that there is none');
      await type('القهوتنا');
      await type('العنواني');
      assert.deepStrictEqual(await seen(), []);
      assert.strictEqual(await E('document.getElementById("findSay").textContent'), 'لا نتائج');
    });

    await step('the days stay with what was found, and the words are coloured', async () => {
      await type('العنوان');
      const days = await E(`[].filter.call(document.querySelectorAll('#msgs>.day-sep'), function (e) { return e.getClientRects().length > 0; }).map(function (e) { return getComputedStyle(e).opacity + ' ' + e.nextElementSibling.dataset.id; })`);
      assert.strictEqual(days.length, 2);
      assert.ok(days.every((d) => d.startsWith('1 ')), days.join());
      assert.strictEqual(await E('document.getElementById("findN").textContent'), '٢');
      const coloured = () => E(`CSS.highlights.get('find') ? Array.from(CSS.highlights.get('find')).map(function (r) { return r.toString(); }) : []`);
      assert.deepStrictEqual(await coloured(), ['العنوان', 'العنوان']);
      await type('القهوه');
      assert.deepStrictEqual(await coloured(), ['القَهْوة'], 'with its marks');
      await type('زعفران');
      assert.deepStrictEqual(await coloured(), [], 'hidden words stay hidden');
      await type('0501234567');
      assert.deepStrictEqual(await coloured(), ['050-123 4567']);
    });

    await step('the arrows go from one that was found to the one before it and after it, and count them', async () => {
      await type('العنوان');
      const N = () => E('document.getElementById("findN").textContent'), off = (b) => E(`document.getElementById('${b}').disabled`), press = async (b) => { await E(`document.getElementById('${b}').click(); 1`); await sleep(700); };
      assert.strictEqual(await E('document.getElementById("findUp").hidden'), false, 'there are results, so the arrows are there');
      assert.strictEqual(await off('findDown'), true, 'down waits for the first press');
      await press('findUp');
      assert.strictEqual(await N(), '٢/٢', 'the newest first');
      assert.strictEqual((await seen()).length, 27, 'the chat is open around it');
      assert.strictEqual(await inView('10'), true);
      await press('findUp');
      assert.strictEqual(await N(), '١/٢');
      assert.strictEqual(await inView('2'), true);
      assert.strictEqual(await off('findUp'), true, 'there is none before it');
      await press('findDown');
      assert.strictEqual(await N(), '٢/٢');
      assert.strictEqual(await inView('10'), true);
      await back();
      await type('البيوت');
      assert.strictEqual(await E('document.getElementById("findUp").hidden'), true, 'no results, no arrows');
    });

    await step('photos, voice notes, links, files and places, with words and without them', async () => {
      await type('');
      const chips = await E(`[].map.call(document.querySelectorAll('#findKinds [data-kind]'), function (b) { return b.dataset.kind + ' ' + b.textContent.trim() + ' ' + b.getAttribute('aria-pressed'); })`);
      assert.deepStrictEqual(chips, ['image صور٢ false', 'voice صوت١ false', 'link روابط١ false', 'file ملفات١ false', 'location أماكن١ false']);
      const tap = async (k) => { await E(`document.querySelector('#findKinds [data-kind="${k}"]').click(); 1`); await sleep(120); };
      for (const [k, ids] of [['image', [5, 6]], ['voice', [7]], ['link', [4]], ['file', [8]], ['location', [9]]]) { await tap(k); assert.deepStrictEqual(await seen(), ids, k); }
      await tap('image');
      await type('الشرفة');
      assert.deepStrictEqual(await seen(), [5], 'a photo, and the words under it');
      assert.strictEqual(await E('document.querySelector("#findKinds [data-kind=image]").getAttribute("aria-pressed")'), 'true');
      await tap('image');
      await type('');
      assert.strictEqual((await seen()).length, 27, 'nothing is looked for, and the chat is open again');
    });

    await step('a tap opens the chat around it, back returns to what was found, and back again to where the reader was', async () => {
      await E('document.getElementById("findX").click(); 1');
      await sleep(300);
      await E('var sc = document.getElementById("msgsScroll"); sc.scrollTop = 340; 1');
      await sleep(200);
      const was = await E('JSON.stringify(inView(sc))');
      await openFind();
      await type('العنوان');
      await E(`document.querySelector('#msgs [data-id="2"] .txt').click(); 1`);
      await sleep(700);
      assert.strictEqual((await seen()).length, 27);
      assert.ok(await inView(2), 'it is in sight, among the others');
      assert.strictEqual(await E('uiLayers.join()'), 'chat,find,find:at');
      await back();
      assert.deepStrictEqual(await seen(), [2, 10], 'what was found');
      await back();
      assert.strictEqual(await E('Find.on() + " " + uiLayers.join()'), 'false chat');
      assert.strictEqual(await E('getComputedStyle(document.getElementById("chatbar")).display'), 'flex');
      const now = JSON.parse(await E('JSON.stringify(inView(sc))')), then = JSON.parse(was);
      assert.strictEqual(now.id, then.id, 'where the reader was');
      assert.ok(Math.abs(now.y - then.y) < 2, `${now.y} ${then.y}`);
    });

    await step('an answer to what was found closes it, and the message stays in sight', async () => {
      await openFind();
      await type('القهوة');
      await E(`showCtx({ clientX: 90, clientY: 200 }, msgEl('11')); 1`);
      const items = await E(`[].map.call(document.querySelectorAll('#ctxMenu .ctx-item span:last-child'), function (e) { return e.textContent; })`);
      assert.ok(items.includes('اذهب إلى مكانها'), items.join());
      await E(`[].filter.call(document.querySelectorAll('#ctxMenu .ctx-item'), function (b) { return b.textContent.trim() === 'رد'; })[0].click(); 1`);
      await sleep(400);
      assert.strictEqual(await E('Find.on() + " " + document.activeElement.id + " " + document.getElementById("replyBar").classList.contains("hidden")'), 'false i-msg false');
      assert.ok(await inView(11));
      await E('clearReply(); 1');
    });

    await step('what comes meanwhile is looked at too, and leaving the chat ends the search', async () => {
      await openFind();
      await type('العنوان');
      const row = (id, text) => `appendMsg({ id: ${id}, chat_id: ${JSON.stringify(CHAT_ID)}, from_user: 'frienduser', text: ${JSON.stringify(text)}, msg_type: 'text', delivered: true, reactions: {}, created_at: new Date().toISOString() }, true); 1`;
      await E(row(801, 'وصلني العنوان، شكرًا'));
      await E(row(802, 'نراكم'));
      await sleep(250);
      assert.deepStrictEqual(await seen(), [2, 10, 801]);
      await E('removeMsgEl("801"); 1');
      await sleep(250);
      assert.deepStrictEqual(await seen(), [2, 10]);
      await E('closeChat(); 1');
      await sleep(500);
      assert.strictEqual(await E('Find.on() + " " + uiLayers.length + " " + document.getElementById("activeChatBox").classList.contains("finding")'), 'false 0 false');
    });

    await step('older messages come from the server, page after page', async () => {
      S.messages.length = 0;
      for (let i = 1; i <= 620; i++) S.messages.push({ id: i, chat_id: CHAT_ID, from_user: i % 2 ? ME : HE, text: i % 200 === 5 ? `موعد الطبيب ${i}` : `رسالة ${i}`, msg_type: 'text', delivered: true, reactions: {}, created_at: new Date(Date.now() - (700 - i) * 3600e3).toISOString() });
      await openChat();
      await page.waitFor('hasOlderMsgs && !above.length', 'the last page');
      await openFind();
      await type('الطبيب');
      await page.waitFor('!hasOlderMsgs && !above.length', 'all of them');
      await sleep(300);
      assert.deepStrictEqual(await seen(), [5, 205, 405, 605].filter((x) => x <= 620));
      await E('closeChat(); 1');
      await sleep(400);
    });

    await step('in a group: who wrote it, when the message above it is folded away', async () => {
      S.groups.push({ id: 7, name: 'رحلة العائلة', code: 'GRP-7', owner: ME, members: [ME, HE], admins: [], rules: {}, speakers: [], muted: {}, is_temp: false, created_at: new Date().toISOString() });
      ['من يحضر الفحم؟', 'أنا أحضر الماء', 'والعصير أيضًا'].forEach((t, i) => S.messages.push({ id: 700 + i, chat_id: 'group_7', from_user: HE, text: t, msg_type: 'text', delivered: true, reactions: {}, created_at: new Date(Date.now() - 600e3 + i * 1000).toISOString() }));
      await E('loadGroups().then(function(){ return openGroup(7); }).then(function(){ return 1; })');
      await page.waitFor('document.querySelectorAll("#msgs [data-id]").length === 3', 'the group');
      await openFind();
      await type('عصير');
      assert.deepStrictEqual(await seen(), [702]);
      assert.strictEqual(await E(`getComputedStyle(document.querySelector('#msgs .hit .bub'), '::before').content`), '"سارة"');
      await E('closeChat(); 1');
    });

    assert.deepStrictEqual(page.getErrors(), [], 'errors in the console');
  } finally {
    if (page) await page.close();
    await mock.close();
  }
  console.log('find.js: all passed');
}

main().catch((err) => { console.error(err.stack || err); process.exit(1); });
