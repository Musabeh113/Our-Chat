'use strict';

const MAX_V_SCROLL = 8;
const MAX_H_SCROLL = 2;

const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
];

function assert(cond, msg) {
  if (!cond) throw new Error('Assertion failed: ' + msg);
}

async function waitForSettle(page, modalId) {
  await page.evalJS(`(function(){
    var m = document.getElementById(${JSON.stringify(modalId)});
    var start = Date.now();
    return new Promise(function(resolve){
      function tick(){
        var busy = m && document.getAnimations().some(function(a){
          var e = a.effect;
          return e && e.target && m.contains(e.target) && a.playState !== 'finished' && e.getComputedTiming().endTime !== Infinity;
        });
        if (!busy || Date.now() - start > 1500) {
          return requestAnimationFrame(function(){
            requestAnimationFrame(function(){ setTimeout(resolve, 60); });
          });
        }
        setTimeout(tick, 30);
      }
      tick();
    });
  })()`);
}

async function assertGameFits(page, ctxLabel, modalId, keySelectors) {
  await waitForSettle(page, modalId);
  const res = await page.evalJS(`(function(){
    var modal = document.getElementById(${JSON.stringify(modalId)});
    if (!modal || !modal.classList.contains('on')) {
      return { ok: false, reason: 'modal not open' };
    }
    var card = modal.querySelector('.modal-card');
    if (!card) return { ok: false, reason: 'modal-card missing' };
    var cr = card.getBoundingClientRect();
    var cardScroll = card.scrollHeight - card.clientHeight;
    var docVScroll = document.documentElement.scrollHeight - window.innerHeight;
    var docHScroll = document.documentElement.scrollWidth - window.innerWidth;
    var issues = [];
    if (cardScroll > ${MAX_V_SCROLL}) {
      issues.push('modal card vertical scroll ' + cardScroll + 'px > ${MAX_V_SCROLL}px (scrollHeight=' + card.scrollHeight + ', clientHeight=' + card.clientHeight + ')');
    }
    if (docVScroll > ${MAX_V_SCROLL}) {
      issues.push('page vertical scroll ' + docVScroll + 'px > ${MAX_V_SCROLL}px');
    }
    if (docHScroll > ${MAX_H_SCROLL}) {
      issues.push('horizontal overflow ' + docHScroll + 'px > ${MAX_H_SCROLL}px');
    }
    if (cr.top < -1 || cr.bottom > window.innerHeight + 1) {
      issues.push('modal card outside viewport (top=' + Math.round(cr.top) + ', bottom=' + Math.round(cr.bottom) + ', innerHeight=' + window.innerHeight + ')');
    }
    var sels = ${JSON.stringify(keySelectors)};
    for (var i = 0; i < sels.length; i++) {
      var sel = sels[i];
      var el = document.querySelector(sel);
      if (!el) {
        issues.push('missing key element ' + sel);
        continue;
      }
      var cs = getComputedStyle(el);
      var r = el.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0) {
        issues.push('key element not visible ' + sel);
        continue;
      }
      if (r.bottom > cr.bottom + ${MAX_V_SCROLL} || r.bottom > window.innerHeight + 1) {
        issues.push('key element clipped below edge ' + sel + ' (bottom=' + Math.round(r.bottom) + ', cardBottom=' + Math.round(cr.bottom) + ', innerHeight=' + window.innerHeight + ')');
      }
    }
    return { ok: issues.length === 0, issues: issues };
  })()`);
  assert(res && res.ok, `[${ctxLabel}] ${(res && res.issues && res.issues.join('; ')) || (res && res.reason) || 'unknown layout error'}`);
}

async function openStore(page) {
  await page.waitFor('typeof window.openGamesModal === "function"', 'games.js loaded');
  await page.click('#tab-games');
  await page.waitFor(
    'document.getElementById("gamesModal") && document.getElementById("gamesModal").classList.contains("on") && !!document.querySelector("#gmStepStore:not(.hidden)") && !!document.querySelector("#storeGamesList .store-app-card")',
    'games store modal opened'
  );
}

