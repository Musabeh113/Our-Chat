/* =========================================================
   Our chat — Dedicated Points, Themes & Avatar Frames Module (theme.js)
   - Standalone module for Stars (النقاط), Full App Themes (الثيمات),
     Avatar Frames (الإطارات), Friend Perks, and Missions Table (جدول المهام).
   - Purchasing/Activating a frame applies a matching full-app theme!
   ========================================================= */
(function(){
  var themeCss = [
    /* Avatar Frames & Friend Customization Base */
    '.chat-av-wrap{position:relative;width:42px;height:42px;flex:0 0 auto;border-radius:50%}',
    '.chat-av-wrap>img:not(.av-frame-img){width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.chat-av-wrap>img.sq{border-radius:13px}',
    '.fm-av-wrap{position:relative;width:96px;height:96px;margin:-14px auto 10px;border-radius:50%}',
    '.fm-av-wrap>img:not(.av-frame-img){width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.mp-av-wrap{position:relative;width:96px;height:96px;display:block;border-radius:50%}',
    '.mp-av-wrap>img:not(.av-frame-img){width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.member-av-wrap{position:relative;width:36px;height:36px;flex:0 0 auto;border-radius:50%;display:inline-flex}',
    '.member-av-wrap>img:not(.av-frame-img){width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.call-av-wrap{position:relative;width:128px;height:128px;border-radius:50%;z-index:1}',
    '.call-av-wrap>img:not(.av-frame-img){width:100%;height:100%;border-radius:50%;object-fit:cover;border:3px solid #86b2ff;display:block;background:#2a2f37}',
    '.avatar-btn.av-framed{overflow:visible;border-color:transparent}',
    '.av-dot{z-index:5}',
    '.prof-av-edit{z-index:6}',
    '.av-framed{border-radius:50%}',
    '.av-framed>img:not(.av-frame-img){border-radius:50%!important;width:100%;height:100%;object-fit:cover;display:block}',
    '.av-frame-img{position:absolute!important;inset:-16%!important;width:132%!important;height:132%!important;max-width:none!important;object-fit:contain!important;border-radius:0!important;border:0!important;background:transparent!important;pointer-events:none!important;z-index:4!important}',
    '.av-framed.frame-custom{box-shadow:0 0 0 1.5px rgba(26,95,208,.25)}',

    /* 20 Built-In Avatar Frames */
    '.av-framed.frame-emerald{box-shadow:0 0 0 2.5px #1b8a3d,0 0 0 4.5px rgba(111,208,143,.5),0 0 10px rgba(27,138,61,.4)}',
    '.av-framed.frame-emerald>img:not(.av-frame-img){border:2px solid #b9f3cb!important}',
    '.av-framed.frame-emerald::before{content:"✦";position:absolute;top:-5px;right:-3px;font-size:13px;line-height:1;color:#1b8a3d;pointer-events:none;z-index:4;text-shadow:0 0 3px #fff}',

    '.av-framed.frame-gold{box-shadow:0 0 0 2.5px #d99a1e,0 0 0 4.5px rgba(247,213,107,.55),0 0 12px rgba(217,154,30,.45)}',
    '.av-framed.frame-gold>img:not(.av-frame-img){border:2px solid #fce38a!important}',

    '.av-framed.frame-swords{box-shadow:0 0 0 2.5px #475569,0 0 0 4.5px rgba(203,213,225,.75),0 0 10px rgba(185,28,28,.35)}',
    '.av-framed.frame-swords>img:not(.av-frame-img){border:2px solid #e2e8f0!important}',
    '.av-framed.frame-swords::before{content:"⚔️";position:absolute;top:-6px;right:-5px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}',
    '.av-framed.frame-swords::after{content:"🗡️";position:absolute;bottom:-5px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}',

    '.av-framed.frame-fire{box-shadow:0 0 0 2.5px #ea580c,0 0 0 5px rgba(251,146,60,.55),0 0 12px rgba(220,38,38,.5)}',
    '.av-framed.frame-fire>img:not(.av-frame-img){border:2px solid #fed7aa!important}',
    '.av-framed.frame-fire::before{content:"🔥";position:absolute;top:-6px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}',
    '.av-framed.frame-fire::after{content:"🔥";position:absolute;bottom:-5px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}',

    '.av-framed.frame-stars{box-shadow:0 0 0 2.5px #1a5fd0,0 0 0 5px rgba(240,189,82,.55)}',
    '.av-framed.frame-stars>img:not(.av-frame-img){border:2px solid #ffffff!important}',
    '.av-framed.frame-stars::before{content:"✨";position:absolute;top:-5px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}',
    '.av-framed.frame-stars::after{content:"⭐";position:absolute;bottom:-4px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}',

    '.av-framed.frame-ice{box-shadow:0 0 0 2.5px #0284c7,0 0 0 5px rgba(125,211,252,.6),0 0 12px rgba(56,189,248,.5)}',
    '.av-framed.frame-ice>img:not(.av-frame-img){border:2px solid #e0f2fe!important}',
    '.av-framed.frame-ice::before{content:"❄️";position:absolute;top:-5px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}',
    '.av-framed.frame-ice::after{content:"❄️";position:absolute;bottom:-4px;left:-4px;font-size:11px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}',

    '.av-framed.frame-lightning{box-shadow:0 0 0 2.5px #eab308,0 0 0 5px rgba(59,130,246,.55),0 0 12px rgba(234,179,8,.5)}',
    '.av-framed.frame-lightning>img:not(.av-frame-img){border:2px solid #fef08a!important}',
    '.av-framed.frame-lightning::before{content:"⚡";position:absolute;top:-6px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}',
    '.av-framed.frame-lightning::after{content:"⚡";position:absolute;bottom:-5px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}',

    '.av-framed.frame-moon{box-shadow:0 0 0 2.5px #312e81,0 0 0 5px rgba(250,204,21,.5),0 0 11px rgba(49,46,129,.45)}',
    '.av-framed.frame-moon>img:not(.av-frame-img){border:2px solid #c7d2fe!important}',
    '.av-framed.frame-moon::before{content:"🌙";position:absolute;top:-6px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}',
    '.av-framed.frame-moon::after{content:"✨";position:absolute;bottom:-4px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4}',

    '.av-framed.frame-rose{box-shadow:0 0 0 2.5px #be123c,0 0 0 4.5px rgba(251,113,133,.5),0 0 10px rgba(190,18,60,.4)}',
    '.av-framed.frame-rose>img:not(.av-frame-img){border:2px solid #ffe4e6!important}',
    '.av-framed.frame-rose::before{content:"🌹";position:absolute;top:-6px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}',
    '.av-framed.frame-rose::after{content:"🌸";position:absolute;bottom:-4px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4}',

    '.av-framed.frame-neon{background:conic-gradient(#00f5d4,#00bbf9,#9b5de5,#f15bb5,#00f5d4);padding:3px;box-shadow:0 0 12px rgba(0,187,249,.6)}',
    '.av-framed.frame-neon>img:not(.av-frame-img){border:2px solid var(--surface)!important}',

    '.av-framed.frame-ocean{box-shadow:0 0 0 2.5px #0369a1,0 0 0 5px rgba(45,212,191,.55),0 0 10px rgba(14,116,144,.4)}',
    '.av-framed.frame-ocean>img:not(.av-frame-img){border:2px solid #ccfbf1!important}',
    '.av-framed.frame-ocean::before{content:"🌊";position:absolute;top:-5px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4}',
    '.av-framed.frame-ocean::after{content:"🐚";position:absolute;bottom:-4px;left:-4px;font-size:11px;line-height:1;pointer-events:none;z-index:4}',

    '.av-framed.frame-sunset{background:linear-gradient(135deg,#ff6b6b,#feca57,#ff9ff3,#5f27cd);padding:3px;box-shadow:0 0 11px rgba(255,107,107,.45)}',
    '.av-framed.frame-sunset>img:not(.av-frame-img){border:2px solid var(--surface)!important}',

    '.av-framed.frame-rainbow{background:conic-gradient(#ff595e,#ffca3a,#8ac926,#1982c4,#6a4c93,#ff595e);padding:3px;box-shadow:0 0 10px rgba(106,76,147,.35)}',
    '.av-framed.frame-rainbow>img:not(.av-frame-img){border:2px solid var(--surface)!important}',

    '.av-framed.frame-hearts{box-shadow:0 0 0 2.5px #e94e77,0 0 10px rgba(233,78,119,.45)}',
    '.av-framed.frame-hearts>img:not(.av-frame-img){border:2px solid #ffd6e0!important}',
    '.av-framed.frame-hearts::before{content:"❤️";position:absolute;top:-5px;right:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}',
    '.av-framed.frame-hearts::after{content:"💖";position:absolute;bottom:-4px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}',

    '.av-framed.frame-royal{box-shadow:0 0 0 2.5px #7c3aed,0 0 0 5px rgba(250,204,21,.65),0 0 12px rgba(124,58,237,.45)}',
    '.av-framed.frame-royal>img:not(.av-frame-img){border:2px solid #fde68a!important}',
    '.av-framed.frame-royal::before{content:"👑";position:absolute;top:-8px;right:50%;transform:translateX(50%);font-size:14px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}',

    '.av-framed.frame-diamond{background:conic-gradient(#e0f2fe,#38bdf8,#ffffff,#818cf8,#e0f2fe);padding:3px;box-shadow:0 0 13px rgba(56,189,248,.6)}',
    '.av-framed.frame-diamond>img:not(.av-frame-img){border:2px solid #ffffff!important}',
    '.av-framed.frame-diamond::before{content:"💎";position:absolute;top:-6px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}',
    '.av-framed.frame-diamond::after{content:"✨";position:absolute;bottom:-4px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4}',

    '.av-framed.frame-butterfly{box-shadow:0 0 0 2.5px #a855f7,0 0 0 5px rgba(244,114,182,.5),0 0 10px rgba(168,85,247,.35)}',
    '.av-framed.frame-butterfly>img:not(.av-frame-img){border:2px solid #f3e8ff!important}',
    '.av-framed.frame-butterfly::before{content:"🦋";position:absolute;top:-6px;right:-5px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}',
    '.av-framed.frame-butterfly::after{content:"✨";position:absolute;bottom:-4px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4}',

    '.av-framed.frame-galaxy{background:conic-gradient(#1e1b4b,#6d28d9,#ec4899,#3b82f6,#1e1b4b);padding:3px;box-shadow:0 0 13px rgba(109,40,217,.55)}',
    '.av-framed.frame-galaxy>img:not(.av-frame-img){border:2px solid #1e1b4b!important}',
    '.av-framed.frame-galaxy::before{content:"🪐";position:absolute;top:-6px;right:-5px;font-size:13px;line-height:1;pointer-events:none;z-index:4}',
    '.av-framed.frame-galaxy::after{content:"✨";position:absolute;bottom:-4px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4}',

    '.av-framed.frame-shield{box-shadow:0 0 0 2.5px #92400e,0 0 0 5px rgba(217,119,6,.55),0 0 12px rgba(146,64,14,.45)}',
    '.av-framed.frame-shield>img:not(.av-frame-img){border:2px solid #fde68a!important}',
    '.av-framed.frame-shield::before{content:"🛡️";position:absolute;top:-6px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}',
    '.av-framed.frame-shield::after{content:"⚔️";position:absolute;bottom:-5px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4}',

    '.av-framed.frame-champion{background:conic-gradient(#f59e0b,#fef08a,#d97706,#fbbf24,#f59e0b);padding:3px;box-shadow:0 0 15px rgba(245,158,11,.65)}',
    '.av-framed.frame-champion>img:not(.av-frame-img){border:2px solid #fffbeb!important}',
    '.av-framed.frame-champion::before{content:"🏆";position:absolute;top:-7px;right:-4px;font-size:13px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}',
    '.av-framed.frame-champion::after{content:"👑";position:absolute;bottom:-6px;left:-4px;font-size:12px;line-height:1;pointer-events:none;z-index:4;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}',

    '.avatar-btn.av-framed::before,.avatar-btn.av-framed::after,.chat-av-wrap.av-framed::before,.chat-av-wrap.av-framed::after,.member-av-wrap.av-framed::before,.member-av-wrap.av-framed::after{font-size:10px}',
    '.fm-av-wrap.av-framed::before,.fm-av-wrap.av-framed::after,.mp-av-wrap.av-framed::before,.mp-av-wrap.av-framed::after,.call-av-wrap.av-framed::before,.call-av-wrap.av-framed::after{font-size:19px}',
    '.frame-prev{width:38px;height:38px;border-radius:50%;position:relative;display:block;background:var(--surface)}',
    '.frame-prev img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.fm-real-name{font-size:calc(13px*var(--fs));color:var(--sub);margin:2px 0 4px}',

    /* Stars, Shop & Missions UI */
    '.store-balance-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:18px;background:var(--saffron-soft);color:var(--saffron-ink);margin-bottom:10px;flex-wrap:wrap}',
    '.store-bal-num{font-size:calc(18px*var(--fs));font-weight:800;display:inline-flex;align-items:center;gap:6px}',
    '.store-quick-nav{display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap}',
    '#starsThemeModal .store-quick-nav button{flex:1 1 auto;min-width:0;min-height:44px;padding:8px 12px;border-radius:14px;font-size:calc(13.5px*var(--fs));line-height:1.25;white-space:normal}',
    '.shop-sub-h{font-size:calc(13.5px*var(--fs));font-weight:700;color:var(--sub);margin:10px 2px 8px}',
    '.shop-frames-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}',
    '.shop-frame-card{border:1.5px solid var(--line);border-radius:16px;padding:10px 6px;background:var(--surface-2);display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;color:var(--ink);transition:border-color .15s,background .15s,transform .1s}',
    '.shop-frame-card:active{transform:scale(.97)}',
    '.shop-frame-card.equipped{border-color:var(--accent);background:var(--accent-soft)}',
    '.shop-frame-card .sf-name{font-size:calc(13px*var(--fs));font-weight:700;line-height:1.2}',
    '.shop-price-tag{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;font-size:calc(12px*var(--fs));font-weight:700;background:var(--saffron-soft);color:var(--saffron-ink)}',
    '.shop-price-tag.owned{background:var(--ok-soft);color:var(--ok)}',
    '.shop-price-tag.active{background:var(--accent);color:var(--accent-ink)}',
    '.shop-perks-list{display:flex;flex-direction:column;gap:8px;margin-bottom:8px}',
    '.shop-perk-card{border:1.5px solid var(--line);border-radius:18px;padding:12px 14px;background:var(--surface-2);display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:var(--start);width:100%;color:var(--ink)}',
    '.shop-perk-card:hover{border-color:var(--accent-soft)}',
    '.missions-tbl-wrap{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--surface)}',
    '.missions-tbl{width:100%;border-collapse:collapse;font-size:calc(13.5px*var(--fs))}',
    '.missions-tbl th{background:var(--surface-2);color:var(--sub);font-weight:700;padding:9px 8px;text-align:var(--start);border-bottom:1px solid var(--line)}',
    '.missions-tbl td{padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:middle}',
    '.missions-tbl tr:last-child td{border-bottom:0}',
    /* large words on a narrow phone: the mission has the whole line, and its stars and button stand under it */
    '@media(max-width:420px){html[data-fs] .missions-tbl thead{display:none}html[data-fs] .missions-tbl tr{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 10px;padding:10px 12px;border-bottom:1px solid var(--line)}'
      +'html[data-fs] .missions-tbl tr:last-child{border-bottom:0}html[data-fs] .missions-tbl td{padding:0;border:0}html[data-fs] .missions-tbl td:first-child{flex:1 0 100%}}',
    '.m-prog{font-size:calc(11.5px*var(--fs));color:var(--sub);margin-top:2px}',
    '.m-star-cell{white-space:nowrap;font-weight:700;color:var(--saffron-ink)}',
    '.m-done-badge{display:inline-block;padding:3px 9px;border-radius:999px;background:var(--ok-soft);color:var(--ok);font-size:calc(12px*var(--fs));font-weight:700;white-space:nowrap}',
    '.m-lock-badge{display:inline-block;padding:3px 9px;border-radius:999px;background:var(--surface-2);color:var(--sub);font-size:calc(12px*var(--fs));font-weight:600;white-space:nowrap}',
    '.missions-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap}',
    '.shop-friend-pick{display:flex;flex-direction:column;gap:6px;max-height:210px;overflow-y:auto;margin:8px 0 12px}',
    '.shop-friend-item{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;border:1.5px solid var(--line);background:var(--surface-2);width:100%;text-align:var(--start);color:var(--ink)}',
    '.shop-friend-item.selected{border-color:var(--accent);background:var(--accent-soft)}',
    '.shop-friend-item img{width:38px;height:38px;border-radius:50%;object-fit:cover;flex:0 0 auto}',
    '.shop-emoji-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:8px 0 12px}',
    '.shop-emoji-btn{border:1.5px solid var(--line);border-radius:12px;background:var(--surface-2);font-size:calc(24px*var(--fs));padding:6px 0;line-height:1.2}',
    '.shop-emoji-btn.selected{border-color:var(--accent);background:var(--accent-soft)}',
    '.shop-photo-prev{width:76px;height:76px;border-radius:50%;object-fit:cover;margin:8px auto;display:block;border:2px solid var(--accent)}',
    '.online-fr-prev-box{display:flex;flex-direction:column;align-items:center;gap:8px;margin:12px 0}',
    '.online-fr-prev{position:relative;width:96px;height:96px;border-radius:50%;display:block;background:var(--surface-2)}',
    '.online-fr-prev>img:not(.av-frame-img){width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.online-fr-saved{display:flex;gap:8px;overflow-x:auto;padding:8px 2px;margin:6px 0}',
    'details.store-acc{border:1.5px solid var(--line);border-radius:18px;padding:4px 14px 12px;margin:12px 0;background:var(--surface)}',
    'details.store-acc:not([open]){padding-bottom:4px}',
    'details.store-acc summary{cursor:pointer;font-weight:700;font-size:calc(16px*var(--fs));padding:11px 0;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--ink);user-select:none}',
    'details.store-acc summary::-webkit-details-marker{display:none}',
    'details.store-acc summary .acc-title-wrap{display:flex;align-items:center;gap:8px;min-width:0;flex:1}',
    'details.store-acc summary .acc-plus{font-size:calc(22px*var(--fs));font-weight:700;color:var(--accent);line-height:1;flex:0 0 auto;width:24px;text-align:center}',
    'details.store-acc summary .acc-plus::before{content:"+"}',
    'details.store-acc[open] summary .acc-plus::before{content:"−"}',
    /* The store: search, tabs, groups of stickers, «جديد» */
    '#gmStepStore .store-find{display:block;width:100%;margin:0 0 10px;background:var(--surface-2)}',
    '#gmStepStore.finding .store-tabs,#gmStepStore.finding>[role=tabpanel],#gmStepStore.sharing .store-find,#gmStepStore.sharing .store-tabs,#gmStepStore.sharing #storeToolsBox,#storeToolsBox.is-empty{display:none}',
    '.store-groups{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:none}',
    '.store-groups::-webkit-scrollbar{display:none}',
    '.store-groups .chip{flex:none;white-space:nowrap;min-height:var(--tap)}',
    '.store-groups .chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}',
    '#storeToolsBox{margin-top:14px}',
    '.store-new{display:inline-block;margin-inline-start:4px;padding:1px 8px;border-radius:999px;background:var(--saffron-soft);color:var(--saffron-ink);font-size:calc(12px*var(--fs));font-weight:700;vertical-align:middle;line-height:1.5}',
    '.store-none{padding:22px 10px;text-align:center;color:var(--sub);font-size:calc(14px*var(--fs))}',

    /* Full-App Themes matching the equipped Frame! */
    'html[data-app-theme="emerald"]{--accent:#1b8a3d;--accent-hover:#156f31;--accent-soft:#dff5e6;--accent-softer:#effaf2;--bub-me:#d6f5df;--bub-me-ink:#0b3b1b;--bub-me-sub:#39734c;--chat-bg:#e5f3ea}',
    'html[data-app-theme="gold"]{--accent:#b97a08;--accent-hover:#996304;--accent-soft:#fdf0ce;--accent-softer:#fef8e7;--bub-me:#fae8b8;--bub-me-ink:#422b00;--bub-me-sub:#7c5b19;--chat-bg:#f4efe2}',
    'html[data-app-theme="swords"]{--accent:#334155;--accent-hover:#1e293b;--accent-soft:#e2e8f0;--accent-softer:#f1f5f9;--bub-me:#dbe4ee;--bub-me-ink:#0f172a;--bub-me-sub:#475569;--chat-bg:#e7ecf2}',
    'html[data-app-theme="fire"]{--accent:#dc2626;--accent-hover:#b91c1c;--accent-soft:#fee2e2;--accent-softer:#fef2f2;--bub-me:#fed7aa;--bub-me-ink:#431407;--bub-me-sub:#9a3412;--chat-bg:#f6eae4}',
    'html[data-app-theme="stars"]{--accent:#1a5fd0;--accent-hover:#164fae;--accent-soft:#e6eefc;--accent-softer:#f2f6fd;--bub-me:#d7e5fc;--bub-me-ink:#0d2a57;--bub-me-sub:#4a6592;--chat-bg:#e9eef6}',
    'html[data-app-theme="ice"]{--accent:#0284c7;--accent-hover:#0369a1;--accent-soft:#e0f2fe;--accent-softer:#f0f9ff;--bub-me:#bae6fd;--bub-me-ink:#082f49;--bub-me-sub:#0369a1;--chat-bg:#e6f3fa}',
    'html[data-app-theme="lightning"]{--accent:#ca8a04;--accent-hover:#a16207;--accent-soft:#fef9c3;--accent-softer:#fefce8;--bub-me:#fef08a;--bub-me-ink:#3f2e00;--bub-me-sub:#715609;--chat-bg:#f3f1e2}',
    'html[data-app-theme="moon"]{--accent:#4338ca;--accent-hover:#3730a3;--accent-soft:#e0e7ff;--accent-softer:#eef2ff;--bub-me:#c7d2fe;--bub-me-ink:#1e1b4b;--bub-me-sub:#4338ca;--chat-bg:#e7e9f7}',
    'html[data-app-theme="rose"]{--accent:#be123c;--accent-hover:#9f1239;--accent-soft:#ffe4e6;--accent-softer:#fff1f2;--bub-me:#fecdd3;--bub-me-ink:#4c0519;--bub-me-sub:#9f1239;--chat-bg:#f7e7eb}',
    'html[data-app-theme="neon"]{--accent:#0891b2;--accent-hover:#0e7490;--accent-soft:#cffafe;--accent-softer:#ecfeff;--bub-me:#a5f3fc;--bub-me-ink:#083344;--bub-me-sub:#0e7490;--chat-bg:#e4f4f7}',
    'html[data-app-theme="ocean"]{--accent:#0369a1;--accent-hover:#075985;--accent-soft:#e0f2fe;--accent-softer:#f0f9ff;--bub-me:#bae6fd;--bub-me-ink:#0c4a6e;--bub-me-sub:#0369a1;--chat-bg:#e4f1f7}',
    'html[data-app-theme="sunset"]{--accent:#e11d48;--accent-hover:#be123c;--accent-soft:#ffe4e6;--accent-softer:#fff7ed;--bub-me:#fed7aa;--bub-me-ink:#4c0519;--bub-me-sub:#9f1239;--chat-bg:#f7ebe8}',
    'html[data-app-theme="rainbow"]{--accent:#7c3aed;--accent-hover:#6d28d9;--accent-soft:#ede9fe;--accent-softer:#f5f3ff;--bub-me:#ddd6fe;--bub-me-ink:#2e1065;--bub-me-sub:#5b21b6;--chat-bg:#ede9f7}',
    'html[data-app-theme="hearts"]{--accent:#db2777;--accent-hover:#be185d;--accent-soft:#fce7f3;--accent-softer:#fdf2f8;--bub-me:#fbcfe8;--bub-me-ink:#500724;--bub-me-sub:#9d174d;--chat-bg:#f7e7f0}',
    'html[data-app-theme="royal"]{--accent:#6d28d9;--accent-hover:#5b21b6;--accent-soft:#ede9fe;--accent-softer:#f5f3ff;--bub-me:#ddd6fe;--bub-me-ink:#2e1065;--bub-me-sub:#5b21b6;--chat-bg:#ece7f8}',
    'html[data-app-theme="diamond"]{--accent:#0284c7;--accent-hover:#0369a1;--accent-soft:#e0f2fe;--accent-softer:#f0f9ff;--bub-me:#bae6fd;--bub-me-ink:#0c4a6e;--bub-me-sub:#0284c7;--chat-bg:#e7f3fb}',
    'html[data-app-theme="butterfly"]{--accent:#9333ea;--accent-hover:#7e22ce;--accent-soft:#f3e8ff;--accent-softer:#faf5ff;--bub-me:#e9d5ff;--bub-me-ink:#3b0764;--bub-me-sub:#6b21a8;--chat-bg:#f0e7f8}',
    'html[data-app-theme="galaxy"]{--accent:#5b21b6;--accent-hover:#4c1d95;--accent-soft:#ede9fe;--accent-softer:#f5f3ff;--bub-me:#c4b5fd;--bub-me-ink:#1e1b4b;--bub-me-sub:#4c1d95;--chat-bg:#e6e2f5}',
    'html[data-app-theme="shield"]{--accent:#92400e;--accent-hover:#78350f;--accent-soft:#fef3c7;--accent-softer:#fffbeb;--bub-me:#fde68a;--bub-me-ink:#451a03;--bub-me-sub:#92400e;--chat-bg:#f3ede2}',
    'html[data-app-theme="champion"]{--accent:#d97706;--accent-hover:#b45309;--accent-soft:#fef3c7;--accent-softer:#fffbeb;--bub-me:#fde68a;--bub-me-ink:#451a03;--bub-me-sub:#92400e;--chat-bg:#f5efe0}'
  ].join('\n');

  var styleEl = document.createElement('style');
  styleEl.id = 'ourChatThemeStyle';
  styleEl.textContent = themeCss;
  document.head.appendChild(styleEl);

  var themeModalsHtml = ''
    + '<div id="starsThemeModal" class="modal-backdrop top" onclick="if(event.target===this)hideModal(\'starsThemeModal\')">'
    + '  <div class="modal-card" role="dialog" aria-modal="true" aria-label="النجوم والمهام">'
    + '    <div class="modal-hdr"><h3>⭐ النجوم والمهام</h3><button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'starsThemeModal\')" aria-label="إغلاق"><i data-ic="close"></i></button></div>'
    + '    <div id="thStepMain">'
    + '      <div class="store-balance-bar">'
    + '        <div><div style="font-size:calc(12.5px*var(--fs));opacity:.85">رصيدك الحالي</div><div class="store-bal-num"><span>⭐</span><span id="storeStarsCount">0</span><span id="storeStarsUnit">نجمة</span></div></div>'
    + '        <button type="button" class="m-btn sm" onclick="scrollThemeTo(\'storeMissionsSection\')">🎯 جمع نجوم</button>'
    + '      </div>'
    + '      <div class="store-quick-nav">'
    + '        <button type="button" class="m-btn tonal sm" onclick="openMyLookSection()">🎨 الثيمات والإطارات</button>'
    + '        <button type="button" class="m-btn tonal sm" onclick="scrollThemeTo(\'storeMissionsSection\')">📋 جدول المهام</button>'
    + '      </div>'
    + '      <details id="storeShopSection" class="store-acc" open>'
    + '        <summary><span class="acc-title-wrap"><span>🎁 مميزات الأصدقاء</span></span><span class="acc-plus" aria-hidden="true"></span></summary>'
    + '        <div class="shop-sub-h">تخصيص الأصدقاء (يظهر لك أنت فقط)</div>'
    + '        <div id="storePerksList" class="shop-perks-list"></div>'
    + '      </details>'
    + '      <details id="storeMissionsSection" class="store-acc">'
    + '        <summary><span class="acc-title-wrap"><span>📋 جدول المهام</span><span id="storeClaimableBadge" class="temp-badge hidden"></span></span><span class="acc-plus" aria-hidden="true"></span></summary>'
    + '        <div class="field-hint">أنجز المهام واستلم نجومك، وبعدها اشترِ الثيمات والإطارات من «حسابي»:</div>'
    + '        <div id="storeMissionsWrap" class="missions-tbl-wrap"></div>'
    + '      </details>'
    + '    </div>'
    + '    <div id="thStepShopAction" class="hidden">'
    + '      <div class="store-balance-bar" style="padding:8px 12px;margin-bottom:10px">'
    + '        <span id="shopActTitle" style="font-weight:700"></span>'
    + '        <span class="store-bal-num" style="font-size:calc(14.5px*var(--fs))"><span style="font-weight:600;opacity:.85">رصيدك:</span><span>⭐</span><span id="shopActStars">0</span></span>'
    + '      </div>'
    + '      <div class="field-hint">١) اختر الصديق من قائمتك:</div>'
    + '      <div id="shopFriendsPick" class="shop-friend-pick"></div>'
    + '      <div id="shopNickArea" class="hidden">'
    + '        <label for="i-shop-nick" style="margin-top:4px">٢) اكتب اللقب الخاص للصديق (يظهر لك أنت فقط):</label>'
    + '        <input id="i-shop-nick" maxlength="30" placeholder="مثال: أبو فلان…">'
    + '      </div>'
    + '      <div id="shopPhotoArea" class="hidden" style="text-align:center">'
    + '        <div class="field-hint" style="text-align:var(--start)">٢) اختر الصورة البديلة لهذا الصديق (تظهر لك أنت فقط):</div>'
    + '        <input type="file" id="i-shop-photo" accept="image/*" class="hidden" onchange="onShopPhotoSelected(this)">'
    + '        <img id="shopPhotoPreview" class="shop-photo-prev hidden" alt="">'
    + '        <button type="button" class="m-btn tonal full" onclick="document.getElementById(\'i-shop-photo\').click()">📷 اختيار صورة من الجهاز</button>'
    + '      </div>'
    + '      <div id="shopEmojiArea" class="hidden">'
    + '        <div class="field-hint">٢) اختر الإيموجي الذي يظهر بجانب اسم الصديق (لك أنت فقط):</div>'
    + '        <div id="shopEmojiGrid" class="shop-emoji-grid"></div>'
    + '      </div>'
    + '      <div class="msg" id="m-shop-act"></div>'
    + '      <button type="button" class="m-btn lg full" id="btnConfirmShopAct" onclick="confirmShopFriendAction(this)">شراء وتطبيق</button>'
    + '      <button type="button" class="m-btn danger-soft sm full hidden" id="btnResetShopAct" onclick="resetShopFriendOverride(this)">استعادة الأصل مجاناً</button>'
    + '      <button type="button" class="m-btn ghost full" onclick="showThemeStep(\'main\')">رجوع</button>'
    + '    </div>'
    + '    <div id="thStepOnlineFrame" class="hidden">'
    + '      <div class="store-balance-bar" style="padding:8px 12px;margin-bottom:10px">'
    + '        <span style="font-weight:700">🌐 إطار خاص من أونلاين (⭐ ٦٠)</span>'
    + '        <span class="store-bal-num" style="font-size:calc(14.5px*var(--fs))"><span style="font-weight:600;opacity:.85">رصيدك:</span><span>⭐</span><span id="onlineFrStars">0</span></span>'
    + '      </div>'
    + '      <div class="online-fr-prev-box">'
    + '        <span id="onlineFrPrevWrap" class="online-fr-prev"><img id="onlineFrPrevAv" alt=""></span>'
    + '        <div class="field-hint" id="onlineFrPrevHint" style="text-align:center">الصق رابط صورة إطار بخلفية شفافة لتجربته على صورتك قبل الشراء</div>'
    + '      </div>'
    + '      <label for="i-online-frame" style="margin-top:4px">رابط الإطار من الإنترنت:</label>'
    + '      <input id="i-online-frame" type="url" dir="ltr" placeholder="https://example.com/frame.png" oninput="previewOnlineFrameUrl()" autocomplete="off">'
    + '      <div id="onlineFrSavedWrap" class="hidden">'
    + '        <div class="shop-sub-h">إطاراتك الأونلاين التي اشتريتها سابقاً (تفعيل مجاني):</div>'
    + '        <div id="onlineFrSavedList" class="online-fr-saved"></div>'
    + '      </div>'
    + '      <div class="msg" id="m-online-fr"></div>'
    + '      <button type="button" class="m-btn lg full" id="btnBuyOnlineFrame" onclick="confirmBuyOnlineFrame(this)">شراء وتفعيل الإطار (⭐ ٦٠)</button>'
    + '      <button type="button" class="m-btn ghost full" onclick="backFromOnlineFrame()">رجوع</button>'
    + '    </div>'
    + '  </div>'
    + '</div>';

  var wrap = document.createElement('div');
  wrap.id = 'ourChatThemeModalsWrap';
  wrap.innerHTML = themeModalsHtml;
  document.body.appendChild(wrap);
  if (typeof hydrateIcons === 'function') hydrateIcons(wrap);
})();

