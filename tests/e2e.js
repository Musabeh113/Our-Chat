'use strict';

const { startMockServers, CHAT_ID } = require('./mock-server');
const { launchMobilePage } = require('./cdp');
const { runAllGamesSuite, closeGameModal } = require('./games');

const SPECS = [
  {
    lang: 'ar',
    dir: 'rtl',
    loginBtn: 'لدي حساب، تسجيل الدخول',
    chatsTab: 'المحادثات',
    msgPlaceholder: 'اكتب رسالتك…',
    sendLbl: 'إرسال',
    sampleMsg: 'مرحبا من الاختبار الآلي',
    callTitle: 'مكالمة صوتية',
    callRinging: 'يرن',
    xoTurn: 'دورك (X)',
  },
  {
    lang: 'en',
    dir: 'ltr',
    loginBtn: 'I have an account, sign in',
    chatsTab: 'Chats',
    msgPlaceholder: 'Type a message…',
    sendLbl: 'Send',
    sampleMsg: 'Hello from automated test',
    callTitle: 'Voice call',
    callRinging: 'Ringing',
    xoTurn: 'Your turn (X)',
  },
  {
    lang: 'am',
    dir: 'ltr',
    loginBtn: 'መለያ አለኝ፣ ግባ',
    chatsTab: 'ውይይቶች',
    msgPlaceholder: 'መልዕክት ይጻፉ…',
    sendLbl: 'ላክ',
    sampleMsg: 'ሰላም ከራስ-ሰር ሙከራ',
    callTitle: 'የድምጽ ጥሪ',
    callRinging: 'እየደወለ',
    xoTurn: 'የእርስዎ ተራ (X)',
  },
];

function assert(cond, msg) {
  if (!cond) throw new Error('Assertion failed: ' + msg);
}

