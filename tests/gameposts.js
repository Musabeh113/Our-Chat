'use strict';
/* End-to-end tests for "game results on your page" hooks in games.js, js/gameposts.js,
   js/posts.js, and the game-result RPCs in mock-posts.js / mock-server.js. */
const assert = require('assert');
const { startMockServers, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

async function signIn(mock, username, lang = 'ar') {
  const page = await launchMobilePage({
    mockOrigin: mock.mockOrigin,
    mockWsOrigin: mock.mockWsOrigin,
    initLang: lang,
  });
  await page.setViewport(390, 844);
  await page.goto(`${mock.appUrl}/index.html`);
  await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden)")', `welcome (${username}/${lang})`);
  await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
  await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', `login (${username}/${lang})`);
  await page.type('#i-lu', username);
  await page.type('#i-lp', TEST_PASSWORD);
  await page.click('#btnLogin');
  await page.waitFor('document.getElementById("app").classList.contains("on") && !!window.me', `app open (${username}/${lang})`);
  await page.waitFor('typeof window.openGamesModal === "function"', `games.js loaded (${username}/${lang})`);
  return page;
}

const XO_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function xoWinner(b) {
  for (const [a, c, d] of XO_LINES) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every(Boolean) ? 'draw' : null;
}
function xoMinimax(b, isX, depth) {
  const w = xoWinner(b);
  if (w === 'X') return 20 - depth;
  if (w === 'O') return depth - 20;
  if (w === 'draw') return 0;
  let best = isX ? -999 : 999;
  for (let i = 0; i < 9; i++) {
    if (b[i]) continue;
    b[i] = isX ? 'X' : 'O';
    const sc = xoMinimax(b, !isX, depth + 1);
    b[i] = '';
    best = isX ? Math.max(best, sc) : Math.min(best, sc);
  }
  return best;
}
function pickXoMove(b, goal) {
  const empty = [];
  for (let i = 0; i < 9; i++) if (!b[i]) empty.push(i);
  if (!empty.length) return -1;
  if (goal === 'win') {
    for (const i of empty) {
      b[i] = 'X';
      const ok = xoWinner(b) === 'X';
      b[i] = '';
      if (ok) return i;
    }
    for (const i of empty) {
      b[i] = 'O';
      const ok = xoWinner(b) === 'O';
      b[i] = '';
      if (ok) return i;
    }
    for (const i of empty) {
      b[i] = 'X';
      let threats = 0;
      for (let j = 0; j < 9; j++) {
        if (!b[j]) {
          b[j] = 'X';
          if (xoWinner(b) === 'X') threats++;
          b[j] = '';
        }
      }
      b[i] = '';
      if (threats >= 2) return i;
    }
    // Opening move: corner (0) creates more winning traps against easy bot
    if (empty.length === 9) return 0;
    const pref = [4, 2, 6, 8, 0, 1, 3, 5, 7];
    return pref.find((i) => !b[i]);
  }
  if (goal === 'lose') {
    let worst = 999;
    let pick = empty[0];
    for (const i of empty) {
      b[i] = 'X';
      const sc = xoMinimax(b, false, 0);
      b[i] = '';
      if (sc < worst) { worst = sc; pick = i; }
    }
    return pick;
  }
  let best = -999;
  let pick = empty[0];
  for (const i of empty) {
    b[i] = 'X';
    const sc = xoMinimax(b, false, 0);
    b[i] = '';
    if (sc > best) { best = sc; pick = i; }
  }
  return pick;
}

async function openXoBot(page, level) {
  const isOpen = await page.evalJS('document.getElementById("xoPlayModal").classList.contains("on")');
  if (isOpen) {
    await page.evalJS('exitXoGame(); 1');
    await page.waitFor('!document.getElementById("xoPlayModal").classList.contains("on")', 'xo modal closed');
  }
  await page.click('#tab-games');
  await page.waitFor('!!document.querySelector("#gmStepStore:not(.hidden)") && !!document.querySelector("#storeGamesList .store-app-card")', 'store open');
  await page.click('#storeGamesList button[onclick*=\'selectGameOption("xo")\']');
  await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'xo modes');
  await page.click('#btnBotGameMode');
  await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'xo levels');
  await page.click(`#gmStepBotLevel button[onclick*="startSelectedBotGame('${level}')"]`);
  await page.waitFor('document.getElementById("xoPlayModal").classList.contains("on") && document.querySelectorAll("#xoBoard .xo-cell").length === 9', `xo bot ${level} open`);
}