/* =========================================================
   Full-App Theme Sync & Catalog
   ========================================================= */
var ONLINE_FRAME_PRICE = 60;

var STORE_FRAME_PRICES = [
  { id: 'none',      label: 'بدون إطار',    price: 0 },
  { id: 'emerald',   label: 'إطار زمردي',    price: 20 },
  { id: 'gold',      label: 'إطار ذهبي',     price: 30 },
  { id: 'swords',    label: 'إطار سيوف ⚔️',  price: 40 },
  { id: 'fire',      label: 'إطار نار 🔥',   price: 45 },
  { id: 'stars',     label: 'إطار نجوم ✨',  price: 50 },
  { id: 'ice',       label: 'إطار جليدي ❄️', price: 50 },
  { id: 'lightning', label: 'إطار برق ⚡',   price: 55 },
  { id: 'moon',      label: 'إطار هلال 🌙',  price: 55 },
  { id: 'rose',      label: 'إطار ورود 🌹',  price: 60 },
  { id: 'neon',      label: 'إطار نيون 💡',  price: 60 },
  { id: 'ocean',     label: 'إطار أمواج 🌊', price: 65 },
  { id: 'sunset',    label: 'إطار غروب 🌅',  price: 65 },
  { id: 'rainbow',   label: 'إطار ملوّن 🌈', price: 70 },
  { id: 'hearts',    label: 'إطار قلوب ❤️',  price: 75 },
  { id: 'royal',     label: 'إطار ملكي 👑',  price: 80 },
  { id: 'diamond',   label: 'إطار ألماس 💎', price: 85 },
  { id: 'butterfly', label: 'إطار فراشات 🦋',price: 85 },
  { id: 'galaxy',    label: 'إطار مجرة 🌌',  price: 90 },
  { id: 'shield',    label: 'إطار الفارس 🛡️',price: 95 },
  { id: 'champion',  label: 'إطار البطل 🏆', price: 110 }
];