async function closeGameModal(page, modalId) {
  await page.click(`#${modalId} .game-acts button:last-child`);
  const state = await page.waitFor(
    `(function(){
      var m = document.getElementById(${JSON.stringify(modalId)});
      if (!m || !m.classList.contains('on')) return 'closed';
      var d = document.getElementById('dialogModal');
      if (d && d.classList.contains('on')) return 'dialog';
      return '';
    })()`,
    `close ${modalId} or confirm dialog`
  );
  if (state === 'dialog') {
    await page.waitFor(
      '(function(){ var b = document.getElementById("dlgOk"); return b && !b.disabled; })()',
      `dialog confirm enabled for ${modalId}`
    );
    await page.click('#dlgOk');
    await page.waitFor(
      `(!document.getElementById(${JSON.stringify(modalId)}).classList.contains('on')) && (!document.getElementById('dialogModal').classList.contains('on'))`,
      `${modalId} and confirm dialog closed`
    );
  }
  await page.waitFor(
    `!document.getElementById(${JSON.stringify(modalId)}).classList.contains('on')`,
    `${modalId} fully closed`
  );
}

const GAMES = [
  {
    id: 'xo',
    modalId: 'xoPlayModal',
    keySelectors: ['#xoBoard'],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("xo")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'XO modes visible');
      await page.click('#btnBotGameMode');
      await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'XO bot level visible');
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');
      await page.waitFor(
        'document.getElementById("xoPlayModal").classList.contains("on") && document.querySelectorAll("#xoBoard .xo-cell").length === 9',
        'XO board opened'
      );
    },
    async playMove(page) {
      await page.click('#xoBoard .xo-cell:nth-child(5)');
      await page.waitFor(
        'document.querySelector("#xoBoard .xo-cell:nth-child(5)").textContent.trim() === "X"',
        'XO move placed X'
      );
    },
  },
  {
    id: 'uno',
    modalId: 'unoPlayModal',
    keySelectors: ['#unoDrawBtn', '#unoHand'],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("uno")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'UNO modes visible');
      await page.click('#btnBotGameMode');
      await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'UNO bot level visible');
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');
      await page.waitFor(
        'document.getElementById("unoPlayModal").classList.contains("on") && document.querySelectorAll("#unoHand .uno-card").length >= 1',
        'UNO table opened'
      );
    },
    async playMove(page) {
      const hasPlayable = await page.evalJS('!!document.querySelector("#unoHand .uno-card.playable")');
      if (hasPlayable) {
        await page.click('#unoHand .uno-card.playable');
        const next = await page.waitFor(
          '(function(){ var p = document.getElementById("unoColorPicker"); if (p && !p.classList.contains("hidden")) return "wild"; if (unoDiscard.length > 1 || unoLog.length > 0) return "done"; return ""; })()',
          'UNO card played or wild picker opened'
        );
        if (next === 'wild') {
          await page.click('#unoColorPicker .uno-pick-btn.red');
        }
      } else {
        await page.click('#unoDrawBtn');
      }
      await page.waitFor('unoDiscard.length > 1 || unoLog.length > 0', 'UNO move recorded');
    },
  },
  {
    id: 'snakes',
    modalId: 'slPlayModal',
    keySelectors: ['.sl-wrap', '#slRollBtn'],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("snakes")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'Snakes modes visible');
      await page.click('#btnBotGameMode');
      await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'Snakes bot level visible');
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');
      await page.waitFor(
        'document.getElementById("slPlayModal").classList.contains("on") && !!document.getElementById("slRollBtn")',
        'Snakes board opened'
      );
    },
    async playMove(page) {
      await page.click('#slRollBtn');
      await page.waitFor('!slRolling && slSeq > 0', 'Snakes dice roll completed', 6000);
    },
  },
  {
    id: 'chess',
    modalId: 'chessPlayModal',
    keySelectors: ['#chBoard'],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("chess")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'Chess modes visible');
      await page.click('#btnBotGameMode');
      await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'Chess bot level visible');
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');
      await page.waitFor(
        'document.getElementById("chessPlayModal").classList.contains("on") && document.querySelectorAll("#chBoard .ch-sq").length === 64',
        'Chess board opened'
      );
      const untimedOk = await page.evalJS(
        'document.getElementById("chSeatTop").classList.contains("hidden") && !document.getElementById("chInfoBar").classList.contains("hidden")'
      );
      assert(untimedOk, 'untimed chess hides clock seats and shows info bar');
    },
    async playMove(page) {
      await page.click('#chBoard button[onclick="onChessSquareClick(6,4)"]');
      await page.waitFor(
        '!!document.querySelector(\'#chBoard button[onclick="onChessSquareClick(4,4)"].mv\')',
        'Chess legal move e4 highlighted'
      );
      await page.click('#chBoard button[onclick="onChessSquareClick(4,4)"]');
      await page.waitFor(
        'chSeq >= 1 && !!document.querySelector(\'#chBoard button[onclick="onChessSquareClick(4,4)"] svg\')',
        'Chess pawn moved to e4'
      );
    },
  },
  {
    id: 'chess_clock',
    modalId: 'chessPlayModal',
    keySelectors: ['#chSeatTop', '#chClockTop', '#chBoard', '#chSeatBot', '#chClockBot'],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("chess")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'Chess modes visible');
      await page.click('#btnBotGameMode');
      await page.waitFor(
        '!!document.querySelector("#gmStepBotLevel:not(.hidden)") && !!document.querySelector("#gmChessTimeBot:not(.hidden)")',
        'Chess bot level and clock picker visible'
      );
      const defPressed = await page.evalJS(
        'document.querySelector(\'#gmChessTimeBot button[data-tc="none"]\').getAttribute("aria-pressed")'
      );
      assert(defPressed === 'true', 'Chess default time control should be "none"');
      await page.click('#gmChessTimeBot button[data-tc="1+0"]');
      await page.waitFor(
        'document.querySelector(\'#gmChessTimeBot button[data-tc="1+0"]\').getAttribute("aria-pressed") === "true"',
        '1-minute clock selected'
      );
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');
      await page.waitFor(
        'document.getElementById("chessPlayModal").classList.contains("on") && document.querySelectorAll("#chBoard .ch-sq").length === 64',
        'Timed chess board opened'
      );
      const check = await page.evalJS(`(function(){
        var top = document.getElementById('chClockTop');
        var bot = document.getElementById('chClockBot');
        var board = document.getElementById('chBoard');
        var info = document.getElementById('chInfoBar');
        var tr = top.getBoundingClientRect();
        var br = board.getBoundingClientRect();
        var mr = bot.getBoundingClientRect();
        return {
          infoHidden: info.classList.contains('hidden'),
          topAbove: tr.bottom <= br.top + 4,
          botBelow: mr.top >= br.bottom - 4,
          topAria: top.getAttribute('aria-label') || '',
          botAria: bot.getAttribute('aria-label') || '',
          started: chClockStarted,
        };
      })()`);
      assert(check.infoHidden, 'info bar should be hidden in timed chess');
      assert(check.topAbove, 'opponent clock should sit above the board');
      assert(check.botBelow, 'player clock should sit below the board');
      assert(check.topAria.length > 0 && check.botAria.length > 0, 'both clocks must have aria-label');
      assert(check.started === false, 'clocks should not start before White moves');
    },
    async playMove(page, ctxLabel, spec) {
      await page.click('#chBoard button[onclick="onChessSquareClick(6,4)"]');
      await page.waitFor(
        '!!document.querySelector(\'#chBoard button[onclick="onChessSquareClick(4,4)"].mv\')',
        'Timed chess legal move e4 highlighted'
      );
      await page.click('#chBoard button[onclick="onChessSquareClick(4,4)"]');
      await page.waitFor('chSeq >= 2 && chClockStarted === true', 'Black clock started after White first move');
      await page.waitFor(
        'chSeq >= 3 && chTurn === "w" && document.getElementById("chClockBot").classList.contains("on")',
        'Bot replied and White clock is running',
        6000
      );
      try {
        await page.evalJS(`(function(){
          if (!window._origTestDateNow) {
            window._origTestDateNow = Date.now;
            window._testNowOffset = 0;
            Date.now = function(){ return window._origTestDateNow() + window._testNowOffset; };
            window._restoreTestNow = function(){
              if (window._origTestDateNow) {
                Date.now = window._origTestDateNow;
                delete window._origTestDateNow;
                delete window._testNowOffset;
                delete window._restoreTestNow;
              }
            };
          }
          window._testNowOffset = 52500;
          chClockTick();
        })()`);
        await page.waitFor(
          'document.getElementById("chClockBot").classList.contains("low") && /[0-9٠-٩]:[0-9٠-٩]{2}[.٫][0-9٠-٩]/.test(document.getElementById("chClockBotTxt").textContent)',
          'Clock turns red under 20s and shows tenths under 10s'
        );
        await page.evalJS('window._testNowOffset = 65000; chClockTick();');
        await page.waitFor('chOver === true', 'Game ended on timeout');
      } finally {
        await page.evalJS('if (window._restoreTestNow) window._restoreTestNow();');
      }
      const timeoutTexts = { ar: 'انتهى وقتك', en: 'Your time is up', am: 'ጊዜዎ አልቋል' };
      const expected = timeoutTexts[(spec && spec.lang) || 'ar'] || timeoutTexts.ar;
      await page.waitFor(
        `(document.getElementById("chStatus") || {}).textContent.includes(${JSON.stringify(expected)})`,
        `timeout status includes "${expected}"`
      );
      await assertGameFits(page, `${ctxLabel} after-timeout`, this.modalId, [...this.keySelectors, '#chEnd button']);
    },
  },
  {
    id: 'sudoku',
    modalId: 'sudokuPlayModal',
    keySelectors: [
      '#sdBoard',
      '#sdPad',
      '#sdPad button[onclick="onSudokuNumClick(7)"]',
      '#sdPad button[onclick="onSudokuHint()"]',
    ],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("sudoku")\']');
      await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'Sudoku difficulty step visible');
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');
      await page.waitFor(
        'document.getElementById("sudokuPlayModal").classList.contains("on") && document.querySelectorAll("#sdBoard .sd-cell").length === 81',
        'Sudoku board opened'
      );
    },
    async playMove(page, ctxLabel) {
      await page.click('#sdBoard .sd-cell:not(.given)');
      await page.waitFor('!!document.querySelector("#sdBoard .sd-cell.sel")', 'Sudoku cell selected');
      await page.click('#sdPad button[onclick="onSudokuNumClick(7)"]');
      await page.waitFor(
        '(document.querySelector("#sdBoard .sd-cell.sel") || {}).textContent.trim() === "7"',
        'Sudoku digit 7 entered'
      );
      await assertGameFits(page, `${ctxLabel} after-digit`, this.modalId, this.keySelectors);
      await page.click('#sdPad button[onclick="onSudokuHint()"]');
      await page.waitFor(
        '(function(){ var c = document.querySelector("#sdBoard .sd-cell.sel"); return c && !c.classList.contains("err") && /^[1-9]$/.test(c.textContent.trim()); })()',
        'Sudoku hint filled valid digit'
      );
    },
  },
  {
    id: 'blockblast',
    modalId: 'bbPlayModal',
    keySelectors: [
      '#bbBoard',
      '#bbTray',
      '#bbExtraRow',
      '#btnBbDaily',
      '#bbExtraRow button[onclick="toggleBbStats()"]',
    ],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("blockblast")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'Block Blast modes visible');
      await page.click('#btnSoloGameMode');
      await page.waitFor(
        'document.getElementById("bbPlayModal").classList.contains("on") && document.querySelectorAll("#bbBoard .bb-cell").length === 64',
        'Block Blast board opened'
      );
    },
    async playMove(page) {
      await page.click('#bbTray .bb-slot:not(.used)');
      await page.waitFor('!!document.querySelector("#bbTray .bb-slot.sel")', 'Block Blast piece selected');
      await page.click('#bbBoard .bb-cell[data-r="3"][data-c="3"]');
      await page.waitFor(
        'bbScore > 0 && document.querySelectorAll("#bbTray .bb-slot.used").length >= 1',
        'Block Blast piece placed on board'
      );
    },
  },
  {
    id: 'memory',
    modalId: 'memoryPlayModal',
    keySelectors: ['#memGrid'],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("memory")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'Memory modes visible');
      await page.click('#btnBotGameMode');
      await page.waitFor('!!document.querySelector("#gmStepBotLevel:not(.hidden)")', 'Memory bot level visible');
      await page.click('#gmStepBotLevel button[onclick*="startSelectedBotGame(\'easy\')"]');
      await page.waitFor(
        'document.getElementById("memoryPlayModal").classList.contains("on") && document.querySelectorAll("#memGrid .mem-card").length >= 12',
        'Memory grid opened'
      );
    },
    async playMove(page) {
      await page.click('#memGrid .mem-card:nth-child(1)');
      await page.waitFor(
        'document.querySelectorAll("#memGrid .mem-card.open").length >= 1',
        'Memory card flipped open'
      );
    },
  },
  {
    id: 'numtrack',
    modalId: 'numTrackModal',
    keySelectors: ['#ntGrid'],
    async launch(page) {
      await page.click('#storeGamesList button[onclick*=\'selectGameOption("numtrack")\']');
      await page.waitFor('!!document.querySelector("#gmStepModes:not(.hidden)")', 'Number Track modes visible');
      await page.click('#btnSoloGameMode');
      await page.waitFor(
        'document.getElementById("numTrackModal").classList.contains("on") && document.querySelectorAll("#ntGrid .nt-tile").length >= 16',
        'Number Track grid opened'
      );
    },
    async playMove(page) {
      const idx = await page.evalJS(`(function(){
        var tiles = document.querySelectorAll('#ntGrid .nt-tile');
        for (var i = 0; i < tiles.length; i++) {
          if (tiles[i].textContent.trim() === '1') return tiles[i].getAttribute('data-i');
        }
        return null;
      })()`);
      assert(idx !== null, 'Number Track tile 1 not found');
      await page.click(`#ntGrid .nt-tile[data-i="${idx}"]`);
      await page.waitFor(
        `ntNext === 2 && document.querySelector('#ntGrid .nt-tile[data-i="${idx}"]').classList.contains('done')`,
        'Number Track tile 1 marked done'
      );
    },
  },
];

async function runAllGamesSuite(page, spec) {
  for (const vp of VIEWPORTS) {
    const vpLabel = `${vp.width}x${vp.height}`;
    await page.setViewport(vp.width, vp.height);
    for (const game of GAMES) {
      const ctxLabel = `${spec.lang} ${vpLabel} ${game.id}`;
      await openStore(page);
      await game.launch(page);
      await assertGameFits(page, `${ctxLabel} before-move`, game.modalId, game.keySelectors);
      await game.playMove(page, ctxLabel, spec);
      await assertGameFits(page, `${ctxLabel} after-move`, game.modalId, game.keySelectors);
      await closeGameModal(page, game.modalId);
    }
  }
}

module.exports = { runAllGamesSuite, closeGameModal };