async function waitForMock(checkFn, label, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (checkFn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for mock condition: ${label}`);
}

async function runStep(lang, stepName, fn, logs) {
  const start = Date.now();
  try {
    await fn();
    logs.push({ err: false, text: `  PASS [${lang}] ${stepName} (${Date.now() - start}ms)` });
  } catch (err) {
    logs.push({ err: true, text: `  FAIL [${lang}] ${stepName} (${Date.now() - start}ms): ${err.message}` });
    throw err;
  }
}

async function runLanguage(spec) {
  const logs = [{ err: false, text: `\n=== Language: ${spec.lang} (${spec.dir}) ===` }];
  const mock = await startMockServers();
  let page = null;
  let error = null;

  try {
    page = await launchMobilePage({
      mockOrigin: mock.mockOrigin,
      mockWsOrigin: mock.mockWsOrigin,
      initLang: spec.lang,
    });

    await runStep(spec.lang, 'open_app', async () => {
      await page.goto(`${mock.appUrl}/index.html`);
      await page.waitFor(
        '!!document.querySelector("#pg-welcome:not(.hidden)") && !document.documentElement.classList.contains("has-session")',
        'welcome screen visible'
      );
      const docState = await page.evalJS('({ lang: document.documentElement.lang, dir: document.documentElement.dir })');
      assert(docState.lang === spec.lang, `expected lang=${spec.lang}, got ${docState.lang}`);
      assert(docState.dir === spec.dir, `expected dir=${spec.dir}, got ${docState.dir}`);

      if (spec.lang !== 'ar') {
        await page.waitFor(
          `window.APP_TR_LANG === ${JSON.stringify(spec.lang)} && window.i18nOn === true`,
          `i18n pack ${spec.lang} loaded`
        );
      }

      await page.waitFor(
        `(function(){ var b = document.querySelector("#pg-welcome button[onclick*=\\"pg('login')\\"]"); return b && b.textContent.includes(${JSON.stringify(spec.loginBtn)}); })()`,
        `login button text "${spec.loginBtn}"`
      );

      const overflow = await page.evalJS('({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })');
      assert(overflow.sw <= overflow.iw + 2, `horizontal overflow on welcome: scrollWidth=${overflow.sw}, innerWidth=${overflow.iw}`);
    }, logs);

    await runStep(spec.lang, 'login', async () => {
      await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
      await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login form visible');
      await page.type('#i-lu', 'testuser');
      await page.type('#i-lp', 'TestPass1234');
      await page.click('#btnLogin');

      await page.waitFor(
        '!!document.querySelector("#app.on") && getComputedStyle(document.getElementById("auth")).display === "none"',
        'app shell opened'
      );
      await page.waitFor(
        `!!document.querySelector('#tgChatList .chat-item[data-chat="${CHAT_ID}"]')`,
        'friend chat item visible'
      );
      await page.waitFor(
        `(function(){ var t = document.getElementById("tab-chats"); return t && t.textContent.includes(${JSON.stringify(spec.chatsTab)}); })()`,
        `chats tab translated to "${spec.chatsTab}"`
      );
    }, logs);

    await runStep(spec.lang, 'send_message', async () => {
      await page.click(`#tgChatList .chat-item[data-chat="${CHAT_ID}"]`);
      await page.waitFor(
        '!!document.querySelector("#activeChatBox:not(.hidden)") && (document.getElementById("chat-title") || {}).textContent.includes("سارة")',
        'active chat opened with سارة'
      );
      await page.waitFor(
        `(document.getElementById("i-msg") || {}).placeholder === ${JSON.stringify(spec.msgPlaceholder)}`,
        `composer placeholder "${spec.msgPlaceholder}"`
      );

      await page.type('#i-msg', spec.sampleMsg);
      await page.waitFor(
        `(function(){ var b = document.getElementById("mainActBtn"), l = document.getElementById("mainActLbl"); return b && b.dataset.mode === "send" && l && l.textContent.trim() === ${JSON.stringify(spec.sendLbl)}; })()`,
        `send button mode and label "${spec.sendLbl}"`
      );

      await page.click('#mainActBtn');

      await page.waitFor(
        `(function(){
          var ta = document.getElementById("i-msg");
          if (!ta || ta.value !== "") return false;
          var els = document.querySelectorAll("#msgs .mwrap.me:not([data-pending]):not([data-failed])");
          for (var i = 0; i < els.length; i++) {
            if (els[i].textContent.includes(${JSON.stringify(spec.sampleMsg)})) return true;
          }
          return false;
        })()`,
        'message delivered in DOM and composer cleared',
        10000
      );

      const inserted = mock.getInsertedMessages();
      const match = inserted.find(
        (m) => m.chat_id === CHAT_ID && m.msg_type === 'text' && m.text === spec.sampleMsg
      );
      assert(!!match, `message "${spec.sampleMsg}" not recorded by mock server`);
    }, logs);

    /* the add-ons were the last thing looked at in the store */
    await runStep(spec.lang, 'share_a_game', async () => {
      await page.waitFor('typeof storeSetStoreTab === "function"', 'games.js loaded');
      const on = 'document.getElementById("gamesModal").classList.contains("on")';
      await page.evalJS('openGamesModal(); storeSetStoreTab("addons"); hideModal("gamesModal"); 1');
      await page.waitFor('!uiLayers.includes("modal:gamesModal") && !dropTimer && !onTheWayBack', 'the store is closed');
      await page.evalJS('shareGameFromChat(); 1');
      await page.waitFor(`${on} && document.querySelectorAll("#storeGamesList .store-app-card").length > 0`, 'the store is open');
      assert(await page.evalJS('document.getElementById("storeGamesSection").getClientRects().length > 0 && !document.getElementById("storeStickersTab").getClientRects().length'), 'the games are shown, not the add-ons');
      await page.evalJS('hideModal("gamesModal"); 1');
      await page.waitFor(`!${on} && !dropTimer && !onTheWayBack`, 'closed again');
    }, logs);

    await runStep(spec.lang, 'call_screen', async () => {
      await page.click('#callAudioBtn');
      await page.waitFor(
        `(function(){
          var ov = document.getElementById("callOverlay");
          if (!ov || !ov.classList.contains("on")) return false;
          var r = ov.getBoundingClientRect();
          return r.width >= 300 && r.height >= 500;
        })()`,
        'call overlay visible'
      );
      const peerName = await page.evalJS('(document.getElementById("callPeerName") || {}).textContent || ""');
      assert(peerName.includes('سارة'), `expected callPeerName to include سارة, got "${peerName}"`);

      await page.waitFor(
        `(document.getElementById("callTitle") || {}).textContent.includes(${JSON.stringify(spec.callTitle)})`,
        `callTitle includes "${spec.callTitle}"`
      );
      await page.waitFor(
        `(document.getElementById("callStatus") || {}).textContent.includes(${JSON.stringify(spec.callRinging)})`,
        `callStatus includes "${spec.callRinging}"`
      );
      await page.waitFor(
        `!!document.querySelector("#callActs .ctrl-btn.hang") && document.querySelectorAll("#callActs .ctrl-btn").length >= 4`,
        'call control buttons visible'
      );

      await waitForMock(
        () => mock.getBroadcasts().some((m) => m && m.payload && m.payload.type === 'offer'),
        'call offer signal broadcast'
      );

      await page.click('#callActs .ctrl-btn.hang');
      await page.waitFor(
        '!document.getElementById("callOverlay").classList.contains("on")',
        'call overlay closed'
      );
      await waitForMock(
        () => mock.getBroadcasts().some((m) => m && m.payload && m.payload.type === 'hangup'),
        'call hangup signal broadcast'
      );

      await page.click('.chat-hdr button[onclick="onChatBack()"]');
      await page.waitFor(
        'document.getElementById("activeChatBox").classList.contains("hidden") && !document.getElementById("app").classList.contains("in-chat")',
        'returned to chats list'
      );
    }, logs);

    await runStep(spec.lang, 'start_game', async () => {
      await page.waitFor('typeof window.openGamesModal === "function"', 'games.js loaded');
      await page.click('#tab-games');
      await page.waitFor(
        'document.getElementById("gamesModal") && document.getElementById("gamesModal").classList.contains("on") && !!document.querySelector("#storeGamesList .store-app-card")',
        'games modal opened with game list'
      );
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("xo")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'game modes step visible');
      await page.click('#btnBotGameMode');
      await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'bot level step visible');
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');

      await page.waitFor(
        `document.getElementById("xoPlayModal") && document.getElementById("xoPlayModal").classList.contains("on") && document.querySelectorAll("#xoBoard .xo-cell").length === 9`,
        'XO board opened with 9 cells'
      );
      await page.waitFor(
        `(document.getElementById("xoStatus") || {}).textContent.includes(${JSON.stringify(spec.xoTurn)})`,
        `XO status includes "${spec.xoTurn}"`
      );

      await page.click('#xoBoard .xo-cell:nth-child(5)');
      await page.waitFor(
        'document.querySelector("#xoBoard .xo-cell:nth-child(5)").textContent.trim() === "X"',
        'player placed X'
      );
      await page.waitFor(
        'Array.prototype.some.call(document.querySelectorAll("#xoBoard .xo-cell"), function(c){ return c.textContent.trim() === "O"; })',
        'bot responded with O',
        4000
      );

      const overflow = await page.evalJS('({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })');
      assert(overflow.sw <= overflow.iw + 2, `horizontal overflow on XO modal: scrollWidth=${overflow.sw}, innerWidth=${overflow.iw}`);
      await closeGameModal(page, 'xoPlayModal');
    }, logs);

    await runStep(spec.lang, 'games_all_viewports', async () => {
      await runAllGamesSuite(page, spec);
    }, logs);

    const errors = page.getErrors();
    assert(errors.length === 0, `uncaught JS errors (${errors.length}): ${errors.join(' | ')}`);
  } catch (err) {
    error = err;
    logs.push({ err: true, text: `\n[${spec.lang}] FAILED: ${err.message}` });
  } finally {
    if (page) await page.close();
    await mock.close();
  }

  return { lang: spec.lang, logs, error };
}

async function main() {
  const results = await Promise.all(SPECS.map((spec) => runLanguage(spec)));
  let failed = false;
  for (const r of results) {
    for (const line of r.logs) {
      if (line.err) console.error(line.text);
      else console.log(line.text);
    }
    if (r.error) failed = true;
  }

  if (failed) {
    console.error('\nE2E suite FAILED.');
    process.exit(1);
  }
  console.log('\nAll E2E tests passed (ar, en, am).');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