var STORE_FRIEND_PERKS = [
  { id: 'emoji', label: 'إعطاء إيموجي لصديق',     sub: 'تختار صديقاً وتضع إيموجي مميز بجانب اسمه (لك أنت فقط)', price: 20, icon: '👑' },
  { id: 'nick',  label: 'تغيير لقب صديق',         sub: 'تختار صديقاً وتعطيه لقباً خاصاً يظهر لك أنت فقط',      price: 30, icon: '✏️' },
  { id: 'photo', label: 'رفع صورة خاصة لصديق',    sub: 'تختار صديقاً وترفع له صورة بديلة تظهر لك أنت فقط',     price: 50, icon: '📷' }
];

var STORE_FRIEND_EMOJIS = ['👑','🔥','⭐','❤️','💎','😎','🦁','🌹','🏆','💫','⚡','🎯'];

/* =========================================================
   ثيمات التطبيق (منفصلة عن الإطار): تغيّر شكل التطبيق لك أنت فقط على جهازك
   ========================================================= */
var APP_LOOKS = [
  { id: 'default',   label: 'الأصلي',        price: 0,  bar: '' },
  { id: 'basic',     label: 'بسيط ◽',       price: 0,  bar: '#f4f5f7' },
  { id: 'night',     label: 'ليلي 🌙',       price: 0,  bar: '#141b2d' },
  { id: 'flash',     label: 'ومضة ⚡',        price: 0,  bar: '#161616' },
  { id: 'meadow',    label: 'أخضر هادئ 💚',   price: 0,  bar: '#ffffff' },
  { id: 'sky',       label: 'أزرق أنيق 💙',   price: 0,  bar: '#ffffff' },
  { id: 'sunset',    label: 'غروب البحر 🌅', price: 20, bar: '#ffffff' },
  { id: 'garden',    label: 'حديقة 🌿',      price: 20, bar: '#ffffff' },
  { id: 'candy',     label: 'حلاوة 🍭',      price: 25, bar: '#ffffff' },
  { id: 'coffee',    label: 'قهوة ☕',        price: 25, bar: '#fffaf4' },
  { id: 'winter',    label: 'شتاء ❄️',       price: 35, bar: '#ffffff' },
  { id: 'sakura',    label: 'زهر 🌸',        price: 35, bar: '#ffffff' },
  { id: 'desert',    label: 'ليل الصحراء 🐪', price: 40, bar: '#211812' },
  { id: 'ocean',     label: 'أعماق البحر 🐠', price: 45, bar: '#08212b' },
  { id: 'neon',      label: 'نيون 💜',        price: 50, bar: '#110b29' },
  { id: 'gamer',     label: 'قيمر 🎮',        price: 50, bar: '#121821' },
  { id: 'lanterns',  label: 'فوانيس 🏮',      price: 55, bar: '#1d1233' },
  { id: 'galaxy',    label: 'مجرّة 🌌',       price: 60, bar: '#0f0d26' },
  { id: 'blackgold', label: 'أسود وذهبي 🖤',  price: 70, bar: '#141414' }
];
var OLD_FRAME_THEMES = ['emerald','gold','swords','fire','stars','ice','lightning','moon','rose','neon','ocean','sunset','rainbow','hearts','royal','diamond','butterfly','galaxy','shield','champion'];

function _lookKey(){ return 'ourchat_look_' + _stUser(); }
function _lookOwnedKey(){ return 'ourchat_looks_owned_' + _stUser(); }
function getLookInfo(id){ return APP_LOOKS.find(function(x){ return x.id === id; }); }
/* القيمة: id لثيم جديد، أو 'legacy:<frame>' لثيم قديم كان مربوط بالإطار */
function getMyLook(){
  var u = _stUser(); if(!u) return 'default';
  var v = lsGet(_lookKey());
  if(v) return v;
  /* أول مرة بعد التحديث: لو كان عندك ثيم قديم من الإطار نخليه لين تختار ثيم جديد */
  var fr = (typeof getFrameStyle === 'function' && me && me.code) ? getFrameStyle(me.code) : '';
  v = (fr && OLD_FRAME_THEMES.indexOf(fr) >= 0) ? ('legacy:' + fr) : 'default';
  lsSet(_lookKey(), v);
  return v;
}
function getOwnedLooks(){
  var map = {};
  try{ var d = JSON.parse(lsGet(_lookOwnedKey()) || '{}'); if(d && typeof d === 'object') map = d; }catch(e){}
  APP_LOOKS.forEach(function(x){ if(x.price === 0) map[x.id] = true; });
  return map;
}
function markLookOwned(id){
  var map = getOwnedLooks(); map[id] = true;
  lsSet(_lookOwnedKey(), JSON.stringify(map));
}
function setThemeColorMeta(color){
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  for(var i = 0; i < metas.length; i++){
    var m = metas[i];
    if(!m.hasAttribute('data-orig')) m.setAttribute('data-orig', m.getAttribute('content') || '');
    m.setAttribute('content', color || m.getAttribute('data-orig'));
  }
}
function applyMyLook(){
  var d = document.documentElement;
  if(typeof me === 'undefined' || !me || isGuestMode){ return; }
  var v = getMyLook(), info = null;
  if(v.indexOf('legacy:') === 0){
    d.removeAttribute('data-look');
    applyAppThemeFromFrame(v.slice(7));
  }else{
    info = getLookInfo(v) || getLookInfo('default');
    d.removeAttribute('data-app-theme');
    if(info.id === 'default') d.removeAttribute('data-look'); else d.setAttribute('data-look', info.id);
  }
  setThemeColorMeta(info && info.bar ? info.bar : '');
  if(window.Shapes) Shapes.onLook();
  lsSet('ourchat_look_cur', (info && info.id !== 'default') ? info.id : (v.indexOf('legacy:') === 0 ? v : ''));
  applyFx();
  applyAppEmo();
}
function lookPreviewHTML(id){
  return '<span class="look-prev lp-' + id + '"><span class="lp-screen"></span><span class="lp-bar"><i></i><b></b></span>'
    + '<span class="lp-b lp-t1"></span><span class="lp-b lp-m1"></span><span class="lp-b lp-t2"></span><span class="lp-b lp-m2"></span>'
    + '<span class="lp-in"><i></i></span></span>';
}
function renderMyLookSection(){
  var sec = $('mp-look-sec');
  if(!sec) return;
  var ok = (typeof me !== 'undefined' && me && !isGuestMode);
  sec.classList.toggle('hidden', !ok);
  if(!ok) return;
  if($('mpStarsCount')) $('mpStarsCount').textContent = arDigits(getUserStars());
  renderShapeSection();
  var row = $('looksRow');
  if(row){
    var cur = getMyLook(), owned = getOwnedLooks();
    row.innerHTML = APP_LOOKS.map(function(lk){
      var on = (cur === lk.id), has = !!owned[lk.id];
      var tag = on ? '<span class="shop-price-tag active">مفعّل ✓</span>'
        : (has ? '<span class="shop-price-tag owned">' + (lk.price === 0 ? 'مجاني' : 'عندك') + '</span>'
               : '<span class="shop-price-tag">⭐ ' + arDigits(lk.price) + '</span>');
      return '<button type="button" class="look-card' + (on ? ' on' : '') + '" onclick="onLookClick(' + jsq(lk.id) + ')" aria-pressed="' + on + '">'
        + lookPreviewHTML(lk.id) + '<span class="lk-name">' + esc(lk.label) + '</span>' + tag + '</button>';
    }).join('');
    var onCard = row.querySelector('.look-card.on');
    /* Only the row moves. scrollIntoView moved the whole sheet too, past the picture, the name and the buttons at its top */
    if(onCard){ var rb = row.getBoundingClientRect(), cb = onCard.getBoundingClientRect(); row.scrollLeft += cb.left + cb.width / 2 - rb.left - rb.width / 2; }
  }
  if(typeof renderStoreShop === 'function') renderStoreShop();
  if(typeof renderWallSection === 'function') renderWallSection();
  renderFxSection();
  renderEmoSection();
  if(typeof renderSpeedSection === 'function') renderSpeedSection();
}
async function onLookClick(id){
  if(!_stUser() || isGuestMode) return;
  var lk = getLookInfo(id); if(!lk) return;
  var owned = getOwnedLooks();
  if(!owned[id]){
    var stars = getUserStars();
    if(stars < lk.price){
      toast('تحتاج ⭐ ' + arDigits(lk.price) + ' نجمة لثيم «' + lk.label + '»، ورصيدك ⭐ ' + arDigits(stars), 'err',
        { ms: 4500, action: 'اجمع نجوم', onAction: function(){ openStarsThemeModal('missions'); } });
      return;
    }
    /* جرّبه قبل ما تشتري */
    var prev = getMyLook();
    lsSet(_lookKey(), id); applyMyLook();
    var ok = await uiConfirm('تريد ثيم «' + lk.label + '»؟',
      'هذا شكله الآن. سيُخصم ⭐ ' + arDigits(lk.price) + ' نجمة، والثيم يغيّر ألوان التطبيق عندك أنت فقط.',
      'اشترِه', false, 'sparkle');
    if(!ok){ lsSet(_lookKey(), prev); applyMyLook(); renderMyLookSection(); return; }
    if(getUserStars() < lk.price){ lsSet(_lookKey(), prev); applyMyLook(); renderMyLookSection(); return; }
    spendUserStars(lk.price, 'look');
    markLookOwned(id);
    recordStorePurchaseCount();
    renderMyLookSection();
    toast('مبروك! ثيم «' + lk.label + '» أصبح لك ✨', 'ok');
    return;
  }
  lsSet(_lookKey(), id);
  applyMyLook();
  renderMyLookSection();
}
/* =========================================================
   مؤثرات متحركة: ثلج ونيازك ونجوم وأمواج وغيرها فوق التطبيق، لهذا الهاتف فقط.
   العمل نفسه في js/ambient.js، ولا يُحمَّل إلا لمن اختار مؤثرًا. لا شيء في وضع الصاروخ
   أو للهواتف التي تطلب حركة أقل.
   ========================================================= */
var FX_KEY = 'ourchat_fx', FX_WHERE_KEY = 'ourchat_fx_where';
var FX_IC = {
  off: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.5 17.5l11-11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  auto: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  snow: '<g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2"/></g>',
  meteors: '<path d="M4 4l11 11" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".45"/><circle cx="16.5" cy="16.5" r="3.5" fill="currentColor"/><path d="M4 11l5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".35"/>',
  stars: '<path d="M10 2.5c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z" fill="currentColor"/><path d="M18 14c.3 2.2 1.3 3.2 3.5 3.5-2.2.3-3.2 1.3-3.5 3.5-.3-2.2-1.3-3.2-3.5-3.5 2.2-.3 3.2-1.3 3.5-3.5z" fill="currentColor" opacity=".6"/>',
  waves: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 9c2.5-2.5 4.5-2.5 7 0s4.5 2.5 7 0 4.5-2.5 6 0"/><path d="M2 15c2.5-2.5 4.5-2.5 7 0s4.5 2.5 7 0 4.5-2.5 6 0" opacity=".55"/></g>',
  bubbles: '<g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="14" r="5"/><circle cx="17" cy="7" r="3"/><circle cx="18" cy="17" r="2"/></g><circle cx="7.3" cy="12.3" r="1.3" fill="currentColor"/>',
  petals: '<g fill="currentColor"><ellipse cx="12" cy="6.5" rx="3" ry="4.2"/><ellipse cx="12" cy="6.5" rx="3" ry="4.2" transform="rotate(72 12 12)"/><ellipse cx="12" cy="6.5" rx="3" ry="4.2" transform="rotate(144 12 12)"/><ellipse cx="12" cy="6.5" rx="3" ry="4.2" transform="rotate(216 12 12)"/><ellipse cx="12" cy="6.5" rx="3" ry="4.2" transform="rotate(288 12 12)"/></g><circle cx="12" cy="12" r="2.2" fill="var(--surface)"/>',
  fireflies: '<g fill="currentColor"><circle cx="8" cy="9" r="2.2"/><circle cx="16.5" cy="14.5" r="2.2"/><circle cx="10" cy="18" r="1.4"/></g><g fill="currentColor" opacity=".22"><circle cx="8" cy="9" r="5"/><circle cx="16.5" cy="14.5" r="5"/></g>',
  confetti: '<g fill="currentColor"><rect x="4" y="5" width="5" height="3" rx="1" transform="rotate(-25 6.5 6.5)"/><rect x="14" y="3.5" width="5" height="3" rx="1" transform="rotate(30 16.5 5)" opacity=".6"/><rect x="9" y="12" width="5" height="3" rx="1" transform="rotate(15 11.5 13.5)" opacity=".8"/><rect x="15.5" y="16" width="5" height="3" rx="1" transform="rotate(-40 18 17.5)"/><rect x="3.5" y="17" width="5" height="3" rx="1" transform="rotate(50 6 18.5)" opacity=".6"/></g>',
  aurora: '<g fill="none" stroke="currentColor" stroke-linecap="round"><path d="M3 17c3-7 6-11 9-11s5 4 9 4" stroke-width="3" opacity=".35"/><path d="M3 20c3-5 6-8 9-8s5 3 9 3" stroke-width="2"/></g>'
};
var APP_FX = [
  { id: 'off',       label: 'بلا مؤثر' },
  { id: 'auto',      label: 'مع الثيم' },
  { id: 'snow',      label: 'ثلج' },
  { id: 'meteors',   label: 'نيازك' },
  { id: 'stars',     label: 'نجوم تلمع' },
  { id: 'waves',     label: 'أمواج' },
  { id: 'bubbles',   label: 'فقاعات' },
  { id: 'petals',    label: 'بتلات زهر' },
  { id: 'fireflies', label: 'يراعات' },
  { id: 'confetti',  label: 'قصاصات ملوّنة' },
  { id: 'aurora',    label: 'شفق' }
];
/* «مع الثيم»: ما يناسب كل ثيم. الثيم الذي ليس هنا بلا مؤثر */
var FX_FOR_LOOK = { winter: 'snow', night: 'stars', galaxy: 'stars', desert: 'stars', blackgold: 'stars', neon: 'meteors', gamer: 'meteors', flash: 'meteors',
  ocean: 'bubbles', sky: 'waves', sunset: 'waves', sakura: 'petals', garden: 'fireflies', meadow: 'fireflies', lanterns: 'fireflies', candy: 'confetti' };
