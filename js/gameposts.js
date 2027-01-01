/* =========================================================
   Game results on your page (lazy-loaded, the first time a round ends or the settings open)
   A game calls gameResultDone({game, result, vs, opponent, level, score}) when a round ends (js/app.js).
   - When a round ends: a button «انشر النتيجة في صفحتي» under «العب مرة أخرى», and a line that says who sees it.
   - Or by itself, when the person turned that on (off at first): wins, wins and losses, or records only.
   The server decides the rest (post_game_result): whether the friend is named, three a day by themselves,
   and the same result again within three hours counts in the same post.
   ========================================================= */
window.GamePosts=window.GamePosts||(function(){
  /* the game's name on the server -> its bar in games.js (where its end button is) */
  var BAR={xo:'xo',snakes:'sl',uno:'uno',chess:'ch',sudoku:'sd',blockblast:'bb',memory:'mem',numtrack:'nt'};
  var set=null,setUser='',setLoading=null;
  var shown=null;      // the result that the end button is for

  function user(){return (typeof me!=='undefined'&&me&&me.user)||''}
  function canPost(){return !!(user()&&!isGuestMode&&typeof db!=='undefined'&&db)}
  function cacheKey(){return 'ourchat_gp_'+user()}
  function defaults(){return {auto:'off',audience:'friends',mention:true}}
  function errText(e){return String((e&&(e.message||e.details||e))||'')}

  /* ---------- the choices (kept on the server, a copy on this phone) ---------- */
  function cached(){
    if(set&&setUser===user())return set;
    setUser=user();set=defaults();
    try{var c=JSON.parse(lsGet(cacheKey())||'null');if(c&&typeof c==='object')set={auto:c.auto||'off',audience:c.audience||'friends',mention:c.mention!==false}}catch(e){}
    return set;
  }
  function keep(s){set={auto:s.auto||'off',audience:s.audience||'friends',mention:s.mention!==false};setUser=user();lsSet(cacheKey(),JSON.stringify(set))}
  function loadSettings(){
    cached();
    if(!canPost())return Promise.resolve(set);
    if(setLoading)return setLoading;
    setLoading=db.rpc('game_post_settings').then(function(r){
      setLoading=null;
      if(r&&!r.error&&r.data)keep(r.data);
      return set;
    },function(){setLoading=null;return set});
    return setLoading;
  }

  /* ---------- the settings, in حسابي › إنجازاتي في الألعاب ---------- */
  var AUTO=[['off','لا'],['wins','الفوز'],['all','الفوز والخسارة'],['records','الأرقام القياسية']];
  var AUD=[['friends','أصحابي'],['me','أنا فقط']];
  function segHTML(list,cur,fn){
    return list.map(function(x){return '<button type="button" class="'+(x[0]===cur?'on':'')+'" aria-pressed="'+(x[0]===cur)+'" onclick="GamePosts.'+fn+'(\''+x[0]+'\')">'+esc(x[1])+'</button>'}).join('');
  }
  function renderSettings(){
    var s=cached(),a=$('gpAutoSeg'),b=$('gpAudSeg'),m=$('gpMention'),row=$('gpAudRow');
    if(a)a.innerHTML=segHTML(AUTO,s.auto,'setAuto');
    if(b)b.innerHTML=segHTML(AUD,s.audience,'setAudience');
    if(m)m.checked=!!s.mention;
    if(row)row.classList.remove('hidden');
  }
  function openSettings(){renderSettings();loadSettings().then(renderSettings)}
  function save(change,okText){
    var before=cached(),next={auto:before.auto,audience:before.audience,mention:before.mention};
    for(var k in change)next[k]=change[k];
    keep(next);renderSettings();
    return db.rpc('set_game_post_settings',{p_auto:change.auto||null,p_audience:change.audience||null,p_mention:change.mention==null?null:!!change.mention}).then(function(r){
      if(r.error)throw r.error;
      if(r.data)keep(r.data);renderSettings();
      if(okText)toast(okText,'ok');
    }).catch(function(){
      keep(before);renderSettings();
      toast('لم أستطع حفظ الإعداد، حاول مرة أخرى','err');
    });
  }
  function setAuto(v){
    if(cached().auto===v)return;
    save({auto:v},v==='off'?'لن تُنشر نتائجك إلا حين تضغط «انشر النتيجة»':'ستُنشر نتائجك وحدها، ثلاثة منشورات في اليوم على الأكثر');
  }
  function setAudience(v){if(cached().audience!==v)save({audience:v},v==='me'?'نتائجك في صفحتك تراها أنت فقط':'نتائجك في صفحتك يراها أصحابك')}
  function setMention(on){save({mention:!!on},on?'يظهر اسمك في نتائج أصحابك معك':'لن يظهر اسمك في نتائج أصحابك، يُكتب «صديق» بدلًا منه')}

  /* ---------- a round ended ---------- */
  function clean(r){
    if(!r||typeof r!=='object')return null;
    var g=String(r.game||''),res=String(r.result||''),vs=String(r.vs||'');
    if(!BAR[g]||['win','loss','record'].indexOf(res)<0||['friend','bot','solo'].indexOf(vs)<0)return null;
    if(res==='loss'&&vs==='solo')return null;
    if(res==='record'&&(vs!=='solo'||['blockblast','sudoku','numtrack'].indexOf(g)<0))return null;
    var lvl=['easy','medium','hard'].indexOf(r.level)>=0?r.level:null;
    var sc=Number(r.score);sc=isFinite(sc)&&sc>=0&&sc<=200000?Math.round(sc):null;
    if(res==='record'&&sc==null)return null;
    var opp=vs==='friend'&&typeof r.opponent==='string'&&r.opponent.length<40?r.opponent:null;
    return {game:g,result:res,vs:vs,opponent:opp,level:lvl,score:sc,at:Date.now(),posted:false,busy:false};
  }
  function autoFits(s,r){
    if(s.auto==='off')return false;
    if(s.auto==='records')return r.result==='record';
    if(s.auto==='wins')return r.result!=='loss';
    return true;
  }
  function onResult(raw){
    var r=clean(raw);if(!r||!canPost())return;
    dropButton();
    loadSettings().then(function(s){
      if(autoFits(s,r))post(r,true,s.audience);
      else showButton(r);
    });
  }

  /* A loss is named only after the other phone has written its win: ask again a few times */
  function call(r,auto,aud,tries){
    tries=tries||0;
    var last=r.result!=='loss'||r.vs!=='friend'||tries>=3;
    return db.rpc('post_game_result',{p_game:r.game,p_result:r.result,p_vs:r.vs,p_opponent:r.opponent,p_level:r.level,
      p_score:r.score,p_auto:!!auto,p_audience:auto?null:aud,p_final:last}).then(function(x){
      if(x.error&&/not_yet/.test(errText(x.error))&&!last){
        return new Promise(function(ok){setTimeout(ok,[4000,8000,15000][tries])}).then(function(){return call(r,auto,aud,tries+1)});
      }
      if(x.error)throw x.error;
      return x.data||{};
    });
  }
  function post(r,auto,aud){
    if(r.busy||r.posted)return;
    r.busy=true;syncButton(r);
    call(r,auto,aud).then(function(d){
      r.busy=false;
      if(d.skipped){
        if(auto){showButton(r);if(d.skipped==='cap')toast('نُشرت ثلاث نتائج اليوم وحدها. انشر هذه بالزر إن أردت.','ok',{icon:'trophy'})}
        return;
      }
      r.posted=true;r.postId=d.id;r.merged=!!d.merged;syncButton(r);
      var mine=(auto?cached().audience:aud)==='me';
      if(d.merged)toast(mine?'أُضيفت إلى منشورك عن هذه النتيجة، وتراه أنت فقط':'أُضيفت إلى منشورك عن هذه النتيجة، ويراه أصحابك','ok',{icon:'trophy'});
      else toast(mine?'نُشرت نتيجتك في صفحتك، وتراها أنت فقط':'نُشرت نتيجتك في صفحتك، ويراها أصحابك','ok',{icon:'trophy',action:'تراجع',onAction:function(){undo(r)}});
    }).catch(function(e){
      r.busy=false;syncButton(r);
      if(auto)return;   // nobody pressed anything: no error to show
      var m=errText(e);
      if(/account_suspended/.test(m))toast('حسابك موقوف، فلا تستطيع النشر الآن.','err');
      else if(/too_many/.test(m))toast('نشرت كثيراً اليوم. حاول غداً.','err');
      else toast('لم أستطع نشر النتيجة، تأكد من الإنترنت وحاول مرة أخرى.','err');
    });
  }
  function undo(r){
    if(!r.postId)return;
    db.rpc('post_delete',{p_id:r.postId}).then(function(x){
      if(x.error)throw x.error;
      r.posted=false;r.postId=null;
      if(shown===r)syncButton(r);
      toast('حُذفت النتيجة من صفحتك','ok');
    }).catch(function(){toast('لم أستطع الحذف. احذفها من صفحتك.','err')});
  }

  /* ---------- the button when a round ends ---------- */
  var watch=null;
  function endBox(r){return $(BAR[r.game]+'End')}
  function dropButton(){
    var old=document.querySelector('.gp-end');if(old)old.remove();
    if(watch){watch.disconnect();watch=null}
    shown=null;
  }
  function showButton(r){
    dropButton();
    var box=endBox(r);
    if(!box){   // a game with no end button (Block Blast): a notice with the same press
      toast(r.result==='record'?'رقم قياسي جديد! تنشره في صفحتك؟':'تنشر النتيجة في صفحتك؟','ok',{icon:'trophy',action:'انشر',onAction:function(){post(r,false,cached().audience)}});
      return;
    }
    shown=r;r.aud=cached().audience;
    box.insertAdjacentHTML('beforeend','<div class="gp-end">'
      +'<button type="button" class="m-btn tonal full gp-btn" onclick="GamePosts.press()"></button>'
      +'<button type="button" class="txt-btn gp-aud" onclick="GamePosts.switchAudience()"></button></div>');
    syncButton(r);
    /* the next round hides the end: the button goes with it */
    watch=new MutationObserver(function(){if(box.classList.contains('hidden'))dropButton()});
    watch.observe(box,{attributes:true,attributeFilter:['class']});
  }
  function syncButton(r){
    if(shown!==r)return;
    var b=document.querySelector('.gp-end .gp-btn'),a=document.querySelector('.gp-end .gp-aud');
    if(!b||!a)return;
    if(r.posted){
      b.innerHTML=ic('checkCircle','svg-ic-sm')+'<span>'+(r.merged?'أُضيفت إلى منشورك':'نُشرت في صفحتك')+'</span>';
      b.disabled=true;a.classList.add('hidden');
      return;
    }
    b.disabled=!!r.busy;
    b.innerHTML=ic('trophy','svg-ic-sm')+'<span>'+(r.busy?'جاري النشر…':(r.result==='record'?'انشر رقمك في صفحتي':'انشر النتيجة في صفحتي'))+'</span>';
    a.classList.remove('hidden');
    a.textContent=r.aud==='me'?'تراها أنت فقط · غيّر':'يراها أصحابك · غيّر';
    a.setAttribute('aria-label',r.aud==='me'?'تراها أنت فقط. اضغط ليراها أصحابك':'يراها أصحابك. اضغط لتراها أنت فقط');
  }
  function press(){if(shown)post(shown,false,shown.aud)}
  function switchAudience(){if(shown&&!shown.posted){shown.aud=shown.aud==='me'?'friends':'me';syncButton(shown)}}

  function reset(){dropButton();set=null;setUser='';setLoading=null}

  return {onResult:onResult,openSettings:openSettings,setAuto:setAuto,setAudience:setAudience,setMention:setMention,
          press:press,switchAudience:switchAudience,reset:reset};
})();
