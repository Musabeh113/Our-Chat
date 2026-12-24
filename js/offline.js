/* =========================================================
   Opening without internet
   While there is internet this phone keeps a note of the account: who you are, your friends and groups, their names, and when each
   chat was last used. Nothing that anyone wrote is in it: the messages are kept apart, locked (kept.js). When the app is opened and
   the server does not answer, it opens from that note: you read your chats, the games you play alone, the prayer times, the reminders
   and the looks work, and what you write is kept (unsent.js) and goes by itself. The server is asked again and again, and once it
   answers the app goes on as usual, without closing what is open.
   Signing out wipes all of it. After 30 days without the server it is not used any more: a phone with no internet cannot know that
   it was signed out from another one.
   ========================================================= */
var notedAt={};     // when each chat was last used, until the real lists are here (app.js: lastAt)
var Offline=(function(){
  var NOTE='ourchat_note',SIGNIN='sb-'+SURL.split('/')[2].split('.')[0]+'-auth-token',DAY=86400000,DAYS=30;
  var on=false;                              // open from the note: the server is not there
  var opened=false;                          // it was opened from the note, whatever came after
  var asleep=false;                          // the connection library was started without renewing the sign-in, which needs the server
  var stopped=false;                         // or it was told to stop renewing it
  var known=false,saveT=null,last='',lastT=0;     // known: the lists came from the server, so the note may be written
  var askT=null,asked=0,asking=false;
  var through=false;                         // the server answered, and the questions of goOn are on their way

  /* ---------- the note ---------- */
  function read(k){try{return JSON.parse(lsGet(k)||'null')}catch(e){return null}}
  // Whose phone this is. The library keeps the sign-in here; without internet it cannot renew it, but it does not need to.
  function signedIn(){var s=read(SIGNIN);return s&&s.refresh_token&&s.user&&s.user.id&&!s.user.is_anonymous?s.user.id:''}
  function mine(){return !!me&&!isGuestMode&&!!me.auth_id&&signedIn()===me.auth_id}     // and not signed out in another window
  function note(){var n=read(NOTE),u=signedIn();return n&&u&&n.uid===u&&n.me&&n.me.user&&n.me.code?n:null}
  function tooOld(n){var d=Date.now()-n.at;return !(d<=DAYS*DAY&&d>=-DAY)}     // or the phone's clock was turned back
  function old(){var n=note();return !!n&&tooOld(n)}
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
      groups:groups,people:people,nick:nicknamesByCode,blocked:Object.keys(myBlocked),chats:at};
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
      else if(a.user)rememberAccount(a);
    });
    nicknamesByCode=n.nick||{};
    myGroups=(n.groups||[]).filter(function(g){return !(g.is_temp&&g.expires_at&&Date.parse(g.expires_at)<=Date.now())});
    notedAt=n.chats||{};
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
    return fetch(what,how).catch(function(e){
      if(navigator.onLine===false&&(!e||e.name!=='AbortError')&&String(what&&what.url||what).indexOf('/auth/v1/')<0)return no();
      throw e;
    });
  }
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
  function open(){
    if(on)return true;
    if(me||isGuestMode||pendingJoinCode||/[?&]join=/.test(location.search))return false;
    var n=note();if(!n||tooOld(n))return false;
    on=opened=true;
    if(!asleep)try{db.auth.stopAutoRefresh();stopped=true}catch(e){}
    me=Object.assign({email:''},n.me);myFriends=me.friends||[];
    fill();
    var shown=showApp(),lists=loadChatMeta();     // the last messages, from this phone
    shown.then(function(){
      refreshAllViews();showNetBar();lists.then(refreshAllViews);
      if(alertTap||/[?&](chat|call_from)=/.test(location.search))handleStartupParams();   // an alert was tapped
      Unsent.restore();
      if(window.Shapes)Shapes.onReady(true);
    });
    askSoon(300);     // even if the phone says there is none: some phones say so for a moment after waking up
    return true;
  }
  // Signed in, but the server is slow or silent although the phone says there is internet: do not keep them waiting.
  function waiting(){return !me&&document.documentElement.classList.contains('has-session')}
  function noNet(){if(waiting())open()}      // sw.js: the page itself came from the phone, because nobody answered
  function watch(){
    var n=note();if(!n||tooOld(n))return;
    reach(4000).then(function(ok){if(!ok&&waiting())open()});
    setTimeout(function(){if(waiting())open()},10000);
  }
  // The very start (boot in core.js). true: there is no internet, and the app opened from the note.
  function start(){
    if((asleep||navigator.onLine===false)&&open())return true;
    wake().catch(function(){});
    watch();
    return false;
  }

  /* ---------- going on once the server answers ---------- */
  // Any answer will do.
  function reach(ms){
    var c=new AbortController(),t=setTimeout(function(){c.abort()},ms);
    return fetch(SURL+'/auth/v1/health',{mode:'no-cors',cache:'no-store',signal:c.signal}).then(function(){return true},function(){return false})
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
  // Start over: the sign-in is not good any more, or the account asks for its second password first.
  function fresh(){location.reload();return new Promise(function(){})}
  // The same questions as at sign-in (enter in app.js). false: the server went away again.
  async function goOn(){
    var who=me;
    await wake();
    if('lastRefreshFailure' in db.auth)db.auth.lastRefreshFailure=null;     // after a renewal that failed it would not try for a minute
    var g=await real(),s=g.data&&g.data.session;
    if(!s)return netFault(g.error)?false:fresh();
    var st=await tfaStatus();if(!st)return false;
    if(st.on&&!st.ok)return fresh();
    var r=await fetchMyAccount(s.user.id);if(r.error)return false;
    if(!r.data||r.data.user!==who.user)return fresh();
    if(me!==who)return true;                          // signed out in the meantime
    currentAccessToken=s.access_token;
    try{db.realtime.setAuth(s.access_token);if(stopped)db.auth.startAutoRefresh()}catch(e){}stopped=false;
    me=r.data;myFriends=me.friends||[];rememberAccount(me);
    await loadMyEmail();
    if(typeof walletInit==='function')walletInit();
    fillProfileFields();ensurePushSub();
    if(me===null)return true;
    on=false;showNetBar();
    toast('عاد الإنترنت ✓','ok');
    startMine(true);
    return true;
  }
  function netFault(e){return !!e&&e.name==='AuthRetryableFetchError'}

  /* ---------- signing out ---------- */
  // The sign-in page is on the screen: nothing of an account is kept to open without internet.
  function wipe(){
    clearTimeout(saveT);saveT=null;known=false;last='';notedAt={};lsDel(NOTE);
    if(window.caches)caches.delete('ourchat-faces').catch(function(){});     // photos of friends (sw.js)
    return Kept.wipe();
  }
  // Leaves the account on this phone. The library keeps the sign-in when it cannot tell the server, so it is taken away here.
  async function signOut(only){
    var u=signedIn();
    if(!on)await Promise.race([db.auth.signOut(only?{scope:only}:undefined).catch(function(){}),new Promise(function(ok){setTimeout(ok,8000)})]);
    if(u&&signedIn()===u)['','-code-verifier','-user'].forEach(function(x){lsDel(SIGNIN+x)});
    await Promise.race([wipe(),new Promise(function(ok){setTimeout(ok,3000)})]);     // the sign-in page shows once nothing is left here
    opened=false;
    if(on){on=false;clearTimeout(askT);showNetBar();wake().catch(function(){})}
  }
  return {on:function(){return on},opened:function(){return opened},mine:mine,old:old,start:start,open:open,noNet:noNet,again:again,fill:fill,saveSoon:saveSoon,wipe:wipe,signOut:signOut,
    startsAsleep:startsAsleep,attach:attach,net:net,netFault:netFault};
})();
function isOffline(){return navigator.onLine===false||Offline.on()}
// For what cannot work without internet: says so at once, instead of trying for a long time.
function needsNet(){if(!isOffline())return false;toast('هذا يحتاج إلى الإنترنت، وهو غير متاح الآن.','err',{icon:'cloudOff'});return true}