function fxLabel(id){ var f = APP_FX.find(function(x){ return x.id === id; }); return f ? f.label : ''; }
function getFxPref(){ var v = lsGet(FX_KEY); return APP_FX.some(function(x){ return x.id === v; }) ? v : 'off'; }
function getFxWhere(){ return lsGet(FX_WHERE_KEY) === 'full' ? 'full' : 'top'; }
/* المؤثر الذي يعمل الآن بحسب الاختيار والثيم */
function fxNow(){
  var p = getFxPref();
  if(p === 'auto') p = FX_FOR_LOOK[lsGet('ourchat_look_cur') || ''] || 'off';
  return p;
}
function fxCalmPhone(){ return !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); }
/* الصاروخ يوقفها دائمًا. إعداد تقليل الحركة في الهاتف يوقف «مع الثيم» فقط: من اختار مؤثرًا بنفسه يراه */
function fxStopped(){
  if(isRocketMode()) return 'rocket';
  if(getFxPref() === 'auto' && fxCalmPhone()) return 'calm';
  return '';
}
var _ambP = null;
function loadAmbient(){
  if(window.Ambient) return Promise.resolve(true);
  if(!_ambP) _ambP = new Promise(function(res){
    loadScript([fileUrl('js/ambient.js')], function(){ res(!!window.Ambient); }, function(){ _ambP = null; res(false); });
  });
  return _ambP;
}
function applyFx(){
  var k = (typeof me !== 'undefined' && me && !isGuestMode) ? fxNow() : 'off';
  if(k === 'off' || fxStopped()){ if(window.Ambient) Ambient.stop(); return Promise.resolve(true); }
  return loadAmbient().then(function(ok){
    if(ok && fxNow() === k && !fxStopped()) Ambient.start(k, getFxWhere());
    return ok;
  });
}
function fxIcon(id){ return '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">' + (FX_IC[id] || '') + '</svg>'; }
function renderFxSection(){
  var row = $('fxRow'); if(!row) return;
  var cur = getFxPref(), where = getFxWhere(), stop = fxStopped(), now = fxNow();
  row.innerHTML = APP_FX.map(function(f){
    var on = cur === f.id;
    return '<button type="button" class="speed-card fx-card' + (on ? ' on' : '') + '" onclick="setFxPref(' + jsq(f.id) + ')" aria-pressed="' + on + '">'
      + '<span class="fx-ic">' + fxIcon(f.id) + '</span><span class="sp-name">' + esc(f.label) + '</span></button>';
  }).join('');
  var seg = $('fxWhere');
  if(seg){
    seg.innerHTML = [['top', 'في الأعلى'], ['full', 'كل الشاشة']].map(function(o){
      return '<button type="button" class="' + (where === o[0] ? 'on' : '') + '" onclick="setFxWhere(' + jsq(o[0]) + ')" aria-pressed="' + (where === o[0]) + '">' + esc(o[1]) + '</button>';
    }).join('');
  }
  $('fxWhereRow').classList.toggle('hidden', cur === 'off');
  var n = $('fxNote');
  if(n){
    var html = '';
    if(cur !== 'off' && stop === 'rocket') html = '<span>المؤثرات متوقفة لأن وضع الصاروخ يعمل. اختر «عادي» في سرعة التطبيق لتراها.</span>';
    else if(stop === 'calm') html = '<span>هاتفك مضبوط على تقليل الحركة، فلا يعمل «مع الثيم». اختر مؤثرًا بنفسك وسيعمل.</span>';
    else if(cur !== 'off' && cur !== 'auto' && fxCalmPhone()) html = '<span>هاتفك مضبوط على تقليل الحركة، لكن المؤثر يعمل لأنك اخترته بنفسك.</span>';
    else if(cur === 'auto' && now === 'off') html = '<span>ثيمك الحالي بلا مؤثر خاص. اختر مؤثرًا من هنا، أو ثيمًا مثل «شتاء» أو «مجرّة».</span>';
    else if(cur === 'auto') html = '<span>مع ثيمك الحالي يظهر:</span> <b>' + esc(fxLabel(now)) + '</b>';
    n.innerHTML = html;
    n.classList.toggle('hidden', !html);
  }
}
function setFxPref(id){
  if(!APP_FX.some(function(x){ return x.id === id; })) return;
  if(id === 'off') lsDel(FX_KEY); else lsSet(FX_KEY, id);
  renderFxSection();
  applyFx().then(function(ok){ if(!ok) toast('تعذّر تحميل المؤثر. تأكد من الإنترنت وحاول مرة أخرى.', 'err'); });
}
function setFxWhere(w){
  if(w === 'full') lsSet(FX_WHERE_KEY, 'full'); else lsDel(FX_WHERE_KEY);
  renderFxSection();
  applyFx();
}
/* =========================================================
   شكل الوجوه: رسومات دردشتنا مكان وجوه الهاتف (js/appemoji.js، يصنعه tools/emoji/build.mjs)، أو وجوه الهاتف كما هي.
   لهذا الهاتف فقط، والرسومات هي الأصل. الرسالة نفسها لا تتغير.
   ========================================================= */
var EMO_KEY = 'ourchat_emo';
function getEmoPref(){ return lsGet(EMO_KEY) === 'phone' ? 'phone' : 'app'; }
var _emoP = null;
function loadAppEmo(){
  if(window.AppEmo) return Promise.resolve(true);
  if(!_emoP) _emoP = new Promise(function(res){
    loadScript([fileUrl('js/appemoji.js')], function(){ res(!!window.AppEmo); }, function(){ _emoP = null; res(false); });
  });
  return _emoP;
}
function applyAppEmo(){
  if(getEmoPref() === 'phone'){ if(window.AppEmo) AppEmo.stop(); return Promise.resolve(true); }
  return loadAppEmo().then(function(ok){ if(ok && getEmoPref() === 'app') AppEmo.start(); return ok; });
}
function renderEmoSection(){
  var seg = $('emoStyle'); if(!seg) return;
  var cur = getEmoPref();
  seg.innerHTML = [['app', 'رسومات دردشتنا', '<span class="emo-demo">😂❤️👍</span>'], ['phone', 'وجوه الهاتف', '<span class="emo-demo noaemo">😂❤️👍</span>']].map(function(o){
    return '<button type="button" class="' + (cur === o[0] ? 'on' : '') + '" onclick="setEmoPref(' + jsq(o[0]) + ')" aria-pressed="' + (cur === o[0]) + '">' + o[2] + '<span>' + esc(o[1]) + '</span></button>';
  }).join('');
}
function setEmoPref(v){
  if(v === 'phone') lsSet(EMO_KEY, 'phone'); else lsDel(EMO_KEY);
  renderEmoSection();
  applyAppEmo().then(function(ok){ if(!ok) toast('تعذّر تحميل رسومات الوجوه. تأكد من الإنترنت وحاول مرة أخرى.', 'err'); });
}
/* =========================================================
   شكل التطبيق: أين تجلس الأقسام والأزرار. الألوان وحدها في «ثيم التطبيق».
   البطاقات هنا، والعمل نفسه في js/shapes.js الذي لا يُحمَّل إلا عند اختيار شكل.
   ========================================================= */
