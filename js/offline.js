/* =========================================================
   Opening from the phone, with internet and without
   While there is internet this phone keeps a note of the account: who you are, your friends and groups, their names, and when each
   chat was last used. Nothing that anyone wrote is in it: the messages are kept apart, locked (kept.js). The app opens from that note at
   once, and the server is asked at the same time: is the sign-in still good, and what is new (goOn).
   If the server does not answer, there is no internet: you read your chats, the games you play alone, the prayer times, the reminders
   and the looks work, and what you write is kept (unsent.js) and goes by itself. The server is asked again and again, and once it
   answers the app goes on as usual, without closing what is open.
   Signing out wipes all of it, and so does the server's word that this phone was signed out from another one. After 30 days without the
   server it is not used any more: a phone with no internet cannot know that.
   ========================================================= */
var notedAt={};     // when each chat was last used, until the real lists are here (app.js: lastAt)
var notedNames={};  // whose name came from the note: it is asked for again (app.js: loadNames)
var Offline=(function(){
  var NOTE='ourchat_note',SIGNIN='sb-'+SURL.split('/')[2].split('.')[0]+'-auth-token',DAY=86400000,DAYS=30;
  var on=false;                              // open from the note: the server is not there
  var early=false;                           // open from the note, and the server was asked but did not say yet that all is well
  var opened=false;                          // it was opened from the note, whatever came after
  var asleep=false;                          // the connection library was started without renewing the sign-in, which needs the server
  var stopped=false;                         // or it was told to stop renewing it
  var known=false,saveT=null,last='',lastT=0;     // known: the lists came from the server, so the note may be written
  var askT=null,asked=0,asking=false;
  var through=false;                         // the server answered, and the questions of goOn are on their way
  var drawn=null;                            // the first screen, if the app opened from the note
  var turn=0,heard=0;                        // which try of goOn counts, and when the server answered anything last

  /* ---------- the note ---------- */
  function read(k){try{return JSON.parse(lsGet(k)||'null')}catch(e){return null}}
  // Whose phone this is. The library keeps the sign-in here; without internet it cannot renew it, but it does not need to.
  function signedIn(){var s=read(SIGNIN);return s&&s.refresh_token&&s.user&&s.user.id&&!s.user.is_anonymous?s.user.id:''}
  function mine(){return !!me&&!isGuestMode&&!!me.auth_id&&signedIn()===me.auth_id}     // and not signed out in another window
  function note(){var n=read(NOTE),u=signedIn();return n&&u&&n.uid===u&&n.me&&n.me.user&&n.me.code?n:null}
  function tooOld(n){var d=Date.now()-n.at;return !(d<=DAYS*DAY&&d>=-DAY)}     // or the phone's clock was turned back
  function old(){var n=note();return !!n&&tooOld(n)}
  function noted(){var n=note();return n&&!tooOld(n)?n.me.user:''}     // who the app will open for
  function saveSoon(sure){if(sure)known=true;if(!known||on||saveT)return;saveT=setTimeout(save,1500)}
  function save(){
    saveT=null;
    var u=signedIn();if(on||!known||!me||!me.code||isGuestMode||!u||me.auth_id!==u)return;
    var people=[],seen={},at={};
    function add(code,user){
      var k=code||user;if(!k||seen[k]||code===me.code||user===me.user)return;seen[k]=1;
      people.push(deletedCodes[code]?{code:code,gone:1}:{code:code,user:user,name:code?realNamesByCode[code]:namesByUser[user],avatar_url:avatarsByCode[code],frame_style:framesByCode[code]});
    }
    myFriends.forEach(function(c){add(c,userByCode[c])});
    var groups=myGroups.filter(function(g){return !isCallCode(g.code)});
    groups.forEach(function(g){(g.members||[]).forEach(function(m){if(!isGuestName(m))add(codeByUser[m],m)})});
    Object.keys(chatMeta).forEach(function(id){if(isMyChatId(id))at[id]=chatMeta[id].created_at});
    var n={uid:u,me:{auth_id:me.auth_id,user:me.user,name:me.name,code:me.code,avatar_url:me.avatar_url,frame_style:me.frame_style,friends:myFriends},
      groups:groups,people:people,nick:nicknamesByCode,blocked:Object.keys(myBlocked),chats:at,asks:Door.asks};
    var s=JSON.stringify(n);if(s===last&&Date.now()-lastT<3600000)return;     // nothing new
    last=s;lastT=n.at=Date.now();
    lsSet(NOTE,JSON.stringify(n));
    Kept.only(allMyChatIds());
  }
  // The names and the lists as they were. With internet it is only a start: what the server says then takes its place.
  function fill(){
    var n=note();if(!n||tooOld(n)||!me||n.me.user!==me.user)return;
    (n.people||[]).forEach(function(a){
      if(a.gone){deletedCodes[a.code]=1;namesByCode[a.code]=appWords('حساب محذوف')}
      else if(a.user){rememberAccount(a);notedNames[a.user]=1}
    });
    nicknamesByCode=n.nick||{};
    myGroups=(n.groups||[]).filter(function(g){return !(g.is_temp&&g.expires_at&&Date.parse(g.expires_at)<=Date.now())});
    notedAt=n.chats||{};
    Door.asks=n.asks||[];
    isBlocked('');(n.blocked||[]).forEach(function(c){myBlocked[c]=true});     // isBlocked first makes the list this account's
    applyAllNicknameOverlays();
  }

  /* ---------- the connection library ---------- */
  // Asked before it starts. With no internet and a note, it starts asleep: renewing the sign-in would only fail, again and again.
  function startsAsleep(){var n=navigator.onLine===false&&!/[?&]join=/.test(location.search)&&note();asleep=!!n&&!tooOld(n);return asleep}
  // What it asks goes through here. Open from the note, the answer is «no» at once. When the line drops while the app is open it
  // would ask three more times, for seven seconds, before it says so.
  function no(){return new Response('{"code":"504","message":"Failed to fetch: no internet"}',{status:504,headers:{'Content-Type':'application/json'}})}
  function net(what,how){
    if(on&&!through)return Promise.resolve(no());
    if(lapsed(what,how)){renew();return Promise.resolve(no())}
    var g=early&&giveUp(how),end=function(){if(g)asks.splice(asks.indexOf(g),1)};
    return fetch(what,g?Object.assign({},how,{signal:g.signal}):how).then(function(r){end();heard=Date.now();return r},function(e){
      end();
      if((navigator.onLine===false&&(!e||e.name!=='AbortError')||g&&g.given)&&String(what&&what.url||what).indexOf('/auth/v1/')<0)return no();
      throw g&&g.given?new TypeError('Failed to fetch'):e;
    });
  }
  // What was asked while nobody answered would hang for minutes, and what waits for it too. When there is no internet it is given up (lost).
  var asks=[];
  function giveUp(how){
    var c=new AbortController(),s=how&&how.signal;
    if(s){if(s.aborted)c.abort();else s.addEventListener('abort',function(){c.abort()})}
    asks.push(c);return c;
  }
  // The sign-in ran out and could not be renewed just now (the library does not even try for a minute). It would ask as a stranger, and to a
  // stranger the server says that there are no messages, as if all were deleted. So the question does not go. Once the sign-in is renewed,
  // what was missed is brought.
  function lapsed(what,how){
    var h=how&&how.headers,a=h&&(h.get?h.get('Authorization'):h.Authorization);
    return a==='Bearer '+SKEY&&String(what&&what.url||what).indexOf('/rest/v1/')>=0&&!!signedIn();
  }
  var renewT=null;
  function renew(){
    if(renewT||!real)return;
    renewT=setTimeout(async function(){
      var g=null;
      if(me&&!on&&!early&&signedIn())try{tryAgain();g=await real()}catch(e){}
      renewT=null;
      if(!g||on||early||!me)return;                 // goOn sees to it
      if(g.data&&g.data.session)resyncAfterGap();else if(signedIn())renew();
    },5000);
  }
  function tryAgain(){if('lastRefreshFailure' in db.auth)db.auth.lastRefreshFailure=null}     // after a renewal that failed it would not try for a minute
  var real=null;
  function wire(){
    db.auth.onAuthStateChange(function(ev,s){currentAccessToken=s?s.access_token:null;try{if(s&&db.realtime&&db.realtime.setAuth)db.realtime.setAuth(s.access_token)}catch(e){}});
  }
  function attach(){
    real=db.auth.getSession.bind(db.auth);
    db.auth.getSession=function(){return on&&!through?Promise.resolve({data:{session:read(SIGNIN)},error:null}):real()};
    if(!asleep)try{wire()}catch(e){}
  }
  async function wake(){if(!asleep)return;asleep=false;await db.auth.initialize();wire()}

  /* ---------- opening ---------- */
  // sure: the server does not answer. Otherwise it is asked at the same time, and nobody waits for it.
  function open(sure){
    if(on||early){lost();return true}
    if(me||isGuestMode||pendingJoinCode||/[?&]join=/.test(location.search))return false;
    var n=note();if(!n||tooOld(n))return false;
    opened=true;on=!!sure;early=!sure;
    if(on)rest();
    me=Object.assign({email:''},n.me);myFriends=me.friends||[];
    fill();E2E.init();
    var there=false,words=keptChatMeta('first').catch(function(){}).then(function(){there=true});     // the last messages, from this phone
    drawn=showApp(words);
    drawn.catch(broken);
    drawn.then(function(){
      showNetBar();later(refreshAllViews);if(!there)words.then(refreshAllViews);     // the list of chats is drawn; the other lists are not in sight
      var p=new URLSearchParams(location.search),l=alertTap||[p.get('chat'),p.get('call_from')];
      var tapped=(knowsChat(l[0],l[1])||p.has('shared'))&&handleStartupParams();     // an alert was tapped, or something came from the phone's share menu. A chat that is new here opens once the lists come
      if(on)Unsent.restore();
      if(!tapped&&window.Shapes)Shapes.onReady(true);
    });
    if(on)askSoon(300);     // even if the phone says there is none: some phones say so for a moment after waking up
    else look();
    return true;
  }
  // What the first screen does not need comes once it is painted.
  function later(fn){
    if(!drawn){fn();return}
    var go=function(){var f=fn;fn=null;if(f)f()};
    drawn.then(function(){requestAnimationFrame(function(){setTimeout(go,0)})});setTimeout(go,1000);
  }
  function rest(){if(!asleep)try{db.auth.stopAutoRefresh();stopped=true}catch(e){}}
  // The app is open from the note while the server is asked. If nobody says a word for ten seconds, or the line is dead, there is no internet.
  function look(){
    var t0=heard=Date.now();
    reach(4000).then(function(ok){if(!ok&&(heard===t0||Date.now()-heard>3500))lost()});
    (function wait(){if(!early)return;if(Date.now()-heard>10000)lost();else setTimeout(wait,1000)})();
    goOn().then(function(ok){if(!ok)lost()},function(e){console.warn('offline',e);lost()});
  }
  // What is on the screen stays, and from here it is as if the app was opened without internet.
  function lost(){
    if(!early)return;
    early=false;on=true;turn++;rest();
    asks.slice().forEach(function(c){c.given=true;c.abort()});
    showNetBar();refreshAllViews();
    if(activeChat){updateActiveChatStatus();if($('msgs').querySelector('.msgs-loading'))loadMsgs()}
    Unsent.restore();
    askSoon(1000);
  }
  // sw.js: the page itself came from the phone, because nobody answered.
  function noNet(){if(early)lost();else if(!me&&document.documentElement.classList.contains('has-session'))open(true)}
  // The very start (boot in core.js). true: the app is open, and there is nothing else to do there.
  function start(){
    if((asleep||navigator.onLine===false)&&open(true))return true;
    wake().catch(function(){});
    if(/[?&#](code|error|error_code|access_token)=/.test(location.href))return false;     // on the way back from Google
    try{return open()}catch(e){broken(e);return true}
  }
  // What the phone keeps cannot be used: without it the app opens as on a new phone.
  function broken(e){console.error('offline',e);if(!on)fresh()}

  /* ---------- going on once the server answers ---------- */
  // Any answer will do.
  function reach(ms){
    var c=new AbortController(),t=setTimeout(function(){c.abort()},ms);
    return fetch(SURL+'/auth/v1/health',{mode:'no-cors',cache:'no-store',signal:c.signal}).then(function(){heard=Date.now();return true},function(){return false})
      .then(function(ok){clearTimeout(t);return ok});
  }
  function askSoon(ms){clearTimeout(askT);askT=setTimeout(ask,ms)}
  function again(){if(on){asked=0;askSoon(0)}}       // the phone says the internet is back, or the app is looked at again
  async function ask(){
    if(!on||asking||document.visibilityState!=='visible')return;
    asking=true;var went=false;               // until it went on, the screen stays as it is without internet
    try{if(await reach(6000)&&on){through=true;went=await goOn()}}catch(e){console.warn('offline',e)}
    asking=through=false;
    if(!went&&on)askSoon(Math.min(5000*Math.pow(2,asked++),60000));
    showNetBar();
  }
  // Start over: the sign-in is not good any more, or the account asks for its second password first. Until that is settled nothing of the
  // account is on the screen or on this phone.
  async function fresh(){
    early=false;turn++;
    document.documentElement.classList.add('has-session');document.body.style.visibility='hidden';$('splash').style.visibility='visible';
    await Promise.race([wipe(),new Promise(function(ok){setTimeout(ok,3000)})]);
    location.reload();return new Promise(function(){});
  }
  // The same questions as at sign-in (enter in app.js). false: the server went away again.
  async function goOn(){
    var who=me,my=++turn,back=on;
    var over=function(){return my!==turn||me!==who};     // another try took over, or signed out in the meantime
    await wake();tryAgain();
    var g=await real(),s=g.data&&g.data.session;if(over())return true;
    if(!s)return netFault(g.error)||signedIn()?false:fresh();
    var q=back?null:askMine(true);
    var l=await Promise.all([tfaStatus(),fetchMyAccount(s.user.id)]),st=l[0],r=l[1];if(over())return true;
    if(!st)return false;
    if(st.on&&!st.ok)return fresh();
    if(r.error)return false;
    if(!r.data||r.data.user!==who.user)return fresh();
    currentAccessToken=s.access_token;
    try{db.realtime.setAuth(s.access_token);if(stopped)db.auth.startAutoRefresh()}catch(e){}stopped=false;
    me=r.data;me.email=who.email;myFriends=me.friends||[];rememberAccount(me);
    lsSet('last_user',me.user);
    loadMyEmail().then(fillProfileFields);
    if(back&&typeof walletInit==='function')walletInit();     // opened early, theme.js asks for it itself
    fillProfileFields();ensurePushSub();tfaWarn(st);
    on=early=false;
    if(back){showNetBar();toast('عاد الإنترنت ✓','ok')}
    startMine(back?'back':'early',q);
    return true;
  }
  function netFault(e){return !!e&&e.name==='AuthRetryableFetchError'}

  /* ---------- signing out ---------- */
  // The sign-in page is on the screen: nothing of an account is kept to open without internet.
  function wipe(){
    clearTimeout(saveT);saveT=null;known=false;last='';notedAt={};notedNames={};lsDel(NOTE);
    lsDel('ourchat_links');window.lpMem=null;     // the links in the chats, with their titles (extras.js)
    if(window.caches)caches.delete('ourchat-faces').catch(function(){});     // photos of friends (sw.js)
    return Kept.wipe();
  }
  // Leaves the account on this phone. The library keeps the sign-in when it cannot tell the server, so it is taken away here.
  async function signOut(only){
    var u=signedIn();early=false;turn++;
    if(!on)await Promise.race([db.auth.signOut(only?{scope:only}:undefined).catch(function(){}),new Promise(function(ok){setTimeout(ok,8000)})]);
    if(u&&signedIn()===u)['','-code-verifier','-user'].forEach(function(x){lsDel(SIGNIN+x)});
    await Promise.race([wipe(),new Promise(function(ok){setTimeout(ok,3000)})]);     // the sign-in page shows once nothing is left here
    opened=false;
    if(on){on=false;clearTimeout(askT);showNetBar();wake().catch(function(){})}
  }
  return {noted:noted,later:later,on:function(){return on},early:function(){return early},opened:function(){return opened},mine:mine,old:old,start:start,open:open,noNet:noNet,again:again,fill:fill,saveSoon:saveSoon,wipe:wipe,signOut:signOut,
    startsAsleep:startsAsleep,attach:attach,net:net,netFault:netFault};
})();
function isOffline(){return navigator.onLine===false||Offline.on()}
// For what cannot work without internet: says so at once, instead of trying for a long time.
function needsNet(){if(!isOffline())return false;toast('هذا يحتاج إلى الإنترنت، وهو غير متاح الآن.','err',{icon:'cloudOff'});return true}
