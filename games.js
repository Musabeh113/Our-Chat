/* =========================================================
   Our chat — Dedicated Games Store Module (games.js)
   - Appears in "المحادثات" right under "السكرتير الخاص"
   - Opens "المتجر" with 3 games:
     1) إكس أو (X O) — with winning strike-through line!
     2) أونو (UNO) — full playable UNO vs Bot or Friend
     3) السلم والثعبان — 100-square board, 1–6 dice, ladders & snakes
   ========================================================= */
(function(){
  var GAMES_AVATAR = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">'
    + '<rect width="120" height="120" rx="34" fill="#d99a1e"/>'
    + '<rect x="22" y="38" width="76" height="46" rx="22" fill="#ffffff"/>'
    + '<rect x="34" y="57" width="22" height="8" rx="4" fill="#1a5fd0"/>'
    + '<rect x="41" y="50" width="8" height="22" rx="4" fill="#1a5fd0"/>'
    + '<circle cx="76" cy="55" r="5.5" fill="#c9302c"/>'
    + '<circle cx="86" cy="65" r="5.5" fill="#1b8a3d"/>'
    + '</svg>'
  );

  var storeCss = [
    '.store-list{display:grid;grid-template-columns:1fr;gap:10px;margin:10px 0}',
    '.store-app-card{border:1.5px solid var(--line);border-radius:18px;padding:14px;background:var(--surface-2);display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:var(--start);width:100%}',
    '.store-app-card.selected{border-color:var(--accent);background:var(--accent-softer)}',
    '.store-app-title{font-weight:700;font-size:calc(16px*var(--fs))}',
    '.store-app-sub{font-size:calc(13px*var(--fs));color:var(--sub);margin-top:2px}',
    '.store-empty{text-align:center;color:var(--sub);font-size:calc(14px*var(--fs));padding:18px 8px}',
    '.xo-board-wrap{position:relative;max-width:270px;margin:14px auto}',
    '.xo-board{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}',
    '.xo-cell{aspect-ratio:1/1;border:2px solid var(--line);border-radius:16px;background:var(--surface);font-size:calc(34px*var(--fs));font-weight:700;display:flex;align-items:center;justify-content:center;color:var(--ink);transition:background .15s,border-color .15s}',
    '.xo-cell.x{color:var(--accent)}',
    '.xo-cell.o{color:var(--err)}',
    '.xo-cell.win{background:var(--saffron-soft);border-color:var(--saffron)}',
    '.xo-win-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5}',
    '.xo-win-line{stroke-width:12;stroke-linecap:round;stroke-dasharray:450;stroke-dashoffset:450;animation:xoStrike .35s ease-out forwards}',
    '@keyframes xoStrike{to{stroke-dashoffset:0}}',
    '.xo-status{font-weight:700;font-size:calc(16px*var(--fs));margin:8px 0;color:var(--ink)}',
    '.ring-timer-pill{display:inline-block;background:var(--saffron-soft);color:var(--saffron-ink);font-weight:700;padding:4px 12px;border-radius:999px;font-size:calc(14px*var(--fs));margin:6px 0}',

    /* Snakes & Ladders */
    '.sl-wrap{position:relative;width:100%;max-width:340px;aspect-ratio:1/1;margin:10px auto;border:2px solid var(--line);border-radius:14px;overflow:hidden;direction:ltr;background:var(--surface-2)}',
    '.sl-grid{display:grid;grid-template-columns:repeat(10,1fr);grid-template-rows:repeat(10,1fr);width:100%;height:100%}',
    '.sl-cell{border:0.5px solid rgba(127,127,127,.2);font-size:9.5px;font-weight:700;color:var(--sub);display:flex;align-items:flex-start;justify-content:flex-start;padding:2px;position:relative}',
    '.sl-cell.alt{background:rgba(26,95,208,.05)}',
    '.sl-cell.goal{background:var(--saffron-soft);color:var(--saffron-ink)}',
    '.sl-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2}',
    '.sl-tokens{position:absolute;inset:0;pointer-events:none;z-index:4}',
    '.sl-pawn{position:absolute;width:18px;height:18px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);transform:translate(-50%,-50%);transition:left .32s ease,top .32s ease;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:800;color:#fff}',
    '.sl-pawn.p1{background:#1a5fd0}',
    '.sl-pawn.p2{background:#c9302c}',
    '.sl-dice-row{display:flex;align-items:center;justify-content:center;gap:12px;margin:10px 0}',
    '.sl-dice-face{width:54px;height:54px;border-radius:14px;background:var(--surface-2);border:2px solid var(--accent);display:flex;align-items:center;justify-content:center;font-size:calc(34px*var(--fs));line-height:1}',
    '.sl-legend{display:flex;justify-content:center;gap:14px;font-size:calc(13px*var(--fs));font-weight:600;margin-bottom:4px}',
    '.sl-dot{display:inline-block;width:11px;height:11px;border-radius:50%;margin-left:4px;vertical-align:middle}',

    /* UNO */
    /* UNO table (PR 39: our own look — felt table, seats, bubble cards) */
    '#unoPlayModal .modal-card{max-width:520px;padding:14px 12px 16px}',
    '.uno-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;font-size:calc(13px*var(--fs));font-weight:700;color:var(--sub)}',
    '.uno-top .ut-chip{display:inline-flex;align-items:center;gap:6px;background:var(--surface-2);border-radius:999px;padding:4px 10px}',
    '.uno-color-pill{display:inline-block;padding:2px 10px;border-radius:999px;font-size:calc(12.5px*var(--fs));font-weight:800;color:#fff;transition:background .25s}',
    '.uno-color-pill.red{background:#e5484d}.uno-color-pill.blue{background:#2f6fe4}.uno-color-pill.green{background:#1f9d57}.uno-color-pill.yellow{background:#f2b632;color:#2a1d00}',
    '#unoFelt{--uc:#e5484d;--ucg:rgba(229,72,77,.34);position:relative;direction:ltr;display:grid;grid-template-columns:minmax(62px,auto) 1fr minmax(62px,auto);grid-template-rows:auto 1fr auto;grid-template-areas:"l t r" "l c r" "s s s";gap:4px;min-height:300px;padding:10px 6px 10px;border-radius:26px;overflow:hidden;color:#eef2ff;background:radial-gradient(120% 70% at 50% 0%,rgba(255,255,255,.14),transparent 60%),radial-gradient(circle at 50% 55%,#2b2f6e 0%,#191b47 55%,#0f1030 100%);box-shadow:inset 0 0 0 2px rgba(255,255,255,.08),inset 0 0 46px var(--ucg),0 8px 24px rgba(10,12,40,.35);transition:box-shadow .35s}',
    '#unoFelt::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.5;background-image:radial-gradient(rgba(255,255,255,.55) 1px,transparent 1.4px),radial-gradient(rgba(255,255,255,.3) 1px,transparent 1.4px);background-size:46px 46px,29px 29px;background-position:0 0,13px 17px;-webkit-mask-image:linear-gradient(transparent,#000 55%);mask-image:linear-gradient(transparent,#000 55%)}',
    '#unoFelt[data-color="blue"]{--uc:#2f6fe4;--ucg:rgba(47,111,228,.38)}',
    '#unoFelt[data-color="green"]{--uc:#1f9d57;--ucg:rgba(31,157,87,.36)}',
    '#unoFelt[data-color="yellow"]{--uc:#f2b632;--ucg:rgba(242,182,50,.34)}',
    'html[dir="rtl"] #unoFelt .uno-seat,html[dir="rtl"] #unoFelt .uno-status,html[dir="rtl"] #unoFelt .uno-log,html[dir="rtl"] #unoFelt .uno-wild-pick,html[dir="rtl"] #unoFelt .uno-win-banner{direction:rtl}',
    '.uno-seat{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;font-size:calc(11.5px*var(--fs));font-weight:700}',
    '.uno-seat.seat-t{grid-area:t}.uno-seat.seat-l{grid-area:l;align-self:center}.uno-seat.seat-r{grid-area:r;align-self:center}',
    '.uno-seat .us-av{position:relative;display:inline-flex}',
    '.uno-seat .gm-pchip-av{width:40px;height:40px;box-shadow:0 0 0 2px rgba(255,255,255,.75)}',
    '.uno-seat .gm-pchip-av.av-framed::before,.uno-seat .gm-pchip-av.av-framed::after{font-size:12px}',
    '.uno-seat.turn .gm-pchip-av{box-shadow:0 0 0 3px var(--uc),0 0 16px 4px var(--ucg)}',
    '.uno-seat.turn .us-av::after{content:"";position:absolute;inset:-7px;border-radius:50%;border:2px solid var(--uc);animation:unoPulse 1.2s ease-out infinite;pointer-events:none}',
    '@keyframes unoPulse{from{transform:scale(.85);opacity:.9}to{transform:scale(1.25);opacity:0}}',
    '.uno-seat .us-cnt{position:absolute;bottom:-4px;inset-inline-end:-10px;min-width:22px;height:22px;padding:0 5px;border-radius:11px;background:#fff;color:#191b47;font-size:calc(12px*var(--fs));font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35)}',
    '.uno-seat .us-nm{max-width:84px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#dfe4ff}',
    '.uno-seat .us-fan{display:flex;justify-content:center;height:24px;margin-top:1px}',
    '.uno-seat .us-fan .uno-mini{margin-inline-start:-10px;transform:rotate(var(--r,0deg));transform-origin:50% 120%}',
    '.uno-seat .us-fan .uno-mini:first-child{margin-inline-start:0}',
    '.uno-seat .us-last{background:#ffcc33;color:#3a2600;border-radius:999px;padding:1px 8px;font-size:calc(10.5px*var(--fs));font-weight:900;animation:unoWobble 1s ease-in-out infinite}',
    '@keyframes unoWobble{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg) scale(1.06)}}',
    '.uno-center{grid-area:c;position:relative;display:flex;align-items:center;justify-content:center;gap:22px;min-height:150px}',
    '.uno-ring{position:absolute;left:50%;top:50%;width:176px;height:176px;margin:-88px 0 0 -88px;border-radius:50%;border:3px dashed var(--uc);opacity:.55;pointer-events:none;animation:unoSpin 9s linear infinite;transition:border-color .35s}',
    '.uno-ring::before,.uno-ring::after{content:"";position:absolute;width:0;height:0;border:8px solid transparent}',
    '.uno-ring::before{top:-9px;left:50%;margin-left:-4px;border-left:12px solid var(--uc);border-right:0}',
    '.uno-ring::after{bottom:-9px;left:50%;margin-left:-8px;border-right:12px solid var(--uc);border-left:0}',
    '#unoFelt.ccw .uno-ring{animation-direction:reverse}',
    '#unoFelt.ccw .uno-ring::before{border-left:0;border-right:12px solid var(--uc);margin-left:-8px}',
    '#unoFelt.ccw .uno-ring::after{border-right:0;border-left:12px solid var(--uc);margin-left:-4px}',
    '@keyframes unoSpin{to{transform:rotate(360deg)}}',
    '.uno-pile{position:relative;width:64px;height:94px;z-index:1}',
    '.uno-pile .uno-card{position:absolute;left:0;top:0;transform:rotate(var(--r,0deg))}',
    '.uno-pile .uno-card.under{filter:brightness(.82)}',
    '.uno-card{width:64px;height:94px;border-radius:13px;border:2.5px solid rgba(255,255,255,.95);box-shadow:0 4px 12px rgba(0,0,0,.35);display:inline-flex;align-items:center;justify-content:center;font-weight:900;color:#fff;position:relative;flex:0 0 auto;padding:0;font-family:inherit;user-select:none;-webkit-tap-highlight-color:transparent;overflow:hidden;--k1:#ff6b70;--k2:#d42a35;--kc:#d42a35;background:repeating-linear-gradient(135deg,rgba(255,255,255,.07) 0 6px,transparent 6px 13px),linear-gradient(155deg,var(--k1),var(--k2))}',
    '.uno-card.blue{--k1:#5d95ff;--k2:#1c55c9;--kc:#1c55c9}',
    '.uno-card.green{--k1:#3fcf81;--k2:#14824a;--kc:#14824a}',
    '.uno-card.yellow{--k1:#ffd35c;--k2:#e39b12;--kc:#b87900}',
    '.uno-card.wild{--k1:#3b3f7a;--k2:#15173a;--kc:#15173a}',
    '.uno-card .uc-b{width:44px;height:44px;border-radius:50% 50% 50% 14%;background:#fff;color:var(--kc);display:flex;align-items:center;justify-content:center;font-size:calc(21px*var(--fs));line-height:1;box-shadow:inset 0 -3px 0 rgba(0,0,0,.12),0 2px 5px rgba(0,0,0,.18)}',
    '.uno-card .uc-b.sm{font-size:calc(17px*var(--fs))}',
    '.uno-card.wild .uc-b{background:radial-gradient(circle,#15173a 0 56%,transparent 58%),conic-gradient(#e5484d 0 25%,#2f6fe4 0 50%,#1f9d57 0 75%,#f2b632 0);color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.6)}',
    '.uno-card>span{direction:ltr}',
    '.uno-card .uc-i{position:absolute;font-size:calc(11px*var(--fs));line-height:1;text-shadow:0 1px 2px rgba(0,0,0,.35)}',
    '.uno-card .uc-i.a{top:5px;left:6px}.uno-card .uc-i.z{bottom:5px;right:6px;transform:rotate(180deg)}',
    '.uno-card.wild.as-red{box-shadow:0 0 0 3px #e5484d,0 4px 12px rgba(0,0,0,.35)}.uno-card.wild.as-blue{box-shadow:0 0 0 3px #2f6fe4,0 4px 12px rgba(0,0,0,.35)}.uno-card.wild.as-green{box-shadow:0 0 0 3px #1f9d57,0 4px 12px rgba(0,0,0,.35)}.uno-card.wild.as-yellow{box-shadow:0 0 0 3px #f2b632,0 4px 12px rgba(0,0,0,.35)}',
    '.uno-back,.uno-mini{background:radial-gradient(circle at 30% 20%,#5a4bd1,transparent 60%),linear-gradient(155deg,#3a2f9b,#141537);border:2px solid rgba(255,255,255,.92);box-shadow:0 2px 6px rgba(0,0,0,.4);position:relative;flex:0 0 auto}',
    '.uno-back::after,.uno-mini::after{content:"";position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50% 50% 50% 14%;background:conic-gradient(#e5484d 0 25%,#2f6fe4 0 50%,#1f9d57 0 75%,#f2b632 0);border:2px solid #fff}',
    '.uno-mini{display:inline-block;width:16px;height:24px;border-radius:4px;border-width:1.5px}',
    '.uno-mini::after{width:8px;height:8px;margin:-4px 0 0 -4px;border-width:1px}',
    '.uno-deck{width:64px;height:94px;border-radius:13px;cursor:pointer;color:#fff;font-family:inherit;padding:0;box-shadow:3px 3px 0 -1px #262a63,3px 3px 0 1px rgba(255,255,255,.75),6px 6px 0 -1px #1c1f4d,6px 6px 0 1px rgba(255,255,255,.55),0 10px 18px rgba(0,0,0,.45);transition:transform .12s,opacity .15s}',
    '.uno-deck .ud-lbl{position:absolute;left:50%;bottom:-11px;transform:translateX(-50%);white-space:nowrap;background:#fff;color:#191b47;border-radius:999px;padding:2px 9px;font-size:calc(11.5px*var(--fs));font-weight:900;z-index:2;box-shadow:0 2px 6px rgba(0,0,0,.35)}',
    '.uno-deck.go{animation:unoNudge 1.6s ease-in-out infinite}',
    '@keyframes unoNudge{0%,70%,100%{transform:none}80%{transform:translateY(-5px) rotate(-3deg)}90%{transform:translateY(-2px) rotate(2deg)}}',
    '.uno-deck:active{transform:translate(2px,2px) scale(.97)}',
    '.uno-deck:disabled{opacity:.55;cursor:not-allowed;animation:none}',
    '.uno-status{grid-area:s;position:relative;z-index:1;justify-self:center;max-width:100%;margin:8px 0 0;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:6px 14px;font-weight:800;font-size:calc(14px*var(--fs));color:#fff}',
    '.uno-status.mine{background:var(--uc);border-color:transparent;color:#fff;box-shadow:0 0 18px var(--ucg)}',
    '#unoFelt[data-color="yellow"] .uno-status.mine{color:#2a1d00}',
    '.uno-log{position:relative;z-index:1;grid-column:1/-1;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:18px;font-size:calc(11.5px*var(--fs));font-weight:600;color:rgba(230,234,255,.62)}',
    '.uno-log .ul-row{display:flex;align-items:center;gap:5px}',
    '.uno-log .ul-row:last-child{color:#fff}',
    '.uno-log .ul-nm{max-width:110px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.uno-log .ul-chip{direction:ltr;display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 4px;border-radius:6px;font-size:calc(11px*var(--fs));font-weight:900;color:#fff;border:1.5px solid #fff}',
    '.uno-log .ul-chip.red{background:#e5484d}.uno-log .ul-chip.blue{background:#2f6fe4}.uno-log .ul-chip.green{background:#1f9d57}.uno-log .ul-chip.yellow{background:#f2b632;color:#2a1d00}',
    '.uno-burst{position:absolute;left:50%;top:50%;z-index:3;transform:translate(-50%,-50%);font-size:calc(46px*var(--fs));font-weight:900;color:#fff;text-shadow:0 0 18px var(--uc),0 3px 0 rgba(0,0,0,.35);pointer-events:none;animation:unoBurst .9s ease-out forwards}',
    '@keyframes unoBurst{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}25%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-80%) scale(1.4)}}',
    '.uno-pile .uno-card.land{animation:unoLand .38s cubic-bezier(.2,.9,.3,1.2)}',
    '@keyframes unoLand{from{transform:translateY(-46px) scale(1.25) rotate(-14deg);opacity:.2}to{transform:rotate(var(--r,0deg));opacity:1}}',
    '.uno-wild-pick{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(10,11,35,.72);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);font-weight:800;font-size:calc(15px*var(--fs))}',
    '.uno-wild-pick.hidden{display:none}',
    '.uno-win-banner{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;text-align:center;background:radial-gradient(circle at 50% 40%,rgba(12,14,46,.80),rgba(8,9,30,.93));-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);animation:unoWinIn .45s ease-out}',
    '.uno-win-banner.hidden{display:none}',
    '.uno-win-banner .uwb-emoji{font-size:calc(54px*var(--fs));line-height:1;animation:unoWinPop .6s ease-out}',
    '.uno-win-banner .uwb-ttl{font-size:calc(23px*var(--fs));font-weight:900;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.55)}',
    '.uno-win-banner .uwb-sub{font-size:calc(13.5px*var(--fs));font-weight:700;color:rgba(230,234,255,.85);max-width:88%;line-height:1.5}',
    '.uno-win-banner.win .uwb-ttl{color:#ffd35c;text-shadow:0 0 22px rgba(242,182,50,.7)}',
    '@keyframes unoWinIn{from{opacity:0}to{opacity:1}}',
    '@keyframes unoWinPop{0%{transform:scale(.3);opacity:0}60%{transform:scale(1.18)}100%{transform:scale(1);opacity:1}}',
    '.uno-picker{display:grid;grid-template-columns:repeat(4,auto);gap:12px}',
    '.uno-pick-btn{width:58px;height:58px;border-radius:50% 50% 50% 16%;border:3px solid #fff;color:#fff;font-family:inherit;font-weight:800;font-size:calc(11.5px*var(--fs));cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.45);transition:transform .12s}',
    '.uno-pick-btn:active{transform:scale(.92)}',
    '.uno-pick-btn.red{background:#e5484d}.uno-pick-btn.blue{background:#2f6fe4}.uno-pick-btn.green{background:#1f9d57}.uno-pick-btn.yellow{background:#f2b632;color:#2a1d00}',
    '.uno-hand-lbl{display:flex;justify-content:space-between;align-items:center;margin:10px 4px 0;font-size:calc(12.5px*var(--fs));font-weight:700;color:var(--sub)}',
    '.uno-hand{display:flex;justify-content:flex-start;overflow-x:auto;overflow-y:hidden;padding:20px 22px 8px;min-height:128px;-webkit-overflow-scrolling:touch;border-radius:20px;transition:background .25s}',
    '.uno-hand.mine{background:var(--accent-softer,rgba(47,111,228,.08))}',
    '.uno-hand .uno-card{margin-inline-start:var(--ov,-10px);transform:translateY(var(--y,0px)) rotate(var(--r,0deg));transform-origin:50% 110%;transition:transform .16s,filter .16s}',
    '.uno-hand .uno-card:first-child{margin-inline-start:auto}',
    '.uno-hand .uno-card:last-child{margin-inline-end:auto}',
    '.uno-hand .uno-card.playable{cursor:pointer;transform:translateY(calc(var(--y,0px) - 14px)) rotate(var(--r,0deg));box-shadow:0 0 0 2px #fff,0 8px 18px rgba(0,0,0,.35),0 0 14px rgba(255,255,255,.55);z-index:1}',
    '.uno-hand .uno-card.playable:hover,.uno-hand .uno-card.playable:focus-visible{transform:translateY(calc(var(--y,0px) - 22px)) rotate(0deg);z-index:2}',
    '.uno-hand .uno-card.dim{filter:saturate(.55) brightness(.78);cursor:not-allowed}',
    '.uno-hand.wait .uno-card.dim{filter:none}',
    '.uno-hand .uno-card.fresh{animation:unoFresh .42s cubic-bezier(.2,.9,.3,1.1) backwards;animation-delay:var(--d,0ms)}',
    '@keyframes unoFresh{from{transform:translateY(-70px) scale(.6) rotate(-20deg);opacity:0}}',
    'html.rocket #unoFelt *,html.rocket #unoFelt::before,html.rocket .uno-hand .uno-card{animation:none!important}',
    'html.rocket #unoFelt::before{display:none}',
    '#unoBurst{position:absolute;inset:0;pointer-events:none;z-index:3}',
    '#unoFelt.n2{grid-template-columns:0 1fr 0}',

    /* Chess (الشطرنج) */
    '.ch-info-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--surface-2);border-radius:14px;padding:8px 12px;margin-bottom:8px;font-size:calc(13.5px*var(--fs));font-weight:600}',
    '.ch-board{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));grid-template-rows:repeat(8,minmax(0,1fr));width:100%;max-width:352px;aspect-ratio:1/1;margin:8px auto;border:3px solid #6b4c30;border-radius:12px;overflow:hidden;direction:ltr;box-shadow:var(--shadow-1)}',
    '.ch-sq{border:0;padding:0;margin:0;width:100%;height:100%;min-width:0;min-height:0;aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;user-select:none;transition:background .12s}',
    '.ch-sq.light{background:#f0d9b5}',
    '.ch-sq.dark{background:#b58863}',
    '.ch-sq.sel{background:#f6e27a!important;box-shadow:inset 0 0 0 2.5px #1a5fd0}',
    '.ch-sq.last{background:rgba(246,210,80,.62)!important}',
    '.ch-sq.chk{background:#ef6258!important}',
    '.ch-sq.mv::after{content:"";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:30%;height:30%;border-radius:50%;background:rgba(22,32,44,.34);pointer-events:none;z-index:2}',
    '.ch-sq.cap::after{content:"";position:absolute;inset:3px;border-radius:50%;border:3.5px solid rgba(201,48,44,.75);pointer-events:none;z-index:2}',
    '.ch-pc-svg{width:84%;height:84%;display:block;pointer-events:none;flex:0 0 auto;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.28))}',
    '.ch-cap-row{min-height:24px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:2px;margin:2px 0 4px}',
    '.ch-cap-svg{width:20px;height:20px;display:inline-block;flex:0 0 auto}',
    '@media(prefers-color-scheme:dark){.ch-cap-svg{filter:drop-shadow(0 0 1px rgba(255,255,255,.7))}}',
    'html[data-look="night"] .ch-cap-svg,html[data-look="neon"] .ch-cap-svg,html[data-look="blackgold"] .ch-cap-svg{filter:drop-shadow(0 0 1px rgba(255,255,255,.7))}',
    '.ch-tc-box{display:flex;flex-direction:column;gap:6px;margin:0 0 10px;text-align:start}',
    '.ch-tc-lbl{display:flex;align-items:center;gap:6px;font-size:calc(13.5px*var(--fs));font-weight:700;color:var(--ink)}',
    '.ch-tc-lbl svg{color:var(--sub)}',
    '.ch-tc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
    '.ch-tc-grid .chip{min-height:var(--tap,44px);padding:6px 4px;margin:0;font-size:calc(13px*var(--fs));font-weight:700;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.15;border:1.5px solid var(--line);background:var(--surface-2);color:var(--ink);border-radius:999px}',
    '.ch-tc-grid .chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}',
    '.ch-seat{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px;padding:4px 8px;border-radius:14px;background:var(--surface-2);border:1.5px solid var(--line);margin:4px auto;max-width:352px}',
    '.ch-seat.active{border-color:var(--accent);background:var(--accent-softer)}',
    '.ch-seat.low{border-color:var(--err)}',
    '.ch-seat-who{display:flex;align-items:center;gap:6px;min-width:0;flex:1;text-align:start}',
    '.ch-seat-meta{display:flex;flex-direction:column;min-width:0;flex:1;line-height:1.15}',
    '.ch-seat-name{font-size:calc(13px*var(--fs));font-weight:700;line-height:1.35;text-align:var(--start);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}',
    '.ch-dot-pc{width:12px;height:12px;border-radius:50%;flex:none}',
    '.ch-dot-pc.w{background:#ffffff;border:1.5px solid #1b222c}',
    '.ch-dot-pc.b{background:#1b222c;border:1.5px solid #cbd5e1}',
    '.ch-caps{display:flex;align-items:center;flex-wrap:nowrap;overflow:hidden;gap:1px;min-height:18px;min-width:0}',
    '.ch-caps:empty{display:none}',
    '.ch-clk{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:74px;min-height:32px;padding:3px 10px;border-radius:999px;font-variant-numeric:tabular-nums;font-weight:700;font-size:calc(14px*var(--fs));line-height:1.1;direction:ltr;background:var(--surface);color:var(--sub);border:1.5px solid var(--line);flex:none;white-space:nowrap}',
    '.ch-clk svg{width:15px;height:15px;fill:currentColor;flex:none;display:block}',
    '.ch-clk.on{background:var(--accent);color:var(--accent-ink);border-color:transparent;box-shadow:var(--shadow-1)}',
    '.ch-clk.low{background:var(--err-soft);color:var(--err);border-color:var(--err)}',
    '.ch-clk.low.on{background:var(--err);color:var(--err-ink);border-color:transparent}',
    'html[data-fs="xl"] #chessPlayModal .ch-board{max-width:min(352px,calc(100vh - 316px));max-width:min(352px,calc(100dvh - 316px))}',
    '.missions-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap}',
    '.store-game-thumb{width:52px;height:52px;border-radius:14px;flex:0 0 auto;display:block;object-fit:cover;box-shadow:var(--shadow-1);background:var(--surface)}',
    '.store-app-left{display:flex;align-items:center;gap:12px;min-width:0;flex:1}',

    /* Sudoku (سودوكو) */
    '.sd-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--surface-2);border-radius:14px;padding:8px 12px;margin-bottom:8px;font-size:calc(13.5px*var(--fs));font-weight:600}',
    '.sd-board{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));grid-template-rows:repeat(9,minmax(0,1fr));width:100%;max-width:356px;aspect-ratio:1/1;margin:8px auto;border:2.5px solid var(--ink);border-radius:12px;overflow:hidden;direction:ltr;background:var(--surface);box-shadow:var(--shadow-1)}',
    '.sd-cell{border:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:0;margin:0;width:100%;height:100%;min-width:0;min-height:0;background:var(--surface);color:var(--accent);font-size:clamp(16px,4.8vw,22px);font-weight:700;display:flex;align-items:center;justify-content:center;user-select:none;transition:background .1s}',
    '.sd-cell.b-r{border-right:2.5px solid var(--ink)}',
    '.sd-cell.b-b{border-bottom:2.5px solid var(--ink)}',
    '.sd-cell.no-r{border-right:0}',
    '.sd-cell.no-b{border-bottom:0}',
    '.sd-cell.given{color:var(--ink);font-weight:800;background:var(--surface-2)}',
    '.sd-cell.rel{background:var(--accent-softer)}',
    '.sd-cell.same{background:var(--accent-soft)}',
    '.sd-cell.sel{background:#ffe599!important;color:#16202c!important;box-shadow:inset 0 0 0 2px var(--accent)}',
    '.sd-cell.err{background:var(--err-soft)!important;color:var(--err)!important}',
    '.sd-pad{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;max-width:356px;margin:10px auto 6px}',
    '.sd-key{border:1.5px solid var(--line);border-radius:12px;min-height:42px;background:var(--surface-2);color:var(--ink);font-size:calc(18px*var(--fs));font-weight:700;display:flex;align-items:center;justify-content:center;transition:transform .08s,background .12s}',
    '.sd-key:active{transform:scale(.95)}',
    '.sd-key.act{background:var(--accent-soft);color:var(--accent);border-color:transparent;font-size:calc(14px*var(--fs))}',
    '.sd-key.done{opacity:.42}',


    /* Block Blast (بلوك بلاست) */
    '.bb-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--surface-2);border-radius:14px;padding:8px 14px;margin-bottom:8px;font-size:calc(14px*var(--fs));font-weight:700}',
    '.bb-score-val{color:var(--accent);font-size:calc(17px*var(--fs));font-weight:800}',
    '.bb-best-val{color:var(--saffron-ink);font-size:calc(15px*var(--fs));font-weight:800}',
    '.bb-board{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));grid-template-rows:repeat(8,minmax(0,1fr));gap:3px;width:100%;max-width:344px;aspect-ratio:1/1;margin:8px auto;padding:6px;background:#192338;border-radius:16px;direction:ltr;box-shadow:inset 0 2px 8px rgba(0,0,0,.45),var(--shadow-1);touch-action:none;user-select:none}',
    '.bb-cell{border-radius:6px;background:#263450;position:relative;transition:transform .12s,background .12s,opacity .16s}',
    '.bb-cell.filled{box-shadow:inset 0 2px 0 rgba(255,255,255,.35),inset 0 -2px 0 rgba(0,0,0,.28),0 1px 3px rgba(0,0,0,.35)}',
    '.bb-cell.prev-ok{opacity:.78;transform:scale(.94);box-shadow:inset 0 0 0 2px #fff}',
    '.bb-cell.prev-clear{box-shadow:inset 0 0 0 2.5px #fef08a,0 0 10px rgba(250,204,21,.85)!important;filter:brightness(1.25)}',
    '.bb-cell.blasting{animation:bbBlast .32s ease-out forwards}',
    '@keyframes bbBlast{0%{transform:scale(1.12);filter:brightness(1.8);opacity:1}100%{transform:scale(.15);opacity:0}}',
    '.bb-c0{background:linear-gradient(145deg,#ff5c5c,#d92626)}',
    '.bb-c1{background:linear-gradient(145deg,#3b82f6,#1d4ed8)}',
    '.bb-c2{background:linear-gradient(145deg,#22c55e,#15803d)}',
    '.bb-c3{background:linear-gradient(145deg,#fbbf24,#d97706)}',
    '.bb-c4{background:linear-gradient(145deg,#a855f7,#7e22ce)}',
    '.bb-c5{background:linear-gradient(145deg,#06b6d4,#0e7490)}',
    '.bb-c6{background:linear-gradient(145deg,#fb923c,#ea580c)}',
    '.bb-tray{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:344px;margin:10px auto 6px;min-height:94px;align-items:center}',
    '.bb-slot{background:var(--surface-2);border:2px solid var(--line);border-radius:16px;min-height:92px;display:flex;align-items:center;justify-content:center;padding:8px;touch-action:none;user-select:none;cursor:grab;transition:border-color .15s,background .15s,transform .12s,opacity .15s}',
    '.bb-slot:active{cursor:grabbing}',
    '.bb-slot.sel{border-color:var(--accent);background:var(--accent-soft);transform:translateY(-3px)}',
    '.bb-slot.used{opacity:.22;pointer-events:none;border-style:dashed}',
    '.bb-slot.unfit{opacity:.42;filter:grayscale(.45)}',
    '.bb-mini{display:grid;gap:2px;direction:ltr;pointer-events:none}',
    '.bb-mcell{width:var(--bb-mc,14px);height:var(--bb-mc,14px);border-radius:3.5px}',
    '.bb-mcell.on{box-shadow:inset 0 1.5px 0 rgba(255,255,255,.35),inset 0 -1.5px 0 rgba(0,0,0,.25)}',
    '.bb-ghost{position:fixed;z-index:999;pointer-events:none;display:grid;gap:3px;direction:ltr;transform:translate(-50%,-50%);filter:drop-shadow(0 10px 16px rgba(0,0,0,.45))}',
    '.bb-gcell{border-radius:6px}',
    '.bb-gcell.on{box-shadow:inset 0 2px 0 rgba(255,255,255,.38),inset 0 -2px 0 rgba(0,0,0,.28)}',
    '.bb-c7{background:radial-gradient(circle at 35% 30%,#6b7280,#111827)}',
    '.bb-c8{background:linear-gradient(145deg,#fde047,#f59e0b)}',
    '.bb-c9{background:linear-gradient(135deg,#ef4444,#f59e0b,#22c55e,#3b82f6,#a855f7)}',
    '.bb-c7.on::after,.bb-cell.bb-c7::after,.bb-gcell.bb-c7::after{content:"💣"}',
    '.bb-c8.on::after,.bb-cell.bb-c8::after,.bb-gcell.bb-c8::after{content:"⚡"}',
    '.bb-mcell.bb-c7,.bb-mcell.bb-c8,.bb-cell.bb-c7,.bb-cell.bb-c8,.bb-gcell.bb-c7,.bb-gcell.bb-c8{display:flex;align-items:center;justify-content:center;font-size:12px;line-height:1}',
    '.bb-cell.bb-c7,.bb-cell.bb-c8,.bb-gcell.bb-c7,.bb-gcell.bb-c8{font-size:18px}',
    '.bb-mcell.bb-c7,.bb-mcell.bb-c8{width:26px;height:26px;border-radius:8px;font-size:17px}',
    '.bb-slot{position:relative}',
    '.bb-slot.rare{border-color:#f59e0b;box-shadow:0 0 0 2px rgba(245,158,11,.25),0 0 14px rgba(245,158,11,.35);animation:bbRare 1.6s ease-in-out infinite}',
    '@keyframes bbRare{50%{box-shadow:0 0 0 2px rgba(245,158,11,.45),0 0 22px rgba(245,158,11,.6)}}',
    '.bb-rare-tag{position:absolute;bottom:3px;inset-inline:0;font-size:calc(10.5px*var(--fs));font-weight:800;color:var(--saffron-ink);pointer-events:none}',
    '.bb-board-wrap{position:relative;max-width:344px;margin:0 auto}',
    '.bb-board.critical{box-shadow:inset 0 2px 8px rgba(0,0,0,.45),0 0 0 3px #ef4444,0 0 22px rgba(239,68,68,.6);animation:bbCrit 1s ease-in-out infinite}',
    '@keyframes bbCrit{50%{box-shadow:inset 0 2px 8px rgba(0,0,0,.45),0 0 0 3px #fca5a5,0 0 30px rgba(239,68,68,.85)}}',
    '.bb-board.shake{animation:bbShake .35s ease}',
    '@keyframes bbShake{20%{transform:translate(-4px,2px)}40%{transform:translate(4px,-2px)}60%{transform:translate(-3px,-1px)}80%{transform:translate(2px,1px)}}',
    '.bb-pop{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:3}',
    '.bb-pop span{font-size:calc(30px*var(--fs));font-weight:900;color:#fff;-webkit-text-stroke:1px rgba(0,0,0,.35);text-shadow:0 3px 0 rgba(0,0,0,.35),0 0 18px var(--pc,#facc15);animation:bbPop .9s ease-out forwards;white-space:nowrap}',
    '.bb-pop span.big{font-size:calc(40px*var(--fs))}',
    '@keyframes bbPop{0%{transform:scale(.4);opacity:0}18%{transform:scale(1.25);opacity:1}35%{transform:scale(1)}100%{transform:translateY(-40px) scale(1);opacity:0}}',
    '.bb-combo{display:flex;align-items:center;justify-content:center;gap:6px;font-weight:800;font-size:calc(14px*var(--fs));color:#f97316;margin:-2px 0 4px}',
    '.bb-combo i{width:8px;height:8px;border-radius:50%;background:#f97316;display:inline-block}',
    '.bb-combo i.off{background:var(--line)}',
    '.bb-extra{display:flex;gap:6px;justify-content:center;flex-wrap:nowrap;margin-top:8px}',
    '.bb-rank{display:flex;align-items:center;gap:8px;justify-content:center;font-size:calc(12.5px*var(--fs));color:var(--sub);margin:2px 0 4px}',
    '.bb-rank b{color:var(--ink)}',
    '.bb-meter{flex:0 0 90px;height:7px;border-radius:99px;background:var(--surface-2);overflow:hidden}',
    '.bb-meter i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--accent),#f59e0b);transition:width .5s}',
    '.bb-over{background:var(--surface-2);border-radius:18px;padding:14px 12px;margin:10px 0 4px;animation:bbOverIn .35s ease-out}',
    '@keyframes bbOverIn{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}',
    '.bb-over-score{font-size:calc(38px*var(--fs));font-weight:900;line-height:1.1}',
    '.bb-over-msg{font-weight:700;margin:6px 0 8px}',
    '.bb-over-msg.rec{color:var(--ok)}',
    '.bb-over .bb-meter{flex:none;width:100%;height:10px;margin:6px 0}',
    '.bb-over-small{font-size:calc(12.5px*var(--fs));color:var(--sub);margin:4px 0}',
    '.bb-over .m-btn.lg{margin-top:8px;font-size:calc(17px*var(--fs))}',
    '.bb-skins{display:flex;gap:8px;flex-wrap:wrap}',
    '.bb-skin{border:2px solid transparent;background:var(--surface);border-radius:12px;padding:6px 10px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:4px;font-weight:700;font-size:calc(13px*var(--fs))}',
    '.bb-skin.on{border-color:var(--accent)}',
    '.bb-skin.lock{opacity:.55}',
    '#bbPlayModal.skin-candy .bb-c0{background:linear-gradient(145deg,#ffb3c7,#ff7aa2)}#bbPlayModal.skin-candy .bb-c1{background:linear-gradient(145deg,#b3d4ff,#7aa8ff)}#bbPlayModal.skin-candy .bb-c2{background:linear-gradient(145deg,#b8f5c9,#6fdc95)}#bbPlayModal.skin-candy .bb-c3{background:linear-gradient(145deg,#fff1a8,#ffd25e)}#bbPlayModal.skin-candy .bb-c4{background:linear-gradient(145deg,#e2c6ff,#bf8cff)}#bbPlayModal.skin-candy .bb-c5{background:linear-gradient(145deg,#b5f3f6,#68dbe3)}#bbPlayModal.skin-candy .bb-c6{background:linear-gradient(145deg,#ffd2b0,#ffa76b)}',
    '#bbPlayModal.skin-gems .bb-c0,#bbPlayModal.skin-gems .bb-c1,#bbPlayModal.skin-gems .bb-c2,#bbPlayModal.skin-gems .bb-c3,#bbPlayModal.skin-gems .bb-c4,#bbPlayModal.skin-gems .bb-c5,#bbPlayModal.skin-gems .bb-c6{box-shadow:inset 3px 3px 0 rgba(255,255,255,.55),inset -3px -3px 0 rgba(0,0,0,.25)}',
    '#bbPlayModal.skin-gems .bb-c0{background:linear-gradient(135deg,#ff8a8a 0%,#e0115f 50%,#7a0026 100%)}#bbPlayModal.skin-gems .bb-c1{background:linear-gradient(135deg,#8ab4ff 0%,#0f52ba 50%,#06204f 100%)}#bbPlayModal.skin-gems .bb-c2{background:linear-gradient(135deg,#8affc1 0%,#009b4d 50%,#003d1f 100%)}#bbPlayModal.skin-gems .bb-c3{background:linear-gradient(135deg,#fff3a0 0%,#e8a800 50%,#7a4d00 100%)}#bbPlayModal.skin-gems .bb-c4{background:linear-gradient(135deg,#e0a8ff 0%,#9966cc 50%,#3d1466 100%)}#bbPlayModal.skin-gems .bb-c5{background:linear-gradient(135deg,#a8fff6 0%,#0fa3b1 50%,#04444a 100%)}#bbPlayModal.skin-gems .bb-c6{background:linear-gradient(135deg,#ffc8a0 0%,#e2582c 50%,#6b1e05 100%)}',
    '#bbPlayModal.skin-neon .bb-c0{background:#111;box-shadow:inset 0 0 0 2px #ff2d75,0 0 8px #ff2d75}#bbPlayModal.skin-neon .bb-c1{background:#111;box-shadow:inset 0 0 0 2px #2d9bff,0 0 8px #2d9bff}#bbPlayModal.skin-neon .bb-c2{background:#111;box-shadow:inset 0 0 0 2px #39ff88,0 0 8px #39ff88}#bbPlayModal.skin-neon .bb-c3{background:#111;box-shadow:inset 0 0 0 2px #ffe63d,0 0 8px #ffe63d}#bbPlayModal.skin-neon .bb-c4{background:#111;box-shadow:inset 0 0 0 2px #c04dff,0 0 8px #c04dff}#bbPlayModal.skin-neon .bb-c5{background:#111;box-shadow:inset 0 0 0 2px #2dfff1,0 0 8px #2dfff1}#bbPlayModal.skin-neon .bb-c6{background:#111;box-shadow:inset 0 0 0 2px #ff8a2d,0 0 8px #ff8a2d}',
    '#bbPlayModal.skin-gold .bb-c0,#bbPlayModal.skin-gold .bb-c1,#bbPlayModal.skin-gold .bb-c2,#bbPlayModal.skin-gold .bb-c3,#bbPlayModal.skin-gold .bb-c4,#bbPlayModal.skin-gold .bb-c5,#bbPlayModal.skin-gold .bb-c6{box-shadow:inset 2px 2px 0 rgba(255,255,255,.6),inset -2px -2px 0 rgba(90,50,0,.35)}',
    '#bbPlayModal.skin-gold .bb-c0,#bbPlayModal.skin-gold .bb-c3,#bbPlayModal.skin-gold .bb-c6{background:linear-gradient(145deg,#fff2b3,#d4a017 55%,#8a6100)}#bbPlayModal.skin-gold .bb-c1,#bbPlayModal.skin-gold .bb-c4{background:linear-gradient(145deg,#f5f5f5,#b8b8b8 55%,#6e6e6e)}#bbPlayModal.skin-gold .bb-c2,#bbPlayModal.skin-gold .bb-c5{background:linear-gradient(145deg,#ffd9b3,#c07a3a 55%,#6b3a10)}',
    '.bb-chip{border:1.5px solid var(--line);background:var(--surface-2);color:var(--ink);border-radius:999px;padding:4px 10px;min-height:30px;--hit:-8.5px;min-width:0;flex:0 1 auto;display:inline-flex;align-items:center;justify-content:center;gap:4px;font-weight:700;font-size:calc(13px*var(--fs));line-height:1.2;text-align:center}',
    '.bb-chip.on{background:var(--accent-soft);color:var(--accent);border-color:transparent}',
    '.bb-stats{margin-top:10px;text-align:start;background:var(--surface-2);border-radius:14px;padding:10px 12px}',
    '.bb-stats h4{margin:2px 0 6px;font-size:calc(14px*var(--fs))}',
    '.bb-stat-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px}',
    '.bb-stat{background:var(--surface-1,var(--bg));border-radius:10px;padding:6px 8px}',
    '.bb-stat b{display:block;font-size:calc(17px*var(--fs));color:var(--accent)}',
    '.bb-stat small{color:var(--ink-2,var(--muted));font-size:calc(11.5px*var(--fs))}',
    '.bb-mis{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--line);font-size:calc(13px*var(--fs))}',
    '.bb-mis .st{font-weight:700;white-space:nowrap}',
    '.bb-mis .st.ok{color:var(--ok,#16a34a)}',

    /* Multiplayer Player Avatars & Frames Strip */
    '.gm-players-bar{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin:4px 0 8px}',
    '.gm-pchip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 6px;border-radius:999px;background:var(--surface-2);border:1.5px solid var(--line);font-size:calc(12.5px*var(--fs));font-weight:700;color:var(--ink);transition:border-color .15s,background .15s,transform .12s}',
    '.gm-pchip.active{border-color:var(--accent);background:var(--accent-soft);transform:scale(1.03)}',
    '.gm-pchip-av{position:relative;width:24px;height:24px;border-radius:50%;flex:0 0 auto;display:inline-flex}',
    '.gm-pchip-av>img:not(.av-frame-img){width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.gm-pchip-av.av-framed::before,.gm-pchip-av.av-framed::after{font-size:8px}',
    '.gm-pdot{width:10px;height:10px;border-radius:50%;display:inline-block;flex:0 0 auto;border:1.5px solid #fff}',

    /* 4-Pawn Snakes & Ladders */
    '.sl-pawn.p3{background:#1b8a3d}',
    '.sl-pawn.p4{background:#7e22ce}',


    /* Block Blast 2-Minute Friend Challenge */
    '.bb-timer-pill{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;background:var(--saffron-soft);color:var(--saffron-ink);font-weight:800;font-size:calc(14px*var(--fs));font-variant-numeric:tabular-nums}',
    '.bb-timer-pill.low{background:var(--err-soft);color:var(--err);animation:recPulse 1s infinite}',

    /* Memory Match Game (الذاكرة) */
    '.nt-grid{display:grid;gap:6px;max-width:360px;margin:8px auto;direction:ltr}',
    '.nt-tile{aspect-ratio:1/1;border:0;border-radius:12px;color:#fff;font-size:clamp(18px,5.5vw,26px);font-weight:800;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;text-shadow:0 1px 3px rgba(0,0,0,.45);box-shadow:var(--shadow-1);transition:transform .1s,opacity .2s,filter .15s}',
    '.nt-tile:active{transform:scale(.93)}',
    '.nt-tile.done{opacity:.28;filter:grayscale(.5);cursor:default}',
    '.nt-tile.bad{animation:ntShake .3s}',
    '.nt-track{max-width:360px;height:8px;margin:2px auto 0;border-radius:999px;background:var(--surface-2);overflow:hidden}',
    '.nt-fill{height:100%;width:100%;border-radius:999px;background:var(--accent);transition:width .25s linear,background .3s}',
    '.nt-fill.low{background:#e23b3b}',
    '@keyframes ntShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}',
    '.nt-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:6px 2px;font-weight:800;font-size:calc(14px*var(--fs))}',
    '.nt-bar .nt-timer{color:var(--accent);font-variant-numeric:tabular-nums}',
    '.nt-levels{display:flex;gap:6px;justify-content:center;margin:4px 0 2px}',
    '.nt-levels.nt-locked{opacity:.5;pointer-events:none}',
    '.nt-opp{display:flex;justify-content:space-between;align-items:center;gap:10px;max-width:360px;margin:6px auto 0;padding:6px 12px;border-radius:12px;background:var(--surface-2);font-weight:800;font-size:calc(13.5px*var(--fs))}',
    '.nt-opp .nt-opp-pr{color:var(--accent);font-variant-numeric:tabular-nums}',
    '.mem-grid{display:grid;gap:8px;max-width:348px;margin:10px auto;direction:ltr}',
    '.mem-card{aspect-ratio:1/1;border:2px solid var(--line);border-radius:14px;background:linear-gradient(145deg,#1a5fd0,#124396);color:#fff;font-size:clamp(24px,7vw,34px);font-weight:800;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;box-shadow:var(--shadow-1);transition:transform .16s,background .16s,border-color .16s}',
    '.mem-card:active{transform:scale(.95)}',
    '.mem-card.open{background:var(--surface);color:var(--ink);border-color:var(--accent);transform:rotateY(0deg)}',
    '.mem-card.matched{background:var(--ok-soft);color:var(--ok);border-color:var(--ok);cursor:default;opacity:.92}',
    '.mem-card .mem-q{font-size:calc(20px*var(--fs));opacity:.85;font-weight:800}',
    '.mc-open{margin-bottom:10px}',
    '.mc-tabs{justify-content:center;margin:2px auto 10px}',
    '.mc-body{max-height:56vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:10px}',
    '.mc-sub{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}',
    '.mc-sub .seg button{padding:6px 12px;min-height:44px;font-size:calc(13px*var(--fs))}',
    '.mc-h{font-weight:800;margin:6px 2px 0;font-size:calc(15px*var(--fs))}',
    '.mc-row{display:flex;align-items:center;gap:10px;background:var(--surface-2);border-radius:14px;padding:8px 10px}',
    '.mc-row.me{outline:2px solid var(--accent)}',
    '.mc-rank{width:26px;text-align:center;font-weight:800;flex:0 0 auto}',
    '.mc-av{width:36px;height:36px;border-radius:50%;object-fit:cover;flex:0 0 auto;background:var(--surface)}',
    '.mc-main{flex:1;min-width:0}',
    '.mc-name{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:var(--start)}',
    '.mc-meta{color:var(--sub);font-size:calc(12.5px*var(--fs))}',
    '.mc-score{font-weight:800;font-size:calc(16px*var(--fs));flex:0 0 auto}',
    '.mc-vs{display:flex;gap:6px;align-items:center;font-weight:800;flex:0 0 auto}',
    '.mc-vs .w{color:var(--ok)} .mc-vs .l{color:var(--err)}',
    '.mc-tag{font-size:calc(12px*var(--fs));padding:2px 8px;border-radius:999px;font-weight:700;flex:0 0 auto}',
    '.mc-tag.w{background:var(--ok-soft);color:var(--ok)} .mc-tag.l{background:var(--surface);color:var(--sub)}',
    '.mc-empty{text-align:center;color:var(--sub);padding:14px 6px;line-height:1.7}',

    /* Small phones: keep game modals fully visible without scrolling; leaves 390x844+ untouched */
    '@media(max-width:600px) and (max-height:780px){'
    + '#ourChatGamesModalsWrap>.modal-backdrop:not(#gamesModal) .modal-card{max-height:98vh;max-height:98dvh;padding:10px 12px calc(10px + env(safe-area-inset-bottom))}'
    + '#ourChatGamesModalsWrap>.modal-backdrop:not(#gamesModal) .modal-card::before{height:4px;margin:-4px auto 6px}'
    + '#ourChatGamesModalsWrap>.modal-backdrop:not(#gamesModal) .modal-hdr{margin-bottom:4px;gap:6px}'
    + '#ourChatGamesModalsWrap>.modal-backdrop:not(#gamesModal) .modal-hdr h3{font-size:calc(16.5px*var(--fs));line-height:1.25;min-width:0}'
    + '#ourChatGamesModalsWrap>.modal-backdrop:not(#gamesModal) .modal-hdr .m-icon-btn{width:40px;height:40px}'
    + '#ourChatGamesModalsWrap>.modal-backdrop:not(#gamesModal) .xo-status{font-size:calc(13.5px*var(--fs));line-height:1.25;margin:2px 0 4px}'
    + '#bbPlayModal .bb-bar{padding:5px 12px;margin-bottom:4px;border-radius:12px;font-size:calc(13px*var(--fs))}'
    + '#bbPlayModal .bb-score-val{font-size:calc(15.5px*var(--fs))}'
    + '#bbPlayModal .bb-best-val{font-size:calc(14px*var(--fs))}'
    + '#bbPlayModal .bb-rank{font-size:calc(12px*var(--fs));gap:6px;margin:0 0 2px;white-space:nowrap}'
    + '#bbPlayModal .bb-rank>span:not(.bb-meter){min-width:0;overflow:hidden;text-overflow:ellipsis}'
    + '#bbPlayModal .bb-meter{flex:0 0 60px;height:6px}'
    + '#bbPlayModal .bb-combo{font-size:calc(12.5px*var(--fs));margin:0 0 2px}'
    + '#bbPlayModal .bb-board-wrap{max-width:min(344px,calc(100vh - 336px));max-width:min(344px,calc(100dvh - 336px))}'
    + '#bbPlayModal .bb-board{max-width:100%;margin:4px auto;gap:2.5px;border-radius:14px}'
    + '#bbPlayModal .bb-tray{max-width:min(344px,100%);margin:6px auto 4px;gap:6px;min-height:76px;--bb-mc:12px}'
    + '#bbPlayModal .bb-slot{min-height:76px;padding:5px;border-radius:14px}'
    + '#bbPlayModal .bb-extra{margin-top:4px;gap:5px;flex-wrap:nowrap}'
    + '#bbPlayModal .bb-chip{--hit:0px;padding:6px 8px;min-height:44px;font-size:calc(12px*var(--fs));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:0 1 auto;min-width:0}'
    + '#sudokuPlayModal .sd-bar{padding:5px 12px;margin-bottom:4px;border-radius:12px;font-size:calc(13px*var(--fs))}'
    + '#sudokuPlayModal .sd-board{margin:4px auto;max-width:min(356px,calc(100vh - 315px));max-width:min(356px,calc(100dvh - 315px))}'
    + '#sudokuPlayModal .sd-pad{max-width:356px;gap:5px;margin:6px auto 2px}'
    + '#sudokuPlayModal .sd-key{min-height:40px;border-radius:10px;font-size:calc(17px*var(--fs))}'
    + '#sudokuPlayModal .sd-key.act{font-size:calc(13.5px*var(--fs))}'
    + '#ourChatGamesModalsWrap #unoPlayModal .modal-card{padding:8px 10px calc(8px + env(safe-area-inset-bottom))}'
    + '#unoPlayModal .uno-top{margin-bottom:4px;font-size:calc(12px*var(--fs))}'
    + '#unoPlayModal .uno-top .ut-chip{padding:2px 8px}'
    + '#unoFelt{min-height:0;padding:8px 6px 6px;gap:2px;border-radius:20px}'
    + '#unoFelt .uno-seat{gap:1px;font-size:calc(11px*var(--fs))}'
    + '#unoFelt .uno-seat .gm-pchip-av{width:34px;height:34px}'
    + '#unoFelt .uno-seat .us-fan{height:18px;margin-top:0}'
    + '#unoFelt .uno-mini{width:13px;height:18px}'
    + '#unoFelt .uno-mini::after{width:6px;height:6px;margin:-3px 0 0 -3px}'
    + '#unoFelt .uno-center{min-height:118px;gap:18px}'
    + '#unoFelt .uno-ring{width:146px;height:146px;margin:-73px 0 0 -73px}'
    + '#unoFelt .uno-status{margin:2px 0 0;padding:4px 12px;font-size:calc(13px*var(--fs))}'
    + '#unoFelt .uno-log{min-height:16px;font-size:calc(11px*var(--fs));gap:1px}'
    + '#unoPlayModal .uno-hand-lbl{margin:4px 4px 0;font-size:calc(12px*var(--fs))}'
    + '#unoPlayModal .uno-hand{padding:18px 20px 10px;min-height:126px}'
    + '#slPlayModal .gm-players-bar{margin:2px 0 4px;gap:4px}'
    + '#slPlayModal .sl-wrap{margin:4px auto;max-width:min(340px,calc(100vh - 285px));max-width:min(340px,calc(100dvh - 285px))}'
    + '#slPlayModal .sl-dice-row{margin:6px 0 2px}'
    + '#chessPlayModal .ch-seat{margin:2px auto;min-height:36px;padding:3px 8px}'
    + '#chessPlayModal .ch-board{margin:4px auto;max-width:min(352px,calc(100vh - 306px));max-width:min(352px,calc(100dvh - 306px))}'
    + '#chessPlayModal #chEnd .m-btn.lg{min-height:44px;padding:8px 16px;margin:4px 0 0;font-size:calc(15px*var(--fs))}'
    + '}',
    '#gmStepStore .seg{display:flex;width:100%}',
    '#gmStepStore .seg button{flex:1;padding:8px 6px;min-width:0;min-height:44px;font-size:calc(13.5px*var(--fs));line-height:1.25}',
    '#gmStepStore .seg button{display:inline-flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap}',
    '#gmStepStore .seg button>span:last-child{white-space:normal}',
    '#gmReadyBox .rp-me{flex-direction:column;align-items:stretch;gap:8px}',
    '#gmReadyBox .rp-me.on{flex-direction:row;align-items:center}',
    '#gmReadyBox .rp-btns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;width:100%}',
    '#gmReadyBox .rp-btns button{min-width:0;min-height:44px;padding:6px 4px;font-size:calc(13px*var(--fs));white-space:normal;line-height:1.2}'
  ].join('\n');

  var styleEl = document.createElement('style');
  styleEl.id = 'ourChatGamesStyle';
  styleEl.textContent = storeCss;
  document.head.appendChild(styleEl);

  function chTcHtml(boxId){
    return '      <div id="' + boxId + '" class="ch-tc-box hidden">'
      + '        <div class="ch-tc-lbl"><i data-ic="clock" data-c="svg-ic-xs"></i><span>وقت اللعبة</span></div>'
      + '        <div class="ch-tc-grid" role="group" aria-label="وقت اللعبة">'
      + '          <button type="button" class="chip" data-tc="none" aria-pressed="true" onclick="setChessTimeKey(\'none\')">بلا وقت</button>'
      + '          <button type="button" class="chip" data-tc="1+0" aria-pressed="false" onclick="setChessTimeKey(\'1+0\')">دقيقة</button>'
      + '          <button type="button" class="chip" data-tc="3+0" aria-pressed="false" onclick="setChessTimeKey(\'3+0\')">٣ دقائق</button>'
      + '          <button type="button" class="chip" data-tc="3+2" aria-pressed="false" onclick="setChessTimeKey(\'3+2\')">٣+٢</button>'
      + '          <button type="button" class="chip" data-tc="5+0" aria-pressed="false" onclick="setChessTimeKey(\'5+0\')">٥ دقائق</button>'
      + '          <button type="button" class="chip" data-tc="10+0" aria-pressed="false" onclick="setChessTimeKey(\'10+0\')">١٠ دقائق</button>'
      + '        </div>'
      + '      </div>';
  }
  var storeModalsHtml = ''
    + '<div id="gamesModal" class="modal-backdrop top" onclick="if(event.target===this)hideModal(\'gamesModal\')">'
    + '  <div id="gamesModalCard" class="modal-card" role="dialog" aria-modal="true" aria-label="المتجر">'
    + '    <div class="modal-hdr"><h3 id="gmModalTitle">المتجر</h3><button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'gamesModal\')" aria-label="إغلاق"><i data-ic="close"></i></button></div>'
    + '    <div id="gmStepStore">'
    + '      <input id="storeFind" class="search-box store-find" type="search" placeholder="ابحث في المتجر" aria-label="ابحث في المتجر" autocomplete="off" oninput="storeFind()">'
    + '      <div class="seg store-tabs" role="tablist" style="margin-bottom:10px">'
    + '        <button type="button" id="stTabStickers" role="tab" aria-selected="false" aria-controls="storeStickersTab" onclick="storeSetStoreTab(\'stickers\')"><i data-ic="emoji" data-c="svg-ic-sm"></i> <span>ملصقات وابتسامات</span></button>'
    + '        <button type="button" id="stTabLook" role="tab" aria-selected="false" aria-controls="storeLookTab" onclick="storeSetStoreTab(\'look\')"><i data-ic="sparkle" data-c="svg-ic-sm"></i> <span>الشكل</span></button>'
    + '        <button type="button" class="on" id="stTabGames" role="tab" aria-selected="true" aria-controls="storeGamesSection" onclick="storeSetStoreTab(\'games\')"><i data-ic="games" data-c="svg-ic-sm"></i> <span>الأدوات والألعاب</span></button>'
    + '      </div>'
    + '      <div id="storeFound" class="hidden"></div>'
    + '      <div id="storeStickersTab" class="hidden" role="tabpanel" aria-labelledby="stTabStickers">'
    + '        <div id="storeStkGroups" class="store-groups" role="group" aria-label="المجموعات"></div>'
    + '        <div id="storeStickersList" class="store-ax-list"></div>'
    + '      </div>'
    + '      <div id="storeLookTab" class="hidden" role="tabpanel" aria-labelledby="stTabLook">'
    + '        <div class="field-hint">تختارها وتغيّرها من «حسابي › الشكل». اضغط «افتح» ونأخذك إليها.</div>'
    + '        <div id="storeLookList" class="shop-perks-list"></div>'
    + '        <div id="storeLookAddons" class="store-ax-list"></div>'
    + '      </div>'
    + '      <div id="storeGamesSection" role="tabpanel" aria-labelledby="stTabGames">'
    + '        <button type="button" class="m-btn tonal full mc-open" style="margin-bottom:8px" onclick="openMyChallenges()">🏆 تحدياتي وترتيبك بين أصحابك</button>'
    + '        <div class="field-hint" id="storeGamesHint">اضغط على أي لعبة لبدء اللعب مباشرة:</div>'
    + '        <div id="storeGamesList" class="store-list"></div>'
    + '        <div id="storeToolsBox">'
    + '          <div class="shop-sub-h">أدوات</div>'
    + '          <div class="field-hint">إضافات اختيارية لك وحدك، ويمكنك إزالتها متى شئت:</div>'
    + '          <div id="storeAddonsList" class="shop-perks-list store-ax-list"></div>'
    + '        </div>'
    + '      </div>'
    + '    </div>'
    + '    <div id="gmStepModes" class="hidden">'
    + '      <div class="field-hint">كيف تريد أن تلعب؟</div>'
    + '      <button type="button" class="m-btn success lg full hidden" id="btnSoloGameMode" onclick="startSoloSelectedGame()">اللعب الفردي (١ لاعب)</button>'
    + '      <button type="button" class="m-btn lg full" id="btnBotGameMode" onclick="goToBotLevels()">اللعب مع شخص آلي</button>'
    + '      <button type="button" class="m-btn tonal lg full" id="btnFriendsGameMode" onclick="openFriendsForGame()">اللعب مع الأصدقاء</button>'
    + '      <button type="button" class="m-btn success lg full" id="btnChallengeLink" onclick="shareGameChallenge()">تحدّى صاحب برابط 🔗</button>'
    + '      <button type="button" class="m-btn ghost full" onclick="showGamesStep(\'store\')">رجوع إلى المتجر</button>'
    + '    </div>'
    + '    <div id="gmStepBotLevel" class="hidden">'
    + '      <div id="gmPlayerCountBox" class="hidden" style="margin-bottom:10px">'
    + '        <div class="field-hint">اختر عدد اللاعبين:</div>'
    + '        <div class="seg" id="gmPlayerCountSeg" style="justify-content:center;margin:6px auto">'
    + '          <button type="button" data-cnt="2" class="on" onclick="setBotPlayerCount(2)">٢ لاعبين</button>'
    + '          <button type="button" data-cnt="3" onclick="setBotPlayerCount(3)">٣ لاعبين</button>'
    + '          <button type="button" data-cnt="4" onclick="setBotPlayerCount(4)">٤ لاعبين</button>'
    + '        </div>'
    + '      </div>'
    + chTcHtml('gmChessTimeBot')
    + '      <div class="field-hint" id="gmBotLevelHint">اختر مستوى الصعوبة للروبوت الآلي:</div>'
    + '      <button type="button" class="m-btn success lg full" onclick="startSelectedBotGame(\'easy\')">سهل</button>'
    + '      <button type="button" class="m-btn tonal lg full" onclick="startSelectedBotGame(\'medium\')">متوسط</button>'
    + '      <button type="button" class="m-btn danger lg full" onclick="startSelectedBotGame(\'hard\')">صعب</button>'
    + '      <button type="button" class="m-btn ghost full" onclick="onBotLevelBack()">رجوع</button>'
    + '    </div>'

    + '    <div id="gmStepFriends" class="hidden">'
    + chTcHtml('gmChessTimeFriends')
    + '      <div class="field-hint" id="gmFriendsStepHint">اختر صديقاً لإرسال مشاركة اللعب إليه:</div>'
    + '      <div id="gmFriendsGameList" style="display:flex;flex-direction:column;gap:8px;margin:10px 0;max-height:260px;overflow-y:auto"></div>'
    + '      <button type="button" class="m-btn lg full hidden" id="btnStartMultiFriendGame" onclick="confirmMultiFriendInvite()">بدء وإرسال الدعوات</button>'
    + '      <div id="gmReadyBox" class="rp-box"></div>'
    + '      <button type="button" class="m-btn success full" onclick="shareGameChallenge()">صديقك ليس هنا؟ أرسل له رابط تحدٍّ 🔗</button>'
    + '      <button type="button" class="m-btn ghost full" onclick="showGamesStep(\'modes\')">رجوع</button>'
    + '    </div>'
    + '    <div id="gmStepMine" class="hidden">'
    + '      <div class="seg mc-tabs" id="mcTabs">'
    + '        <button type="button" data-tab="friends" class="on" onclick="mcSetTab(\'friends\')">ضد أصحابي</button>'
    + '        <button type="button" data-tab="bb" onclick="mcSetTab(\'bb\')">بلوك بلاست 🧱</button>'
    + '      </div>'
    + '      <div id="mcBody" class="mc-body"></div>'
    + '      <button type="button" class="m-btn ghost full" onclick="showGamesStep(\'store\')">رجوع إلى المتجر</button>'
    + '    </div>'
    + '    <div id="gmStepRinging" class="hidden center-txt">'
    + '      <div class="modal-ic ring"><i data-ic="bell"></i></div>'
    + '      <h3 id="gmRingTitle" style="margin:6px 0">جارٍ الرنين على الصديق…</h3>'
    + '      <div class="ring-timer-pill" id="gmRingTimer">01:00</div>'
    + '      <p class="dlg-body" id="gmRingSub">لديه دقيقة واحدة للرد على الدعوة.</p>'
    + '      <button type="button" class="m-btn danger-soft full" onclick="cancelGameRing()">إلغاء الرنين</button>'
    + '    </div>'
    + '  </div>'
    + '</div>'

    /* XO Modal */
    + '<div id="xoPlayModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="لعبة إكس أو">'
    + gmHead('xo', 'xoTitle', 'إكس أو (X O)', 'إعادة اللعب')
    + '    <div id="xoSubInfo" class="field-hint"></div>'
    + '    <div id="xoStatus" class="xo-status">دورك (X)</div>'
    + '    <div class="xo-board-wrap"><div id="xoBoard" class="xo-board"></div><svg id="xoWinSvg" class="xo-win-svg" viewBox="0 0 300 300"></svg></div>'
    + gmEnd('xo', 'العب مرة أخرى')
    + '  </div>'
    + '</div>'

    /* Snakes & Ladders Modal */
    + '<div id="slPlayModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="السلم والثعبان">'
    + gmHead('sl', 'slTitle', 'السلم والثعبان', 'إعادة اللعب')
    + '    <div id="slPlayersBar" class="gm-players-bar"></div>'
    + '    <div id="slStatus" class="xo-status">دورك — ارمِ النرد</div>'
    + '    <div class="sl-wrap"><div id="slGrid" class="sl-grid"></div><svg id="slSvg" class="sl-svg" viewBox="0 0 500 500"></svg><div id="slTokens" class="sl-tokens"></div></div>'
    + '    <div class="sl-dice-row">'
    + '      <div id="slDiceFace" class="sl-dice-face">🎲</div>'
    + '      <button type="button" class="m-btn lg" id="slRollBtn" onclick="onSlRollClick()">ارمِ النرد</button>'
    + '    </div>'
    + gmEnd('sl', 'العب مرة أخرى')
    + '  </div>'
    + '</div>'

    /* UNO Modal */
    + '<div id="unoPlayModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="لعبة أونو">'
    + gmHead('uno', 'unoTitle', 'أونو (UNO)', 'إعادة اللعب')
    + '    <div class="uno-top"><span class="ut-chip" id="unoPlayersCountLbl">٢ لاعبين</span><span class="ut-chip">اللون: <span id="unoColorBadge" class="uno-color-pill red">أحمر</span></span></div>'
    + '    <div id="unoFelt" data-color="red">'
    + '      <div id="unoOppsBar" style="display:contents" aria-label="الخصوم وأوراقهم"></div>'
    + '      <div class="uno-center">'
    + '        <div class="uno-ring" aria-hidden="true"></div>'
    + '        <button type="button" class="uno-deck uno-back" id="unoDrawBtn" onclick="onUnoDrawClick()" aria-label="اسحب ورقة"><span class="ud-lbl">اسحب ورقة</span></button>'
    + '        <div id="unoTopCardWrap" class="uno-pile" aria-label="الورقة الحالية"></div>'
    + '        <div id="unoBurst"></div>'
    + '      </div>'
    + '      <div id="unoStatus" class="uno-status" role="status">دورك</div>'
    + '      <div id="unoLog" class="uno-log" aria-live="polite"></div>'
    + '      <div id="unoColorPicker" class="uno-wild-pick hidden">'
    + '        <div>اختر اللون الجديد</div>'
    + '        <div class="uno-picker">'
    + '          <button type="button" class="uno-pick-btn red" onclick="unoPickWildColor(\'red\')">أحمر</button>'
    + '          <button type="button" class="uno-pick-btn blue" onclick="unoPickWildColor(\'blue\')">أزرق</button>'
    + '          <button type="button" class="uno-pick-btn green" onclick="unoPickWildColor(\'green\')">أخضر</button>'
    + '          <button type="button" class="uno-pick-btn yellow" onclick="unoPickWildColor(\'yellow\')">أصفر</button>'
    + '        </div>'
    + '      </div>'
    + '      <div id="unoWinBanner" class="uno-win-banner hidden" role="status" aria-live="assertive"></div>'
    + '    </div>'
    + '    <div class="uno-hand-lbl"><span>أوراقك</span><span id="unoMyCount"></span></div>'
    + '    <div id="unoHand" class="uno-hand"></div>'
    + gmEnd('uno', 'العب مرة أخرى')
    + '  </div>'
    + '</div>'

    /* Chess Modal (الشطرنج) */
    + '<div id="chessPlayModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="لعبة الشطرنج">'
    + gmHead('ch', 'chTitle', 'الشطرنج ♞', 'إعادة اللعب')
    + '    <div id="chInfoBar" class="ch-info-bar"><span id="chSideInfo">أنت: الأبيض ⚪</span><span id="chTurnInfo">دور الأبيض</span></div>'
    + '    <div id="chStatus" class="xo-status">دورك — اختر قطعة لتحريكها</div>'
    + '    <div id="chSeatTop" class="ch-seat hidden">'
    + '      <div class="ch-seat-who"><span id="chDotTop" class="ch-dot-pc b" aria-hidden="true"></span><div class="ch-seat-meta"><span id="chNameTop" class="ch-seat-name">الروبوت</span><div id="chSeatCapTop" class="ch-caps"></div></div></div>'
    + '      <div id="chClockTop" class="ch-clk" aria-label="ساعة الخصم: ١:٠٠"><span id="chClockTopIc"><i data-ic="clock"></i></span><span id="chClockTopTxt" class="noi18n">١:٠٠</span></div>'
    + '    </div>'
    + '    <div id="chCapTop" class="ch-cap-row"></div>'
    + '    <div id="chBoard" class="ch-board"></div>'
    + '    <div id="chCapBot" class="ch-cap-row"></div>'
    + '    <div id="chSeatBot" class="ch-seat hidden">'
    + '      <div class="ch-seat-who"><span id="chDotBot" class="ch-dot-pc w" aria-hidden="true"></span><div class="ch-seat-meta"><span id="chNameBot" class="ch-seat-name">أنت</span><div id="chSeatCapBot" class="ch-caps"></div></div></div>'
    + '      <div id="chClockBot" class="ch-clk" aria-label="ساعتك: ١:٠٠"><span id="chClockBotIc"><i data-ic="clock"></i></span><span id="chClockBotTxt" class="noi18n">١:٠٠</span></div>'
    + '    </div>'
    + gmEnd('ch', 'العب مرة أخرى')
    + '  </div>'
    + '</div>'

    /* Sudoku Modal (سودوكو) */
    + '<div id="sudokuPlayModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="لعبة سودوكو">'
    + gmHead('sd', 'sdTitle', 'سودوكو', 'لغز جديد')
    + '    <div class="sd-bar"><span id="sdMistakes">الأخطاء: ٠</span><span id="sdTimer">٠:٠٠</span></div>'
    + '    <div id="sdStatus" class="xo-status">اختر مربعاً وأدخل الرقم المناسب</div>'
    + '    <div id="sdBoard" class="sd-board"></div>'
    + '    <div id="sdPad" class="sd-pad"></div>'
    + gmEnd('sd', 'لغز جديد')
    + '  </div>'
    + '</div>'

    /* Block Blast Modal (بلوك بلاست) */
    + '<div id="bbPlayModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="لعبة بلوك بلاست">'
    + gmHead('bb', 'bbTitle', 'بلوك بلاست 🧱', 'إعادة اللعب')
    + '    <div class="bb-bar"><span>النقاط: <span id="bbScore" class="bb-score-val">٠</span></span><span id="bbTimerWrap" class="bb-timer-pill hidden">⏱️ <span id="bbTimer">٠٢:٠٠</span></span><span id="bbBestWrap">الأعلى: <span id="bbBest" class="bb-best-val">٠</span> 🏆</span></div>'
    + '    <div id="bbVsBar" class="gm-players-bar hidden"></div>'
    + '    <div id="bbRankLine" class="bb-rank hidden"></div>'
    + '    <div id="bbStatus" class="xo-status">اسحب قطعة للوحة أو اضغط لتضعها</div>'
    + '    <div id="bbComboMeter" class="bb-combo hidden"></div>'
    + '    <div class="bb-board-wrap"><div id="bbBoard" class="bb-board"></div><div id="bbPop" class="bb-pop"></div></div>'
    + '    <div id="bbOverCard" class="bb-over hidden"></div>'
    + '    <div id="bbTray" class="bb-tray"></div>'
    + '    <div id="bbExtraRow" class="bb-extra">'
    + '      <button type="button" class="bb-chip" id="btnBbDaily" onclick="toggleBbDailyMode()">📅 تحدي اليوم</button>'
    + '      <button type="button" class="bb-chip" onclick="toggleBbStats()">📊 إحصائياتي ومهامي</button>'
    + '    </div>'
    + '    <div id="bbStatsBox" class="bb-stats hidden"></div>'
    + '  </div>'
    + '</div>'

    /* Memory Game Modal (الذاكرة) */
    + '<div id="memoryPlayModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="لعبة الذاكرة">'
    + gmHead('mem', 'memTitle', 'الذاكرة 🧠', 'إعادة اللعب')
    + '    <div id="memPlayersBar" class="gm-players-bar"></div>'
    + '    <div id="memStatus" class="xo-status">اقلب بطاقتين متشابهتين</div>'
    + '    <div id="memGrid" class="mem-grid"></div>'
    + gmEnd('mem', 'العب مرة أخرى')
    + '  </div>'
    + '</div>'

    /* Number Tracking (تتبّع الأرقام) — a Schulte table: tap 1..N in order, positions reshuffle each round */
    + '<div id="numTrackModal" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="dialog" aria-modal="true" aria-label="لعبة تتبّع الأرقام">'
    + gmHead('nt', 'ntHdrTitle', 'تتبّع الأرقام 🔢', 'جولة جديدة')
    + '    <div class="nt-levels seg" id="ntLevels">'
    + '      <button type="button" data-n="4" onclick="numTrackSetLevel(4)">سهل 4×4</button>'
    + '      <button type="button" data-n="5" class="on" onclick="numTrackSetLevel(5)">5×5</button>'
    + '      <button type="button" data-n="6" onclick="numTrackSetLevel(6)">صعب 6×6</button>'
    + '    </div>'
    + '    <div class="nt-bar"><span>⏱️ <span id="ntTimer" class="nt-timer noi18n">30</span></span><span id="ntStatus">اضغط 1 للبدء</span><span id="ntBestWrap">الأفضل: <span id="ntBest" class="noi18n">—</span> 🏆</span></div>'
    + '    <div class="nt-track"><div id="ntBarFill" class="nt-fill"></div></div>'
    + '    <div id="ntOpp" class="nt-opp hidden"></div>'
    + '    <div id="ntGrid" class="nt-grid"></div>'
    + gmEnd('nt', 'جولة جديدة')
    + '  </div>'
    + '</div>';

  var wrap = document.createElement('div');
  wrap.id = 'ourChatGamesModalsWrap';
  wrap.innerHTML = storeModalsHtml;
  document.body.appendChild(wrap);
  if (typeof hydrateIcons === 'function') hydrateIcons(wrap);

  /* ---------- Register "الألعاب" in Chat Sidebar right under "السكرتير الخاص" (order: 2) ---------- */
  function registerGamesPlugin(){
    if(typeof registerChatPlugin === 'function'){
      registerChatPlugin({
        id: 'games_store',
        order: 3,
        getItem: function(){
          return {
            id: 'games_store_entry',
            chatId: 'games_store_entry',
            name: 'الألعاب',
            subtitle: 'المتجر: ألعاب (XO • أونو • الثعبان • شطرنج • سودوكو • بلوك بلاست • الذاكرة • تتبّع الأرقام) ⭐',
            avatar: GAMES_AVATAR,
            onclick: 'openGamesModal()'
          };
        }
      });
    }
  }
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', registerGamesPlugin);
  }else{
    registerGamesPlugin();
  }
})();

/* =========================================================
   Store Catalog & Shared Invite / Ring Engine
   ========================================================= */
function _svgDataUri(svg){ return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg); }

var GAME_THUMBS = {
  xo: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#e6eefc"/>'
    + '<line x1="29" y1="12" x2="29" y2="68" stroke="#9db8e8" stroke-width="3" stroke-linecap="round"/>'
    + '<line x1="51" y1="12" x2="51" y2="68" stroke="#9db8e8" stroke-width="3" stroke-linecap="round"/>'
    + '<line x1="12" y1="29" x2="68" y2="29" stroke="#9db8e8" stroke-width="3" stroke-linecap="round"/>'
    + '<line x1="12" y1="51" x2="68" y2="51" stroke="#9db8e8" stroke-width="3" stroke-linecap="round"/>'
    + '<path d="M15 15 L24 24 M24 15 L15 24" stroke="#1a5fd0" stroke-width="3.6" stroke-linecap="round"/>'
    + '<path d="M35.5 35.5 L44.5 44.5 M44.5 35.5 L35.5 44.5" stroke="#1a5fd0" stroke-width="3.6" stroke-linecap="round"/>'
    + '<path d="M56 56 L65 65 M65 56 L56 65" stroke="#1a5fd0" stroke-width="3.6" stroke-linecap="round"/>'
    + '<circle cx="60.5" cy="19.5" r="5.5" fill="none" stroke="#c9302c" stroke-width="3.4"/>'
    + '<circle cx="19.5" cy="60.5" r="5.5" fill="none" stroke="#c9302c" stroke-width="3.4"/>'
    + '<line x1="12" y1="12" x2="68" y2="68" stroke="#d99a1e" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>'
    + '</svg>'
  ),
  uno: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#1b2330"/>'
    + '<rect x="14" y="18" width="28" height="42" rx="6" fill="#1a5fd0" stroke="#fff" stroke-width="2" transform="rotate(-14 28 39)"/>'
    + '<rect x="38" y="18" width="28" height="42" rx="6" fill="#1b8a3d" stroke="#fff" stroke-width="2" transform="rotate(14 52 39)"/>'
    + '<rect x="25" y="14" width="30" height="46" rx="7" fill="#d93025" stroke="#fff" stroke-width="2.4"/>'
    + '<ellipse cx="40" cy="37" rx="12" ry="17" fill="#f0bd52" transform="rotate(-24 40 37)"/>'
    + '<text x="40" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="900" fill="#16202c">UNO</text>'
    + '</svg>'
  ),
  snakes: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#e3f4e8"/>'
    + '<rect x="10" y="10" width="60" height="60" rx="10" fill="#ffffff" stroke="#b9dfc4" stroke-width="2"/>'
    + '<line x1="20" y1="62" x2="36" y2="18" stroke="#1b8a3d" stroke-width="3.4" stroke-linecap="round"/>'
    + '<line x1="28" y1="64" x2="44" y2="20" stroke="#1b8a3d" stroke-width="3.4" stroke-linecap="round"/>'
    + '<line x1="23" y1="52" x2="31" y2="54" stroke="#27a84f" stroke-width="2.6"/>'
    + '<line x1="27" y1="40" x2="35" y2="42" stroke="#27a84f" stroke-width="2.6"/>'
    + '<line x1="31" y1="28" x2="39" y2="30" stroke="#27a84f" stroke-width="2.6"/>'
    + '<path d="M58 20 C44 26, 66 42, 48 52 C40 56, 56 64, 62 62" fill="none" stroke="#d93025" stroke-width="5.5" stroke-linecap="round"/>'
    + '<circle cx="58" cy="20" r="5.5" fill="#a81c14"/>'
    + '<circle cx="56.5" cy="19" r="1.3" fill="#fff"/><circle cx="59.8" cy="19" r="1.3" fill="#fff"/>'
    + '</svg>'
  ),
  chess: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#f0d9b5"/>'
    + '<rect x="0" y="0" width="40" height="40" fill="#b58863" opacity="0.45"/>'
    + '<rect x="40" y="40" width="40" height="40" fill="#b58863" opacity="0.45"/>'
    + '<path d="M24 64 H57 C59 49 56 31 44 22 L41 15 L35 20 C28 21 22 27 18 36 C17 39 20 42 23 41 L32 37 C32 43 25 49 24 64 Z" fill="#1b222c" stroke="#ffffff" stroke-width="2.8" stroke-linejoin="round"/>'
    + '<circle cx="30" cy="29" r="2.3" fill="#ffffff"/>'
    + '<rect x="20" y="63" width="40" height="6" rx="3" fill="#1b222c" stroke="#ffffff" stroke-width="2"/>'
    + '</svg>'
  ),
  sudoku: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#eef2ff"/>'
    + '<rect x="11" y="11" width="58" height="58" rx="8" fill="#ffffff" stroke="#1a5fd0" stroke-width="2.8"/>'
    + '<line x1="30.3" y1="11" x2="30.3" y2="69" stroke="#9db8e8" stroke-width="2"/>'
    + '<line x1="49.7" y1="11" x2="49.7" y2="69" stroke="#9db8e8" stroke-width="2"/>'
    + '<line x1="11" y1="30.3" x2="69" y2="30.3" stroke="#9db8e8" stroke-width="2"/>'
    + '<line x1="11" y1="49.7" x2="69" y2="49.7" stroke="#9db8e8" stroke-width="2"/>'
    + '<rect x="31.3" y="31.3" width="17.4" height="17.4" fill="#fff4da"/>'
    + '<text x="20.6" y="25.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="800" fill="#16202c">9</text>'
    + '<text x="59.3" y="25.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="800" fill="#1a5fd0">4</text>'
    + '<text x="40" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="900" fill="#d99a1e">7</text>'
    + '<text x="20.6" y="64" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="800" fill="#1a5fd0">2</text>'
    + '<text x="59.3" y="64" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="800" fill="#16202c">5</text>'
    + '</svg>'
  ),
  blockblast: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#192338"/>'
    + '<rect x="11" y="11" width="17" height="17" rx="4" fill="#3b82f6" stroke="#93c5fd" stroke-width="1.5"/>'
    + '<rect x="31.5" y="11" width="17" height="17" rx="4" fill="#3b82f6" stroke="#93c5fd" stroke-width="1.5"/>'
    + '<rect x="52" y="11" width="17" height="17" rx="4" fill="#3b82f6" stroke="#93c5fd" stroke-width="1.5"/>'
    + '<rect x="11" y="31.5" width="17" height="17" rx="4" fill="#263450"/>'
    + '<rect x="31.5" y="31.5" width="17" height="17" rx="4" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/>'
    + '<rect x="52" y="31.5" width="17" height="17" rx="4" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/>'
    + '<rect x="11" y="52" width="17" height="17" rx="4" fill="#ef4444" stroke="#fca5a5" stroke-width="1.5"/>'
    + '<rect x="31.5" y="52" width="17" height="17" rx="4" fill="#22c55e" stroke="#86efac" stroke-width="1.5"/>'
    + '<rect x="52" y="52" width="17" height="17" rx="4" fill="#a855f7" stroke="#d8b4fe" stroke-width="1.5"/>'
    + '</svg>'
  ),
  memory: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#f3e8ff"/>'
    + '<rect x="11" y="12" width="26" height="26" rx="7" fill="#ffffff" stroke="#7e22ce" stroke-width="2.4"/>'
    + '<circle cx="24" cy="25" r="7" fill="#f59e0b"/>'
    + '<rect x="43" y="12" width="26" height="26" rx="7" fill="#1a5fd0" stroke="#93c5fd" stroke-width="2"/>'
    + '<text x="56" y="30" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="900" fill="#ffffff">؟</text>'
    + '<rect x="11" y="42" width="26" height="26" rx="7" fill="#1a5fd0" stroke="#93c5fd" stroke-width="2"/>'
    + '<text x="24" y="60" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="900" fill="#ffffff">؟</text>'
    + '<rect x="43" y="42" width="26" height="26" rx="7" fill="#ffffff" stroke="#1b8a3d" stroke-width="2.4"/>'
    + '<circle cx="56" cy="55" r="7" fill="#f59e0b"/>'
    + '</svg>'
  ),
  numtrack: _svgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
    + '<rect width="80" height="80" rx="18" fill="#141a24"/>'
    + '<rect x="11" y="11" width="16" height="16" rx="4" fill="#e23b3b"/><text x="19" y="23" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">1</text>'
    + '<rect x="32" y="11" width="16" height="16" rx="4" fill="#f09b2e"/><text x="40" y="23" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">2</text>'
    + '<rect x="53" y="11" width="16" height="16" rx="4" fill="#f0d63a"/><text x="61" y="23" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#3a3a00">3</text>'
    + '<rect x="11" y="32" width="16" height="16" rx="4" fill="#3bbf5a"/><text x="19" y="44" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">4</text>'
    + '<rect x="32" y="32" width="16" height="16" rx="4" fill="#2aa7c9"/><text x="40" y="44" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">5</text>'
    + '<rect x="53" y="32" width="16" height="16" rx="4" fill="#3b63e2"/><text x="61" y="44" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">6</text>'
    + '<rect x="11" y="53" width="16" height="16" rx="4" fill="#8b5cf6"/><text x="19" y="65" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">7</text>'
    + '<rect x="32" y="53" width="16" height="16" rx="4" fill="#c452c4"/><text x="40" y="65" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">8</text>'
    + '<rect x="53" y="53" width="16" height="16" rx="4" fill="#e23b8b"/><text x="61" y="65" text-anchor="middle" font-family="Arial" font-size="11" font-weight="900" fill="#fff">9</text>'
    + '</svg>'
  )
};

var STORE_GAMES_LIST = [
  { id: 'xo', title: 'إكس أو (X O)', subtitle: 'لعبة X و O مع خط الفوز ضد الروبوت أو الأصدقاء' },
  { id: 'uno', title: 'أونو (UNO)', subtitle: 'من ٢ إلى ٤ لاعبين — ضد الروبوت أو الأصدقاء' },
  { id: 'snakes', title: 'السلم والثعبان', subtitle: 'من ١ إلى ٤ لاعبين — لوحة ١٠٠ مربع ونرد وسلالم وثعابين' },
  { id: 'chess', title: 'الشطرنج (Chess)', subtitle: 'لعبة الشطرنج الكاملة بأصوات الحركة ضد الروبوت أو الأصدقاء' },
  { id: 'sudoku', title: 'سودوكو (Sudoku)', subtitle: 'لعبة الأرقام والذكاء 9×9 بثلاث مستويات صعوبة' },
  { id: 'blockblast', title: 'بلوك بلاست (Block Blast)', subtitle: 'فردي أو تحدي أصدقاء دقيقتين ⏱️ لجمع أعلى نقاط' },
  { id: 'memory', title: 'الذاكرة (Memory)', subtitle: 'اقلب البطاقات وطابق الأزواج فردياً أو ضد الروبوت أو الأصدقاء' },
  { id: 'numtrack', title: 'تتبّع الأرقام', subtitle: 'اضغط الأرقام بالترتيب بأسرع وقت، وأماكنها تتبدّل كل جولة — لتقوية التركيز والذاكرة' }
];

var selectedGameType = 'xo';
/* The games the user added from the store. Kept on this device so the games page
   stays tidy as the catalogue grows: it shows only added games, and only those can
   be shared. First run on this version seeds with every current game, so existing
   users lose nothing; a brand-new game starts not-added until the user adds it. */
var ADDED_GAMES_KEY = 'ourchat.games.added.v1';
var addedGames = null, gamesBrowseAll = false, gmShareToFriend = null;
function loadAddedGames(){
  if(addedGames) return addedGames;
  try{ var a = JSON.parse(localStorage.getItem(ADDED_GAMES_KEY) || 'null');
    if(Array.isArray(a)){ addedGames = a.filter(function(x){ return typeof x === 'string'; }); return addedGames; } }catch(e){}
  addedGames = STORE_GAMES_LIST.map(function(g){ return g.id; }); // seed: keep every current game
  saveAddedGames();
  return addedGames;
}
function saveAddedGames(){ try{ localStorage.setItem(ADDED_GAMES_KEY, JSON.stringify(addedGames || [])); }catch(e){} }
function isGameAdded(id){ return loadAddedGames().indexOf(id) >= 0; }
function toggleAddedGame(id){
  var a = loadAddedGames(), at = a.indexOf(id);
  if(at >= 0) a.splice(at, 1); else a.push(id);
  saveAddedGames();
  renderStoreGamesList();
}
var gmRingInterval = null;
var gmRingLeftSec = 60;
var gmRingingCode = null;
var gmPendingInvite = null;
var gmInviteTimer = null;   /* stops an unanswered incoming game invite from ringing for ever */
var gmInviteOpen = null;    /* the invite whose dialog is on screen now */
var activeGameSessionId = null;

// يرجع كود أول خصم حقيقي (مو روبوت ومو أنا) من قائمة اللاعبين
function gmOpponentFrom(list){
  if(!Array.isArray(list)) return null;
  for(var i = 0; i < list.length; i++){
    var p = list[i];
    if(p && !p.isBot && p.code && (!me || p.code !== me.code)) return p.code;
  }
  return null;
}

function gameTitleById(id){
  var g = STORE_GAMES_LIST.find(function(x){ return x.id === id; });
  return g ? g.title : 'إكس أو (X O)';
}

function gmGameCardInner(item){
  var thumb = GAME_THUMBS[item.id] || '';
  return '<div class="store-app-left">'
    +(thumb ? '<img class="store-game-thumb" src="'+esc(thumb)+'" alt="">' : '')
    +'<div style="min-width:0">'
    +'<div class="store-app-title">'+esc(item.title)+'</div>'
    +'<div class="store-app-sub">'+esc(item.subtitle)+'</div>'
    +'</div></div>';
}
function renderStoreGamesList(){
  var box = $('storeGamesList');
  if(!box) return;
  if($('gmStepStore')) $('gmStepStore').classList.toggle('sharing', !!gmShareToFriend);   // picking a game for a friend: only the games
  var hint = $('storeGamesHint');

  // SHARE MODE: pick one of your added, friend-playable games to invite the current friend now.
  if(gmShareToFriend){
    var sgames = STORE_GAMES_LIST.filter(function(g){ return isGameAdded(g.id) && typeof CHALLENGE_GAMES !== 'undefined' && CHALLENGE_GAMES[g.id]; });
    if(hint) hint.textContent = 'اختر لعبة لمشاركتها مع صاحبك:';
    if(!sgames.length){
      box.innerHTML = '<div class="store-empty">لم تُضِف ألعابًا تُلعَب مع صديق بعد. تصفّح المتجر وأضف ما تحب.</div>'
        +'<button type="button" class="m-btn tonal full" onclick="gmShareToFriend=null;gamesBrowseAll=true;renderStoreGamesList()">تصفّح كل الألعاب</button>';
      return;
    }
    box.innerHTML = sgames.map(function(item){
      return '<button type="button" class="store-app-card" onclick="shareGamePick('+jsq(item.id)+')">'
        + gmGameCardInner(item) + '<span class="m-btn sm" style="flex:0 0 auto">إرسال</span></button>';
    }).join('');
    return;
  }

  // BROWSE ALL: add or remove games from your page.
  if(gamesBrowseAll){
    if(hint) hint.textContent = 'أضف الألعاب التي تحب لتظهر في صفحتك:';
    box.innerHTML = '<button type="button" class="m-btn ghost full" onclick="gamesBrowseAll=false;renderStoreGamesList()">‹ رجوع إلى ألعابي</button>'
      + STORE_GAMES_LIST.map(function(item){
        var on = isGameAdded(item.id);
        return '<div class="store-app-card">' + gmGameCardInner(item)
          + '<button type="button" class="m-btn sm '+(on ? 'tonal' : 'success')+'" style="flex:0 0 auto" onclick="toggleAddedGame('+jsq(item.id)+')">'+(on ? '✓ مضافة' : '➕ أضف')+'</button>'
          + '</div>';
      }).join('');
    return;
  }

  // MY GAMES (default): only the games you added; tap to play. Plus a way to browse & add more.
  if(!isGameAdded(selectedGameType) && loadAddedGames().length) selectedGameType = loadAddedGames()[0];
  else if(!STORE_GAMES_LIST.some(function(g){ return g.id === selectedGameType; }) && STORE_GAMES_LIST.length) selectedGameType = STORE_GAMES_LIST[0].id;
  if(hint) hint.textContent = 'اضغط على أي لعبة لبدء اللعب مباشرة:';
  var head = '<button type="button" class="m-btn tonal full" style="margin-bottom:4px" onclick="gamesBrowseAll=true;renderStoreGamesList()">➕ تصفّح كل الألعاب وأضِف</button>';
  var mine = STORE_GAMES_LIST.filter(function(g){ return isGameAdded(g.id); });
  if(!mine.length){
    box.innerHTML = head + '<div class="store-empty">لم تُضِف ألعابًا بعد. اضغط «تصفّح كل الألعاب» وأضف ما تحب.</div>';
    return;
  }
  box.innerHTML = head + mine.map(function(item){
    return '<button type="button" class="store-app-card" onclick="selectGameOption('+jsq(item.id)+')">'
      + gmGameCardInner(item) + '<span class="m-btn sm" style="flex:0 0 auto">لعب</span></button>';
  }).join('');
}
function shareGamePick(id){
  var fc = gmShareToFriend; gmShareToFriend = null;
  if(typeof hideModal === 'function') hideModal('gamesModal');
  if(!fc || typeof CHALLENGE_GAMES === 'undefined' || !CHALLENGE_GAMES[id]){ if(typeof toast === 'function') toast('هذه اللعبة لا تُشارَك','err'); return; }
  selectedGameType = id;
  if(id === 'chess' && typeof setChessTimeKey === 'function') setChessTimeKey('none');
  inviteFriendToGame(fc, { challenge: true });
}

function openGamesModal(section){
  if(section === 'missions' || section === 'shop'){
    if(typeof openStarsThemeModal === 'function'){ openStarsThemeModal(section); return; }
  }
  if(typeof toggleMyProfile === 'function') toggleMyProfile(false);
  if(typeof hideModal === 'function') hideModal('starsThemeModal');
  gmShareToFriend = null; gamesBrowseAll = false;
  if(typeof setChessTimeKey === 'function') setChessTimeKey('none');
  showGamesStep('store');
  storeSetStoreTab('games');
  showModal('gamesModal');
}

/* Three parts: stickers and faces, the look, tools and games. What is in the first two comes from theme.js (renderStoreAddons).
   'addons' is the old name of the stickers part. Any tab closes a search that was open. */
var storeTabNow = 'games';
function storeSetStoreTab(tab){
  if(tab === 'addons') tab = 'stickers';
  if(tab !== 'stickers' && tab !== 'look') tab = 'games';
  storeTabNow = tab;
  var find = $('storeFind'); if(find) find.value = '';
  if($('storeFound')) $('storeFound').classList.add('hidden');
  if($('gmStepStore')) $('gmStepStore').classList.remove('finding');
  [['stickers', 'storeStickersTab', 'stTabStickers'], ['look', 'storeLookTab', 'stTabLook'], ['games', 'storeGamesSection', 'stTabGames']].forEach(function(p){
    var on = p[0] === tab, sec = $(p[1]), btn = $(p[2]);
    if(sec) sec.classList.toggle('hidden', !on);
    if(btn){ btn.classList.toggle('on', on); btn.setAttribute('aria-selected', String(on)); }
  });
  if(tab === 'games') renderStoreGamesList();
  if(typeof renderStoreAddons === 'function') renderStoreAddons();
}

function gmStepTitle(step){
  if(step === 'mine') return 'تحدياتي';
  if(step === 'modes' || step === 'bot') return gameTitleById(selectedGameType || 'xo');
  if(step === 'friends' || step === 'ringing') return 'اللعب مع الأصدقاء';
  return 'المتجر';
}

function showGamesStep(step){
  $('gmStepStore').classList.toggle('hidden', step !== 'store');
  $('gmStepModes').classList.toggle('hidden', step !== 'modes');
  $('gmStepBotLevel').classList.toggle('hidden', step !== 'bot');
  $('gmStepFriends').classList.toggle('hidden', step !== 'friends');
  $('gmStepRinging').classList.toggle('hidden', step !== 'ringing');
  if($('gmStepMine')) $('gmStepMine').classList.toggle('hidden', step !== 'mine');
  var isChess = (selectedGameType === 'chess');
  if($('gmChessTimeBot')) $('gmChessTimeBot').classList.toggle('hidden', !(step === 'bot' && isChess));
  if($('gmChessTimeFriends')) $('gmChessTimeFriends').classList.toggle('hidden', !(step === 'friends' && isChess));
  var title = gmStepTitle(step);
  var h3 = $('gmModalTitle'); if(h3) h3.textContent = title;
  var card = $('gamesModalCard'); if(card) card.setAttribute('aria-label', title);
}

function selectGameOption(gType){
  selectedGameType = gType || 'xo';
  if(gType === 'chess' && typeof setChessTimeKey === 'function') setChessTimeKey('none');
  confirmStoreSelection();
}

var selectedBotPlayerCount = 2;
var selectedInviteFriends = [];
var _soloLaunchMode = false;

function gmMyPlayerInfo(){
  return {
    code: me ? me.code : 'ME',
    name: me ? (me.name || me.user) : 'أنت',
    avatar: (typeof getAvatar === 'function' && me) ? getAvatar(me.code) : '',
    frame: (typeof getFrameStyle === 'function' && me) ? getFrameStyle(me.code) : 'none',
    isBot: false
  };
}

function gmFriendPlayerInfo(code){
  return {
    code: code,
    name: namesByCode[code] || rpName(code) || code,
    avatar: (typeof getAvatar === 'function') ? getAvatar(code) : '',
    frame: (typeof getFrameStyle === 'function') ? getFrameStyle(code) : 'none',
    isBot: false
  };
}

/* A robot's name is a word of the app, so it is made in the language of this phone. Sentences with a name in them («دور {s}…») leave the name as it is:
   it may be a person's, and people are called «نجمة» or «بحر» too. */
function gmBotPlayerInfo(idx, label){
  var bCode = 'BOT_' + idx;
  return {
    code: bCode,
    name: appWords(label || ('روبوت ' + arDigits(idx))),
    avatar: (typeof letterAvatar === 'function') ? letterAvatar({ en: 'R', am: 'ሮ' }[UI_LANG] || 'ر', bCode, false) : '',
    frame: 'none',
    isBot: true
  };
}

/* Numbers that came from another player's phone: whatever is not a number becomes 0 */
function gmNums(list){
  return (Array.isArray(list) ? list : []).map(function(v){ v = Number(v); return isFinite(v) ? v : 0; });
}
function gmPlayerChipHTML(p, opts){
  opts = opts || {};
  var isMe = !!(me && p && p.code === me.code);
  var displayName = isMe ? 'أنت' : (p.name || 'لاعب');
  var isFriendName = !isMe && !(p && p.isBot) && !!(p && p.name);
  var fc = (p.frame && p.frame !== 'none' && typeof VALID_FRAMES !== 'undefined' && VALID_FRAMES[p.frame])
    ? (' av-framed frame-' + p.frame)
    : ((p.frame && String(p.frame).indexOf('url:') === 0) ? ' av-framed frame-custom' : '');
  var ovImg = (p.frame && String(p.frame).indexOf('url:') === 0)
    ? '<img class="av-frame-img" src="' + esc(p.frame.slice(4)) + '" alt="" onerror="this.remove()">'
    : '';
  var avUrl = p.avatar || ((typeof getAvatar === 'function' && p.code) ? getAvatar(p.code) : '');
  var dotHtml = opts.dotColor ? ('<span class="gm-pdot" style="background:' + opts.dotColor + '"></span>') : '';
  var extraHtml = opts.extra ? (' <span>' + esc(opts.extra) + '</span>') : '';
  return '<div class="gm-pchip' + (opts.active ? ' active' : '') + '">'
    + dotHtml
    + '<span class="gm-pchip-av' + fc + '"><img src="' + esc(avUrl) + '" alt="">' + ovImg + '</span>'
    + '<span' + (isFriendName ? (' class="noi18n"' + dirAttr(displayName)) : '') + '>' + esc(displayName) + '</span>'
    + extraHtml
    + '</div>';
}

function setBotPlayerCount(cnt){
  selectedBotPlayerCount = Math.max(2, Math.min(4, cnt || 2));
  document.querySelectorAll('#gmPlayerCountSeg button').forEach(function(b){
    b.classList.toggle('on', parseInt(b.getAttribute('data-cnt'), 10) === selectedBotPlayerCount);
  });
}

function confirmStoreSelection(){
  _soloLaunchMode = false;
  if(selectedGameType === 'sudoku'){
    if($('gmPlayerCountBox')) $('gmPlayerCountBox').classList.add('hidden');
    if($('gmBotLevelHint')) $('gmBotLevelHint').textContent = 'اختر مستوى صعوبة سودوكو:';
    showGamesStep('bot');
    return;
  }

  var hasSolo = (selectedGameType === 'snakes' || selectedGameType === 'blockblast' || selectedGameType === 'memory' || selectedGameType === 'numtrack');
  var soloBtn = $('btnSoloGameMode');
  var botBtn = $('btnBotGameMode');
  var frBtn = $('btnFriendsGameMode');

  if(soloBtn){
    soloBtn.classList.toggle('hidden', !hasSolo);
    if(selectedGameType === 'snakes') soloBtn.textContent = 'اللعب الفردي (١ لاعب)';
    else if(selectedGameType === 'blockblast') soloBtn.textContent = 'اللعب الفردي';
    else if(selectedGameType === 'memory') soloBtn.textContent = 'اللعب الفردي (ضد الوقت)';
    else if(selectedGameType === 'numtrack') soloBtn.textContent = 'اللعب الفردي (ضد الوقت)';
  }
  if(botBtn){
    botBtn.classList.toggle('hidden', selectedGameType === 'blockblast' || selectedGameType === 'numtrack');
  }
  var chBtn = $('btnChallengeLink');
  if(chBtn) chBtn.classList.toggle('hidden', typeof CHALLENGE_GAMES !== 'undefined' && !CHALLENGE_GAMES[selectedGameType]);
  if(frBtn){
    if(selectedGameType === 'blockblast') frBtn.textContent = 'تحدي الأصدقاء (دقيقتان ⏱️ — أعلى نقاط)';
    else if(selectedGameType === 'uno' || selectedGameType === 'snakes') frBtn.textContent = 'اللعب مع الأصدقاء (٢–٤ لاعبين)';
    else if(selectedGameType === 'numtrack') frBtn.textContent = 'العب مع صديق (نفس الأرقام ⏱️)';
    else frBtn.textContent = 'اللعب مع الأصدقاء';
  }
  showGamesStep('modes');
}

function startSoloSelectedGame(){
  if(selectedGameType === 'numtrack'){
    startNumTrackGame();
  }else if(selectedGameType === 'snakes'){
    startSoloSlGame();
  }else if(selectedGameType === 'blockblast'){
    startBlockBlastGame();
  }else if(selectedGameType === 'memory'){
    _soloLaunchMode = true;
    if($('gmPlayerCountBox')) $('gmPlayerCountBox').classList.add('hidden');
    if($('gmBotLevelHint')) $('gmBotLevelHint').textContent = 'اختر عدد البطاقات (مستوى الصعوبة):';
    showGamesStep('bot');
  }
}

function goToBotLevels(){
  _soloLaunchMode = false;
  var showCnt = (selectedGameType === 'uno' || selectedGameType === 'snakes');
  if($('gmPlayerCountBox')){
    $('gmPlayerCountBox').classList.toggle('hidden', !showCnt);
    if(showCnt) setBotPlayerCount(selectedBotPlayerCount || 2);
  }
  if($('gmBotLevelHint')) $('gmBotLevelHint').textContent = 'اختر مستوى الصعوبة للروبوت الآلي:';
  showGamesStep('bot');
}

function onBotLevelBack(){
  showGamesStep(selectedGameType === 'sudoku' ? 'store' : 'modes');
}

function startSelectedBotGame(level){
  if(selectedGameType === 'snakes') startBotSlGame(level, selectedBotPlayerCount);
  else if(selectedGameType === 'uno') startBotUnoGame(level, selectedBotPlayerCount);
  else if(selectedGameType === 'chess') startBotChessGame(level);
  else if(selectedGameType === 'sudoku') startSudokuGame(level);
  else if(selectedGameType === 'memory'){
    if(_soloLaunchMode) startSoloMemoryGame(level);
    else startBotMemoryGame(level);
  }
  else startBotXoGame(level);
}

function isMultiFriendGame(gType){
  return gType === 'uno' || gType === 'snakes' || gType === 'blockblast';
}

function openFriendsForGame(){
  if(needsNet()) return;
  var box = $('gmFriendsGameList');
  var hint = $('gmFriendsStepHint');
  var startBtn = $('btnStartMultiFriendGame');
  if(!box) return;
  selectedInviteFriends = [];
  var isMulti = isMultiFriendGame(selectedGameType);

  if(hint){
    if(selectedGameType === 'blockblast'){
      hint.textContent = 'اختر صديقاً أو أكثر (حتى ٣ أصدقاء) لتحدي الدقيقتين ⏱️:';
    }else if(isMulti){
      hint.textContent = 'اختر من ١ إلى ٣ أصدقاء (المجموع ٢ إلى ٤ لاعبين):';
    }else{
      hint.textContent = 'اختر صديقاً لإرسال مشاركة اللعب إليه:';
    }
  }
  if(startBtn){
    startBtn.classList.toggle('hidden', !isMulti);
    startBtn.disabled = true;
    startBtn.textContent = 'بدء وإرسال الدعوات';
  }

  rpRefresh();
  if(!myFriends || !myFriends.length){
    box.innerHTML = '<div class="field-hint">لا يوجد أصدقاء مضافون حالياً.</div>';
    if(startBtn) startBtn.classList.add('hidden');
    showGamesStep('friends');
    return;
  }

  renderFriendsGamePicker(true);
  showGamesStep('friends');
}

/* =========================================================
   «🎯 جاهز للعب»: friends of your friends who are ready now.
   Only those who switch it on show up, for 15, 30 or 60 minutes, and only to the
   friends of their friends. They show a name, the game and a level from their
   wins: no photo and no chat. Invites and moves with someone who is not a friend
   go through their game-only inbox (calls never go there).
   ========================================================= */
var rpNames = {};          /* code -> name, for players who are not friends */
var rpMine = {until: 0, game: ''};
var rpList = [], rpBusy = false, rpTick = null;
function rpIsFriend(code){ return !!(code && Array.isArray(myFriends) && myFriends.indexOf(code) >= 0); }
function rpName(code){ return (code && rpNames[code]) || ''; }
function rpIsReady(){ return rpMine.until > Date.now(); }
function rpLevel(w){
  if(w == null) return '';
  if(w >= 50) return 'بطل 🏆';
  if(w >= 20) return 'قوي 🔥';
  if(w >= 5) return 'متوسط ⭐';
  return 'مبتدئ 🌱';
}
/* Each read gets a number; a switch on/off makes older reads stale, so a slow read never undoes it */
var rpMineGen = 0;
async function rpLoadMine(){
  if(!db || !me || isGuestMode) return;
  var gen = ++rpMineGen;
  try{
    var r = await db.rpc('my_play_ready');
    if(gen !== rpMineGen || rpBusy) return;
    if(r && !r.error){
      var x = (r.data || [])[0];
      rpMine = x ? {until: Date.parse(x.until) || 0, game: x.game || ''} : {until: 0, game: ''};
    }
  }catch(e){}
}
async function rpLoadList(){
  if(!db || !me || isGuestMode) return false;
  try{
    var r = await db.rpc('ready_players');
    if(!r || r.error) return false;
    rpList = (r.data || []).filter(function(p){ return p && p.code && p.code !== me.code && !(typeof isBlocked === 'function' && isBlocked(p.code)); });
    rpList.forEach(function(p){ if(!rpIsFriend(p.code)) rpNames[p.code] = String(p.name || '').slice(0, 40); });
    return true;
  }catch(e){ return false; }
}
async function rpRefresh(){
  var box = $('gmReadyBox');
  if(!box) return;
  if(!me || isGuestMode){ box.innerHTML = ''; return; }
  if(!rpList.length && !rpMine.until) box.innerHTML = '<div class="field-hint">جاري التحميل…</div>';
  var ok = await Promise.all([rpLoadMine(), rpLoadList()]).then(function(x){ return x[1]; });
  rpRender(ok, true);
  clearInterval(rpTick);
  rpTick = setInterval(function(){
    var st = $('gmStepFriends');
    var gm = $('gamesModal');
    if(!st || st.classList.contains('hidden') || !gm || gm.classList.contains('hidden') || !gm.classList.contains('on')){ clearInterval(rpTick); rpTick = null; return; }
    Promise.all([rpLoadMine(), rpLoadList()]).then(function(){ rpRender(true); });
  }, 30000);
}
function rpGameFits(g){
  if(!g || g === 'any') return true;
  return g === (selectedGameType || 'xo');
}
/* Your own friends among them: they are marked in the list of friends, and not named a second time here */
function rpReadyFriends(){
  var on = {};
  rpList.forEach(function(p){ if(rpGameFits(p.game) && rpIsFriend(p.code)) on[p.code] = true; });
  return on;
}
function rpRender(ok, first){
  var box = $('gmReadyBox');
  if(!box) return;
  var gType = selectedGameType || 'xo';
  var h = '<div class="rp-head">🎯 <span>جاهزون للعب الآن</span></div>'
    + '<div class="field-hint">أصحاب أصحابك الذين اختاروا الظهور. يظهر الاسم والمستوى فقط، بلا صورة ولا محادثة.</div>';
  /* your own switch */
  if(rpIsReady()){
    h += '<div class="rp-me on"><div class="rp-me-txt"><b>أنت ظاهر الآن للعب</b>'
      + '<span class="rp-sub">' + esc(rpMine.game === 'any' ? 'أي لعبة' : gameTitleById(rpMine.game)) + '</span>'
      + '<span class="rp-sub">حتى ' + esc(fmtTime(new Date(rpMine.until).toISOString())) + '</span></div>'
      + '<button type="button" class="m-btn sm ghost" onclick="rpSetReady(0)">إيقاف</button></div>';
  }else{
    h += '<div class="rp-me"><div class="rp-me-txt"><b>أظهرني جاهزًا للعب</b>'
      + '<span class="rp-sub">' + esc(gameTitleById(gType)) + '</span></div>'
      + '<div class="rp-btns">'
      + '<button type="button" class="m-btn sm tonal" onclick="rpSetReady(15)">١٥ دقيقة</button>'
      + '<button type="button" class="m-btn sm tonal" onclick="rpSetReady(30)">٣٠ دقيقة</button>'
      + '<button type="button" class="m-btn sm tonal" onclick="rpSetReady(60)">ساعة واحدة</button>'
      + '</div></div>';
  }
  var list = rpList.filter(function(p){ return rpGameFits(p.game) && !rpIsFriend(p.code); });
  if(ok === false && !rpList.length){
    h += '<div class="field-hint">لم نستطع تحميل القائمة الآن.</div>';
  }else if(!list.length){
    h += '<div class="field-hint">لا أحد جاهز الآن لهذه اللعبة من أصحاب أصحابك.</div>';
  }else{
    h += list.map(function(p){
      var nm = p.name;
      var lv = rpLevel(p.wins);
      var via = p.via_name ? '<span class="rp-sub"><span>صديق لـ</span> <span class="noi18n"' + dirAttr(p.via_name) + '>' + esc(p.via_name) + '</span></span>' : '';
      return '<div class="member-row add rp-row">'
        + '<img src="' + esc(letterAvatar(nm, p.code, false)) + '" alt="">'
        + '<div style="flex:1;min-width:0"><div class="mr-name">' + esc(nm) + '</div>'
        + '<div class="rp-tags">' + via
        + (p.game && p.game !== 'any' ? '<span class="temp-badge">' + esc(gameTitleById(p.game)) + '</span>' : '<span class="temp-badge">أي لعبة</span>')
        + (lv ? '<span class="temp-badge rp-lv">' + esc(lv) + '</span>' : '')
        + '</div></div>'
        + '<button type="button" class="m-btn success sm" onclick="rpInvite(' + jsq(p.code) + ')">دعوة</button></div>';
    }).join('');
  }
  box.innerHTML = h;
  if(myFriends.length) renderFriendsGamePicker(first);
}
async function rpSetReady(min){
  if(rpBusy || !db || !me) return;
  rpBusy = true; rpMineGen++;
  try{
    var g = selectedGameType || 'xo';
    var r = await db.rpc('set_play_ready', {p_game: min ? g : 'any', p_minutes: min | 0});
    if(r && r.error) throw r.error;
    rpMine = (min && r.data) ? {until: Date.parse(r.data) || 0, game: g} : {until: 0, game: ''};
    toast(min ? 'أنت ظاهر الآن لأصحاب أصحابك للعب ✓' : 'أوقفتَ ظهورك للعب.', 'ok');
  }catch(e){
    toast('لم نستطع الحفظ الآن. حاول مرة أخرى.', 'err');
  }finally{ rpBusy = false; }
  rpRender(true);
}
function rpInvite(code){
  if(!code || !me) return;
  if(typeof isBlocked === 'function' && isBlocked(code)) return;
  var p = rpList.find(function(x){ return x.code === code; });
  if(p && p.game && p.game !== 'any') selectedGameType = p.game;
  if(p && !rpIsFriend(code)) rpNames[code] = String(p.name || '').slice(0, 40);
  inviteFriendToGame(code);
}
/* A signal in the game-only inbox, from someone who may not be a friend */
function rpOnPlaySig(d){
  if(!d || typeof d.type !== 'string' || !d.fromCode || !me || d.fromCode === me.code) return;
  if(!/^(game_|sl_|uno_|chess_|mem_|bb_)/.test(d.type)) return;
  if(typeof isBlocked === 'function' && isBlocked(d.fromCode)) return;
  /* Friends always write to the call inbox, so a "friend" here is someone using a friend's code: drop it */
  if(rpIsFriend(d.fromCode)) return;
  if(d.type === 'game_invite'){
    /* only while you show yourself as ready, and never a "challenge" link invite */
    if(!rpIsReady() || d.challenge) return;
    /* the name the server gave in the ready list wins over the name in the signal */
    var known = rpList.find(function(x){ return x.code === d.fromCode; });
    rpNames[d.fromCode] = String((known && known.name) || d.fromName || '').slice(0, 40);
  }else if(!rpIsFriend(d.fromCode) && !rpName(d.fromCode)){
    return;
  }
  handleSig(d);
}
/* After a reload, know at once whether you are still shown as ready (so invites reach you) */
if(typeof me !== 'undefined' && me && !isGuestMode) rpLoadMine();

/* Those who are ready come first. They are arranged when the list opens, and then stay where they are while the badges change:
   nobody moves under your finger, so the wrong phone does not ring. */
var gmPickOrder = [];
function renderFriendsGamePicker(arrange){
  var box = $('gmFriendsGameList');
  var startBtn = $('btnStartMultiFriendGame');
  if(!box) return;
  var isMulti = isMultiFriendGame(selectedGameType);

  var ready = rpReadyFriends();
  if(arrange || gmPickOrder.slice().sort().join() !== myFriends.slice().sort().join()){
    gmPickOrder = myFriends.slice().sort(function(a, b){ return (ready[b] ? 1 : 0) - (ready[a] ? 1 : 0); });
  }
  box.innerHTML = gmPickOrder.map(function(code){
    var nm = namesByCode[code] || code;
    var isOn = !!onlineCodes[code];
    var isSel = selectedInviteFriends.indexOf(code) >= 0;
    var badge = ready[code]
      ? '<span class="temp-badge" style="background:var(--ok-soft);color:var(--ok)">🎯 جاهز للعب الآن</span>'
      : (isOn
          ? '<span class="temp-badge" style="background:var(--ok-soft);color:var(--ok)">متصل الآن</span>'
          : '<span class="temp-badge">غير متصل (سيرن له)</span>');
    var fc = (typeof frameClass === 'function') ? frameClass(code) : '';
    var ov = (typeof frameOverlayHTML === 'function') ? frameOverlayHTML(code) : '';
    var actionBtn = isMulti
      ? '<button type="button" class="m-btn sm ' + (isSel ? '' : 'tonal') + '" onclick="toggleMultiFriendSelect(' + jsq(code) + ')">' + (isSel ? 'محدد ✓' : 'تحديد') + '</button>'
      : '<button type="button" class="m-btn success sm" onclick="inviteFriendToGame(' + jsq(code) + ')">دعوة</button>';
    return '<div class="member-row add" style="' + (isSel ? 'outline:2px solid var(--accent);' : '') + '">'
      + '<span class="member-av-wrap' + fc + '"><img src="' + esc(getAvatar(code)) + '" alt=""' + fallbackAvatarAttr(nm, code, false) + '>' + ov + '</span>'
      + '<div style="flex:1;min-width:0"><div class="mr-name">' + esc(nm) + '</div><div>' + badge + '</div></div>'
      + actionBtn + '</div>';
  }).join('');

  if(startBtn && isMulti){
    var totalP = selectedInviteFriends.length + 1;
    startBtn.disabled = selectedInviteFriends.length < 1;
    startBtn.textContent = selectedInviteFriends.length
      ? ('بدء اللعب (' + arDigits(totalP) + ' لاعبين) وإرسال الدعوات')
      : 'اختر صديقاً واحداً على الأقل';
  }
}

function toggleMultiFriendSelect(code){
  var idx = selectedInviteFriends.indexOf(code);
  if(idx >= 0){
    selectedInviteFriends.splice(idx, 1);
  }else{
    if(selectedInviteFriends.length >= 3){
      toast('الحد الأقصى ٤ لاعبين (أنت + ٣ أصدقاء).', 'err');
      return;
    }
    selectedInviteFriends.push(code);
  }
  renderFriendsGamePicker();
}

/* A game room is a realtime channel named game_<type>_<sessId>. Anyone signed in
   who knows the name can join it, so the name is the room's secret: make it long and
   cryptographically random (144 bits) instead of 4 weak characters, so only the players
   who receive the invite can reach the room. Both players share the host's id through the
   invite, so joining still works exactly as before. */
function newGameSid(gType){
  var rnd;
  try{
    var g = (typeof crypto !== 'undefined' && crypto) ? crypto : (window.crypto);
    var a = new Uint8Array(18); g.getRandomValues(a);
    rnd = ''; for(var i = 0; i < a.length; i++){ rnd += ('0' + a[i].toString(16)).slice(-2); }
  }catch(e){
    rnd = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
  return (gType || 'xo') + '_' + Date.now() + '_' + rnd;
}

function confirmMultiFriendInvite(){
  if(!selectedInviteFriends.length || !me) return;
  var gType = selectedGameType || 'uno';
  var sessId = newGameSid(gType);
  activeGameSessionId = sessId;
  var players = [gmMyPlayerInfo()].concat(selectedInviteFriends.map(gmFriendPlayerInfo));

  gmLastInvite = {
    type: 'game_invite',
    game: gType,
    sessionId: sessId,
    fromCode: me.code,
    fromName: me.name || me.user,
    players: players,
    durationSec: 120
  };
  selectedInviteFriends.forEach(function(fCode){ sendOneOffSig(fCode, gmLastInvite); });
  ringPhones(selectedInviteFriends.slice(), 'game', { game: gType });

  if(selectedInviteFriends.length === 1 && !onlineCodes[selectedInviteFriends[0]]){
    var f0 = selectedInviteFriends[0];
    window._pendingMultiPlayers = players;
    startGameRingCountdown(f0, namesByCode[f0] || f0, sessId, gType);
    return;
  }

  toast('تم إرسال الدعوات إلى ' + arDigits(selectedInviteFriends.length) + ' أصدقاء! ابدأ اللعب الآن ✓', 'ok');
  hideModal('gamesModal');
  launchFriendGameByType(gType, selectedInviteFriends[0], sessId, true, players);
}

function launchFriendGameByType(gameType, friendCode, sessId, isHost, players, extraCfg){
  var roster = (Array.isArray(players) && players.length >= 2)
    ? players
    : (isHost ? [gmMyPlayerInfo(), gmFriendPlayerInfo(friendCode)] : [gmFriendPlayerInfo(friendCode), gmMyPlayerInfo()]);
  if(gameType === 'snakes') startFriendSlGame(friendCode, sessId, isHost, roster);
  else if(gameType === 'uno') startFriendUnoGame(friendCode, sessId, isHost, roster);
  else if(gameType === 'chess') startFriendChessGame(friendCode, sessId, isHost, extraCfg);
  else if(gameType === 'blockblast') startFriendBlockBlastGame(sessId, isHost, roster);
  else if(gameType === 'memory') startFriendMemoryGame(friendCode, sessId, isHost, roster);
  else if(gameType === 'numtrack') startFriendNumTrackGame(friendCode, sessId, isHost, roster);
  else startFriendXoGame(friendCode, sessId, isHost ? 'X' : 'O');
}

/* A link that adds you and starts this game with whoever opens it.
   Old style (?add=FAM-...&play=...) never expired. New style asks the server for a
   one-day token (?pi=...), so the link stops working after 24h. Falls back to the old
   link if the server doesn't have the token RPC yet (pre-migration), so it's always safe. */
function gameChallengeUrl(gType){
  return shareCodeUrl() + '&play=' + encodeURIComponent(gType || 'xo');
}
async function makePlayInviteUrl(gType){
  gType = gType || 'xo';
  try{
    if(me && !isGuestMode && typeof db !== 'undefined' && db && db.rpc){
      var r = await db.rpc('play_invite_new', { p_game: gType });
      if(r && !r.error && r.data) return location.origin + location.pathname + '?pi=' + encodeURIComponent(r.data);
    }
  }catch(e){}
  return gameChallengeUrl(gType); // server without the token RPC yet → old link still works
}
async function shareGameChallenge(){
  if(!me || isGuestMode) return;
  var gType = selectedGameType || 'xo';
  if(typeof CHALLENGE_GAMES !== 'undefined' && !CHALLENGE_GAMES[gType]) gType = 'xo';
  var url = await makePlayInviteUrl(gType);
  var txt = appWords('تحديتك في ' + gameTitleById(gType) + ' 🎮 لنرَ من يفوز!\nافتح الرابط وسنلعب مباشرة:\n' + url);
  lsSet('did_share_' + me.user, '1');
  if(navigator.share) shareText('Our chat', txt); else openWhatsApp(txt);
}

function inviteFriendToGame(friendCode, opts){
  if(!friendCode || !me) return;
  opts = opts || {};
  var nm = namesByCode[friendCode] || rpName(friendCode) || friendCode;
  var isOn = !!onlineCodes[friendCode];
  var gType = selectedGameType || 'xo';
  var chCfg = (gType === 'chess' && typeof chSelectedClockCfg === 'function') ? chSelectedClockCfg() : null;
  var sessId = newGameSid(gType);
  activeGameSessionId = sessId;
  var players = [gmMyPlayerInfo(), gmFriendPlayerInfo(friendCode)];
  window._pendingMultiPlayers = players;
  window._pendingChessClock = chCfg;
  gmLastInvite = {
    type: 'game_invite',
    game: gType,
    sessionId: sessId,
    fromCode: me.code,
    fromName: me.name || me.user,
    players: players,
    challenge: !!opts.challenge
  };
  if(chCfg) gmLastInvite.chessClock = chCfg;
  sendOneOffSig(friendCode, gmLastInvite);
  if(rpIsFriend(friendCode)) ringPhones([friendCode], opts.challenge ? 'chal' : 'game', { game: gType });

  if(isOn){
    toast('تم إرسال مشاركة ' + gameTitleById(gType) + ' إلى ' + nm + ' ✓', 'ok');
    hideModal('gamesModal');
    launchFriendGameByType(gType, friendCode, sessId, true, players, chCfg);
  }else{
    startGameRingCountdown(friendCode, nm, sessId, gType);
  }
}

function startGameRingCountdown(friendCode, friendName, sessId, gType){
  stopGameRingInterval();
  gmRingingCode = friendCode;
  gmRingLeftSec = 60;
  activeGameSessionId = sessId;
  window._ringingGameType = gType || 'xo';
  $('gmRingTitle').textContent = 'جارٍ الرنين على ' + friendName + '…';
  $('gmRingSub').textContent = 'لديه دقيقة واحدة للرد على دعوة ' + gameTitleById(gType) + '، وإذا لم يرد يمكنك المحاولة مرة أخرى.';
  updateGmRingTimerText();
  showGamesStep('ringing');
  if(typeof startRingtone === 'function') startRingtone(false);
  gmRingInterval = setInterval(function(){
    gmRingLeftSec--;
    updateGmRingTimerText();
    if(gmRingLeftSec <= 0){
      stopGameRingInterval();
      sendOneOffSig(friendCode, {type: 'game_ring_timeout', sessionId: sessId});
      hideModal('gamesModal');
      toast('انتهت الدقيقة ولم يرد ' + friendName + '؛ يمكنك إرسال الدعوة مرة أخرى.', 'err');
    }
  }, 1000);
}

function updateGmRingTimerText(){
  var s = Math.max(0, gmRingLeftSec);
  var mm = String(Math.floor(s/60)).padStart(2,'0');
  var ss = String(s%60).padStart(2,'0');
  if($('gmRingTimer')) $('gmRingTimer').textContent = mm + ':' + ss;
}

function stopGameRingInterval(){
  if(gmRingInterval){ clearInterval(gmRingInterval); gmRingInterval = null; }
  if(typeof stopRingtone === 'function') stopRingtone();
  gmRingingCode = null;
}

function cancelGameRing(){
  if(gmRingingCode && activeGameSessionId){
    sendOneOffSig(gmRingingCode, {type: 'game_ring_cancel', sessionId: activeGameSessionId});
  }
  stopGameRingInterval();
  showGamesStep('friends');
}
if(typeof modalHooks !== 'undefined'){
  modalHooks.gamesModal = function(){ stopGameRingInterval(); };
  modalHooks.unoPlayModal = function(){ cleanupUnoChannel(); };
  modalHooks.chessPlayModal = function(){ cleanupChessChannel(); };
  modalHooks.sudokuPlayModal = function(){ stopSudokuTimer(); };
  modalHooks.bbPlayModal = function(){ bbCleanupDrag(); cleanupBbChannel(); };
  modalHooks.memoryPlayModal = function(){ cleanupMemChannel(); };
  modalHooks.numTrackModal = function(){ cleanupNtChannel(); };
}

/* =========================================================
   Incoming Realtime Signals for All 3 Games
   ========================================================= */
/* Close an incoming game invite that is still ringing: stop the sound, close its dialog, say it was missed */
function gmEndIncomingInvite(sessId, msg){
  if(!gmPendingInvite || (sessId && gmPendingInvite.sessionId !== sessId)) return;
  gmPendingInvite = null;
  clearTimeout(gmInviteTimer); gmInviteTimer = null;
  if(gmInviteOpen && typeof dlgAnswer === 'function'){ gmInviteOpen = null; dlgAnswer(false); }
  if(typeof stopRingtone === 'function') stopRingtone();
  if(msg) toast(msg, 'err');
}
var _origHandleSigGames = typeof handleSig === 'function' ? handleSig : null;
/* The round I invited this friend to is still there: their minute is running, or the game is open in front of me */
var gmLastInvite = null;
function gmWaitsFor(code){
  var v = gmLastInvite;
  if(!v || v.sessionId !== activeGameSessionId || !v.players.some(function(p){ return p && p.code === code; })) return false;
  if(gmRingInterval) return gmRingingCode === code;
  return Object.keys(GAMES_BAR).some(function(g){ var x = GAMES_BAR[g], w = $(x.win); return !!w && w.classList.contains('on') && x.friends() > 0 && !x.over(); });
}
handleSig = async function(data){
  /* Their app was closed when I invited them, and has just opened: invite them once more */
  if(data && data.type === 'ring_again' && gmWaitsFor(data.fromCode)){
    sendOneOffSig(data.fromCode, gmLastInvite);
    return;
  }
  if(data && data.type === 'game_invite'){
    gmPendingInvite = data;
    gmInviteOpen = data;
    var gName = gameTitleById(data.game || 'xo');
    if(typeof startRingtone === 'function') startRingtone(true);
    var fromNm = (data.fromCode && namesByCode[data.fromCode]) || data.fromName || 'صديق';
    var fromFof = !!(data.fromCode && !rpIsFriend(data.fromCode) && rpName(data.fromCode));
    clearTimeout(gmInviteTimer);
    gmInviteTimer = setTimeout(function(){ gmEndIncomingInvite(data.sessionId, 'فاتتك دعوة لعب ' + gName + ' من ' + fromNm); }, 60000);
    var chTimeLine = (data.game === 'chess' && typeof chClockCfgLabel === 'function')
      ? ('\nالوقت: ' + chClockCfgLabel(data.chessClock))
      : '';
    var ok = await uiConfirm(
      data.challenge ? (fromNm + ' قبل تحديك 🎮') : ('دعوة لعبة ' + gName),
      (data.challenge ? ('جاهز للعب معك ' + gName + ' الآن. هل تبدؤون؟')
        : (fromNm + ' يدعوك للعب ' + gName + '. هل تريد القبول؟' + (fromFof ? (' ' + 'هذا الشخص من أصحاب أصحابك، وليس في قائمة أصدقائك.') : ''))) + chTimeLine,
      data.challenge ? 'هيا نلعب' : 'قبول اللعب',
      false,
      'forum'
    );
    if(gmInviteOpen === data){ gmInviteOpen = null; clearTimeout(gmInviteTimer); }
    if(typeof stopRingtone === 'function') stopRingtone();
    /* Tell this account's other open copies (say the app and a browser tab) to stop ringing */
    if(gmPendingInvite === data && me && me.code){ sendOneOffSig(me.code, {type: 'game_invite_answered', sessionId: data.sessionId}); if(data.fromCode) ringTaken('game-' + data.fromCode); }
    if(ok && gmPendingInvite){
      var inv = gmPendingInvite; gmPendingInvite = null;
      activeGameSessionId = inv.sessionId;
      sendOneOffSig(inv.fromCode, {type: 'game_accept', game: inv.game || 'xo', sessionId: inv.sessionId, fromCode: me ? me.code : ''});
      launchFriendGameByType(inv.game || 'xo', inv.fromCode, inv.sessionId, false, inv.players, inv.chessClock);
    }else if(gmPendingInvite){
      var inv2 = gmPendingInvite; gmPendingInvite = null;
      sendOneOffSig(inv2.fromCode, {type: 'game_decline', sessionId: inv2.sessionId});
    }
    return;
  }
  /* The friend who invited us stopped ringing, or their minute ran out */
  if(data && data.type === 'game_invite_answered'){
    if(me && data.fromCode === me.code) gmEndIncomingInvite(data.sessionId, '');
    return;
  }
  if(data && (data.type === 'game_ring_cancel' || data.type === 'game_ring_timeout')){
    var whoNm = (data.fromCode && namesByCode[data.fromCode]) || data.fromName || 'صديق';
    gmEndIncomingInvite(data.sessionId, 'فاتتك دعوة لعب من ' + whoNm);
    return;
  }
  if(data && data.type === 'game_accept'){
    if(activeGameSessionId && data.sessionId === activeGameSessionId){
      var wasRinging = !!gmRingInterval;
      stopGameRingInterval();
      if(wasRinging){
        hideModal('gamesModal');
        toast('قبل الصديق دعوة اللعب! ابدأ اللعب الآن ✓', 'ok');
        launchFriendGameByType(data.game || window._ringingGameType || 'xo', data.fromCode, data.sessionId, true, window._pendingMultiPlayers, window._pendingChessClock);
      }else{
        toast((namesByCode[data.fromCode] || 'صديق') + ' انضم إلى اللعبة ✓', 'ok');
      }
    }
    return;
  }
  if(data && data.type === 'game_decline'){
    if(activeGameSessionId && data.sessionId === activeGameSessionId){
      stopGameRingInterval();
      showGamesStep('friends');
      toast('اعتذر الصديق عن اللعب الآن.', 'err');
    }
    return;
  }
  /* XO signals */
  if(data && data.type === 'game_move'){
    if(xoMode === 'friend' && xoGameSessionId && data.sessionId === xoGameSessionId){
      /* A move from an earlier round (sent just as someone pressed "play again") is dropped,
         so both phones keep the same board. Older versions send no round. */
      if(typeof data.round === 'number' && data.round !== xoRound) return;
      if(typeof data.index === 'number' && !xoOver && !xoBoardState[data.index]){
        xoBoardState[data.index] = data.symbol;
        xoTurn = (data.symbol === 'X') ? 'O' : 'X';
        playXoTapSound(data.symbol);
        checkXoGameEnd();
        renderXoBoard();
      }
    }
    return;
  }
  if(data && data.type === 'game_restart'){
    if(xoMode === 'friend' && xoGameSessionId && data.sessionId === xoGameSessionId){
      if(typeof data.round === 'number'){
        /* Both pressed "play again" at once: we are already in that round */
        if(data.round <= xoRound) return;
        xoRound = data.round;
      }else{
        xoRound++;
      }
      resetXoBoardOnly(); renderXoBoard();
    }
    return;
  }
  if(data && data.type === 'game_exit'){
    if(xoMode === 'friend' && xoGameSessionId && data.sessionId === xoGameSessionId){
      xoOver = true; $('xoStatus').textContent = 'غادر الطرف الآخر اللعبة.'; gameOtherLeft('xo');
    }
    return;
  }
  /* Snakes & Ladders signals */
  if(data && data.type === 'sl_sync'){
    if(slMode === 'friend' && slSessionId && data.sessionId === slSessionId){
      slApplyRemoteState(data.state);
    }
    return;
  }
  if(data && data.type === 'sl_ready'){
    if(slMode === 'friend' && slSessionId && data.sessionId === slSessionId && slMyIdx === 0){
      slSendStateToFriends();
    }
    return;
  }
  if(data && data.type === 'sl_exit'){
    if(slMode === 'friend' && slSessionId && data.sessionId === slSessionId){
      slHandleRemotePlayerLeft(data.fromCode, data.fromName);
    }
    return;
  }
  /* Block Blast Challenge signals */
  if(data && data.type === 'bb_score'){
    if(bbMode === 'friend' && bbSessionId && data.sessionId === bbSessionId){
      bbApplyRemoteScore(data);
    }
    return;
  }
  /* Memory Game signals */
  if(data && data.type === 'mem_sync'){
    if(memMode === 'friend' && memSessionId && data.sessionId === memSessionId){
      memApplyRemoteState(data.state);
    }
    return;
  }
  if(data && data.type === 'mem_ready'){
    if(memMode === 'friend' && memSessionId && data.sessionId === memSessionId && memMyIdx === 0){
      memSendStateToFriend();
    }
    return;
  }
  /* Number Tracking (تتبّع الأرقام) versus-a-friend signals */
  if(data && data.type === 'nt_pkt'){
    if(ntMode === 'friend' && ntSessionId && data.pkt && data.pkt.sessionId === ntSessionId){
      ntHandlePkt(data.pkt);
    }
    return;
  }
  /* UNO signals */
  if(data && data.type === 'uno_sync'){
    if(unoMode === 'friend' && unoSessionId && data.sessionId === unoSessionId){
      unoApplyRemoteState(data.state);
    }
    return;
  }
  if(data && data.type === 'uno_ready'){
    if(unoMode === 'friend' && unoSessionId && data.sessionId === unoSessionId && unoMyIdx === 0){
      unoSendStateToFriend();
    }
    return;
  }
  if(data && data.type === 'uno_exit'){
    if(unoMode === 'friend' && unoSessionId && data.sessionId === unoSessionId){
      unoHandleRemotePlayerLeft(data.fromCode, data.fromName);
    }
    return;
  }
  /* Chess signals */
  if(data && data.type === 'chess_sync'){
    if(chMode === 'friend' && chSessionId && data.sessionId === chSessionId){
      chApplyRemoteState(data.state);
    }
    return;
  }
  if(data && data.type === 'chess_ready'){
    if(chMode === 'friend' && chSessionId && data.sessionId === chSessionId && chMyColor === 'w'){
      chSendStateToFriend();
    }
    return;
  }
  if(data && data.type === 'chess_flag'){
    if(chMode === 'friend' && chSessionId && data.sessionId === chSessionId){
      chHandleRemoteFlag(data);
    }
    return;
  }
  if(data && data.type === 'chess_exit'){
    if(chMode === 'friend' && chSessionId && data.sessionId === chSessionId){
      chOver = true; chStopClockTimer(); chClockRunAt = 0; renderChessClockDOM(); $('chStatus').textContent = 'غادر الطرف الآخر اللعبة.'; gameOtherLeft('ch');
    }
    return;
  }
  if(_origHandleSigGames) return _origHandleSigGames(data);
};

/* =========================================================
   GAME 1: إكس أو (X O) — with winning strike-through line!
   ========================================================= */
var xoBoardState = ['','','','','','','','',''];
var xoTurn = 'X';
var xoMode = 'bot';
var xoBotLevel = 'easy';
var xoOver = false;
var xoWinLine = null;
var xoWinnerSym = null;
var xoFriendCode = null;
var xoGameSessionId = null;
var xoRound = 0; /* goes up by one each time the board is cleared in a friend game */

function startBotXoGame(level){
  xoMode = 'bot';
  xoBotLevel = level || 'easy';
  xoFriendCode = null;
  xoGameSessionId = null;
  var lvlAr = level === 'hard' ? 'صعب' : (level === 'medium' ? 'متوسط' : 'سهل');
  $('xoTitle').textContent = 'إكس أو ضد الروبوت (' + lvlAr + ')';
  $('xoSubInfo').textContent = 'أنت (X) والروبوت (O)';
  hideModal('gamesModal');
  resetXoBoardOnly();
  showModal('xoPlayModal');
  renderXoBoard();
}

function startFriendXoGame(friendCode, sessId, mySymbol){
  xoMode = 'friend';
  xoFriendCode = friendCode;
  xoGameSessionId = sessId;
  xoRound = 0;
  window._myXoSymbol = mySymbol || 'X';
  var nm = namesByCode[friendCode] || friendCode;
  $('xoTitle').textContent = 'إكس أو مع ' + nm;
  $('xoSubInfo').textContent = 'رمزك: ' + window._myXoSymbol + ' | الصديق: ' + (window._myXoSymbol === 'X' ? 'O' : 'X');
  resetXoBoardOnly();
  showModal('xoPlayModal');
  renderXoBoard();
}

function resetXoBoardOnly(){
  xoBoardState = ['','','','','','','','',''];
  xoTurn = 'X';
  xoOver = false;
  xoWinLine = null;
  xoWinnerSym = null;
  if($('xoWinSvg')) $('xoWinSvg').innerHTML = '';
  updateXoTurnStatusText();
}

function updateXoTurnStatusText(){
  if(xoOver) return;
  if(xoMode === 'bot'){
    $('xoStatus').textContent = xoTurn === 'X' ? 'دورك (X)' : 'يفكر الروبوت (O)…';
  }else{
    var mySym = window._myXoSymbol || 'X';
    $('xoStatus').textContent = xoTurn === mySym ? ('دورك (' + mySym + ')') : ('بانتظار دور الخصم (' + xoTurn + ')…');
  }
}

function drawXoWinLine(line, winner){
  var svg = $('xoWinSvg');
  if(!svg) return;
  if(!line || line.length !== 3){ svg.innerHTML = ''; return; }
  // Take the line's ends from where the winning cells really are on screen,
  // so it matches the highlighted cells in right-to-left and left-to-right layouts.
  var w = 300, h = 300, p1 = null, p2 = null;
  var board = $('xoBoard'), cells = board ? board.children : null;
  var wrap = svg.parentNode;
  if(cells && cells.length === 9 && wrap && wrap.getBoundingClientRect){
    var wr = wrap.getBoundingClientRect();
    var c1 = cells[line[0]].getBoundingClientRect(), c2 = cells[line[2]].getBoundingClientRect();
    if(wr.width > 0 && wr.height > 0 && c1.width > 0 && c2.width > 0){
      w = wr.width; h = wr.height;
      p1 = [c1.left - wr.left + c1.width/2, c1.top - wr.top + c1.height/2];
      p2 = [c2.left - wr.left + c2.width/2, c2.top - wr.top + c2.height/2];
    }
  }
  if(!p1){
    // Board not laid out yet: use the fixed grid, mirrored when the board runs right to left.
    var centers = [
      [48,48],[150,48],[252,48],
      [48,150],[150,150],[252,150],
      [48,252],[150,252],[252,252]
    ];
    var rtl = false;
    try{ rtl = !!board && getComputedStyle(board).direction === 'rtl'; }catch(e){}
    p1 = centers[line[0]].slice(); p2 = centers[line[2]].slice();
    if(rtl){ p1[0] = 300 - p1[0]; p2[0] = 300 - p2[0]; }
  }
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  var dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  var len = Math.sqrt(dx*dx + dy*dy) || 1;
  var ext = 24 * (w / 300);
  var x1 = p1[0] - (dx/len)*ext, y1 = p1[1] - (dy/len)*ext;
  var x2 = p2[0] + (dx/len)*ext, y2 = p2[1] + (dy/len)*ext;
  var total = Math.ceil(len + 2*ext) + 2;
  var strokeColor = (winner === 'X') ? '#1a5fd0' : '#c9302c';
  svg.innerHTML = '<line class="xo-win-line" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+strokeColor+'"'
    + ' style="stroke-dasharray:'+total+';stroke-dashoffset:'+total+'"></line>';
}

function renderXoBoard(){
  var el = $('xoBoard');
  if(!el) return;
  el.innerHTML = xoBoardState.map(function(val, idx){
    var isWinCell = !!(xoWinLine && xoWinLine.indexOf(idx) >= 0);
    var cls = 'xo-cell' + (val === 'X' ? ' x' : (val === 'O' ? ' o' : '')) + (isWinCell ? ' win' : '');
    return '<button type="button" class="'+cls+'" onclick="onXoCellClick('+idx+')">'+esc(val)+'</button>';
  }).join('');
  drawXoWinLine(xoWinLine, xoWinnerSym);
  updateXoTurnStatusText();
  gameBarSync('xo');
}

function onXoCellClick(idx){
  if(xoOver || xoBoardState[idx]) return;
  if(xoMode === 'bot'){
    if(xoTurn !== 'X') return;
    xoBoardState[idx] = 'X';
    xoTurn = 'O';
    playXoTapSound('X');
    checkXoGameEnd();
    renderXoBoard();
    if(!xoOver){
      setTimeout(function(){
        if(xoOver) return;
        var botIdx = pickBotMove(xoBotLevel);
        if(botIdx >= 0){
          xoBoardState[botIdx] = 'O';
          xoTurn = 'X';
          playXoTapSound('O');
          checkXoGameEnd();
          renderXoBoard();
        }
      }, 280);
    }
  }else if(xoMode === 'friend'){
    var mySym = window._myXoSymbol || 'X';
    if(xoTurn !== mySym) return;
    xoBoardState[idx] = mySym;
    xoTurn = (mySym === 'X') ? 'O' : 'X';
    playXoTapSound(mySym);
    checkXoGameEnd();
    renderXoBoard();
    if(xoFriendCode && xoGameSessionId){
      sendOneOffSig(xoFriendCode, {type: 'game_move', sessionId: xoGameSessionId, round: xoRound, index: idx, symbol: mySym});
    }
  }
}

function getWinnerXoInfo(b){
  var lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for(var i=0;i<lines.length;i++){
    var a=lines[i][0],c=lines[i][1],d=lines[i][2];
    if(b[a] && b[a]===b[c] && b[a]===b[d]) return {winner: b[a], line: lines[i]};
  }
  if(b.every(function(x){return !!x})) return {winner: 'draw', line: null};
  return null;
}

function getWinnerXo(b){
  var res = getWinnerXoInfo(b);
  return res ? res.winner : null;
}

function checkXoGameEnd(){
  var res = getWinnerXoInfo(xoBoardState);
  if(!res) return;
  xoOver = true;
  xoWinLine = res.line;
  xoWinnerSym = res.winner;
  if(res.winner === 'draw'){
    $('xoStatus').textContent = 'تعادل!';
  }else if(xoMode === 'bot'){
    $('xoStatus').textContent = res.winner === 'X' ? 'مبروك! فزت (X) 🎉' : 'فاز الروبوت (O)';
    if(typeof tone === 'function' && soundOn()) tone(res.winner==='X'?880:330, 0, 0.22, 0.12);
  }else{
    var mySym = window._myXoSymbol || 'X';
    $('xoStatus').textContent = res.winner === mySym ? ('مبروك! فزت (' + mySym + ') 🎉') : ('فاز الخصم (' + res.winner + ')');
    if(res.winner === mySym) recordStoreGameWin('xo', true, xoFriendCode);
  }
}

function findImmediateWinMove(b, sym){
  for(var i=0;i<9;i++){
    if(!b[i]){
      b[i]=sym;
      var win=(getWinnerXo(b)===sym);
      b[i]='';
      if(win) return i;
    }
  }
  return -1;
}

function minimaxXo(b, isMax){
  var w = getWinnerXo(b);
  if(w === 'O') return 10;
  if(w === 'X') return -10;
  if(w === 'draw') return 0;
  if(isMax){
    var best = -999;
    for(var i=0;i<9;i++){
      if(!b[i]){ b[i]='O'; best = Math.max(best, minimaxXo(b, false)); b[i]=''; }
    }
    return best;
  }else{
    var bestMin = 999;
    for(var j=0;j<9;j++){
      if(!b[j]){ b[j]='X'; bestMin = Math.min(bestMin, minimaxXo(b, true)); b[j]=''; }
    }
    return bestMin;
  }
}

function minimaxXoDepth(b, depth, isMax){
  var w = getWinnerXo(b);
  if(w === 'O') return 20 - depth;
  if(w === 'X') return depth - 20;
  if(w === 'draw') return 0;
  if(isMax){
    var best = -999;
    for(var i=0;i<9;i++){
      if(!b[i]){ b[i]='O'; best = Math.max(best, minimaxXoDepth(b, depth+1, false)); b[i]=''; }
    }
    return best;
  }else{
    var bestMin = 999;
    for(var j=0;j<9;j++){
      if(!b[j]){ b[j]='X'; bestMin = Math.min(bestMin, minimaxXoDepth(b, depth+1, true)); b[j]=''; }
    }
    return bestMin;
  }
}

function pickBotMove(level){
  var empty = [];
  for(var i=0;i<9;i++) if(!xoBoardState[i]) empty.push(i);
  if(!empty.length) return -1;
  /* Easy now plays like former Medium */
  if(level === 'easy'){
    var winM = findImmediateWinMove(xoBoardState, 'O');
    if(winM >= 0) return winM;
    var blockM = findImmediateWinMove(xoBoardState, 'X');
    if(blockM >= 0 && Math.random() < 0.75) return blockM;
    if(!xoBoardState[4] && Math.random() < 0.5) return 4;
    return empty[Math.floor(Math.random()*empty.length)];
  }
  /* Medium now plays like former Hard (full Minimax) */
  if(level === 'medium'){
    var bestScore = -999, bestMove = empty[0];
    for(var k=0;k<empty.length;k++){
      var idx = empty[k];
      xoBoardState[idx] = 'O';
      var sc = minimaxXo(xoBoardState, false);
      xoBoardState[idx] = '';
      if(sc > bestScore){ bestScore = sc; bestMove = idx; }
    }
    return bestMove;
  }
  /* Hard: depth-aware Minimax + positional tie-breaker (center > corners > edges) */
  var posWeight = [3, 1, 3, 1, 4, 1, 3, 1, 3];
  var bestHard = -9999, bestHardMove = empty[0];
  for(var h=0;h<empty.length;h++){
    var hIdx = empty[h];
    xoBoardState[hIdx] = 'O';
    var hSc = minimaxXoDepth(xoBoardState, 0, false) * 10 + posWeight[hIdx];
    xoBoardState[hIdx] = '';
    if(hSc > bestHard){ bestHard = hSc; bestHardMove = hIdx; }
  }
  return bestHardMove;
}

function restartXoGame(){
  if(xoMode === 'friend') xoRound++;
  resetXoBoardOnly();
  renderXoBoard();
  if(xoMode === 'friend' && xoFriendCode && xoGameSessionId){
    sendOneOffSig(xoFriendCode, {type: 'game_restart', sessionId: xoGameSessionId, round: xoRound});
  }
}

function exitXoGame(){
  if(xoMode === 'friend' && xoFriendCode && xoGameSessionId){
    sendOneOffSig(xoFriendCode, {type: 'game_exit', sessionId: xoGameSessionId});
  }
  xoOver = true;
  hideModal('xoPlayModal');
}

/* ===== «إعادة اللعب» and X in every game =====
   Both sit in the bar at the top, away from where the fingers play. While a round is on there is something to lose,
   so a question comes first: for the two buttons, the phone's back button and Escape alike. Before the first move, and
   once the round is over, they act at once. When a round ends, a big button for the next one shows at the bottom. */
function gmHead(g, titleId, title, again){
  return '    <div class="modal-hdr"><h3 id="' + titleId + '">' + title + '</h3><div class="game-acts">'
    + '<button type="button" class="m-icon-btn x-btn" id="' + g + 'Again" onclick="gameAsk(\'' + g + '\', true)" aria-label="' + again + '" title="' + again + '"><i data-ic="replay"></i></button>'
    + '<button type="button" class="m-icon-btn x-btn" onclick="gameAsk(\'' + g + '\')" aria-label="إغلاق"><i data-ic="close"></i></button></div></div>';
}
function gmEnd(g, txt){
  return '    <div id="' + g + 'End" class="game-end hidden"><button type="button" class="m-btn success lg full" onclick="GAMES_BAR.' + g + '.again()">' + txt + '</button></div>';
}
/* friends: the players of a match with friends, 0 when you play alone or against the robot. begun: a move was made. over: the round ended. */
var GAMES_BAR = {
  xo: { win: 'xoPlayModal', friends: function(){ return xoMode === 'friend' ? 2 : 0; }, begun: function(){ return xoBoardState.some(function(x){ return x; }); }, over: function(){ return xoOver; }, sess: function(){ return xoGameSessionId; }, again: function(){ restartXoGame(); }, leave: function(){ exitXoGame(); } },
  sl: { win: 'slPlayModal', friends: function(){ return slMode === 'friend' ? slPlayers.length : 0; }, begun: function(){ return slRolling || slPositions.some(function(p){ return p > 1; }); }, over: function(){ return slOver; }, sess: function(){ return slSessionId; }, again: function(){ restartSlGame(); }, leave: function(){ exitSlGame(); } },
  uno: { win: 'unoPlayModal', friends: function(){ return unoMode === 'friend' ? unoPlayers.length : 0; }, begun: function(){ return unoDiscard.length > 1 || unoLog.length > 0; }, over: function(){ return unoOver; }, sess: function(){ return unoSessionId; }, again: function(){ restartUnoGame(); }, leave: function(){ exitUnoGame(); } },
  ch: { win: 'chessPlayModal', friends: function(){ return chMode === 'friend' ? 2 : 0; }, begun: function(){ return !!chLastMove; }, over: function(){ return chOver; }, sess: function(){ return chSessionId; }, again: function(){ restartChessGame(); }, leave: function(){ exitChessGame(); } },
  sd: { win: 'sudokuPlayModal', friends: function(){ return 0; }, begun: function(){ return sdUser.some(function(v, i){ return v && !sdGiven[i]; }); }, over: function(){ return sdOver; }, again: function(){ restartSudokuGame(); }, leave: function(){ exitSudokuGame(); }, waited: function(ms){ sdStartTs += ms; } },
  bb: { win: 'bbPlayModal', friends: function(){ return bbMode === 'friend' ? bbPlayers.length : 0; }, begun: function(){ return bbScore > 0; }, over: function(){ return bbOver; }, again: function(){ restartBlockBlastGame(); }, leave: function(){ exitBlockBlastGame(); } },
  mem: { win: 'memoryPlayModal', friends: function(){ return memMode === 'friend' ? 2 : 0; }, begun: function(){ return memMoves > 0 || memFlipped.length > 0; }, over: function(){ return memOver; }, sess: function(){ return memSessionId; }, again: function(){ restartMemoryGame(); }, leave: function(){ exitMemoryGame(); }, waited: function(ms){ memStartTs += ms; } },
  /* alone, a round is a few seconds against the clock: a question would only cost time */
  nt: { win: 'numTrackModal', friends: function(){ return ntMode === 'friend' ? 2 : 0; }, begun: function(){ return false; }, over: function(){ return ntMode === 'friend' ? ntDecided : (!ntRunning && ntNext > 1); }, sess: function(){ return ntSessionId; }, again: function(){ restartNumTrackGame(); }, leave: function(){ exitNumTrackGame(); } }
};
/* every way a game window closes gives the back button's step back (gameBack below) */
Object.keys(GAMES_BAR).forEach(function(g){
  var w = GAMES_BAR[g].win, old = modalHooks[w];
  modalHooks[w] = function(){ dropLayer('game:' + g); if(old) old(); };
});
var gameLeftSess = null;   // the match the other player has left: nobody to play another round with
var gameAsking = '';       // the game whose question the back button opened
function gameLive(x){ return !x.over() && (x.friends() > 0 || x.begun()); }
function gameLeft(x){ return !!(gameLeftSess && x.friends() && x.sess && x.sess() === gameLeftSess); }
function gameAsk(g, again, byBack){
  var x = GAMES_BAR[g]; if(!x) return;
  if(!gameLive(x)){ if(again) x.again(); else x.leave(); return; }
  var n = x.friends(), solo = g === 'sd' ? 'سيضيع ما حللته في هذا اللغز.' : 'ستضيع هذه الجولة.';
  gameQuestion(g, again
    ? { icon: 'replay', title: g === 'sd' ? 'تبدأ لغزًا جديدًا؟' : 'تبدأ الجولة من جديد؟', okText: g === 'sd' ? 'لغز جديد' : 'إعادة اللعب',
        text: !n ? solo : (n > 2 ? 'تبدأ من جديد عند أصدقائك أيضًا.' : 'تبدأ من جديد عند صديقك أيضًا.') }
    : { icon: 'games', title: 'تخرج من اللعبة؟', okText: 'خروج', danger: true, noLayer: byBack,
        text: !n ? solo : (n > 2 ? 'يكمل أصدقاؤك اللعب من دونك.' : (g === 'bb' ? 'يكمل صديقك التحدي من دونك.' : 'تنتهي الجولة عند صديقك أيضًا.')) },
    again ? x.again : x.leave);
}
function gameQuestion(g, o, yes){
  var x = GAMES_BAR[g], t0 = Date.now(), ok = $('dlgOk');
  o.cancelText = 'أكمل اللعب';
  uiDialog(o).then(function(v){
    ok.disabled = false; gameAsking = '';
    if(!$(x.win).classList.contains('on')) return;
    if(v) yes(); else{ if(x.waited) x.waited(Date.now() - t0); gameBarSync(g); }
  });
  /* it opens where the fingers play: the next tap of the game must not answer it */
  ok.disabled = true;
  setTimeout(function(){ ok.disabled = false; try{ $('dlgCancel').focus({ preventScroll: true }); }catch(e){} }, 500);
}
/* The phone's back button. While a round is on, the game keeps a step of its own in the history («game:»), made while the
   person is playing: Chrome skips steps made without a tap, and two backs in a row would then leave the whole app.
   The first back asks, a second one leaves the game. */
function gameBack(layer){
  for(var g in GAMES_BAR){
    var x = GAMES_BAR[g]; if(layer !== 'game:' + g && layer !== 'modal:' + x.win) continue;
    if(!$(x.win).classList.contains('on')) return true;
    if(gameAsking === g) dlgAnswer(true);
    else if(gameLive(x)){
      if(layer !== 'game:' + g) pushLayer('modal:' + x.win);   // its own step was not made in time
      gameAsk(g, false, true); gameAsking = g;
    }
    else x.leave();
    return true;
  }
  return false;
}
/* Escape on a computer: asks, and in the question it means «keep playing» */
function gameEscape(){
  if(gameAsking){ dlgAnswer(false); return true; }
  var top = uiLayers[uiLayers.length - 1] || '';
  if(top.indexOf('game:') !== 0 || !gameLive(GAMES_BAR[top.slice(5)])) return false;
  gameAsk(top.slice(5)); return true;
}
/* After each draw: keeps the back button's step while there is something to lose, and shows the big button once the round is over.
   That one answers only after a moment, so the last tap of the round does not press it. */
function gameBarSync(g){
  var x = GAMES_BAR[g], el = $(g + 'End');
  if(gameLive(x) && gameAsking !== g && uiLayers[uiLayers.length - 1] === 'modal:' + x.win) pushLayer('game:' + g);
  if(!el) return;
  var gone = gameLeft(x), end = x.over() && !gone;
  $(g + 'Again').classList.toggle('hidden', gone);
  if(end === !el.classList.contains('hidden')) return;
  el.classList.toggle('hidden', !end);
  if(!end) return;
  var b = el.querySelector('button'); b.disabled = true;
  setTimeout(function(){ b.disabled = false; }, 700);
}
function gameOtherLeft(g){ var x = GAMES_BAR[g]; gameLeftSess = x.sess ? x.sess() : null; gameBarSync(g); }

/* =========================================================
   GAME 2: السلم والثعبان (1, 2, 3, or 4 Players — Solo, Bots, or Friends)
   ========================================================= */
var SL_LADDERS = { 4:25, 13:46, 33:49, 42:63, 50:69, 62:81, 74:92 };
var SL_SNAKES  = { 27:5, 40:3, 43:18, 54:31, 66:45, 76:58, 89:53, 99:41 };
var DICE_FACES = ['','⚀','⚁','⚂','⚃','⚄','⚅'];
var SL_PAWN_COLORS = ['#1a5fd0', '#c9302c', '#1b8a3d', '#7e22ce'];

var slMode = 'bot', slBotLevel = 'easy', slSessionId = null, slMyIdx = 0;
var slPlayers = [], slPositions = [1, 1], slTurn = 0, slOver = false, slRolling = false, slBoardBuilt = false;
var slSoloRolls = 0, slSeq = 0, slCh = null, slChReady = false, slBotTimer = null;

function cleanupSlChannel(){
  if(slBotTimer){ clearTimeout(slBotTimer); slBotTimer = null; }
  slChReady = false;
  if(slCh && typeof db !== 'undefined' && db){
    try{ db.removeChannel(slCh); }catch(e){}
  }
  slCh = null;
}

function setupSlRealtimeChannel(sessId, isHost){
  cleanupSlChannel();
  if(!sessId || typeof db === 'undefined' || !db) return;
  slCh = db.channel('game_sl_' + sessId, { config: { broadcast: { self: false } } });
  slCh
    .on('broadcast', { event: 'sl_pkt' }, function(p){
      var d = p && p.payload;
      if(!d || d.sessionId !== slSessionId) return;
      if(d.type === 'sl_sync') slApplyRemoteState(d.state);
      else if(d.type === 'sl_ready' && slMyIdx === 0) slSendStateToFriends();
      else if(d.type === 'sl_exit') slHandleRemotePlayerLeft(d.fromCode, d.fromName);
    })
    .subscribe(function(st){
      if(st === 'SUBSCRIBED'){
        slChReady = true;
        if(isHost){
          slSendStateToFriends();
        }else{
          try{ slCh.send({ type: 'broadcast', event: 'sl_pkt', payload: { type: 'sl_ready', sessionId: slSessionId } }); }catch(e){}
          if(slPlayers[0] && slPlayers[0].code) sendOneOffSig(slPlayers[0].code, { type: 'sl_ready', sessionId: slSessionId });
        }
      }
    });
}

function slCellCoords(num){
  num = Math.max(1, Math.min(100, num));
  var rowFromBottom = Math.floor((num - 1) / 10);
  var colInRow = (num - 1) % 10;
  var col = (rowFromBottom % 2 === 0) ? colInRow : (9 - colInRow);
  var row = 9 - rowFromBottom;
  return { x: col * 50 + 25, y: row * 50 + 25, xPct: col * 10 + 5, yPct: row * 10 + 5 };
}

function buildSlBoardOnce(){
  if(slBoardBuilt) return;
  slBoardBuilt = true;
  var grid = $('slGrid');
  if(!grid) return;
  var html = '';
  for(var row = 0; row < 10; row++){
    var rowFromBottom = 9 - row;
    for(var col = 0; col < 10; col++){
      var num = (rowFromBottom % 2 === 0) ? (rowFromBottom * 10 + col + 1) : (rowFromBottom * 10 + (9 - col) + 1);
      var alt = ((row + col) % 2 === 1) ? ' alt' : '';
      var goal = (num === 100) ? ' goal' : '';
      html += '<div class="sl-cell'+alt+goal+'">' + num + '</div>';
    }
  }
  grid.innerHTML = html;

  var svg = $('slSvg');
  if(!svg) return;
  var shapes = '';
  Object.keys(SL_LADDERS).forEach(function(k){
    var a = slCellCoords(+k), b = slCellCoords(SL_LADDERS[k]);
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx*dx + dy*dy) || 1;
    var nx = (-dy / len) * 6, ny = (dx / len) * 6;
    shapes += '<line x1="'+(a.x+nx)+'" y1="'+(a.y+ny)+'" x2="'+(b.x+nx)+'" y2="'+(b.y+ny)+'" stroke="#1b8a3d" stroke-width="3.2" stroke-linecap="round"/>';
    shapes += '<line x1="'+(a.x-nx)+'" y1="'+(a.y-ny)+'" x2="'+(b.x-nx)+'" y2="'+(b.y-ny)+'" stroke="#1b8a3d" stroke-width="3.2" stroke-linecap="round"/>';
    var steps = Math.max(3, Math.floor(len / 20));
    for(var s = 1; s < steps; s++){
      var t = s / steps;
      var rx = a.x + dx * t, ry = a.y + dy * t;
      shapes += '<line x1="'+(rx+nx)+'" y1="'+(ry+ny)+'" x2="'+(rx-nx)+'" y2="'+(ry-ny)+'" stroke="#27a84f" stroke-width="2.4"/>';
    }
  });
  Object.keys(SL_SNAKES).forEach(function(k){
    var a = slCellCoords(+k), b = slCellCoords(SL_SNAKES[k]);
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx*dx + dy*dy) || 1;
    var cx1 = a.x + dx*0.25 + (-dy/len)*20, cy1 = a.y + dy*0.25 + (dx/len)*20;
    var cx2 = a.x + dx*0.75 - (-dy/len)*20, cy2 = a.y + dy*0.75 - (dx/len)*20;
    shapes += '<path d="M '+a.x+' '+a.y+' C '+cx1+' '+cy1+', '+cx2+' '+cy2+', '+b.x+' '+b.y+'" fill="none" stroke="#d93025" stroke-width="4.5" stroke-linecap="round" opacity="0.88"/>';
    shapes += '<circle cx="'+a.x+'" cy="'+a.y+'" r="6" fill="#a81c14"/>';
    shapes += '<circle cx="'+(a.x-2)+'" cy="'+(a.y-1)+'" r="1.5" fill="#fff"/><circle cx="'+(a.x+2)+'" cy="'+(a.y-1)+'" r="1.5" fill="#fff"/>';
  });
  svg.innerHTML = shapes;
}

function startSoloSlGame(){
  cleanupSlChannel();
  slMode = 'solo';
  slBotLevel = 'easy';
  slSessionId = null;
  slMyIdx = 0;
  slPlayers = [gmMyPlayerInfo()];
  $('slTitle').textContent = 'السلم والثعبان (لاعب واحد)';
  hideModal('gamesModal');
  buildSlBoardOnce();
  slResetStateOnly();
  showModal('slPlayModal');
  renderSlBoardState();
}

function startBotSlGame(level, count){
  cleanupSlChannel();
  slMode = 'bot';
  slBotLevel = level || 'easy';
  slSessionId = null;
  slMyIdx = 0;
  var total = Math.max(2, Math.min(4, count || 2));
  slPlayers = [gmMyPlayerInfo()];
  for(var i = 1; i < total; i++){
    slPlayers.push(gmBotPlayerInfo(i, total === 2 ? 'الروبوت' : ('روبوت ' + arDigits(i))));
  }
  var lvlAr = level === 'hard' ? 'صعب' : (level === 'medium' ? 'متوسط' : 'سهل');
  $('slTitle').textContent = 'السلم والثعبان (' + arDigits(total) + ' لاعبين — ' + lvlAr + ')';
  hideModal('gamesModal');
  buildSlBoardOnce();
  slResetStateOnly();
  showModal('slPlayModal');
  renderSlBoardState();
}

function startFriendSlGame(friendCode, sessId, isHost, roster){
  slMode = 'friend';
  slSessionId = sessId;
  slPlayers = roster || [gmMyPlayerInfo(), gmFriendPlayerInfo(friendCode)];
  var myC = me ? me.code : '';
  var foundIdx = slPlayers.findIndex(function(p){ return p.code === myC; });
  slMyIdx = foundIdx >= 0 ? foundIdx : (isHost ? 0 : 1);
  $('slTitle').textContent = 'السلم والثعبان (' + arDigits(slPlayers.length) + ' لاعبين)';
  buildSlBoardOnce();
  slResetStateOnly();
  showModal('slPlayModal');
  renderSlBoardState();
  setupSlRealtimeChannel(sessId, isHost);
}

function slResetStateOnly(){
  if(slBotTimer){ clearTimeout(slBotTimer); slBotTimer = null; }
  slPositions = slPlayers.map(function(){ return 1; });
  slTurn = 0;
  slOver = false;
  slRolling = false;
  slSoloRolls = 0;
  slSeq++;
  if($('slDiceFace')) $('slDiceFace').textContent = '🎲';
}

function slSendStateToFriends(lastMsg, lastRoll){
  if(slMode !== 'friend' || !slSessionId) return;
  var pkt = {
    type: 'sl_sync',
    sessionId: slSessionId,
    state: {
      seq: slSeq,
      players: slPlayers,
      positions: slPositions,
      turn: slTurn,
      over: slOver,
      lastMsg: lastMsg || '',
      lastRoll: lastRoll || 0
    }
  };
  if(slCh && slChReady){
    try{ slCh.send({ type: 'broadcast', event: 'sl_pkt', payload: pkt }); }catch(e){}
  }
  slPlayers.forEach(function(p){
    if(p && p.code && (!me || p.code !== me.code)){
      sendOneOffSig(p.code, pkt);
    }
  });
}

function slApplyRemoteState(st){
  if(!st) return;
  var inc = Number(st.seq || 0);
  if(inc && inc <= slSeq) return;
  slSeq = inc || (slSeq + 1);
  if(Array.isArray(st.players) && st.players.length) slPlayers = st.players;
  if(Array.isArray(st.positions)) slPositions = gmNums(st.positions);
  slTurn = Number(st.turn || 0);
  slOver = !!st.over;
  slRolling = false;
  if(st.lastRoll && $('slDiceFace')) $('slDiceFace').textContent = DICE_FACES[st.lastRoll] || '🎲';
  renderSlBoardState(st.lastMsg || '');
}

function renderSlBoardState(statusOverride){
  var pBar = $('slPlayersBar');
  if(pBar){
    pBar.innerHTML = slPlayers.map(function(p, idx){
      var pos = slPositions[idx] || 1;
      var extra = (slMode === 'solo')
        ? ('(مربع ' + arDigits(pos) + ' • ' + arDigits(slSoloRolls) + ' رمية)')
        : ('(' + arDigits(pos) + ')');
      return gmPlayerChipHTML(p, {
        active: (!slOver && slTurn === idx),
        dotColor: SL_PAWN_COLORS[idx % 4],
        extra: extra
      });
    }).join('');
  }

  var tBox = $('slTokens');
  if(tBox){
    var offsets = [[-1.6,-1.6],[1.6,-1.6],[-1.6,1.6],[1.6,1.6]];
    var pawnsHtml = '';
    for(var i = 0; i < slPlayers.length; i++){
      var pos = slPositions[i] || 1;
      var c = slCellCoords(pos);
      var sameGroup = [];
      for(var j = 0; j < slPlayers.length; j++) if((slPositions[j] || 1) === pos) sameGroup.push(j);
      var ox = 0, oy = 0;
      if(sameGroup.length > 1){
        var rank = sameGroup.indexOf(i);
        ox = offsets[rank % 4][0];
        oy = offsets[rank % 4][1];
      }
      pawnsHtml += '<div class="sl-pawn p' + (i + 1) + '" style="left:' + (c.xPct + ox) + '%;top:' + (c.yPct + oy) + '%">' + (i + 1) + '</div>';
    }
    tBox.innerHTML = pawnsHtml;
  }

  if(statusOverride){
    $('slStatus').textContent = statusOverride;
  }else if(!slOver){
    if(slMode === 'solo'){
      $('slStatus').textContent = 'ارمِ النرد للوصول إلى مربع ١٠٠ 🎲';
    }else if(slTurn === slMyIdx){
      $('slStatus').textContent = 'دورك — ارمِ النرد 🎲';
    }else{
      var curP = slPlayers[slTurn];
      $('slStatus').textContent = 'دور ' + (curP ? curP.name : 'الخصم') + '…';
    }
  }

  var btn = $('slRollBtn');
  if(btn){
    btn.disabled = slOver || slRolling || (slMode !== 'solo' && slTurn !== slMyIdx);
  }
  gameBarSync('sl');
}

function slRollNumber(forBot){
  if(forBot && slMode === 'bot'){
    if(slBotLevel === 'easy') return Math.random() < 0.35 ? (Math.floor(Math.random()*3)+1) : (Math.floor(Math.random()*6)+1);
    if(slBotLevel === 'hard') return Math.random() < 0.35 ? (Math.floor(Math.random()*3)+4) : (Math.floor(Math.random()*6)+1);
  }
  return Math.floor(Math.random() * 6) + 1;
}

function executeSlTurn(playerIdx){
  if(slOver || slRolling) return;
  slRolling = true;
  renderSlBoardState();
  var ticks = 0;
  var pObj = slPlayers[playerIdx];
  var roll = slRollNumber(!!(pObj && pObj.isBot));
  var anim = setInterval(function(){
    ticks++;
    $('slDiceFace').textContent = DICE_FACES[Math.floor(Math.random()*6)+1];
    if(ticks >= 6){
      clearInterval(anim);
      $('slDiceFace').textContent = DICE_FACES[roll];
      if(slMode === 'solo') slSoloRolls++;
      var oldP = slPositions[playerIdx] || 1;
      var nextP = Math.min(100, oldP + roll);
      var actor = (playerIdx === slMyIdx) ? 'رميت ' : ('رمى ' + (pObj ? pObj.name : 'اللاعب') + ' ');
      var msg = actor + arDigits(roll);
      if(SL_LADDERS[nextP]){
        var climbed = SL_LADDERS[nextP];
        msg += ' — سلم! صعود إلى ' + arDigits(climbed) + ' 🪜';
        nextP = climbed;
        if(typeof tone === 'function' && soundOn()) tone(784, 0, 0.16, 0.1);
      }else if(SL_SNAKES[nextP]){
        var slid = SL_SNAKES[nextP];
        msg += ' — ثعبان! نزول إلى ' + arDigits(slid) + ' 🐍';
        nextP = slid;
        if(typeof tone === 'function' && soundOn()) tone(260, 0, 0.2, 0.1);
      }
      slPositions[playerIdx] = nextP;
      slRolling = false;
      slSeq++;

      if(nextP >= 100){
        slOver = true;
        var iWon = (playerIdx === slMyIdx);
        var winMsg = (slMode === 'solo')
          ? ('أحسنت! وصلت إلى ١٠٠ في ' + arDigits(slSoloRolls) + ' رمية 🎉')
          : (iWon ? 'مبروك! وصلت إلى ١٠٠ وفزت 🎉' : ('وصل ' + (pObj ? pObj.name : 'الخصم') + ' إلى ١٠٠ وفاز!'));
        renderSlBoardState(winMsg);
        if(slMode === 'friend') slSendStateToFriends(winMsg, roll);
        if(iWon && slMode === 'friend') recordStoreGameWin('snakes', true, gmOpponentFrom(slPlayers));
      }else{
        var nextTurn = (slMode === 'solo') ? 0 : ((roll === 6) ? playerIdx : ((playerIdx + 1) % slPlayers.length));
        if(roll === 6 && slMode !== 'solo') msg += ' (دور إضافي!)';
        slTurn = nextTurn;
        renderSlBoardState(msg);
        if(slMode === 'friend') slSendStateToFriends(msg, roll);
        if(!slOver && slMode === 'bot' && slPlayers[slTurn] && slPlayers[slTurn].isBot){
          if(slBotTimer) clearTimeout(slBotTimer);
          slBotTimer = setTimeout(function(){ slBotTimer = null; executeSlTurn(slTurn); }, 780);
        }
      }
    }
  }, 65);
}

function onSlRollClick(){
  if(slOver || slRolling) return;
  if(slMode !== 'solo' && slTurn !== slMyIdx) return;
  executeSlTurn(slMyIdx);
}

function restartSlGame(){
  slResetStateOnly();
  renderSlBoardState();
  if(slMode === 'friend') slSendStateToFriends('تمت إعادة اللعب', 0);
}

function slHandleRemotePlayerLeft(leftCode, leftName){
  if(slOver || slMode !== 'friend') return;
  var who = leftName || 'الخصم';
  if(leftCode){
    var idx = slPlayers.findIndex(function(p){ return p && p.code === leftCode; });
    if(idx >= 0 && slPlayers.length > 2){
      var wasCurrentTurn = (slTurn === idx);
      slPlayers.splice(idx, 1);
      slPositions.splice(idx, 1);
      var myC = me ? me.code : '';
      var newMy = slPlayers.findIndex(function(p){ return p && p.code === myC; });
      if(newMy >= 0) slMyIdx = newMy;
      if(slTurn >= slPlayers.length) slTurn = 0;
      var contMsg = 'غادر ' + who + ' — تستمر اللعبة بين الباقين';
      renderSlBoardState(contMsg);
      toast(contMsg, 'err');
      if(wasCurrentTurn && slMyIdx === 0) slSendStateToFriends(contMsg, 0);
      return;
    }
  }
  slOver = true;
  gameOtherLeft('sl');
  var winMsg = 'غادر ' + who + ' — مبروك! فزت بالانسحاب 🎉';
  renderSlBoardState(winMsg);
  if(typeof recordStoreGameWin === 'function' && slMode === 'friend') recordStoreGameWin('snakes', true, gmOpponentFrom(slPlayers));
}

function exitSlGame(){
  if(slMode === 'friend' && slSessionId){
    var pkt = { type: 'sl_exit', sessionId: slSessionId, fromCode: me ? me.code : '', fromName: me ? (me.name || me.user) : '' };
    if(slCh && slChReady){ try{ slCh.send({ type: 'broadcast', event: 'sl_pkt', payload: pkt }); }catch(e){} }
    slPlayers.forEach(function(p){ if(p && p.code && (!me || p.code !== me.code)) sendOneOffSig(p.code, pkt); });
  }
  cleanupSlChannel();
  slOver = true;
  hideModal('slPlayModal');
}

/* =========================================================
   GAME SOUND ENGINE (XO Tap, UNO Card Flick, Chess Wooden/Knight)
   ========================================================= */
function _gameAudioCtx(){
  if(typeof soundOn === 'function' && !soundOn()) return null;
  if(typeof getAudioCtx === 'function') return getAudioCtx();
  try{
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    if(!window._fallbackGameAc) window._fallbackGameAc = new AC();
    if(window._fallbackGameAc.state === 'suspended') window._fallbackGameAc.resume().catch(function(){});
    return window._fallbackGameAc;
  }catch(e){ return null; }
}

function playXoTapSound(sym){
  var c = _gameAudioCtx(); if(!c) return;
  try{
    var t0 = c.currentTime;
    var o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    var fStart = (sym === 'O') ? 520 : 680;
    var fEnd   = (sym === 'O') ? 240 : 320;
    o.frequency.setValueAtTime(fStart, t0);
    o.frequency.exponentialRampToValueAtTime(fEnd, t0 + 0.055);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.065);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + 0.08);
  }catch(e){}
}

function playUnoCardSound(count){
  var c = _gameAudioCtx(); if(!c) return;
  count = Math.max(1, Math.min(4, count || 1));
  try{
    var sr = c.sampleRate || 44100;
    var len = Math.floor(sr * 0.075);
    var buf = c.createBuffer(1, len, sr);
    var data = buf.getChannelData(0);
    for(var i = 0; i < len; i++){
      var env = Math.sin(Math.PI * (i / len)) * Math.pow(1 - i / len, 1.3);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    for(var k = 0; k < count; k++){
      var t0 = c.currentTime + k * 0.065;
      var src = c.createBufferSource();
      src.buffer = buf;
      var flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2400 + k * 250, t0);
      flt.Q.setValueAtTime(1.4, t0);
      var g = c.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(0.32, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.072);
      src.connect(flt); flt.connect(g); g.connect(c.destination);
      src.start(t0);
    }
  }catch(e){}
}

function _playWoodThud(c, offsetSec, freqStart, freqEnd, vol){
  try{
    var t0 = c.currentTime + (offsetSec || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freqStart, t0);
    o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + 0.045);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.065);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + 0.075);

    var sr = c.sampleRate || 44100;
    var nLen = Math.floor(sr * 0.025);
    var nb = c.createBuffer(1, nLen, sr);
    var nd = nb.getChannelData(0);
    for(var i = 0; i < nLen; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nLen);
    var ns = c.createBufferSource(); ns.buffer = nb;
    var flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.setValueAtTime(950, t0); flt.Q.setValueAtTime(1.8, t0);
    var ng = c.createGain();
    ng.gain.setValueAtTime(vol * 0.55, t0);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.024);
    ns.connect(flt); flt.connect(ng); ng.connect(c.destination);
    ns.start(t0);
  }catch(e){}
}

function playChessMoveSound(pieceType, isCapture, isCheck){
  var c = _gameAudioCtx(); if(!c) return;
  var pt = String(pieceType || '').toLowerCase();
  if(pt === 'n'){
    /* Knight: distinctive wooden triple-step "طَخ طَخ طَخ" */
    _playWoodThud(c, 0.00, 320, 125, 0.24);
    _playWoodThud(c, 0.085, 370, 145, 0.25);
    _playWoodThud(c, 0.175, isCapture ? 460 : 290, isCapture ? 150 : 105, isCapture ? 0.34 : 0.28);
  }else if(isCapture){
    _playWoodThud(c, 0.00, 440, 140, 0.32);
    _playWoodThud(c, 0.045, 250, 90, 0.24);
  }else{
    _playWoodThud(c, 0.00, 310, 110, 0.28);
  }
  if(isCheck && typeof tone === 'function'){
    tone(740, 0.18, 0.12, 0.12);
  }
}

/* =========================================================
   GAME 3: أونو (UNO) — 2, 3, or 4 Players (Bots or Friends),
   Facedown Opponents Cards, Side Draw Deck & Fast-Play Sync
   ========================================================= */
var UNO_COLORS = ['red','blue','green','yellow'];
var UNO_COLOR_AR = { red:'أحمر', blue:'أزرق', green:'أخضر', yellow:'أصفر' };
var unoMode = 'bot', unoBotLevel = 'easy', unoSessionId = null, unoMyIdx = 0;
var unoPlayers = [], unoDeck = [], unoHands = [[], []], unoDiscard = [], unoActiveColor = 'red', unoTurn = 0, unoDir = 1, unoOver = false;
var unoPendingWildCardIdx = -1;
var unoSeq = 0, unoMatchNonce = '', unoCh = null, unoChReady = false, unoSyncRetryTimer = null, unoLastActAt = 0, unoBotTimer = null;

function cleanupUnoChannel(){
  if(unoSyncRetryTimer){ clearTimeout(unoSyncRetryTimer); unoSyncRetryTimer = null; }
  if(unoBotTimer){ clearTimeout(unoBotTimer); unoBotTimer = null; }
  unoChReady = false;
  if(unoCh && typeof db !== 'undefined' && db){
    try{ db.removeChannel(unoCh); }catch(e){}
  }
  unoCh = null;
}

function setupUnoRealtimeChannel(sessId, isHost){
  cleanupUnoChannel();
  if(!sessId || typeof db === 'undefined' || !db) return;
  unoCh = db.channel('game_uno_' + sessId, { config: { broadcast: { self: false } } });
  unoCh
    .on('broadcast', { event: 'uno_pkt' }, function(p){
      var d = p && p.payload;
      if(!d || d.sessionId !== unoSessionId) return;
      if(d.type === 'uno_sync'){
        unoApplyRemoteState(d.state);
      }else if(d.type === 'uno_ready' && unoMyIdx === 0){
        unoSendStateToFriend();
      }else if(d.type === 'uno_exit'){
        unoHandleRemotePlayerLeft(d.fromCode, d.fromName);
      }
    })
    .subscribe(function(st){
      if(st === 'SUBSCRIBED'){
        unoChReady = true;
        if(isHost){
          unoSendStateToFriend();
        }else{
          try{ unoCh.send({ type: 'broadcast', event: 'uno_pkt', payload: { type: 'uno_ready', sessionId: unoSessionId } }); }catch(e){}
          if(unoPlayers[0] && unoPlayers[0].code) sendOneOffSig(unoPlayers[0].code, { type: 'uno_ready', sessionId: unoSessionId });
        }
      }
    });
}

function buildUnoDeck(){
  var d = [];
  UNO_COLORS.forEach(function(col){
    d.push({ color: col, val: '0' });
    ['1','2','3','4','5','6','7','8','9','⊘','⇄','+2'].forEach(function(v){
      d.push({ color: col, val: v });
      d.push({ color: col, val: v });
    });
  });
  for(var i = 0; i < 4; i++){
    d.push({ color: 'wild', val: '🎨' });
    d.push({ color: 'wild', val: '+4' });
  }
  for(var j = d.length - 1; j > 0; j--){
    var k = Math.floor(Math.random() * (j + 1));
    var tmp = d[j]; d[j] = d[k]; d[k] = tmp;
  }
  return d;
}

function unoDrawFromDeck(){
  if(!unoDeck.length){
    if(unoDiscard.length > 1){
      var top = unoDiscard.pop();
      unoDeck = unoDiscard.slice();
      unoDiscard = [top];
      for(var j = unoDeck.length - 1; j > 0; j--){
        var k = Math.floor(Math.random() * (j + 1));
        var t = unoDeck[j]; unoDeck[j] = unoDeck[k]; unoDeck[k] = t;
      }
    }else{
      unoDeck = buildUnoDeck();
    }
  }
  return unoDeck.pop();
}

function unoNextPlayerIdx(fromIdx, steps){
  var n = Math.max(2, unoPlayers.length || 2);
  var st = (steps || 1) * unoDir;
  return (((fromIdx + st) % n) + n) % n;
}

function initNewUnoMatch(){
  if(unoBotTimer){ clearTimeout(unoBotTimer); unoBotTimer = null; }
  var n = Math.max(2, unoPlayers.length || 2);
  unoDeck = buildUnoDeck();
  unoHands = [];
  for(var p = 0; p < n; p++) unoHands.push([]);
  for(var i = 0; i < 7; i++){
    for(var p2 = 0; p2 < n; p2++) unoHands[p2].push(unoDrawFromDeck());
  }
  var first = unoDrawFromDeck();
  while(first.color === 'wild' || first.val === '+2' || first.val === '⊘' || first.val === '⇄'){
    unoDeck.unshift(first);
    first = unoDrawFromDeck();
  }
  unoDiscard = [first];
  unoActiveColor = first.color;
  unoTurn = 0;
  unoDir = 1;
  unoOver = false;
  unoPendingWildCardIdx = -1;
  unoLog = [];
  unoSeq = 1;
  unoMatchNonce = 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
}

function startBotUnoGame(level, count){
  cleanupUnoChannel();
  unoMode = 'bot';
  unoBotLevel = level || 'easy';
  unoSessionId = null;
  unoMyIdx = 0;
  var total = Math.max(2, Math.min(4, count || 2));
  unoPlayers = [gmMyPlayerInfo()];
  for(var i = 1; i < total; i++){
    unoPlayers.push(gmBotPlayerInfo(i, total === 2 ? 'الروبوت' : ('روبوت ' + arDigits(i))));
  }
  var lvlAr = level === 'hard' ? 'صعب' : (level === 'medium' ? 'متوسط' : 'سهل');
  $('unoTitle').textContent = 'أونو (' + arDigits(total) + ' لاعبين — ' + lvlAr + ')';
  hideModal('gamesModal');
  initNewUnoMatch();
  showModal('unoPlayModal');
  renderUnoUI();
  playUnoCardSound(2);
}

function startFriendUnoGame(friendCode, sessId, isHost, roster){
  unoMode = 'friend';
  unoSessionId = sessId;
  unoPlayers = roster || [gmMyPlayerInfo(), gmFriendPlayerInfo(friendCode)];
  var myC = me ? me.code : '';
  var foundIdx = unoPlayers.findIndex(function(p){ return p.code === myC; });
  unoMyIdx = foundIdx >= 0 ? foundIdx : (isHost ? 0 : 1);
  unoSeq = 0;
  unoMatchNonce = '';
  $('unoTitle').textContent = 'أونو (' + arDigits(unoPlayers.length) + ' لاعبين)';
  showModal('unoPlayModal');
  if(isHost){
    initNewUnoMatch();
    renderUnoUI();
    playUnoCardSound(2);
  }else{
    unoHands = unoPlayers.map(function(){ return []; });
    unoDiscard = [];
    unoOver = false;
    renderUnoUI();
    $('unoStatus').textContent = 'جارٍ توزيع الأوراق…';
  }
  setupUnoRealtimeChannel(sessId, isHost);
}

function unoBuildStatePayload(soundHint){
  return {
    seq: unoSeq,
    nonce: unoMatchNonce,
    players: unoPlayers,
    deck: unoDeck,
    hands: unoHands,
    discard: unoDiscard,
    activeColor: unoActiveColor,
    turn: unoTurn,
    dir: unoDir,
    over: unoOver,
    log: unoLog,
    soundHint: soundHint || 1
  };
}

function unoSendStateToFriend(soundHint){
  if(unoMode !== 'friend' || !unoSessionId) return;
  var snapSeq = unoSeq;
  var pkt = { type: 'uno_sync', sessionId: unoSessionId, state: unoBuildStatePayload(soundHint) };
  if(unoCh && unoChReady){
    try{ unoCh.send({ type: 'broadcast', event: 'uno_pkt', payload: pkt }); }catch(e){}
  }
  unoPlayers.forEach(function(p){
    if(p && p.code && (!me || p.code !== me.code)){
      sendOneOffSig(p.code, pkt);
    }
  });
  if(unoSyncRetryTimer) clearTimeout(unoSyncRetryTimer);
  unoSyncRetryTimer = setTimeout(function(){
    if(unoMode === 'friend' && unoSessionId && unoSeq === snapSeq && unoCh && unoChReady){
      try{ unoCh.send({ type: 'broadcast', event: 'uno_pkt', payload: pkt }); }catch(e){}
    }
  }, 380);
}

function unoApplyRemoteState(st){
  if(!st) return;
  var incomingSeq = Number(st.seq || 0);
  var incomingNonce = st.nonce || '';
  if(incomingNonce && unoMatchNonce && incomingNonce === unoMatchNonce){
    if(incomingSeq <= unoSeq) return;
  }else if(!incomingNonce && incomingSeq && incomingSeq <= unoSeq){
    return;
  }
  unoSeq = incomingSeq || (unoSeq + 1);
  if(incomingNonce) unoMatchNonce = incomingNonce;
  if(Array.isArray(st.players) && st.players.length) unoPlayers = st.players;
  unoDeck = st.deck || [];
  unoHands = st.hands || [];
  unoDiscard = st.discard || [];
  unoActiveColor = st.activeColor || 'red';
  unoTurn = Number(st.turn || 0);
  unoDir = st.dir === -1 ? -1 : 1;
  unoOver = !!st.over;
  unoLog = Array.isArray(st.log) ? st.log.slice(-3) : [];
  unoPendingWildCardIdx = -1;
  playUnoCardSound(st.soundHint || 1);
  renderUnoUI();
}

function isUnoCardPlayable(card){
  if(!card || !unoDiscard.length) return false;
  if(card.color === 'wild') return true;
  var top = unoDiscard[unoDiscard.length - 1];
  return card.color === unoActiveColor || card.val === top.val;
}

var unoFxNonce = '', unoFxDiscLen = 0, unoFxHandLen = 0, unoBurstTimer = null, unoLog = [];

function unoLogPush(pIdx, act, card, col){
  var p = unoPlayers[pIdx] || {};
  unoLog.push({ c: p.code || '', n: p.name || '', a: act, v: card ? String(card.val) : '', k: col || (card ? card.color : '') });
  if(unoLog.length > 3) unoLog = unoLog.slice(-3);
}

function unoCardInner(card){
  var v = String(card && card.val != null ? card.val : '');
  var e = esc(v);
  var sm = (v.length > 1) ? ' sm' : '';
  return '<span class="uc-i a">' + e + '</span><span class="uc-b' + sm + '">' + e + '</span><span class="uc-i z">' + e + '</span>';
}

function unoCardClass(card, shownColor){
  var c = card && card.color;
  if(c === 'wild') return 'uno-card wild' + (UNO_COLORS.indexOf(shownColor) >= 0 ? ' as-' + shownColor : '');
  return 'uno-card ' + (UNO_COLORS.indexOf(c) >= 0 ? c : 'red');
}

function unoAvatarHtml(p){
  var fc = (p.frame && p.frame !== 'none' && typeof VALID_FRAMES !== 'undefined' && VALID_FRAMES[p.frame])
    ? (' av-framed frame-' + p.frame)
    : ((p.frame && String(p.frame).indexOf('url:') === 0) ? ' av-framed frame-custom' : '');
  var ovImg = (p.frame && String(p.frame).indexOf('url:') === 0)
    ? '<img class="av-frame-img" src="' + esc(p.frame.slice(4)) + '" alt="" onerror="this.remove()">'
    : '';
  var avUrl = p.avatar || ((typeof getAvatar === 'function' && p.code) ? getAvatar(p.code) : '');
  return '<span class="gm-pchip-av' + fc + '"><img src="' + esc(avUrl) + '" alt="">' + ovImg + '</span>';
}

function unoPName(p){ return (p && p.name) || ''; }

function renderUnoUI(){
  var n = unoPlayers.length || 2;
  if($('unoPlayersCountLbl')) $('unoPlayersCountLbl').textContent = arDigits(n) + ' لاعبين';
  var myHand = unoHands[unoMyIdx] || [];
  var rocket = (typeof isRocketMode === 'function') && isRocketMode();
  var newMatch = (unoMatchNonce !== unoFxNonce);
  var felt = $('unoFelt');
  if(felt){
    felt.setAttribute('data-color', UNO_COLORS.indexOf(unoActiveColor) >= 0 ? unoActiveColor : 'red');
    felt.classList.toggle('ccw', unoDir === -1);
    felt.classList.toggle('n2', n <= 2);
  }

  /* Opponents seated around the table, in play order going clockwise from you */
  var oppsBar = $('unoOppsBar');
  if(oppsBar){
    var seatPos = n <= 2 ? ['t'] : (n === 3 ? ['l', 'r'] : ['l', 't', 'r']);
    var html = '';
    for(var step = 1; step < n; step++){
      var pIdx = (unoMyIdx + step) % n;
      var p = unoPlayers[pIdx] || { name: 'لاعب', code: '' };
      var h = unoHands[pIdx] || [];
      var isTurn = (!unoOver && unoDiscard.length > 0 && unoTurn === pIdx);
      var m = Math.min(h.length, 7), mid = (m - 1) / 2, fan = '';
      for(var b = 0; b < m; b++) fan += '<span class="uno-mini" style="--r:' + Math.round((b - mid) * 9) + 'deg"></span>';
      html += '<div class="uno-seat seat-' + (seatPos[step - 1] || 't') + (isTurn ? ' turn' : '') + '">'
        + '<span class="us-av">' + unoAvatarHtml(p) + '<span class="us-cnt">' + arDigits(h.length) + '</span></span>'
        + '<span class="us-nm nm">' + esc(unoPName(p)) + '</span>'
        + '<span class="us-fan">' + fan + '</span>'
        + (h.length === 1 && !unoOver ? '<span class="us-last">آخر ورقة</span>' : '')
        + '</div>';
    }
    oppsBar.innerHTML = html;
  }

  var cb = $('unoColorBadge');
  cb.className = 'uno-color-pill ' + unoActiveColor;
  cb.textContent = UNO_COLOR_AR[unoActiveColor] || unoActiveColor;

  /* Discard pile: the top card with the two before it peeking underneath */
  var dl = unoDiscard.length;
  var landed = !newMatch && dl > unoFxDiscLen && dl > 0;
  var pileHtml = '';
  for(var di = Math.max(0, dl - 3); di < dl; di++){
    var dc = unoDiscard[di];
    var isTop = (di === dl - 1);
    var rot = ((di * 37) % 24) - 12;
    pileHtml += '<div class="' + unoCardClass(dc, isTop ? unoActiveColor : '') + (isTop ? '' : ' under') + (isTop && landed && !rocket ? ' land' : '')
      + '" style="--r:' + rot + 'deg">' + unoCardInner(dc) + '</div>';
  }
  $('unoTopCardWrap').innerHTML = pileHtml;
  var burstEl = $('unoBurst');
  if(burstEl && landed && !rocket){
    var tv = String(unoDiscard[dl - 1].val);
    if(tv === '+2' || tv === '+4' || tv === '⊘' || tv === '⇄'){
      burstEl.innerHTML = '<div class="uno-burst">' + esc(tv) + '</div>';
      if(unoBurstTimer) clearTimeout(unoBurstTimer);
      unoBurstTimer = setTimeout(function(){ unoBurstTimer = null; if($('unoBurst')) $('unoBurst').innerHTML = ''; }, 950);
    }
  }

  $('unoColorPicker').classList.toggle('hidden', unoPendingWildCardIdx < 0);

  var isMyTurn = (!unoOver && unoDiscard.length > 0 && unoTurn === unoMyIdx && unoPendingWildCardIdx < 0);
  var drawBtn = $('unoDrawBtn');
  drawBtn.disabled = !isMyTurn;
  drawBtn.classList.toggle('go', isMyTurn && !myHand.some(isUnoCardPlayable));

  var st = $('unoStatus');
  if(unoOver && unoDiscard.length > 0){
    var winIdx = unoHands.findIndex(function(h){ return h && h.length === 0; });
    if(winIdx === unoMyIdx) st.textContent = 'مبروك! أنهيت أوراقك وفزت في أونو 🎉';
    else if(winIdx >= 0) st.textContent = 'فاز ' + (unoPlayers[winIdx] ? unoPName(unoPlayers[winIdx]) : 'الخصم') + ' في أونو!';
  }else if(unoPendingWildCardIdx >= 0){
    st.textContent = 'اختر اللون الجديد';
  }else if(unoDiscard.length > 0){
    var curP = unoPlayers[unoTurn];
    st.textContent = isMyTurn ? 'دورك — العب ورقة أو اسحب' : ('دور ' + (curP ? unoPName(curP) : 'الخصم') + '…');
  }
  st.classList.toggle('mine', isMyTurn || (unoOver && unoHands[unoMyIdx] && unoHands[unoMyIdx].length === 0 && unoDiscard.length > 0));

  /* A clear winner banner in the middle of the table, so no one restarts before both players see the result */
  var banner = $('unoWinBanner');
  if(banner){
    if(unoOver && unoDiscard.length > 0){
      var wIdx = unoHands.findIndex(function(h){ return h && h.length === 0; });
      var iWon = (wIdx === unoMyIdx);
      var emoji = iWon ? '🎉' : '🃏';
      var ttl = iWon ? 'فزت!' : 'انتهت اللعبة';
      var sub = iWon
        ? 'أنهيتَ كل أوراقك وفزتَ في أونو'
        : (wIdx >= 0 ? ('فاز ' + (unoPlayers[wIdx] ? unoPName(unoPlayers[wIdx]) : 'الخصم') + ' في أونو') : 'انتهت اللعبة');
      banner.className = 'uno-win-banner' + (iWon ? ' win' : '');
      banner.innerHTML = '<div class="uwb-emoji">' + emoji + '</div>'
        + '<div class="uwb-ttl">' + esc(ttl) + '</div>'
        + '<div class="uwb-sub">' + esc(sub) + '</div>';
    }else{
      banner.className = 'uno-win-banner hidden';
      banner.innerHTML = '';
    }
  }

  /* Last moves, newest at the bottom */
  var logEl = $('unoLog');
  if(logEl){
    var myCode = (typeof me !== 'undefined' && me) ? me.code : '';
    logEl.innerHTML = unoLog.slice(-3).map(function(e){
      if(!e) return '';
      var col = UNO_COLORS.indexOf(e.k) >= 0 ? e.k : '';
      var chip = (e.a === 'p' && e.v) ? '<span class="ul-chip ' + (col || 'red') + '">' + esc(String(e.v).slice(0, 4)) + '</span>' : '';
      var mine = !!(myCode && e.c && e.c === myCode);
      var txt = mine
        ? '<span>' + (e.a === 'p' ? 'أنت لعبت' : 'أنت سحبت ورقة') + '</span>'
        : '<span class="ul-nm nm">' + esc(String(unoPName({ code: e.c, name: e.n || 'لاعب' })).slice(0, 40)) + '</span><span>' + (e.a === 'p' ? 'لعب الورقة' : 'سحب ورقة') + '</span>';
      return '<div class="ul-row">' + txt + chip + '</div>';
    }).join('');
  }

  /* Your hand as a fan; new cards slide in from the pile */
  var hm = myHand.length, hmid = (hm - 1) / 2;
  var stepDeg = Math.min(5, 44 / Math.max(1, hm));
  var sign = (document.documentElement.getAttribute('dir') === 'rtl') ? -1 : 1;
  var ov = hm <= 4 ? '4px' : (hm <= 6 ? '-14px' : (hm <= 9 ? '-26px' : '-34px'));
  var freshFrom = newMatch ? 0 : (hm > unoFxHandLen ? unoFxHandLen : hm);
  var handEl = $('unoHand');
  handEl.classList.toggle('mine', isMyTurn);
  handEl.classList.toggle('wait', !isMyTurn);
  handEl.style.setProperty('--ov', ov);
  handEl.innerHTML = myHand.map(function(card, idx){
    var can = isMyTurn && isUnoCardPlayable(card);
    var off = idx - hmid;
    var r = Math.round(sign * off * stepDeg * 10) / 10;
    var y = Math.min(16, Math.round(Math.pow(Math.abs(off), 1.6) * 1.3));
    var fresh = (!rocket && idx >= freshFrom && unoDiscard.length > 0);
    var cls = unoCardClass(card, '') + (can ? ' playable' : ' dim') + (fresh ? ' fresh' : '');
    var sty = '--r:' + r + 'deg;--y:' + y + 'px' + (fresh ? ';--d:' + ((idx - freshFrom) * 45) + 'ms' : '');
    return '<button type="button" class="' + cls + '" style="' + sty + '" ' + (can ? '' : 'disabled') + ' onclick="onUnoCardClick(' + idx + ')">' + unoCardInner(card) + '</button>';
  }).join('');
  if($('unoMyCount')) $('unoMyCount').textContent = '🃏 ' + arDigits(hm);

  if(unoDiscard.length > 0){
    unoFxNonce = unoMatchNonce;
    unoFxDiscLen = dl;
    unoFxHandLen = hm;
  }
  gameBarSync('uno');
}

function onUnoCardClick(idx){
  var now = Date.now();
  if(now - unoLastActAt < 180) return;
  if(unoOver || unoTurn !== unoMyIdx || unoPendingWildCardIdx >= 0) return;
  var card = unoHands[unoMyIdx] && unoHands[unoMyIdx][idx];
  if(!card || !isUnoCardPlayable(card)) return;
  unoLastActAt = now;
  if(card.color === 'wild'){
    unoPendingWildCardIdx = idx;
    playUnoCardSound(1);
    renderUnoUI();
    return;
  }
  unoCommitPlay(unoMyIdx, idx, card.color);
}

function unoPickWildColor(chosenColor){
  if(unoPendingWildCardIdx < 0) return;
  var idx = unoPendingWildCardIdx;
  unoPendingWildCardIdx = -1;
  unoCommitPlay(unoMyIdx, idx, chosenColor);
}

function unoCommitPlay(playerIdx, cardIdx, chosenColor){
  var hand = unoHands[playerIdx];
  if(!hand || !hand[cardIdx]) return;
  var card = hand.splice(cardIdx, 1)[0];
  unoDiscard.push(card);
  unoActiveColor = (card.color === 'wild') ? (chosenColor || 'red') : card.color;
  unoLogPush(playerIdx, 'p', card, unoActiveColor);
  var nPlayers = unoPlayers.length || 2;
  var nextIdx = unoNextPlayerIdx(playerIdx, 1);
  var sndCount = 1;
  var actorName = (playerIdx === unoMyIdx) ? 'أنت' : (unoPlayers[playerIdx] ? unoPlayers[playerIdx].name : 'اللاعب');

  if(hand.length === 1){
    toast(actorName + ': أونو! 🃏', 'ok');
  }
  if(hand.length === 0){
    unoOver = true;
    unoSeq++;
    playUnoCardSound(2);
    renderUnoUI();
    if(unoMode === 'friend') unoSendStateToFriend(2);
    if(playerIdx === unoMyIdx && unoMode === 'friend') recordStoreGameWin('uno', true, gmOpponentFrom(unoPlayers));
    return;
  }

  /* Special cards for 2, 3, or 4 players */
  if(card.val === '+2'){
    unoHands[nextIdx].push(unoDrawFromDeck(), unoDrawFromDeck());
    unoTurn = unoNextPlayerIdx(playerIdx, 2);
    sndCount = 2;
  }else if(card.val === '+4'){
    for(var k = 0; k < 4; k++) unoHands[nextIdx].push(unoDrawFromDeck());
    unoTurn = unoNextPlayerIdx(playerIdx, 2);
    sndCount = 3;
  }else if(card.val === '⊘'){
    unoTurn = unoNextPlayerIdx(playerIdx, 2);
  }else if(card.val === '⇄'){
    if(nPlayers === 2){
      unoTurn = playerIdx;
    }else{
      unoDir = -unoDir;
      unoTurn = unoNextPlayerIdx(playerIdx, 1);
    }
  }else{
    unoTurn = nextIdx;
  }

  unoSeq++;
  playUnoCardSound(sndCount);
  renderUnoUI();
  if(unoMode === 'friend') unoSendStateToFriend(sndCount);
  if(!unoOver && unoMode === 'bot' && unoPlayers[unoTurn] && unoPlayers[unoTurn].isBot){
    if(unoBotTimer) clearTimeout(unoBotTimer);
    unoBotTimer = setTimeout(function(){ unoBotTimer = null; unoBotPlayStep(unoTurn); }, unoBotThinkMs());
  }
}

function onUnoDrawClick(){
  var now = Date.now();
  if(now - unoLastActAt < 180) return;
  if(unoOver || unoTurn !== unoMyIdx || unoPendingWildCardIdx >= 0) return;
  unoLastActAt = now;
  unoHands[unoMyIdx].push(unoDrawFromDeck());
  unoLogPush(unoMyIdx, 'd');
  unoTurn = unoNextPlayerIdx(unoMyIdx, 1);
  unoSeq++;
  playUnoCardSound(1);
  renderUnoUI();
  if(unoMode === 'friend') unoSendStateToFriend(1);
  if(!unoOver && unoMode === 'bot' && unoPlayers[unoTurn] && unoPlayers[unoTurn].isBot){
    if(unoBotTimer) clearTimeout(unoBotTimer);
    unoBotTimer = setTimeout(function(){ unoBotTimer = null; unoBotPlayStep(unoTurn); }, unoBotThinkMs());
  }
}

function unoPickBestBotColor(hand){
  var counts = { red:0, blue:0, green:0, yellow:0 };
  hand.forEach(function(c){ if(counts[c.color] != null) counts[c.color]++; });
  var best = 'red', max = -1;
  UNO_COLORS.forEach(function(col){ if(counts[col] > max){ max = counts[col]; best = col; } });
  return best;
}

/* The bot pauses 3–4s before its turn, so it feels like a real player thinking */
function unoBotThinkMs(){ return 2000 + Math.floor(Math.random() * 1000); }

function unoBotPlayStep(botIdx){
  if(unoOver || unoMode !== 'bot' || unoTurn !== botIdx) return;
  var hand = unoHands[botIdx] || [];
  var playable = [];
  for(var i = 0; i < hand.length; i++){
    if(isUnoCardPlayable(hand[i])) playable.push(i);
  }
  if(!playable.length){
    hand.push(unoDrawFromDeck());
    unoLogPush(botIdx, 'd');
    unoTurn = unoNextPlayerIdx(botIdx, 1);
    playUnoCardSound(1);
    renderUnoUI();
    if(!unoOver && unoPlayers[unoTurn] && unoPlayers[unoTurn].isBot){
      if(unoBotTimer) clearTimeout(unoBotTimer);
      unoBotTimer = setTimeout(function(){ unoBotTimer = null; unoBotPlayStep(unoTurn); }, unoBotThinkMs());
    }
    return;
  }
  var pickIdx = playable[0];
  if(unoBotLevel === 'easy'){
    pickIdx = playable[Math.floor(Math.random() * playable.length)];
  }else{
    var nextP = unoNextPlayerIdx(botIdx, 1);
    var nextFew = (unoHands[nextP] && unoHands[nextP].length <= 3);
    var scored = playable.map(function(idx){
      var c = hand[idx], sc = 1;
      if(c.val === '+4') sc = (unoBotLevel === 'hard' && nextFew) ? 10 : 4;
      else if(c.val === '+2') sc = 8;
      else if(c.val === '⊘' || c.val === '⇄') sc = 7;
      else if(c.color !== 'wild') sc = 5;
      else sc = 2;
      return { idx: idx, sc: sc };
    });
    scored.sort(function(a,b){ return b.sc - a.sc; });
    pickIdx = scored[0].idx;
  }
  var chosenColor = (unoBotLevel === 'easy')
    ? UNO_COLORS[Math.floor(Math.random()*4)]
    : unoPickBestBotColor(hand);
  unoCommitPlay(botIdx, pickIdx, chosenColor);
}

function restartUnoGame(){
  initNewUnoMatch();
  playUnoCardSound(2);
  renderUnoUI();
  if(unoMode === 'friend') unoSendStateToFriend(2);
}

function unoHandleRemotePlayerLeft(leftCode, leftName){
  if(unoOver || unoMode !== 'friend') return;
  var who = leftName || 'الخصم';
  if(leftCode){
    var idx = unoPlayers.findIndex(function(p){ return p && p.code === leftCode; });
    if(idx >= 0 && unoPlayers.length > 2){
      var remCards = unoHands[idx] || [];
      while(remCards.length) unoDeck.unshift(remCards.pop());
      unoPlayers.splice(idx, 1);
      unoHands.splice(idx, 1);
      var myC = me ? me.code : '';
      var newMy = unoPlayers.findIndex(function(p){ return p && p.code === myC; });
      if(newMy >= 0) unoMyIdx = newMy;
      if(unoTurn >= unoPlayers.length) unoTurn = 0;
      unoPendingWildCardIdx = -1;
      unoSeq++;
      renderUnoUI();
      if($('unoStatus')) $('unoStatus').textContent = 'غادر ' + who + ' — تستمر اللعبة بين الباقين';
      toast('غادر ' + who + ' أونو.', 'err');
      if(unoMyIdx === 0) unoSendStateToFriend(1);
      return;
    }
  }
  unoOver = true;
  gameOtherLeft('uno');
  unoPendingWildCardIdx = -1;
  renderUnoUI();
  if($('unoStatus')) $('unoStatus').textContent = 'غادر ' + who + ' — مبروك! فزت بالانسحاب 🎉';
  if(typeof recordStoreGameWin === 'function' && unoMode === 'friend') recordStoreGameWin('uno', true, gmOpponentFrom(unoPlayers));
}

function exitUnoGame(){
  if(unoMode === 'friend' && unoSessionId){
    var pkt = { type: 'uno_exit', sessionId: unoSessionId, fromCode: me ? me.code : '', fromName: me ? (me.name || me.user) : '' };
    if(unoCh && unoChReady){ try{ unoCh.send({ type: 'broadcast', event: 'uno_pkt', payload: pkt }); }catch(e){} }
    unoPlayers.forEach(function(p){ if(p && p.code && (!me || p.code !== me.code)) sendOneOffSig(p.code, pkt); });
  }
  cleanupUnoChannel();
  unoOver = true;
  hideModal('unoPlayModal');
}

/* =========================================================
   GAME 4: الشطرنج (Chess) — Full Rules, 3 Bot Levels,
   Multiplayer Sync & Wooden / Knight Clip-Clop Sounds
   ========================================================= */
/* Clean Staunton-style SVG chess pieces — NO crosses on King or Bishop */
function chPieceSvg(pc, cls){
  if(!pc) return '';
  var isW = (pc === pc.toUpperCase());
  var pt = pc.toLowerCase();
  var fill = isW ? '#ffffff' : '#1b222c';
  var stroke = isW ? '#1b222c' : '#10141b';
  var detail = isW ? '#1b222c' : '#e6ebf2';
  var cAttr = cls || 'ch-pc-svg';
  var inner = '';

  if(pt === 'k'){
    /* King: Royal crown with a smooth round jewel on top (no cross!) */
    inner = ''
      + '<circle cx="22.5" cy="7.5" r="3" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.8"/>'
      + '<path d="M12.5 29 C9 23 7.5 16.5 11.5 13.5 C15 11 19 13.5 22.5 17 C26 13.5 30 11 33.5 13.5 C37.5 16.5 36 23 32.5 29 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<path d="M17 15.5 C18.5 11.5 26.5 11.5 28 15.5" fill="none" stroke="' + stroke + '" stroke-width="1.9" stroke-linecap="round"/>'
      + '<path d="M11.5 31.5 C15 29 30 29 33.5 31.5 L34.5 36.5 C29 38.5 16 38.5 10.5 36.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<path d="M12.5 33.5 C16.5 31.5 28.5 31.5 32.5 33.5" fill="none" stroke="' + detail + '" stroke-width="1.5" stroke-linecap="round"/>'
      + '<path d="M14 27.5 C18 25.5 27 25.5 31 27.5" fill="none" stroke="' + detail + '" stroke-width="1.5" stroke-linecap="round"/>';
  }else if(pt === 'q'){
    /* Queen: 5-point coronet crown with pearls */
    inner = ''
      + '<circle cx="7" cy="13" r="2.2" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>'
      + '<circle cx="14.5" cy="9.5" r="2.2" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>'
      + '<circle cx="22.5" cy="8" r="2.3" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>'
      + '<circle cx="30.5" cy="9.5" r="2.2" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>'
      + '<circle cx="38" cy="13" r="2.2" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>'
      + '<path d="M9 28 L7.5 15.5 L15.5 22 L15 12 L22.5 21 L30 12 L29.5 22 L37.5 15.5 L36 28 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<path d="M10 29.5 C15 27.5 30 27.5 35 29.5 L35.5 36.5 C29.5 38.5 15.5 38.5 9.5 36.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<path d="M12 33 C17 31 28 31 33 33" fill="none" stroke="' + detail + '" stroke-width="1.5" stroke-linecap="round"/>';
  }else if(pt === 'r'){
    /* Rook: Classic castle tower */
    inner = ''
      + '<path d="M11 10 H15.5 V14 H20 V10 H25 V14 H29.5 V10 H34 V17.5 L30.5 20.5 V30 L34.5 33.5 V37.5 H10.5 V33.5 L14.5 30 V20.5 L11 17.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<line x1="14.5" y1="20.5" x2="30.5" y2="20.5" stroke="' + detail + '" stroke-width="1.5"/>'
      + '<line x1="14.5" y1="30" x2="30.5" y2="30" stroke="' + detail + '" stroke-width="1.5"/>'
      + '<line x1="11.5" y1="34" x2="33.5" y2="34" stroke="' + detail + '" stroke-width="1.4"/>';
  }else if(pt === 'b'){
    /* Bishop: Smooth pointed dome with small orb and diagonal notch (NO cross!) */
    inner = ''
      + '<circle cx="22.5" cy="8" r="2.6" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.8"/>'
      + '<path d="M15 29.5 C12.5 23.5 15 14.5 22.5 11 C30 14.5 32.5 23.5 30 29.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<path d="M25.5 15.5 L20.5 21.5" fill="none" stroke="' + detail + '" stroke-width="2" stroke-linecap="round"/>'
      + '<path d="M13 31.5 C16.5 29.5 28.5 29.5 32 31.5 L34.5 37.5 C28.5 35.5 16.5 35.5 10.5 37.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<path d="M15.5 29.5 H29.5" stroke="' + detail + '" stroke-width="1.5" stroke-linecap="round"/>';
  }else if(pt === 'n'){
    /* Knight: Sculpted horse head */
    inner = ''
      + '<path d="M14 37.5 H33.5 C34.5 28.5 33 17.5 26 12.5 L24 8.5 L20.5 11.5 C16.5 12 13 15.5 10.5 21 C9.8 22.8 11.5 24.8 13.5 24.2 L18.5 22 C18.5 25.5 14.5 28.5 14 37.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<circle cx="17.2" cy="16.5" r="1.4" fill="' + detail + '"/>'
      + '<path d="M26 14.5 C29.5 18 30.5 25.5 29.5 34.5" fill="none" stroke="' + detail + '" stroke-width="1.5" stroke-linecap="round"/>';
  }else if(pt === 'p'){
    /* Pawn: Classic clean silhouette */
    inner = ''
      + '<circle cx="22.5" cy="12.5" r="5" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9"/>'
      + '<path d="M17.5 19.5 H27.5 C27.5 23 29.5 26.5 31.5 30 H13.5 C15.5 26.5 17.5 23 17.5 19.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<path d="M11.5 31.5 H33.5 L34.5 37.5 H10.5 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<line x1="16" y1="19.5" x2="29" y2="19.5" stroke="' + detail + '" stroke-width="1.6" stroke-linecap="round"/>';
  }
  return '<svg class="' + cAttr + '" viewBox="0 0 45 45" aria-hidden="true" focusable="false">' + inner + '</svg>';
}

var CH_VALS = { p:100, n:320, b:330, r:500, q:900, k:20000 };

var CH_TIME_CONTROLS = [
  { id: 'none', sec: 0,   inc: 0, label: 'بلا وقت' },
  { id: '1+0',  sec: 60,  inc: 0, label: 'دقيقة' },
  { id: '3+0',  sec: 180, inc: 0, label: '٣ دقائق' },
  { id: '3+2',  sec: 180, inc: 2, label: '٣+٢' },
  { id: '5+0',  sec: 300, inc: 0, label: '٥ دقائق' },
  { id: '10+0', sec: 600, inc: 0, label: '١٠ دقائق' }
];
var chMode = 'bot', chBotLevel = 'easy', chFriendCode = null, chSessionId = null, chMyColor = 'w';
var chBoard = [], chTurn = 'w', chOver = false, chSel = null, chLegalForSel = [];
var chCastle = { wK:true, wQ:true, bK:true, bQ:true }, chEp = null;
var chLastMove = null, chCapByW = [], chCapByB = [];
var chSeq = 0, chMatchNonce = '', chCh = null, chChReady = false, chSyncTimer = null, chBotTimer = null;
var chTimeKey = 'none', chTimeCfg = { sec: 0, inc: 0 };
var chClockBank = { w: 0, b: 0 }, chClockStarted = false, chClockPaused = false, chClockRunAt = 0, chClockInt = null;
var chBotDeferred = false, chWinRecordedNonce = '';
var chClockDomCache = { topTxt: '', botTxt: '', topLow: null, botLow: null, topAria: '', botAria: '' };

function chTimeById(id){
  for(var i = 0; i < CH_TIME_CONTROLS.length; i++){
    if(CH_TIME_CONTROLS[i].id === id) return CH_TIME_CONTROLS[i];
  }
  return CH_TIME_CONTROLS[0];
}
function chSelectedClockCfg(){
  var t = chTimeById(chTimeKey);
  return { sec: t.sec, inc: t.inc };
}
function chSanitizeClockCfg(cfg){
  if(!cfg || typeof cfg !== 'object') return { sec: 0, inc: 0 };
  var sec = Number(cfg.sec), inc = Number(cfg.inc);
  if(!isFinite(sec) || sec <= 0) return { sec: 0, inc: 0 };
  sec = Math.max(10, Math.min(3600, Math.round(sec)));
  inc = (isFinite(inc) && inc > 0) ? Math.min(60, Math.round(inc)) : 0;
  return { sec: sec, inc: inc };
}
function chClockCfgLabel(cfg){
  var c = chSanitizeClockCfg(cfg);
  for(var i = 0; i < CH_TIME_CONTROLS.length; i++){
    if(CH_TIME_CONTROLS[i].sec === c.sec && CH_TIME_CONTROLS[i].inc === c.inc) return CH_TIME_CONTROLS[i].label;
  }
  var mins = Math.max(1, Math.round(c.sec / 60));
  return c.inc ? (arDigits(mins) + '+' + arDigits(c.inc)) : (arDigits(mins) + ' دقائق');
}
function setChessTimeKey(id){
  chTimeKey = chTimeById(id).id;
  document.querySelectorAll('#gmChessTimeBot button[data-tc], #gmChessTimeFriends button[data-tc]').forEach(function(b){
    b.setAttribute('aria-pressed', b.getAttribute('data-tc') === chTimeKey ? 'true' : 'false');
  });
}
function chHasClock(){
  return !!(chTimeCfg && chTimeCfg.sec > 0);
}
function chStopClockTimer(){
  if(chClockInt){ clearInterval(chClockInt); chClockInt = null; }
}
function chEnsureClockTimer(){
  if(chHasClock() && chClockStarted && !chClockPaused && !chOver && !chClockInt){
    chClockInt = setInterval(chClockTick, 100);
  }
}
function chClockLeft(col, now){
  if(!chHasClock()) return 0;
  var base = Math.max(0, Number(chClockBank[col] || 0));
  if(chClockStarted && !chClockPaused && !chOver && chTurn === col && chClockRunAt > 0){
    var ts = (now != null) ? now : Date.now();
    return Math.max(0, base - Math.max(0, ts - chClockRunAt));
  }
  return base;
}
function chFormatClock(ms){
  ms = Math.max(0, ms);
  if(ms < 10000){
    var t = (ms <= 0) ? 0 : Math.max(1, Math.floor(ms / 100));
    var s = Math.floor(t / 10), d = t % 10;
    var raw = '0:0' + s + '.' + d;
    return (typeof UI_LANG !== 'undefined' && UI_LANG === 'ar') ? arDigits(raw).replace('.', '٫') : raw;
  }
  var tot = Math.floor(ms / 1000), m = Math.floor(tot / 60), s2 = tot % 60;
  return arDigits(m + ':' + (s2 < 10 ? '0' : '') + s2);
}
function chFormatClockAria(ms){
  var tot = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(tot / 60), s = tot % 60;
  return arDigits(m + ':' + (s < 10 ? '0' : '') + s);
}
function chHasMatingMaterial(b, col){
  var minors = 0;
  for(var r = 0; r < 8; r++){
    for(var c = 0; c < 8; c++){
      var pc = b[r][c];
      if(!pc || chColorOf(pc) !== col) continue;
      var pt = pc.toLowerCase();
      if(pt === 'p' || pt === 'r' || pt === 'q') return true;
      if(pt === 'b' || pt === 'n'){
        minors++;
        if(minors >= 2) return true;
      }
    }
  }
  return false;
}
function chSendPkt(pkt){
  if(chCh && chChReady){
    try{ chCh.send({ type: 'broadcast', event: 'ch_pkt', payload: pkt }); }catch(e){}
  }else if(chFriendCode){
    sendOneOffSig(chFriendCode, pkt);
  }
}
function chFinishOnTime(flaggedCol){
  if(chOver || !chHasClock()) return;
  if(chBotTimer){ clearTimeout(chBotTimer); chBotTimer = null; }
  chBotDeferred = false;
  var now = Date.now(), otherCol = (flaggedCol === 'w') ? 'b' : 'w';
  chClockBank[flaggedCol] = 0;
  chClockBank[otherCol] = chClockLeft(otherCol, now);
  chClockRunAt = 0;
  chOver = true;
  chSel = null;
  chLegalForSel = [];
  chStopClockTimer();
  var canMate = chHasMatingMaterial(chBoard, otherCol);
  var mineFlagged = (flaggedCol === chMyColor);
  var stEl = $('chStatus');
  if(!canMate){
    if(stEl) stEl.textContent = mineFlagged ? 'انتهى وقتك — تعادل (لا تكفي القطع للإماتة)' : 'انتهى وقت الخصم — تعادل (لا تكفي القطع للإماتة)';
  }else if(mineFlagged){
    if(stEl) stEl.textContent = (chMode === 'bot') ? 'انتهى وقتك — فاز الروبوت' : 'انتهى وقتك — فاز الخصم';
    if(typeof tone === 'function' && soundOn()) tone(330, 0, 0.22, 0.12);
  }else{
    if(stEl) stEl.textContent = 'انتهى وقت الخصم — مبروك فزت 🎉';
    if(typeof tone === 'function' && soundOn()) tone(880, 0, 0.22, 0.12);
    if(chMode === 'friend' && chWinRecordedNonce !== chMatchNonce){
      chWinRecordedNonce = chMatchNonce;
      recordStoreGameWin('chess', true, chFriendCode);
    }
  }
  renderChessUI();
}
function chClockTick(){
  if(!chHasClock() || chOver || !chClockStarted || chClockPaused){
    chStopClockTimer();
    return;
  }
  var now = Date.now(), rem = chClockLeft(chTurn, now);
  renderChessClockDOM(now);
  if(rem <= 0){
    if(chMode === 'friend' && chSessionId){
      chSendPkt({ type: 'chess_flag', sessionId: chSessionId, nonce: chMatchNonce, flagged: chTurn });
    }
    chFinishOnTime(chTurn);
  }
}
function chHandleRemoteFlag(d){
  if(chMode !== 'friend' || !chHasClock() || chOver || !d || d.sessionId !== chSessionId) return;
  if(d.nonce && chMatchNonce && d.nonce !== chMatchNonce) return;
  var oppCol = (chMyColor === 'w') ? 'b' : 'w';
  if(d.flagged === oppCol){
    chFinishOnTime(oppCol);
    return;
  }
  var now = Date.now(), myRem = chClockLeft(chMyColor, now);
  if(myRem < 3000){
    chFinishOnTime(chMyColor);
  }else{
    if(typeof toast === 'function') toast('تأخّر الاتصال', 'err');
    if($('chStatus')) $('chStatus').textContent = 'تأخّر الاتصال';
    chClockBank[chMyColor] = myRem;
    chClockBank[oppCol] = chClockLeft(oppCol, now);
    if(chClockStarted && !chClockPaused) chClockRunAt = now;
    chSeq++;
    chSendStateToFriend(null, false, chInCheck(chBoard, chTurn), true);
  }
}
function renderChessClockDOM(now){
  if(!chHasClock()) return;
  now = (now != null) ? now : Date.now();
  var oppCol = (chMyColor === 'w') ? 'b' : 'w';
  var slots = [
    { col: oppCol, seat: 'chSeatTop', clk: 'chClockTop', ic: 'chClockTopIc', txt: 'chClockTopTxt', k: 'top', isTop: true },
    { col: chMyColor, seat: 'chSeatBot', clk: 'chClockBot', ic: 'chClockBotIc', txt: 'chClockBotTxt', k: 'bot', isTop: false }
  ];
  for(var i = 0; i < slots.length; i++){
    var sl = slots[i];
    var seatEl = $(sl.seat), clkEl = $(sl.clk), icEl = $(sl.ic), txtEl = $(sl.txt);
    if(!seatEl || !clkEl || !icEl || !txtEl) continue;
    var ms = chClockLeft(sl.col, now);
    var running = !!(chClockStarted && !chClockPaused && !chOver && chTurn === sl.col);
    var low = (ms < 20000);
    seatEl.classList.toggle('active', running);
    seatEl.classList.toggle('low', low);
    clkEl.classList.toggle('on', running);
    clkEl.classList.toggle('low', low);
    var fmt = chFormatClock(ms);
    if(chClockDomCache[sl.k + 'Txt'] !== fmt){
      chClockDomCache[sl.k + 'Txt'] = fmt;
      txtEl.textContent = fmt;
    }
    if(chClockDomCache[sl.k + 'Low'] !== low){
      chClockDomCache[sl.k + 'Low'] = low;
      icEl.innerHTML = ic(low ? 'timer' : 'clock');
    }
    var ariaTime = chFormatClockAria(ms);
    var ariaKey = (running ? '1' : '0') + '|' + ariaTime;
    if(chClockDomCache[sl.k + 'Aria'] !== ariaKey){
      chClockDomCache[sl.k + 'Aria'] = ariaKey;
      var rawAria = (sl.isTop ? (running ? 'ساعة الخصم (تعمل): ' : 'ساعة الخصم: ') : (running ? 'ساعتك (تعمل): ' : 'ساعتك: ')) + ariaTime;
      clkEl.setAttribute('aria-label', appWords(rawAria));
    }
  }
}

document.addEventListener('visibilitychange', function(){
  if(!chHasClock() || chOver || !chClockStarted) return;
  if(chMode === 'bot'){
    if(document.hidden){
      if(!chClockPaused){
        var now = Date.now();
        chClockBank.w = chClockLeft('w', now);
        chClockBank.b = chClockLeft('b', now);
        chClockRunAt = 0;
        chClockPaused = true;
        chStopClockTimer();
        if(chBotTimer){ clearTimeout(chBotTimer); chBotTimer = null; chBotDeferred = true; }
      }
    }else if(chClockPaused){
      chClockPaused = false;
      chClockRunAt = Date.now();
      chEnsureClockTimer();
      renderChessClockDOM(chClockRunAt);
      if(chBotDeferred && chTurn === 'b'){
        chBotDeferred = false;
        if(chBotTimer) clearTimeout(chBotTimer);
        var delay = chBotLevel === 'hard'
          ? Math.min(250, Math.max(30, Math.floor(chClockLeft('b', chClockRunAt) / 20)))
          : Math.min(600, Math.max(60, Math.floor(chClockLeft('b', chClockRunAt) / 10)));
        chBotTimer = setTimeout(function(){ chBotTimer = null; chBotPlayStep(); }, delay);
      }
    }
  }else if(chMode === 'friend' && !document.hidden){
    chClockTick();
  }
});

function cleanupChessChannel(){
  if(chSyncTimer){ clearTimeout(chSyncTimer); chSyncTimer = null; }
  if(chBotTimer){ clearTimeout(chBotTimer); chBotTimer = null; }
  chStopClockTimer();
  chClockRunAt = 0;
  chClockPaused = false;
  chBotDeferred = false;
  chChReady = false;
  if(chCh && typeof db !== 'undefined' && db){
    try{ db.removeChannel(chCh); }catch(e){}
  }
  chCh = null;
}

function setupChessRealtimeChannel(sessId, isHost){
  cleanupChessChannel();
  if(!sessId || typeof db === 'undefined' || !db) return;
  chCh = db.channel('game_chess_' + sessId, { config: { broadcast: { self: false } } });
  chCh
    .on('broadcast', { event: 'ch_pkt' }, function(p){
      var d = p && p.payload;
      if(!d || d.sessionId !== chSessionId) return;
      if(d.type === 'chess_sync'){
        chApplyRemoteState(d.state);
      }else if(d.type === 'chess_ready' && chMyColor === 'w'){
        chSendStateToFriend();
      }else if(d.type === 'chess_flag'){
        chHandleRemoteFlag(d);
      }else if(d.type === 'chess_exit'){
        chOver = true;
        chStopClockTimer();
        chClockRunAt = 0;
        renderChessClockDOM();
        if($('chStatus')) $('chStatus').textContent = 'غادر الطرف الآخر اللعبة.';
        gameOtherLeft('ch');
      }
    })
    .subscribe(function(st){
      if(st === 'SUBSCRIBED'){
        chChReady = true;
        if(isHost){
          chSendStateToFriend();
        }else{
          try{ chCh.send({ type: 'broadcast', event: 'ch_pkt', payload: { type: 'chess_ready', sessionId: chSessionId } }); }catch(e){}
          if(chFriendCode) sendOneOffSig(chFriendCode, { type: 'chess_ready', sessionId: chSessionId });
        }
      }
    });
}

function chColorOf(pc){
  if(!pc) return '';
  return pc === pc.toUpperCase() ? 'w' : 'b';
}
function chCloneBoard(b){
  return b.map(function(row){ return row.slice(); });
}
function chResetStateOnly(){
  if(chBotTimer){ clearTimeout(chBotTimer); chBotTimer = null; }
  chStopClockTimer();
  chBoard = [
    ['r','n','b','q','k','b','n','r'],
    ['p','p','p','p','p','p','p','p'],
    ['','','','','','','',''],
    ['','','','','','','',''],
    ['','','','','','','',''],
    ['','','','','','','',''],
    ['P','P','P','P','P','P','P','P'],
    ['R','N','B','Q','K','B','N','R']
  ];
  chTurn = 'w';
  chOver = false;
  chSel = null;
  chLegalForSel = [];
  chCastle = { wK:true, wQ:true, bK:true, bQ:true };
  chEp = null;
  chLastMove = null;
  chCapByW = [];
  chCapByB = [];
  chSeq = 1;
  chMatchNonce = 'ch_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
  var initMs = chHasClock() ? chTimeCfg.sec * 1000 : 0;
  chClockBank = { w: initMs, b: initMs };
  chClockStarted = false;
  chClockPaused = false;
  chClockRunAt = 0;
  chBotDeferred = false;
  chWinRecordedNonce = '';
  chClockDomCache = { topTxt: '', botTxt: '', topLow: null, botLow: null, topAria: '', botAria: '' };
}

function chInBounds(r, c){ return r >= 0 && r < 8 && c >= 0 && c < 8; }

function chFindKing(b, col){
  var k = col === 'w' ? 'K' : 'k';
  for(var r = 0; r < 8; r++) for(var c = 0; c < 8; c++) if(b[r][c] === k) return { r:r, c:c };
  return null;
}

function chIsSquareAttacked(b, tr, tc, byColor){
  /* Pawns */
  var pDir = (byColor === 'w') ? 1 : -1;
  var pawnPc = (byColor === 'w') ? 'P' : 'p';
  if(chInBounds(tr + pDir, tc - 1) && b[tr + pDir][tc - 1] === pawnPc) return true;
  if(chInBounds(tr + pDir, tc + 1) && b[tr + pDir][tc + 1] === pawnPc) return true;

  /* Knights */
  var knPc = (byColor === 'w') ? 'N' : 'n';
  var knD = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for(var i = 0; i < 8; i++){
    var nr = tr + knD[i][0], nc = tc + knD[i][1];
    if(chInBounds(nr, nc) && b[nr][nc] === knPc) return true;
  }

  /* King */
  var kgPc = (byColor === 'w') ? 'K' : 'k';
  for(var dr = -1; dr <= 1; dr++) for(var dc = -1; dc <= 1; dc++){
    if(!dr && !dc) continue;
    if(chInBounds(tr + dr, tc + dc) && b[tr + dr][tc + dc] === kgPc) return true;
  }

  /* Rook / Queen (orthogonal) */
  var rPc = (byColor === 'w') ? 'R' : 'r';
  var qPc = (byColor === 'w') ? 'Q' : 'q';
  var ortho = [[-1,0],[1,0],[0,-1],[0,1]];
  for(var o = 0; o < 4; o++){
    var rr = tr + ortho[o][0], cc = tc + ortho[o][1];
    while(chInBounds(rr, cc)){
      var p = b[rr][cc];
      if(p){ if(p === rPc || p === qPc) return true; break; }
      rr += ortho[o][0]; cc += ortho[o][1];
    }
  }

  /* Bishop / Queen (diagonal) */
  var bPc = (byColor === 'w') ? 'B' : 'b';
  var diag = [[-1,-1],[-1,1],[1,-1],[1,1]];
  for(var d = 0; d < 4; d++){
    var drr = tr + diag[d][0], dcc = tc + diag[d][1];
    while(chInBounds(drr, dcc)){
      var p2 = b[drr][dcc];
      if(p2){ if(p2 === bPc || p2 === qPc) return true; break; }
      drr += diag[d][0]; dcc += diag[d][1];
    }
  }
  return false;
}

function chInCheck(b, col){
  var k = chFindKing(b, col);
  if(!k) return false;
  return chIsSquareAttacked(b, k.r, k.c, col === 'w' ? 'b' : 'w');
}

function chApplyMoveOnBoard(b, mv, castleObj){
  var nb = chCloneBoard(b);
  var nc = { wK:castleObj.wK, wQ:castleObj.wQ, bK:castleObj.bK, bQ:castleObj.bQ };
  var pc = nb[mv.fr][mv.fc];
  var col = chColorOf(pc);
  var captured = nb[mv.tr][mv.tc] || '';
  nb[mv.fr][mv.fc] = '';
  var newEp = null;

  if(mv.ep){
    captured = nb[mv.fr][mv.tc] || '';
    nb[mv.fr][mv.tc] = '';
  }
  if(mv.castle === 'K'){
    nb[mv.tr][5] = nb[mv.tr][7]; nb[mv.tr][7] = '';
  }else if(mv.castle === 'Q'){
    nb[mv.tr][3] = nb[mv.tr][0]; nb[mv.tr][0] = '';
  }

  var placed = pc;
  if(pc.toLowerCase() === 'p' && (mv.tr === 0 || mv.tr === 7)){
    placed = (col === 'w') ? 'Q' : 'q';
  }
  nb[mv.tr][mv.tc] = placed;

  if(pc.toLowerCase() === 'p' && Math.abs(mv.tr - mv.fr) === 2){
    newEp = { r: (mv.tr + mv.fr) / 2, c: mv.fc };
  }

  if(pc === 'K'){ nc.wK = false; nc.wQ = false; }
  if(pc === 'k'){ nc.bK = false; nc.bQ = false; }
  if((mv.fr === 7 && mv.fc === 0) || (mv.tr === 7 && mv.tc === 0)) nc.wQ = false;
  if((mv.fr === 7 && mv.fc === 7) || (mv.tr === 7 && mv.tc === 7)) nc.wK = false;
  if((mv.fr === 0 && mv.fc === 0) || (mv.tr === 0 && mv.tc === 0)) nc.bQ = false;
  if((mv.fr === 0 && mv.fc === 7) || (mv.tr === 0 && mv.tc === 7)) nc.bK = false;

  return { board: nb, castle: nc, ep: newEp, captured: captured, piece: pc };
}

function chGenPseudoMoves(b, r, c, castleObj, epObj){
  var pc = b[r][c]; if(!pc) return [];
  var col = chColorOf(pc), opp = col === 'w' ? 'b' : 'w', pt = pc.toLowerCase();
  var out = [];

  if(pt === 'p'){
    var dir = col === 'w' ? -1 : 1, startRow = col === 'w' ? 6 : 1;
    if(chInBounds(r + dir, c) && !b[r + dir][c]){
      out.push({ fr:r, fc:c, tr:r+dir, tc:c });
      if(r === startRow && !b[r + dir*2][c]) out.push({ fr:r, fc:c, tr:r+dir*2, tc:c });
    }
    [-1, 1].forEach(function(dc){
      var nr = r + dir, nc = c + dc;
      if(!chInBounds(nr, nc)) return;
      if(b[nr][nc] && chColorOf(b[nr][nc]) === opp) out.push({ fr:r, fc:c, tr:nr, tc:nc });
      else if(epObj && epObj.r === nr && epObj.c === nc) out.push({ fr:r, fc:c, tr:nr, tc:nc, ep:true });
    });
  }else if(pt === 'n'){
    [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(function(d){
      var nr = r + d[0], nc = c + d[1];
      if(chInBounds(nr, nc) && chColorOf(b[nr][nc]) !== col) out.push({ fr:r, fc:c, tr:nr, tc:nc });
    });
  }else if(pt === 'k'){
    for(var dr = -1; dr <= 1; dr++) for(var dc = -1; dc <= 1; dc++){
      if(!dr && !dc) continue;
      var nr = r + dr, nc = c + dc;
      if(chInBounds(nr, nc) && chColorOf(b[nr][nc]) !== col) out.push({ fr:r, fc:c, tr:nr, tc:nc });
    }
    var homeR = col === 'w' ? 7 : 0;
    if(r === homeR && c === 4 && !chIsSquareAttacked(b, homeR, 4, opp)){
      if((col === 'w' ? castleObj.wK : castleObj.bK) && !b[homeR][5] && !b[homeR][6]
         && !chIsSquareAttacked(b, homeR, 5, opp) && !chIsSquareAttacked(b, homeR, 6, opp)){
        out.push({ fr:homeR, fc:4, tr:homeR, tc:6, castle:'K' });
      }
      if((col === 'w' ? castleObj.wQ : castleObj.bQ) && !b[homeR][1] && !b[homeR][2] && !b[homeR][3]
         && !chIsSquareAttacked(b, homeR, 3, opp) && !chIsSquareAttacked(b, homeR, 2, opp)){
        out.push({ fr:homeR, fc:4, tr:homeR, tc:2, castle:'Q' });
      }
    }
  }else{
    var dirs = [];
    if(pt === 'r' || pt === 'q') dirs = dirs.concat([[-1,0],[1,0],[0,-1],[0,1]]);
    if(pt === 'b' || pt === 'q') dirs = dirs.concat([[-1,-1],[-1,1],[1,-1],[1,1]]);
    dirs.forEach(function(d){
      var nr = r + d[0], nc = c + d[1];
      while(chInBounds(nr, nc)){
        var target = b[nr][nc];
        if(!target){ out.push({ fr:r, fc:c, tr:nr, tc:nc }); }
        else{
          if(chColorOf(target) === opp) out.push({ fr:r, fc:c, tr:nr, tc:nc });
          break;
        }
        nr += d[0]; nc += d[1];
      }
    });
  }
  return out;
}

function chGenAllLegalMoves(b, col, castleObj, epObj){
  var res = [];
  for(var r = 0; r < 8; r++){
    for(var c = 0; c < 8; c++){
      if(chColorOf(b[r][c]) !== col) continue;
      var pseudo = chGenPseudoMoves(b, r, c, castleObj, epObj);
      for(var i = 0; i < pseudo.length; i++){
        var applied = chApplyMoveOnBoard(b, pseudo[i], castleObj);
        if(!chInCheck(applied.board, col)) res.push(pseudo[i]);
      }
    }
  }
  return res;
}

function startBotChessGame(level){
  cleanupChessChannel();
  chMode = 'bot';
  chBotLevel = level || 'easy';
  chFriendCode = null;
  chSessionId = null;
  chMyColor = 'w';
  chTimeCfg = chSelectedClockCfg();
  var lvlAr = level === 'hard' ? 'صعب' : (level === 'medium' ? 'متوسط' : 'سهل');
  $('chTitle').textContent = 'الشطرنج ضد الروبوت (' + lvlAr + ')';
  hideModal('gamesModal');
  chResetStateOnly();
  showModal('chessPlayModal');
  renderChessUI();
}

function startFriendChessGame(friendCode, sessId, isHost, clockCfg){
  chMode = 'friend';
  chFriendCode = friendCode;
  chSessionId = sessId;
  chMyColor = isHost ? 'w' : 'b';
  chTimeCfg = chSanitizeClockCfg(clockCfg);
  var nm = namesByCode[friendCode] || friendCode;
  $('chTitle').textContent = 'الشطرنج مع ' + nm;
  chResetStateOnly();
  showModal('chessPlayModal');
  renderChessUI();
  setupChessRealtimeChannel(sessId, isHost);
}

function chSendStateToFriend(lastPiece, wasCapture, wasCheck, isResync){
  if(chMode !== 'friend' || !chSessionId) return;
  var snapSeq = chSeq;
  var pkt = {
    type: 'chess_sync',
    sessionId: chSessionId,
    state: {
      seq: chSeq,
      nonce: chMatchNonce,
      board: chBoard,
      turn: chTurn,
      over: chOver,
      castle: chCastle,
      ep: chEp,
      lastMove: chLastMove,
      capByW: chCapByW,
      capByB: chCapByB,
      clockCfg: { sec: chTimeCfg.sec, inc: chTimeCfg.inc },
      clock: chHasClock() ? { w: Math.round(chClockLeft('w')), b: Math.round(chClockLeft('b')) } : null,
      resync: !!isResync,
      sound: isResync ? null : { piece: lastPiece || 'p', cap: !!wasCapture, chk: !!wasCheck }
    }
  };
  if(chCh && chChReady){
    try{ chCh.send({ type: 'broadcast', event: 'ch_pkt', payload: pkt }); }catch(e){}
  }else if(chFriendCode){
    sendOneOffSig(chFriendCode, pkt);
  }
  if(chSyncTimer) clearTimeout(chSyncTimer);
  chSyncTimer = setTimeout(function(){
    if(chMode === 'friend' && chSessionId && chSeq === snapSeq && chCh && chChReady){
      try{ chCh.send({ type: 'broadcast', event: 'ch_pkt', payload: pkt }); }catch(e){}
    }
  }, 380);
}

function chApplyRemoteState(st){
  if(!st) return;
  var incSeq = Number(st.seq || 0);
  if(st.nonce && chMatchNonce && st.nonce === chMatchNonce && incSeq <= chSeq) return;
  var now = Date.now();
  var oppCol = (chMyColor === 'w') ? 'b' : 'w';
  var isNewNonce = !!(st.nonce && chMatchNonce && st.nonce !== chMatchNonce);
  var prevStarted = chClockStarted;
  var prevOpp = chClockLeft(oppCol, now);
  var prevMe = chClockLeft(chMyColor, now);
  if(st.clockCfg){
    chTimeCfg = chSanitizeClockCfg(st.clockCfg);
  }
  if(isNewNonce){
    chStopClockTimer();
    chClockStarted = false;
    chWinRecordedNonce = '';
    chClockDomCache = { topTxt: '', botTxt: '', topLow: null, botLow: null, topAria: '', botAria: '' };
    prevStarted = false;
    prevOpp = chTimeCfg.sec * 1000;
    prevMe = chTimeCfg.sec * 1000;
  }
  chSeq = incSeq || (chSeq + 1);
  if(st.nonce) chMatchNonce = st.nonce;
  chBoard = st.board || chBoard;
  chTurn = st.turn || 'w';
  chOver = !!st.over;
  chCastle = st.castle || chCastle;
  chEp = st.ep || null;
  chLastMove = st.lastMove || null;
  chCapByW = st.capByW || [];
  chCapByB = st.capByB || [];
  chSel = null;
  chLegalForSel = [];
  if(chHasClock()){
    if(!chLastMove){
      chStopClockTimer();
      var initMs = chTimeCfg.sec * 1000;
      chClockBank = { w: initMs, b: initMs };
      chClockStarted = false;
      chClockPaused = false;
      chClockRunAt = 0;
    }else{
      var incMs = chTimeCfg.inc * 1000;
      var fullMs = chTimeCfg.sec * 1000;
      var pktOpp = (st.clock && isFinite(Number(st.clock[oppCol]))) ? Math.max(0, Number(st.clock[oppCol])) : prevOpp;
      if(st.resync || chTurn === oppCol){
        chClockBank[oppCol] = Math.min(pktOpp, prevOpp + 1500);
        chClockBank[chMyColor] = prevMe;
      }else{
        chClockBank[oppCol] = Math.min(pktOpp, prevOpp + incMs + 1500);
        chClockBank[chMyColor] = (!prevStarted && st.clock && isFinite(Number(st.clock[chMyColor])))
          ? Math.max(0, Math.min(fullMs, Number(st.clock[chMyColor])))
          : prevMe;
      }
      chClockStarted = true;
      if(chOver){
        chClockRunAt = 0;
        chStopClockTimer();
      }else{
        chClockPaused = false;
        chClockRunAt = now;
        chEnsureClockTimer();
      }
    }
  }else{
    chStopClockTimer();
    chClockStarted = false;
    chClockRunAt = 0;
  }
  if(st.sound && !st.resync) playChessMoveSound(st.sound.piece, st.sound.cap, st.sound.chk);
  renderChessUI();
}

function renderChessUI(){
  var boardEl = $('chBoard');
  if(!boardEl) return;
  var flipped = (chMode === 'friend' && chMyColor === 'b');
  var inChk = chInCheck(chBoard, chTurn);
  var kingPos = inChk ? chFindKing(chBoard, chTurn) : null;
  var html = '';

  for(var vr = 0; vr < 8; vr++){
    for(var vc = 0; vc < 8; vc++){
      var r = flipped ? (7 - vr) : vr;
      var c = flipped ? (7 - vc) : vc;
      var pc = chBoard[r][c];
      var cls = 'ch-sq ' + (((r + c) % 2 === 0) ? 'light' : 'dark');
      if(chLastMove && ((chLastMove.fr === r && chLastMove.fc === c) || (chLastMove.tr === r && chLastMove.tc === c))) cls += ' last';
      if(chSel && chSel.r === r && chSel.c === c) cls += ' sel';
      if(kingPos && kingPos.r === r && kingPos.c === c) cls += ' chk';
      var isTarget = chLegalForSel.some(function(m){ return m.tr === r && m.tc === c; });
      if(isTarget) cls += pc ? ' cap' : ' mv';
      var pcHtml = pc ? chPieceSvg(pc, 'ch-pc-svg') : '';
      html += '<button type="button" class="' + cls + '" onclick="onChessSquareClick(' + r + ',' + c + ')">' + pcHtml + '</button>';
    }
  }
  boardEl.innerHTML = html;

  var timed = chHasClock();
  if($('chInfoBar')) $('chInfoBar').classList.toggle('hidden', timed);
  if($('chCapTop')) $('chCapTop').classList.toggle('hidden', timed);
  if($('chCapBot')) $('chCapBot').classList.toggle('hidden', timed);
  if($('chSeatTop')) $('chSeatTop').classList.toggle('hidden', !timed);
  if($('chSeatBot')) $('chSeatBot').classList.toggle('hidden', !timed);

  $('chSideInfo').textContent = chMyColor === 'w' ? 'أنت: الأبيض ⚪' : 'أنت: الأسود ⚫';
  $('chTurnInfo').textContent = chTurn === 'w' ? 'دور الأبيض' : 'دور الأسود';

  if(timed){
    var oppCol = (chMyColor === 'w') ? 'b' : 'w';
    if($('chDotTop')) $('chDotTop').className = 'ch-dot-pc ' + oppCol;
    if($('chDotBot')) $('chDotBot').className = 'ch-dot-pc ' + chMyColor;
    var nameTop = $('chNameTop');
    if(nameTop){
      if(chMode === 'bot'){
        nameTop.className = 'ch-seat-name';
        nameTop.removeAttribute('dir');
        nameTop.textContent = 'الروبوت';
      }else{
        var rawFriendNm = (chFriendCode && (namesByCode[chFriendCode] || rpName(chFriendCode))) || '';
        if(rawFriendNm){
          nameTop.className = 'ch-seat-name noi18n';
          nameTop.setAttribute('dir', 'auto');
          nameTop.textContent = rawFriendNm;
        }else{
          nameTop.className = 'ch-seat-name';
          nameTop.removeAttribute('dir');
          nameTop.textContent = 'الخصم';
        }
      }
    }
    if($('chNameBot')) $('chNameBot').textContent = 'أنت';
    var oppCaps = (oppCol === 'w') ? chCapByW : chCapByB;
    var myCaps = (chMyColor === 'w') ? chCapByW : chCapByB;
    if($('chSeatCapTop')) $('chSeatCapTop').innerHTML = oppCaps.map(function(p){ return chPieceSvg(p, 'ch-cap-svg'); }).join('');
    if($('chSeatCapBot')) $('chSeatCapBot').innerHTML = myCaps.map(function(p){ return chPieceSvg(p, 'ch-cap-svg'); }).join('');
    renderChessClockDOM();
  }else{
    var capTop = flipped ? chCapByB : chCapByW;
    var capBot = flipped ? chCapByW : chCapByB;
    $('chCapTop').innerHTML = capTop.map(function(p){ return chPieceSvg(p, 'ch-cap-svg'); }).join('');
    $('chCapBot').innerHTML = capBot.map(function(p){ return chPieceSvg(p, 'ch-cap-svg'); }).join('');
  }

  if(!chOver){
    var isMine = (chTurn === chMyColor);
    var chkTxt = inChk ? ' — كش ملك! ⚠️' : '';
    if(chMode === 'bot'){
      $('chStatus').textContent = (isMine ? 'دورك (الأبيض)' : 'يفكر الروبوت (الأسود)…') + chkTxt;
    }else{
      $('chStatus').textContent = (isMine ? 'دورك' : 'بانتظار حركة الخصم…') + chkTxt;
    }
  }
  gameBarSync('ch');
}

function onChessSquareClick(r, c){
  if(chOver || chTurn !== chMyColor) return;
  if(chSel){
    var found = chLegalForSel.find(function(m){ return m.tr === r && m.tc === c; });
    if(found){
      chCommitMove(found);
      return;
    }
  }
  var pc = chBoard[r][c];
  if(pc && chColorOf(pc) === chMyColor){
    chSel = { r:r, c:c };
    var all = chGenAllLegalMoves(chBoard, chMyColor, chCastle, chEp);
    chLegalForSel = all.filter(function(m){ return m.fr === r && m.fc === c; });
  }else{
    chSel = null;
    chLegalForSel = [];
  }
  renderChessUI();
}

function chCommitMove(mv){
  var now = Date.now();
  var moverColor = chTurn;
  var moverRem = chHasClock() ? chClockLeft(moverColor, now) : 0;
  if(chHasClock() && chClockStarted && moverRem <= 0){
    chFinishOnTime(moverColor);
    return;
  }
  var applied = chApplyMoveOnBoard(chBoard, mv, chCastle);
  chBoard = applied.board;
  chCastle = applied.castle;
  chEp = applied.ep;
  chLastMove = { fr:mv.fr, fc:mv.fc, tr:mv.tr, tc:mv.tc };
  if(applied.captured){
    if(moverColor === 'w') chCapByW.push(applied.captured);
    else chCapByB.push(applied.captured);
  }
  chTurn = (moverColor === 'w') ? 'b' : 'w';
  chSel = null;
  chLegalForSel = [];
  chSeq++;
  if(chHasClock()){
    chClockBank[moverColor] = moverRem + chTimeCfg.inc * 1000;
    chClockStarted = true;
  }

  var oppInChk = chInCheck(chBoard, chTurn);
  var oppMoves = chGenAllLegalMoves(chBoard, chTurn, chCastle, chEp);
  playChessMoveSound(applied.piece, !!applied.captured, oppInChk);

  if(oppMoves.length === 0){
    chOver = true;
    if(oppInChk){
      var iWon = (moverColor === chMyColor);
      $('chStatus').textContent = iWon ? 'كش مات! مبروك فزت 🎉' : (chMode === 'bot' ? 'كش مات! فاز الروبوت' : 'كش مات! فاز الخصم');
      if(iWon && chMode === 'friend' && chWinRecordedNonce !== chMatchNonce){
        chWinRecordedNonce = chMatchNonce;
        recordStoreGameWin('chess', true, chFriendCode);
      }
    }else{
      $('chStatus').textContent = 'تعادل (لا توجد حركات متاحة)!';
    }
  }

  if(chHasClock()){
    if(chOver){
      chClockRunAt = 0;
      chStopClockTimer();
    }else if(chMode === 'bot' && document.hidden){
      chClockPaused = true;
      chClockRunAt = 0;
      chStopClockTimer();
    }else{
      chClockPaused = false;
      chClockRunAt = now;
      chEnsureClockTimer();
    }
  }

  renderChessUI();
  if(chMode === 'friend'){
    chSendStateToFriend(applied.piece, !!applied.captured, oppInChk);
  }else if(!chOver && chMode === 'bot' && chTurn === 'b'){
    if(chClockPaused){
      chBotDeferred = true;
    }else{
      var botDelay = !chHasClock()
        ? (chBotLevel === 'hard' ? 250 : 900)
        : (chBotLevel === 'hard'
          ? Math.min(250, Math.max(30, Math.floor(chClockLeft('b', now) / 20)))
          : Math.min(600, Math.max(60, Math.floor(chClockLeft('b', now) / 10))));
      if(chBotTimer) clearTimeout(chBotTimer);
      chBotTimer = setTimeout(function(){ chBotTimer = null; chBotPlayStep(); }, botDelay);
    }
  }
}

var CH_PST_P = [
  [ 0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [ 5,  5, 10, 27, 27, 10,  5,  5],
  [ 0,  0,  0, 24, 24,  0,  0,  0],
  [ 5, -5,-10,  0,  0,-10, -5,  5],
  [ 5, 10, 10,-22,-22, 10, 10,  5],
  [ 0,  0,  0,  0,  0,  0,  0,  0]
];
var CH_PST_N = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 12, 16, 16, 12,  0,-30],
  [-30,  5, 16, 22, 22, 16,  5,-30],
  [-30,  0, 16, 22, 22, 16,  0,-30],
  [-30,  5, 12, 16, 16, 12,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50]
];
var CH_PST_B = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  8, 12, 12,  8,  0,-10],
  [-10,  6,  6, 12, 12,  6,  6,-10],
  [-10,  0, 12, 12, 12, 12,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20]
];
var CH_PST_R = [
  [ 0,  0,  0,  0,  0,  0,  0,  0],
  [ 5, 12, 12, 12, 12, 12, 12,  5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [ 0,  0,  0,  6,  6,  0,  0,  0]
];
var CH_PST_K = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [ 20, 20,  0,  0,  0,  0, 20, 20],
  [ 20, 32, 12,  0,  0, 12, 32, 20]
];

function chEvalBoard(b){
  var score = 0;
  for(var r = 0; r < 8; r++){
    for(var c = 0; c < 8; c++){
      var pc = b[r][c]; if(!pc) continue;
      var col = chColorOf(pc), pt = pc.toLowerCase();
      var v = CH_VALS[pt] || 0;
      var pr = (col === 'w') ? r : (7 - r);
      var posBonus = 0;
      if(pt === 'p') posBonus = CH_PST_P[pr][c];
      else if(pt === 'n') posBonus = CH_PST_N[pr][c];
      else if(pt === 'b') posBonus = CH_PST_B[pr][c];
      else if(pt === 'r') posBonus = CH_PST_R[pr][c];
      else if(pt === 'k') posBonus = CH_PST_K[pr][c];
      else if(pt === 'q') posBonus = Math.round((7 - (Math.abs(3.5 - r) + Math.abs(3.5 - c))) * 4);
      score += (col === 'b' ? 1 : -1) * (v + posBonus);
    }
  }
  return score;
}

function chMinimax(b, depth, alpha, beta, isBotTurn, castleObj, epObj){
  var col = isBotTurn ? 'b' : 'w';
  var moves = chGenAllLegalMoves(b, col, castleObj, epObj);
  if(moves.length === 0){
    if(chInCheck(b, col)) return isBotTurn ? (-19000 - depth) : (19000 + depth);
    return 0;
  }
  if(depth === 0) return chEvalBoard(b);

  /* MVV-LVA + promotion move ordering for fast alpha-beta pruning */
  moves.sort(function(m1, m2){
    var v1 = b[m1.tr][m1.tc] ? (CH_VALS[b[m1.tr][m1.tc].toLowerCase()] || 0) * 10 : 0;
    var v2 = b[m2.tr][m2.tc] ? (CH_VALS[b[m2.tr][m2.tc].toLowerCase()] || 0) * 10 : 0;
    if(m1.castle) v1 += 60;
    if(m2.castle) v2 += 60;
    return v2 - v1;
  });

  if(isBotTurn){
    var best = -999999;
    for(var i = 0; i < moves.length; i++){
      var ap = chApplyMoveOnBoard(b, moves[i], castleObj);
      var val = chMinimax(ap.board, depth - 1, alpha, beta, false, ap.castle, ap.ep);
      if(val > best) best = val;
      if(best > alpha) alpha = best;
      if(beta <= alpha) break;
    }
    return best;
  }else{
    var bestMin = 999999;
    for(var j = 0; j < moves.length; j++){
      var ap2 = chApplyMoveOnBoard(b, moves[j], castleObj);
      var val2 = chMinimax(ap2.board, depth - 1, alpha, beta, true, ap2.castle, ap2.ep);
      if(val2 < bestMin) bestMin = val2;
      if(bestMin < beta) beta = bestMin;
      if(beta <= alpha) break;
    }
    return bestMin;
  }
}

/* المستوى الصعب: محرك قوي في عامل خلفي (js/chess-engine.js) يفكّر لين ثانيتين ونص بدون ما يعلق التطبيق.
   أول الحركات من كتاب افتتاحيات في المحرك (فيه التنويع)، وما نضيف له عشوائية تضعفه.
   إذا ما اشتغل العامل لأي سبب، نرجع للطريقة القديمة. */
var chEngineWorker = null, chEngineReq = 0, chEngineBroken = false;
function chAskEngine(cb){
  if(chEngineBroken || typeof Worker === 'undefined') return false;
  try{
    if(!chEngineWorker) chEngineWorker = new Worker(fileUrl('js/chess-engine.js'));
  }catch(e){ chEngineBroken = true; return false; }
  var id = ++chEngineReq;
  var ms = chHasClock() ? Math.max(150, Math.round(Math.min(2500, chClockLeft('b') / 25 + chTimeCfg.inc * 800))) : ((typeof isRocketMode === 'function' && isRocketMode()) ? 1000 : 2500);
  var done = false;
  function finish(res){ if(done) return; done = true; clearTimeout(guard); cb(res); }
  var guard = setTimeout(function(){
    try{ chEngineWorker.terminate(); }catch(e){}
    chEngineWorker = null;
    finish(null);
  }, ms + 6000);
  chEngineWorker.onmessage = function(e){ var d = e.data || {}; if(d.id === id) finish(d.res); };
  chEngineWorker.onerror = function(){
    chEngineBroken = true;
    try{ chEngineWorker.terminate(); }catch(e){}
    chEngineWorker = null;
    finish(null);
  };
  try{
    chEngineWorker.postMessage({ id: id, board: chBoard, turn: 'b', castle: chCastle, ep: chEp, ms: ms, noise: 0, game: chMatchNonce });
  }catch(e){ finish(null); }
  return true;
}

function chBotPlayStep(){
  if(chOver || chMode !== 'bot' || chTurn !== 'b') return;
  var moves = chGenAllLegalMoves(chBoard, 'b', chCastle, chEp);
  if(!moves.length) return;
  if(chBotLevel === 'hard' && !chBotPlayStep._fallback){
    var snapSeq = chSeq, snapNonce = chMatchNonce;
    var asked = chAskEngine(function(res){
      if(chOver || chMode !== 'bot' || chTurn !== 'b' || chSeq !== snapSeq || chMatchNonce !== snapNonce) return;
      var pick = null;
      if(res && res.move){
        for(var k = 0; k < moves.length; k++){
          var m = moves[k];
          if(m.fr === res.move.fr && m.fc === res.move.fc && m.tr === res.move.tr && m.tc === res.move.tc){ pick = m; break; }
        }
      }
      if(pick){ chCommitMove(pick); return; }
      chBotPlayStep._fallback = true;
      try{ chBotPlayStep(); }finally{ chBotPlayStep._fallback = false; }
    });
    if(asked) return;
  }
  /* Easy = depth 1 (former Medium), Medium = depth 2 (former Hard), Hard = depth 3 (strong tactical AI) */
  var depth = (chBotLevel === 'hard') ? 3 : (chBotLevel === 'medium' ? 2 : 1);
  var bestScore = -999999, bestList = [];
  for(var i = 0; i < moves.length; i++){
    var ap = chApplyMoveOnBoard(chBoard, moves[i], chCastle);
    var sc = chMinimax(ap.board, depth - 1, -999999, 999999, false, ap.castle, ap.ep);
    if(sc > bestScore){ bestScore = sc; bestList = [moves[i]]; }
    else if(sc === bestScore){ bestList.push(moves[i]); }
  }
  var chosen = bestList[Math.floor(Math.random() * bestList.length)] || moves[0];
  chCommitMove(chosen);
}

function restartChessGame(){
  chResetStateOnly();
  renderChessUI();
  if(chMode === 'friend') chSendStateToFriend('p', false, false);
}

function exitChessGame(){
  if(chMode === 'friend' && chSessionId){
    var pkt = { type: 'chess_exit', sessionId: chSessionId };
    if(chCh && chChReady){ try{ chCh.send({ type: 'broadcast', event: 'ch_pkt', payload: pkt }); }catch(e){} }
    else if(chFriendCode){ sendOneOffSig(chFriendCode, pkt); }
  }
  cleanupChessChannel();
  chOver = true;
  hideModal('chessPlayModal');
}

/* =========================================================
   GAME 5: سودوكو (Sudoku 9x9) — Valid Generator, 3 Levels,
   Timer, Conflict Highlight, Hints & Sound
   ========================================================= */
var sdSolution = [], sdPuzzle = [], sdUser = [], sdGiven = [];
var sdLevel = 'easy', sdSel = -1, sdMistakes = 0, sdHintsUsed = 0, sdOver = false;
var sdStartTs = 0, sdTimerInt = null;

function stopSudokuTimer(){
  if(sdTimerInt){ clearInterval(sdTimerInt); sdTimerInt = null; }
}

function _sdShuffle(arr){
  var a = arr.slice();
  for(var i = a.length - 1; i > 0; i--){
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function generateSudokuBoard(level){
  var base = [
    1,2,3,4,5,6,7,8,9,
    4,5,6,7,8,9,1,2,3,
    7,8,9,1,2,3,4,5,6,
    2,3,4,5,6,7,8,9,1,
    5,6,7,8,9,1,2,3,4,
    8,9,1,2,3,4,5,6,7,
    3,4,5,6,7,8,9,1,2,
    6,7,8,9,1,2,3,4,5,
    9,1,2,3,4,5,6,7,8
  ];
  var digits = _sdShuffle([1,2,3,4,5,6,7,8,9]);
  var rowBands = _sdShuffle([0,1,2]);
  var colBands = _sdShuffle([0,1,2]);
  var rowOrder = [], colOrder = [];
  rowBands.forEach(function(b){ _sdShuffle([0,1,2]).forEach(function(r){ rowOrder.push(b*3 + r); }); });
  colBands.forEach(function(b){ _sdShuffle([0,1,2]).forEach(function(c){ colOrder.push(b*3 + c); }); });
  var transpose = Math.random() < 0.5;

  var sol = new Array(81);
  for(var r = 0; r < 9; r++){
    for(var c = 0; c < 9; c++){
      var rr = transpose ? colOrder[c] : rowOrder[r];
      var cc = transpose ? rowOrder[r] : colOrder[c];
      sol[r*9 + c] = digits[base[rr*9 + cc] - 1];
    }
  }

  var blanks = (level === 'hard') ? 52 : (level === 'medium' ? 44 : 34);
  var idxs = [];
  for(var k = 0; k < 81; k++) idxs.push(k);
  idxs = _sdShuffle(idxs);

  var puz = sol.slice();
  var giv = new Array(81);
  for(var g = 0; g < 81; g++) giv[g] = true;
  for(var b = 0; b < blanks; b++){
    puz[idxs[b]] = 0;
    giv[idxs[b]] = false;
  }
  return { sol: sol, puz: puz, giv: giv };
}

function startSudokuGame(level){
  sdLevel = level || 'easy';
  var lvlAr = sdLevel === 'hard' ? 'صعب' : (sdLevel === 'medium' ? 'متوسط' : 'سهل');
  $('sdTitle').textContent = 'سودوكو (' + lvlAr + ')';
  hideModal('gamesModal');
  initNewSudokuPuzzle();
  showModal('sudokuPlayModal');
  renderSudokuUI();
}

function initNewSudokuPuzzle(){
  stopSudokuTimer();
  var gen = generateSudokuBoard(sdLevel);
  sdSolution = gen.sol;
  sdPuzzle = gen.puz;
  sdUser = gen.puz.slice();
  sdGiven = gen.giv;
  sdSel = -1;
  sdMistakes = 0;
  sdHintsUsed = 0;
  sdOver = false;
  sdStartTs = Date.now();
  if($('sdStatus')) $('sdStatus').textContent = 'اختر مربعاً فارغاً وأدخل الرقم المناسب (١–٩)';
  updateSudokuTimer();
  sdTimerInt = setInterval(updateSudokuTimer, 1000);
}

function updateSudokuTimer(){
  if(sdOver || !$('sdTimer')) return;
  var sec = Math.floor((Date.now() - sdStartTs) / 1000);
  $('sdTimer').textContent = arDigits(fmtDur(sec));
}

function sdHasConflict(idx, val){
  if(!val) return false;
  var r = Math.floor(idx / 9), c = idx % 9;
  var br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
  for(var i = 0; i < 9; i++){
    var ri = r * 9 + i;
    if(ri !== idx && sdUser[ri] === val) return true;
    var ci = i * 9 + c;
    if(ci !== idx && sdUser[ci] === val) return true;
  }
  for(var dr = 0; dr < 3; dr++){
    for(var dc = 0; dc < 3; dc++){
      var bi = (br + dr) * 9 + (bc + dc);
      if(bi !== idx && sdUser[bi] === val) return true;
    }
  }
  return false;
}

function renderSudokuUI(){
  var boardEl = $('sdBoard');
  if(!boardEl) return;
  if($('sdMistakes')) $('sdMistakes').textContent = 'الأخطاء: ' + arDigits(sdMistakes);

  var selR = sdSel >= 0 ? Math.floor(sdSel / 9) : -1;
  var selC = sdSel >= 0 ? (sdSel % 9) : -1;
  var selVal = (sdSel >= 0 && sdUser[sdSel]) ? sdUser[sdSel] : 0;

  var html = '';
  for(var i = 0; i < 81; i++){
    var r = Math.floor(i / 9), c = i % 9, v = sdUser[i];
    var cls = 'sd-cell';
    if(c === 2 || c === 5) cls += ' b-r';
    if(r === 2 || r === 5) cls += ' b-b';
    if(c === 8) cls += ' no-r';
    if(r === 8) cls += ' no-b';
    if(sdGiven[i]) cls += ' given';
    if(sdSel === i){
      cls += ' sel';
    }else if(selR >= 0){
      var sameBox = (Math.floor(r/3) === Math.floor(selR/3) && Math.floor(c/3) === Math.floor(selC/3));
      if(r === selR || c === selC || sameBox) cls += ' rel';
      if(selVal && v === selVal) cls += ' same';
    }
    if(v && !sdGiven[i] && (sdHasConflict(i, v) || v !== sdSolution[i])){
      cls += ' err';
    }
    html += '<button type="button" class="' + cls + '" onclick="onSudokuCellClick(' + i + ')">' + (v ? v : '') + '</button>';
  }
  boardEl.innerHTML = html;

  var counts = {};
  for(var j = 0; j < 81; j++) if(sdUser[j]) counts[sdUser[j]] = (counts[sdUser[j]] || 0) + 1;
  var padEl = $('sdPad');
  if(padEl){
    var pHtml = '';
    for(var n = 1; n <= 9; n++){
      var isDone = (counts[n] || 0) >= 9;
      pHtml += '<button type="button" class="sd-key' + (isDone ? ' done' : '') + '" onclick="onSudokuNumClick(' + n + ')">' + n + '</button>';
    }
    pHtml += '<button type="button" class="sd-key act" onclick="onSudokuErase()">مسح</button>';
    pHtml += '<button type="button" class="sd-key act" style="grid-column:span 5" onclick="onSudokuHint()">💡 تلميح لمربع محدد</button>';
    padEl.innerHTML = pHtml;
  }
  gameBarSync('sd');
}

function onSudokuCellClick(idx){
  if(sdOver) return;
  sdSel = idx;
  renderSudokuUI();
}

function onSudokuNumClick(num){
  if(sdOver || sdSel < 0 || sdGiven[sdSel]) return;
  sdUser[sdSel] = num;
  if(num !== sdSolution[sdSel]){
    sdMistakes++;
    if(typeof tone === 'function' && soundOn()) tone(220, 0, 0.14, 0.12);
    $('sdStatus').textContent = 'الرقم غير صحيح في هذا المربع، حاول مرة أخرى!';
  }else{
    playXoTapSound('X');
    $('sdStatus').textContent = 'أحسنت! واصل الحل';
  }
  checkSudokuWin();
  renderSudokuUI();
}

function onSudokuErase(){
  if(sdOver || sdSel < 0 || sdGiven[sdSel]) return;
  sdUser[sdSel] = 0;
  playXoTapSound('O');
  renderSudokuUI();
}

function onSudokuHint(){
  if(sdOver) return;
  var target = (sdSel >= 0 && !sdGiven[sdSel] && sdUser[sdSel] !== sdSolution[sdSel]) ? sdSel : -1;
  if(target < 0){
    for(var i = 0; i < 81; i++){
      if(!sdGiven[i] && sdUser[i] !== sdSolution[i]){ target = i; break; }
    }
  }
  if(target < 0) return;
  sdSel = target;
  sdUser[target] = sdSolution[target];
  sdHintsUsed++;
  playXoTapSound('X');
  $('sdStatus').textContent = 'تم كشف رقم المساعدة 💡';
  checkSudokuWin();
  renderSudokuUI();
}

function checkSudokuWin(){
  for(var i = 0; i < 81; i++){
    if(sdUser[i] !== sdSolution[i]) return;
  }
  sdOver = true;
  stopSudokuTimer();
  var sec = Math.floor((Date.now() - sdStartTs) / 1000);
  $('sdStatus').textContent = 'مبروك! حللت لغز سودوكو بالكامل في ' + arDigits(fmtDur(sec)) + ' 🎉';
  if(typeof tone === 'function' && soundOn()){
    tone(660, 0, 0.12, 0.12);
    tone(880, 0.11, 0.22, 0.14);
  }
  /* Sudoku is solo-only; missions require playing with friends */
}

function restartSudokuGame(){
  initNewSudokuPuzzle();
  renderSudokuUI();
}

function exitSudokuGame(){
  stopSudokuTimer();
  sdOver = true;
  hideModal('sudokuPlayModal');
}

/* =========================================================
   GAME 6: بلوك بلاست (Block Blast 8x8) — Solo OR 2-Minute Friend
   Score Challenge with Live Leaderboard & Profile Avatars
   ========================================================= */
var BB_SHAPES = [
  [[0,0]],
  [[0,0],[0,1]], [[0,0],[1,0]],
  [[0,0],[0,1],[0,2]], [[0,0],[1,0],[2,0]],
  [[0,0],[0,1],[0,2],[0,3]], [[0,0],[1,0],[2,0],[3,0]],
  [[0,0],[0,1],[0,2],[0,3],[0,4]], [[0,0],[1,0],[2,0],[3,0],[4,0]],
  [[0,0],[0,1],[1,0],[1,1]],
  [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]],
  [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]],
  [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]],
  [[0,0],[1,0],[1,1]], [[0,1],[1,0],[1,1]], [[0,0],[0,1],[1,0]], [[0,0],[0,1],[1,1]],
  [[0,0],[1,0],[2,0],[2,1]], [[0,1],[1,1],[2,0],[2,1]], [[0,0],[0,1],[0,2],[1,0]], [[0,0],[0,1],[0,2],[1,2]],
  [[0,0],[0,1],[0,2],[1,1]], [[1,0],[1,1],[1,2],[0,1]], [[0,0],[1,0],[2,0],[1,1]], [[0,1],[1,1],[2,1],[1,0]],
  [[0,1],[0,2],[1,0],[1,1]], [[0,0],[0,1],[1,1],[1,2]]
];

var bbMode = 'solo', bbSessionId = null, bbPlayers = [], bbScoresMap = {}, bbEndAt = 0, bbClockInt = null;
var bbCh = null, bbChReady = false;
/* friend challenge: my board filled up (my score is final), and who else is out */
var bbBoardFull = false, bbOutMap = {};
var bbGrid = [], bbTray = [], bbSelSlot = -1, bbScore = 0, bbCombo = 0, bbOver = false, bbWinCounted = false;
var bbHoverAnchor = null, bbDragState = null, bbListenersReady = false;

function cleanupBbChannel(){
  if(bbClockInt){ clearInterval(bbClockInt); bbClockInt = null; }
  bbChReady = false;
  if(bbCh && typeof db !== 'undefined' && db){
    try{ db.removeChannel(bbCh); }catch(e){}
  }
  bbCh = null;
}

function setupBbRealtimeChannel(sessId, isHost){
  cleanupBbChannel();
  if(!sessId || typeof db === 'undefined' || !db) return;
  bbCh = db.channel('game_bb_' + sessId, { config: { broadcast: { self: false } } });
  bbCh
    .on('broadcast', { event: 'bb_pkt' }, function(p){
      var d = p && p.payload;
      if(!d || d.sessionId !== bbSessionId) return;
      if(d.type === 'bb_score') bbApplyRemoteScore(d);
    })
    .subscribe(function(st){
      if(st === 'SUBSCRIBED'){
        bbChReady = true;
        bbBroadcastMyScore(false);
      }
    });
}

function bbBroadcastMyScore(isDone){
  if(bbMode !== 'friend' || !bbSessionId || !me) return;
  bbScoresMap[me.code] = bbScore;
  var pkt = {
    type: 'bb_score',
    sessionId: bbSessionId,
    fromCode: me.code,
    fromName: me.name || me.user,
    score: bbScore,
    endAt: bbEndAt,
    done: !!isDone,
    out: !!bbBoardFull
  };
  if(bbCh && bbChReady){
    try{ bbCh.send({ type: 'broadcast', event: 'bb_pkt', payload: pkt }); }catch(e){}
  }
  bbPlayers.forEach(function(p){
    if(p && p.code && p.code !== me.code){
      sendOneOffSig(p.code, pkt);
    }
  });
}

function bbApplyRemoteScore(d){
  if(!d || !d.fromCode) return;
  var sc = Number(d.score || 0);
  if(sc >= (bbScoresMap[d.fromCode] || 0)) bbScoresMap[d.fromCode] = sc;
  if(d.endAt && d.endAt < bbEndAt) bbEndAt = d.endAt;
  if(d.out || d.done) bbOutMap[d.fromCode] = true;
  renderBbVsBar();
  bbMaybeEndEarly();
}

/* Everyone's board is full (or they left): no need to wait for the clock */
function bbMaybeEndEarly(){
  if(bbMode !== 'friend' || bbOver || !bbBoardFull || !me) return;
  var all = bbPlayers.every(function(p){ return !p || !p.code || p.code === me.code || bbOutMap[p.code]; });
  if(all) bbFinishTwoMinChallenge(true);
}

function getBlockBlastBestScore(){
  var u = _stUser(); if(!u) return 0;
  var n = parseInt(lsGet('ourchat_bb_best_' + u) || '0', 10);
  return isNaN(n) || n < 0 ? 0 : n;
}
function saveBlockBlastBestScore(sc){
  var u = _stUser(); if(!u) return;
  if(sc > getBlockBlastBestScore()){
    lsSet('ourchat_bb_best_' + u, String(sc));
    if(typeof refreshStarsUI === 'function') refreshStarsUI();
  }
}

function playBbPlaceSound(){
  var c = _gameAudioCtx(); if(!c) return;
  try{
    var t0 = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(340, t0);
    o.frequency.exponentialRampToValueAtTime(560, t0 + 0.06);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + 0.085);
  }catch(e){}
}

function playBbBlastSound(lines, combo){
  var c = _gameAudioCtx(); if(!c) return;
  var base = 523.25 * Math.pow(1.06, Math.min(8, (combo || 1) - 1));
  var notes = [base, base * 1.25, base * 1.5, base * 2];
  var cnt = Math.min(4, Math.max(2, (lines || 1) + 1));
  for(var i = 0; i < cnt; i++){
    if(typeof tone === 'function') tone(notes[i], i * 0.055, 0.16, 0.14);
  }
}

/* ---------- Block Blast extras: combo chain, rare pieces, daily board, stats ---------- */
var BB_COMBO_LIFE = 3;               /* moves you get to clear again before the combo ends */
var bbDaily = false, bbRand = Math.random;
var bbComboLife = 0, bbRescueUsed = false, bbRoundCounted = false, bbRoundPrevBest = 0;
var BB_RAINBOW_SHAPES = [
  [[0,0]], [[0,0],[0,1]], [[0,0],[1,0]], [[0,0],[0,1],[0,2]], [[0,0],[1,0],[2,0]],
  [[0,0],[0,1],[1,0],[1,1]], [[0,0],[1,0],[1,1]], [[0,0],[0,1],[0,2],[0,3]]
];
var BB_SPECIAL_INFO = {
  bomb:    { tag: 'قنبلة', hint: 'القنبلة 💣 تمسح ٣×٣ حولها. ضعها أينما تريد، حتى فوق المربعات الممتلئة' },
  line:    { tag: 'صاعقة', hint: 'الصاعقة ⚡ تمسح الصف والعمود كاملين. ضعها أينما تريد' },
  rainbow: { tag: 'قوس قزح', hint: 'قطعة قوس قزح 🌈: اضغطها مرة أخرى لتغيّر شكلها، ثم ضعها' }
};

function bbSpecialPiece(kind){
  if(kind === 'bomb') return { cells: [[0,0]], color: 7, special: 'bomb' };
  if(kind === 'line') return { cells: [[0,0]], color: 8, special: 'line' };
  var i = Math.floor(bbRand() * BB_RAINBOW_SHAPES.length);
  return { cells: BB_RAINBOW_SHAPES[i], color: 9, special: 'rainbow', rIdx: i };
}
function bbFillRatio(){
  var n = 0;
  for(var r = 0; r < 8; r++) for(var c = 0; c < 8; c++) if(bbGrid[r] && bbGrid[r][c] >= 0) n++;
  return n / 64;
}
/* About 1 in 20 pieces is rare, a bit more when the board is crowded */
function bbMaybeSpecialPiece(){
  var chance = bbFillRatio() >= 0.6 ? 0.09 : 0.045;
  if(bbRand() >= chance) return null;
  var k = bbRand();
  return bbSpecialPiece(k < 0.4 ? 'bomb' : (k < 0.7 ? 'line' : 'rainbow'));
}
function bbSpecialArea(kind, r0, c0){
  var out = [];
  if(kind === 'bomb'){
    for(var r = r0 - 1; r <= r0 + 1; r++) for(var c = c0 - 1; c <= c0 + 1; c++){
      if(r >= 0 && r < 8 && c >= 0 && c < 8) out.push(r + '_' + c);
    }
  }else{
    for(var i = 0; i < 8; i++){
      out.push(r0 + '_' + i);
      if(i !== c0) out.push(i + '_' + c0);
    }
  }
  return out;
}
function bbCycleRainbow(piece){
  piece.rIdx = ((piece.rIdx || 0) + 1) % BB_RAINBOW_SHAPES.length;
  piece.cells = BB_RAINBOW_SHAPES[piece.rIdx];
  if(typeof tone === 'function' && soundOn()) tone(880 + piece.rIdx * 40, 0, 0.06, 0.08);
}

/* Daily board: same seed for everyone on the same day */
function bbSeededRand(seed){
  var a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function bbDayKey(){
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function bbDailySeed(){
  var k = 'ourchat-bb-' + bbDayKey(), h = 2166136261;
  for(var i = 0; i < k.length; i++){ h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function bbSetupDailyBoard(){
  /* a few starting blocks, never a full row or column */
  var want = 10 + Math.floor(bbRand() * 6), placed = 0, guard = 0;
  while(placed < want && guard++ < 400){
    var r = Math.floor(bbRand() * 8), c = Math.floor(bbRand() * 8);
    if(bbGrid[r][c] >= 0) continue;
    bbGrid[r][c] = Math.floor(bbRand() * 7);
    var rowN = 0, colN = 0;
    for(var i = 0; i < 8; i++){ if(bbGrid[r][i] >= 0) rowN++; if(bbGrid[i][c] >= 0) colN++; }
    if(rowN >= 6 || colN >= 6){ bbGrid[r][c] = -1; continue; }
    placed++;
  }
}
function toggleBbDailyMode(sure){
  if(bbMode === 'friend') return;
  if(!sure && gameLive(GAMES_BAR.bb)){
    gameQuestion('bb', { icon: 'games', title: bbDaily ? 'ترجع إلى اللعب العادي؟' : 'تبدأ تحدي اليوم؟', text: 'ستضيع هذه الجولة.', okText: bbDaily ? 'اللعب العادي' : 'تحدي اليوم' }, function(){ toggleBbDailyMode(true); });
    return;
  }
  bbDaily = !bbDaily;
  bbRand = bbDaily ? bbSeededRand(bbDailySeed()) : Math.random;
  bbSyncDailyUI();
  bbResetMatch();
  renderBlockBlastUI();
}
function bbSyncDailyUI(){
  if($('bbTitle')) $('bbTitle').textContent = bbDaily ? 'تحدي اليوم 📅' : 'بلوك بلاست 🧱';
  if($('btnBbDaily')){
    $('btnBbDaily').classList.toggle('on', bbDaily);
    $('btnBbDaily').textContent = bbDaily ? '🧱 اللعب العادي' : '📅 تحدي اليوم';
  }
  if($('bbBestWrap')){
    $('bbBestWrap').innerHTML = bbDaily
      ? ('أفضل اليوم: <span id="bbBest" class="bb-best-val">٠</span> 📅')
      : ('الأعلى: <span id="bbBest" class="bb-best-val">٠</span> 🏆');
  }
}

/* Personal stats and today's progress, kept on this phone */
function bbStatsKey(){ var u = _stUser(); return u ? ('ourchat_bb_stats_' + u) : ''; }
function bbGetStats(){
  var k = bbStatsKey(), st = null;
  if(k){ try{ st = JSON.parse(lsGet(k) || 'null'); }catch(e){} }
  st = st && typeof st === 'object' ? st : {};
  ['rounds','maxCombo','lines','specials','days','challengeWins','xp'].forEach(function(f){ st[f] = Math.max(0, parseInt(st[f], 10) || 0); });
  if(!st.lastDay) st.lastDay = '';
  if(!st.today || st.today.day !== bbDayKey()) st.today = { day: bbDayKey(), rounds: 0, maxCombo: 0, beat: 0, dailyBest: 0 };
  return st;
}
function bbSaveStats(st){ var k = bbStatsKey(); if(k && !isGuestMode) lsSet(k, JSON.stringify(st)); }
function bbGetDailyBest(){ return bbGetStats().today.dailyBest || 0; }
function bbNoteRoundStart(){
  if(bbRoundCounted) return;
  bbRoundCounted = true;
  var st = bbGetStats();
  st.rounds++; st.today.rounds++;
  if(st.lastDay !== bbDayKey()){ st.days++; st.lastDay = bbDayKey(); }
  bbSaveStats(st);
  bbMissionNudge();
}
function bbNoteLines(n){ var st = bbGetStats(); st.lines += n; bbSaveStats(st); }
function bbNoteSpecialUsed(){ var st = bbGetStats(); st.specials++; bbSaveStats(st); }
function bbNoteCombo(cmb){
  var st = bbGetStats(), changed = false;
  if(cmb > st.maxCombo){ st.maxCombo = cmb; changed = true; }
  if(cmb > st.today.maxCombo){ st.today.maxCombo = cmb; changed = true; }
  if(changed){ bbSaveStats(st); if(cmb === 5) bbMissionNudge(); }
}
function bbNoteGameOver(){
  if(!bbDaily) return;
  var st = bbGetStats();
  if(bbScore > (st.today.dailyBest || 0)){ st.today.dailyBest = bbScore; bbSaveStats(st); }
}
function bbNoteChallengeWin(){
  if(bbWinCounted) return;
  bbWinCounted = true;
  var st = bbGetStats();
  st.challengeWins++; st.today.beat = 1;
  bbSaveStats(st);
  bbMissionNudge();
}
/* Today's three Block Blast missions (stars are claimed from the missions list) */
function bbDailyMissions(){
  var st = bbGetStats(), d = st.today.day;
  return [
    { id: 'bbd_r3_' + d, title: 'العب ٣ جولات بلوك بلاست 🧱', stars: 10, cur: Math.min(3, st.today.rounds), target: 3 },
    { id: 'bbd_c5_' + d, title: 'حقق كومبو ×٥ في بلوك بلاست 🔥', stars: 20, cur: Math.min(5, st.today.maxCombo), target: 5 },
    { id: 'bbd_w1_' + d, title: 'افز على صديق في تحدي بلوك بلاست 🏆', stars: 25, cur: Math.min(1, st.today.beat), target: 1 }
  ];
}
function bbMissionNudge(){
  if(typeof refreshStarsUI === 'function') refreshStarsUI();
  var ready = bbDailyMissions().filter(function(m){
    return m.cur >= m.target && !(typeof getClaimedMissionsMap === 'function' && getClaimedMissionsMap()[m.id]);
  });
  if(ready.length && typeof toast === 'function') toast('أنجزت مهمة اليوم: ' + ready[0].title + ' ⭐', 'ok');
  if($('bbStatsBox') && !$('bbStatsBox').classList.contains('hidden')) renderBbStats();
}
function toggleBbStats(){
  var box = $('bbStatsBox'); if(!box) return;
  var show = box.classList.contains('hidden');
  box.classList.toggle('hidden', !show);
  if(show) renderBbStats();
}
function claimBbMission(id){
  if(typeof claimStoreMission === 'function') claimStoreMission(id);
  renderBbStats();
}
function renderBbStats(){
  var box = $('bbStatsBox'); if(!box) return;
  var st = bbGetStats();
  var claimed = (typeof getClaimedMissionsMap === 'function') ? getClaimedMissionsMap() : {};
  var cell = function(v, l){ return '<div class="bb-stat"><b>' + arDigits(v) + '</b><small>' + l + '</small></div>'; };
  var h = '<h4>📊 إحصائياتك</h4><div class="bb-stat-grid">'
    + cell(getBlockBlastBestScore(), 'أعلى نتيجة')
    + cell(st.challengeWins, 'فوز في التحديات')
    + cell('×' + st.maxCombo, 'أطول كومبو')
    + cell(st.days, 'يوم لعبت فيه')
    + cell(st.rounds, 'جولة')
    + cell(st.today.dailyBest || 0, 'أفضل نتيجة في تحدي اليوم')
    + '</div>' + bbRankStatsHTML() + '<h4>🎯 مهام اليوم</h4>';
  h += bbDailyMissions().map(function(m){
    var done = m.cur >= m.target, got = !!claimed[m.id];
    var right = got ? '<span class="st ok">استلمت ✓</span>'
      : (done ? '<button type="button" class="m-btn tonal sm" onclick="claimBbMission(\'' + m.id + '\')">استلم ⭐' + arDigits(m.stars) + '</button>'
              : '<span class="st">' + arDigits(m.cur) + ' / ' + arDigits(m.target) + '</span>');
    return '<div class="bb-mis"><span>' + esc(m.title) + '</span>' + right + '</div>';
  }).join('');
  box.innerHTML = h;
}

/* Combo meter, popups and sounds */
function bbRenderComboMeter(){
  var el = $('bbComboMeter'); if(!el) return;
  if(bbCombo < 2 || bbOver){ el.classList.add('hidden'); el.innerHTML = ''; return; }
  var dots = '';
  for(var i = 0; i < BB_COMBO_LIFE; i++) dots += '<i' + (i < bbComboLife ? '' : ' class="off"') + '></i>';
  el.innerHTML = '🔥 كومبو ×' + arDigits(bbCombo) + ' ' + dots;
  el.classList.remove('hidden');
  if($('bbBest') && bbDaily) $('bbBest').textContent = arDigits(Math.max(bbScore, bbGetDailyBest()));
}
function bbShowPop(text, combo, big){
  var pop = $('bbPop'); if(!pop) return;
  var colors = ['#facc15', '#facc15', '#fb923c', '#f97316', '#ef4444', '#e11d48', '#a855f7'];
  var span = document.createElement('span');
  span.textContent = text;
  if(big || combo >= 4) span.className = 'big';
  span.style.setProperty('--pc', colors[Math.min(colors.length - 1, Math.max(0, combo || 0))]);
  pop.innerHTML = '';
  pop.appendChild(span);
  setTimeout(function(){ if(span.parentNode === pop) pop.removeChild(span); }, 950);
  var bd = $('bbBoard');
  if(bd && (combo >= 3 || big) && !(typeof isRocketMode === 'function' && isRocketMode())){
    bd.classList.remove('shake'); void bd.offsetWidth; bd.classList.add('shake');
    setTimeout(function(){ bd.classList.remove('shake'); }, 400);
  }
  if(navigator.vibrate && combo >= 3){ try{ navigator.vibrate(combo >= 5 ? [30, 40, 60] : 30); }catch(e){} }
}
function playBbBoomSound(kind){
  if(typeof tone !== 'function' || !soundOn()) return;
  if(kind === 'bomb'){ tone(110, 0, 0.3, 0.2); tone(70, 0.05, 0.35, 0.18); tone(440, 0.12, 0.12, 0.08); }
  else { tone(1200, 0, 0.08, 0.12); tone(900, 0.06, 0.1, 0.12); tone(1500, 0.12, 0.14, 0.1); }
}
function playBbCriticalSound(){
  if(typeof tone !== 'function' || !soundOn()) return;
  tone(660, 0, 0.12, 0.12); tone(660, 0.18, 0.12, 0.12); tone(990, 0.36, 0.2, 0.14);
}

function bbShapeDims(cells){
  var maxR = 0, maxC = 0;
  cells.forEach(function(pt){
    if(pt[0] > maxR) maxR = pt[0];
    if(pt[1] > maxC) maxC = pt[1];
  });
  return { rows: maxR + 1, cols: maxC + 1 };
}

function bbCanPlace(cells, r0, c0){
  for(var i = 0; i < cells.length; i++){
    var r = r0 + cells[i][0], c = c0 + cells[i][1];
    if(r < 0 || r >= 8 || c < 0 || c >= 8) return false;
    if(bbGrid[r][c] >= 0) return false;
  }
  return true;
}

/* Bombs and lightning go on any square, full or empty */
function bbCanPlaceP(piece, r0, c0){
  if(!piece) return false;
  if(piece.special === 'bomb' || piece.special === 'line'){
    return r0 >= 0 && r0 < 8 && c0 >= 0 && c0 < 8;
  }
  return bbCanPlace(piece.cells, r0, c0);
}

function bbPieceFitsAnywhere(piece){
  if(!piece) return false;
  var d = bbShapeDims(piece.cells);
  for(var r = 0; r <= 8 - d.rows; r++){
    for(var c = 0; c <= 8 - d.cols; c++){
      if(bbCanPlaceP(piece, r, c)) return true;
    }
  }
  return false;
}

function bbMakeRandomPiece(preferSmall){
  var pool = preferSmall ? BB_SHAPES.slice(0, 17) : BB_SHAPES;
  if(!preferSmall){
    var sp = bbMaybeSpecialPiece();
    if(sp) return sp;
  }
  var cells = pool[Math.floor(bbRand() * pool.length)];
  var color = Math.floor(bbRand() * 7);
  return { cells: cells, color: color };
}

function bbRefillTray(){
  bbTray = [bbMakeRandomPiece(false), bbMakeRandomPiece(false), bbMakeRandomPiece(false)];
  /* at most one rare piece in a set */
  var seenSp = false;
  for(var si = 0; si < 3; si++){
    if(bbTray[si].special){
      if(seenSp) bbTray[si] = { cells: BB_SHAPES[Math.floor(bbRand() * BB_SHAPES.length)], color: Math.floor(bbRand() * 7) };
      seenSp = true;
    }
  }
  var anyFits = bbTray.some(bbPieceFitsAnywhere);
  if(!anyFits){
    for(var tries = 0; tries < 25; tries++){
      var cand = bbMakeRandomPiece(true);
      if(bbPieceFitsAnywhere(cand)){ bbTray[0] = cand; break; }
    }
  }
  bbSelSlot = -1;
}

function startBlockBlastGame(){
  cleanupBbChannel();
  bbMode = 'solo';
  bbDaily = false;
  bbRand = Math.random;
  bbSessionId = null;
  bbPlayers = [gmMyPlayerInfo()];
  bbScoresMap = {};
  if($('bbTitle')) $('bbTitle').textContent = 'بلوك بلاست 🧱';
  if($('bbExtraRow')) $('bbExtraRow').classList.remove('hidden');
  if($('bbStatsBox')) $('bbStatsBox').classList.add('hidden');
  bbSyncDailyUI();
  if($('bbTimerWrap')) $('bbTimerWrap').classList.add('hidden');
  if($('bbBestWrap')) $('bbBestWrap').classList.remove('hidden');
  if($('bbVsBar')) $('bbVsBar').classList.add('hidden');
  if($('bbAgain')) $('bbAgain').classList.remove('hidden');
  hideModal('gamesModal');
  bbResetMatch();
  showModal('bbPlayModal');
  bbEnsureGlobalDragListeners();
  renderBlockBlastUI();
}

function startFriendBlockBlastGame(sessId, isHost, roster){
  cleanupBbChannel();
  bbMode = 'friend';
  bbDaily = false;
  bbRand = Math.random;
  if($('bbExtraRow')) $('bbExtraRow').classList.add('hidden');
  if($('bbStatsBox')) $('bbStatsBox').classList.add('hidden');
  bbSessionId = sessId;
  bbPlayers = roster || [gmMyPlayerInfo()];
  bbScoresMap = {};
  bbPlayers.forEach(function(p){ if(p && p.code) bbScoresMap[p.code] = 0; });
  bbEndAt = Date.now() + 120000; /* 2-minute challenge */
  if($('bbTitle')) $('bbTitle').textContent = 'تحدي بلوك بلاست (دقيقتان) 🧱';
  if($('bbTimerWrap')) $('bbTimerWrap').classList.remove('hidden');
  if($('bbBestWrap')) $('bbBestWrap').classList.add('hidden');
  if($('bbVsBar')) $('bbVsBar').classList.remove('hidden');
  if($('bbAgain')) $('bbAgain').classList.add('hidden');
  bbResetMatch();
  showModal('bbPlayModal');
  bbEnsureGlobalDragListeners();
  renderBlockBlastUI();
  setupBbRealtimeChannel(sessId, isHost);
  bbUpdateChallengeTimer();
  bbClockInt = setInterval(bbUpdateChallengeTimer, 500);
}

function bbUpdateChallengeTimer(){
  if(bbMode !== 'friend' || bbOver) return;
  var leftSec = Math.max(0, Math.ceil((bbEndAt - Date.now()) / 1000));
  var wrap = $('bbTimerWrap');
  if($('bbTimer')) $('bbTimer').textContent = arDigits(fmtDur(leftSec));
  if(wrap) wrap.classList.toggle('low', leftSec <= 15);
  if(leftSec <= 0){
    bbFinishTwoMinChallenge();
  }
}

function bbFinishTwoMinChallenge(early){
  if(bbOver) return;
  bbOver = true;
  bbCleanupDrag();
  if(bbClockInt){ clearInterval(bbClockInt); bbClockInt = null; }
  if(me) bbScoresMap[me.code] = bbScore;
  bbBroadcastMyScore(true);

  var bestCode = me ? me.code : '', bestVal = -1, tie = false;
  bbPlayers.forEach(function(p){
    var sc = bbScoresMap[p.code] || 0;
    if(sc > bestVal){ bestVal = sc; bestCode = p.code; tie = false; }
    else if(sc === bestVal && p.code !== bestCode){ tie = true; }
  });

  var iWon = (!tie && me && bestCode === me.code);
  var winnerObj = bbPlayers.find(function(p){ return p.code === bestCode; });
  var head = early ? 'امتلأت كل اللوحات! ' : 'انتهى الوقت! ';
  var msg = tie
    ? (head + 'تعادل بـ ' + arDigits(bestVal) + ' نقطة 🤝')
    : (iWon ? (head + 'مبروك فزت بالمركز الأول (' + arDigits(bbScore) + ' نقطة) 🎉') : (head + 'فاز ' + (winnerObj ? winnerObj.name : 'الخصم') + ' (' + arDigits(bestVal) + ' نقطة)'));
  if($('bbStatus')) $('bbStatus').textContent = msg;
  bbSaveChallengeToServer();
  bbAddXp(bbScore);
  if(iWon && bbMode === 'friend') recordStoreGameWin('blockblast', true, gmOpponentFrom(bbPlayers));
  if(iWon && bbMode === 'friend') bbNoteChallengeWin();
  renderBlockBlastUI();
}

function renderBbVsBar(){
  var bar = $('bbVsBar');
  if(!bar || bbMode !== 'friend') return;
  if(me) bbScoresMap[me.code] = bbScore;
  var sorted = bbPlayers.slice().sort(function(a, b){
    return (bbScoresMap[b.code] || 0) - (bbScoresMap[a.code] || 0);
  });
  var topScore = sorted.length ? (bbScoresMap[sorted[0].code] || 0) : 0;
  bar.innerHTML = sorted.map(function(p){
    var sc = bbScoresMap[p.code] || 0;
    return gmPlayerChipHTML(p, {
      active: (sc > 0 && sc === topScore),
      extra: '(' + arDigits(sc) + ')' + (bbOutMap[p.code] ? ' 🧱' : '')
    });
  }).join('');
}

function bbClearEmptyBoardOnly(){
  bbGrid = [];
  for(var r = 0; r < 8; r++){
    var row = [];
    for(var c = 0; c < 8; c++) row.push(-1);
    bbGrid.push(row);
  }
}

function bbResetMatch(){
  bbCleanupDrag();
  bbClearEmptyBoardOnly();
  bbScore = 0;
  bbCombo = 0;
  bbComboLife = 0;
  bbRescueUsed = false;
  bbRoundCounted = false;
  bbOver = false;
  bbBoardFull = false;
  bbOutMap = {};
  bbWinCounted = false;
  bbHoverAnchor = null;
  bbRoundPrevBest = bbDaily ? bbGetDailyBest() : getBlockBlastBestScore();
  if($('bbOverCard')) $('bbOverCard').classList.add('hidden');
  bbRenderRankLine();
  bbApplySkin();
  if(bbDaily) bbSetupDailyBoard();
  bbRefillTray();
  if($('bbStatus')){
    $('bbStatus').textContent = (bbMode === 'friend')
      ? 'اجمع أكبر عدد نقاط خلال دقيقتين ⏱️!'
      : (bbDaily ? 'لوحة اليوم نفسها عند الجميع 📅 حاول تحقيق أعلى نتيجة!' : 'اسحب قطعة للوحة أو اضغط لتضعها');
  }
  bbRenderComboMeter();
  var bdEl = $('bbBoard'); if(bdEl) bdEl.classList.remove('critical');
}

function bbPreviewInfo(piece, r0, c0){
  if(!piece || r0 == null || c0 == null || !bbCanPlaceP(piece, r0, c0)) return null;
  if(piece.special === 'bomb' || piece.special === 'line'){
    var cl = {};
    bbSpecialArea(piece.special, r0, c0).forEach(function(k){ cl[k] = true; });
    var ps = {}; ps[r0 + '_' + c0] = true;
    return { prevSet: ps, clearRows: {}, clearCols: {}, clearCells: cl, color: piece.color };
  }
  var prevSet = {};
  piece.cells.forEach(function(pt){ prevSet[(r0 + pt[0]) + '_' + (c0 + pt[1])] = true; });
  var clearRows = {}, clearCols = {};
  for(var r = 0; r < 8; r++){
    var fullR = true;
    for(var c = 0; c < 8; c++){
      if(bbGrid[r][c] < 0 && !prevSet[r + '_' + c]){ fullR = false; break; }
    }
    if(fullR) clearRows[r] = true;
  }
  for(var c2 = 0; c2 < 8; c2++){
    var fullC = true;
    for(var r2 = 0; r2 < 8; r2++){
      if(bbGrid[r2][c2] < 0 && !prevSet[r2 + '_' + c2]){ fullC = false; break; }
    }
    if(fullC) clearCols[c2] = true;
  }
  return { prevSet: prevSet, clearRows: clearRows, clearCols: clearCols, color: piece.color };
}

function renderBlockBlastBoard(blastingMap){
  var boardEl = $('bbBoard');
  if(!boardEl) return;
  var activePiece = null, anc = null;
  if(bbDragState && bbDragState.anchor){
    activePiece = bbTray[bbDragState.slotIdx];
    anc = bbDragState.anchor;
  }else if(bbSelSlot >= 0 && bbHoverAnchor){
    activePiece = bbTray[bbSelSlot];
    anc = bbHoverAnchor;
  }
  var prev = (activePiece && anc) ? bbPreviewInfo(activePiece, anc.r, anc.c) : null;

  var html = '';
  for(var r = 0; r < 8; r++){
    for(var c = 0; c < 8; c++){
      var k = r + '_' + c;
      var val = bbGrid[r][c];
      var cls = 'bb-cell';
      if(blastingMap && blastingMap[k] != null){
        cls += ' filled bb-c' + blastingMap[k] + ' blasting';
      }else if(prev && prev.prevSet[k] && prev.clearCells){
        cls += ' filled bb-c' + prev.color + ' prev-ok';
      }else if(val >= 0){
        cls += ' filled bb-c' + val;
      }else if(prev && prev.prevSet[k]){
        cls += ' filled bb-c' + prev.color + ' prev-ok';
      }
      if(prev && (prev.clearRows[r] || prev.clearCols[c] || (prev.clearCells && prev.clearCells[k]))){
        cls += ' prev-clear';
      }
      html += '<div class="' + cls + '" data-r="' + r + '" data-c="' + c + '" onclick="onBbBoardClick(' + r + ',' + c + ')" onmouseenter="onBbBoardHover(' + r + ',' + c + ')"></div>';
    }
  }
  boardEl.innerHTML = html;
}

function renderBlockBlastTray(){
  var trayEl = $('bbTray');
  if(!trayEl) return;
  trayEl.innerHTML = bbTray.map(function(piece, idx){
    if(!piece){
      return '<div class="bb-slot used"></div>';
    }
    var fits = bbPieceFitsAnywhere(piece);
    var d = bbShapeDims(piece.cells);
    var map = {};
    piece.cells.forEach(function(pt){ map[pt[0] + '_' + pt[1]] = true; });
    var cellsHtml = '';
    for(var r = 0; r < d.rows; r++){
      for(var c = 0; c < d.cols; c++){
        var on = !!map[r + '_' + c];
        cellsHtml += '<span class="bb-mcell' + (on ? (' on bb-c' + piece.color) : '') + '"></span>';
      }
    }
    var isSel = (bbSelSlot === idx);
    var isDraggingThis = !!(bbDragState && bbDragState.slotIdx === idx);
    var cls = 'bb-slot' + (isSel ? ' sel' : '') + (!fits ? ' unfit' : '') + (piece.special ? ' rare' : '');
    var sty = isDraggingThis ? ' style="opacity:.25"' : '';
    var tag = piece.special ? '<span class="bb-rare-tag">' + BB_SPECIAL_INFO[piece.special].tag + '</span>' : '';
    return '<div class="' + cls + '"' + sty + ' onpointerdown="onBbSlotPointerDown(event,' + idx + ')">'
      + '<div class="bb-mini" style="grid-template-columns:repeat(' + d.cols + ',var(--bb-mc,14px))">' + cellsHtml + '</div>'
      + tag + '</div>';
  }).join('');
}

function renderBlockBlastUI(blastingMap){
  if($('bbScore')) $('bbScore').textContent = arDigits(bbScore);
  bbRenderComboMeter();
  if($('bbBest')) $('bbBest').textContent = arDigits(Math.max(bbScore, bbDaily ? bbGetDailyBest() : getBlockBlastBestScore()));
  if(bbMode === 'friend') renderBbVsBar();
  renderBlockBlastBoard(blastingMap);
  renderBlockBlastTray();
  gameBarSync('bb');
}

function bbAnchorForTap(piece, r, c){
  var d = bbShapeDims(piece.cells);
  var r0 = Math.max(0, Math.min(8 - d.rows, r - Math.floor((d.rows - 1) / 2)));
  var c0 = Math.max(0, Math.min(8 - d.cols, c - Math.floor((d.cols - 1) / 2)));
  if(bbCanPlaceP(piece, r0, c0)) return { r: r0, c: c0 };
  if(bbCanPlaceP(piece, r, c)) return { r: r, c: c };
  return null;
}

function onBbBoardHover(r, c){
  if(bbOver || bbBoardFull || bbSelSlot < 0 || bbDragState) return;
  var piece = bbTray[bbSelSlot];
  if(!piece) return;
  var anc = bbAnchorForTap(piece, r, c);
  var same = (anc && bbHoverAnchor && anc.r === bbHoverAnchor.r && anc.c === bbHoverAnchor.c) || (!anc && !bbHoverAnchor);
  if(!same){
    bbHoverAnchor = anc;
    renderBlockBlastBoard();
  }
}

function onBbBoardClick(r, c){
  if(bbOver || bbBoardFull || bbSelSlot < 0 || bbDragState) return;
  var piece = bbTray[bbSelSlot];
  if(!piece) return;
  var anc = bbAnchorForTap(piece, r, c);
  if(!anc){
    if(typeof tone === 'function' && soundOn()) tone(210, 0, 0.1, 0.1);
    return;
  }
  bbCommitPlace(bbSelSlot, anc.r, anc.c);
}

function bbCleanupDrag(){
  if(bbDragState && bbDragState.ghost && bbDragState.ghost.parentNode){
    bbDragState.ghost.parentNode.removeChild(bbDragState.ghost);
  }
  bbDragState = null;
}

function bbAnchorFromClientXY(piece, cx, cy){
  var boardEl = $('bbBoard');
  if(!boardEl || !piece) return null;
  var rect = boardEl.getBoundingClientRect();
  if(cx < rect.left - 34 || cx > rect.right + 34 || cy < rect.top - 34 || cy > rect.bottom + 34) return null;
  var pad = 6;
  var cellW = (rect.width - pad * 2) / 8;
  var cellH = (rect.height - pad * 2) / 8;
  var d = bbShapeDims(piece.cells);
  var cFloat = (cx - (rect.left + pad)) / cellW - d.cols / 2;
  var rFloat = (cy - (rect.top + pad)) / cellH - d.rows / 2;
  var r0 = Math.round(rFloat), c0 = Math.round(cFloat);
  if(bbCanPlaceP(piece, r0, c0)) return { r: r0, c: c0 };
  var best = null, bestDist = 999;
  for(var dr = -1; dr <= 1; dr++){
    for(var dc = -1; dc <= 1; dc++){
      var rr = r0 + dr, cc = c0 + dc;
      if(bbCanPlaceP(piece, rr, cc)){
        var dist = Math.hypot(rr - rFloat, cc - cFloat);
        if(dist < bestDist && dist <= 1.15){ bestDist = dist; best = { r: rr, c: cc }; }
      }
    }
  }
  return best;
}

function onBbSlotPointerDown(e, idx){
  if(bbOver || bbBoardFull || !bbTray[idx]) return;
  if(e.button && e.button !== 0) return;
  e.preventDefault();
  bbCleanupDrag();
  var piece = bbTray[idx];
  var isTouchEv = (e.pointerType === 'touch');
  var liftY = isTouchEv ? 76 : 0;

  var boardEl = $('bbBoard');
  var cellSz = boardEl ? Math.max(24, Math.floor((boardEl.getBoundingClientRect().width - 33) / 8)) : 34;
  var d = bbShapeDims(piece.cells);
  var map = {};
  piece.cells.forEach(function(pt){ map[pt[0] + '_' + pt[1]] = true; });

  var ghost = document.createElement('div');
  ghost.className = 'bb-ghost';
  ghost.style.gridTemplateColumns = 'repeat(' + d.cols + ',' + cellSz + 'px)';
  var gHtml = '';
  for(var r = 0; r < d.rows; r++){
    for(var c = 0; c < d.cols; c++){
      var on = !!map[r + '_' + c];
      gHtml += '<span class="bb-gcell' + (on ? (' on bb-c' + piece.color) : '') + '" style="width:' + cellSz + 'px;height:' + cellSz + 'px"></span>';
    }
  }
  ghost.innerHTML = gHtml;
  ghost.style.left = e.clientX + 'px';
  ghost.style.top = (e.clientY - liftY) + 'px';
  document.body.appendChild(ghost);

  bbDragState = {
    slotIdx: idx,
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    moved: false,
    liftY: liftY,
    ghost: ghost,
    anchor: bbAnchorFromClientXY(piece, e.clientX, e.clientY - liftY)
  };
  renderBlockBlastUI();
}

function bbEnsureGlobalDragListeners(){
  if(bbListenersReady) return;
  bbListenersReady = true;
  window.addEventListener('pointermove', function(e){
    if(!bbDragState || e.pointerId !== bbDragState.pointerId) return;
    var dx = e.clientX - bbDragState.startX, dy = e.clientY - bbDragState.startY;
    if(Math.hypot(dx, dy) > 8) bbDragState.moved = true;
    var gx = e.clientX, gy = e.clientY - bbDragState.liftY;
    bbDragState.ghost.style.left = gx + 'px';
    bbDragState.ghost.style.top = gy + 'px';
    var piece = bbTray[bbDragState.slotIdx];
    var newAnc = bbAnchorFromClientXY(piece, gx, gy);
    var oldAnc = bbDragState.anchor;
    var changed = (!newAnc && oldAnc) || (newAnc && !oldAnc) || (newAnc && oldAnc && (newAnc.r !== oldAnc.r || newAnc.c !== oldAnc.c));
    if(changed){
      bbDragState.anchor = newAnc;
      renderBlockBlastBoard();
    }
  }, { passive: true });

  var onEnd = function(e){
    if(!bbDragState || e.pointerId !== bbDragState.pointerId) return;
    var st = bbDragState;
    bbCleanupDrag();
    if(st.anchor && st.moved){
      bbCommitPlace(st.slotIdx, st.anchor.r, st.anchor.c);
    }else if(!st.moved){
      var tp = bbTray[st.slotIdx];
      if(tp && tp.special === 'rainbow' && bbSelSlot === st.slotIdx){
        bbCycleRainbow(tp);
        bbHoverAnchor = null;
        if($('bbStatus') && !bbOver) $('bbStatus').textContent = 'قطعة قوس قزح 🌈 غيّرت شكلها. اضغطها مرة أخرى لشكل آخر';
        renderBlockBlastUI();
        return;
      }
      bbSelSlot = (bbSelSlot === st.slotIdx) ? -1 : st.slotIdx;
      if(tp && tp.special && bbSelSlot >= 0){
        bbHoverAnchor = null;
        if($('bbStatus') && !bbOver) $('bbStatus').textContent = BB_SPECIAL_INFO[tp.special].hint;
        renderBlockBlastUI();
        return;
      }
      bbHoverAnchor = null;
      if($('bbStatus') && !bbOver){
        $('bbStatus').textContent = bbSelSlot >= 0 ? 'اضغط على المكان المناسب في اللوحة لوضع القطعة' : 'اسحب قطعة للوحة أو اضغط لتضعها';
      }
      renderBlockBlastUI();
    }else{
      renderBlockBlastUI();
    }
  };
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);
}

function bbCommitPlace(slotIdx, r0, c0){
  if(bbOver || bbBoardFull) return;
  var piece = bbTray[slotIdx];
  if(!piece || !bbCanPlaceP(piece, r0, c0)) return;
  bbTray[slotIdx] = null;
  bbSelSlot = -1;
  bbHoverAnchor = null;
  bbNoteRoundStart();

  var blastingMap = null, cleared = false;

  if(piece.special === 'bomb' || piece.special === 'line'){
    /* Rare pieces: wipe an area, full or empty */
    blastingMap = {};
    var hit = 0;
    bbSpecialArea(piece.special, r0, c0).forEach(function(k){
      var pr = +k.split('_')[0], pc = +k.split('_')[1];
      if(bbGrid[pr][pc] >= 0){ blastingMap[k] = bbGrid[pr][pc]; hit++; }
      bbGrid[pr][pc] = -1;
    });
    blastingMap[r0 + '_' + c0] = piece.color;
    cleared = true;
    bbCombo++;
    bbComboLife = BB_COMBO_LIFE;
    var spPts = (5 + hit * 3) * Math.max(1, bbCombo);
    bbScore += spPts;
    bbNoteSpecialUsed();
    playBbBoomSound(piece.special);
    bbShowPop(piece.special === 'bomb' ? ('بوم! 💣 +' + arDigits(spPts)) : ('صاعقة! ⚡ +' + arDigits(spPts)), bbCombo);
    if($('bbStatus')) $('bbStatus').textContent = (piece.special === 'bomb' ? 'القنبلة مسحت ' : 'الصاعقة مسحت ') + arDigits(hit) + ' مربع!' + (bbCombo > 1 ? (' كومبو ×' + arDigits(bbCombo) + ' 🔥') : '');
  }else{
    piece.cells.forEach(function(pt){
      bbGrid[r0 + pt[0]][c0 + pt[1]] = piece.color;
    });
    bbScore += piece.cells.length;

    var fullRows = [], fullCols = [];
    for(var r = 0; r < 8; r++){
      var okR = true;
      for(var c = 0; c < 8; c++) if(bbGrid[r][c] < 0){ okR = false; break; }
      if(okR) fullRows.push(r);
    }
    for(var c2 = 0; c2 < 8; c2++){
      var okC = true;
      for(var r2 = 0; r2 < 8; r2++) if(bbGrid[r2][c2] < 0){ okC = false; break; }
      if(okC) fullCols.push(c2);
    }
    var lines = fullRows.length + fullCols.length;

    if(lines > 0){
      cleared = true;
      bbCombo++;
      bbComboLife = BB_COMBO_LIFE;
      blastingMap = {};
      fullRows.forEach(function(rr){
        for(var cc = 0; cc < 8; cc++){
          blastingMap[rr + '_' + cc] = bbGrid[rr][cc];
          bbGrid[rr][cc] = -1;
        }
      });
      fullCols.forEach(function(cc2){
        for(var rr2 = 0; rr2 < 8; rr2++){
          if(bbGrid[rr2][cc2] >= 0) blastingMap[rr2 + '_' + cc2] = bbGrid[rr2][cc2];
          bbGrid[rr2][cc2] = -1;
        }
      });
      var mult = Math.max(1, bbCombo);
      var bonus = 10 * lines * lines * mult;
      var isEmpty = true;
      for(var er = 0; er < 8 && isEmpty; er++) for(var ec = 0; ec < 8; ec++) if(bbGrid[er][ec] >= 0){ isEmpty = false; break; }
      if(isEmpty) bonus += 300;
      bbScore += bonus;
      bbNoteLines(lines);
      playBbBlastSound(lines, bbCombo);
      var msg = isEmpty
        ? ('تصفير كامل للوحة! +' + arDigits(bonus) + ' 💥')
        : (lines > 1 ? ('تفجير رائع (' + arDigits(lines) + ' خطوط)! +' + arDigits(bonus) + ' 🔥') : ('تفجير خط! +' + arDigits(bonus) + ' ✨'));
      if(bbCombo > 1) msg += ' (كومبو ×' + arDigits(bbCombo) + ')';
      if($('bbStatus')) $('bbStatus').textContent = msg;
      bbShowPop(bbCombo > 1 ? ('كومبو ×' + arDigits(bbCombo)) : ('+' + arDigits(bonus)), bbCombo, isEmpty);
    }else{
      if(bbComboLife > 0){
        bbComboLife--;
        if(bbComboLife === 0) bbCombo = 0;
      }else{
        bbCombo = 0;
      }
      playBbPlaceSound();
      if($('bbStatus')){
        $('bbStatus').textContent = (bbCombo > 0)
          ? ('الكومبو ×' + arDigits(bbCombo) + ' بقي له ' + arDigits(bbComboLife) + ' حركة. فجّر خطًا لكي يكبر 🔥')
          : 'اسحب قطعة للوحة أو اضغط لتضعها';
      }
    }
  }
  if(cleared) bbNoteCombo(bbCombo);

  if(!bbDaily) saveBlockBlastBestScore(bbScore);
  if(bbMode === 'friend'){
    bbBroadcastMyScore(false);
  }

  if(bbTray.every(function(p){ return !p; })){
    bbRefillTray();
  }

  var canContinue = bbTray.some(function(p){ return p && bbPieceFitsAnywhere(p); });
  if(!canContinue && !bbRescueUsed){
    /* اللحظة الحرجة: one rescue bomb per board */
    bbRescueUsed = true;
    var slot = -1;
    for(var si2 = 0; si2 < 3; si2++){ if(!bbTray[si2]){ slot = si2; break; } }
    if(slot < 0) slot = 0;
    bbTray[slot] = bbSpecialPiece('bomb');
    canContinue = true;
    if($('bbStatus')) $('bbStatus').textContent = '⚠️ لحظة حرجة! جاءتك قنبلة 💣 تنقذك. ضعها أينما تريد';
    var bdc = $('bbBoard'); if(bdc) bdc.classList.add('critical');
    playBbCriticalSound();
  }else if(canContinue){
    var bdn = $('bbBoard'); if(bdn) bdn.classList.remove('critical');
  }
  if(!canContinue){
    if(bbMode === 'friend'){
      /* In the 2-minute challenge a full board ends your run: the score stays as it is
         (a fresh board each time let people pile up points without clearing lines). */
      bbBoardFull = true;
      bbCleanupDrag();
      bbSelSlot = -1;
      if(me) bbOutMap[me.code] = true;
      bbBroadcastMyScore(false);
      if($('bbStatus')) $('bbStatus').textContent = 'امتلأت لوحتك! نتيجتك ' + arDigits(bbScore) + ' نقطة، وننتظر انتهاء الوقت ⏱️';
      if(typeof tone === 'function' && soundOn()) tone(240, 0, 0.28, 0.14);
      bbMaybeEndEarly();
    }else{
      bbOver = true;
      var dayBestBefore = bbDaily ? bbGetDailyBest() : 0;
      bbNoteGameOver();
      var rankUp = bbAddXp(bbScore);
      bbSaveScoreToServer();
      bbShowOverCard(rankUp);
      if($('bbStatus')){
        $('bbStatus').textContent = bbDaily
          ? ('انتهى تحدي اليوم! نتيجتك ' + arDigits(bbScore) + (bbScore > dayBestBefore ? ' (أفضل نتيجة لك اليوم 🎉)' : (' وأفضل نتيجة لك اليوم ' + arDigits(dayBestBefore))))
          : ('انتهت اللعبة! نتيجتك: ' + arDigits(bbScore) + ' نقطة 🧱');
      }
      if(typeof tone === 'function' && soundOn()) tone(240, 0, 0.28, 0.14);
    }
  }

  renderBlockBlastUI(blastingMap);
  if(blastingMap){
    setTimeout(function(){ renderBlockBlastBoard(); }, 330);
  }
}

function restartBlockBlastGame(){
  if(bbMode === 'friend') return;
  if(bbDaily) bbRand = bbSeededRand(bbDailySeed());
  bbResetMatch();
  renderBlockBlastUI();
}

function exitBlockBlastGame(){
  if(bbMode === 'friend') bbBroadcastMyScore(true);
  bbCleanupDrag();
  cleanupBbChannel();
  bbOver = true;
  hideModal('bbPlayModal');
}

/* =========================================================
   GAME 7: الذاكرة (Memory Match) — Solo, vs Bot (Smart Memory),
   or vs Friend with Profile Avatars
   ========================================================= */
var MEM_ICONS = ['🍎','🚀','🦁','🌟','🎈','⚽','🚗','🍉','🦋','👑','🎁','💎'];

var memMode = 'solo', memLevel = 'easy', memSessionId = null, memMyIdx = 0;
var memPlayers = [], memCards = [], memFlipped = [], memTurn = 0, memScores = [0, 0], memMoves = 0;
var memLock = false, memOver = false, memStartTs = 0, memTimerInt = null;
var memBotMemory = {}, memBotTimer = null, memCh = null, memChReady = false, memSeq = 0;
var memLastPair = null; // in friend mode: the two mismatched cards just closed, so the peer always sees both even if the "both open" packet was lost

function cleanupMemChannel(){
  if(memTimerInt){ clearInterval(memTimerInt); memTimerInt = null; }
  if(memBotTimer){ clearTimeout(memBotTimer); memBotTimer = null; }
  memChReady = false;
  if(memCh && typeof db !== 'undefined' && db){
    try{ db.removeChannel(memCh); }catch(e){}
  }
  memCh = null;
}

function setupMemRealtimeChannel(sessId, isHost){
  cleanupMemChannel();
  if(!sessId || typeof db === 'undefined' || !db) return;
  memCh = db.channel('game_mem_' + sessId, { config: { broadcast: { self: false } } });
  memCh
    .on('broadcast', { event: 'mem_pkt' }, function(p){
      var d = p && p.payload;
      if(!d || d.sessionId !== memSessionId) return;
      if(d.type === 'mem_sync') memApplyRemoteState(d.state);
      else if(d.type === 'mem_ready' && memMyIdx === 0) memSendStateToFriend();
    })
    .subscribe(function(st){
      if(st === 'SUBSCRIBED'){
        memChReady = true;
        if(isHost){
          memSendStateToFriend();
        }else{
          try{ memCh.send({ type: 'broadcast', event: 'mem_pkt', payload: { type: 'mem_ready', sessionId: memSessionId } }); }catch(e){}
          if(memPlayers[0] && memPlayers[0].code) sendOneOffSig(memPlayers[0].code, { type: 'mem_ready', sessionId: memSessionId });
        }
      }
    });
}

function buildMemoryDeck(level){
  var pairs = (level === 'hard') ? 10 : (level === 'medium' ? 8 : 6);
  var chosen = MEM_ICONS.slice(0, pairs);
  var deck = [];
  chosen.forEach(function(icSym, i){
    deck.push({ id: i*2, sym: icSym, open: false, matched: false });
    deck.push({ id: i*2+1, sym: icSym, open: false, matched: false });
  });
  for(var j = deck.length - 1; j > 0; j--){
    var k = Math.floor(Math.random() * (j + 1));
    var t = deck[j]; deck[j] = deck[k]; deck[k] = t;
  }
  return deck;
}

function startSoloMemoryGame(level){
  cleanupMemChannel();
  memMode = 'solo';
  memLevel = level || 'easy';
  memSessionId = null;
  memMyIdx = 0;
  memPlayers = [gmMyPlayerInfo()];
  var lvlAr = memLevel === 'hard' ? 'صعب' : (memLevel === 'medium' ? 'متوسط' : 'سهل');
  $('memTitle').textContent = 'الذاكرة فردي (' + lvlAr + ') 🧠';
  hideModal('gamesModal');
  memResetStateOnly();
  showModal('memoryPlayModal');
  renderMemoryUI();
}

function startBotMemoryGame(level){
  cleanupMemChannel();
  memMode = 'bot';
  memLevel = level || 'easy';
  memSessionId = null;
  memMyIdx = 0;
  memPlayers = [gmMyPlayerInfo(), gmBotPlayerInfo(1, 'الروبوت')];
  var lvlAr = memLevel === 'hard' ? 'صعب' : (memLevel === 'medium' ? 'متوسط' : 'سهل');
  $('memTitle').textContent = 'الذاكرة ضد الروبوت (' + lvlAr + ') 🧠';
  hideModal('gamesModal');
  memResetStateOnly();
  showModal('memoryPlayModal');
  renderMemoryUI();
}

function startFriendMemoryGame(friendCode, sessId, isHost, roster){
  memMode = 'friend';
  memLevel = 'medium';
  memSessionId = sessId;
  memPlayers = roster || [gmMyPlayerInfo(), gmFriendPlayerInfo(friendCode)];
  var myC = me ? me.code : '';
  var foundIdx = memPlayers.findIndex(function(p){ return p.code === myC; });
  memMyIdx = foundIdx >= 0 ? foundIdx : (isHost ? 0 : 1);
  $('memTitle').textContent = 'الذاكرة مع ' + (namesByCode[friendCode] || 'صديق') + ' 🧠';
  memResetStateOnly();
  showModal('memoryPlayModal');
  renderMemoryUI();
  setupMemRealtimeChannel(sessId, isHost);
}

function memResetStateOnly(){
  if(memTimerInt){ clearInterval(memTimerInt); memTimerInt = null; }
  if(memBotTimer){ clearTimeout(memBotTimer); memBotTimer = null; }
  memCards = buildMemoryDeck(memLevel);
  memFlipped = [];
  memLastPair = null;
  memTurn = 0;
  memScores = [0, 0];
  memMoves = 0;
  memLock = false;
  memOver = false;
  memBotMemory = {};
  memStartTs = Date.now();
  memSeq++;
  if(memMode === 'solo'){
    memTimerInt = setInterval(function(){
      if(!memOver) renderMemoryPlayersBar();
    }, 1000);
  }
}

function memSendStateToFriend(){
  if(memMode !== 'friend' || !memSessionId) return;
  var pkt = {
    type: 'mem_sync',
    sessionId: memSessionId,
    state: {
      seq: memSeq,
      players: memPlayers,
      cards: memCards,
      flipped: memFlipped,
      lastPair: memLastPair || null,
      turn: memTurn,
      scores: memScores,
      over: memOver
    }
  };
  if(memCh && memChReady){
    try{ memCh.send({ type: 'broadcast', event: 'mem_pkt', payload: pkt }); }catch(e){}
  }
  memPlayers.forEach(function(p){
    if(p && p.code && (!me || p.code !== me.code)) sendOneOffSig(p.code, pkt);
  });
}

function memApplyRemoteState(st){
  if(!st) return;
  var inc = Number(st.seq || 0);
  if(inc && inc <= memSeq) return;
  memSeq = inc || (memSeq + 1);
  if(Array.isArray(st.players) && st.players.length) memPlayers = st.players;
  var lp = st.lastPair;
  // Did we already have both of the just-closed cards open? (check before we overwrite memCards)
  var hadBoth = !!(lp && lp.length === 2 && memCards[lp[0]] && memCards[lp[1]] && memCards[lp[0]].open && memCards[lp[1]].open);
  memCards = st.cards || memCards;
  memFlipped = st.flipped || [];
  memTurn = Number(st.turn || 0);
  memScores = Array.isArray(st.scores) ? gmNums(st.scores) : [0, 0];
  memOver = !!st.over;
  // The sender closed a mismatched pair. If we never saw both cards (the "both open" packet was
  // lost in fast play), reveal them here for a beat so this player always sees what was flipped.
  if(lp && lp.length === 2 && !hadBoth && memCards[lp[0]] && memCards[lp[1]]
     && !memCards[lp[0]].matched && !memCards[lp[1]].matched
     && memFlipped.indexOf(lp[0]) < 0 && memFlipped.indexOf(lp[1]) < 0){
    memCards[lp[0]].open = true;
    memCards[lp[1]].open = true;
    memLock = true;
    renderMemoryUI();
    (function(a, b, atSeq){
      setTimeout(function(){
        if(memSeq !== atSeq) return; // a newer state already arrived; let it win
        if(memCards[a]) memCards[a].open = false;
        if(memCards[b]) memCards[b].open = false;
        memLock = (memFlipped.length >= 2);
        renderMemoryUI();
      }, 900);
    })(lp[0], lp[1], memSeq);
    return;
  }
  memLock = (memFlipped.length >= 2);
  renderMemoryUI();
}

function memPairsLabel(n){
  if(n === 1) return 'زوج واحد';
  if(n === 2) return 'زوجان';
  return arDigits(n) + ' أزواج';
}
function renderMemoryPlayersBar(){
  var bar = $('memPlayersBar');
  if(!bar) return;
  if(memMode === 'solo'){
    var sec = Math.floor((Date.now() - memStartTs) / 1000);
    bar.innerHTML = gmPlayerChipHTML(memPlayers[0], {
      active: true,
      extra: '• المحاولات: ' + arDigits(memMoves) + ' • ⏱️ ' + arDigits(fmtDur(sec))
    });
  }else{
    bar.innerHTML = memPlayers.map(function(p, idx){
      return gmPlayerChipHTML(p, {
        active: (!memOver && memTurn === idx),
        extra: '(' + memPairsLabel(memScores[idx] || 0) + ')'
      });
    }).join('');
  }
}

function renderMemoryUI(){
  renderMemoryPlayersBar();
  var grid = $('memGrid');
  if(!grid) return;
  var cols = (memCards.length === 20) ? 5 : 4;
  grid.style.gridTemplateColumns = 'repeat(' + cols + ',minmax(0,1fr))';

  grid.innerHTML = memCards.map(function(c, idx){
    var isOpen = c.open || c.matched;
    var cls = 'mem-card' + (c.matched ? ' matched' : (isOpen ? ' open' : ''));
    var content = isOpen ? esc(c.sym) : '<span class="mem-q">' + (UI_LANG === 'ar' ? '؟' : '?') + '</span>';
    return '<button type="button" class="' + cls + '" onclick="onMemoryCardClick(' + idx + ')">' + content + '</button>';
  }).join('');

  if(memOver){
    if(memMode === 'solo'){
      var sec = Math.floor((Date.now() - memStartTs) / 1000);
      $('memStatus').textContent = 'مبروك! طابقت كل البطاقات في ' + arDigits(fmtDur(sec)) + ' 🎉';
    }else if(memScores[0] === memScores[1]){
      $('memStatus').textContent = 'تعادل! (' + arDigits(memScores[0]) + ' - ' + arDigits(memScores[1]) + ') 🤝';
    }else{
      var winIdx = memScores[0] > memScores[1] ? 0 : 1;
      var iWon = (winIdx === memMyIdx);
      $('memStatus').textContent = iWon
        ? ('مبروك! فزت بـ ' + arDigits(memScores[memMyIdx]) + ' أزواج 🎉')
        : ('فاز ' + (memPlayers[winIdx] ? memPlayers[winIdx].name : 'الخصم') + '!');
    }
  }else if(memMode === 'solo'){
    $('memStatus').textContent = 'اقلب بطاقتين متشابهتين';
  }else{
    var isMine = (memTurn === memMyIdx);
    $('memStatus').textContent = isMine ? 'دورك — اقلب بطاقتين' : ('دور ' + (memPlayers[memTurn] ? memPlayers[memTurn].name : 'الخصم') + '…');
  }
  gameBarSync('mem');
}

function onMemoryCardClick(idx){
  if(memOver || memLock) return;
  if(memMode !== 'solo' && memTurn !== memMyIdx) return;
  memFlipCard(idx, memMyIdx);
}

function memFlipCard(idx, playerIdx){
  var card = memCards[idx];
  if(!card || card.open || card.matched || memFlipped.indexOf(idx) >= 0) return;
  card.open = true;
  memFlipped.push(idx);
  memBotMemory[idx] = card.sym;
  playXoTapSound('X');
  memSeq++;
  renderMemoryUI();
  if(memMode === 'friend') memSendStateToFriend();

  if(memFlipped.length === 2){
    memLock = true;
    memMoves++;
    var i1 = memFlipped[0], i2 = memFlipped[1];
    var match = (memCards[i1].sym === memCards[i2].sym);

    setTimeout(function(){
      if(match){
        memCards[i1].matched = true;
        memCards[i2].matched = true;
        delete memBotMemory[i1];
        delete memBotMemory[i2];
        memScores[playerIdx] = (memScores[playerIdx] || 0) + 1;
        if(typeof tone === 'function' && soundOn()) tone(880, 0, 0.14, 0.11);
      }else{
        memCards[i1].open = false;
        memCards[i2].open = false;
        if(memMode !== 'solo') memTurn = (playerIdx === 0) ? 1 : 0;
        if(memMode === 'friend') memLastPair = [i1, i2];
      }
      memFlipped = [];
      memLock = false;
      memSeq++;

      if(memCards.every(function(c){ return c.matched; })){
        memOver = true;
        if(memTimerInt){ clearInterval(memTimerInt); memTimerInt = null; }
        var won = (memMode === 'friend') && (memScores[memMyIdx] > memScores[1 - memMyIdx]);
        if(won) recordStoreGameWin('memory', true, gmOpponentFrom(memPlayers));
      }

      renderMemoryUI();
      if(memMode === 'friend'){ memSendStateToFriend(); memLastPair = null; }
      if(!memOver && memMode === 'bot' && memTurn === 1){
        memBotTimer = setTimeout(memBotPlayStep, 650);
      }
    }, match ? 420 : 750);
  }
}

function memBotPlayStep(){
  if(memOver || memMode !== 'bot' || memTurn !== 1 || memLock) return;
  var closed = [];
  for(var i = 0; i < memCards.length; i++) if(!memCards[i].matched && !memCards[i].open) closed.push(i);
  if(closed.length < 2) return;

  var recallChance = (memLevel === 'hard') ? 0.85 : (memLevel === 'medium' ? 0.45 : 0.1);
  var pick1 = -1, pick2 = -1;

  if(Math.random() < recallChance){
    var bySym = {};
    Object.keys(memBotMemory).forEach(function(k){
      var idx = parseInt(k, 10);
      if(closed.indexOf(idx) >= 0){
        var s = memBotMemory[k];
        if(!bySym[s]) bySym[s] = [];
        bySym[s].push(idx);
      }
    });
    Object.keys(bySym).forEach(function(s){
      if(bySym[s].length >= 2 && pick1 < 0){
        pick1 = bySym[s][0];
        pick2 = bySym[s][1];
      }
    });
  }

  if(pick1 < 0){
    pick1 = closed[Math.floor(Math.random() * closed.length)];
    var sym1 = memCards[pick1].sym;
    if(Math.random() < recallChance){
      for(var j = 0; j < closed.length; j++){
        var cand = closed[j];
        if(cand !== pick1 && memBotMemory[cand] === sym1){ pick2 = cand; break; }
      }
    }
    if(pick2 < 0){
      var rest = closed.filter(function(x){ return x !== pick1; });
      pick2 = rest[Math.floor(Math.random() * rest.length)];
    }
  }

  memFlipCard(pick1, 1);
  setTimeout(function(){
    if(!memOver && memTurn === 1) memFlipCard(pick2, 1);
  }, 460);
}

function restartMemoryGame(){
  memResetStateOnly();
  renderMemoryUI();
  if(memMode === 'friend') memSendStateToFriend();
}

function exitMemoryGame(){
  cleanupMemChannel();
  memOver = true;
  hideModal('memoryPlayModal');
}

/* ===== تتبّع الأرقام (Number Tracking — a Schulte table) =====
   Colourful grid of 1..N*N in random spots; tap them in order before the countdown
   runs out; spots reshuffle every round. Western digits. Solo (this device) or
   versus a friend on the SAME layout — whoever finishes first wins. */
var ntN = 5, ntOrder = [], ntNext = 1, ntStartTs = 0, ntTimerInt = null, ntRunning = false;
var NT_LIMITS = { 4: 16, 5: 25, 6: 33 };   // seconds per level: one tile ≈ one second (4x4=16, 5x5=25; 6x6 kept at 33 per request though it has 36 tiles)
// --- versus-a-friend state (same layout, race to finish) ---
var ntMode = 'solo', ntSessionId = null, ntCh = null, ntChReady = false;
var ntPlayers = [], ntIsHost = false, ntFriendCode = null, ntFriendName = '';
var ntMyDone = false, ntMyOut = false, ntMyTime = 0, ntMyProg = 0;   // my result this round
var ntOppProg = 0, ntOppDone = false, ntOppOut = false, ntOppTime = 0; // friend's result
var ntDecided = false, ntCountInt = null, ntLastHostStart = 0;
function ntLimit(){ return NT_LIMITS[ntN] || 25; }
function ntTotal(){ return ntN * ntN; }
function ntBestKey(n){ return 'ourchat.numtrack.best.' + n; }
function ntGetBest(n){ var v = parseFloat(localStorage.getItem(ntBestKey(n)) || ''); return (isFinite(v) && v > 0) ? v : 0; }
function ntSetBest(n, sec){ try{ var b = ntGetBest(n); if(!b || sec < b) localStorage.setItem(ntBestKey(n), String(sec)); }catch(e){} }
function ntFmt(sec){ return Number(sec).toFixed(1); } // Western digits, one decimal
function ntStatusText(t){ var st = $('ntStatus'); if(st) st.textContent = t; }
// Rainbow: warm (1) → cool → pink (last), each tile its own colour. From orange to cyan the tile is light and its number dark: every number is at least 4.7:1.
function ntPaint(v){
  var h = Math.round(((v - 1) / Math.max(1, ntN * ntN - 1)) * 320), light = h > 16 && h < 204;
  return 'background:hsl(' + h + ',72%,' + (light ? 52 : 45) + '%)' + (light ? ';color:#101820;text-shadow:none' : '');
}
function numTrackShuffle(){
  var m = ntTotal(), a = [];
  for(var i = 1; i <= m; i++) a.push(i);
  for(var j = a.length - 1; j > 0; j--){ var k = Math.floor(Math.random() * (j + 1)); var t = a[j]; a[j] = a[k]; a[k] = t; }
  ntOrder = a;
}
function numTrackRender(){
  var grid = $('ntGrid'); if(!grid) return;
  grid.style.gridTemplateColumns = 'repeat(' + ntN + ',1fr)';
  grid.innerHTML = ntOrder.map(function(v, i){
    var done = v < ntNext;
    return '<button type="button" class="nt-tile' + (done ? ' done' : '') + '" data-i="' + i + '" style="' + ntPaint(v) + '" onclick="onNumTile(' + i + ')"><span class="noi18n">' + v + '</span></button>';
  }).join('');
  var best = ntGetBest(ntN), bEl = $('ntBest');
  if(bEl) bEl.textContent = best ? (ntFmt(best) + ' ث') : '—';
  var lv = $('ntLevels');
  if(lv){
    [].slice.call(lv.querySelectorAll('button')).forEach(function(b){ b.classList.toggle('on', Number(b.getAttribute('data-n')) === ntN); });
    lv.classList.toggle('nt-locked', ntMode === 'friend'); // level is fixed by host during a match
  }
  var bw = $('ntBestWrap'); if(bw) bw.classList.toggle('hidden', ntMode === 'friend');
  ntRenderOpp();
  ntPaintTimer(ntLimit());
  gameBarSync('nt');
}
function ntRenderOpp(){
  var el = $('ntOpp'); if(!el) return;
  if(ntMode !== 'friend'){ el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  var nm = ntFriendName || 'صاحبك';
  var state = ntOppDone ? ('أنهى في ' + ntFmt(ntOppTime) + ' ث ✓')
    : (ntOppOut ? ('توقّف عند ' + ntOppProg + '/' + ntTotal()) : (ntOppProg + '/' + ntTotal()));
  el.innerHTML = '<span class="nt-opp-nm noi18n">' + esc(nm) + '</span><span class="nt-opp-pr noi18n">' + esc(state) + '</span>';
}
function ntPaintTimer(remain){
  var lim = ntLimit();
  var tEl = $('ntTimer'); if(tEl) tEl.textContent = String(Math.max(0, Math.ceil(remain)));
  var fill = $('ntBarFill');
  if(fill){ fill.style.width = Math.max(0, Math.min(100, (remain / lim) * 100)) + '%'; fill.classList.toggle('low', remain <= lim * 0.25); }
}
function ntStopTimer(){ if(ntTimerInt){ clearInterval(ntTimerInt); ntTimerInt = null; } }
function ntTick(){
  if(!ntRunning) return;
  var remain = ntLimit() - (Date.now() - ntStartTs) / 1000;
  if(remain <= 0){ ntPaintTimer(0); numTrackTimeout(); return; }
  ntPaintTimer(remain);
}
function numTrackTimeout(){
  ntRunning = false; ntStopTimer();
  if(typeof tone === 'function' && soundOn()) tone(220, 0, 0.18, 0.09);
  if(ntMode === 'friend'){
    ntMyOut = true; ntMyDone = false; ntMyProg = ntNext - 1;
    ntSendPkt({ t: 'out', prog: ntMyProg });
    ntStatusText('انتهى وقتك ⏱️');
    ntDecideIfDone();
  }else{
    ntStatusText('انتهى الوقت! جرّب مرة أخرى ⏱️');
  }
  gameBarSync('nt');
}
function onNumTile(i){
  if(ntMode === 'friend'){ if(!ntRunning) return; }       // only during the race
  else if(!ntRunning && ntNext > 1) return;               // solo round already ended
  var v = ntOrder[i];
  var grid = $('ntGrid'), tile = grid && grid.querySelector('.nt-tile[data-i="' + i + '"]');
  if(v !== ntNext){
    if(tile){ tile.classList.remove('bad'); void tile.offsetWidth; tile.classList.add('bad'); }
    if(typeof playXoTapSound === 'function') playXoTapSound('O');
    return;
  }
  if(ntMode !== 'friend' && ntNext === 1){ // solo: the first correct tap starts the clock
    ntStartTs = Date.now(); ntRunning = true;
    ntStopTimer(); ntTimerInt = setInterval(ntTick, 100);
  }
  if(tile) tile.classList.add('done');
  if(typeof playXoTapSound === 'function') playXoTapSound('X');
  ntNext++;
  if(ntNext <= ntTotal()) ntStatusText('التالي: ' + ntNext);
  if(ntMode === 'friend') ntSendPkt({ t: 'prog', prog: ntNext - 1 });
  if(ntNext > ntTotal()){
    ntRunning = false; ntStopTimer();
    var sec = (Date.now() - ntStartTs) / 1000;
    if(typeof tone === 'function' && soundOn()) tone(880, 0, 0.14, 0.11);
    if(ntMode === 'friend'){
      ntMyDone = true; ntMyTime = sec; ntMyProg = ntTotal();
      ntSendPkt({ t: 'done', time: sec });
      ntStatusText('أنهيت في ' + ntFmt(sec) + ' ث — بانتظار صاحبك');
      ntDecideIfDone();
    }else{
      var prevBest = ntGetBest(ntN);
      ntSetBest(ntN, sec);
      ntStatusText((!prevBest || sec < prevBest) ? ('رقم قياسي! ' + ntFmt(sec) + ' ث 🎉') : ('أحسنت! ' + ntFmt(sec) + ' ث'));
      var bEl2 = $('ntBest'); if(bEl2) bEl2.textContent = ntFmt(ntGetBest(ntN)) + ' ث';
    }
  }
  gameBarSync('nt');
}
function numTrackSetLevel(n){
  if(ntMode === 'friend') return;                         // level is host-fixed during a match
  ntN = (n === 4 || n === 6) ? n : 5; restartNumTrackGame();
}
function restartNumTrackGame(){
  if(ntMode === 'friend'){ requestNtRematch(); return; }
  ntStopTimer();
  ntRunning = false; ntNext = 1; ntStartTs = 0;
  numTrackShuffle();
  ntStatusText('اضغط 1 للبدء');
  numTrackRender();
}
function startNumTrackGame(){
  ntMode = 'solo'; ntSessionId = null; ntFriendCode = null;
  cleanupNtChannel();
  if(typeof hideModal === 'function') hideModal('gamesModal');
  var h = $('ntHdrTitle'); if(h) h.textContent = 'تتبّع الأرقام 🔢';
  restartNumTrackGame();
  showModal('numTrackModal');
}
function exitNumTrackGame(){
  if(ntMode === 'friend') ntSendPkt({ t: 'exit' });
  ntStopTimer(); if(ntCountInt){ clearInterval(ntCountInt); ntCountInt = null; }
  ntRunning = false;
  cleanupNtChannel();
  hideModal('numTrackModal');
}

/* ---------- تتبّع الأرقام: versus a friend (same layout, race) ---------- */
function cleanupNtChannel(){
  if(ntCountInt){ clearInterval(ntCountInt); ntCountInt = null; }
  ntChReady = false;
  if(ntCh && typeof db !== 'undefined' && db){ try{ db.removeChannel(ntCh); }catch(e){} }
  ntCh = null;
}
function startFriendNumTrackGame(friendCode, sessId, isHost, roster){
  ntMode = 'friend';
  ntSessionId = sessId;
  ntIsHost = !!isHost;
  ntFriendCode = friendCode;
  ntFriendName = namesByCode[friendCode] || rpName(friendCode) || 'صاحبك';
  ntPlayers = roster || [gmMyPlayerInfo(), gmFriendPlayerInfo(friendCode)];
  if(!(ntN === 4 || ntN === 6)) ntN = 5;
  ntResetFriendRound();
  var h = $('ntHdrTitle'); if(h) h.textContent = 'تتبّع الأرقام مع ' + ntFriendName + ' 🔢';
  if(typeof hideModal === 'function') hideModal('gamesModal');
  showModal('numTrackModal');
  numTrackShuffle();
  numTrackRender();
  ntStatusText('جارٍ التهيئة…');
  setupNtRealtimeChannel(sessId, isHost);
}
function ntResetFriendRound(){
  ntStopTimer(); if(ntCountInt){ clearInterval(ntCountInt); ntCountInt = null; }
  ntRunning = false; ntNext = 1; ntStartTs = 0;
  ntMyDone = false; ntMyOut = false; ntMyTime = 0; ntMyProg = 0;
  ntOppProg = 0; ntOppDone = false; ntOppOut = false; ntOppTime = 0;
  ntDecided = false;
}
function setupNtRealtimeChannel(sessId, isHost){
  cleanupNtChannel();
  if(!sessId || typeof db === 'undefined' || !db) return;
  ntCh = db.channel('game_nt_' + sessId, { config: { broadcast: { self: false } } });
  ntCh
    .on('broadcast', { event: 'nt_pkt' }, function(p){ ntHandlePkt(p && p.payload); })
    .subscribe(function(st){
      if(st === 'SUBSCRIBED'){
        ntChReady = true;
        if(!isHost) ntSendPkt({ t: 'ready' });   // guest tells host it is in; host builds the round
      }
    });
}
function ntSendPkt(obj){
  if(ntMode !== 'friend' || !ntSessionId || !obj) return;
  obj.sessionId = ntSessionId; obj.from = me ? me.code : '';
  if(ntCh && ntChReady){ try{ ntCh.send({ type: 'broadcast', event: 'nt_pkt', payload: obj }); }catch(e){} }
  if(ntFriendCode && (!me || ntFriendCode !== me.code)) sendOneOffSig(ntFriendCode, { type: 'nt_pkt', pkt: obj });
}
function ntHandlePkt(d){
  if(!d || ntMode !== 'friend' || !ntSessionId || d.sessionId !== ntSessionId) return;
  if(me && d.from && d.from === me.code) return; // ignore echoes of my own packets
  switch(d.t){
    case 'ready':
      if(ntIsHost && Date.now() - ntLastHostStart > 4000) ntHostStartRound();
      break;
    case 'start':
      ntN = (d.n === 4 || d.n === 6) ? d.n : 5;
      if(Array.isArray(d.order) && d.order.length) ntOrder = gmNums(d.order);
      ntResetFriendRound();
      numTrackRender();
      ntStatusText('استعدّ…');
      break;
    case 'go':
      if(ntCountInt || ntRunning) break; // already starting/racing
      ntBeginCountdown();
      break;
    case 'prog':
      ntOppProg = Number(d.prog || 0); ntRenderOpp();
      break;
    case 'done':
      ntOppDone = true; ntOppTime = Number(d.time || 0); ntOppProg = ntTotal(); ntRenderOpp(); ntDecideIfDone();
      break;
    case 'out':
      ntOppOut = true; ntOppProg = Number(d.prog || 0); ntRenderOpp(); ntDecideIfDone();
      break;
    case 'rematch':
      if(ntIsHost && Date.now() - ntLastHostStart > 1500) ntHostStartRound();
      break;
    case 'exit':
      ntRunning = false; ntStopTimer(); if(ntCountInt){ clearInterval(ntCountInt); ntCountInt = null; }
      ntDecided = true;
      ntStatusText('غادر صاحبك اللعبة');
      gameOtherLeft('nt');
      break;
  }
}
function ntHostStartRound(){
  if(!ntIsHost) return;
  ntLastHostStart = Date.now();
  ntResetFriendRound();
  numTrackShuffle();
  numTrackRender();
  ntSendPkt({ t: 'start', order: ntOrder, n: ntN });
  ntStatusText('استعدّ…');
  // give the guest a moment to adopt the same grid, then both count down together
  setTimeout(function(){ ntSendPkt({ t: 'go' }); ntBeginCountdown(); }, 500);
}
function ntBeginCountdown(){
  if(ntCountInt){ clearInterval(ntCountInt); ntCountInt = null; }
  ntRunning = false; ntNext = 1;
  numTrackRender();
  var n = 3;
  ntStatusText('استعدّ… ' + n);
  if(typeof tone === 'function' && soundOn()) tone(440, 0, 0.08, 0.06);
  ntCountInt = setInterval(function(){
    n--;
    if(n > 0){ ntStatusText('استعدّ… ' + n); if(typeof tone === 'function' && soundOn()) tone(440, 0, 0.08, 0.06); }
    else{ clearInterval(ntCountInt); ntCountInt = null; ntBeginRace(); }
  }, 1000);
}
function ntBeginRace(){
  ntRunning = true; ntNext = 1; ntStartTs = Date.now();
  ntStopTimer(); ntTimerInt = setInterval(ntTick, 100);
  ntStatusText('ابدأ! 🏁');
  if(typeof tone === 'function' && soundOn()) tone(880, 0, 0.12, 0.09);
  ntPaintTimer(ntLimit());
}
function ntDecideIfDone(){
  if(ntMode !== 'friend' || ntDecided) return;
  if(!((ntMyDone || ntMyOut) && (ntOppDone || ntOppOut))) return;
  ntDecided = true;
  ntRunning = false; ntStopTimer();
  var res;
  if(ntMyDone && ntOppDone) res = (ntMyTime < ntOppTime) ? 'win' : (ntMyTime > ntOppTime ? 'lose' : 'draw');
  else if(ntMyDone) res = 'win';
  else if(ntOppDone) res = 'lose';
  else res = (ntMyProg > ntOppProg) ? 'win' : (ntMyProg < ntOppProg ? 'lose' : 'draw');
  if(res === 'win'){
    ntStatusText('فزت! 🎉'); if(typeof tone === 'function' && soundOn()) tone(988, 0, 0.16, 0.12);
    recordStoreGameWin('numtrack', true, ntFriendCode);
  }
  else if(res === 'lose') ntStatusText('فاز صاحبك هذه الجولة');
  else ntStatusText('تعادل! 🤝');
  ntRenderOpp();
  gameBarSync('nt');
}
function requestNtRematch(){
  if(ntMode !== 'friend') return;
  if(ntIsHost){ ntHostStartRound(); }
  else{ ntSendPkt({ t: 'rematch' }); ntStatusText('طلبت جولة جديدة… بانتظار صاحبك'); }
}

/* ---------- «تحدياتي»: your results against friends in every game + Block Blast board ---------- */
var mcTab = 'friends', mcBbKind = 'solo', mcBbPeriod = 'day', mcLoadSeq = 0;

function mcCanUseServer(){
  return !!(me && !isGuestMode && typeof db !== 'undefined' && db && db.rpc);
}
/* Block Blast solo / daily game over: keep your best of the day on the server for the board */
function bbSaveScoreToServer(){
  if(!mcCanUseServer() || bbMode === 'friend' || !(bbScore > 0)) return;
  try{ db.rpc('submit_bb_score', { p_kind: bbDaily ? 'daily' : 'solo', p_score: bbScore }).then(function(){ bbShowFriendsPlace(); }, function(){}); }catch(e){}
}
/* End of a 2-minute friend challenge: each phone saves its own score */
function bbSaveChallengeToServer(){
  if(!mcCanUseServer() || bbMode !== 'friend' || !bbSessionId) return;
  var roster = (bbPlayers || []).filter(function(p){ return p && !p.isBot && p.code; })
    .slice(0, 4).map(function(p){ return { code: p.code, name: String(p.name || '').slice(0, 40) }; });
  if(roster.length < 2) return;
  try{ db.rpc('record_bb_challenge', { p_session: bbSessionId, p_roster: roster, p_score: bbScore }).then(function(){}, function(){}); }catch(e){}
}

function openMyChallenges(tab){
  if(!$('gamesModal')) return;
  if(!$('gamesModal').classList.contains('on')){ renderStoreGamesList(); showModal('gamesModal'); }
  showGamesStep('mine');
  mcSetTab(tab || mcTab);
}
function mcSetTab(tab){
  mcTab = (tab === 'bb') ? 'bb' : 'friends';
  document.querySelectorAll('#mcTabs button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-tab') === mcTab); });
  if(mcTab === 'bb') mcRenderBb(); else mcRenderFriends();
}
function mcName(code, fallback){
  if(me && code === me.code) return appWords('أنت');
  return (typeof namesByCode !== 'undefined' && namesByCode[code]) || fallback || 'صديق';
}
function mcAvatar(code){
  var u = '';
  try{ u = (typeof getAvatar === 'function') ? getAvatar(code) : ''; }catch(e){}
  return '<img class="mc-av" src="' + esc(u || '') + '" alt="">';
}
function mcAgo(ts){
  var t = new Date(ts).getTime(); if(!t) return '';
  var m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if(m < 2) return 'الآن';
  if(m < 60) return 'قبل ' + arDigits(m) + ' دقيقة';
  var h = Math.round(m / 60);
  if(h < 24) return h === 1 ? 'قبل ساعة' : (h === 2 ? 'قبل ساعتين' : 'قبل ' + arDigits(h) + ' ساعات');
  var d = Math.round(h / 24);
  return d === 1 ? 'أمس' : (d === 2 ? 'قبل يومين' : 'قبل ' + arDigits(d) + ' أيام');
}
function mcGameLabel(id){
  var info = (typeof GAME_WIN_INFO !== 'undefined') ? GAME_WIN_INFO[id] : null;
  return info ? (info[0] + ' ' + info[1]) : gameTitleById(id);
}
function mcMsg(txt){ return '<div class="mc-empty">' + txt + '</div>'; }
function mcSignedOutMsg(){ return mcMsg('سجّل دخولك بحسابك لكي تُحفظ نتائجك مع أصحابك 🏆'); }

async function mcRenderFriends(){
  var box = $('mcBody'); if(!box) return;
  if(!mcCanUseServer()){ box.innerHTML = mcSignedOutMsg(); return; }
  var seq = ++mcLoadSeq;
  box.innerHTML = mcMsg('لحظة…');
  var r1, r2;
  try{
    var res = await Promise.all([db.rpc('get_my_rivals'), db.rpc('get_my_matches', { p_limit: 30 })]);
    r1 = res[0]; r2 = res[1];
  }catch(e){ r1 = { error: e }; }
  if(seq !== mcLoadSeq || mcTab !== 'friends') return;
  if(!r1 || r1.error || !r2 || r2.error){ box.innerHTML = mcMsg('لم أستطع جلب النتائج الآن. حاول بعد قليل.'); return; }
  var rivals = r1.data || [], matches = r2.data || [];
  if(!rivals.length){
    box.innerHTML = mcMsg('لم تلعب مع أصحابك حتى الآن.<br>اختر لعبة واضغط «اللعب مع الأصدقاء»، وسيُحفظ هنا كل فوز وخسارة 🎮');
    return;
  }
  var h = '<div class="mc-h">🤜🤛 النتيجة مع كل صديق</div>';
  h += rivals.map(function(x){
    var nm = mcName(x.other_code);
    var lead = x.my_wins > x.their_wins ? 'النتيجة لصالحك 💪' : (x.my_wins < x.their_wins ? ('النتيجة لصالح \u2068' + esc(nm) + '\u2069') : 'تعادل');
    return '<div class="mc-row">' + mcAvatar(x.other_code)
      + '<div class="mc-main"><div class="mc-name"' + dirAttr(nm) + '>' + esc(nm) + '</div><div class="mc-meta"><span>' + lead + '</span> · <span>آخر لعبة ' + esc(mcAgo(x.last_at)) + '</span></div></div>'
      + '<div class="mc-vs"><span class="w">' + arDigits(x.my_wins) + '</span><span>-</span><span class="l">' + arDigits(x.their_wins) + '</span></div>'
      + '</div>';
  }).join('');
  if(matches.length){
    h += '<div class="mc-h">🕘 آخر المباريات</div>';
    h += matches.slice(0, 15).map(function(m){
      var nm = mcName(m.other_code);
      return '<div class="mc-row">' + mcAvatar(m.other_code)
        + '<div class="mc-main"><div class="mc-name"' + dirAttr(nm) + '>' + esc(nm) + '</div><div class="mc-meta"><span class="app-word">' + esc(mcGameLabel(m.game)) + '</span> · <span>' + esc(mcAgo(m.at)) + '</span></div></div>'
        + (m.won ? '<span class="mc-tag w">فزت</span>' : '<span class="mc-tag l">خسرت</span>')
        + '</div>';
    }).join('');
  }
  box.innerHTML = h;
}

function mcSetBb(kind, period){
  if(kind) mcBbKind = kind;
  if(period) mcBbPeriod = period;
  mcRenderBb();
}
async function mcRenderBb(){
  var box = $('mcBody'); if(!box) return;
  if(!mcCanUseServer()){ box.innerHTML = mcSignedOutMsg(); return; }
  var seq = ++mcLoadSeq;
  var segBtn = function(fn, val, cur, label){
    return '<button type="button" class="' + (val === cur ? 'on' : '') + '" onclick="' + fn + '">' + label + '</button>';
  };
  var head = '<div class="mc-sub">'
    + '<div class="seg">' + segBtn("mcSetBb('solo')", 'solo', mcBbKind, 'اللعب الفردي') + segBtn("mcSetBb('daily')", 'daily', mcBbKind, 'تحدي اليوم') + '</div>'
    + '<div class="seg">' + segBtn("mcSetBb(null,'day')", 'day', mcBbPeriod, 'اليوم') + segBtn("mcSetBb(null,'week')", 'week', mcBbPeriod, 'هالأسبوع') + '</div>'
    + '</div>';
  box.innerHTML = head + mcMsg('لحظة…');
  var r1, r2;
  try{
    var res = await Promise.all([
      db.rpc('get_bb_leaderboard', { p_kind: mcBbKind, p_period: mcBbPeriod }),
      db.rpc('get_my_bb_challenges', { p_limit: 10 })
    ]);
    r1 = res[0]; r2 = res[1];
  }catch(e){ r1 = { error: e }; }
  if(seq !== mcLoadSeq || mcTab !== 'bb') return;
  if(!r1 || r1.error || !r2 || r2.error){ box.innerHTML = head + mcMsg('لم أستطع جلب الترتيب الآن. حاول بعد قليل.'); return; }
  var board = r1.data || [], chs = r2.data || [];
  var medal = ['🥇', '🥈', '🥉'];
  var h = head + '<div class="mc-h">🏆 ترتيبك بين أصحابك ' + (mcBbPeriod === 'week' ? 'هالأسبوع' : 'اليوم') + '</div>';
  if(!board.length){
    h += mcMsg('لم يلعب أحد ' + (mcBbKind === 'daily' ? 'تحدي اليوم' : 'بلوك بلاست') + (mcBbPeriod === 'week' ? ' هذا الأسبوع' : ' اليوم') + ' حتى الآن. كن أول من يلعب 🧱');
  }else{
    h += board.map(function(x, i){
      return '<div class="mc-row' + (x.is_me ? ' me' : '') + '"><span class="mc-rank">' + (medal[i] || arDigits(i + 1)) + '</span>' + mcAvatar(x.code)
        + '<div class="mc-main"><div class="mc-name">' + esc(mcName(x.code)) + '</div></div>'
        + '<span class="mc-score">' + arDigits(x.score) + '</span></div>';
    }).join('');
    if(board.length === 1 && board[0].is_me) h += mcMsg('ادعُ أصحابك ليلعبوا ويظهروا في الترتيب معك 💪');
  }
  if(chs.length){
    h += '<div class="mc-h">⏱️ آخر تحدياتك (دقيقتين)</div>';
    h += chs.map(function(c){
      var scores = c.scores || {}, roster = Array.isArray(c.roster) ? c.roster : [];
      var rows = roster.map(function(p){ return { code: p.code, name: p.name, sc: scores[p.code] }; });
      rows.sort(function(a, b){ return (b.sc == null ? -1 : b.sc) - (a.sc == null ? -1 : a.sc); });
      var top = rows.length && rows[0].sc != null ? rows[0].sc : null;
      var tie = top != null && rows.filter(function(r){ return r.sc === top; }).length > 1;
      var myWin = !tie && me && rows.length && rows[0].code === me.code;
      var line = rows.map(function(r){
        return esc(mcName(r.code, r.name)) + ' ' + (r.sc == null ? '…' : arDigits(r.sc));
      }).join(' · ');
      return '<div class="mc-row"><div class="mc-main"><div class="mc-name">' + line + '</div><div class="mc-meta">' + esc(mcAgo(c.at)) + '</div></div>'
        + (tie ? '<span class="mc-tag l">تعادل</span>' : (myWin ? '<span class="mc-tag w">فزت</span>' : '<span class="mc-tag l">خسرت</span>'))
        + '</div>';
    }).join('');
    h += '<div class="mc-meta" style="text-align:center">«…» يعني أن اللاعب لم يحفظ نتيجته (ربما ليس لديه آخر تحديث).</div>';
  }
  box.innerHTML = h;
}

/* ---------- Block Blast: ranks, «قربت من رقمك» and block looks ---------- */
var BB_RANKS = [
  { name: 'مبتدئ', ic: '🌱', xp: 0 },
  { name: 'هاوي', ic: '🎯', xp: 2000 },
  { name: 'ماهر', ic: '⚡', xp: 6000, skin: 'candy' },
  { name: 'محترف', ic: '🔥', xp: 15000, skin: 'gems' },
  { name: 'خبير', ic: '💎', xp: 35000 },
  { name: 'بطل', ic: '🏆', xp: 70000, skin: 'neon' },
  { name: 'أسطورة', ic: '👑', xp: 150000, skin: 'gold' }
];
var BB_SKINS = [
  { id: 'classic', name: '🧱 الأصلي', rank: 0 },
  { id: 'candy', name: '🍬 حلاوة', rank: 2 },
  { id: 'gems', name: '💎 جواهر', rank: 3 },
  { id: 'neon', name: '🌌 نيون', rank: 5 },
  { id: 'gold', name: '👑 ذهبي', rank: 6 }
];
function bbGetXp(){
  var st = bbGetStats();
  /* first time: start players who already played from their best score, so nobody starts from zero */
  if(!st.xpSeeded){ st.xp = Math.max(st.xp || 0, getBlockBlastBestScore()); st.xpSeeded = 1; bbSaveStats(st); }
  return st.xp || 0;
}
function bbRankInfo(xp){
  var i = 0;
  while(i + 1 < BB_RANKS.length && xp >= BB_RANKS[i + 1].xp) i++;
  var cur = BB_RANKS[i], next = BB_RANKS[i + 1] || null;
  var pct = next ? Math.max(0, Math.min(100, Math.round((xp - cur.xp) * 100 / (next.xp - cur.xp)))) : 100;
  return { idx: i, cur: cur, next: next, left: next ? (next.xp - xp) : 0, pct: pct };
}
/* Add the round's points to your rank. Returns the new rank if you just went up, else null. */
function bbAddXp(points){
  points = Math.max(0, Math.min(200000, parseInt(points, 10) || 0));
  if(!points || isGuestMode || !bbStatsKey()) return null;
  var before = bbRankInfo(bbGetXp());
  var st = bbGetStats(); st.xp = (st.xp || 0) + points; bbSaveStats(st);
  var after = bbRankInfo(st.xp);
  bbRenderRankLine();
  if(after.idx > before.idx){
    var sk = after.cur.skin ? BB_SKINS.find(function(x){ return x.id === after.cur.skin; }) : null;
    if(typeof toast === 'function') toast('🎖️ رتبة جديدة: ' + after.cur.ic + ' ' + after.cur.name + (sk ? ' وفتحت شكل القطع «' + sk.name + '»' : ''), 'ok');
    return after;
  }
  return null;
}
function bbRankMeterHTML(r){
  return '<span class="bb-meter"><i style="width:' + r.pct + '%"></i></span>';
}
function bbRenderRankLine(){
  var el = $('bbRankLine'); if(!el) return;
  if(isGuestMode || !bbStatsKey()){ el.classList.add('hidden'); return; }
  var r = bbRankInfo(bbGetXp());
  el.innerHTML = '<span>' + r.cur.ic + ' <b>' + esc(r.cur.name) + '</b></span>' + bbRankMeterHTML(r)
    + '<span>' + (r.next ? ('باقي ' + arDigits(r.left) + ' لـ«' + esc(r.next.name) + '»') : 'أعلى رتبة 👑') + '</span>';
  el.classList.remove('hidden');
}
function bbShowOverCard(rankUp){
  var el = $('bbOverCard'); if(!el) return;
  var prev = bbRoundPrevBest || 0, sc = bbScore, msg, cls = '';
  if(prev <= 0) msg = 'أول نتيجة لك! حاول أن تكسرها في الجولة القادمة 💪';
  else if(sc > prev){ msg = '🎉 رقم قياسي جديد! كسرت رقمك (' + arDigits(prev) + ')'; cls = ' rec'; }
  else if(sc === prev) msg = 'تعادلت مع رقمك القياسي! نقطة واحدة أخرى وتكسره 🔥';
  else if(sc >= prev * 0.7) msg = 'اقتربت كثيرًا! بقي ' + arDigits(prev - sc + 1) + ' نقطة لتكسر رقمك (' + arDigits(prev) + ') 🔥';
  else msg = 'رقمك القياسي ' + arDigits(prev) + '. الجولة القادمة أفضل 💪';
  var pct = prev > 0 ? Math.min(100, Math.round(sc * 100 / prev)) : 100;
  var r = bbRankInfo(bbGetXp());
  var h = '<div class="bb-over-small">' + (bbDaily ? 'نتيجتك في تحدي اليوم' : 'نتيجتك') + '</div>'
    + '<div class="bb-over-score">' + arDigits(sc) + '</div>'
    + '<div class="bb-over-msg' + cls + '">' + msg + '</div>'
    + (prev > 0 && sc <= prev ? '<span class="bb-meter"><i style="width:' + pct + '%"></i></span>' : '')
    + '<div class="bb-over-small">' + (rankUp ? '🎖️ وصلت رتبة ' : 'رتبتك ') + r.cur.ic + ' ' + esc(r.cur.name)
    + (r.next ? ' · باقي ' + arDigits(r.left) + ' نقطة لـ«' + esc(r.next.name) + '»' : '') + '</div>'
    + '<div class="bb-over-small" id="bbOverFriends"></div>'
    + '<button type="button" class="m-btn success lg full" onclick="restartBlockBlastGame()">🔁 جولة ثانية</button>'
    + (mcCanUseServer() ? '<button type="button" class="m-btn ghost sm full" onclick="bbOpenBoardFromGame()">🏆 ترتيبك بين أصحابك</button>' : '');
  el.innerHTML = h;
  el.classList.remove('hidden');
  try{ el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }catch(e){}
}
function bbOpenBoardFromGame(){
  mcBbKind = bbDaily ? 'daily' : 'solo'; mcBbPeriod = 'day';
  exitBlockBlastGame();
  openMyChallenges('bb');
}
/* After the score is saved, tell the player where they stand today among friends */
function bbShowFriendsPlace(){
  if(!mcCanUseServer()) return;
  var kind = bbDaily ? 'daily' : 'solo';
  try{
    db.rpc('get_bb_leaderboard', { p_kind: kind, p_period: 'day' }).then(function(r){
      var el = $('bbOverFriends'); if(!el || !r || r.error || !Array.isArray(r.data)) return;
      var list = r.data, i = list.findIndex(function(x){ return x.is_me; });
      if(i < 0 || list.length < 2){ el.textContent = ''; return; }
      if(i === 0) el.textContent = '🥇 أنت الأول اليوم بين أصحابك!';
      else el.textContent = 'ترتيبك اليوم بين أصحابك: ' + arDigits(i + 1) + ' من ' + arDigits(list.length) + ' · تحتاج ' + arDigits(list[i - 1].score - list[i].score + 1) + ' نقطة وتعدّي ' + mcName(list[i - 1].code);
    }, function(){});
  }catch(e){}
}
function bbSkinKey(){ var u = _stUser(); return u ? ('ourchat_bb_skin_' + u) : ''; }
function bbCurrentSkin(){
  var k = bbSkinKey(), id = k ? (lsGet(k) || 'classic') : 'classic';
  var sk = BB_SKINS.find(function(x){ return x.id === id; });
  if(!sk || bbRankInfo(bbGetXp()).idx < sk.rank) return 'classic';
  return id;
}
function bbApplySkin(){
  var m = $('bbPlayModal'); if(!m) return;
  var cur = bbCurrentSkin();
  BB_SKINS.forEach(function(x){ m.classList.toggle('skin-' + x.id, x.id === cur && cur !== 'classic'); });
}
function bbSetSkin(id){
  var sk = BB_SKINS.find(function(x){ return x.id === id; }); if(!sk) return;
  var r = bbRankInfo(bbGetXp());
  if(r.idx < sk.rank){
    if(typeof toast === 'function') toast('«' + sk.name + '» يُفتح عندما تصل إلى رتبة ' + BB_RANKS[sk.rank].ic + ' ' + BB_RANKS[sk.rank].name, 'info');
    return;
  }
  var k = bbSkinKey(); if(k) lsSet(k, id);
  bbApplySkin();
  renderBbStats();
}
function bbRankStatsHTML(){
  if(isGuestMode || !bbStatsKey()) return '';
  var r = bbRankInfo(bbGetXp()), cur = bbCurrentSkin();
  var h = '<h4>🎖️ رتبتك: ' + r.cur.ic + ' ' + esc(r.cur.name) + '</h4>'
    + '<div class="bb-rank" style="justify-content:flex-start">' + bbRankMeterHTML(r) + '<span>'
    + (r.next ? ('باقي ' + arDigits(r.left) + ' نقطة لـ«' + esc(r.next.name) + '». كل نقطة تحققها تُحسب') : 'وصلت أعلى رتبة 👑') + '</span></div>'
    + '<h4>🎨 شكل القطع</h4><div class="bb-skins">';
  h += BB_SKINS.map(function(sk){
    var locked = r.idx < sk.rank;
    return '<button type="button" class="bb-skin' + (sk.id === cur ? ' on' : '') + (locked ? ' lock' : '') + '" onclick="bbSetSkin(\'' + sk.id + '\')">'
      + (locked ? '🔒 ' : '') + esc(sk.name) + (locked ? ' <small>(' + esc(BB_RANKS[sk.rank].name) + ')</small>' : '') + '</button>';
  }).join('');
  return h + '</div>';
}