var APP_SHAPES = [
  { id: 'original', label: 'الأصلي', sub: 'الشكل الذي تعرفه' },
  { id: 'majlis',   label: 'مجلس',   sub: 'ثلاثة أقسام، والأدوات بجانب الكتابة' },
  { id: 'barq',     label: 'برق',    sub: 'سطر واحد للبحث والتنقل، وبلا حركات' }
];
function shapeLabel(id){ var s = APP_SHAPES.find(function(x){ return x.id === id; }); return s ? s.label : ''; }
/* رسم صغير لكل شكل، بألوان ثيمك الحالي */
function shapeSketch(id){
  var bar = '<rect width="100" height="17" fill="var(--sk-bar)"/>', rows = '', i;
  for(i = 0; i < 4; i++) rows += '<circle cx="86" cy="' + (46 + i * 19) + '" r="6.5" fill="var(--accent-soft)"/><rect x="40" y="' + (41 + i * 19) + '" width="34" height="4" rx="2" fill="var(--ink)" opacity=".7"/><rect x="28" y="' + (48 + i * 19) + '" width="46" height="3" rx="1.5" fill="var(--sub)" opacity=".5"/>';
  if(id === 'original')
    return '<svg viewBox="0 0 100 138" aria-hidden="true" style="--sk-bar:var(--surface)"><rect width="100" height="138" fill="var(--surface)"/>' + bar
      + '<rect x="62" y="6" width="28" height="5" rx="2.5" fill="var(--ink)"/><path d="M0 17h100M0 121h100" stroke="var(--line)"/><circle cx="87" cy="28" r="5" fill="var(--accent)"/><circle cx="72" cy="28" r="5" fill="var(--accent-soft)"/><circle cx="57" cy="28" r="5" fill="var(--accent-soft)"/>' + rows
      + '<rect x="79" y="125" width="16" height="8" rx="4" fill="var(--accent-soft)"/><circle cx="87" cy="129" r="2.5" fill="var(--accent)"/><circle cx="62" cy="129" r="2.5" fill="var(--sub)"/><circle cx="38" cy="129" r="2.5" fill="var(--sub)"/><circle cx="13" cy="129" r="2.5" fill="var(--sub)"/></svg>';
  if(id === 'barq'){
    for(rows = '', i = 0; i < 6; i++) rows += '<rect x="82" y="' + (24 + i * 15) + '" width="9" height="9" rx="1.5" fill="var(--accent-soft)"/><rect x="44" y="' + (25 + i * 15) + '" width="33" height="3.4" fill="var(--ink)" opacity=".7"/><rect x="28" y="' + (31 + i * 15) + '" width="49" height="2.4" fill="var(--sub)" opacity=".5"/><path d="M9 ' + (36.5 + i * 15) + 'h82" stroke="var(--line)" stroke-width=".8"/>';
    return '<svg viewBox="0 0 100 138" aria-hidden="true"><rect width="100" height="138" fill="var(--surface)"/><rect x="62" y="8" width="28" height="5" fill="var(--ink)"/><circle cx="13" cy="10.5" r="4" fill="var(--accent-soft)"/><path d="M0 18h100" stroke="var(--line)"/>' + rows
      + '<path d="M0 115h100" stroke="var(--accent)" stroke-width="1.6"/><rect x="24" y="120" width="70" height="13" rx="2" fill="var(--surface-2)"/><rect x="62" y="125" width="25" height="3.2" fill="var(--ink)"/><path d="M59 122.5v8" stroke="var(--accent)" stroke-width="1.4"/><path d="M8 123h9M8 126.5h9M8 130h9" stroke="var(--ink)" stroke-width="1.3"/></svg>';
  }
  return '<svg viewBox="0 0 100 138" aria-hidden="true" style="--sk-bar:var(--accent)"><rect width="100" height="138" fill="var(--surface)"/>' + bar
    + '<rect x="58" y="6" width="32" height="5" rx="2.5" fill="var(--accent-ink)"/><path d="M8 6h9M8 9h9M8 12h9" stroke="var(--accent-ink)" stroke-width="1.2"/><rect x="74" y="24" width="18" height="8" rx="4" fill="var(--accent-soft)"/><rect x="50" y="24" width="20" height="8" rx="4" fill="var(--surface-2)"/><rect x="26" y="24" width="20" height="8" rx="4" fill="var(--surface-2)"/>' + rows
    + '<path d="M0 121h100" stroke="var(--line)"/><rect x="6" y="105" width="34" height="11" rx="5.5" fill="var(--accent)"/><rect x="80.8" y="118.8" width="4.4" height="4.4" fill="var(--saffron)" transform="rotate(45 83 121)"/><circle cx="83" cy="130" r="2.8" fill="var(--accent)"/><circle cx="50" cy="130" r="2.8" fill="var(--sub)"/><circle cx="17" cy="130" r="2.8" fill="var(--sub)"/></svg>';
}
function renderShapeSection(){
  var row = $('shapesRow'); if(!row) return;
  var cur = window.Shapes ? Shapes.current() : 'original';
  row.innerHTML = APP_SHAPES.map(function(s){
    var on = s.id === cur;
    return '<button type="button" class="look-card shape-card' + (on ? ' on' : '') + '" onclick="onShapeClick(' + jsq(s.id) + ')" aria-pressed="' + on + '">'
      + '<span class="look-prev">' + shapeSketch(s.id) + '</span><span class="lk-name">' + esc(s.label) + '</span><span class="sp-sub">' + esc(s.sub) + '</span>'
      + (on ? '<span class="shop-price-tag active">مفعّل ✓</span>' : '') + '</button>';
  }).join('');
  $('shapeOrder').classList.toggle('hidden', cur === 'original');
  if(cur !== 'original') $('shapeReady').innerHTML = Shapes.ready().map(function(r){
    return '<button type="button" onclick="Shapes.pick(' + jsq(r.id) + ')" aria-pressed="' + r.on + '">' + esc(r.name) + '</button>';
  }).join('');
}
var _shapeBusy = false;
async function onShapeClick(id){
  if(_shapeBusy || !_stUser() || isGuestMode || id === (window.Shapes ? Shapes.current() : 'original')) return;
  _shapeBusy = true;
  var ok = await loadShapes();
  _shapeBusy = false;
  if(!ok){ toast('تعذّر تحميل هذا الشكل. تأكد من الإنترنت وحاول مرة أخرى.', 'err'); return; }
  Shapes.set(id);
}
/* at: the row to reach in «حسابي › الشكل», from the store. We stop at the title above it */
function openMyLookSection(at){
  hideModal('starsThemeModal'); hideModal('gamesModal');
  if(typeof toggleMyProfile === 'function') toggleMyProfile(true, 'look');
  setTimeout(function(){
    var el = $('mp-look-sec'), row = typeof at === 'string' && $(at);
    if(row){ el = row.previousElementSibling; while(el && !el.classList.contains('shop-sub-h')) el = el.previousElementSibling; el = el || row; }
    if(el && el.scrollIntoView){ try{ el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(e){ el.scrollIntoView(); } }
  }, 150);
}
var onlineFrFromProfile = false;
function openOnlineFrameFromProfile(){
  onlineFrFromProfile = true;
  if(typeof toggleMyProfile === 'function') toggleMyProfile(false);
  showModal('starsThemeModal');
  openShopOnlineFrame();
}
function backFromOnlineFrame(){
  if(onlineFrFromProfile){
    onlineFrFromProfile = false;
    showThemeStep('main');
    hideModal('starsThemeModal');
    openMyLookSection();
  }else showThemeStep('main');
}

function applyAppThemeFromFrame(frameId){
  var d = document.documentElement;
  if(!frameId || frameId === 'none' || String(frameId).indexOf('url:') === 0){
    d.removeAttribute('data-app-theme');
  }else{
    d.setAttribute('data-app-theme', frameId);
  }
}

/* الإطار صار منفصل عن ثيم التطبيق. refreshMyAvatarUI يطبّق ثيمك المختار (أو ثيمك القديم لو ما اخترت للحين) */
if(typeof refreshMyAvatarUI === 'function'){
  var _origRefreshMyAvTheme = refreshMyAvatarUI;
  refreshMyAvatarUI = function(){
    _origRefreshMyAvTheme();
    applyMyLook();
  };
}
if(typeof toggleMyProfile === 'function'){
  var _origToggleMyProfileLook = toggleMyProfile;
  toggleMyProfile = function(show, tab){
    _origToggleMyProfileLook(show, tab);
    if(show) renderMyLookSection();
  };
}

function openStarsThemeModal(section){
  if(typeof toggleMyProfile === 'function') toggleMyProfile(false);
  if(typeof hideModal === 'function') hideModal('gamesModal');
  var shopDet = $('storeShopSection');
  var missDet = $('storeMissionsSection');
  if(shopDet) shopDet.open = (section !== 'missions');
  if(missDet) missDet.open = (section === 'missions');
  renderStoreShop();
  renderStoreMissions();
  refreshStarsUI();
  showThemeStep('main');
  showModal('starsThemeModal');
  if(section === 'missions'){
    setTimeout(function(){ scrollThemeTo('storeMissionsSection'); }, 120);
  }
}

function showThemeStep(step){
  if($('thStepMain')) $('thStepMain').classList.toggle('hidden', step !== 'main');
  if($('thStepShopAction')) $('thStepShopAction').classList.toggle('hidden', step !== 'shopAction');
  if($('thStepOnlineFrame')) $('thStepOnlineFrame').classList.toggle('hidden', step !== 'onlineFrame');
}

function scrollThemeTo(id){
  var el = $(id);
  if(!el) return;
  if(el.tagName === 'DETAILS') el.open = true;
  if(el.scrollIntoView){
    try{ el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(e){ el.scrollIntoView(); }
  }
}

/* =========================================================
   Stars, Game Wins & Missions Engine
   ========================================================= */
function _stUser(){ return (typeof me !== 'undefined' && me && me.user) ? me.user : ''; }
function _todayKey(){
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}

function getUserStars(){
  var u = _stUser(); if(!u) return 0;
  var n = parseInt(lsGet('ourchat_stars_' + u) || '0', 10);
  return isNaN(n) || n < 0 ? 0 : n;
}
/* كل تغيير في النجوم يمرّ عبر walletChange. الكسب من المهام فقط، والخادم هو من يدفعه (mission_claim) */
function spendUserStars(price, reason){
  walletChange(-Math.abs(price || 0), reason || 'spend');
}

function getGamesWonCount(){
  var u = _stUser(); if(!u) return 0;
  var n = parseInt(lsGet('ourchat_games_won_' + u) || '0', 10);
  return isNaN(n) || n < 0 ? 0 : n;
}
function getSpecificGameWins(gameId){
  var u = _stUser(); if(!u) return 0;
  var n = parseInt(lsGet('ourchat_wins_' + gameId + '_' + u) || '0', 10);
  return isNaN(n) || n < 0 ? 0 : n;
}
function getShopPurchasesCount(){
  var u = _stUser(); if(!u) return 0;
  var n = parseInt(lsGet('ourchat_purchases_' + u) || '0', 10);
  return isNaN(n) || n < 0 ? 0 : n;
}
function recordStorePurchaseCount(){
  var u = _stUser(); if(!u || isGuestMode) return;
  lsSet('ourchat_purchases_' + u, String(getShopPurchasesCount() + 1));
  refreshStarsUI();
}
function recordStoreGameWin(gameId, isFriendMatch, opponentCode){
  if(!isFriendMatch || !opponentCode || !_walletCanSync()) return;
  var u = _stUser();
  // الخادم هو من يعدّ الفوز: يبان في بروفايلك ولأصحابك، وتُحسب به المهام
  try{
    db.rpc('record_game_win', { p_game: gameId, p_opponent: opponentCode }).then(function(r){
      if(r && !r.error && r.data > 0 && _stUser() === u) _gameWinCounted(u, gameId, r.data);
    }, function(){});
  }catch(e){}
}
function _gameWinCounted(u, gameId, total){
  if(typeof myGameWinsCache !== 'undefined') myGameWinsCache = null;
  lsSet('ourchat_games_won_' + u, String(total));
  lsSet('ourchat_wins_' + gameId + '_' + u, String(getSpecificGameWins(gameId) + 1));
  refreshStarsUI();
  Addons.emit('game:win', { game: gameId, total: total });
  var claimable = countClaimableMissions();
  if(claimable > 0 && typeof toast === 'function'){
    toast('لديك مهمة مكتملة في جدول المهام! استلم نجومك ⭐', 'ok', {
      action: 'المهام',
      onAction: function(){ openStarsThemeModal('missions'); }
    });
  }
}

function getUnlockedFramesMap(){
  var u = _stUser(), map = { none: true };
  if(!u) return map;
  try{
    var saved = JSON.parse(lsGet('ourchat_unlocked_frames_' + u) || '{}');
    if(saved && typeof saved === 'object') Object.keys(saved).forEach(function(k){ if(saved[k]) map[k] = true; });
  }catch(e){}
  if(typeof getFrameStyle === 'function' && me && me.code){
    var eq = getFrameStyle(me.code);
    if(eq) map[eq] = true;
  }
  return map;
}
function markFrameUnlocked(frameId){
  var u = _stUser(); if(!u) return;
  var map = getUnlockedFramesMap();
  map[frameId] = true;
  lsSet('ourchat_unlocked_frames_' + u, JSON.stringify(map));
  walletPersist();
}

function getClaimedMissionsMap(){
  var u = _stUser(); if(!u) return {};
  try{
    var d = JSON.parse(lsGet('ourchat_missions_' + u) || '{}');
    return (d && typeof d === 'object') ? d : {};
  }catch(e){ return {}; }
}
function markMissionClaimed(key){
  var u = _stUser(); if(!u) return;
  var map = getClaimedMissionsMap();
  map[key] = true;
  lsSet('ourchat_missions_' + u, JSON.stringify(map));
}
/* الخادم دفع الجائزة */
function _missionPaid(stars){
  if(typeof tone === 'function' && soundOn()){
    tone(784, 0, 0.12, 0.12);
    tone(1046.5, 0.1, 0.2, 0.14);
  }
  toast('تم استلام ⭐ ' + arDigits(stars) + ' نجمة بنجاح! 🎉', 'ok');
}
/* الخادم لم يحتسب المهمة: ترجع إلى الجدول، ويرجع الرصيد كما هو عنده */
function _missionRefused(u, key){
  var map = getClaimedMissionsMap();
  delete map[key];
  lsSet('ourchat_missions_' + u, JSON.stringify(map));
  renderStoreMissions();
  if($('bbStatsBox') && !$('bbStatsBox').classList.contains('hidden')) renderBbStats();
  toast('لم تُحتسب هذه المهمة على حسابك، فلم تُضف نجومها.', 'err', { ms: 4500 });
}

/* =========================================================
   محفظة النجوم على الخادم
   الخادم هو المرجع للرصيد. كل كسب أو صرف يُسجَّل محليًا في طابور عمليات
   بمعرّف فريد، ثم يُرسَل واحدًا واحدًا. الصرف يذهب إلى wallet_add. والكسب اسم
   مهمة فقط يذهب إلى mission_claim: الخادم يتأكد من شرطها ويدفع جائزتها مرة واحدة.
   الرصيد المعروض = رصيد الخادم + العمليات التي لم تصل بعد. لا نرفع "رصيدًا
   كاملًا" أبدًا، فلا يرجع رصيد مصروف، ولا يمسح جهازٌ فشل تحميله الرصيدَ.
   المهام المستلمة وعدد المشتريات والفوز تأتي من الخادم. الإطارات تُدمج عليه.
   (الإنفاق داخل البرنامج فقط، بلا سحب نقدي.)
   ========================================================= */
var _walletLoaded   = false;  // true فقط بعد تحميل ناجح من الخادم لهذا المستخدم
var _walletUser     = '';     // المستخدم الذي يخصّه التحميل
var _walletPersistT = null;   // مؤقّت حفظ المقتنيات المؤجّل
var _walletRetryT   = null;   // مؤقّت إعادة المحاولة
var _walletRetryN   = 0;
var _walletFlushing = false;
var _walletLoading  = false;
var _walletSettled  = 0;      // عدد العمليات التي استقرّت على الخادم

function _walletCanSync(){
  return (typeof me !== 'undefined' && me && me.user)
      && !(typeof isGuestMode !== 'undefined' && isGuestMode)
      && (typeof db !== 'undefined' && db && db.rpc);
}

/* طابور العمليات التي لم يؤكّدها الخادم بعد: [{op, d, r}] */
function _walletPendingKey(u){ return 'ourchat_wallet_pending_' + u; }
function _walletPending(u){
  try{
    var a = JSON.parse(lsGet(_walletPendingKey(u)) || '[]');
    return Array.isArray(a) ? a.filter(function(x){ return x && x.op && typeof x.d === 'number'; }) : [];
  }catch(e){ return []; }
}
function _walletSavePending(u, a){
  if(a && a.length) lsSet(_walletPendingKey(u), JSON.stringify(a));
  else lsDel(_walletPendingKey(u));
}
function _walletPendingSum(u){
  return _walletPending(u).reduce(function(s, x){ return s + x.d; }, 0);
}
function _walletOpId(){
  return Date.now().toString(36) + '-' + (typeof randCode === 'function' ? randCode(10) : String(Math.random()).slice(2, 12));
}

// الرصيد المعروض = رصيد الخادم + ما لم يصل بعد
function _walletApplyServerStars(u, srvStars){
  var n = parseInt(srvStars, 10);
  if(isNaN(n) || n < 0) return;
  lsSet('ourchat_stars_' + u, String(Math.max(0, n + _walletPendingSum(u))));
  if(typeof refreshStarsUI === 'function') refreshStarsUI();
}

/* يسجّل كسبًا (موجب) أو صرفًا (سالب). op اختياري: معرّف ثابت للعملية
   (مثل 'mission:<id>') كي لا تُحسب جائزة المهمة مرّتين من جهازين. */
function walletChange(delta, reason, op){
  var u = _stUser(); if(!u) return;
  delta = Math.trunc(Number(delta) || 0);
  if(!delta) return;
  lsSet('ourchat_stars_' + u, String(Math.max(0, getUserStars() + delta)));
  if(_walletCanSync()){
    var q = _walletPending(u);
    q.push({ op: String(op || _walletOpId()), d: delta, r: String(reason || 'other') });
    _walletSavePending(u, q);
    _walletFlush();
  }
  if(typeof refreshStarsUI === 'function') refreshStarsUI();
}

// خطأ من الخادم يعني أن العملية نفسها مرفوضة (لا فائدة من إعادتها)
function _walletIsFinalError(err){
  var msg = String((err && err.message) || '');
  return /bad_delta|bad_op/.test(msg);
}

// يرسل العمليات المعلّقة واحدة واحدة، بالترتيب
function _walletFlush(){
  var u = _stUser();
  if(_walletFlushing || !_walletLoaded || _walletUser !== u || !_walletCanSync()) return;
  var q = _walletPending(u);
  if(!q.length) return;
  var it = q[0], mission = it.r === 'mission' ? it.op.slice('mission:'.length) : '';
  _walletFlushing = true;
  var done = function(r){
    _walletFlushing = false;
    if(_stUser() !== u) return;
    var err = !r ? { message: 'no_response' } : r.error;
    if(err || !r.data){
      if(!_walletIsFinalError(err)){ _walletScheduleRetry(); return; }
    }
    // استقرّت العملية (نجحت، أو سبق تسجيلها، أو رُفضت): نزيلها من الطابور
    _walletSavePending(u, _walletPending(u).filter(function(x){ return x.op !== it.op; }));
    _walletSettled++;
    var d = (r && r.data) || {};
    if(mission && d.ok) _missionPaid(it.d);
    else if(mission && !d.dup) _missionRefused(u, mission);
    if(d.stars !== undefined && d.stars !== null) _walletApplyServerStars(u, d.stars);
    else _walletLoad();
    if(d.short && typeof toast === 'function'){
      toast('رصيدك من النجوم على حسابك لا يكفي، فلم تُخصم هذه العملية.', 'err', { ms: 4500 });
    }
    _walletRetryN = 0;
    _walletFlush();
  };
  try{
    (mission ? db.rpc('mission_claim', { p_mission: mission }) : db.rpc('wallet_add', { p_delta: it.d, p_reason: it.r, p_op: it.op }))
      .then(done, function(){ _walletFlushing = false; _walletScheduleRetry(); });
  }catch(e){ _walletFlushing = false; _walletScheduleRetry(); }
}

function _walletScheduleRetry(){
  if(_walletRetryT) return;
  var ms = Math.min(60000, 3000 * Math.pow(2, Math.min(_walletRetryN++, 5)));
  _walletRetryT = setTimeout(function(){
    _walletRetryT = null;
    if(!_walletLoaded) _walletLoad(); else _walletFlush();
  }, ms);
}

// يرفع الإطارات المملوكة (الخادم يدمجها ولا يكتب فوقها). p_stars يتجاهله الخادم؛ للتوافق فقط
function _walletPushData(){
  if(!_walletLoaded || !_walletCanSync()) return;
  try{
    db.rpc('wallet_put', { p_stars: getUserStars(), p_data: { frames: getUnlockedFramesMap() } }).then(function(){}, function(){});
  }catch(e){}
}

// يُستدعى بعد تسجيل الدخول
function walletInit(){
  if(!_walletCanSync()) return;
  if(_walletUser !== me.user){
    _walletUser = me.user;
    _walletLoaded = false;
    _walletRetryN = 0;
    if(_walletRetryT){ clearTimeout(_walletRetryT); _walletRetryT = null; }
  }
  _walletLoad();
}

/* يحمّل من الخادم. فشل التحميل = "لم يُحمَّل": لا نرفع شيئًا ونعيد المحاولة لاحقًا. */
function _walletLoad(){
  var u = _stUser();
  if(_walletLoading || !_walletCanSync() || u !== _walletUser) return;
  _walletLoading = true;
  var settled = _walletSettled;
  var fail = function(){ _walletLoading = false; if(_stUser() === u) _walletScheduleRetry(); };
  try{
    db.rpc('wallet_get').then(function(r){
      _walletLoading = false;
      if(_stUser() !== u) return;
      if(!r || r.error || !r.data){ _walletScheduleRetry(); return; }
      if(settled !== _walletSettled){ _walletLoad(); return; }   // استقرّت عملية أثناء الطلب، فهذا الرد أقدم منها
      var srv = r.data || {};
      var sd  = (srv.data && typeof srv.data === 'object') ? srv.data : {};
      // الإطارات المملوكة: اتحاد
      var fr = getUnlockedFramesMap();
      if(sd.frames && typeof sd.frames === 'object'){
        Object.keys(sd.frames).forEach(function(k){ if(sd.frames[k]) fr[k] = true; });
      }
      lsSet('ourchat_unlocked_frames_' + u, JSON.stringify(fr));
      if(srv.wins) _walletApplyCounts(u, sd, srv.wins);

      _walletLoaded = true;
      _walletRetryN = 0;
      _walletApplyServerStars(u, srv.stars);   // النجوم: رصيد الخادم هو المرجع
      if(srv.addons) Addons.sync(srv.addons.own);   // الإضافات المملوكة (js/addons.js)
      _walletPushData();
      _walletFlush();
    }, fail);
  }catch(e){ fail(); }
}
/* المهام المستلمة وعدد المشتريات والفوز كما عند الخادم، ومعها ما لم يصل إليه بعد */
function _walletApplyCounts(u, sd, wins){
  var ms = {}, got = (sd.missions && typeof sd.missions === 'object') ? sd.missions : {}, buys = parseInt(sd.purchases, 10) || 0, all = 0;
  Object.keys(got).forEach(function(k){ if(got[k]) ms[k] = true; });
  _walletPending(u).forEach(function(x){
    if(x.r === 'mission') ms[x.op.slice('mission:'.length)] = true;
    else buys++;
  });
  lsSet('ourchat_missions_' + u, JSON.stringify(ms));
  lsSet('ourchat_purchases_' + u, String(buys));
  ['xo', 'uno', 'snakes', 'chess', 'blockblast', 'memory'].forEach(function(g){
    var n = parseInt(wins[g], 10) || 0; all += n;
    lsSet('ourchat_wins_' + g + '_' + u, String(n));
  });
  lsSet('ourchat_games_won_' + u, String(all));
}

// حفظ مؤجّل للإطارات المملوكة
function walletPersist(){
  if(!_walletLoaded || !_walletCanSync()) return;
  if(_walletPersistT) clearTimeout(_walletPersistT);
  _walletPersistT = setTimeout(function(){ _walletPersistT = null; _walletPushData(); }, 500);
}

// عند عودة الإنترنت أو الرجوع إلى التطبيق: نكمل الإرسال ونحدّث الرصيد من الخادم
if(typeof window !== 'undefined' && window.addEventListener){
  window.addEventListener('online', function(){
    if(_walletRetryT){ clearTimeout(_walletRetryT); _walletRetryT = null; }
    _walletRetryN = 0;
    if(!_walletLoaded) _walletLoad(); else _walletFlush();
  });
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'visible' && _walletCanSync() && _walletUser === _stUser()) _walletLoad();
  });
}

var storeShowCompletedMissions = false;

function _buildChainMissions(chainCfg, curVal, claimedMap){
  var all = [];
  var presets = chainCfg.presets;
  for(var i = 0; i < presets.length; i++){
    var p = presets[i];
    all.push({
      id: p.id,
      title: p.title,
      stars: p.stars,
      cur: Math.min(curVal, p.target),
      target: p.target,
      claimed: !!claimedMap[p.id]
    });
  }
  var lastPreset = presets[presets.length - 1];
  var extraIdx = 1;
  while(true){
    var lastEntry = all[all.length - 1];
    var unclaimedCount = all.filter(function(x){ return !x.claimed; }).length;
    if(unclaimedCount >= 2 && lastEntry.target > curVal) break;
    var nextTarget = lastPreset.target + extraIdx * chainCfg.step;
    var nextStars = lastPreset.stars + extraIdx * chainCfg.starStep;
    var nextId = chainCfg.prefix + nextTarget;
    all.push({
      id: nextId,
      title: chainCfg.fmtTitle(nextTarget),
      stars: nextStars,
      cur: Math.min(curVal, nextTarget),
      target: nextTarget,
      claimed: !!claimedMap[nextId]
    });
    extraIdx++;
    if(extraIdx > 60) break;
  }
  var activeShown = 0;
  return all.filter(function(m, i){
    if(m.claimed) return true;
    if(chainCfg.closed && i >= presets.length) return false;
    if(m.cur >= m.target) return true;
    activeShown++;
    return activeShown <= 2;
  });
}

