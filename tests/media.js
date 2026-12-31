'use strict';
/* What two people sent each other, on the page of one of them (js/media.js): what is found, in which kind, and what is left out */
const assert = require('assert');
const { startMockServers, CHAT_ID, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HE = 'frienduser', ME = 'testuser', DAY = 86400e3;
const SHOTS = process.env.SHOTS || '';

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
    // 70 old photos: more than one page
    for (let i = 0; i < 70; i++) say(S, 100 + i, 40, i % 2 ? ME : HE, '', { msg_type: 'image', attachment_url: `https://example.com/old${i}.png` });
    say(S, 1, 9, HE, 'شوفي هذا المكان https://example.com/Khan ومعه www.test.org/a.');
    say(S, 2, 9, ME, 'بدون رابط');
    say(S, 3, 8, ME, 'الموقع musabeh113.github.io/Our-Chat');
    say(S, 4, 6, HE, 'صورة من الشرفة', { msg_type: 'image', attachment_url: 'https://example.com/a.png' });
    say(S, 5, 6, ME, '', { msg_type: 'image', attachment_url: 'https://example.com/b.png' });
    say(S, 6, 5, HE, 'ملصق␟stkp', { msg_type: 'image', attachment_url: 'https://example.com/s.png' });
    say(S, 7, 5, HE, '', { msg_type: 'image', attachment_url: 'https://example.com/vo.png', view_once: true });
    say(S, 8, 5, HE, '', { msg_type: 'image', attachment_url: 'https://example.com/gone.png', expires_at: new Date(Date.now() - 3600e3).toISOString() });
    say(S, 9, 4, HE, '', { msg_type: 'video', attachment_url: 'https://example.com/a.mp4' });
    say(S, 10, 3, HE, '0:14', { msg_type: 'voice', attachment_url: 'https://example.com/a.webm' });
    say(S, 11, 2, ME, '1:05', { msg_type: 'voice', attachment_url: 'https://example.com/b.webm' });
    say(S, 12, 3, HE, 'قائمة المشتريات.pdf', { msg_type: 'file', attachment_url: 'https://example.com/b.pdf' });
    say(S, 13, 1, HE, 'رسالة عادية');
    say(S, 14, 1, ME, '☕ قهوة␟stk1␟majlis@1/gahwa', { msg_type: 'ax' });
    say(S, 15, 1, HE, 'تحية␟poll␟x', { msg_type: 'ax' });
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

    // Pictures that this browser can draw, in place of the ones on example.com that it cannot reach (only for the pictures of the screens)
    const paint = () => E(`(function(){
      var c=['#e9a23b','#2f6fd6','#3aa676','#d65b5b','#8a6be0','#4bb3c9'],i=0;
      document.querySelectorAll('.md-th img,.md-tile img:not(.ax-stk)').forEach(function(im){
        var k=document.createElement('canvas');k.width=k.height=60;var g=k.getContext('2d');
        g.fillStyle=c[i%6];g.fillRect(0,0,60,60);g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.arc(20+i*7%30,22,10,0,7);g.fill();i++;
        im.src=k.toDataURL();
      });return 1})()`);
    const shot = async (name) => { if (!SHOTS) return; await paint(); await sleep(250); await page.screenshot(`${SHOTS}/${name}.png`); };

    await step('the page of the person has the media, with the newest photos', async () => {
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector("#fmMedia .fm-media-row .md-th")', 'the media row');
      const pics = await E(`[].map.call(document.querySelectorAll('#fmMedia .md-th'), function (e) { return e.dataset.md; })`);
      assert.deepStrictEqual(pics, ['5', '4', '169', '168'], 'stickers, view-once and gone ones are left out');
      await shot('1-profile');
    });

    const kinds = () => E(`[].map.call(document.querySelectorAll('#mdKinds [data-kind]'), function (b) { return b.dataset.kind + ' ' + b.getAttribute('aria-pressed'); })`);
    const tap = async (k) => { await E(`document.querySelector('#mdKinds [data-kind="${k}"]').click(); 1`); await sleep(150); };
    const ids = (sel) => E(`[].map.call(document.querySelectorAll('#mdList ${sel}'), function (e) { return e.dataset.md || e.getAttribute('href'); })`);

    await step('a tap opens the five kinds, photos first', async () => {
      await E('document.querySelector("#fmMedia .fm-media-row").click(); 1');
      await page.waitFor('document.getElementById("mediaModal").classList.contains("on") && !!document.querySelector("#mdList .md-tile")', 'the sheet');
      assert.deepStrictEqual(await kinds(), ['image true', 'video false', 'voice false', 'link false', 'file false', 'sticker false']);
      const tiles = await ids('.md-tile');
      assert.deepStrictEqual(tiles.slice(0, 3), ['5', '4', '169']);
      assert.ok(tiles.indexOf('6') < 0 && tiles.indexOf('7') < 0 && tiles.indexOf('8') < 0, 'no sticker, view-once or gone photo');
      assert.strictEqual(tiles.length, 51, 'the first page: 60 files, 51 of them photos');
      assert.strictEqual(await E('!!document.querySelector("#mdList .md-more")'), true, 'there are older ones');
      await shot('2-photos');
    });

    await step('older photos come with «عرض الأقدم»', async () => {
      await E('document.querySelector("#mdList .md-more").click(); 1');
      await page.waitFor('!document.querySelector("#mdList .md-wait") && document.querySelectorAll("#mdList .md-tile").length > 51', 'the older page');
      assert.strictEqual((await ids('.md-tile')).length, 72);
      assert.strictEqual(await E('!!document.querySelector("#mdList .md-more")'), false, 'nothing older');
    });

    await step('videos, voice notes, links and files', async () => {
      await tap('video');
      assert.deepStrictEqual(await ids('.md-tile'), ['9']);
      await tap('voice');
      assert.deepStrictEqual(await ids('.md-pl'), ['11', '10']);
      const voice = await E(`[].map.call(document.querySelectorAll('#mdList .md-rt'), function (e) { return e.textContent; })`);
      assert.ok(/أنت/.test(voice[0]) && /١:٠٥/.test(voice[0]), voice[0]);
      await shot('3-voice');
      await tap('link');
      await page.waitFor('!document.querySelector("#mdList .md-wait")', 'the links');
      assert.deepStrictEqual(await ids('a.md-row'), ['https://musabeh113.github.io/Our-Chat', 'https://example.com/Khan', 'https://www.test.org/a']);
      assert.deepStrictEqual(await E(`[].map.call(document.querySelectorAll('#mdList a.md-row'), function (a) { return a.target + ' ' + a.rel; })[0]`), '_blank noopener noreferrer');
      await shot('4-links');
      await tap('file');
      assert.deepStrictEqual(await ids('.md-row'), ['12']);
      assert.ok(/قائمة المشتريات\.pdf/.test(await E('document.querySelector("#mdList .md-row b").textContent')));
      await shot('5-files');
      await tap('sticker');
      assert.deepStrictEqual(await ids('.md-tile'), ['14', '6'], 'the stickers of the add-ons and the ones a person made, and no other add-on message');
      assert.ok((await E('document.querySelector("#mdList .md-tile img").getAttribute("src")')).indexOf('packs/majlis/1/gahwa') >= 0);
      await shot('7-stickers');
    });

    await step('a photo opens in the viewer, a video in its own window', async () => {
      await tap('image');
      await E('document.querySelector("#mdList .md-tile").click(); 1');
      await page.waitFor('document.getElementById("lightbox").classList.contains("on")', 'the viewer');
      assert.strictEqual(await E('document.getElementById("lbImg").getAttribute("src")'), 'https://example.com/b.png');
      await E('history.back(); 1'); await sleep(400);
      assert.strictEqual(await E('document.getElementById("lightbox").classList.contains("on")'), false);
      assert.strictEqual(await E('document.getElementById("mediaModal").classList.contains("on")'), true, 'back closes only the viewer');
      await tap('video');
      await E('document.querySelector("#mdList .md-tile").click(); 1');
      await page.waitFor('document.getElementById("mdView").classList.contains("on")', 'the video');
      assert.strictEqual(await E('document.getElementById("mdVideo").getAttribute("src")'), 'https://example.com/a.mp4');
      await E('history.back(); 1'); await sleep(400);
      assert.strictEqual(await E('document.getElementById("mdVideo").hasAttribute("src")'), false, 'the video stops');
    });

    await step('back closes the sheet, and the page of the person is still there', async () => {
      await E('history.back(); 1'); await sleep(400);
      assert.strictEqual(await E('document.getElementById("mediaModal").classList.contains("on")'), false);
      assert.strictEqual(await E('document.getElementById("friendModal").classList.contains("on")'), true);
    });

    await step('a chat with nothing in it says so', async () => {
      S.messages.length = 0;
      await E('closeFriendModal(); openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector("#fmMedia .fm-media-row")', 'the media row');
      await sleep(400);
      assert.strictEqual(await E('document.querySelectorAll("#fmMedia .md-th").length'), 0);
      await E('document.querySelector("#fmMedia .fm-media-row").click(); 1');
      await page.waitFor('!!document.querySelector("#mdList .empty-state")', 'the empty sheet');
      assert.strictEqual(await E('document.querySelector("#mdList .empty-state p").textContent'), 'لا توجد صور بينكما بعد.');
      await tap('sticker');
      await page.waitFor('!!document.querySelector("#mdList .empty-state")', 'no stickers');
      assert.strictEqual(await E('document.querySelector("#mdList .empty-state p").textContent'), 'لا توجد ملصقات بينكما بعد.');
      await tap('link');
      await page.waitFor('!!document.querySelector("#mdList .empty-state")', 'no links');
      await shot('6-empty');
    });

    assert.deepStrictEqual(page.getErrors(), []);
  } finally {
    if (page) await page.close();
    await mock.close();
  }
}

main().then(() => console.log('media: all passed'), (e) => { console.error(e); process.exit(1); });
