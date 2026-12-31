'use strict';
/* Adding people by phone number (js/phone.js and Door in js/family.js): one field for a number, an e-mail and a code, the contacts of the phone,
   my own number with a code that comes to it, and the requests that wait for my answer */
const assert = require('assert');
const { startMockServers, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

async function main() {
  const mock = await startMockServers();
  const S = mock.state;
  const P = S.phones;
  let page = null;
  try {
    P.book = {
      '+971502222222': { code: 'FAM-SAEED', name: 'سعيد' },
      '+971503333333': { code: 'FAM-UMKHD', name: 'أم خالد' },
      '+971504444444': { code: 'FAM-PEER01', name: 'سارة' },
      '+251911223344': { code: 'FAM-MERYM', name: 'መርየም' },
      'noor@example.com': { code: 'FAM-NOOR1', name: 'نور' },
      code: { code: 'FAM-AB12C', name: 'بدر' },
    };
    page = await launchMobilePage({ mockOrigin: mock.mockOrigin, mockWsOrigin: mock.mockWsOrigin, initLang: 'ar' });
    const E = (x) => page.evalJS(x);
    const text = (id) => E(`(document.getElementById('${id}').innerText || '').trim()`);
    const shown = (sel) => E(`(function(){ var e = document.querySelector('${sel}'); return !!e && e.getClientRects().length > 0; })()`);
    const write = async (id, words) => { await E(`(function(){ var f = document.getElementById('${id}'); f.value = ${JSON.stringify(words)}; f.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`); await sleep(120); };
    const enter = async () => {
      await page.goto(`${mock.appUrl}/index.html`);
      await page.waitFor('document.getElementById("app").classList.contains("on") && !!document.querySelector("#tgChatList .chat-item")', 'the chats');
      await sleep(500);
    };
    const add = async () => { await E('openAddFriendModal("code"); 1'); await sleep(250); };
    const send = async () => { await E('document.getElementById("btnAddFriend").click(); 1'); await sleep(350); };
    const toasts = () => E('[].map.call(document.querySelectorAll(".toast"), function (t) { return t.innerText.trim(); }).join("|")');
    /* what the app would open in another window */
    const watch = () => E('window.__went = []; window.open = function (u) { __went.push(u); return {}; }; 1');

    await page.goto(`${mock.appUrl}/index.html`);
    await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden)")', 'the sign-in page');
    await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
    await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login visible');
    await page.type('#i-lu', 'testuser');
    await page.type('#i-lp', TEST_PASSWORD);
    await page.click('#btnLogin');
    await page.waitFor('document.getElementById("app").classList.contains("on") && !!document.querySelector("#tgChatList .chat-item")', 'the chats');
    await sleep(600);
    /* The numbers below are written for a phone in the Emirates. Without this the machine that runs the test decides (its language and time zone) */
    await E("localStorage.setItem('phone_cc', 'AE'); 1");

    await step('as long as the numbers are not open: a code or an e-mail, and nothing about numbers', async () => {
      await add();
      assert.strictEqual(await text('afLbl'), 'كوده أو بريده');
      for (const s of ['#afKeys', '#afContacts', '#afMine', '#phoneSec', '#afCountry', '.ask-card']) assert.strictEqual(await shown(s), false, s);
      await write('i-fc', '0502222222');
      assert.strictEqual(await text('afGo'), 'أرسل طلب إضافة');
      await send();
      assert.ok((await text('m-friend')).includes('لم نعثر على أحد بهذا الكود'));
      await write('i-fc', 'fam-ab12c');
      assert.strictEqual(await text('afGo'), 'أرسل طلب إضافة');
      await send();
      await page.waitFor('document.getElementById("m-friend").innerText.indexOf("أُرسل طلبك إلى بدر") >= 0', 'a request by code, and nobody added');
      assert.deepStrictEqual(P.asked, ['FAM-AB12C']);
      assert.strictEqual(await E('myFriends.indexOf("FAM-AB12C")'), -1);
      await write('i-fc', 'Noor@example.com');
      assert.ok((await text('afHint')).includes('بريد إلكتروني محفوظ في حسابك'));
      await send();
      await page.waitFor('document.getElementById("m-friend").innerText.indexOf("أُرسل طلبك إلى نور") >= 0', 'a request by e-mail');
      assert.deepStrictEqual(P.asked, ['FAM-AB12C', 'FAM-NOOR1']);
      assert.strictEqual(await E('myFriends.indexOf("FAM-NOOR1")'), -1);
      assert.deepStrictEqual(await E('[askedTook("FAM-NOOR1"), askedTook("FAM-NOOR1")]'), [true, false], 'when she says yes: «قبل طلبك», once');
      P.asks = [{ id: 31, code: 'FAM-NOOR1', name: 'نور', how: 'code' }];
      await write('i-fc', 'FAM-NOOR1');
      await send();
      await page.waitFor('myFriends.indexOf("FAM-NOOR1") >= 0 && !document.getElementById("addFriendModal").classList.contains("on")', 'she had asked me first: friends at once');
      P.asks = [{ id: 32, code: 'FAM-KHLD1', name: 'خالد', how: 'code' }];
      await E('askDoor(); 1');
      await page.waitFor('!!document.querySelector("#tgChatList .ask-card")', 'the card of a request by code');
      assert.ok((await E('document.querySelector("#tgChatList .ask-card").innerText')).includes('FAM-KHLD1'), 'it shows the code of whoever asks');
      P.asks = []; P.asked = [];
      await E('askDoor(); 1');
      await page.waitFor('!document.querySelector("#tgChatList .ask-card")', 'gone');
      await E('openAddFriendModal("code"); 1');
      await sleep(250);
      assert.strictEqual(await E('!!window.Phone'), false, 'the file of the numbers is not here for nothing');
    });

    P.open = true;
    await enter();

    await step('one field: what it holds says what the button does', async () => {
      await watch();
      await add();
      assert.strictEqual(await text('afLbl'), 'رقم هاتفه أو بريده أو كوده');
      await page.waitFor('!!window.Phone', 'the file of the numbers');
      for (const [words, go, land] of [['050 222 2222', 'أرسل طلب إضافة', true], ['+971 50 222 2222', 'أرسل طلب إضافة', false], ['٠٥٠', 'أرسل طلب إضافة', true], ['a@b.co', 'أرسل طلب إضافة', false], ['FAM-AB12C', 'أرسل طلب إضافة', false], ['', 'إضافة', false]]) {
        await write('i-fc', words);
        assert.strictEqual(await text('afGo'), go, words);
        assert.strictEqual(await shown('#afCc'), land, 'the country: ' + words);
      }
      await write('i-fc', '0911 22 33 44');
      await E('document.getElementById("afCc").value = "ET"; 1');
      await send();
      assert.deepStrictEqual(P.asked.splice(0), ['FAM-MERYM'], 'a number of another country');
      await E('closeAddFriendModal(); 1');
      await add();
      await write('i-fc', '050');
      assert.strictEqual(await E('document.getElementById("afCc").value'), await E('(function(){ Phone.country("050"); return document.querySelector("#afCc option[selected]").value; })()'), 'the next one is from here again');
      const keys = () => E('[document.getElementById("i-fc").inputMode, document.getElementById("afKeys").textContent].join()');
      if (await E('isTouch()')) {
        assert.strictEqual(await keys(), 'tel,ABC');
        await E('document.getElementById("afKeys").click(); 1');
        assert.strictEqual(await keys(), 'text,123');
        await E('document.getElementById("afKeys").click(); 1');
      }
    });

    await step('numbers however people write them', async () => {
      for (const [raw, cc, want] of [
        ['0501234567', 'AE', '+971501234567'], ['050-123 4567', 'AE', '+971501234567'], ['٠٥٠١٢٣٤٥٦٧', 'AE', '+971501234567'], ['501234567', 'AE', '+971501234567'], ['00971501234567', 'AE', '+971501234567'],
        ['+971 50 123 4567', 'ET', '+971501234567'], ['971501234567', 'AE', '+971501234567'], ['+971 (0)50 123 4567', 'AE', '+971501234567'], ['\u202a+971 50 123 4567\u202c', 'AE', '+971501234567'], ['04 123 4567', 'AE', '+97141234567'],
        ['0911223344', 'ET', '+251911223344'], ['251911223344', 'ET', '+251911223344'], ['33123456', 'BH', '+97333123456'], ['97333123456', 'BH', '+97333123456'], ['9123456789', 'IN', '+919123456789'], ['919123456789', 'IN', '+919123456789'],
        ['010 0123 4567', 'EG', '+201001234567'], ['02 1234 5678', 'IT', '+390212345678'], ['07 12 34 56 78', 'CI', '+2250712345678'], ['202 555 0123', 'US', '+12025550123'], ['1 202 555 0123', 'US', '+12025550123'],
        ['050123', 'AE', ''], ['05012345678', 'AE', ''], ['', 'AE', ''], ['abc', 'AE', ''], ['+1', 'AE', ''],
      ]) assert.strictEqual(await E(`Phone.full(${JSON.stringify(raw)}, '${cc}')`), want, `${raw} (${cc})`);
      assert.deepStrictEqual(await E('["+971501234567", "+97333123456", "+12025550123", "+97141234567"].map(Phone.show)'), ['+971 50 123 4567', '+973 3312 3456', '+1 202 555 0123', '+971 4123 4567']);
    });

    await step('asking by a number: nobody is added by it alone', async () => {
      await write('i-fc', '050 222 2222');
      await send();
      assert.ok((await text('m-friend')).includes('أُرسل الطلب ✓'));
      assert.strictEqual(await E('document.getElementById("i-fc").value'), '');
      assert.strictEqual(await E('myFriends.indexOf("FAM-SAEED")'), -1);
      assert.deepStrictEqual(P.asked, ['FAM-SAEED']);
      await write('i-fc', '055 987 6543');
      await send();
      assert.ok((await text('m-friend')).includes('لا نجد أحدًا بهذا الرقم'));
      await E('document.querySelector("#m-friend button").click(); 1');
      const went = await E('__went[0]');
      assert.ok(went.startsWith('https://wa.me/971559876543?text='), went);
      assert.ok(decodeURIComponent(went).includes('?add=FAM-TEST01'), 'the invitation brings them to me');
      await write('i-fc', '050');
      await send();
      assert.ok((await text('m-friend')).includes('هذا الرقم ناقص'));
      P.many = true;
      await write('i-fc', '050 222 2222');
      await send();
      assert.ok((await text('m-friend')).includes('أكمل غدًا'));
      P.many = false;
      P.asks = [{ id: 3, code: 'FAM-UMKHD', name: 'أم خالد' }];
      await write('i-fc', '050 333 3333');
      await send();
      await page.waitFor('myFriends.indexOf("FAM-UMKHD") >= 0 && activeFCode === "FAM-UMKHD"', 'she had asked already, so they are friends');
      await E('closeChat(); 1');
      await sleep(300);
    });

    await step('the contacts of the phone: who is here, who is not, and nobody else', async () => {
      await E(`window.ContactsManager = window.ContactsManager || function () {}; Object.defineProperty(navigator, 'contacts', { configurable: true, value: { select: function (what, how) { window.__picked = [what, how]; return Promise.resolve([
        { name: ['خالي سعيد'], tel: ['050 222 2222'] }, { name: ['مريم'], tel: ['04 111 1111', '+251 91 122 3344'] }, { name: ['سارة'], tel: ['0504444444', '0504444444'] },
        { name: ['عبدالرحمن <b>ناصر</b>'], tel: ['055 987 6543'] }, { name: ['بلا رقم'], tel: [] }, { name: [], tel: ['0561112223'] }]); } } }); 1`);
      await add();
      assert.strictEqual(await shown('#afContacts'), true);
      await E('document.querySelector("#afContacts button").click(); 1');
      await page.waitFor('!!document.querySelector("#phonePick .pc-row")', 'the list');
      assert.deepStrictEqual(await E('__picked'), [['name', 'tel'], { multiple: true }]);
      const list = () => E(`[].map.call(document.querySelectorAll('#phonePick .pc-h, #phonePick .pc-row'), function (r) { return r.className === 'pc-h' ? '# ' + r.innerText : r.querySelector('b').innerText + ' > ' + (r.querySelector('button, .pc-done').innerText); })`);
      assert.deepStrictEqual(await list(), ['# في دردشتنا الآن', 'مريم > أضف', 'خالي سعيد > أُرسل الطلب ✓', 'سارة > مراسلة', '# ليسوا هنا بعد', '+971 56 111 2223 > دعوة', 'عبدالرحمن <b>ناصر</b> > دعوة']);
      await E('document.querySelector("#phonePick .pc-row button").click(); 1');
      await page.waitFor('document.querySelectorAll("#phonePick .pc-done").length === 2', 'she is asked');
      assert.deepStrictEqual(P.asked, ['FAM-SAEED', 'FAM-MERYM'], 'by the number that is here');
      await E('__went = []; [].filter.call(document.querySelectorAll("#phonePick button"), function (b) { return b.innerText === "دعوة"; })[1].click(); 1');
      assert.ok((await E('__went[0]')).startsWith('https://wa.me/971559876543?'));
      await E('[].filter.call(document.querySelectorAll("#phonePick button"), function (b) { return b.innerText === "مراسلة"; })[0].click(); 1');
      await page.waitFor('activeFCode === "FAM-PEER01"', 'the chat with a friend');
      await E('closeChat(); 1');
      await sleep(300);
    });

    const human = () => E('window.grecaptcha = { render: function (el, o) { window.__asked = o; return 5; }, execute: function (id) { setTimeout(function () { __asked.callback(window.__robot ? "robot" : "human"); }, 30); } }; 1');
    const have = 'document.getElementById("phOn") && document.getElementById("phOn").getClientRects().length >= 0 && !!document.querySelector("#phoneSheet .ph-have")';

    await step('my own number: a code comes to it', async () => {
      await E('toggleMyProfile(true, "account"); 1');
      await sleep(300);
      assert.strictEqual(await shown('#phoneSec'), true);
      assert.strictEqual(await text('phoneBtn'), 'أضفه');
      await E('document.getElementById("phoneBtn").click(); 1');
      await page.waitFor('!!document.getElementById("phNo")', 'the page for the number');
      await human();
      const go = async (n) => { await E(`document.getElementById("phNo").value = ${JSON.stringify(n)}; document.getElementById("phGo").click(); 1`); await sleep(450); };
      await go('04 123 4567');
      assert.ok((await text('phMsg')).includes('رقم هاتف محمول'), 'no message reaches a landline');
      P.key = '';
      await go('050 123 4567');
      assert.ok((await text('phMsg')).includes('لم نستطع إرسال الرمز الآن') && (await text('phMsg')).includes('NO_KEY'), 'whoever sets it up sees why');
      P.key = 'SITE';
      await E('__robot = 1; 1');
      await go('050 123 4567');
      assert.ok((await text('phMsg')).includes('لست برنامجًا'));
      assert.strictEqual(P.sms.length, 0);
      P.full = true;
      await E('__robot = 0; 1');
      await go('050 123 4567');
      assert.ok((await text('phMsg')).includes('انتهت رموز اليوم'));
      P.full = false;
      await go('050 123 4567');
      await page.waitFor('!!document.getElementById("phCode")', 'the page for the code');
      assert.strictEqual(await E('__asked.sitekey + " " + __asked.size'), 'SITE invisible');
      assert.deepStrictEqual(P.sms.map((x) => x.to + ' ' + x.lang), ['+971501234567 ar']);
      assert.ok((await E('document.getElementById("phoneSheet").innerText')).includes('+971 50 123 4567'));
      assert.strictEqual(await E('document.getElementById("phAgain").disabled'), true, 'not two in a row');
      assert.strictEqual(await E('document.getElementById("phCode").autocomplete'), 'one-time-code');
    });

    await step('the check of Google: its file, the pictures that somebody closes, and the strict one', async () => {
      const go = () => E('document.getElementById("phGo").click(); 1');
      const free = '(function(){ var b = document.getElementById("phGo"); return !!b && !b.disabled; })()';
      await E('document.getElementById("phOther").click(); document.getElementById("phNo").value = "0501234567"; window.grecaptcha = undefined; window.__src = ""; window.__add = document.head.appendChild; document.head.appendChild = function (s) { if (/google/.test(s.src || "")) { __src = s.src; return s; } return __add.call(document.head, s); }; 1');
      await go();
      await page.waitFor('!!__src', 'the file');
      assert.strictEqual(await E('__src'), 'https://www.google.com/recaptcha/api.js?render=explicit&hl=ar&onload=phoneHuman');
      await E(`window.grecaptcha = { render: function (el, o) { window.__asked = o; return 5; }, execute: function () {
        var d = document.createElement('div'); d.id = 'pics'; d.innerHTML = '<iframe src="about:blank?/bframe"></iframe>'; document.body.appendChild(d); } }; phoneHuman(); 1`);
      await sleep(900);
      assert.strictEqual(await E(free), false, 'it waits for the pictures');
      await E('document.getElementById("pics").style.visibility = "hidden"; 1');
      await page.waitFor(free, 'closed without choosing: the button is back', 5000);
      assert.strictEqual(await text('phMsg'), '');
      P.strict = true;
      await E('document.getElementById("pics").remove(); window.grecaptcha = undefined; __src = ""; 1');
      await go();
      await page.waitFor('!!__src', 'the other file');
      assert.strictEqual(await E('__src'), 'https://www.google.com/recaptcha/enterprise.js?render=SITE&hl=ar&onload=phoneHuman');
      await E('window.grecaptcha = { enterprise: { ready: function (f) { f(); }, execute: function (k, o) { window.__strict = k + " " + o.action; return Promise.resolve("human"); } } }; phoneHuman(); 1');
      await page.waitFor('!!document.getElementById("phCode")', 'the page for the code');
      assert.strictEqual(await E('__strict'), 'SITE sendVerificationCode');
      P.strict = false;
      await E('document.head.appendChild = __add; 1');
      await human();
    });

    await step('the code: a wrong one, the way back to it, and the right one', async () => {
      await write('phCode', '111111');
      await sleep(300);
      assert.ok((await text('phMsg')).includes('الرمز غير صحيح'));
      assert.strictEqual(await E('Phone.busy()'), true, 'a new version waits');
      await E('hideModal("phoneSheet"); 1');
      await sleep(200);
      assert.strictEqual(await E('Phone.busy()'), false);
      await enter();
      assert.strictEqual(await E('!!document.getElementById("phCode")'), false, 'closed by themselves: it does not come back by itself');
      await E('openMyPhone(); 1');
      await page.waitFor('!!document.getElementById("phCode")', 'but it still waits for the code');
      await page.goto(`${mock.appUrl}/index.html`);      // the phone closed the app while they read the message
      await page.waitFor('!!document.getElementById("phCode") && Phone.busy()', 'the page for the code opens again');
      await write('phCode', '١٢٣٤٥٦');
      await page.waitFor(have, 'the number is mine');
      assert.strictEqual(P.mine, '+971501234567');
      assert.ok((await E('document.querySelector("#phoneSheet .ph-have").innerText')).includes('567'));
      assert.strictEqual(await E('document.getElementById("phoneSheet").innerText.indexOf("50 123")'), -1, 'the number itself is not kept');
    });

    await step('whether people find me by it, and deleting it', async () => {
      assert.strictEqual(await E('document.getElementById("phOn").checked'), true);
      await E('document.getElementById("phOn").click(); 1');
      await sleep(300);
      assert.strictEqual(P.findable, false);
      await E('hideModal("phoneSheet"); openMyPhone(); 1');
      await sleep(200);
      assert.strictEqual(await E('document.getElementById("phOn").checked'), false);
      await E('document.getElementById("phDrop").click(); 1');
      await sleep(250);
      await E('dlgAnswer(true); 1');
      await sleep(400);
      assert.strictEqual(P.mine, '');
      assert.strictEqual(await E('document.getElementById("phoneSheet").classList.contains("on")'), false);
      assert.strictEqual(await E('document.getElementById("phoneBtn").textContent'), 'أضفه');
    });

    await step('somebody asks to add me while the app is open', async () => {
      P.asks = [{ id: 11, code: 'FAM-MOHD1', name: 'محمد' }];
      await E('openChat("FAM-PEER01"); 1');
      await sleep(500);
      mock.tell('global_unread_testuser', 'fask', {});
      await page.waitFor('Door.asks.length === 1', 'the app heard of it');
      await sleep(200);
      assert.ok((await toasts()).includes('محمد يريد إضافتك'), await toasts());
      await E('showAsks(); 1');
      await page.waitFor('!!document.querySelector("#tgChatList .ask-card") && document.querySelector("#tgChatList .ask-card").getClientRects().length > 0', 'the card');
      assert.ok((await E('document.querySelector(".ask-card").innerText')).replace(/\s+/g, ' ').startsWith('محمد يريد إضافتك عنده رقم هاتفك اقبل لا، شكرًا احظره'));
      assert.strictEqual(await E('myFriends.indexOf("FAM-MOHD1")'), -1, 'not before I say yes');
    });

    await step('yes, no, and blocking', async () => {
      P.asks.push({ id: 12, code: 'FAM-NOPE1', name: 'فلان' }, { id: 13, code: 'FAM-BAD01', name: 'مزعج' }, { id: 14, code: 'FAM-LAST1', name: 'علي' });
      await E('askDoor(); 1');
      await page.waitFor('Door.asks.length === 4', 'four wait');
      await sleep(250);
      assert.ok((await E('document.querySelector(".ask-more").innerText')).includes('٣ طلبات أخرى'));
      const press = async (n) => { await E(`document.querySelectorAll('.ask-card button')[${n}].click(); 1`); await sleep(500); };
      const who = () => E('(document.querySelector(".ask-card b span") || {}).innerText || ""');
      await press(0);
      await page.waitFor('myFriends.indexOf("FAM-MOHD1") >= 0', 'friends');
      assert.ok((await E('document.getElementById("tgChatList").innerText')).includes('محمد'));
      assert.strictEqual(await who(), 'فلان');
      await press(1);
      assert.strictEqual(await who(), 'مزعج');
      assert.strictEqual(await E('myFriends.indexOf("FAM-NOPE1")'), -1);
      await press(2);
      await E('dlgAnswer(false); 1');
      await sleep(300);
      assert.strictEqual(await who(), 'مزعج', 'not blocked after all');
      await press(2);
      await E('dlgAnswer(true); 1');
      await sleep(600);
      assert.strictEqual(await E('isBlocked("FAM-BAD01")'), true);
      assert.deepStrictEqual(P.asks.map((a) => a.id), [14]);
      assert.strictEqual(await who(), 'علي');
    });

    await step('the card is there at once when the app opens again, and gone when it was answered elsewhere', async () => {
      await sleep(1700);      // the note of the phone is written (offline.js)
      S.hold.friend_door = 1500;
      P.asks = [];
      await page.goto(`${mock.appUrl}/index.html`);
      await page.waitFor('!!document.querySelector("#tgChatList .ask-card")', 'the card', 1400);
      await page.waitFor('!document.querySelector("#tgChatList .ask-card")', 'gone', 5000);
      S.hold = {};
    });

    await step('while it is tried out: the number is kept without a code, marked, and never somebody else\'s', async () => {
      P.nocode = true; P.mine = ''; P.sms = [];
      await E('askDoor().then(function(){ openMyPhone(); }); 1');
      await page.waitFor('!!document.getElementById("phNo")', 'the page for the number');
      assert.strictEqual(await E('document.getElementById("phGo").innerText.trim()'), 'احفظ رقمي');
      await E('document.getElementById("phNo").value = "050 222 2222"; document.getElementById("phGo").click(); 1');
      await page.waitFor('document.getElementById("phMsg").innerText.indexOf("حساب آخر") >= 0', 'somebody else has it');
      assert.strictEqual(P.mine, '');
      await E('document.getElementById("phNo").value = "050 777 7777"; document.getElementById("phGo").click(); 1');
      await page.waitFor('!!document.querySelector("#phoneSheet .ph-have")', 'kept');
      assert.strictEqual(P.mine, '+971507777777');
      assert.deepStrictEqual(P.sms, [], 'no message went out');
      assert.strictEqual(await E('!!document.getElementById("phCode")'), false);
      assert.ok((await E('document.querySelector("#phoneSheet .ph-have").innerText')).includes('غير مؤكد'));
      await E('hideModal("phoneSheet"); 1');
      P.nocode = false;
    });

    const errs = page.getErrors();
    assert.deepStrictEqual(errs, [], 'no errors on the way');
    console.log('phone numbers: all passed');
  } finally {
    if (page) await page.close();
    await mock.close();
  }
}

main().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});