/* الشروط والجوائز هنا للعرض. ما يُدفع فعلًا مكتوب في _mission_rule على الخادم، فأي تغيير يكون في المكانين */
function getStoreMissionsList(){
  var claimed = getClaimedMissionsMap();
  var friendsCnt = (typeof myFriends !== 'undefined' && Array.isArray(myFriends)) ? myFriends.length : 0;
  // المجموعة تُحسب إذا كان فيها 3 حسابات على الأقل، وأنت منهم. الضيوف لا يُحسبون
  var groupsCnt = (typeof myGroups !== 'undefined' && Array.isArray(myGroups))
    ? myGroups.filter(function(g){
        return !isCallCode(g.code) && (g.members || []).filter(function(u){ return !isGuestName(u); }).length >= 3;
      }).length
    : 0;
  var hasAv = !!(typeof me !== 'undefined' && me && (me.avatar_url || (typeof avatarsByCode !== 'undefined' && avatarsByCode[me.code])));
  var wins = getGamesWonCount();
  var chessWins = getSpecificGameWins('chess');
  var unoWins = getSpecificGameWins('uno');
  var sdWins = getSpecificGameWins('sudoku');
  var bbBest = (typeof getBlockBlastBestScore === 'function') ? getBlockBlastBestScore() : (parseInt(lsGet('ourchat_bb_best_' + _stUser()) || '0', 10) || 0);
  var memWins = getSpecificGameWins('memory');
  var buys = getShopPurchasesCount();
  var dailyId = 'daily_' + _todayKey();

  var list = [];

  list = list.concat(_buildChainMissions({
    prefix: 'add_f',
    step: 25,
    starStep: 80,
    fmtTitle: function(n){ return 'أضف ' + arDigits(n) + ' صديقاً'; },
    presets: [
      { id:'add_f1',  target:1,  stars:5,   title:'أضف أول صديق' },
      { id:'add_f3',  target:3,  stars:15,  title:'أضف 3 أصدقاء' },
      { id:'add_f5',  target:5,  stars:25,  title:'أضف 5 أصدقاء' },
      { id:'add_f10', target:10, stars:50,  title:'أضف 10 أصدقاء' },
      { id:'add_f15', target:15, stars:65,  title:'أضف 15 صديقاً' },
      { id:'add_f20', target:20, stars:85,  title:'أضف 20 صديقاً' },
      { id:'add_f30', target:30, stars:120, title:'أضف 30 صديقاً' },
      { id:'add_f50', target:50, stars:200, title:'أضف 50 صديقاً' }
    ]
  }, friendsCnt, claimed));

  list = list.concat(_buildChainMissions({
    prefix: 'win_',
    step: 20,
    starStep: 80,
    fmtTitle: function(n){ return 'فُز بـ ' + arDigits(n) + ' لعبة مع الأصدقاء'; },
    presets: [
      { id:'win_1',  target:1,  stars:15,  title:'فُز بأول لعبة مع الأصدقاء' },
      { id:'win_3',  target:3,  stars:30,  title:'فُز بـ 3 ألعاب مع الأصدقاء' },
      { id:'win_5',  target:5,  stars:45,  title:'فُز بـ 5 ألعاب مع الأصدقاء' },
      { id:'win_10', target:10, stars:75,  title:'فُز بـ 10 ألعاب مع الأصدقاء' },
      { id:'win_15', target:15, stars:100, title:'فُز بـ 15 لعبة مع الأصدقاء' },
      { id:'win_25', target:25, stars:150, title:'فُز بـ 25 لعبة مع الأصدقاء' },
      { id:'win_40', target:40, stars:220, title:'فُز بـ 40 لعبة مع الأصدقاء' }
    ]
  }, wins, claimed));

  list = list.concat(_buildChainMissions({
    prefix: 'ch_win_',
    step: 10,
    starStep: 60,
    fmtTitle: function(n){ return 'فُز بـ ' + arDigits(n) + ' مباراة شطرنج ♞'; },
    presets: [
      { id:'ch_win_1',  target:1,  stars:20,  title:'فُز بأول مباراة شطرنج ♞' },
      { id:'ch_win_3',  target:3,  stars:40,  title:'فُز بـ 3 مباريات شطرنج ♞' },
      { id:'ch_win_5',  target:5,  stars:65,  title:'فُز بـ 5 مباريات شطرنج ♞' },
      { id:'ch_win_10', target:10, stars:110, title:'فُز بـ 10 مباريات شطرنج ♞' }
    ]
  }, chessWins, claimed));

  list = list.concat(_buildChainMissions({
    prefix: 'uno_win_',
    step: 10,
    starStep: 55,
    fmtTitle: function(n){ return 'فُز بـ ' + arDigits(n) + ' مباراة أونو 🃏'; },
    presets: [
      { id:'uno_win_1',  target:1,  stars:15,  title:'فُز بأول مباراة أونو 🃏' },
      { id:'uno_win_3',  target:3,  stars:35,  title:'فُز بـ 3 مباريات أونو 🃏' },
      { id:'uno_win_5',  target:5,  stars:55,  title:'فُز بـ 5 مباريات أونو 🃏' },
      { id:'uno_win_10', target:10, stars:100, title:'فُز بـ 10 مباريات أونو 🃏' }
    ]
  }, unoWins, claimed));

  var bbWins = getSpecificGameWins('blockblast');
  list = list.concat(_buildChainMissions({
    prefix: 'bb_win_',
    step: 10,
    starStep: 60,
    fmtTitle: function(n){ return 'فُز بـ ' + arDigits(n) + ' تحدي بلوك بلاست مع الأصدقاء 🧱'; },
    presets: [
      { id:'bb_win_1',  target:1,  stars:20,  title:'فُز بأول تحدي بلوك بلاست مع الأصدقاء 🧱' },
      { id:'bb_win_3',  target:3,  stars:40,  title:'فُز بـ 3 تحديات بلوك بلاست مع الأصدقاء 🧱' },
      { id:'bb_win_5',  target:5,  stars:65,  title:'فُز بـ 5 تحديات بلوك بلاست مع الأصدقاء 🧱' },
      { id:'bb_win_10', target:10, stars:110, title:'فُز بـ 10 تحديات بلوك بلاست مع الأصدقاء 🧱' }
    ]
  }, bbWins, claimed));

  list = list.concat(_buildChainMissions({
    prefix: 'mem_win_',
    step: 10,
    starStep: 55,
    fmtTitle: function(n){ return 'فُز بـ ' + arDigits(n) + ' جولات في لعبة الذاكرة 🧠'; },
    presets: [
      { id:'mem_win_1',  target:1,  stars:15,  title:'فُز بأول جولة في لعبة الذاكرة 🧠' },
      { id:'mem_win_3',  target:3,  stars:35,  title:'فُز بـ 3 جولات في لعبة الذاكرة 🧠' },
      { id:'mem_win_5',  target:5,  stars:55,  title:'فُز بـ 5 جولات في لعبة الذاكرة 🧠' },
      { id:'mem_win_10', target:10, stars:100, title:'فُز بـ 10 جولات في لعبة الذاكرة 🧠' }
    ]
  }, memWins, claimed));

  list = list.concat(_buildChainMissions({
    prefix: 'grp_',
    step: 5,
    starStep: 40,
    fmtTitle: function(n){ return 'انضم إلى ' + arDigits(n) + ' مجموعة، في كل منها ' + arDigits(3) + ' أعضاء أو أكثر'; },
    presets: [
      { id:'grp_1',  target:1,  stars:15, title:'أنشئ أو انضم لمجموعة فيها 3 أعضاء أو أكثر' },
      { id:'grp_3',  target:3,  stars:30, title:'انضم إلى 3 مجموعات، في كل منها 3 أعضاء أو أكثر' },
      { id:'grp_5',  target:5,  stars:50, title:'انضم إلى 5 مجموعات، في كل منها 3 أعضاء أو أكثر' },
      { id:'grp_10', target:10, stars:90, title:'انضم إلى 10 مجموعات، في كل منها 3 أعضاء أو أكثر' }
    ]
  }, groupsCnt, claimed));

  list = list.concat(_buildChainMissions({
    prefix: 'buy_',
    closed: true,   // آخرها 5 مشتريات. الدرجات الأبعد تظهر في «المستلمة» لمن استلمها سابقًا فقط
    step: 5,
    starStep: 45,
    fmtTitle: function(n){ return 'اشترِ ' + arDigits(n) + ' ثيمات أو مميزات'; },
    presets: [
      { id:'buy_1', target:1, stars:15, title:'اشترِ أول ثيم أو ميزة' },
      { id:'buy_3', target:3, stars:35, title:'اشترِ 3 ثيمات أو مميزات' },
      { id:'buy_5', target:5, stars:60, title:'اشترِ 5 ثيمات أو مميزات' }
    ]
  }, buys, claimed));

  if(typeof bbDailyMissions === 'function'){
    bbDailyMissions().forEach(function(m){ m.claimed = !!claimed[m.id]; list.push(m); });
  }

  list.push({ id:'set_av',  title:'ضع صورة لحسابك الشخصي', stars:10, cur:hasAv ? 1 : 0, target:1, claimed:!!claimed['set_av'] });
  list.push({ id:dailyId,   title:'مكافأة الدخول اليومي',   stars:10, cur:1,             target:1, claimed:!!claimed[dailyId] });

  return list;
}

function countClaimableMissions(){
  if(!_stUser() || (typeof isGuestMode !== 'undefined' && isGuestMode)) return 0;
  return getStoreMissionsList().filter(function(m){ return m.cur >= m.target && !m.claimed; }).length;
}

window.refreshStarsUI = function(){
  var stars = getUserStars();
  var claimable = countClaimableMissions();
  if($('topStarsCount')) $('topStarsCount').textContent = arDigits(stars);
  if($('topStarsDot')) $('topStarsDot').classList.toggle('hidden', claimable <= 0);
  if($('scMisDot')) $('scMisDot').classList.toggle('hidden', claimable <= 0);
  if($('storeStarsCount')) $('storeStarsCount').textContent = arDigits(stars);
  var uEl = $('storeStarsUnit');
  if(uEl) uEl.textContent = (UI_LANG === 'ar' ? stars >= 3 && stars <= 10 : stars !== 1) ? 'نجوم' : 'نجمة';
  if($('shopActStars')) $('shopActStars').textContent = arDigits(stars);
  if($('onlineFrStars')) $('onlineFrStars').textContent = arDigits(stars);
  var badge = $('storeClaimableBadge');
  if(badge){
    if(claimable > 0){
      badge.textContent = arDigits(claimable) + ' جاهزة للاستلام';
      badge.classList.remove('hidden');
    }else{
      badge.classList.add('hidden');
    }
  }
};

/* ===== الإضافات ===== ما في الفهرس (addons/catalog.json)، ويشغّلها js/addons.js */
function addonWhereHint(m){
  var ui = (m && m.ui) || {};
  if(ui.emoji) return 'تجدها في لوحة الوجوه داخل أي محادثة';
  if(ui.rec && ui.call) return 'تجدها عند زر 🎭 أثناء تسجيل رسالة صوتية أو في مكالمة';
  if(ui.rec) return 'تجدها عند زر 🎭 أثناء تسجيل رسالة صوتية';
  if(ui.call) return 'تجدها أثناء المكالمة';
  if(ui.attach) return 'تجدها عند زر «ملفات» أو «+» داخل أي محادثة';
  return '';
}
/* ===== المتجر: ثلاثة أقسام =====
   «ملصقات وابتسامات» و«الشكل» و«الأدوات والألعاب». مكان الإضافة يأتي من الفهرس (tools/addons.json):
     shelf: "stickers" أو "look" أو "tools". بدونه: ما له زر في لوحة الوجوه (ui.emoji) ملصقات، والباقي أدوات
     group: مجموعتها في الملصقات (STORE_STK_GROUPS). بدونه: «أخرى»
     added: يوم نزولها، مثل "2027-01-01". تحمل علامة «جديد» شهرًا بعده
     tags: كلمات إضافية للبحث (اختياري)
   فتُضاف حزمة جديدة بسطر في الفهرس فقط، بلا تغيير هنا. */
