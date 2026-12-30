/* ============================================================
   Our chat — أدوات الصف في المكالمة الجماعية (phase 2)
   Raise hand (+ lower all), quick emoji reactions, shared timer,
   and a live multiple-choice quiz with a first-correct ranking.
   All synced over the room broadcast channel (roomCallCh) as
   av_sig payloads tagged {rt:1}; calls.js routes them here via
   roomToolsOnSignal(d). Depends on globals from calls.js: $,
   roomCallCh, getRoomSelfId, me, inRoomCall; and optional toast.
   ============================================================ */
(function(){
  var EMOJIS=['❤️','👏','😂','👍','🎉','🙌'];
  var rt={ hands:{}, timerEnd:0, timerIv:0, timerMine:false, quiz:null };
  var layer=null, strip=null, handsPanel=null, timerBox=null, menuEl=null, quizBox=null, ansOrder=0;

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
      '.rt-strip{display:none;align-items:center;justify-content:center;gap:8px;min-width:0}',
      '.rt-strip.on{display:flex}',
      /* a name that has no room beside the time takes a line of its own */
      '@media(max-width:480px){.rt-strip{flex-wrap:wrap}}',
      '.rt-hands{display:none;align-items:center;gap:6px;flex:0 1 auto;min-width:0}',
      '.rt-hands.on{display:flex}',
      '.rt-hands.own{display:block;flex:1 1 100%}',
      '.rt-hand-row{flex:0 1 auto;min-width:0;display:flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border-radius:18px;background:var(--meet-card);color:#fff;font-size:calc(14px*var(--fs));font-weight:600}',
      '.rt-hand-row .rt-i{font-size:17px}',
      '.rt-hand-row .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rt-strip .rt-lower{flex:none;min-height:36px;padding:0 12px;border-radius:18px;background:var(--meet-btn);border:0;color:#fff;font-size:calc(13px*var(--fs));font-weight:600;cursor:pointer}',
      '.grp-tile.hand-up::before{content:"✋";position:absolute;top:8px;right:8px;z-index:3;width:36px;line-height:36px;font-size:20px;text-align:center;border-radius:50%;background:rgba(0,0,0,.62)}',
      '.rt-timer{flex:none;display:none;align-items:center;gap:8px;min-height:36px;padding:0 14px 0 4px;border-radius:18px;background:var(--meet-card);color:#fff;font-size:calc(21px*var(--fs));font-weight:700;letter-spacing:1px;font-variant-numeric:tabular-nums}',
      '[dir=ltr] .rt-timer{padding:0 4px 0 14px}',
      '.rt-timer.on{display:flex}',
      '.rt-timer.over,[dir=ltr] .rt-timer.over{background:#c0392b;padding:0 14px}',
      '.rt-timer .rt-x{font-size:17px;font-weight:700;cursor:pointer;background:var(--meet-btn);border:0;padding:0;color:#fff;width:30px;height:30px;border-radius:50%}',
      '.rt-timer.over .rt-x{display:none}',
      '.rt-menu{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);z-index:43;background:rgba(24,24,27,.95);backdrop-filter:blur(10px);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:10px;min-width:220px;box-shadow:0 10px 30px rgba(0,0,0,.4)}',
      '.rt-menu h4{margin:0;color:#fff;font-size:calc(14px*var(--fs));font-weight:700;text-align:center}',
      '.rt-emoji-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}',
      '.rt-emoji-row button{font-size:26px;background:rgba(255,255,255,.1);border:0;border-radius:12px;width:46px;height:46px;cursor:pointer}',
      '.rt-time-row{display:flex;gap:8px;align-items:center;justify-content:center;color:#fff}',
      '.rt-time-row input{width:62px;padding:8px;border-radius:10px;border:1px solid #444;background:#111;color:#fff;font-size:calc(16px*var(--fs));text-align:center}',
      '.rt-time-row label{font-size:calc(12px*var(--fs));color:#c9d4e3;display:flex;flex-direction:column;align-items:center;gap:3px}',
      '.rt-bell{display:flex;align-items:center;justify-content:center;gap:8px;min-height:var(--tap);color:#fff;font-size:calc(14px*var(--fs));cursor:pointer}',
      '.rt-bell input{width:20px;height:20px;accent-color:var(--ok)}',
      '.rt-go{background:var(--ok);border:0;color:var(--ok-ink);font-weight:700;font-size:calc(14px*var(--fs));min-height:var(--tap);padding:9px 14px;border-radius:12px;cursor:pointer}',
      '.rt-stop{background:#c0392b;color:#fff}',
      '.rt-quiz{position:absolute;inset:0;z-index:42;display:none;align-items:center;justify-content:center;padding:14px;pointer-events:auto;background:rgba(0,0,0,.4)}',
      '.rt-quiz.on{display:flex}',
      '.rt-qcard{background:rgba(28,28,32,.97);backdrop-filter:blur(10px);border-radius:18px;padding:16px;width:min(420px,94%);max-height:88%;overflow:auto;box-shadow:0 14px 40px rgba(0,0,0,.5);color:#fff;display:flex;flex-direction:column;gap:12px}',
      '.rt-qcard h4{margin:0;text-align:center;font-size:calc(15px*var(--fs));font-weight:700}',
      '.rt-qtitle{font-size:calc(17px*var(--fs));font-weight:700;text-align:center;line-height:1.4}',
      '.rt-qq{width:100%;flex:none;border-radius:10px;border:1px solid #444;background:#111;color:#fff;padding:9px;font-size:calc(15px*var(--fs));resize:vertical}',
      '.rt-qopts{display:flex;flex-direction:column;gap:8px}',
      '.rt-qopt{display:flex;align-items:center;gap:7px}',
      '.rt-qopt input{flex:1;border-radius:10px;border:1px solid #444;background:#111;color:#fff;padding:9px;font-size:calc(14px*var(--fs))}',
      '.rt-qcorrect{width:34px;height:34px;padding:0;border-radius:50%;border:2px solid var(--meet-sub);background:none;color:transparent;font-size:18px;font-weight:700;line-height:1;cursor:pointer;flex:none}',
      '.rt-qcorrect.on{background:var(--ok);border-color:var(--ok);color:var(--ok-ink)}',
      '.rt-qdel{width:30px;height:30px;border:0;border-radius:8px;background:rgba(255,255,255,.1);color:#fff;font-size:18px;cursor:pointer;flex:none}',
      '.rt-qchoice{position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:start;border:1.5px solid #3a4049;background:rgba(255,255,255,.06);color:#fff;border-radius:12px;padding:12px 14px;font-size:calc(15px*var(--fs));font-weight:600;cursor:pointer}',
      '.rt-qchoice:disabled{cursor:default}',
      '.rt-qchoice.chosen{border-color:#0a84ff;background:rgba(10,132,255,.22)}',
      '.rt-qchoice.correct{border-color:#34c759;background:rgba(52,199,89,.28)}',
      '.rt-qchoice.wrong{border-color:#c0392b;background:rgba(192,57,43,.25)}',
      '.rt-qcount{background:rgba(0,0,0,.4);border-radius:10px;padding:1px 9px;font-size:calc(13px*var(--fs))}',
      '.rt-qactions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}',
      '.rt-qadd{background:rgba(255,255,255,.12);border:0;color:#fff;border-radius:10px;padding:9px 12px;font-weight:600;cursor:pointer}',
      '.rt-qcancel{background:rgba(255,255,255,.12);border:0;color:#fff;border-radius:10px;padding:9px 14px;font-weight:600;cursor:pointer}',
      '.rt-qfoot{display:flex;flex-direction:column;gap:9px}',
      '.rt-qinfo{color:#c9d4e3;font-size:calc(13px*var(--fs));text-align:center}',
      '.rt-qranks{display:flex;flex-wrap:wrap;gap:6px;align-items:center;color:#fff;font-size:calc(14px*var(--fs))}',
      '.rt-qrank{background:rgba(52,199,89,.22);border-radius:10px;padding:3px 9px}'
    ].join('');
    document.head.appendChild(s);
  }

  function build(){
    var st=gstage(); if(!st)return false;
    ensureStyle();
    if(layer&&layer.parentNode===st)return true;
    [layer,strip,quizBox].forEach(function(el){ if(el&&el.parentNode){try{el.parentNode.removeChild(el)}catch(e){}} });
    layer=document.createElement('div'); layer.className='rt-layer';
    strip=document.createElement('div'); strip.className='rt-strip';
    timerBox=document.createElement('div'); timerBox.className='rt-timer';
    handsPanel=document.createElement('div'); handsPanel.className='rt-hands';
    strip.appendChild(timerBox); strip.appendChild(handsPanel);
    quizBox=document.createElement('div'); quizBox.className='rt-quiz';
    st.appendChild(layer); st.appendChild(quizBox);
    place();
    return true;
  }
  /* The timer and the raised hands have a line of their own: above the faces, or above the page while the board is open. They never cover either. */
  function place(){
    var st=gstage(); if(!strip||!st)return;
    var ref=(st.classList.contains('wb-full')&&st.querySelector('.wb-area'))||$('grpVideosGrid');
    if(ref&&strip.nextSibling!==ref)ref.parentNode.insertBefore(strip,ref);
    strip.classList.toggle('on',timerBox.classList.contains('on')||handsPanel.classList.contains('on'));
    strip.classList.toggle('card',handsPanel.classList.contains('own'));     // whose turn it is: too tall for the top bar of a phone on its side
  }

  /* ---------------- who may ----------------
     The timer and the questions are the managers' (grpLead), reacting is everybody's unless the group keeps the tools to them (grpTools).
     The others' phones check it too (roomLets in calls.js), so a phone with an older version does not start them for everybody. */
  function myGroup(){ return typeof roomCallGroup==='function'?roomCallGroup():null; }
  function myUser(){ return (window.me&&me.user)||''; }
  function leads(){ return typeof grpLead!=='function'||grpLead(myGroup(),myUser()); }
  function tools(){ return typeof grpTools!=='function'||grpTools(myGroup(),myUser()); }
  function gate(){
    var lead=leads(), t=tools();
    [['grpTimerBtn',lead],['grpQuizBtn',lead],['grpEmojiBtn',t],['grpMapBtn',t]].forEach(function(x){ var b=$(x[0]); if(b)b.classList.toggle('hidden',!x[1]); });
    if(!lead)closeMenuIf('timer');
    if(!t)closeMenuIf('emoji');
  }
  function closeMenuIf(k){ if(menuEl&&menuEl._k===k)closeMenu(); }

  /* ---------------- transport ---------------- */
  function send(obj){
    try{
      roomSend(Object.assign({rt:1,name:selfName()},obj));
    }catch(e){}
  }

  /* ---------------- quick emoji ---------------- */
  function sendEmoji(e){ if(!tools()){ closeMenu(); return; } floatEmoji(e,roomShown(selfName())); send({rt_t:'emoji',e:e}); closeMenu(); }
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
    closeMenu();
  }
  function lowerAll(){ rt.hands={}; send({rt_t:'lower'}); renderHands(); }
  function lowerOne(id){ if(!rt.hands[id])return; delete rt.hands[id]; send({rt_t:'hand_down',of:id}); renderHands(); }
  /* In the order in which they were raised. user: the member behind that phone, '' while the server has not said it yet */
  function hands(){ return Object.keys(rt.hands).map(function(id){return {id:id,user:roomWho(id),name:rt.hands[id],mine:id===self()}}); }
  /* Where somebody manages, only they lower the hands of others */
  function lowers(who){ return !roomStrict()||(who===self()?grpCan(roomCallGroup(),me&&me.user).manage:roomHandsOn(who)); }
  function renderHands(){
    if(!build())return;
    var ids=Object.keys(rt.hands);
    document.querySelectorAll('.grp-tile.hand-up').forEach(function(t){t.classList.remove('hand-up')});
    ids.forEach(function(id){ var t=$('grp-tile-'+id.replace(/[^a-zA-Z0-9_-]/g,'_')); if(t)t.classList.add('hand-up'); });
    var b=$('grpHandBtn'); if(b)b.classList.toggle('is-on',!!rt.hands[self()]);
    /* A group that is managed has a card of its own here, whose turn it is (js/group-quiet.js). It fills the box, and says that it did. It is asked
       after every change in the call, so it leaves what is right as it is. */
    var own=!!(typeof window.groupTurn==='function'&&window.groupTurn(handsPanel,hands()));
    if(!own)handsPanel.innerHTML='';
    handsPanel.classList.toggle('own',own);
    handsPanel.classList.toggle('on',own||!!ids.length);
    if(!own&&ids.length){
      var r=document.createElement('div'); r.className='rt-hand-row';
      r.innerHTML='<span class="rt-i">✋</span><span class="nm" dir="auto">'+esc(ids.map(function(id){return roomShown(rt.hands[id])}).join(listSep()))+'</span>';
      var lb=document.createElement('button'); lb.type='button'; lb.className='rt-lower';
      lb.textContent='إنزال كل الأيدي'; lb.onclick=lowerAll;
      handsPanel.appendChild(r); if(lowers(self()))handsPanel.appendChild(lb);
    }
    place();
  }

  /* ---------------- shared timer ---------------- */
  function startTimer(secs,bell){
    if(secs<=0||!leads())return;
    var end=Date.now()+secs*1000;
    applyTimer(end,bell); rt.timerMine=true; sendTimer();
  }
  /* The time that is left goes with it: a phone whose clock is wrong still counts down with everyone. So does the bell: whoever started it chose */
  function sendTimer(pid){ var o={rt_t:'timer',end:rt.timerEnd,left:rt.timerEnd-Date.now(),bell:rt.bell}; if(pid)o.to=pid; send(o); }
  function applyTimer(end,bell){
    rt.timerEnd=end; rt.timerMine=false; rt.bell=bell!==false;
    if(!build())return;
    timerBox.classList.remove('over');
    timerBox.classList.add('on'); place();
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
    if(leads())timerBox.appendChild(x);
    if(left<=0){
      timerBox.classList.add('over');
      if(rt.timerIv){clearInterval(rt.timerIv);rt.timerIv=0;}
      timerBox.firstChild.textContent='انتهى الوقت';
      try{ if(navigator.vibrate)navigator.vibrate([200,100,200]); }catch(e){}
      if(rt.bell)ring();
      var fin=rt.timerEnd;
      setTimeout(function(){ if(rt.timerEnd===fin)hideTimer(); },4000);
    }
  }
  /* A small bell, made here: three strokes that fade, loud enough over a call (core.js tone) */
  function ring(){
    if(typeof tone!=='function')return;
    [0,0.55,1.1].forEach(function(t){ tone(1046.5,t,0.9,0.22); tone(1568,t+0.01,0.6,0.08); tone(2093,t+0.02,0.35,0.04); });
  }
  function bellOn(){ try{ return localStorage.getItem('ourchat.rt.bell')!=='0'; }catch(e){ return true; } }
  function setBell(v){ try{ localStorage.setItem('ourchat.rt.bell',v?'1':'0'); }catch(e){} }
  function stopTimerLocalAndSend(){ hideTimer(); send({rt_t:'timer_stop'}); }
  function hideTimer(){
    rt.timerEnd=0; rt.timerMine=false;
    if(rt.timerIv){clearInterval(rt.timerIv);rt.timerIv=0;}
    if(timerBox){timerBox.classList.remove('on');timerBox.classList.remove('over');timerBox.innerHTML='';place();}
  }

  /* ---------------- quiz ---------------- */
  function quizCompose(){
    if(!leads()){ toastSafe('الاختبار للمدراء فقط'); return; }
    if(!build())return;
    closeMenu();
    var opts=['',''], correct=0, qtext='', card=null;
    function draw(){
      var at=card?card.scrollTop:0;     // it is made anew at every tap, and stays where it was
      quizBox.className='rt-quiz on'; quizBox.innerHTML='';
      card=document.createElement('div'); card.className='rt-qcard';
      var h=document.createElement('h4'); h.textContent='سؤال جديد'; card.appendChild(h);
      var qi=document.createElement('textarea'); qi.className='rt-qq'; qi.rows=2; qi.placeholder='اكتب السؤال'; qi.value=qtext;
      qi.oninput=function(){ qtext=qi.value; }; card.appendChild(qi);
      var tip=document.createElement('div'); tip.className='rt-qinfo'; tip.textContent='ضع ✓ بجانب الجواب الصحيح'; card.appendChild(tip);
      var list=document.createElement('div'); list.className='rt-qopts';
      opts.forEach(function(v,i){
        var row=document.createElement('div'); row.className='rt-qopt';
        var rb=document.createElement('button'); rb.type='button'; rb.className='rt-qcorrect'+(correct===i?' on':''); rb.title='الإجابة الصحيحة'; rb.setAttribute('aria-label','الإجابة الصحيحة'); rb.setAttribute('aria-pressed',correct===i); rb.textContent='✓';
        rb.onclick=(function(idx){return function(){ correct=idx; draw(); };})(i);
        var ti=document.createElement('input'); ti.type='text'; ti.placeholder='خيار '+(i+1); ti.value=v; ti.dir=wordsDir(v);
        ti.oninput=(function(idx,el){return function(){ opts[idx]=el.value; el.dir=wordsDir(el.value); };})(i,ti);
        row.appendChild(rb); row.appendChild(ti);
        if(opts.length>2){ var del=document.createElement('button'); del.type='button'; del.className='rt-qdel'; del.innerHTML='&times;';
          del.onclick=(function(idx){return function(){ opts.splice(idx,1); if(correct>=opts.length)correct=opts.length-1; draw(); };})(i); row.appendChild(del); }
        list.appendChild(row);
      });
      card.appendChild(list);
      var act=document.createElement('div'); act.className='rt-qactions';
      if(opts.length<5){ var add=document.createElement('button'); add.type='button'; add.className='rt-qadd'; add.textContent='+ خيار'; add.onclick=function(){ opts.push(''); draw(); }; act.appendChild(add); }
      var go=document.createElement('button'); go.type='button'; go.className='rt-go'; go.textContent='أرسل السؤال'; go.onclick=function(){ sendQuiz(qtext,opts.slice(),correct); };
      act.appendChild(go);
      var cn=document.createElement('button'); cn.type='button'; cn.className='rt-qcancel'; cn.textContent='إلغاء'; cn.onclick=quizClear; act.appendChild(cn);
      card.appendChild(act);
      quizBox.appendChild(card); if(at)requestAnimationFrame(function(){ card.scrollTop=at; });     // in English it is as high as it will be only when its words are there
    }
    draw();
  }
  function sendQuiz(q,opts,correct){
    q=(q||'').trim();
    opts=opts.map(function(x){return (x||'').trim();}).filter(function(x){return x;});
    if(!q){ toastSafe('اكتب السؤال'); return; }
    if(opts.length<2){ toastSafe('أضف خيارين على الأقل'); return; }
    if(correct>=opts.length)correct=0;
    var qid='q'+Date.now()+'-'+Math.floor(Math.random()*1000);
    rt.quiz={qid:qid,q:q,opts:opts,correct:correct,owner:true,mine:-1,answers:{},ended:false,result:null};
    ansOrder=0;
    send({rt_t:'quiz',qid:qid,q:q,opts:opts});
    renderQuiz();
  }
  function answerQuiz(i){
    var Q=rt.quiz; if(!Q||Q.owner||Q.mine>=0||Q.ended)return;
    Q.mine=i; send({rt_t:'quiz_ans',qid:Q.qid,opt:i}); renderQuiz();
  }
  function endQuiz(){
    var Q=rt.quiz; if(!Q||!Q.owner||Q.ended)return;
    var counts=Q.opts.map(function(){return 0;}), correctAns=[];
    Object.keys(Q.answers).forEach(function(k){ var a=Q.answers[k]; if(a.opt>=0&&a.opt<counts.length)counts[a.opt]++; if(a.opt===Q.correct)correctAns.push(a); });
    correctAns.sort(function(a,b){return a.order-b.order;});
    var ranks=correctAns.map(function(a){return a.name;});
    Q.ended=true; Q.result={correct:Q.correct,counts:counts,ranks:ranks};
    send({rt_t:'quiz_end',qid:Q.qid,correct:Q.correct,counts:counts,ranks:ranks});
    renderQuiz();
  }
  function renderQuiz(){
    if(!build())return;
    var Q=rt.quiz; if(!Q){ quizClear(); return; }
    quizBox.className='rt-quiz on'; quizBox.innerHTML='';
    var card=document.createElement('div'); card.className='rt-qcard';
    var ti=document.createElement('div'); ti.className='rt-qtitle'; ti.textContent=Q.q; card.appendChild(ti);
    var list=document.createElement('div'); list.className='rt-qopts';
    Q.opts.forEach(function(txt,i){
      var b=document.createElement('button'); b.type='button'; b.className='rt-qchoice';
      var lab=document.createElement('span'); lab.textContent=txt; b.appendChild(lab);
      if(Q.ended&&Q.result){
        if(i===Q.result.correct)b.classList.add('correct');
        if(Q.mine===i&&i!==Q.result.correct)b.classList.add('wrong');
        if(Q.result.counts){ var c=document.createElement('b'); c.className='rt-qcount'; c.textContent=Q.result.counts[i]||0; b.appendChild(c); }
        b.disabled=true;
      } else if(!Q.owner&&Q.mine<0){
        b.onclick=(function(idx){return function(){ answerQuiz(idx); };})(i);
      } else {
        if(Q.mine===i)b.classList.add('chosen');
        b.disabled=true;
      }
      list.appendChild(b);
    });
    card.appendChild(list);
    var foot=document.createElement('div'); foot.className='rt-qfoot';
    if(Q.ended&&Q.result){
      var rk=document.createElement('div'); rk.className='rt-qranks';
      if(Q.result.ranks&&Q.result.ranks.length){
        var hb=document.createElement('b'); hb.textContent='الأوائل'; rk.appendChild(hb);
        Q.result.ranks.slice(0,5).forEach(function(nm,i){ var sp=document.createElement('span'); sp.className='rt-qrank'; sp.innerHTML=(i+1)+'. <bdi>'+esc(roomShown(nm))+'</bdi>'; rk.appendChild(sp); });
      } else { rk.textContent='لا أحد أجاب صحيحاً'; }
      foot.appendChild(rk);
      var cl=document.createElement('button'); cl.type='button'; cl.className='rt-qcancel'; cl.textContent='إغلاق'; cl.onclick=quizCloseLocalOrSend; foot.appendChild(cl);
    } else if(Q.owner){
      var info=document.createElement('span'); info.className='rt-qinfo'; info.textContent='أجاب '+Object.keys(Q.answers).length; foot.appendChild(info);
      var endb=document.createElement('button'); endb.type='button'; endb.className='rt-go'; endb.textContent='إنهاء وإظهار الإجابة'; endb.onclick=endQuiz; foot.appendChild(endb);
    } else {
      var w=document.createElement('span'); w.className='rt-qinfo'; w.textContent=(Q.mine>=0?'بانتظار إنهاء المعلم':'اختر إجابتك'); foot.appendChild(w);
    }
    card.appendChild(foot);
    quizBox.appendChild(card);
  }
  function quizClear(){ rt.quiz=null; if(quizBox){ quizBox.className='rt-quiz'; quizBox.innerHTML=''; } }
  function quizCloseLocalOrSend(){ var owner=rt.quiz&&rt.quiz.owner, qid=rt.quiz&&rt.quiz.qid; quizClear(); if(owner)send({rt_t:'quiz_close',qid:qid}); }

  /* ---------------- menu (emoji + timer) ---------------- */
  function openMenu(kind){
    if(!build())return;
    closeMenu();
    var st=gstage(); if(!st)return;
    if(kind==='timer'&&!leads()){ toastSafe('المؤقّت للمدراء فقط'); return; }
    if(kind==='emoji'&&!tools()){ toastSafe('الأدوات للمدراء الآن'); return; }
    menuEl=document.createElement('div'); menuEl.className='rt-menu'; menuEl._k=kind;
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
      var bl=document.createElement('label'); bl.className='rt-bell'; var bc=document.createElement('input'); bc.type='checkbox'; bc.checked=bellOn();
      bc.onchange=function(){ setBell(bc.checked); }; bl.appendChild(bc); var bs=document.createElement('span'); bs.textContent='🔔 جرس عند انتهاء الوقت'; bl.appendChild(bs); menuEl.appendChild(bl);
      var go=document.createElement('button'); go.type='button'; go.className='rt-go'; go.textContent='ابدأ';
      go.onclick=function(){ var secs=(parseInt(mi.value,10)||0)*60+(parseInt(si.value,10)||0); if(secs<=0){toastSafe('حدّد وقتاً أولاً');return;} startTimer(secs,bc.checked); closeMenu(); };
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
      case 'emoji': floatEmoji(d.e||'👍', roomShown(d.name||'')); break;
      case 'hand': if(d.up)rt.hands[d.from]=d.name||'مشارك'; else delete rt.hands[d.from]; renderHands(); break;
      case 'lower': if(!lowers(d.from))break; rt.hands={}; renderHands(); break;
      case 'hand_down': if(!lowers(d.from))break; delete rt.hands[d.of]; renderHands(); break;
      case 'timer': if(typeof d.left==='number')applyTimer(Date.now()+d.left,d.bell); else if(typeof d.end==='number')applyTimer(d.end,d.bell); break;
      case 'timer_stop': hideTimer(); break;
      case 'quiz':
        if(!rt.quiz||rt.quiz.qid!==d.qid){ rt.quiz={qid:d.qid,by:d.from,q:d.q,opts:d.opts||[],correct:-1,owner:false,mine:-1,answers:{},ended:false,result:null}; renderQuiz(); }
        break;
      case 'quiz_ans':
        if(rt.quiz&&rt.quiz.owner&&rt.quiz.qid===d.qid&&!rt.quiz.ended&&!rt.quiz.answers[d.from]){ rt.quiz.answers[d.from]={name:d.name||'مشارك',opt:d.opt,order:++ansOrder}; renderQuiz(); }
        break;
      case 'quiz_end':
        if(rt.quiz&&rt.quiz.qid===d.qid){ rt.quiz.ended=true; rt.quiz.result={correct:d.correct,counts:d.counts,ranks:d.ranks||[]}; renderQuiz(); }
        break;
      case 'quiz_close':
        if(rt.quiz&&(!d.qid||rt.quiz.qid===d.qid))quizClear();
        break;
    }
  }

  /* Someone joined late: whoever raised a hand, started the timer or asked the question tells them (only them) */
  function welcome(pid){
    if(rt.hands[self()])send({to:pid,rt_t:'hand',up:true});
    if(rt.timerMine&&rt.timerEnd>Date.now())sendTimer(pid);
    var Q=rt.quiz; if(Q&&Q.owner&&!Q.ended)send({to:pid,rt_t:'quiz',qid:Q.qid,q:Q.q,opts:Q.opts});
  }
  /* Someone left: their raised hand goes down, and a question of theirs that nobody can finish any more does not stay over the call */
  function drop(pid){
    if(rt.hands[pid]){ delete rt.hands[pid]; renderHands(); }
    if(rt.quiz&&rt.quiz.by===pid&&!rt.quiz.ended)quizClear();
  }

  function reset(){
    rt.hands={}; hideTimer(); closeMenu(); quizClear();
    if(handsPanel){handsPanel.innerHTML='';handsPanel.classList.remove('on','own');place();}
    if(layer)layer.innerHTML='';
    try{ var b=$('grpHandBtn'); if(b)b.classList.remove('is-on'); }catch(e){}
  }

  // expose
  window.rtToggleHand=toggleHand;
  window.rtHands=hands;
  window.rtLowerHand=lowerOne;
  window.roomToolsDraw=renderHands;
  window.rtEmojiMenu=function(){ openMenu('emoji'); };
  window.rtTimerMenu=function(){ openMenu('timer'); };
  window.rtQuizMenu=quizCompose;
  window.roomToolsOnSignal=onSignal;
  window.roomToolsReset=reset;
  window.roomToolsWelcome=welcome;
  window.roomToolsDrop=drop;
  window.roomToolsPlace=place;
  window.roomToolsGate=gate;
  var prevUi=window.groupUi;
  window.groupUi=function(){ try{ typeof prevUi==='function'&&prevUi.apply(this,arguments); }catch(e){} try{ gate(); }catch(e){} };
})();