async function playXoToResult(page, goal, maxAttempts = 10) {
  const want = goal === 'win' ? 'X' : (goal === 'lose' ? 'O' : 'draw');
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    for (let ply = 0; ply < 9; ply++) {
      await page.waitFor('xoOver || xoTurn === "X"', 'xo ready for X');
      const over = await page.evalJS('xoOver');
      if (over) break;
      const board = await page.evalJS('xoBoardState.slice()');
      const idx = pickXoMove(board, goal);
      assert.ok(idx >= 0, 'valid XO move');
      await page.click(`#xoBoard .xo-cell:nth-child(${idx + 1})`);
      await page.waitFor(`xoOver || xoBoardState[${idx}] === "X"`, 'X move placed');
      const nowOver = await page.evalJS('xoOver');
      if (nowOver) break;
      await page.waitFor('xoOver || xoTurn === "X"', 'bot replied');
    }
    const sym = await page.evalJS('xoWinnerSym');
    if (sym === want) return;
    if (attempt < maxAttempts) {
      await page.waitFor('!document.querySelector("#xoEnd > button").disabled', 'play again enabled');
      await page.click('#xoEnd > button');
      await page.waitFor('!xoOver && xoBoardState.every(function(x){return !x;})', 'xo restarted');
    }
  }
  throw new Error(`Could not achieve XO result "${want}" in ${maxAttempts} attempts`);
}

async function waitForCond(fn, label, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fn()) return;
    await sleep(40);
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