var STORE_STK_GROUPS = [
  { id: 'school', name: 'المدرسة' },
  { id: 'work',   name: 'العمل' },
  { id: 'events', name: 'المناسبات' },
  { id: 'chars',  name: 'الشخصيات' },
  { id: 'make',   name: 'اصنعها بنفسك' },
  { id: 'other',  name: 'أخرى' }
];
var STORE_NEW_DAYS = 30;
var storeStkGroup = 'all';
/* ما في «حسابي › الشكل»: المتجر يدلّ عليه ولا يكرّره. at: العنصر الذي نصل إليه هناك */
var STORE_LOOK_LINKS = [
  { at: 'looksRow',        icon: '🎨', name: 'ثيم التطبيق',    about: 'ألوان التطبيق عندك أنت فقط. جرّب أي ثيم قبل أن تشتريه.' },
  { at: 'storeFramesGrid', icon: '🖼️', name: 'إطار صورتك',     about: 'يظهر الإطار حول صورتك عند كل أصحابك.' },
  { at: 'wallRow',         icon: '🌄', name: 'خلفية المحادثة', about: 'تظهر خلف الرسائل عندك أنت فقط.' },
  { at: 'fxRow',           icon: '❄️', name: 'مؤثرات متحركة',  about: 'ثلج ونجوم وفقاعات وغيرها، تتحرك فوق التطبيق.' },
  { at: 'emoStyle',        icon: '😊', name: 'شكل الوجوه',     about: 'رسومات دردشتنا مكان وجوه الهاتف، أو وجوه هاتفك كما هي.' },
  { at: 'shapesRow',       icon: '🧭', name: 'شكل التطبيق',    about: 'يغيّر مكان الأقسام والأزرار، ويبقى ثيمك كما هو.' }
];
function storeShelfOf(m){
  if(m.shelf === 'stickers' || m.shelf === 'look' || m.shelf === 'tools') return m.shelf;
  return (m.ui && m.ui.emoji) ? 'stickers' : 'tools';
}
/* التبويب الذي تظهر فيه الإضافة (storeSetStoreTab في games.js) */
window.storeTabFor = function(m){ var s = storeShelfOf(m || {}); return s === 'tools' ? 'games' : s; };
function storeGroupOf(m){
  return STORE_STK_GROUPS.some(function(g){ return g.id === m.group; }) ? m.group : 'other';
}
function storeIsNew(m){
  var t = Date.parse(m.added || '');
  return t > 0 && Date.now() - t < STORE_NEW_DAYS * 86400000;
}
function storeAddonCard(m){
  var isOn = !!Addons.state().on[m.id];
  var where = (isOn && !hasSettings(m)) ? addonWhereHint(m) : '';
  var rate = window.Ratings ? Ratings.parts('a:' + m.id, isOn) : { line: '', row: '' };   // النجوم (js/ratings.js)
  return '<div class="shop-perk-card" style="cursor:default;flex-wrap:wrap">'
    + (m.pics ? '<div class="ax-pics">' + m.pics.map(function(p){ return '<img src="./addons/packs/' + p + '.webp" alt="" width="84" height="84" loading="lazy" decoding="async">'; }).join('') + '</div>' : '')
    + '<div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 150px">'
    + '<span style="font-size:calc(24px*var(--fs));flex:0 0 auto" aria-hidden="true">' + esc(m.icon) + '</span>'
    + '<div style="min-width:0"><div style="font-weight:700;font-size:calc(15.5px*var(--fs))">' + esc(m.name) + (storeIsNew(m) ? ' <span class="store-new">جديد</span>' : '') + '</div><div style="font-size:calc(13px*var(--fs));color:var(--sub);margin-top:2px">' + esc(m.about) + '</div>'
    + (where ? '<div style="font-size:calc(12.5px*var(--fs));color:var(--ink);font-weight:600;margin-top:4px">' + esc(where) + '</div>' : '')
    + rate.line
    + '</div>'
    + '</div>'
    + (isOn
        ? '<span style="display:flex;gap:6px;flex:0 0 auto">' + (hasSettings(m) ? '<button type="button" class="m-btn tonal sm" onclick="openAddon(' + jsq(m.id) + ')">افتح</button>' : '') + '<button type="button" class="m-btn ghost sm" onclick="removeAddon(' + jsq(m.id) + ')">أزل</button></span>'
        : '<button type="button" class="m-btn sm" style="flex:0 0 auto" onclick="addAddon(' + jsq(m.id) + ',this)">أضف (مجاني)</button>')
    + rate.row
    + '</div>';
}
function storeLookCard(l){
  return '<div class="shop-perk-card" style="cursor:default">'
    + '<div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">'
    + '<span style="font-size:calc(24px*var(--fs));flex:0 0 auto" aria-hidden="true">' + l.icon + '</span>'
    + '<div style="min-width:0"><div style="font-weight:700;font-size:calc(15.5px*var(--fs))">' + esc(l.name) + '</div><div style="font-size:calc(13px*var(--fs));color:var(--sub);margin-top:2px">' + esc(l.about) + '</div></div>'
    + '</div>'
    + '<button type="button" class="m-btn tonal sm" style="flex:0 0 auto" onclick="openMyLookSection(' + jsq(l.at) + ')">افتح</button>'
    + '</div>';
}
/* الجديد أولًا، والباقي بترتيب الفهرس */
function storeNewFirst(list){
  return list.map(function(m, i){ return { m: m, i: i, n: storeIsNew(m) ? 0 : 1 }; })
    .sort(function(a, b){ return a.n - b.n || a.i - b.i; }).map(function(x){ return x.m; });
}
function storeStickersHTML(list){
  var groups = STORE_STK_GROUPS.filter(function(g){ return list.some(function(m){ return storeGroupOf(m) === g.id; }); });
  if(storeStkGroup !== 'all' && !groups.some(function(g){ return g.id === storeStkGroup; })) storeStkGroup = 'all';
  var chips = groups.length < 2 ? '' : [{ id: 'all', name: 'الكل' }].concat(groups).map(function(g){
    return '<button type="button" class="chip" aria-pressed="' + (g.id === storeStkGroup) + '" onclick="storeStkPick(' + jsq(g.id) + ')">' + esc(g.name) + '</button>';
  }).join('');
  if(!list.length) return { chips: '', list: '<div class="list-note">لا توجد ملصقات في المتجر الآن.</div>' };
  var html = groups.filter(function(g){ return storeStkGroup === 'all' || g.id === storeStkGroup; }).map(function(g){
    var mine = storeNewFirst(list.filter(function(m){ return storeGroupOf(m) === g.id; }));
    return (storeStkGroup === 'all' && groups.length > 1 ? '<div class="shop-sub-h">' + esc(g.name) + '</div>' : '')
      + '<div class="shop-perks-list">' + mine.map(storeAddonCard).join('') + '</div>';
  }).join('');
  return { chips: chips, list: html };
}
var storeStkShow = false;   // after a pick: the chosen group stays in sight in its row
window.storeStkPick = function(id){ storeStkGroup = id; storeStkShow = true; renderStoreAddons(); };
window.renderStoreAddons = function(){
  if(window.Ratings) Ratings.paint();
  var put = function(id, html){ var box = $(id); if(box) box.innerHTML = html; };
  put('storeLookList', STORE_LOOK_LINKS.filter(function(l){ return $(l.at); }).map(storeLookCard).join(''));
  Addons.catalog().then(function(all){
    var list = all.filter(function(m){ return !m.gone; });
    var on = function(shelf){ return list.filter(function(m){ return storeShelfOf(m) === shelf; }); };
    var stk = storeStickersHTML(on('stickers'));
    put('storeStkGroups', stk.chips);
    put('storeStickersList', stk.list);
    var chip = storeStkShow && document.querySelector('#storeStkGroups [aria-pressed="true"]');
    storeStkShow = false;
    if(chip && chip.scrollIntoView) try{ chip.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }catch(e){}
    var look = on('look');
    put('storeLookAddons', look.length ? '<div class="shop-sub-h">إضافات</div><div class="shop-perks-list">' + storeNewFirst(look).map(storeAddonCard).join('') + '</div>' : '');
    var tools = on('tools');
    put('storeAddonsList', storeNewFirst(tools).map(storeAddonCard).join(''));
    if($('storeToolsBox')) $('storeToolsBox').classList.toggle('is-empty', !tools.length);
    if($('storeFind') && $('storeFind').value.trim()) storeFind();
  }, function(){
    var no = '<div class="list-note">تعذّر فتح الإضافة. تأكد من الإنترنت وحاول مرة أخرى.</div>';
    put('storeStkGroups', ''); put('storeStickersList', no); put('storeAddonsList', no); put('storeLookAddons', '');
    if($('storeToolsBox')) $('storeToolsBox').classList.remove('is-empty');
  });
};
/* البحث: في كل المتجر، بالعربية وبلغة التطبيق. الهمزات والتاء المربوطة والتشكيل لا تفرّق */
function storeNorm(t){
  return String(t || '').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ').trim();
}
/* من أول الكلمة، فلا تجد «عمل» كلمة «عملاق». «ال» و«و» و«ب» قبلها لا تمنع */
function storeHits(q, words){
  var re = new RegExp('(^|[^\\p{L}\\p{N}])(ال|وال|بال|و|ب)?' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'u');
  return words.some(function(w){
    if(!w) return false;
    return re.test(storeNorm(w)) || (typeof appWords === 'function' && re.test(storeNorm(appWords(w))));
  });
}
window.storeFind = function(){
  var box = $('storeFound'), step = $('gmStepStore'), q = storeNorm($('storeFind') ? $('storeFind').value : '');
  if(!box) return;
  if(!q){
    box.classList.add('hidden'); box.innerHTML = '';
    if(step) step.classList.remove('finding');
    if(typeof storeSetStoreTab === 'function') storeSetStoreTab(typeof storeTabNow === 'string' ? storeTabNow : 'games');
    return;
  }
  if(step) step.classList.add('finding');
  box.classList.remove('hidden');
  var looks = STORE_LOOK_LINKS.filter(function(l){ return $(l.at) && storeHits(q, [l.name, l.about, 'الشكل']); });
  var games = (typeof STORE_GAMES_LIST !== 'undefined' ? STORE_GAMES_LIST : []).filter(function(g){ return storeHits(q, [g.title, g.subtitle, 'ألعاب']); });
  var draw = function(addons){
    var grp = function(m){ var g = STORE_STK_GROUPS.filter(function(x){ return x.id === storeGroupOf(m); })[0]; return storeShelfOf(m) === 'stickers' && g ? g.name : ''; };
    var found = addons.filter(function(m){ return storeHits(q, [m.name, m.about, grp(m)].concat(m.tags || [])); });
    var html = storeNewFirst(found).map(storeAddonCard).join('')
      + looks.map(storeLookCard).join('')
      + (games.length && typeof gmGameCardInner === 'function' ? games.map(function(g){
          return '<button type="button" class="store-app-card" onclick="selectGameOption(' + jsq(g.id) + ')">' + gmGameCardInner(g) + '<span class="m-btn sm" style="flex:0 0 auto">العب</span></button>';
        }).join('') : '');
    box.innerHTML = html ? '<div class="shop-perks-list store-found">' + html + '</div>'
      : '<div class="empty-state store-none"><div>لا شيء بهذا الاسم. جرّب كلمة أخرى.</div></div>';
  };
  draw([]);
  Addons.catalog().then(function(all){
    if(storeNorm($('storeFind').value) !== q) return;
    draw(all.filter(function(m){ return !m.gone; }));
  }, function(){});
};
function hasSettings(m){ return (m.hooks || []).indexOf('profile') >= 0; }   // قسم في «حسابي»
/* gone: أُزيلت من البرنامج كله (tools/remove-addon.js) */
function findAddon(id){ return Addons.catalog().then(function(list){ return list.find(function(m){ return m.id === id && !m.gone; }); }); }
window.addAddon = async function(id, btn){
  setBusy(btn, true);
  try{
    var m = await findAddon(id);
    await Addons.install(m);
    toast(m.say.added, 'ok', hasSettings(m) ? { action:'افتح', onAction:function(){ openAddon(id); } } : null);
  }catch(e){
    console.error('addon ' + id, e);
    toast('تعذّر فتح الإضافة. تأكد من الإنترنت وحاول مرة أخرى.', 'err');
  }
  setBusy(btn, false);
  renderStoreAddons();
};
window.removeAddon = async function(id){
  var m = await findAddon(id);
  if(!await uiConfirm(m.say.ask, m.say.after, 'أزله', true, 'close')) return;
  await Addons.remove(id);
  if(id === 'prayer'){ lsDel('ourchat_prayer'); lsDel('ourchat_addon_prayer'); }   // حتى لا يعود وحده (moveIn في js/addons.js)
  renderStoreAddons();
  toast(m.say.removed, 'ok');
};
/* من ضغط على ملصق وصله، ولم يضف إضافته بعد. يضيفها، فتُفتح أمامه (إلا إذا كان لمن طلبها ما يفعله بعدها: stay) */
window.offerAddon = async function(id, stay){
  if(!me || isGuestMode || Addons.state().on[id]) return;
  var m = await findAddon(id).catch(function(){});
  if(!m || !await uiConfirm(m.icon + ' ' + m.name, m.about, 'أضف (مجاني)', false, 'sparkle')) return;
  await addAddon(id);
  if(!stay && Addons.state().on[id] && activeChat && $('emojiPanel').classList.contains('hidden')){ emojiTab = id; toggleEmoji(); }
};
/* إعداداتها في «حسابي» */
window.openAddon = function(id){
  hideModal('starsThemeModal'); hideModal('gamesModal');
  toggleMyProfile(true, 'settings');
  setTimeout(function(){ var s = document.querySelector('#axProfile [data-addon="' + id + '"]'); if(s) s.scrollIntoView({ behavior:'smooth', block:'start' }); }, 250);
};

window.renderStoreShop = function(){
  var fGrid = $('storeFramesGrid');
  if(fGrid && typeof me !== 'undefined' && me){
    var curFrame = (typeof getFrameStyle === 'function') ? getFrameStyle(me.code) : 'none';
    var unlocked = getUnlockedFramesMap();
    var myAvUrl = (typeof getAvatar === 'function') ? getAvatar(me.code) : '';
    fGrid.innerHTML = STORE_FRAME_PRICES.map(function(fr){
      var isEq = (curFrame === fr.id);
      var isOwned = !!unlocked[fr.id] || fr.price === 0;
      var fc = fr.id !== 'none' ? (' av-framed frame-' + fr.id) : '';
      var tag = isEq
        ? '<span class="shop-price-tag active">مُفعّل ✓</span>'
        : (isOwned
            ? '<span class="shop-price-tag owned">' + (fr.price === 0 ? 'مجاني' : 'تفعيل') + '</span>'
            : '<span class="shop-price-tag">⭐ ' + arDigits(fr.price) + '</span>');
      return '<button type="button" class="shop-frame-card' + (isEq ? ' equipped' : '') + '" onclick="onStoreFrameClick(' + jsq(fr.id) + ')">'
        + '<span class="frame-prev' + fc + '"><img src="' + esc(myAvUrl) + '" alt=""></span>'
        + '<span class="sf-name">' + esc(fr.label) + '</span>'
        + tag + '</button>';
    }).join('');
  }

  var pList = $('storePerksList');
  if(pList){
    pList.innerHTML = STORE_FRIEND_PERKS.map(function(pk){
      return '<button type="button" class="shop-perk-card" onclick="openShopFriendAction(' + jsq(pk.id) + ')">'
        + '<div style="display:flex;align-items:center;gap:10px;min-width:0">'
        + '<span style="font-size:calc(24px*var(--fs));flex:0 0 auto">' + pk.icon + '</span>'
        + '<div style="min-width:0"><div style="font-weight:700;font-size:calc(15.5px*var(--fs))">' + esc(pk.label) + '</div><div style="font-size:calc(13px*var(--fs));color:var(--sub);margin-top:2px">' + esc(pk.sub) + '</div></div>'
        + '</div>'
        + '<span class="shop-price-tag" style="flex:0 0 auto">⭐ ' + arDigits(pk.price) + '</span>'
        + '</button>';
    }).join('');
  }
};

async function onStoreFrameClick(frameId){
  if(!_stUser() || isGuestMode) return;
  var item = STORE_FRAME_PRICES.find(function(x){ return x.id === frameId; });
  if(!item) return;
  var unlocked = getUnlockedFramesMap();
  var isOwned = !!unlocked[frameId] || item.price === 0;

  if(isOwned){
    if(typeof saveMyFrame === 'function') await saveMyFrame(frameId);
    renderStoreShop();
    return;
  }

  var stars = getUserStars();
  if(stars < item.price){
    toast('تحتاج ⭐ ' + arDigits(item.price) + ' نجمة لشراء "' + item.label + '" (رصيدك: ⭐ ' + arDigits(stars) + '). أنجز مهام أكثر!', 'err', { ms: 4500 });
    return;
  }
  var ok = await uiConfirm(
    'شراء "' + item.label + '"؟',
    'سيُخصم ⭐ ' + arDigits(item.price) + ' نجمة من رصيدك، وسيظهر إطارك لكل أصحابك.',
    'شراء وتطبيق',
    false,
    'sparkle'
  );
  if(!ok) return;
  var saved = (typeof saveMyFrame === 'function') ? await saveMyFrame(frameId, true) : false;
  if(!saved) return;
  markFrameUnlocked(frameId);
  spendUserStars(item.price, 'frame');
  recordStorePurchaseCount();
  renderStoreShop();
  toast('مبروك! تم تفعيل "' + item.label + '" ✨', 'ok');
}

function toggleCompletedMissionsView(){
  storeShowCompletedMissions = !storeShowCompletedMissions;
  renderStoreMissions();
}

function renderStoreMissions(){
  var wrap = $('storeMissionsWrap');
  if(!wrap) return;
  var allList = getStoreMissionsList();
  var claimedCount = allList.filter(function(m){ return m.claimed; }).length;
  var stageNum = Math.floor(claimedCount / 5) + 1;
  var visible = storeShowCompletedMissions ? allList : allList.filter(function(m){ return !m.claimed; });

  visible.sort(function(a, b){
    var ra = (!a.claimed && a.cur >= a.target) ? 0 : (a.claimed ? 2 : 1);
    var rb = (!b.claimed && b.cur >= b.target) ? 0 : (b.claimed ? 2 : 1);
    return ra - rb;
  });

  var rows = visible.map(function(m){
    var isClaimed = !!m.claimed;
    var isDone = m.cur >= m.target;
    var progTxt = (m.target > 1) ? ('<div class="m-prog">التقدم: ' + arDigits(m.cur) + ' / ' + arDigits(m.target) + '</div>') : '';
    var actionHtml;
    if(isClaimed){
      actionHtml = '<span class="m-done-badge">تم الاستلام ✓</span>';
    }else if(isDone){
      actionHtml = '<button type="button" class="m-btn success sm" onclick="claimStoreMission(' + jsq(m.id) + ',' + m.stars + ')">استلام</button>';
    }else{
      actionHtml = '<span class="m-lock-badge">غير مكتملة</span>';
    }
    return '<tr>'
      + '<td><div style="font-weight:600">' + esc(arDigits(m.title)) + '</div>' + progTxt + '</td>'
      + '<td class="m-star-cell">⭐ ' + arDigits(m.stars) + '</td>'
      + '<td style="text-align:var(--end)">' + actionHtml + '</td>'
      + '</tr>';
  }).join('');

  var foot = '<div class="missions-foot" style="padding:8px 10px;background:var(--surface-2);border-top:1px solid var(--line)">'
    + '<span style="font-size:calc(12.5px*var(--fs));font-weight:700;color:var(--sub)">🏆 المستوى ' + arDigits(stageNum) + ' • أنجزت ' + arDigits(claimedCount) + ' مهمة</span>'
    + (claimedCount > 0 ? '<button type="button" class="m-btn ghost sm" style="min-height:44px;padding:6px 12px" onclick="toggleCompletedMissionsView()">' + (storeShowCompletedMissions ? 'إخفاء المستلمة' : 'عرض المستلمة (' + arDigits(claimedCount) + ')') + '</button>' : '')
    + '</div>';

  wrap.innerHTML = '<table class="missions-tbl">'
    + '<thead><tr><th>المهمة</th><th>النجوم</th><th style="text-align:var(--end)">الحالة</th></tr></thead>'
    + '<tbody>' + rows + '</tbody></table>' + foot;
  refreshStarsUI();
}

function claimStoreMission(missionId, rewardStars){
  if(!_stUser() || isGuestMode) return;
  var claimed = getClaimedMissionsMap();
  if(claimed[missionId]) return;
  var m = getStoreMissionsList().find(function(x){ return x.id === missionId; });
  if(!m || m.cur < m.target) return;
  markMissionClaimed(missionId);
  walletChange(m.stars, 'mission', 'mission:' + missionId);
  renderStoreMissions();
  renderStoreShop();
}

/* ---------- Friend Perk Purchase Flow ---------- */
var shopActMode = null;
var shopSelectedFriend = null;
var shopSelectedEmoji = '👑';
var shopSelectedFile = null;
var shopPreviewUrl = '';

function openShopFriendAction(mode){
  if(!_stUser() || isGuestMode) return;
  var perk = STORE_FRIEND_PERKS.find(function(p){ return p.id === mode; });
  if(!perk) return;
  if(!myFriends || !myFriends.length){
    toast('أضف صديقاً أولاً من قسم (جهات الاتصال) لتتمكن من استخدام هذه الميزة.', 'err');
    return;
  }
  shopActMode = mode;
  shopSelectedFriend = myFriends[0];
  shopSelectedEmoji = STORE_FRIEND_EMOJIS[0];
  shopSelectedFile = null;
  if(shopPreviewUrl){ try{ URL.revokeObjectURL(shopPreviewUrl); }catch(e){} shopPreviewUrl = ''; }

  $('shopActTitle').textContent = perk.icon + ' ' + perk.label + ' (⭐ ' + arDigits(perk.price) + ')';
  $('shopActStars').textContent = arDigits(getUserStars());
  $('shopNickArea').classList.toggle('hidden', mode !== 'nick');
  $('shopPhotoArea').classList.toggle('hidden', mode !== 'photo');
  $('shopEmojiArea').classList.toggle('hidden', mode !== 'emoji');
  $('m-shop-act').textContent = '';
  if($('i-shop-photo')) $('i-shop-photo').value = '';
  if($('shopPhotoPreview')) $('shopPhotoPreview').classList.add('hidden');
  $('btnConfirmShopAct').textContent = 'شراء وتطبيق (⭐ ' + arDigits(perk.price) + ')';

  renderShopFriendPicker();
  syncShopActionForSelectedFriend();
  showThemeStep('shopAction');
}

