/* تقييم ما في المتجر بالنجوم (supabase/migrations/20270102150000_store_ratings.sql).
   البطاقة تُظهر المتوسط وعدد المقيّمين، من ثلاثة تقييمات فما فوق، حتى لا يحدّد شخص واحد درجة شيء.
   ومن أضاف الإضافة أو لعب اللعبة على هذا الهاتف يضغط نجمة على البطاقة نفسها. الضغط على نجمته مرة ثانية يسحب تقييمه.
   نجوم فقط، بلا كتابة: لا شيء يحتاج إلى مراجعة، ولا يعرف أحد من قيّم ماذا.
   العنصر: «a:» ومعرّف الإضافة، أو «g:» ومعرّف اللعبة.
   الإضافات: theme.js يضع Ratings.parts في بطاقتها، ويستدعي Ratings.paint كلما رسم المتجر.
   الألعاب: بطاقاتها في games.js، فنكملها هنا بعد أن تُرسم، من غير تغيير في ذلك الملف. */
(function(){
  var SHOW_FROM = 3, FRESH_MS = 120000;
  var data = null, who = '', loadedAt = 0, loading = null, watched = null, wrapped = false;
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></svg>';

  function signedIn(){ return typeof me !== 'undefined' && me && me.user && !(typeof isGuestMode !== 'undefined' && isGuestMode) && typeof db !== 'undefined' && db; }
  function usedKey(){ return 'ourchat_rate_used_' + me.user; }
  function usedSet(){ try{ var o = JSON.parse(lsGet(usedKey()) || '{}'); return o && typeof o === 'object' ? o : {}; }catch(e){ return {}; } }
  function markUsed(item){
    if(!signedIn()) return;
    var o = usedSet(); if(o[item]) return;
    o[item] = 1; lsSet(usedKey(), JSON.stringify(o));
  }
  function isUsed(item){ return signedIn() && !!usedSet()[item]; }

  function num(x, dec){
    var s = dec ? (Math.round(x * 10) / 10).toFixed(1) : String(x);
    s = arDigits(s);
    return (typeof UI_LANG !== 'undefined' && UI_LANG === 'ar') ? s.replace('.', '٫') : s;
  }
  function countWords(n){ return num(n) + (n <= 10 ? ' تقييمات' : ' تقييمًا'); }
  function starName(k){ return k === 1 ? 'نجمة واحدة' : k === 2 ? 'نجمتان' : num(k) + ' نجوم'; }

  function lineHTML(item){
    if(!data) return '';
    var r = data[item];
    if(!r || r.n < SHOW_FROM) return '';   // قبل ثلاثة تقييمات لا نقول شيئًا، فتبقى البطاقة هادئة
    return '<i class="rt-s">' + STAR + '</i><b>' + num(r.avg, true) + '</b><span>(' + countWords(r.n) + ')</span>';
  }
  function rowHTML(item){
    if(!data || !isUsed(item)) return '';
    var mine = (data[item] && data[item].mine) || 0, h = '<span class="rt-lbl">تقييمك:</span><span class="rt-stars">';
    for(var k = 1; k <= 5; k++){
      h += '<button type="button" class="rt-b' + (k <= mine ? ' on' : '') + '" aria-pressed="' + (k === mine) + '" aria-label="' + starName(k) + '"'
        + ' onclick="Ratings.rate(' + jsq(item) + ',' + k + ',this)">' + STAR + '</button>';
    }
    return h + '</span>';
  }
  function fill(el, html){ el.innerHTML = html; el.classList.toggle('hidden', !html); }
  function repaint(item){
    document.querySelectorAll('[data-rate-line]').forEach(function(el){ var i = el.getAttribute('data-rate-line'); if(!item || i === item) fill(el, lineHTML(i)); });
    document.querySelectorAll('[data-rate-row]').forEach(function(el){ var i = el.getAttribute('data-rate-row'); if(!item || i === item) fill(el, rowHTML(i)); });
  }

  function load(force){
    if(!signedIn()){ data = null; who = ''; return Promise.resolve(); }
    if(who !== me.user){ data = null; who = me.user; loadedAt = 0; }
    if(loading) return loading;
    if(!force && data && Date.now() - loadedAt < FRESH_MS) return Promise.resolve();
    var u = me.user;
    loading = db.rpc('store_ratings_get').then(function(res){
      loading = null;
      if(res.error || !Array.isArray(res.data) || !signedIn() || me.user !== u) return;
      var d = {};
      res.data.forEach(function(r){ d[r.item] = { n: r.n || 0, avg: r.avg == null ? 0 : Number(r.avg), mine: r.mine || 0 }; });
      data = d; loadedAt = Date.now();
      repaint();
    }, function(){ loading = null; });
    return loading;
  }

  /* الألعاب: السطر تحت اسمها، والنجوم تحت البطاقة (بطاقة «لعب» زر كلها، فلا تكون النجوم داخلها) */
  var GAME_ID = /(?:selectGameOption|toggleAddedGame)\("([a-z0-9_-]+)"\)/;
  function gameCards(){
    ['storeGamesList', 'storeFound'].forEach(function(id){
      var box = $(id); if(!box) return;
      box.querySelectorAll('.store-app-card:not([data-rated])').forEach(function(card){
        var inner = card.querySelector('[onclick]');
        var m = GAME_ID.exec(card.getAttribute('onclick') || '') || GAME_ID.exec(inner ? inner.getAttribute('onclick') || '' : '');
        card.setAttribute('data-rated', '1');
        if(!m) return;
        var item = 'g:' + m[1], text = card.querySelector('.store-app-left > div:last-child');
        if(text){ var l = document.createElement('div'); l.className = 'rt-line'; l.setAttribute('data-rate-line', item); fill(l, lineHTML(item)); text.appendChild(l); }
        if(id === 'storeFound') return;
        var row = document.createElement('div'); row.className = 'rt-row'; row.setAttribute('data-rate-row', item); fill(row, rowHTML(item));
        if(card.tagName === 'BUTTON'){ row.classList.add('rt-under'); card.classList.add('rt-has-under'); card.after(row); }
        else{ card.classList.add('rt-wrap'); card.appendChild(row); }
      });
    });
  }
  function watchGames(){
    var step = $('gmStepStore');
    if(step && watched !== step && window.MutationObserver){
      watched = step;
      new MutationObserver(function(){ gameCards(); }).observe(step, { childList: true, subtree: true });
    }
    gameCards();
    if(!wrapped && typeof window.selectGameOption === 'function'){
      wrapped = true;
      var play = window.selectGameOption;
      window.selectGameOption = function(id){ markUsed('g:' + (id || 'xo')); return play.apply(this, arguments); };
    }
  }

  window.Ratings = {
    /* لبطاقة الإضافة في theme.js: line تحت وصفها، وrow في آخرها */
    parts: function(item, isOn){
      if(isOn) markUsed(item);
      var line = lineHTML(item), row = rowHTML(item);
      return {
        line: '<div class="rt-line' + (line ? '' : ' hidden') + '" data-rate-line="' + esc(item) + '">' + line + '</div>',
        row: '<div class="rt-row' + (row ? '' : ' hidden') + '" data-rate-row="' + esc(item) + '">' + row + '</div>'
      };
    },
    paint: function(){ watchGames(); load(false); },
    rate: function(item, k, btn){
      if(!signedIn() || !data || !isUsed(item)) return;
      var r = data[item] || (data[item] = { n: 0, avg: 0, mine: 0 }), before = { n: r.n, avg: r.avg, mine: r.mine };
      var stars = r.mine === k ? 0 : k;
      var total = r.avg * r.n - r.mine + stars, n = r.n - (r.mine ? 1 : 0) + (stars ? 1 : 0);   // يظهر فورًا، ثم يصحّحه الخادم
      r.mine = stars; r.n = n; r.avg = n ? total / n : 0;
      repaint(item);
      db.rpc('store_rate', { p_item: item, p_stars: stars }).then(function(res){
        var x = !res.error && Array.isArray(res.data) && res.data[0];
        if(!x){
          data[item] = before; repaint(item);
          var e = String((res.error && res.error.message) || '');
          toast(/too_many/.test(e) ? 'غيّرت تقييماتك كثيرًا اليوم. جرّب غدًا.'
              : /account_suspended/.test(e) ? 'حسابك موقوف الآن، فلا يمكنك التقييم.'
              : 'تعذّر حفظ تقييمك. تأكد من الإنترنت وحاول مرة أخرى.', 'err');
          return;
        }
        data[item] = { n: x.n || 0, avg: x.avg == null ? 0 : Number(x.avg), mine: x.mine || 0 };
        repaint(item);
        if(stars) toast('شكرًا، حفظنا تقييمك', 'ok');
        else toast('سحبنا تقييمك', 'ok', { action: 'تراجع', onAction: function(){ Ratings.rate(item, before.mine); } });
      }, function(){ data[item] = before; repaint(item); toast('تعذّر حفظ تقييمك. تأكد من الإنترنت وحاول مرة أخرى.', 'err'); });
    },
    _reset: function(){ data = null; who = ''; loadedAt = 0; }
  };

  var css = document.createElement('style');
  css.id = 'ourchatRateStyle';
  css.textContent = ''
    + '.rt-line{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-top:4px;font-size:calc(13px*var(--fs));color:var(--sub);line-height:1.4}'
    + '.rt-line b{color:var(--ink);font-weight:700}'
    + '.rt-s{display:inline-flex;width:calc(14px*var(--fs));height:calc(14px*var(--fs))}'
    + '.rt-s svg{width:100%;height:100%;fill:var(--saffron)}'
    + '.rt-row{display:flex;align-items:center;flex-wrap:wrap;gap:0;flex:1 1 100%;margin-top:4px;padding-top:4px;border-top:1px solid var(--line)}'
    + '.rt-lbl{font-size:calc(13px*var(--fs));color:var(--sub);margin-inline-end:4px}'
    + '.rt-stars{display:inline-flex;flex-wrap:nowrap}'   // النجوم الخمس معًا دائمًا؛ إن ضاق السطر نزلت كلها تحت «تقييمك»
    + '.rt-b{display:inline-flex;align-items:center;justify-content:center;width:var(--tap,44px);height:var(--tap,44px);padding:0;border:0;background:none;border-radius:999px;cursor:pointer}'
    + '.rt-b svg{width:26px;height:26px;fill:none;stroke:var(--sub);stroke-width:1.6;stroke-linejoin:round;transition:transform .16s cubic-bezier(.2,.9,.3,1)}'
    + '.rt-b.on svg{fill:var(--saffron);stroke:var(--saffron)}'
    + '.rt-b:active svg{transform:scale(.86)}'
    + '.rt-b:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}'
    + '.store-list .rt-under{margin:-11.5px 0 0;padding:2px 10px 4px;background:var(--surface-2);border:1.5px solid var(--line);border-top:1px solid var(--line);border-radius:0 0 18px 18px}'
    + '.store-app-card.rt-has-under{border-bottom-left-radius:0;border-bottom-right-radius:0;border-bottom:0}'
    + '.store-app-card.rt-wrap{flex-wrap:wrap}'
    + 'html.rocket .rt-b svg{transition:none}'
    + '@media (prefers-reduced-motion:reduce){.rt-b svg{transition:none}}';
  document.head.appendChild(css);
})();