async function main() {
  const mock = await startMockServers();
  const S = mock.state;
  let page = null;
  let page2 = null;
  let langPage = null;

  try {
    page = await signIn(mock, 'testuser', 'ar');
    const E = (x) => page.evalJS(x);
    const gpCalls = () => S.posts.gamePostCalls.filter((c) => c.rpc === 'post_game_result');

    await step('settings rows in حسابي › كودي › «إنجازاتي في الألعاب» save through set_game_post_settings', async () => {
      await E('toggleMyProfile(true, "code"); 1');
      await page.waitFor('document.getElementById("myProfileModal").classList.contains("on") && document.querySelectorAll("#gpAutoSeg button").length === 4', 'game post settings rendered');
      const init = await E(`({
        autoCount: document.querySelectorAll('#gpAutoSeg button').length,
        autoOn: document.querySelector('#gpAutoSeg button.on')?.textContent.trim(),
        autoPressed: document.querySelector('#gpAutoSeg button.on')?.getAttribute('aria-pressed'),
        audCount: document.querySelectorAll('#gpAudSeg button').length,
        audOn: document.querySelector('#gpAudSeg button.on')?.textContent.trim(),
        mention: document.getElementById('gpMention').checked,
      })`);
      assert.deepStrictEqual(init, {
        autoCount: 4,
        autoOn: 'لا',
        autoPressed: 'true',
        audCount: 2,
        audOn: 'أصحابي',
        mention: true,
      }, 'default game post settings');

      await page.click('#gpAutoSeg button[onclick*="setAuto(\'wins\')"]');
      await waitForCond(() => S.posts.gameSettings['FAM-TEST01']?.auto_post === 'wins', 'auto_post saved wins');

      await page.click('#gpAudSeg button[onclick*="setAudience(\'me\')"]');
      await waitForCond(() => S.posts.gameSettings['FAM-TEST01']?.post_audience === 'me', 'post_audience saved me');

      await page.click('#gpMention');
      await waitForCond(() => S.posts.gameSettings['FAM-TEST01']?.mention_ok === false, 'mention_ok saved false');

      const setCalls = S.posts.gamePostCalls.filter((c) => c.rpc === 'set_game_post_settings');
      assert.ok(setCalls.length >= 3, 'set_game_post_settings called for each row');

      // Reset to defaults via UI
      await page.click('#gpAutoSeg button[onclick*="setAuto(\'off\')"]');
      await page.click('#gpAudSeg button[onclick*="setAudience(\'friends\')"]');
      await page.click('#gpMention');
      await waitForCond(() => {
        const s = S.posts.gameSettings['FAM-TEST01'];
        return s && s.auto_post === 'off' && s.post_audience === 'friends' && s.mention_ok === true;
      }, 'settings reset to defaults');
      await E('toggleMyProfile(false); 1');
      await page.waitFor('!document.getElementById("myProfileModal").classList.contains("on")', 'profile closed');
    });

    await step('won XO vs robot shows button, toggles audience, sends once, and Play Again removes it', async () => {
      await openXoBot(page, 'easy');
      const before = gpCalls().length;
      await playXoToResult(page, 'win');
      await page.waitFor('!!document.querySelector("#xoEnd:not(.hidden) .gp-btn") && !!document.querySelector("#xoEnd .gp-aud")', 'XO end post button shown');
      const audBefore = await E('document.querySelector("#xoEnd .gp-aud").textContent.trim()');
      assert.ok(audBefore.includes('يراها أصحابك') && audBefore.includes('غيّر'), `unexpected aud text: ${audBefore}`);

      await page.click('#xoEnd .gp-aud');
      await page.waitFor('document.querySelector("#xoEnd .gp-aud").textContent.includes("تراها أنت فقط")', 'audience switched to me');
      assert.strictEqual(gpCalls().length, before, 'switching audience does not post');

      await page.click('#xoEnd .gp-btn');
      await waitForCond(() => gpCalls().length === before + 1, 'post_game_result called once');
      await page.waitFor('document.querySelector("#xoEnd .gp-btn").disabled && document.querySelector("#xoEnd .gp-btn").textContent.includes("نُشرت") && document.querySelector("#xoEnd .gp-aud").classList.contains("hidden")', 'button updated to posted');

      const call = gpCalls()[before];
      assert.strictEqual(call.args.p_game, 'xo');
      assert.strictEqual(call.args.p_result, 'win');
      assert.strictEqual(call.args.p_vs, 'bot');
      assert.strictEqual(call.args.p_level, 'easy');
      assert.strictEqual(call.args.p_auto, false);
      assert.strictEqual(call.args.p_audience, 'me');
      assert.strictEqual(call.args.p_opponent, null);
      assert.strictEqual(call.args.p_score, null);

      // Pressing again sends nothing
      await E('GamePosts.press(); 1');
      await sleep(150);
      assert.strictEqual(gpCalls().length, before + 1, 'second press sends nothing');

      // Play Again removes the button
      await page.waitFor('!document.querySelector("#xoEnd > button").disabled', 'play again enabled');
      await page.click('#xoEnd > button');
      await page.waitFor('!xoOver && !document.querySelector("#xoEnd .gp-btn") && !document.querySelector("#xoEnd .gp-end")', 'play again removes post button');
    });

    await step('drawn XO vs robot shows no button and sends nothing', async () => {
      await openXoBot(page, 'hard');
      const before = gpCalls().length;
      await playXoToResult(page, 'draw');
      await page.waitFor('!document.getElementById("xoEnd").classList.contains("hidden")', 'xoEnd visible on draw');
      await sleep(350);
      assert.strictEqual(await E('!!document.querySelector("#xoEnd .gp-btn")'), false, 'no button on draw');
      assert.strictEqual(gpCalls().length, before, 'no post_game_result on draw');
    });

    await step('auto "wins" posts automatically with undo, while loss shows the button and server skips auto loss', async () => {
      await E('toggleMyProfile(true, "code"); 1');
      await page.waitFor('document.querySelectorAll("#gpAutoSeg button").length === 4', 'settings open');
      await page.click('#gpAutoSeg button[onclick*="setAuto(\'wins\')"]');
      await waitForCond(() => S.posts.gameSettings['FAM-TEST01']?.auto_post === 'wins', 'auto set to wins');
      await E('toggleMyProfile(false); document.querySelectorAll(".toast").forEach(function(t){t.remove()}); 1');

      await openXoBot(page, 'easy');
      const beforeWin = gpCalls().length;
      const beforeDel = S.asked.filter((x) => x === 'post_delete').length;
      await playXoToResult(page, 'win');
      await waitForCond(() => gpCalls().length === beforeWin + 1, 'auto post sent on win');
      const winCall = gpCalls()[beforeWin];
      assert.strictEqual(winCall.args.p_auto, true, 'win auto posted with p_auto true');
      assert.strictEqual(winCall.args.p_result, 'win');
      assert.strictEqual(winCall.args.p_level, 'easy');
      assert.strictEqual(await E('!!document.querySelector("#xoEnd .gp-btn")'), false, 'no manual button on auto win');

      await page.waitFor('[].some.call(document.querySelectorAll(".toast .toast-act"), function(b){ return b.textContent.trim() === "تراجع"; })', 'undo toast shown');
      await page.evalJS('[].find.call(document.querySelectorAll(".toast .toast-act"), function(b){ return b.textContent.trim() === "تراجع"; }).click(); 1');
      await waitForCond(() => S.asked.filter((x) => x === 'post_delete').length === beforeDel + 1, 'post_delete called on undo');
      assert.strictEqual(S.posts.items.some((p) => p.owner === 'testuser' && p.game && p.game.vs === 'bot' && p.game.r === 'win' && p.game.auto === true), false, 'auto post deleted from server');

      // Lost round shows manual button instead of auto-posting
      await openXoBot(page, 'hard');
      const beforeLoss = gpCalls().length;
      await playXoToResult(page, 'lose');
      await page.waitFor('!!document.querySelector("#xoEnd:not(.hidden) .gp-btn")', 'manual button shown on loss when auto=wins');
      await sleep(200);
      assert.strictEqual(gpCalls().length, beforeLoss, 'loss does not auto-post when auto=wins');

      // Direct mock-server contract check: p_auto true on loss while auto='wins' returns {skipped:'off'}
      const skipped = await E(`db.rpc('post_game_result', { p_game: 'xo', p_result: 'loss', p_vs: 'bot', p_level: 'hard', p_auto: true }).then(function(r){ return r.data; })`);
      assert.deepStrictEqual(skipped, { skipped: 'off' }, 'server skips auto loss when auto=wins');

      // Reset back to off
      await E('toggleMyProfile(true, "code"); 1');
      await page.waitFor('document.querySelectorAll("#gpAutoSeg button").length === 4', 'settings open');
      await page.click('#gpAutoSeg button[onclick*="setAuto(\'off\')"]');
      await waitForCond(() => S.posts.gameSettings['FAM-TEST01']?.auto_post === 'off', 'auto reset to off');
      await E('toggleMyProfile(false); exitXoGame(); 1');
    });

    await step('two-page chess match with a friend fires win on winner phone and loss on loser phone with exact codes', async () => {
      page2 = await signIn(mock, 'frienduser', 'ar');
      const E2 = (x) => page2.evalJS(x);
      await E('window.__gpCalls = []; window.__origGrd = gameResultDone; gameResultDone = function(r){ window.__gpCalls.push(JSON.parse(JSON.stringify(r))); return window.__origGrd(r); }; 1');
      await E2('window.__gpCalls = []; window.__origGrd = gameResultDone; gameResultDone = function(r){ window.__gpCalls.push(JSON.parse(JSON.stringify(r))); return window.__origGrd(r); }; 1');

      const sessId = 'sess-ch-gp-' + Date.now();
      await E(`startFriendChessGame('FAM-PEER01', ${JSON.stringify(sessId)}, true); 1`);
      await E2(`startFriendChessGame('FAM-TEST01', ${JSON.stringify(sessId)}, false); 1`);
      await page.waitFor('chChReady === true && document.querySelectorAll("#chBoard .ch-sq").length === 64', 'page1 chess ready');
      await page2.waitFor('chChReady === true && document.querySelectorAll("#chBoard .ch-sq").length === 64', 'page2 chess ready');

      const move = async (pg, fr, fc, tr, tc, otherPg, waitExpr) => {
        await pg.click(`#chBoard button[onclick="onChessSquareClick(${fr},${fc})"]`);
        await pg.waitFor(`!!document.querySelector('#chBoard button[onclick="onChessSquareClick(${tr},${tc})"].mv, #chBoard button[onclick="onChessSquareClick(${tr},${tc})"].cap')`, `legal target ${tr},${tc}`);
        await pg.click(`#chBoard button[onclick="onChessSquareClick(${tr},${tc})"]`);
        await otherPg.waitFor(waitExpr, `opponent synced after ${fr},${fc}->${tr},${tc}`);
      };

      // Scholar's Mate: 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#
      await move(page, 6, 4, 4, 4, page2, 'chBoard[4][4] === "P" && chTurn === "b"');
      await move(page2, 1, 4, 3, 4, page, 'chBoard[3][4] === "p" && chTurn === "w"');
      await move(page, 7, 5, 4, 2, page2, 'chBoard[4][2] === "B" && chTurn === "b"');
      await move(page2, 0, 1, 2, 2, page, 'chBoard[2][2] === "n" && chTurn === "w"');
      await move(page, 7, 3, 3, 7, page2, 'chBoard[3][7] === "Q" && chTurn === "b"');
      await move(page2, 0, 6, 2, 5, page, 'chBoard[2][5] === "n" && chTurn === "w"');
      await move(page, 3, 7, 1, 5, page2, 'chOver === true && chBoard[1][5] === "Q"');

      await page.waitFor('chOver === true && window.__gpCalls.length === 1', 'winner hook fired once');
      await page2.waitFor('chOver === true && window.__gpCalls.length === 1', 'loser hook fired once');
      await sleep(250);

      assert.deepStrictEqual(await E('window.__gpCalls'), [
        { game: 'chess', result: 'win', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: null },
      ], 'winner calls gameResultDone with friend code');
      assert.deepStrictEqual(await E2('window.__gpCalls'), [
        { game: 'chess', result: 'loss', vs: 'friend', opponent: 'FAM-TEST01', level: null, score: null },
      ], 'loser calls gameResultDone with winner code');

      // Wait for winner's record_game_win to land, then post from both phones and verify naming + no oc leak
      await waitForCond(() => S.posts.gameWins.some((w) => w.game === 'chess' && w.winner_code === 'FAM-TEST01' && w.opponent_code === 'FAM-PEER01'), 'record_game_win stored');
      await page.waitFor('!!document.querySelector("#chEnd:not(.hidden) .gp-btn")', 'winner post button shown');
      await page2.waitFor('!!document.querySelector("#chEnd:not(.hidden) .gp-btn")', 'loser post button shown');
      await page.click('#chEnd .gp-btn');
      await page2.click('#chEnd .gp-btn');
      await page.waitFor('document.querySelector("#chEnd .gp-btn").disabled', 'winner posted');
      await page2.waitFor('document.querySelector("#chEnd .gp-btn").disabled', 'loser posted');

      const p1List = await E(`db.rpc('post_list2', { p_code: 'FAM-TEST01' }).then(function(r){ return r.data; })`);
      const p2List = await E2(`db.rpc('post_list2', { p_code: 'FAM-PEER01' }).then(function(r){ return r.data; })`);
      const p1Chess = p1List.find((x) => x.game && x.game.g === 'chess' && x.game.r === 'win');
      const p2Chess = p2List.find((x) => x.game && x.game.g === 'chess' && x.game.r === 'loss');
      assert.ok(p1Chess && p1Chess.game.on === 'سارة', 'winner post names friend سارة');
      assert.ok(p2Chess && p2Chess.game.on === 'أحمد', 'loser post names winner أحمد');
      assert.strictEqual('oc' in p1Chess.game, false, 'oc never sent to winner phone');
      assert.strictEqual('oc' in p2Chess.game, false, 'oc never sent to loser phone');

      await E('gameResultDone = window.__origGrd; exitChessGame(); 1');
      await E2('gameResultDone = window.__origGrd; exitChessGame(); 1');
      await page2.close();
      page2 = null;
    });

    await step('remaining 6 games call gameResultDone once per round and never on restart/exit', async () => {
      await E('window.__origGrd = gameResultDone; window.__smoke = []; gameResultDone = function(r){ window.__smoke.push(JSON.parse(JSON.stringify(r))); }; 1');
      const take = () => E('(function(){ var a = window.__smoke; window.__smoke = []; return a; })()');

      // 1. Snakes & Ladders: bot win, bot loss, friend remote loss (dedup), forfeit win, restart/exit
      await E(`(function(){
        slMode = 'bot'; slBotLevel = 'medium'; slPlayers = [gmMyPlayerInfo(), gmBotPlayerInfo(1, 'الروبوت')];
        slMyIdx = 0; slPositions = [99, 1]; slOver = false; slRolling = false; slSeq = 1;
        window.__origSlRoll = slRollNumber; slRollNumber = function(){ return 1; };
        executeSlTurn(0);
      })(); 1`);
      await page.waitFor('slOver === true && window.__smoke.length === 1', 'snakes bot win');
      assert.deepStrictEqual(await take(), [{ game: 'snakes', result: 'win', vs: 'bot', opponent: null, level: 'medium', score: null }]);
      await E('restartSlGame(); exitSlGame(); 1');
      assert.deepStrictEqual(await take(), [], 'snakes restart/exit emit nothing');

      await E('slPositions = [1, 99]; slOver = false; slRolling = false; executeSlTurn(1); 1');
      await page.waitFor('slOver === true && window.__smoke.length === 1', 'snakes bot loss');
      assert.deepStrictEqual(await take(), [{ game: 'snakes', result: 'loss', vs: 'bot', opponent: null, level: 'medium', score: null }]);

      await E(`slRollNumber = window.__origSlRoll;
        slMode = 'friend'; slPlayers = [gmMyPlayerInfo(), gmFriendPlayerInfo('FAM-PEER01')]; slMyIdx = 0; slOver = false; slSeq = 1;
        slApplyRemoteState({ seq: 2, players: slPlayers, positions: [12, 100], turn: 1, over: true, lastMsg: 'فاز الخصم', lastRoll: 3 });
        slApplyRemoteState({ seq: 3, players: slPlayers, positions: [12, 100], turn: 1, over: true, lastMsg: 'فاز الخصم', lastRoll: 3 }); 1`);
      assert.deepStrictEqual(await take(), [{ game: 'snakes', result: 'loss', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: null }], 'snakes remote loss once');

      await E(`slOver = false; slSessionId = 's-sl-f'; slHandleRemotePlayerLeft('FAM-PEER01', 'سارة'); 1`);
      assert.deepStrictEqual(await take(), [{ game: 'snakes', result: 'win', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: null }], 'snakes forfeit win');

      // 2. UNO: bot win, friend remote loss (dedup), forfeit win, restart/exit
      await E(`(function(){
        unoMode = 'bot'; unoBotLevel = 'hard'; unoPlayers = [gmMyPlayerInfo(), gmBotPlayerInfo(1, 'الروبوت')];
        unoMyIdx = 0; unoHands = [[{ color: 'red', val: '5' }], [{ color: 'blue', val: '2' }]]; unoDiscard = [{ color: 'red', val: '1' }];
        unoActiveColor = 'red'; unoTurn = 0; unoOver = false; unoSeq = 1;
        unoCommitPlay(0, 0, 'red');
      })(); 1`);
      assert.deepStrictEqual(await take(), [{ game: 'uno', result: 'win', vs: 'bot', opponent: null, level: 'hard', score: null }], 'uno bot win');
      await E('restartUnoGame(); exitUnoGame(); 1');
      assert.deepStrictEqual(await take(), [], 'uno restart/exit emit nothing');

      await E(`unoMode = 'friend'; unoPlayers = [gmMyPlayerInfo(), gmFriendPlayerInfo('FAM-PEER01')]; unoMyIdx = 0; unoOver = false; unoSeq = 1; unoMatchNonce = 'u1';
        unoApplyRemoteState({ seq: 2, nonce: 'u1', players: unoPlayers, deck: [], hands: [[{ color: 'red', val: '3' }], []], discard: [{ color: 'red', val: '5' }], activeColor: 'red', turn: 1, dir: 1, over: true, log: [] });
        unoApplyRemoteState({ seq: 3, nonce: 'u1', players: unoPlayers, deck: [], hands: [[{ color: 'red', val: '3' }], []], discard: [{ color: 'red', val: '5' }], activeColor: 'red', turn: 1, dir: 1, over: true, log: [] }); 1`);
      assert.deepStrictEqual(await take(), [{ game: 'uno', result: 'loss', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: null }], 'uno remote loss once');

      await E(`unoOver = false; unoSessionId = 's-uno-f'; unoHandleRemotePlayerLeft('FAM-PEER01', 'سارة'); 1`);
      assert.deepStrictEqual(await take(), [{ game: 'uno', result: 'win', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: null }], 'uno forfeit win');

      // 3. Sudoku: first solve ('win' only), faster ('win' + 'record'), slower ('win' only)
      await E(`(function(){
        localStorage.removeItem('ourchat_sd_best_' + _stUser() + '_medium');
        startSudokuGame('medium');
        sdStartTs = Date.now() - 45000; sdUser = sdSolution.slice(); checkSudokuWin();
      })(); 1`);
      const sd1 = await take();
      assert.strictEqual(sd1.length, 1, 'sudoku first solve calls win only');
      assert.strictEqual(sd1[0].game, 'sudoku');
      assert.strictEqual(sd1[0].result, 'win');
      assert.strictEqual(sd1[0].vs, 'solo');
      assert.strictEqual(sd1[0].level, 'medium');
      assert.ok(sd1[0].score >= 44 && sd1[0].score <= 47, `sudoku first time: ${sd1[0].score}`);

      await E('restartSudokuGame(); exitSudokuGame(); 1');
      assert.deepStrictEqual(await take(), [], 'sudoku restart/exit emit nothing');

      await E('startSudokuGame("medium"); sdStartTs = Date.now() - 20000; sdUser = sdSolution.slice(); checkSudokuWin(); 1');
      const sd2 = await take();
      assert.strictEqual(sd2.length, 2, 'sudoku faster solve calls win and record');
      assert.strictEqual(sd2[0].result, 'win');
      assert.strictEqual(sd2[1].result, 'record');
      assert.strictEqual(sd2[1].level, 'medium');
      assert.ok(sd2[1].score >= 19 && sd2[1].score <= 22, `sudoku record time: ${sd2[1].score}`);

      await E('startSudokuGame("medium"); sdStartTs = Date.now() - 60000; sdUser = sdSolution.slice(); checkSudokuWin(); exitSudokuGame(); 1');
      const sd3 = await take();
      assert.strictEqual(sd3.length, 1, 'sudoku slower solve calls win only');
      assert.strictEqual(sd3[0].result, 'win');

      // 4. Block Blast: friend win/loss/draw + solo record only after submit_bb_score answers
      await E(`(function(){
        bbMode = 'friend'; bbPlayers = [gmMyPlayerInfo(), gmFriendPlayerInfo('FAM-PEER01')];
        bbScore = 300; bbScoresMap = { 'FAM-TEST01': 300, 'FAM-PEER01': 120 }; bbOver = false; bbFinishTwoMinChallenge(false);
        bbScore = 100; bbScoresMap = { 'FAM-TEST01': 100, 'FAM-PEER01': 220 }; bbOver = false; bbFinishTwoMinChallenge(false);
        bbScore = 150; bbScoresMap = { 'FAM-TEST01': 150, 'FAM-PEER01': 150 }; bbOver = false; bbFinishTwoMinChallenge(false);
      })(); 1`);
      assert.deepStrictEqual(await take(), [
        { game: 'blockblast', result: 'win', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: 300 },
        { game: 'blockblast', result: 'loss', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: 100 },
        { game: 'blockblast', result: 'draw', vs: 'friend', opponent: null, level: null, score: 150 },
      ], 'blockblast friend win/loss/draw');

      S.hold.submit_bb_score = 180;
      await E(`(function(){
        bbMode = 'solo'; bbDaily = false; bbOver = true; bbRoundPrevBest = 100; bbScore = 250;
        showModal('bbPlayModal');
        bbSaveScoreToServer();
      })(); 1`);
      assert.deepStrictEqual(await take(), [], 'blockblast record waits for submit_bb_score response');
      await page.waitFor('window.__smoke.length === 1', 'blockblast record fired after submit_bb_score');
      assert.deepStrictEqual(await take(), [{ game: 'blockblast', result: 'record', vs: 'solo', opponent: null, level: null, score: 250 }]);
      S.hold.submit_bb_score = 0;

      // Non-record solo score emits nothing
      await E('bbRoundPrevBest = 300; bbScore = 200; bbSaveScoreToServer(); 1');
      await sleep(150);
      assert.deepStrictEqual(await take(), [], 'blockblast non-record emits nothing');
      await E('restartBlockBlastGame(); exitBlockBlastGame(); 1');
      assert.deepStrictEqual(await take(), [], 'blockblast restart/exit emit nothing');

      // 5. Memory: solo win, bot win/loss/draw, friend remote loss (dedup), restart/exit
      await E(`(function(){
        memMode = 'solo'; memLevel = 'easy'; memPlayers = [gmMyPlayerInfo()]; memMyIdx = 0;
        memCards = [{ sym: 'A', open: false, matched: false }, { sym: 'A', open: false, matched: false }];
        memFlipped = []; memScores = [0]; memOver = false; memLock = false;
        memFlipCard(0, 0); memFlipCard(1, 0);
      })(); 1`);
      await page.waitFor('memOver === true && window.__smoke.length === 1', 'memory solo win');
      assert.deepStrictEqual(await take(), [{ game: 'memory', result: 'win', vs: 'solo', opponent: null, level: 'easy', score: null }]);

      await E(`memMode = 'bot'; memLevel = 'medium'; memPlayers = [gmMyPlayerInfo(), gmBotPlayerInfo(1, 'الروبوت')]; memMyIdx = 0;
        memCards = [{ sym: 'A', open: false, matched: false }, { sym: 'A', open: false, matched: false }];
        memFlipped = []; memScores = [1, 3]; memOver = false; memLock = false;
        memFlipCard(0, 0); memFlipCard(1, 0); 1`);
      await page.waitFor('memOver === true && window.__smoke.length === 1', 'memory bot loss');
      assert.deepStrictEqual(await take(), [{ game: 'memory', result: 'loss', vs: 'bot', opponent: null, level: 'medium', score: null }]);

      await E(`memMode = 'friend'; memPlayers = [gmMyPlayerInfo(), gmFriendPlayerInfo('FAM-PEER01')]; memMyIdx = 0; memOver = false; memSeq = 1;
        memApplyRemoteState({ seq: 2, players: memPlayers, cards: [{ sym: 'A', open: true, matched: true }, { sym: 'A', open: true, matched: true }], flipped: [], lastPair: null, turn: 1, scores: [1, 5], over: true });
        memApplyRemoteState({ seq: 3, players: memPlayers, cards: [{ sym: 'A', open: true, matched: true }, { sym: 'A', open: true, matched: true }], flipped: [], lastPair: null, turn: 1, scores: [1, 5], over: true }); 1`);
      assert.deepStrictEqual(await take(), [{ game: 'memory', result: 'loss', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: null }], 'memory remote loss once');
      await E('restartMemoryGame(); exitMemoryGame(); 1');
      assert.deepStrictEqual(await take(), [], 'memory restart/exit emit nothing');

      // 6. NumTrack: solo first best, slower (nothing), faster (record); friend win/loss/draw + dedup
      await E(`(function(){
        localStorage.removeItem('ourchat.numtrack.best.4');
        startNumTrackGame(); numTrackSetLevel(4);
        ntOrder = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16];
        ntNext = 16; ntRunning = true; ntStartTs = Date.now() - 10000;
        onNumTile(15);
      })(); 1`);
      const nt1 = await take();
      assert.strictEqual(nt1.length, 1, 'numtrack first solo record');
      assert.strictEqual(nt1[0].game, 'numtrack');
      assert.strictEqual(nt1[0].result, 'record');
      assert.strictEqual(nt1[0].vs, 'solo');
      assert.strictEqual(nt1[0].level, null);
      assert.ok(nt1[0].score >= 9 && nt1[0].score <= 12, `numtrack first best: ${nt1[0].score}`);

      await E('ntNext = 16; ntRunning = true; ntStartTs = Date.now() - 20000; onNumTile(15); 1');
      assert.deepStrictEqual(await take(), [], 'numtrack slower solo emits nothing');

      await E('ntNext = 16; ntRunning = true; ntStartTs = Date.now() - 5000; onNumTile(15); 1');
      const nt3 = await take();
      assert.strictEqual(nt3.length, 1, 'numtrack faster solo emits record');
      assert.ok(nt3[0].score >= 4 && nt3[0].score <= 7, `numtrack faster best: ${nt3[0].score}`);

      await E(`(function(){
        ntMode = 'friend'; ntFriendCode = 'FAM-PEER01';
        ntDecided = false; ntMyDone = true; ntOppDone = true; ntMyOut = false; ntOppOut = false; ntMyTime = 8.4; ntOppTime = 11.2; ntDecideIfDone(); ntDecideIfDone();
        ntDecided = false; ntMyTime = 14.6; ntOppTime = 11.2; ntDecideIfDone();
        ntDecided = false; ntMyTime = 11.2; ntOppTime = 11.2; ntDecideIfDone();
      })(); 1`);
      assert.deepStrictEqual(await take(), [
        { game: 'numtrack', result: 'win', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: 8 },
        { game: 'numtrack', result: 'loss', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: 15 },
        { game: 'numtrack', result: 'draw', vs: 'friend', opponent: 'FAM-PEER01', level: null, score: 11 },
      ], 'numtrack friend win/loss/draw once each');
      await E('exitNumTrackGame(); gameResultDone = window.__origGrd; 1');
    });

    await step('My Page shows .pp-game cards for game posts and body text for plain posts in ar, en, and am', async () => {
      const now = Date.now();
      S.posts.items = [
        { id: 1001, owner: 'testuser', body: 'منشور عادي بلا نتيجة', audience: 'friends', media_count: 0, media_path: null, created_at: new Date(now - 40000).toISOString() },
        { id: 1002, owner: 'testuser', body: 'fallback record', audience: 'friends', media_count: 0, media_path: null, game: { g: 'blockblast', r: 'record', vs: 'solo', sc: 420, n: 1 }, created_at: new Date(now - 30000).toISOString() },
        { id: 1003, owner: 'testuser', body: 'fallback loss', audience: 'friends', media_count: 0, media_path: null, game: { g: 'xo', r: 'loss', vs: 'bot', lvl: 'hard', n: 1 }, created_at: new Date(now - 20000).toISOString() },
        { id: 1004, owner: 'testuser', body: 'fallback win', audience: 'friends', media_count: 0, media_path: null, game: { g: 'chess', r: 'win', vs: 'friend', oc: 'FAM-PEER01', n: 1 }, created_at: new Date(now - 10000).toISOString() },
      ];
      S.posts.gameSettings['FAM-PEER01'] = { auto_post: 'off', post_audience: 'friends', mention_ok: true, show_wins: true };

      const LANGS = [
        {
          lang: 'ar',
          win: ['فزت على', 'سارة', 'الشطرنج'],
          loss: ['خسرت أمام', 'الروبوت', 'إكس أو', 'صعب'],
          record: ['رقم قياسي جديد', 'بلوك بلاست'],
        },
        {
          lang: 'en',
          win: ['I beat', 'سارة', 'Chess'],
          loss: ['I lost to', 'Robot', 'Tic-tac-toe', 'Hard'],
          record: ['New record', 'Block Blast', '420 points'],
        },
        {
          lang: 'am',
          win: ['አሸነፍኩ', 'سارة', 'ቼዝ'],
          loss: ['ተሸነፍኩ ለ', 'ሮቦት', 'ኤክስ ኦ', 'ከባድ'],
          record: ['አዲስ ሪከርድ', 'ብሎክ ብላስት', '420 ነጥብ'],
        },
      ];

      for (const spec of LANGS) {
        langPage = await signIn(mock, 'testuser', spec.lang);
        if (spec.lang !== 'ar') {
          await langPage.waitFor(`window.APP_TR_LANG === ${JSON.stringify(spec.lang)} && window.i18nOn === true`, `i18n ${spec.lang} ready`);
        }
        await langPage.evalJS('openMyPage(); 1');
        await langPage.waitFor('document.querySelectorAll("#ppPosts .pp-post").length === 4', `4 posts on My Page (${spec.lang})`);
        await langPage.waitFor(`(function(){
          var el = document.querySelector('#ppPosts .pp-post[data-pid="1004"] .pp-game');
          return !!(el && el.textContent.includes(${JSON.stringify(spec.win[0])}));
        })()`, `translated game card (${spec.lang})`);
        await sleep(150);

        const cards = await langPage.evalJS(`[1004, 1003, 1002, 1001].map(function(id){
          var p = document.querySelector('#ppPosts .pp-post[data-pid="' + id + '"]');
          var g = p && p.querySelector('.pp-game');
          var t = p && p.querySelector('.pp-post-txt');
          return {
            id: id,
            hasGame: !!g,
            isLoss: !!(g && g.classList.contains('loss')),
            gameText: g ? g.textContent.replace(/\\s+/g, ' ').trim() : '',
            hasBody: !!t,
            bodyText: t ? t.textContent.trim() : '',
          };
        })`);
        const byId = Object.fromEntries(cards.map((c) => [c.id, c]));

        assert.strictEqual(byId[1004].hasGame, true, `${spec.lang} win has .pp-game`);
        assert.strictEqual(byId[1004].hasBody, false, `${spec.lang} win hides .pp-post-txt`);
        assert.strictEqual(byId[1004].isLoss, false, `${spec.lang} win is not .loss`);
        for (const w of spec.win) assert.ok(byId[1004].gameText.includes(w), `${spec.lang} win card missing "${w}" in "${byId[1004].gameText}"`);

        assert.strictEqual(byId[1003].hasGame, true, `${spec.lang} loss has .pp-game`);
        assert.strictEqual(byId[1003].isLoss, true, `${spec.lang} loss has .loss`);
        assert.strictEqual(byId[1003].hasBody, false, `${spec.lang} loss hides .pp-post-txt`);
        for (const w of spec.loss) assert.ok(byId[1003].gameText.includes(w), `${spec.lang} loss card missing "${w}" in "${byId[1003].gameText}"`);

        assert.strictEqual(byId[1002].hasGame, true, `${spec.lang} record has .pp-game`);
        assert.strictEqual(byId[1002].hasBody, false, `${spec.lang} record hides .pp-post-txt`);
        for (const w of spec.record) assert.ok(byId[1002].gameText.includes(w), `${spec.lang} record card missing "${w}" in "${byId[1002].gameText}"`);

        assert.strictEqual(byId[1001].hasGame, false, `${spec.lang} plain post has no .pp-game`);
        assert.strictEqual(byId[1001].hasBody, true, `${spec.lang} plain post has .pp-post-txt`);
        assert.ok(byId[1001].bodyText.includes('منشور عادي بلا نتيجة'), `${spec.lang} plain post shows body`);

        assert.deepStrictEqual(langPage.getErrors(), [], `no runtime errors (${spec.lang})`);
        await langPage.close();
        langPage = null;
      }
    });

    assert.deepStrictEqual(page.getErrors(), [], 'no runtime errors on main page');
    console.log('\nAll gameposts tests passed.');
  } finally {
    if (langPage) await langPage.close();
    if (page2) await page2.close();
    if (page) await page.close();
    await mock.close();
  }
}

main().catch((err) => {
  console.error('\nGameposts test suite FAILED:', err.stack || err.message || err);
  process.exit(1);
});