function renderShopFriendPicker(){
  var box = $('shopFriendsPick');
  if(!box) return;
  box.innerHTML = myFriends.map(function(code){
    var nm = namesByCode[code] || code;
    var isSel = (code === shopSelectedFriend);
    return '<button type="button" class="shop-friend-item' + (isSel ? ' selected' : '') + '" onclick="selectShopFriend(' + jsq(code) + ')">'
      + '<img src="' + esc(getAvatar(code)) + '" alt=""' + fallbackAvatarAttr(nm, code, false) + '>'
      + '<div style="flex:1;min-width:0"><div class="noi18n"' + dirAttr(nm) + ' style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(nm) + '</div>'
      + '<div style="font-size:calc(12px*var(--fs));color:var(--sub)" dir="ltr">' + esc(code) + '</div></div>'
      + '<span style="font-weight:700;color:var(--accent)">' + (isSel ? '✓' : '') + '</span>'
      + '</button>';
  }).join('');
}

function selectShopFriend(code){
  shopSelectedFriend = code;
  renderShopFriendPicker();
  syncShopActionForSelectedFriend();
}

function syncShopActionForSelectedFriend(){
  var code = shopSelectedFriend;
  var ov = (typeof nicknamesByCode !== 'undefined' && code && nicknamesByCode[code]) ? nicknamesByCode[code] : {};
  var curEmo = (typeof getFriendEmoji === 'function' && code) ? getFriendEmoji(code) : '';
  var resetBtn = $('btnResetShopAct');

  if(shopActMode === 'nick'){
    if($('i-shop-nick')) $('i-shop-nick').value = ov.nickname || '';
    if(resetBtn){
      resetBtn.textContent = 'إزالة اللقب الخاص واستعادة الاسم الأصلي (مجاناً)';
      resetBtn.classList.toggle('hidden', !(ov.nickname && ov.nickname.trim()));
    }
  }else if(shopActMode === 'photo'){
    if(resetBtn){
      resetBtn.textContent = 'استعادة الصورة الأصلية للصديق (مجاناً)';
      resetBtn.classList.toggle('hidden', !(ov.custom_avatar_url && ov.custom_avatar_url.trim()));
    }
  }else if(shopActMode === 'emoji'){
    if(curEmo && STORE_FRIEND_EMOJIS.indexOf(curEmo) >= 0) shopSelectedEmoji = curEmo;
    renderShopEmojiGrid();
    if(resetBtn){
      resetBtn.textContent = 'إزالة الإيموجي عن الصديق (مجاناً)';
      resetBtn.classList.toggle('hidden', !curEmo);
    }
  }
}

function renderShopEmojiGrid(){
  var grid = $('shopEmojiGrid');
  if(!grid) return;
  grid.innerHTML = STORE_FRIEND_EMOJIS.map(function(e){
    var on = (e === shopSelectedEmoji);
    return '<button type="button" class="shop-emoji-btn' + (on ? ' selected' : '') + '" onclick="pickShopEmoji(' + jsq(e) + ')">' + e + '</button>';
  }).join('');
}

function pickShopEmoji(e){
  shopSelectedEmoji = e;
  renderShopEmojiGrid();
}

async function onShopPhotoSelected(input){
  var m = $('m-shop-act'); m.textContent = '';
  if(!input.files || !input.files[0]) return;
  var file = input.files[0];
  if(!/^image\//.test(file.type)){ m.textContent = 'يرجى اختيار صورة صالحة.'; input.value = ''; return; }
  file = await readFileNow(file, true);
  if(!file){ input.value = ''; unreadableToast(); return; }
  shopSelectedFile = file;
  if(shopPreviewUrl){ try{ URL.revokeObjectURL(shopPreviewUrl); }catch(e){} }
  shopPreviewUrl = URL.createObjectURL(file);
  var prev = $('shopPhotoPreview');
  if(prev){ prev.src = shopPreviewUrl; prev.classList.remove('hidden'); }
}

async function confirmShopFriendAction(btn){
  var m = $('m-shop-act');
  m.className = 'msg'; m.textContent = '';
  var code = shopSelectedFriend;
  var perk = STORE_FRIEND_PERKS.find(function(p){ return p.id === shopActMode; });
  if(!code || !perk) return;

  var stars = getUserStars();
  if(stars < perk.price){
    m.textContent = 'رصيدك غير كافٍ! تحتاج ⭐ ' + arDigits(perk.price) + ' نجمة (رصيدك: ⭐ ' + arDigits(stars) + '). أنجز مهام من جدول المهام.';
    return;
  }

  if(shopActMode === 'nick'){
    var nick = ($('i-shop-nick').value || '').trim();
    if(!nick){ m.textContent = 'اكتب اللقب الجديد أولاً.'; $('i-shop-nick').focus(); return; }
    var curAv = (nicknamesByCode[code] && nicknamesByCode[code].custom_avatar_url) || '';
    setBusy(btn, true, 'جارٍ الحفظ…');
    try{
      var r1 = await upsertFriendOverride(code, nick, curAv);
      if(r1.error){ m.textContent = 'تعذر حفظ اللقب، تأكد من الاتصال بالإنترنت.'; return; }
      spendUserStars(perk.price, 'perk_' + perk.id);
      recordStorePurchaseCount();
      toast('تم تغيير لقب الصديق إلى "' + nick + '" ✓ (-⭐ ' + arDigits(perk.price) + ')', 'ok');
      renderStoreShop(); renderStoreMissions();
      showThemeStep('main');
    }finally{ setBusy(btn, false); }
  }else if(shopActMode === 'photo'){
    if(!shopSelectedFile){ m.textContent = 'اختر صورة من جهازك أولاً.'; return; }
    setBusy(btn, true, 'جارٍ الرفع…');
    try{
      var r2 = await uploadCustomAvatarFileForFriend(code, shopSelectedFile);
      if(r2.error){ m.textContent = r2.error.message === 'not-image' ? 'لا نستطيع فتح هذه الصورة. جرّب صورة أخرى.' : 'تعذر رفع الصورة، تأكد من الاتصال بالإنترنت.'; return; }
      spendUserStars(perk.price, 'perk_' + perk.id);
      recordStorePurchaseCount();
      shopSelectedFile = null;
      toast('تم تعيين الصورة الخاصة للصديق ✓ (-⭐ ' + arDigits(perk.price) + ')', 'ok');
      renderStoreShop(); renderStoreMissions();
      showThemeStep('main');
    }finally{ setBusy(btn, false); }
  }else if(shopActMode === 'emoji'){
    if(!shopSelectedEmoji){ m.textContent = 'اختر إيموجي أولاً.'; return; }
    if(typeof setFriendEmoji === 'function') setFriendEmoji(code, shopSelectedEmoji);
    spendUserStars(perk.price, 'perk_' + perk.id);
    recordStorePurchaseCount();
    toast('تم وضع ' + shopSelectedEmoji + ' بجانب اسم الصديق ✓ (-⭐ ' + arDigits(perk.price) + ')', 'ok');
    renderStoreShop(); renderStoreMissions();
    showThemeStep('main');
  }
}

async function resetShopFriendOverride(btn){
  var code = shopSelectedFriend; if(!code) return;
  var m = $('m-shop-act'); m.className = 'msg'; m.textContent = '';
  setBusy(btn, true, 'لحظة…');
  try{
    if(shopActMode === 'nick'){
      var curAv = (nicknamesByCode[code] && nicknamesByCode[code].custom_avatar_url) || '';
      var r1 = await upsertFriendOverride(code, '', curAv);
      if(r1.error){ m.textContent = 'تعذر استعادة الاسم الأصلي.'; return; }
      toast('تمت استعادة الاسم الأصلي ✓', 'ok');
    }else if(shopActMode === 'photo'){
      var curNick = (nicknamesByCode[code] && nicknamesByCode[code].nickname) || '';
      var r2 = await upsertFriendOverride(code, curNick, '');
      if(r2.error){ m.textContent = 'تعذر استعادة الصورة الأصلية.'; return; }
      toast('تمت استعادة الصورة الأصلية ✓', 'ok');
    }else if(shopActMode === 'emoji'){
      if(typeof setFriendEmoji === 'function') setFriendEmoji(code, '');
      toast('تمت إزالة الإيموجي ✓', 'ok');
    }
    renderShopFriendPicker();
    syncShopActionForSelectedFriend();
  }finally{ setBusy(btn, false); }
}

/* ---------- Online Custom Frame ---------- */
var _onlineFrImgOk = false;
var _onlineFrCheckedUrl = '';

function getSavedOnlineFrames(){
  var u = _stUser(); if(!u) return [];
  try{
    var arr = JSON.parse(lsGet('ourchat_online_frames_' + u) || '[]');
    return Array.isArray(arr) ? arr.filter(function(x){ return typeof x === 'string' && /^https?:\/\//i.test(x); }) : [];
  }catch(e){ return []; }
}
function addSavedOnlineFrame(url){
  var u = _stUser(); if(!u || !url) return;
  var arr = getSavedOnlineFrames();
  if(arr.indexOf(url) < 0){
    arr.unshift(url);
    if(arr.length > 12) arr = arr.slice(0, 12);
    lsSet('ourchat_online_frames_' + u, JSON.stringify(arr));
  }
}

function openShopOnlineFrame(){
  if(!_stUser() || isGuestMode) return;
  $('onlineFrStars').textContent = arDigits(getUserStars());
  $('m-online-fr').className = 'msg';
  $('m-online-fr').textContent = '';
  var curF = (typeof getFrameStyle === 'function' && me) ? getFrameStyle(me.code) : 'none';
  var curUrl = (typeof customFrameUrlOf === 'function') ? customFrameUrlOf(curF) : '';
  $('i-online-frame').value = curUrl || '';
  if($('onlineFrPrevAv') && typeof getAvatar === 'function' && me){
    $('onlineFrPrevAv').src = getAvatar(me.code);
  }
  renderSavedOnlineFrames();
  previewOnlineFrameUrl();
  showThemeStep('onlineFrame');
}

function renderSavedOnlineFrames(){
  var wrap = $('onlineFrSavedWrap'), list = $('onlineFrSavedList');
  if(!wrap || !list || !me) return;
  var saved = getSavedOnlineFrames();
  var curF = (typeof getFrameStyle === 'function') ? getFrameStyle(me.code) : 'none';
  var curUrl = (typeof customFrameUrlOf === 'function') ? customFrameUrlOf(curF) : '';
  if(curUrl && saved.indexOf(curUrl) < 0) saved.unshift(curUrl);
  if(!saved.length){ wrap.classList.add('hidden'); list.innerHTML = ''; return; }
  wrap.classList.remove('hidden');
  var myAv = (typeof getAvatar === 'function') ? getAvatar(me.code) : '';
  list.innerHTML = saved.map(function(u){
    var isEq = (u === curUrl);
    return '<button type="button" class="shop-frame-card' + (isEq ? ' equipped' : '') + '" style="min-width:86px;flex:0 0 auto" onclick="equipSavedOnlineFrame(' + jsq(u) + ')">'
      + '<span class="frame-prev av-framed frame-custom"><img src="' + esc(myAv) + '" alt=""><img class="av-frame-img" src="' + esc(u) + '" alt=""></span>'
      + '<span class="shop-price-tag ' + (isEq ? 'active' : 'owned') + '">' + (isEq ? 'مُفعّل ✓' : 'تفعيل') + '</span>'
      + '</button>';
  }).join('');
}

async function equipSavedOnlineFrame(url){
  if(!_stUser() || !url) return;
  if(typeof saveMyFrame === 'function'){
    var ok = await saveMyFrame('url:' + url);
    if(ok){ renderSavedOnlineFrames(); renderStoreShop(); }
  }
}

function previewOnlineFrameUrl(){
  var inp = $('i-online-frame');
  var wrap = $('onlineFrPrevWrap');
  var hint = $('onlineFrPrevHint');
  var btn = $('btnBuyOnlineFrame');
  if(!inp || !wrap) return;
  var u = (inp.value || '').trim();
  var oldOv = wrap.querySelector('.av-frame-img');
  if(oldOv) oldOv.remove();
  _onlineFrImgOk = false;
  _onlineFrCheckedUrl = u;

  var saved = getSavedOnlineFrames();
  var alreadyOwned = saved.indexOf(u) >= 0;
  if(btn){
    btn.textContent = alreadyOwned ? 'تفعيل هذا الإطار (مملوك — مجاناً)' : ('شراء وتفعيل الإطار (⭐ ' + arDigits(ONLINE_FRAME_PRICE) + ')');
  }

  if(!u){
    if(hint) hint.textContent = 'الصق رابط صورة إطار بخلفية شفافة لتجربته على صورتك قبل الشراء';
    return;
  }
  if(!/^https?:\/\/\S+$/i.test(u)){
    if(hint) hint.textContent = 'الرابط يجب أن يبدأ بـ https://';
    return;
  }
  if(hint) hint.textContent = 'جارٍ معاينة الإطار…';
  var img = document.createElement('img');
  img.className = 'av-frame-img';
  img.alt = '';
  img.onload = function(){
    if(_onlineFrCheckedUrl !== u) return;
    _onlineFrImgOk = true;
    if(hint) hint.textContent = 'معاينة الإطار جاهزة ✓';
  };
  img.onerror = function(){
    if(_onlineFrCheckedUrl !== u) return;
    _onlineFrImgOk = false;
    img.remove();
    if(hint) hint.textContent = 'تعذر تحميل الصورة من هذا الرابط! جرّب رابط صورة مباشر آخر.';
  };
  img.src = u;
  wrap.appendChild(img);
}

async function confirmBuyOnlineFrame(btn){
  var m = $('m-online-fr');
  m.className = 'msg'; m.textContent = '';
  if(!_stUser() || isGuestMode) return;
  var u = ($('i-online-frame').value || '').trim();
  if(!u || !/^https?:\/\/\S+$/i.test(u)){
    m.textContent = 'يرجى لصق رابط صورة مباشر يبدأ بـ https://';
    return;
  }
  if(!_onlineFrImgOk){
    m.textContent = 'لم يتم تحميل الصورة بنجاح بعد؛ تأكد أن الرابط مباشر لصورة PNG/WebP.';
    return;
  }
  var savedList = getSavedOnlineFrames();
  var alreadyOwned = savedList.indexOf(u) >= 0;
  var stars = getUserStars();

  if(!alreadyOwned && stars < ONLINE_FRAME_PRICE){
    m.textContent = 'رصيدك غير كافٍ! تحتاج ⭐ ' + arDigits(ONLINE_FRAME_PRICE) + ' نجمة (رصيدك: ⭐ ' + arDigits(stars) + '). أنجز مهام من جدول المهام.';
    return;
  }
  if(!alreadyOwned){
    var ok = await uiConfirm(
      'شراء وتفعيل الإطار الأونلاين؟',
      'سيتم خصم ⭐ ' + arDigits(ONLINE_FRAME_PRICE) + ' نجمة من رصيدك وتثبيت هذا الإطار حول صورتك ليظهر للجميع.',
      'شراء وتفعيل',
      false,
      'sparkle'
    );
    if(!ok) return;
  }
  setBusy(btn, true, 'جارٍ الحفظ…');
  try{
    var res = (typeof saveMyFrame === 'function') ? await saveMyFrame('url:' + u, true) : false;
    if(!res){ m.textContent = 'تعذر حفظ الإطار، تأكد من الاتصال بالإنترنت.'; return; }
    addSavedOnlineFrame(u);
    if(!alreadyOwned){
      spendUserStars(ONLINE_FRAME_PRICE, 'online_frame');
      recordStorePurchaseCount();
      toast('مبروك! تم شراء وتفعيل إطارك الأونلاين ✨ (-⭐ ' + arDigits(ONLINE_FRAME_PRICE) + ')', 'ok');
    }else{
      toast('تم تفعيل إطارك الأونلاين ✓', 'ok');
    }
    renderStoreShop();
    renderStoreMissions();
    backFromOnlineFrame();
  }finally{ setBusy(btn, false); }
}

setTimeout(function(){
  if(typeof refreshStarsUI === 'function') refreshStarsUI();
  applyMyLook();
}, 400);
// على شبكة بطيئة يصل هذا الملف بعد الدخول، فلا يطلب أحد الرصيد من الخادم: نطلبه هنا (لا يفعل شيئًا قبل الدخول).
walletInit();
