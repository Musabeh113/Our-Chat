/* ============================================================
   Our chat — أدوات الصف في المكالمة الجماعية (phase 2)
   Raise hand (+ lower all), quick emoji reactions, shared timer.
   All synced over the room broadcast channel (roomCallCh) as
   av_sig payloads tagged {rt:1}; calls.js routes them here via
   roomToolsOnSignal(d). Quiz lives in the same transport (added
   separately). Depends on globals from calls.js: $, roomCallCh,
   getRoomSelfId, me, inRoomCall; and optional toast.
   ============================================================ */
(function(){
  var EMOJIS=['❤️','👏','😂','👍','🎉','🙌'];
  var rt={ hands:{}, timerEnd:0, timerIv:0 };
  var layer=null, handsPanel=null, timerBox=null, menuEl=null;

  function gstage(){ return $('grpCallStage')||null; }
  function self(){ return (typeof getRoomSelfId==='function')?getRoomSelfId():'me'; }
  function selfName(){ return (window.me&&(me.name||me.user))||'مشارك'; }

  function ensureStyle(){
    if($('rtStyle'))return;
    var s=document.createElement('style'); s.id='rtStyle';
    s.textContent=[
      '.rt-layer{position:absolute;inset:0;z-index:40;pointer-events:none;overflow:hidden}',
      '.rt-float{position:absolute;bottom:14%;font-size:30px;animation:rtUp 2.6s ease-out forwards;text-shadow:0 1px 3px rgba(0,0,0,.5);white-space:nowrap}',
      '.rt-float b{font-size:12px;color:#fff;font-weight:600;margin-inline-start:6px;vertical-align:middle;background:rgba(0,0,0,.45);padding:2px 7px;border-radius:10px}',
      '@keyframes rtUp{0%{opacity:0;transform:translateY(10px) scale(.7)}12%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(-160px) scale(1.05)}}',
      '.rt-hands{position:absolute;top:10px;inset-inline-end:10px;z-index:41;max-width:62%;display:none;flex-direction:column;gap:4px;pointer-events:auto}',
      '.rt-hands.on{display:flex}',
      '.rt-hand-row{background:rgba(20,20,22,.82);backdrop-filter:blur(8px);color:#fff;font-size:calc(13px*var(--fs));font-weight:600;padding:5px 11px;border-radius:12px;display:flex;align-items:center;gap:7px}',
      '.rt-hand-row .rt-i{font-size:16px}',
      '.rt-lower{align-self:flex-start;background:#0a84ff;border:0;color:#fff;font-size:calc(12.5px*var(--fs));font-weight:600;padding:5px 12px;border-radius:12px;cursor:pointer}',
      '.rt-timer{position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:41;background:rgba(20,20,22,.86);backdrop-filter:blur(8px);color:#fff;padding:7px 16px;border-radius:14px;font-size:calc(26px*var(--fs));font-weight:700;letter-spacing:1px;display:none;align-items:center;gap:12px;font-variant-numeric:tabular-nums}',
      '.rt-timer.on{display:flex}',
      '.rt-timer.over{background:#c0392b}',
      '.rt-timer .rt-x{font-size:17px;font-weight:700;cursor:pointer;opacity:.85;background:rgba(255,255,255,.14);border:0;color:#fff;width:28px;height:28px;border-radius:8px}',
      '.rt-menu{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);z-index:43;background:rgba(24,24,27,.95);backdrop-filter:blur(10px);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:10px;min-width:220px;box-shadow:0 10px 30px rgba(0,0,0,.4)}',
      '.rt-menu h4{margin:0;color:#fff;font-size:calc(14px*var(--fs));font-weight:700;text-align:center}',
      '.rt-emoji-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}',
      '.rt-emoji-row button{font-size:26px;background:rgba(255,255,255,.1);border:0;border-radius:12px;width:46px;height:46px;cursor:pointer}',
      '.rt-time-row{display:flex;gap:8px;align-items:center;justify-content:center;color:#fff}',
      '.rt-time-row input{width:62px;padding:8px;border-radius:10px;border:1px solid #444;background:#111;color:#fff;font-size:calc(16px*var(--fs));text-align:center}',
      '.rt-time-row label{font-size:calc(12px*var(--fs));color:#c9d4e3;display:flex;flex-direction:column;align-items:center;gap:3px}',
      '.rt-go{background:#34c759;border:0;color:#fff;font-weight:700;font-size:calc(14px*var(--fs));padding:9px;border-radius:12px;cursor:pointer}',
      '.rt-stop{background:#c0392b}'
    ].join('');
    document.head.appendChild(s);
  }

  function build(){
    var st=gstage(); if(!st)return false;
    ensureStyle();
    if(layer&&layer.parentNode===st)return true;
    if(layer&&layer.parentNode){try{layer.parentNode.removeChild(layer)}catch(e){}}
    if(handsPanel&&handsPanel.parentNode){try{handsPanel.parentNode.removeChild(handsPanel)}catch(e){}}
    if(timerBox&&timerBox.parentNode){try{timerBox.parentNode.removeChild(timerBox)}catch(e){}}
    layer=document.createElement('div'); layer.className='rt-layer';
    handsPanel=document.createElement('div'); handsPanel.className='rt-hands';
    timerBox=document.createElement('div'); timerBox.className='rt-timer';
    st.appendChild(layer); st.appendChild(handsPanel); st.appendChild(timerBox);
    return true;
  }

  /* ---------------- transport ---------------- */
  function send(obj){
    try{
      if(typeof roomCallCh!=='undefined'&&roomCallCh)
        roomCallCh.send({type:'broadcast',event:'av_sig',payload:Object.assign({rt:1,from:self(),name:selfName()},obj)});
    }catch(e){}
  }

  /* ---------------- quick emoji ---------------- */
  function sendEmoji(e){ floatEmoji(e,selfName()); send({rt_t:'emoji',e:e}); closeMenu(); }
  function floatEmoji(e,name){
    if(!build())return;
    var el=document.createElement('div'); el.className='rt-float';
    el.innerHTML=esc(e)+(name?'<b>'+esc(name)+'</b>':'');
    el.style.insetInlineStart=(8+Math.random()*70)+'%';
    layer.appendChild(el);
    setTimeout(function(){ try{el.remove()}catch(_){} },2700);
  }

  /* ---------------- raise hand ---------------- */
  function toggleHand(){
    var id=self();
    if(rt.hands[id]){ delete rt.hands[id]; send({rt_t:'hand',up:false}); }
    else { rt.hands[id]=selfName(); send({rt_t:'hand',up:true}); }
    renderHands();
    try{ var b=$('grpHandBtn'); if(b)b.classList.toggle('is-on',!!rt.hands[self()]); }catch(e){}
    closeMenu();
  }
  function lowerAll(){ rt.hands={}; send({rt_t:'lower'}); renderHands(); }
  function renderHands(){
    if(!build())return;
    var ids=Object.keys(rt.hands);
    handsPanel.innerHTML='';
    if(!ids.length){ handsPanel.classList.remove('on'); return; }
    ids.forEach(function(id){
      var r=document.createElement('div'); r.className='rt-hand-row';
      r.innerHTML='<span class="rt-i">✋</span>'+esc(rt.hands[id]);
      handsPanel.appendChild(r);
    });
    var lb=document.createElement('button'); lb.type='button'; lb.className='rt-lower';
    lb.textContent='إنزال كل الأيدي'; lb.onclick=lowerAll;
    handsPanel.appendChild(lb);
    handsPanel.classList.add('on');
  }

  /* ---------------- shared timer ---------------- */
  function startTimer(secs){
    if(secs<=0)return;
    var end=Date.now()+secs*1000;
    applyTimer(end); send({rt_t:'timer',end:end});
  }
  function applyTimer(end){
    rt.timerEnd=end;
    if(!build())return;
    timerBox.classList.remove('over');
    timerBox.classList.add('on');
    tickTimer();
    if(rt.timerIv)clearInterval(rt.timerIv);
    rt.timerIv=setInterval(tickTimer,250);
  }
  function tickTimer(){
    if(!timerBox)return;
    var left=Math.max(0,rt.timerEnd-Date.now());
    var tot=Math.round(left/1000), m=Math.floor(tot/60), s=tot%60;
    var txt=(m<10?'0':'')+m+':'+(s<10?'0':'')+s;
    timerBox.innerHTML='<span>'+txt+'</span>';
    var x=document.createElement('button'); x.type='button'; x.className='rt-x'; x.innerHTML='&times;';
    x.title='إيقاف المؤقّت'; x.onclick=stopTimerLocalAndSend;
    timerBox.appendChild(x);
    if(left<=0){
      timerBox.classList.add('over');
      if(rt.timerIv){clearInterval(rt.timerIv);rt.timerIv=0;}
      timerBox.firstChild.textContent='انتهى الوقت';
      try{ if(navigator.vibrate)navigator.vibrate([200,100,200]); }catch(e){}
      var fin=rt.timerEnd;
      setTimeout(function(){ if(rt.timerEnd===fin)hideTimer(); },4000);
    }
  }
  function stopTimerLocalAndSend(){ hideTimer(); send({rt_t:'timer_stop'}); }
  function hideTimer(){
    rt.timerEnd=0;
    if(rt.timerIv){clearInterval(rt.timerIv);rt.timerIv=0;}
    if(timerBox){timerBox.classList.remove('on');timerBox.classList.remove('over');timerBox.innerHTML='';}
  }

  /* ---------------- menu (student + teacher controls) ---------------- */
  function openMenu(kind){
    if(!build())return;
    closeMenu();
    var st=gstage(); if(!st)return;
    menuEl=document.createElement('div'); menuEl.className='rt-menu';
    if(kind==='emoji'){
      var h=document.createElement('h4'); h.textContent='تفاعل سريع'; menuEl.appendChild(h);
      var row=document.createElement('div'); row.className='rt-emoji-row';
      EMOJIS.forEach(function(e){ var b=document.createElement('button'); b.type='button'; b.textContent=e; b.onclick=function(){sendEmoji(e)}; row.appendChild(b); });
      menuEl.appendChild(row);
    } else if(kind==='timer'){
      var h2=document.createElement('h4'); h2.textContent='مؤقّت للصف'; menuEl.appendChild(h2);
      var tr=document.createElement('div'); tr.className='rt-time-row';
      var lm=document.createElement('label'); lm.innerHTML='<span>دقائق</span>'; var mi=document.createElement('input'); mi.type='number'; mi.min='0'; mi.max='180'; mi.value='5'; mi.inputMode='numeric'; lm.appendChild(mi);
      var ls=document.createElement('label'); ls.innerHTML='<span>ثواني</span>'; var si=document.createElement('input'); si.type='number'; si.min='0'; si.max='59'; si.value='0'; si.inputMode='numeric'; ls.appendChild(si);
      tr.appendChild(lm); tr.appendChild(ls); menuEl.appendChild(tr);
      var go=document.createElement('button'); go.type='button'; go.className='rt-go'; go.textContent='ابدأ';
      go.onclick=function(){ var secs=(parseInt(mi.value,10)||0)*60+(parseInt(si.value,10)||0); if(secs<=0){toastSafe('حدّد وقتاً أولاً');return;} startTimer(secs); closeMenu(); };
      menuEl.appendChild(go);
      if(rt.timerEnd>Date.now()){ var sp=document.createElement('button'); sp.type='button'; sp.className='rt-go rt-stop'; sp.textContent='إيقاف المؤقّت'; sp.onclick=function(){stopTimerLocalAndSend();closeMenu();}; menuEl.appendChild(sp); }
    }
    st.appendChild(menuEl);
    setTimeout(function(){ document.addEventListener('pointerdown',outside,true); },0);
  }
  function outside(ev){ if(menuEl&&!menuEl.contains(ev.target)){ closeMenu(); } }
  function closeMenu(){ if(menuEl){try{menuEl.remove()}catch(e){} menuEl=null; document.removeEventListener('pointerdown',outside,true);} }
  function toastSafe(m){ try{ if(typeof toast==='function')toast(m,''); }catch(e){} }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }

  /* ---------------- incoming ---------------- */
  function onSignal(d){
    if(!d||d.from===self())return;
    switch(d.rt_t){
      case 'emoji': floatEmoji(d.e||'👍', d.name||''); break;
      case 'hand': if(d.up)rt.hands[d.from]=d.name||'مشارك'; else delete rt.hands[d.from]; renderHands(); break;
      case 'lower': rt.hands={}; renderHands(); break;
      case 'timer': if(typeof d.end==='number')applyTimer(d.end); break;
      case 'timer_stop': hideTimer(); break;
    }
  }

  function reset(){
    rt.hands={}; hideTimer(); closeMenu();
    if(handsPanel){handsPanel.innerHTML='';handsPanel.classList.remove('on');}
    if(layer)layer.innerHTML='';
  }

  // expose
  window.rtToggleHand=toggleHand;
  window.rtEmojiMenu=function(){ openMenu('emoji'); };
  window.rtTimerMenu=function(){ openMenu('timer'); };
  window.roomToolsOnSignal=onSignal;
  window.roomToolsReset=reset;
})();
