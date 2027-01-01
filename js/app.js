/* =========================================================
   App shell: session, data, presence, lists, profile
   ========================================================= */
async function enter(){
  var r,got=null,sess=null;
  try{got=await db.auth.getSession();sess=got.data.session}catch(e){sess=null}
  if(Offline.opened())return;     // nobody answered, and the app is open without internet meanwhile (offline.js goes on from there)
  if(!sess&&got&&Offline.netFault(got.error)){noAnswer();return}
  if(!sess||(sess.user&&sess.user.is_anonymous)){lsDel('fu');showAuth();return}
  currentAccessToken=sess.access_token;
  /* التحقق بخطوتين: إن كان الحساب محميًا نطلب كلمة المرور الإضافية قبل أي بيانات */
  var asked=fetchMyAccount(sess.user.id);     // at the same time, to save a wait. Nothing looks at it before the gate is open
  if(typeof tfaGate==='function'){var tg=await tfaGate(sess);if(tg!=='ok')return}
  r=await asked;
  if(r.error||!r.data)r=await fetchMyAccount(sess.user.id);     // the gate was still closed when it was asked
  if(Offline.opened())return;
  if(r.error){noAnswer();return}
  if(!r.data&&isGoogleUser(sess.user)){hideSplash();showGoogleNamePage(sess.user);return}
  if(!r.data){lsDel('fu');try{await db.auth.signOut({scope:'local'})}catch(e){}showAuth();toast('لم نعثر على حسابك، سجّل دخولك مرة أخرى.','err');return}
  me=r.data;myFriends=me.friends||[];
  loadMyEmail().then(fillProfileFields);
  lsSet('last_user',me.user);
  if(typeof walletInit==='function')walletInit();
  await showApp();
  ensurePushSub();
  showListSkeleton();
  Offline.fill();     // if the lists cannot come now, they show as they were
  if(pendingJoinCode){
    try{await loadGroups();await loadNames()}catch(e){}
    refreshAllViews();
    startSubs(me.user);
    setupPresence();
    setupGlobalCallCh();
    setupTempRoomsListeners();
    startTempGroupsMonitor();
    setTimeout(function(){if(typeof resumeLiveShareFromStore==='function')resumeLiveShareFromStore()},1500);
    setTimeout(friendMapBoot,2500);
    await handleStartupParams();
    Promise.all([loadNicknames(),loadChatMeta()]).then(function(){
      applyAllNicknameOverlays();refreshMyAvatarUI();refreshAllViews();startGlobalUnreadSub();if(typeof loadStories==='function')loadStories();
    },function(){});
    if(typeof loadBlocks==='function')loadBlocks();if(typeof E2E!=='undefined')E2E.init();
    Unsent.restore();
    return;
  }
  await startMine();
}
async function loadMyEmail(){
  try{var pv=await db.from('account_private').select('email').eq('auth_id',me.auth_id).maybeSingle();if(me)me.email=(pv.data&&pv.data.email)||''}catch(e){}
}
/* The app's screens, once we know who it is (me). Nothing here needs the server.
   first: what the list needs to be complete. It is waited for, but not long, so the list is drawn once. */
async function showApp(first){
  // Start the encryption key now, so the first chat list can already open locked messages.
  if(typeof E2E!=='undefined')E2E.init();
  ensureReadBaseline();
  rememberAccount(me);
  if(me.avatar_url)avatarsByCode[me.code]=me.avatar_url;
  await Promise.all([shapeBoot(),first&&Promise.race([Promise.all([first,firstFiles]),new Promise(function(ok){setTimeout(ok,400)})])]);
  $('auth').style.display='none';
  try{showStrip(JSON.parse(lsGet(stripKey())))}catch(e){}
  $('app').classList.add('on');
  hideSplash();
  fillProfileFields();
  $('topStarsCount').textContent=arDigits(parseInt(lsGet('ourchat_stars_'+me.user),10)||0);     // theme.js keeps the count, and comes after the first screen
  updatePushBtnUI();
  refreshMyAvatarUI();
  switchTab('chats');
  loadFriendEmojis();
  Offline.later(Addons.login);
}
/* The lists, and everything that keeps them live. how: the app is open already (offline.js), so what is on the screen stays.
   'early': from the phone, while the server was asked. 'back': without internet, and it goes on from there. */
// q: what was asked already (askMine).
async function startMine(how,q){
  var got=null;q=q||askMine();
  try{
    got=await q.lists;
    await Promise.all([loadNames(),q.chats===chatsNow()?q.words:loadChatMeta()]);
    applyAllNicknameOverlays();
  }catch(e){}
  if(!me)return;
  if(got&&got[0])Offline.saveSoon(true);
  refreshMyAvatarUI();
  if(how==='back')listTop=null;     // the photos that could not come are asked for again
  refreshAllViews();
  if(typeof window.refreshStarsUI==='function')window.refreshStarsUI();
  startSubs(me.user);
  startGlobalUnreadSub();
  if(typeof loadStories==='function')loadStories();
  if(typeof pollFriendPosts==='function')pollFriendPosts();
  if(typeof loadBlocks==='function')loadBlocks();if(typeof E2E!=='undefined')E2E.init();
  if(typeof statusCheck==='function')statusCheck();     // an admin, or a stopped account (extras.js)
  setupPresence();
  setupGlobalCallCh();
  setupTempRoomsListeners();
  startTempGroupsMonitor();
  setTimeout(function(){if(typeof resumeLiveShareFromStore==='function')resumeLiveShareFromStore()},1500);
  setTimeout(friendMapBoot,2500);
  if(how&&got&&got[0]&&activeIsGroup&&q.had.indexOf(String(activeGrpId))>=0&&!myGroups.some(function(g){return sameId(g.id,activeGrpId)})){closeChat();toast('لم تعد هذه المجموعة عندك.')}
  if(how&&activeChat){
    if(how==='back'){loadMsgs({soft:!$('msgs').querySelector('.no-net')});listenMsgs()}     // what is being read stays in its place
    updateActiveChatStatus();sayNames();
  }
  var fromInvite=handleStartupParams(!!(how&&activeChat));
  Unsent.restore();
  if(how==='back')E2E.recheck(true).catch(function(){}).then(retryFailedSends);     // a key may have changed on another phone meanwhile
  else if(!how&&!fromInvite&&window.Shapes)Shapes.onReady(true);
  if(isNewUser){
    isNewUser=false;
    if(!fromInvite)setTimeout(function(){toast('أهلاً '+(me.name||me.user)+'! أول خطوة: ادعُ أحدًا من أهلك أو أصحابك 👋','ok',{ms:5500,action:'ادعُ',onAction:inviteFriends})},500);
  }
}
/* The lists of this account. early: the last messages too, of the chats this phone knows. If the lists turn out to be others, they are asked
   for once more (startMine). */
function askMine(early){
  var q={had:myGroups.map(function(g){return String(g.id)}),chats:early?chatsNow():null};
  if(early){q.words=loadChatMeta();q.words.then(renderChatSidebarSoon,function(){})}
  q.lists=Promise.all([loadGroups(),loadNicknames()]);q.lists.catch(function(){});
  askDoor();     // who asks to add me, and my phone number (family.js)
  return q;
}
function chatsNow(){return allMyChatIds().sort().join()}
// busy: something else was opened meanwhile, so the chat of an alert does not take its place.
function handleStartupParams(busy){
  var params=new URLSearchParams(location.search);
  var cf=params.get('call_from'),addCode=params.get('add'),pi=params.get('pi');
  var tapped=params.get('chat'),shared=params.get('shared');
  if(cf||addCode||pi||tapped||shared||params.get('join')){try{history.replaceState({},document.title,location.pathname)}catch(e){}}
  if(pendingJoinCode){var jc=pendingJoinCode;pendingJoinCode=null;handleJoinLinkAsMember(jc);return}
  if(alertTap&&alertTap[2]&&appLocked)alertTap=null;     // behind the lock no chat opens by itself: its messages would count as seen
  if(alertTap){var at=alertTap;alertTap=null;if(!busy)openFromAlert(at[0],at[1]);return true}
  if(cf||tapped){if(!busy)openFromAlert(tapped,cf);return true}
  else if(addCode){
    startInviteFlow(extractFriendCode(addCode),challengeGameOf(params));
    return true;
  }
  else if(pi){ resolvePlayInvite(pi); return true; }
  return Shared.look(shared);     // something from the phone's share menu
}
/* An alert was tapped: open the chat it is about (chat id, or the code of the person who called). The same for the chat that was open
   when the app started again by itself with a newer version (core.js). */
var alertTap=null;
try{var wasOpen=sessionStorage.getItem('ourchat_open');sessionStorage.removeItem('ourchat_open');if(wasOpen)alertTap=[wasOpen,null,true]}catch(e){}
function knowsChat(chat,code){return code?myFriends.indexOf(code)>=0:!!chat&&isMyChatId(String(chat))}
function openFromAlert(chat,code){
  if(!me||Offline.early()&&!knowsChat(chat,code)){alertTap=[chat,code];return}     // still signing in, or the chat is new here: handleStartupParams opens it
  if(isGuestMode)return;
  chat=String(chat||'');
  if(chat.indexOf('group_')===0){
    var gid=chat.slice(6),have=function(){return myGroups.some(function(g){return sameId(g.id,gid)})};
    if(have())openGroup(gid);
    else loadGroups().then(loadNames).then(function(){refreshAllViews();if(have())openGroup(gid)},function(){});   // they were added to it just now
    return;
  }
  if(isSavedChat(chat)){if(window.openSavedMessages)openSavedMessages();return}
  code=code||myFriends.find(function(c){return cid(me.code,c)===chat});
  if(code)openChat(code);
}
/* Add the friend the link points to, then (if it's a game link) offer to play. */
function startInviteFlow(fc,game){
  if(!fc)return;
  openChatAfterAdd=true;
  openAddFriendModal('code');
  $('i-fc').value=fc;
  Promise.resolve(addFriend()).then(function(){
    if(game&&me&&fc!==me.code&&myFriends.indexOf(fc)>=0)setTimeout(function(){answerChallenge(fc,game)},1300);
  });
}
/* A one-day play link (?pi=token): ask the server who sent it and which game, then run the
   normal add+play flow. If the token is older than a day (or gone) tell the opener it expired. */
async function resolvePlayInvite(token){
  try{
    if(typeof db==='undefined'||!db||!db.rpc){toast('تعذّر فتح رابط الدعوة، حاول مرة أخرى','err');return}
    var r=await db.rpc('play_invite_get',{p_token:token});
    if(r&&r.error)throw r.error;
    var row=(r&&r.data&&r.data[0])||null;
    if(!row||!row.from_code){toast('انتهت صلاحية رابط الدعوة، اطلب من صاحبك رابطًا جديدًا','');return}
    var game=(typeof CHALLENGE_GAMES!=='undefined'&&CHALLENGE_GAMES[row.game])?row.game:'';
    startInviteFlow(extractFriendCode(row.from_code),game);
  }catch(e){
    toast('تعذّر فتح رابط الدعوة، حاول مرة أخرى','err');
  }
}
var openChatAfterAdd=false;
/* Opened a friend's challenge link: start that game with them (games.js loads a moment after the app) */
async function answerChallenge(code,game,tries){
  if(!me||!code)return;
  if(typeof inviteFriendToGame!=='function'){
    if((tries||0)<20)setTimeout(function(){answerChallenge(code,game,(tries||0)+1)},500);
    return;
  }
  var nm=namesByCode[code]||'صديقك';
  var ok=await uiConfirm(nm+' تحدّاك في '+(CHALLENGE_GAMES[game]||'لعبة'),'هل تلعب معه الآن؟ سيصله تنبيه بأنك قبلت التحدي.','العب',false,'forum');
  if(!ok)return;
  selectedGameType=game;
  openGamesModal();
  inviteFriendToGame(code,{challenge:true});
}
function ensureReadBaseline(){var k='lr_base_'+me.user;if(!lsGet(k))lsSet(k,String(Date.now()))}
function readBaseline(){return me?(parseInt(lsGet('lr_base_'+me.user)||'0',10)||0):0}
function loadFriendEmojis(){
  friendEmojisByCode={};
  if(!me||isGuestMode)return;
  try{
    var d=JSON.parse(lsGet('ourchat_femo_'+me.user)||'{}');
    if(d&&typeof d==='object')friendEmojisByCode=d;
  }catch(e){}
}
function getFriendEmoji(code){
  if(!code)return '';
  return String(friendEmojisByCode[code]||'').trim();
}
function setFriendEmoji(code,emo){
  if(!me||!code||isGuestMode)return;
  emo=String(emo||'').trim();
  if(emo)friendEmojisByCode[code]=emo;else delete friendEmojisByCode[code];
  lsSet('ourchat_femo_'+me.user,JSON.stringify(friendEmojisByCode));
  syncDisplayNameForCode(code);
  refreshAllViews();
  if(activeFCode===code)chatTitle(namesByCode[code]||'صديق');
  if(selectedProfileCode===code&&$('friendModal').classList.contains('on'))refreshFriendModalUI(code);
}
/* True when the name shown for a code is the person's own name or a nickname, not the app's stand-in 'صديق'. */
function hasRealName(code){var ov=nicknamesByCode[code];return !!(code&&(realNamesByCode[code]||(ov&&ov.nickname&&ov.nickname.trim())))}
function syncDisplayNameForCode(code){
  if(!code)return;
  var ov=nicknamesByCode[code];
  var realNm=realNamesByCode[code]||namesByCode[code]||'صديق';
  var base=(ov&&ov.nickname&&ov.nickname.trim())?ov.nickname.trim():realNm;
  var emo=(!me||code!==me.code)?getFriendEmoji(code):'';
  var eff=emo?(base+' '+emo):base;
  namesByCode[code]=eff;
  var u=userByCode[code];
  if(u)namesByUser[u]=eff;
}
function applyAllNicknameOverlays(){
  var seen={};
  Object.keys(nicknamesByCode).forEach(function(c){seen[c]=1;syncDisplayNameForCode(c)});
  myFriends.forEach(function(c){if(!seen[c])syncDisplayNameForCode(c)});
}
async function loadNicknames(){
  if(isGuestMode||!me)return;
  try{
    var r=await db.from('nicknames').select('*').eq('owner_user',me.user);
    if(r.error||!r.data)return;
    nicknamesByCode={};
    r.data.forEach(function(row){
      if(!row||!row.friend_code)return;
      nicknamesByCode[row.friend_code]={
        nickname:(row.nickname||'').trim(),
        custom_avatar_url:(row.custom_avatar_url||'').trim()
      };
    });
    applyAllNicknameOverlays();
  }catch(e){}
}
function rememberAccount(a){
  if(!a||!a.user)return;
  var nm=a.name||a.user;
  realNamesByUser[a.user]=nm;
  namesByUser[a.user]=nm;
  if(a.code){
    realNamesByCode[a.code]=nm;
    userByCode[a.code]=a.user;codeByUser[a.user]=a.code;
    if(a.last_seen){lastSeenByCode[a.code]=a.last_seen;recomputeOnline()}
    if(a.avatar_url&&safeUrl(a.avatar_url))avatarsByCode[a.code]=a.avatar_url;
    if(typeof a.frame_style==='string')framesByCode[a.code]=normalizeFrameStyle(a.frame_style);
    syncDisplayNameForCode(a.code);
  }
}
function fillProfileFields(){
  if(!me)return;
  $('i-name').value=me.name||me.user;
  $('i-email').value=me.email||'';
  $('mycode').textContent=me.code;
  $('mp-name').textContent=me.name||me.user;
  $('tabMyCodeDisplay').textContent=me.code;
}
function showListSkeleton(){
  var el=$('tgChatList');if(!el)return;
  var row='<div class="skel"><div class="s-av"></div><div class="s-l"><i></i><i></i></div></div>';
  el.innerHTML=row+row+row+row+row;
}

async function loadGroups(){
  if(isGuestMode||!me)return;
  var r=await db.from('groups').select('*').contains('members',[me.user]);
  if(r.error)return false;
  var list=r.data||[],valid=[];
  for(var i=0;i<list.length;i++){
    var g=list[i];
    if(g.is_temp&&g.expires_at&&new Date(g.expires_at).getTime()<=Date.now())await purgeExpiredGroup(g.id);
    else valid.push(g);
  }
  myGroups=valid;
  noteNewManager();
  groupChanged();
  return true;
}
/* Accounts: others' rows show only these columns. Your own full row comes from my_account(). */
var ACC_COLS='user,name,code,avatar_url,frame_style,last_seen';
async function fetchMyAccount(authId){
  var r;
  try{r=await db.rpc('my_account')}catch(e){r={error:e}}
  if(r&&!r.error){var row=Array.isArray(r.data)?r.data[0]:r.data;return {data:row||null}}
  // Older database without my_account(): read the row directly.
  try{return await db.from('accounts').select('*').eq('auth_id',authId).maybeSingle()}catch(e){return {error:e}}
}
// Friends first, because most people in the groups are among them. If the names of all are here from last time, everyone is asked for at once.
async function loadNames(){
  if(!me)return;
  var known=Object.keys(notedNames).length>0,friends=friendNames();
  if(!known)await friends;
  await Promise.all([friends,memberNames()]);
}
async function friendNames(){
  var codes=myFriends.filter(function(c){return !!c});
  if(codes.length){
    try{
      var r=await db.from('accounts').select(ACC_COLS).in('code',codes);
      if(r&&!r.error){
        var found={};
        (r.data||[]).forEach(function(a){found[a.code]=1;delete deletedCodes[a.code];delete notedNames[a.user];rememberAccount(a)});
        // The lookup succeeded: any friend code that came back with no row no longer has an account.
        codes.forEach(function(c){if(found[c])return;deletedCodes[c]=1;namesByCode[c]=appWords('حساب محذوف');});
      }else{
        codes.forEach(function(c){if(!namesByCode[c])namesByCode[c]=appWords('صديق')});
      }
    }catch(e){}
  }
}
async function memberNames(){
  var users=[];
  myGroups.forEach(function(g){
    (g.members||[]).forEach(function(mu){
      if(isGuestName(mu)){namesByUser[mu]=mu;return}
      if((!(namesByUser[mu]&&codeByUser[mu])||notedNames[mu]&&myFriends.indexOf(codeByUser[mu])<0)&&users.indexOf(mu)<0)users.push(mu);
    });
  });
  if(users.length){
    try{
      var r2=await db.from('accounts').select(ACC_COLS).in('user',users);
      var f2={};
      (r2.data||[]).forEach(function(a){f2[a.user]=1;delete notedNames[a.user];rememberAccount(a)});
      users.forEach(function(mu){if(!f2[mu]&&!namesByUser[mu])namesByUser[mu]=mu});
    }catch(e){}
  }
}
/* ---------- Unread, previews ---------- */
function cid(a,b){return[a,b].sort().join('_')}
function allMyChatIds(){
  var ids=[];
  if(me&&!isGuestMode)ids.push(savedMessagesChatId());
  myFriends.forEach(function(c){ids.push(cid(me.code,c))});
  myGroups.forEach(function(g){if(!isCallCode(g.code))ids.push('group_'+g.id)});
  return ids;
}
function isMyChatId(id){
  if(!me||!id)return false;
  if(id===savedMessagesChatId())return true;
  if(id.indexOf('group_')===0){var gid=id.slice(6);return myGroups.some(function(g){return String(g.id)===gid&&!isCallCode(g.code)})}
  return myFriends.some(function(c){return cid(me.code,c)===id});
}

function getLastReadTime(chatId){
  if(!me)return 0;
  var v=lsGet('lr_'+me.user+'_'+chatId);
  if(v)return parseInt(v,10)||0;
  return chatId.indexOf('group_')===0?readBaseline():0;
}
function isUnreadMsg(m){
  var lr=getLastReadTime(m.chat_id),ts=new Date(m.created_at).getTime();
  return lr>0?(ts>lr):(!m.delivered);
}
/* The messages of a chat that wait to be read: when each was written (unreadAt), so that those read on another device can be taken off, and how many. */
function setUnread(chatId,times){
  if(times&&times.length){unreadAt[chatId]=times;unreadByChat[chatId]=times.length}
  else{delete unreadAt[chatId];delete unreadByChat[chatId]}
}
/* The chat is open: what is on the screen is read, on every device of the account (reads.js). */
function markChatAsRead(chatId){
  if(!me||!chatId||isGuestMode||!Reads.seen(chatId))return;
  if(unreadByChat[chatId]){
    setUnread(chatId);
    updateNavUnreadBadge();
    renderChatSidebarSoon();
  }
}
function setChatMeta(chatId,row){
  if(!chatId||!row||String(row.id).indexOf('tmp_')===0)return;
  if(typeof isClearedRow==='function'&&isClearedRow(chatId,row))return;
  var cur=chatMeta[chatId];
  if(!cur||new Date(row.created_at).getTime()>=new Date(cur.created_at).getTime())chatMeta[chatId]=row;
}
/* When a chat was last used. Without internet there may be only its time (offline.js), and not the message itself. */
function lastAt(id){var m=chatMeta[id];return m?m.created_at:notedAt[id]}
var listCame=0;     // how many times the server told us the last messages
async function loadChatMeta(){
  if(!me||isGuestMode)return;
  if(Offline.on())return keptChatMeta();
  var ids=allMyChatIds(),asked=Kept.asking();
  var unread={};
  if(ids.length){
    try{
      var ans=await Promise.all([db.from('messages').select('*').in('chat_id',ids).order('created_at',{ascending:false}).limit(500),Reads.ask()]),r=ans[0];
      if(r.data){
        Kept.pages(ids,r.data,r.data.length<500,asked);
        await E2E.openRows(r.data);
        listCame++;
        var from=r.data.length<500?0:Date.parse(r.data[499].created_at);     // what is older is not in this answer
        notedAt={};
        Object.keys(chatMeta).forEach(function(c){if(chatMeta[c]._kept&&Date.parse(chatMeta[c].created_at)>=from)delete chatMeta[c]});
        Reads.settle(ans[1],r.data);
        r.data.forEach(function(m){
          if(typeof isClearedRow==='function'&&isClearedRow(m.chat_id,m))return;
          setChatMeta(m.chat_id,m);
          if(m.from_user!==me.user&&isUnreadMsg(m))(unread[m.chat_id]=unread[m.chat_id]||[]).push(Date.parse(m.created_at));
        });
        unreadByChat={};unreadAt={};Object.keys(unread).forEach(function(c){setUnread(c,unread[c])});
        if(from){keptChatMeta('others').then(renderChatSidebarSoon);fillKeptSoon(from)}
      }
    }catch(e){}
  }else unreadByChat={};
  if(activeChat)setUnread(activeChat);
  updateNavUnreadBadge();
}
/* That answer holds the newest messages of all chats together. Those that were quiet meanwhile are asked for one after the other, so they
   can be read without internet too: once, and then every few days or after a long time away. */
var fillT=null;
function fillKeptSoon(from){clearTimeout(fillT);fillT=setTimeout(function(){fillKept(from).catch(function(){})},4000)}
async function fillKept(from){
  var who=me,l=await Kept.thin(allMyChatIds(),from),i,q,ca,asked,r;
  for(i=0;i<l.length&&i<40&&me&&me===who&&!isOffline()&&document.visibilityState==='visible';i++){
    ca=chatClearedAt(l[i]);asked=Kept.asking();
    q=db.from('messages').select('*').eq('chat_id',l[i]);if(ca)q=q.gt('created_at',ca);
    r=await q.order('created_at',{ascending:false}).limit(PAGE);if(!r.data)return;
    Kept.page(l[i],r.data,r.data.length<PAGE,asked);
    await new Promise(function(ok){setTimeout(ok,250)});
  }
  if(i&&me===who)keptChatMeta('others').then(renderChatSidebarSoon);     // their last words, for the list
}
/* The last message of each chat as this phone keeps it (kept.js), and how many were not read: without internet, and when the app opens,
   until the server's list is here ('first'). 'others': with internet, only for the chats that were not in the server's answer. */
async function keptChatMeta(how){
  var came=listCame,l=await Kept.tops();
  await E2E.openRows(l.map(function(x){return x.row}));
  if(!me||how==='first'&&came!==listCame||!how&&!Offline.on())return;
  if(how)l=l.filter(function(x){return !chatMeta[x.row.chat_id]});
  else{unreadByChat={};unreadAt={}}
  l.forEach(function(x){
    var m=x.row,c=m.chat_id,n=x.others.filter(function(o){var y={chat_id:c,created_at:o[0],delivered:!!o[1]};return !isClearedRow(c,y)&&isUnreadMsg(y)});
    m._kept=true;setChatMeta(c,m);
    if(n.length&&c!==activeChat)setUnread(c,n.map(function(o){return Date.parse(o[0])}));
  });
  updateNavUnreadBadge();
}
function updateNavUnreadBadge(){
  var total=0;
  Object.keys(unreadByChat).forEach(function(k){total+=(unreadByChat[k]||0)});
  var el=$('navChatsBadge');
  if(el){el.textContent=total>99?'99+':total;el.classList.toggle('hidden',total<=0)}
  document.title=(total>0?'('+total+') ':'')+'Our chat';
  try{if(navigator.setAppBadge){if(total>0)navigator.setAppBadge(total);else if(navigator.clearAppBadge)navigator.clearAppBadge()}}catch(e){}
}
function callInfo(m){
  var txt=String(m.text||''),mine=!!(me&&m.from_user===me.user);
  var group=txt.indexOf('جماعية')>=0;
  var video=txt.indexOf('كاميرا')>=0||txt.indexOf('فيديو')>=0;
  var detail=(txt.split('،')[1]||'').trim();
  var missed=/لم يتم الرد|مشغول|ألغيت|فائتة/.test(detail);
  var who=shownName(m.from_user,chatGroup(m.chat_id));
  var short;
  if(group)short=mine?'بدأت مكالمة جماعية':(who+' بدأ مكالمة جماعية');
  else if(mine)short=(video?'مكالمة فيديو منك':'مكالمة صوتية منك')+(detail?' ('+detail+')':'');
  else if(missed)short=video?'مكالمة فيديو فائتة':'مكالمة فائتة';
  else short=(video?'مكالمة فيديو':'مكالمة صوتية')+(detail?' ('+detail+')':'');
  return {group:group,video:video,missed:missed&&!mine,detail:detail,who:who,short:short,mine:mine};
}
/* A preview that shows someone's own words stays as they wrote it in every language. */
/* html=true gives escaped HTML for the chat list: people's words and names are wrapped in
   noi18n so the English screen never changes them, while the app's own labels stay translatable. */
function previewOf(m,isGroup,html){
  if(!m)return '';
  var t=m.msg_type||'text',txt=String(m.text||'').replace(/\s+/g,' ').trim(),s='',w=''; /* s: the app's own label, w: someone's words after it */
  var L=html?esc:appWords,U=html?function(x){return x?'<span class="noi18n">'+esc(x)+'</span>':''}:function(x){return x};
  // View-once: never leak its content into the chat-list preview.
  if(m.view_once)return L(m.vo_seen?'👁 فُتحت مرة واحدة':'👁 رسالة تُعرض مرة واحدة');
  if(m._e2eFail&&(t==='text'||t==='story_reply'||t==='ax'))s=L('🔒 رسالة مشفرة');
  else if(t==='image'&&isStickerText(txt))s=L('✨ ملصق');
  else if(t==='image'){s=L('📷 صورة')+(txt?' ':'');w=txt}
  else if(t==='video'){s=L('🎬 فيديو')+(txt?' ':'');w=txt}
  else if(t==='file'){s=L('📄 ')+(txt?'':L('ملف'));w=txt}
  else if(t==='voice'){var d=parseDur(txt);s=L('🎤 رسالة صوتية'+(d?' ('+arDigits(fmtDur(d))+')':''))}
  else if(t==='story_reply'){s=L('💬 رد على الحالة: ');w=txt}
  else if(t==='call'){var info=callInfo(m);s=L((info.video?'🎥 ':'📞 ')+info.short)}
  else if(t==='timer')s=L('⏳ '+timerLogText(m));
  else if(t==='clear')s=L('🧹 '+clearLogText(m));
  else if(t==='poll'&&m.poll&&m.poll.ev){s=L('📅 موعد: ');w=String(m.poll.q||'')}
  else if(t==='poll'){s=L('📊 تصويت: ');w=pollQuestion(m)}
  else if(t==='evrem'){s=L('⏰ تذكير: ');w=String(m.text||'').split('\n')[0].replace(/^⏰\s*/,'').trim()}     // the lines under the title are for the app (evremHTML)
  else if(t==='auto'){s=L('🤖 ');w=txt}
  else if(t==='ax')w=appWords(Addons.label(txt));     // the name of a sticker, in the language of this phone
  else if(t==='location'){var lc=false;try{var lo=JSON.parse(txt);lc=lo&&lo.live}catch(e){}s=L(lc?'📍 موقع حيّ':'📍 موقع')}
  else w=typeof fmtPlain==='function'?fmtPlain(txt):txt;
  if(t!=='call'&&t!=='timer'&&t!=='clear'){
    if(me&&m.from_user===me.user)s=L('أنت: ')+s;
    else if(isGroup)s=U(shownName(m.from_user,chatGroup(m.chat_id)))+L(': ')+s;
  }
  if(!html)return (s+w).replace(/\s+/g,' ').trim();
  /* words that run the other way get a box of their own, so a long message shows its beginning and not its end */
  return wordsDir(w)?(s?'<span class="pv-l">'+s+'</span>':'')+'<span class="pv-w noi18n"'+dirAttr(w)+'>'+esc(w)+'</span>':s+U(w);
}

/* ---------- Views ---------- */
/* While a finger is on the list it stays as it is: a message that comes just then would put another chat under it. */
var listHeld=0;
(function(){
  var l=$('tgChatList');
  l.addEventListener('pointerdown',function(){listHeld=Date.now()});
  ['pointerup','pointercancel'].forEach(function(e){document.addEventListener(e,function(){setTimeout(function(){listHeld=0},80)})});
  l.addEventListener('click',function(){listHeld=0},true);
})();
var listShows='',listTop=null;     // what the list shows now, so the same is not drawn again
var _sbTimer=null;
function renderChatSidebarSoon(){if(_sbTimer)return;_sbTimer=setTimeout(function(){_sbTimer=null;renderChatSidebar()},120)}
function refreshAllViews(){
  if(isGuestMode||!me)return;
  Offline.saveSoon();
  renderChatSidebar();
  renderFriends();
  renderRooms();
  if(typeof window.refreshStarsUI==='function')window.refreshStarsUI();
}
function switchTab(tab){
  if(isGuestMode)return;
  if(tab!=='chats'&&tab!=='friends'&&tab!=='rooms')tab='chats';
  currentTab=tab;
  ['rooms','friends','chats'].forEach(function(t){
    var b=$('tab-'+t);b.classList.toggle('active',t===tab);
    if(t===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  $('roomsView').classList.toggle('hidden',tab!=='rooms');
  $('friendsView').classList.toggle('hidden',tab!=='friends');
  $('chatsHubView').classList.toggle('hidden',tab!=='chats');
  $('app').classList.toggle('in-chat',tab==='chats'&&!!activeChat);
  hideEmoji();
  if(tab==='rooms')renderRooms();
  else if(tab==='friends'){renderFriends();if(typeof pollFriendPosts==='function')pollFriendPosts()}
  else{
    renderChatSidebar();
    if(!activeChat){
      $('chatsHubView').classList.remove('has-active');
      $('tgEmptyState').classList.remove('hidden');
      $('activeChatBox').classList.add('hidden');
    }
  }
  if(tab==='chats')Reads.again();
  if(window.Shapes)Shapes.onTab(tab);
}
var CHAT_SIDEBAR_PLUGINS=[];
function registerChatPlugin(plugin){
  if(!plugin||!plugin.id)return;
  CHAT_SIDEBAR_PLUGINS=CHAT_SIDEBAR_PLUGINS.filter(function(p){return p.id!==plugin.id});
  CHAT_SIDEBAR_PLUGINS.push(plugin);
  CHAT_SIDEBAR_PLUGINS.sort(function(a,b){return (a.order||99)-(b.order||99)});
  if(me&&!isGuestMode&&$('app').classList.contains('on'))renderChatSidebar();     // otherwise the first screen draws it
}
function savedMessagesChatId(){return me?('saved_'+me.user):'saved_guest'}
function isSavedChat(id){return !!(id&&String(id).indexOf('saved_')===0)}
function chatListItems(){
  var items=[];
  if(me&&!isGuestMode){
    var activeCallRoom=myGroups.find(function(g){return isCallCode(g.code)&&g.owner===me.user});
    items.push({
      type:'plugin',
      id:'call_link_entry',
      chatId:activeCallRoom?('group_'+activeCallRoom.id):'call_link_entry',
      name:'مكالمة برابط',
      subtitle:activeCallRoom?'المكالمة جارية الآن، اضغط للرجوع إليها':'التواصل الفوري مع أي شخص في العالم',
      avatar:CALL_AVATAR,
      onlineDot:!!activeCallRoom,
      onclick:'startInstantCallRoom()',
      pinned:true,
      pluginOrder:2
    });
    if(CHAT_SIDEBAR_PLUGINS.length){
      CHAT_SIDEBAR_PLUGINS.forEach(function(pl){
        var item=pl.getItem?pl.getItem():null;
        if(item){item.type='plugin';item.pinned=true;item.pluginOrder=pl.order||99;items.push(item)}
      });
    }
  }
  myFriends.forEach(function(c){var id=cid(me.code,c);items.push({type:'friend',id:c,chatId:id,name:namesByCode[c]||'صديق',meta:chatMeta[id],at:lastAt(id)})});
  myGroups.forEach(function(g){if(isCallCode(g.code))return;var id='group_'+g.id;items.push({type:'group',id:g.id,chatId:id,name:g.name||'مجموعة',g:g,meta:chatMeta[id],at:lastAt(id)})});
  items.sort(function(a,b){
    if(a.pinned&&!b.pinned)return -1;
    if(!a.pinned&&b.pinned)return 1;
    if(a.pinned&&b.pinned)return (a.pluginOrder||99)-(b.pluginOrder||99);
    var ta=a.at?new Date(a.at).getTime():0,tb=b.at?new Date(b.at).getTime():0;
    if(ta!==tb)return tb-ta;
    return String(a.name).localeCompare(String(b.name),'ar');
  });
  return items;
}
function storyRing(c){return typeof storyRingClass==='function'?storyRingClass(c):''}
function storyTap(c){return typeof storyTapAttr==='function'?storyTapAttr(c):''}
function renderChatSidebar(){
  if(!me||isGuestMode)return;
  var listEl=$('tgChatList');if(!listEl)return;
  if(Date.now()-listHeld<1500){renderChatSidebarSoon();return}
  var q=($('srchChats').value||'').trim().toLowerCase();
  var all=chatListItems();
  if(window.Shapes&&Shapes.onFind(all,q))return;   /* شكل «برق» يعرض نتائجه بنفسه: الأشخاص والصفحات معًا */
  /* الأدوات (الألعاب، السكرتير، مكالمة برابط) صارت أزرار صغيرة فوق، والمحادثات الحقيقية أول القائمة.
     لو تبحث، تطلع الأدوات بعد بين النتائج */
  var items=all.filter(function(it){return q?(it.type==='plugin'?it.name+'\n'+appWords(it.name):String(it.name)).toLowerCase().indexOf(q)>=0:it.type!=='plugin'});
  var html='';
  /* في الأشكال الأخرى: الحالات في «الساحة» والأدوات في القائمة، فتبقى هنا المحادثات وحدها */
  if(!q&&shapeHas('home')){items=Shapes.onList(items);html+=renderHomeCards()}
  else if(!q){if(typeof renderStoriesBar==='function')html+=renderStoriesBar();html+=renderShortcutChips(all.filter(function(it){return it.type==='plugin'}));html+=renderHomeCards()}
  if(!items.length)html+=q?'<div class="list-note">لم نعثر على أحد بهذا الاسم.</div>':(shapeHas('home')&&Shapes.emptyList())||chatsEmptyHTML();
  else html+=items.map(chatItemHTML).join('');
  if(html===listShows&&listTop&&listTop===listEl.firstChild)return;
  listEl.innerHTML=listShows=html;listTop=listEl.firstChild;
}
/* شريط أزرار سريعة: المهام، مكالمة برابط، السكرتير وأي إضافة ثانية */
var SHORTCUT_ORDER={call_link_entry:2,games_store_entry:9};
function renderShortcutChips(tools){
  if(!me||isGuestMode)return '';
  var chips=[];
  var claim=(typeof countClaimableMissions==='function')?countClaimableMissions():0;
  chips.push({o:1,on:false,html:'<span class="sc-emo" aria-hidden="true">⭐</span><span class="sc-lbl">مهام اليوم</span>'+'<span id="scMisDot" class="sc-dot'+(claim?'':' hidden')+'"></span>',
    click:"if(typeof openStarsThemeModal==='function')openStarsThemeModal('missions')"});
  (tools||[]).forEach(function(it){
    /* الألعاب لها زر في الشريط اللي تحت */
    if(it.id==='games_store_entry')return;
    var unread=unreadByChat[it.chatId]||0;
    chips.push({o:SHORTCUT_ORDER[it.id]||3+(it.pluginOrder||0),on:activeChat===it.chatId,
      html:'<img class="sc-img" src="'+esc(it.avatar||letterAvatar(it.name||'؟',it.id,true))+'" alt="">'
        +'<span class="sc-lbl">'+esc(it.chipName||it.name)+'</span>'
        +(it.onlineDot?'<span class="sc-live" title="تعمل الآن"></span>':'')
        +(unread?'<span class="unread-badge">'+(unread>99?'99+':unread)+'</span>':''),
      click:it.onclick||''});
  });
  chips.sort(function(a,b){return a.o-b.o});
  return '<div class="sc-row" role="group" aria-label="اختصارات">'+chips.map(function(c){
    return '<button type="button" class="sc-chip'+(c.on?' on':'')+'" onclick="'+c.click+'">'+c.html+'</button>';
  }).join('')+'</div>';
}
function openGamesFromNav(){
  if(isGuestMode||!me)return;
  if(typeof openGamesModal==='function')openGamesModal();
  else if(typeof toast==='function')toast('الألعاب قيد التحميل، حاول بعد ثوانٍ','');
}
function chatItemHTML(it){
  var unread=unreadByChat[it.chatId]||0,isAct=(activeChat===it.chatId);
  var av,sq='',dot='',prev,prevCls='',tag='',onclick;
  var draft=(!isAct&&me)?lsGet(draftKey(it.chatId)):null;
  if(it.type==='plugin'){
    sq=' sq';
    av=it.avatarHtml||('<img src="'+esc(it.avatar||letterAvatar(it.name||'؟',it.id,true))+'" alt="">');
    if(it.onlineDot){dot='<span class="av-dot" title="تعمل الآن"></span>';prevCls=' online'}
    prev=it.meta?previewOf(it.meta,false,true):esc(it.subtitle||'');
    onclick=it.onclick||'';
  }else if(it.type==='friend'){
    av='<img src="'+esc(getAvatar(it.id))+'" alt=""'+fallbackAvatarAttr(it.name,it.id,false)+'>';
    var st=formatPresence(it.id);
    if(st.online)dot='<span class="av-dot" title="متصل الآن"></span>';
    if(it.meta){prev=previewOf(it.meta,false,true)}
    else if(it.at)prev='&nbsp;';     // they did talk, but the words are not here
    else if(isBlocked(it.id))prev='محظور';
    else{prev=st.online?'متصل الآن، سلّم عليه 👋':'اضغط وابدأ الدردشة';prevCls=st.online?' online':''}
    onclick='openChat('+jsq(it.id)+')';
  }else{
    sq=' sq';
    av='<img src="'+esc(groupAvatar(it.g))+'" alt="">';
    prev=it.meta?previewOf(it.meta,true,true):(arDigits((it.g.members||[]).length)+' أشخاص في المجموعة');
    if(it.g.is_temp)tag='<span class="ci-tag">⏳ '+esc(formatRemainingTime(it.g.expires_at))+'</span>';
    onclick='openGroup('+jsq(it.id)+')';
  }
  var stuck=!draft&&!isAct&&it.type!=='plugin'?Unsent.inChat(it.chatId):null;
  if(stuck){prev=(waitsForNet(stuck.id)?'<span class="pv-l">🕓</span> ':'<span class="pv-l" style="color:var(--err);font-weight:600">لم تُرسل:</span> ')+previewOf(Object.assign({},stuck,{from_user:''}),false,true);prevCls=''}
  if(draft){
    var dw=draft.replace(/\s+/g,' ');
    prev='<span class="pv-l" style="color:var(--err);font-weight:600">مسودة:</span> <span class="'+(wordsDir(dw)?'pv-w ':'')+'noi18n"'+dirAttr(dw)+'>'+esc(dw)+'</span>';prevCls='';
  }
  if(prev.indexOf('class="pv-w ')>=0)prevCls+=' two';
  return '<div class="chat-item'+(isAct?' active':'')+(unread?' unread':'')+'"'+(it.type==='plugin'?'':' data-chat="'+esc(it.chatId)+'"')+' role="button" tabindex="0" onclick="'+onclick+'">'
    +'<div class="av-wrap'+sq+(it.type==='friend'?frameClass(it.id)+storyRing(it.id):'')+'"'+(it.type==='friend'?storyTap(it.id):'')+'>'+av+(it.type==='friend'?frameOverlayHTML(it.id):'')+dot+'</div>'
    +'<div class="ci-main"><div class="ci-row1"><span class="ci-name'+(it.type==='plugin'?' app-word"':'"'+dirAttr(it.name))+'>'+esc(it.name)+'</span>'+(typeof isBlocked==='function'&&it.type==='friend'&&isBlocked(it.id)?'<span class="ci-flag" title="محظور">🚫</span>':'')+(typeof chatMuted==='function'&&chatMuted(it.chatId||('group_'+it.id))?'<span class="ci-flag" title="مكتومة">🔕</span>':'')
    +(it.at||it.meta?'<span class="ci-time">'+esc(fmtListTime(it.at||it.meta.created_at))+'</span>':'')+'</div>'
    +'<div class="ci-row2"><span class="ci-prev'+prevCls+'">'+prev+'</span>'+tag
    +(unread?'<span class="unread-badge" aria-label="رسائل جديدة">'+(unread>99?'99+':unread)+'</span>':'')+'</div></div></div>';
}
function callRoomItemHTML(g){
  return '<div class="chat-item" role="button" tabindex="0" onclick="openGroup('+jsq(g.id)+')">'
    +'<div class="av-wrap sq"><img src="'+CALL_AVATAR+'" alt=""><span class="av-dot"></span></div>'
    +'<div class="ci-main"><div class="ci-row1"><span class="ci-name app-word">مكالمة برابط</span></div>'
    +'<div class="ci-row2"><span class="ci-prev online">تعمل الآن، اضغط للعودة إليها</span></div></div></div>';
}
function chatsEmptyHTML(){
  return '<div class="empty-state"><div class="es-ic">'+ic('people')+'</div><h3>ليس لديك محادثات حتى الآن</h3>'
    +'<p>أضف صديقك أو أحد من أهلك بكوده، أو أرسل له كودك وهو يضيفك.</p><div class="acts">'
    +'<button type="button" class="m-btn lg" onclick="openAddFriendModal(\'code\')">'+ic('personAdd')+'<span>إضافة شخص</span></button>'
    +'<button type="button" class="m-btn tonal lg" onclick="openAddFriendModal(\'near\')"><span>👋</span><span>أضف من بجانبي</span></button>'
    +'<button type="button" class="m-btn success lg" onclick="shareMyCode(\'wa\')">'+ic('chat')+'<span>أرسل كودي عبر واتساب</span></button>'
    +'<div style="font-size:14px;margin-top:4px">كودك: <b dir="ltr" style="color:var(--ink)">'+esc(me.code)+'</b></div></div></div>';
}

/* Helper cards on top of the chat list (one at a time) */
function pushSupported(){return ('Notification' in window)&&('serviceWorker' in navigator)&&('PushManager' in window)}
function pushFlagKey(){return 'push_here_'+(me?me.user:'')}   // the server has this device's address
function pushEnabled(){try{return pushSupported()&&Notification.permission==='granted'&&!!me&&lsGet(pushFlagKey())==='1'}catch(e){return false}}
function onboardingSteps(){
  return [
    {label:'أضف أول صاحب لك',go:'أضف',done:myFriends.length>0,action:"openAddFriendModal('code')"},
    {label:'ضع صورتك لكي يعرفوك',go:'اختر صورة',done:!!(me.avatar_url||avatarsByCode[me.code]),action:"document.getElementById('avInput').click()"},
    {label:'اجعل هاتفك يرن عندما يتصل بك أحد',go:'شغّل',done:pushEnabled(),action:'enablePush()'}
  ];
}
var pushCardDismissedThisLoad=false;
function hideOnboarding(){renderChatSidebar()}
function dismissPushCard(){pushCardDismissedThisLoad=true;renderChatSidebar()}
function dismissInstallCard(){renderChatSidebar()}
function shouldShowPushCard(){
  if(pushEnabled()||pushCardDismissedThisLoad||!myFriends.length&&!myGroups.length)return false;     // first somebody who could call
  var canAsk=pushSupported()||(isIOS()&&!isStandalone());
  return !!canAsk;
}
function renderHomeCards(){
  if(!me||Offline.on())return '';
  if(Door.asks.length)return askCardHTML();
  if(shouldShowPushCard()){
    return '<div class="home-card"><span class="hc-ic">'+ic('bell')+'</span><div class="hc-title">شغّل التنبيهات ورنين المكالمات</div>'
      +'<button type="button" class="m-btn sm" onclick="enablePush()" aria-label="تشغيل التنبيهات">شغّل</button>'
      +'<button type="button" class="m-icon-btn plain" onclick="dismissPushCard()" aria-label="لاحقاً" title="لاحقاً">'+ic('close','svg-ic-sm')+'</button></div>';
  }
  return '';
}

function updateFriendCodeCard(){
  var none=!myFriends.length;
  $('myCodeCard').classList.toggle('big',none);
  $('tabMyCodeDisplay').textContent=me.code;
  $('ccTitle').textContent=none?'ابدأ بمشاركة كودك 👋':'كودك';
  $('ccSub').textContent=none?'أرسله لأصحابك وأهلك عبر واتساب، وعندما يضيفونك ستجدهم هنا.':'أرسله لأصحابك لكي يضيفوك';
}
/* Pin chats/groups to the top of your own list (this device only, no DB). */
function pinKey(kind){return 'ourchat.pins.'+kind+'.'+(me?me.user:'')}
function loadPins(kind){try{var a=JSON.parse(lsGet(pinKey(kind))||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
function isPinned(kind,id){return loadPins(kind).indexOf(String(id))>=0}
function togglePin(kind,id){
  id=String(id);var a=loadPins(kind),i=a.indexOf(id);
  if(i>=0)a.splice(i,1);else a.unshift(id);
  lsSet(pinKey(kind),JSON.stringify(a));
  if(kind==='friends')renderFriends();else renderRooms();
}
function renderFriends(){
  if(!me||isGuestMode)return;
  updateFriendCodeCard();
  var q=($('srchFriends').value||'').trim().toLowerCase();
  var fEl=$('friendsList');
  var hasActiveCall=myGroups.some(function(g){return isCallCode(g.code)&&g.owner===me.user});
  if($('callLinkSub'))$('callLinkSub').textContent=hasActiveCall?'المكالمة جارية، اضغط للرجوع إليها':'التواصل الفوري مع أي شخص في العالم';
  $('friendsCountLbl').textContent=myFriends.length?('أصحابك ('+arDigits(myFriends.length)+')'):'أصحابك';
  $('srchFriends').classList.toggle('hidden',myFriends.length<5);
  var pc=$('ppFriendsCompose');
  if(pc){
    if(myFriends.length>=1&&!isGuestMode){
      var myNm=me.name||me.user||'أنت';
      pc.innerHTML='<button type="button" class="pp-fr-av'+frameClass(me.code)+'" onclick="openMyPage()" aria-label="صفحتي"><img src="'+esc(getAvatar(me.code))+'" alt=""'+fallbackAvatarAttr(myNm,me.code,false)+'>'+frameOverlayHTML(me.code)+'</button>'
        +'<button type="button" class="pp-compose-pill" onclick="openPostComposer(false)"><span>اكتب منشوراً…</span></button>';
      pc.classList.remove('hidden');
    }else{
      pc.innerHTML='';pc.classList.add('hidden');
    }
  }
  if(!myFriends.length){
    fEl.innerHTML='<div class="list-note">لم تضف أحدًا بعد. أرسل كودك في الأعلى أو اضغط (إضافة شخص).</div>';
    return;
  }
  var list=myFriends.map(function(c){return{code:c,name:namesByCode[c]||'صديق'}})
    .filter(function(it){return !q||it.name.toLowerCase().indexOf(q)>=0});
  list.sort(function(a,b){
    var pa=isPinned('friends',a.code)?1:0,pb=isPinned('friends',b.code)?1:0;
    if(pa!==pb)return pb-pa;
    var oa=onlineCodes[a.code]?1:0,ob=onlineCodes[b.code]?1:0;
    if(oa!==ob)return ob-oa;
    return a.name.localeCompare(b.name,'ar');
  });
  if(!list.length){fEl.innerHTML='<div class="list-note">لم نعثر على أحد بهذا الاسم.</div>';return}
  fEl.innerHTML=list.map(function(it){
    var st=formatPresence(it.code),c=jsq(it.code),pinned=isPinned('friends',it.code);
    var np=typeof hasUnseenPost==='function'&&hasUnseenPost(it.code);
    return '<div class="friend-row" role="button" tabindex="0" onclick="'+(shapeHas('home')?'openChat':'openFriendModal')+'('+c+')">'
      +'<div class="av-wrap'+frameClass(it.code)+storyRing(it.code)+'"'+storyTap(it.code)+'><img src="'+esc(getAvatar(it.code))+'" alt=""'+fallbackAvatarAttr(it.name,it.code,false)+'>'+frameOverlayHTML(it.code)+(st.online?'<span class="av-dot"></span>':'')+'</div>'
      +'<div class="f-info"><div class="f-name"'+dirAttr(it.name)+'>'+(pinned?'📌 ':'')+esc(it.name)+'</div><div class="f-status'+(st.online?' online':'')+'">'+esc(st.text)+'</div>'
      +(np?'<button type="button" class="pp-new-pill" onclick="event.stopPropagation();openFriendModal('+c+')" onkeydown="if(event.key===\'Enter\'||event.key===\' \')event.stopPropagation()">منشور جديد</button>':'')
      +'</div>'
      +'<div class="fr-acts">'
      +'<button type="button" class="m-icon-btn'+(pinned?' pinned':'')+'" onclick="event.stopPropagation();togglePin(\'friends\','+c+')" aria-label="تثبيت" title="'+(pinned?'إلغاء التثبيت':'تثبيت للأعلى')+'">'+ic('pinTop')+'</button>'
      +'<button type="button" class="m-icon-btn" onclick="event.stopPropagation();openChat('+c+')" aria-label="رسالة لـ'+esc(it.name)+'" title="رسالة">'+ic('chat')+'</button>'
      +'<button type="button" class="m-icon-btn success" onclick="event.stopPropagation();quickCall('+c+',false)" aria-label="اتصال بـ'+esc(it.name)+'" title="اتصال">'+ic('phone')+'</button>'
      +'</div></div>';
  }).join('');
}
/* The friends who share their live location with me, on one map (js/friendmap.js, fetched when it opens) */
/* «موقعي على الخريطة» was on on this phone: the place is sent again while the app is open, and every three days it asks (js/friendmap.js) */
function friendMapBoot(){
  if(!me||isGuestMode||lsGet('ourchat.fmalways.'+me.user)!=='1')return;
  if(window.FriendMap){FriendMap.boot();return}
  loadScript([fileUrl('js/friendmap.js')],function(){if(window.FriendMap)FriendMap.boot()});
}
function openFriendMap(){
  if(!me||isGuestMode)return;
  if(window.FriendMap){FriendMap.open();return}
  loadScript([fileUrl('js/friendmap.js')],function(){if(window.FriendMap)FriendMap.open()},function(){toast('تعذّر فتح الخريطة. تأكد من الإنترنت ثم حاول ثانية.','err')});
}
function renderRooms(){
  if(!me||isGuestMode)return;
  if(window.Shapes)Shapes.onRooms();
  var q=($('srchRooms').value||'').trim().toLowerCase();
  var rEl=$('roomsList');
  var allG=myGroups.filter(function(g){return !isCallCode(g.code)});
  $('srchRooms').classList.toggle('hidden',allG.length<5);
  var groups=allG.filter(function(g){return !q||String(g.name).toLowerCase().indexOf(q)>=0});
  if(!groups.length){
    rEl.innerHTML=q?'<div class="list-note">لم نعثر على مجموعة بهذا الاسم.</div>'
      :'<div class="empty-state" style="grid-column:1/-1"><div class="es-ic">'+ic('forum')+'</div><h3>ليس لديك مجموعات حتى الآن</h3>'
      +'<p>أنشئ مجموعة للأهل: تتحدثون معًا في مكان واحد، وتجرون مكالمة جماعية.</p>'
      /* the two tiles above do that already. The other shapes have them at the end of the page */
      +(window.Shapes&&Shapes.current()!=='original'?'<div class="acts"><button type="button" class="m-btn lg" onclick="openCreateGrpModal(\'perm\')">'+ic('plus')+'<span>أنشئ مجموعة</span></button></div>':'')+'</div>';
    return;
  }
  groups.sort(function(a,b){
    var pa=isPinned('groups',a.id)?1:0,pb=isPinned('groups',b.id)?1:0;
    if(pa!==pb)return pb-pa;
    var ma=chatMeta['group_'+a.id],mb=chatMeta['group_'+b.id];
    return (mb?new Date(mb.created_at).getTime():0)-(ma?new Date(ma.created_at).getTime():0);
  });
  rEl.innerHTML=groups.map(function(g){
    var gid=jsq(g.id),unread=unreadByChat['group_'+g.id]||0,pinned=isPinned('groups',g.id);
    var temp=g.is_temp?' <span class="temp-badge">⏳ '+esc(formatRemainingTime(g.expires_at))+'</span>':'';
    var right=g.is_temp
      ?'<button type="button" class="m-btn tonal sm" onclick="copyText('+jsq(getTempGroupUrl(g))+',\'تم نسخ رابط المجموعة ✓\')">'+ic('link','svg-ic-sm')+'<span>نسخ الرابط</span></button>'
      :'<button type="button" class="m-btn tonal sm" onclick="openGrpMembersModal('+gid+')">'+ic('personAdd','svg-ic-sm')+'<span>إضافة شخص</span></button>';
    /* a finger can press anywhere on it. For a screen reader the button is the one below: a button in a button cannot be told apart */
    return '<div class="room-card" role="group" aria-labelledby="rn-'+esc(g.id)+'"><div class="room-top" onclick="openGroup('+gid+')">'
      +'<img src="'+esc(groupAvatar(g))+'" alt="">'
      +'<div style="min-width:0;flex:1"><div class="room-name" id="rn-'+esc(g.id)+'">'+(pinned?'📌 ':'')+esc(g.name)+temp+'</div><div class="room-sub">'+arDigits((g.members||[]).length)+' أشخاص</div></div>'
      +(unread?'<span class="unread-badge">'+unread+'</span>':'')
      +'<button type="button" class="m-icon-btn'+(pinned?' pinned':'')+'" onclick="event.stopPropagation();togglePin(\'groups\','+gid+')" aria-label="تثبيت" aria-pressed="'+pinned+'" title="'+(pinned?'إلغاء التثبيت':'تثبيت للأعلى')+'">'+ic('pinTop','svg-ic-sm')+'</button></div>'
      +'<div class="room-acts"><button type="button" class="m-btn sm" onclick="openGroup('+gid+')">'+ic('chat','svg-ic-sm')+'<span>فتح الدردشة</span></button>'+right+'</div></div>';
  }).join('');
}

/* ---------- Presence ---------- */
/* Online status: someone you know counts as online while their app keeps stamping last_seen
   (every 25 seconds while it is open). Only friends and group mates' rows reach this page. */
var ONLINE_WINDOW_MS=75000;
function recomputeOnline(){
  var now=serverNow(),next={};
  Object.keys(lastSeenByCode).forEach(function(k){
    var t=new Date(lastSeenByCode[k]).getTime();
    if(!isNaN(t)&&Math.abs(now-t)<ONLINE_WINDOW_MS)next[k]=true;
  });
  if(me&&me.code&&!isGuestMode)next[me.code]=true;
  var changed=Object.keys(next).length!==Object.keys(onlineCodes).length||Object.keys(next).some(function(k){return !onlineCodes[k]});
  onlineCodes=next;
  return changed;
}
function formatPresence(code){
  if(isOffline())return {text:'',online:false};     // nobody can tell us now
  if(onlineCodes[code])return {text:'متصل الآن',online:true};
  var iso=lastSeenByCode[code];
  if(!iso)return {text:'غير متصل',online:false};
  var ts=new Date(iso).getTime();
  if(isNaN(ts))return {text:'غير متصل',online:false};
  var diffSec=Math.max(0,Math.floor((serverNow()-ts)/1000));
  if(diffSec<60)return {text:'آخر ظهور قبل قليل',online:false};
  var diffMin=Math.floor(diffSec/60);
  if(diffMin<60){
    if(diffMin===1)return {text:'آخر ظهور قبل دقيقة',online:false};
    if(diffMin===2)return {text:'آخر ظهور قبل دقيقتين',online:false};
    if(diffMin<=10)return {text:'آخر ظهور قبل '+arDigits(diffMin)+' دقائق',online:false};
    return {text:'آخر ظهور قبل '+arDigits(diffMin)+' دقيقة',online:false};
  }
  var diffHr=Math.floor(diffMin/60);
  if(diffHr<=12){
    if(diffHr===1)return {text:'آخر ظهور قبل ساعة',online:false};
    if(diffHr===2)return {text:'آخر ظهور قبل ساعتين',online:false};
    if(diffHr<=10)return {text:'آخر ظهور قبل '+arDigits(diffHr)+' ساعات',online:false};
    return {text:'آخر ظهور قبل '+arDigits(diffHr)+' ساعة',online:false};
  }
  var dd=dayDiff(iso);
  if(dd===1)return {text:'آخر ظهور أمس '+fmtTime(iso),online:false};
  try{return {text:'آخر ظهور '+new Date(ts).toLocaleDateString(uiLocale(),{month:'short',day:'numeric'}),online:false}}
  catch(e){return {text:'غير متصل',online:false}}
}
var serverClockOffset=0,refreshMeTimer=null;
function serverNow(){return Date.now()+serverClockOffset}
async function pingPresence(){
  if(!me||!db||isGuestMode)return;
  try{
    var sent=Date.now();
    var r=await db.from('accounts').update({last_seen:new Date().toISOString()}).eq('user',me.user).select('last_seen').maybeSingle();
    if(r&&r.data&&r.data.last_seen){
      var t=new Date(r.data.last_seen).getTime();
      if(!isNaN(t))serverClockOffset=t-Math.round((sent+Date.now())/2);
    }
  }catch(e){}
}
function refreshMeSoon(){
  if(refreshMeTimer)return;
  refreshMeTimer=setTimeout(async function(){
    refreshMeTimer=null;
    if(!me)return;
    var before=myFriends.length,res=await fetchMyAccount(me.auth_id);
    if(!res||!res.data||!me)return;
    var em=me.email;me=res.data;me.email=em;myFriends=me.friends||[];
    if(myFriends.length===before)return;
    await loadNames();
    var newest=myFriends[myFriends.length-1];
    if(myFriends.length>before&&!(recentSelfAdds[newest]&&Date.now()-recentSelfAdds[newest]<20000)){
      toast((namesByCode[newest]||'شخص جديد')+(askedTook(newest)?' قبل طلبك 🎉':' أضافك عنده 🎉'),'ok',{action:'دردش',onAction:function(){openChat(newest)}});
    }
    loadChatMeta().then(refreshAllViews);
  },800);
}
function setupPresence(){
  if(presenceCh){db.removeChannel(presenceCh);presenceCh=null}
  if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null}
  if(uiStatusTimer){clearInterval(uiStatusTimer);uiStatusTimer=null}
  if(!me||!me.code||isGuestMode)return;
  pingPresence();
  presenceTimer=setInterval(function(){if(document.visibilityState==='visible')pingPresence()},25000);
  recomputeOnline();
  uiStatusTimer=setInterval(function(){
    if(document.visibilityState!=='visible')return;
    recomputeOnline();
    if(currentTab==='chats')renderChatSidebar();else if(currentTab==='friends')renderFriends();else renderRooms();
    updateActiveChatStatus();
    if(selectedProfileCode&&$('friendModal').classList.contains('on')&&typeof refreshFriendStatusOnly==='function')refreshFriendStatusOnly(selectedProfileCode);
  },20000);
}
var lastHiddenAt=0;
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='hidden'){lastHiddenAt=Date.now()}
  if(!me||isGuestMode){if(document.visibilityState==='visible'&&isGuestMode&&activeChat&&lastHiddenAt&&Date.now()-lastHiddenAt>20000)loadMsgs({soft:true});return}
  if(Offline.on()){if(document.visibilityState==='visible')Offline.again();return}
  if(document.visibilityState==='visible'){
    pingPresence();pushOpened();
    if(presenceCh)try{presenceCh.track({code:me.code,user:me.user,avatar:avatarsByCode[me.code]||'',frame:getFrameStyle(me.code),at:new Date().toISOString()})}catch(e){}
    if(lastHiddenAt&&Date.now()-lastHiddenAt>20000)resyncAfterGap();
  }else{
    pingPresence();
    if(presenceCh)try{presenceCh.untrack()}catch(e){}
  }
});

/* ---------- Network ---------- */
function showNetBar(){
  var nb=$('netBar'),off=isOffline();if(!nb||nb.classList.contains('hidden')!==off)return;
  var end=!!activeChat&&fromEnd()<4;
  nb.classList.toggle('hidden',!off);if(end)scrollToBottom(false);     // it takes room from the messages: keep the last one in view
}
function setupNetworkWatch(){
  window.addEventListener('offline',function(){showNetBar();if(me&&!isGuestMode)updateActiveChatStatus()});
  window.addEventListener('online',function(){
    showNetBar();
    if(Offline.on()){Offline.again();return}
    if(!me)return;
    if(!isGuestMode)updateActiveChatStatus();
    toast('عاد الإنترنت ✓','ok');resyncAfterGap();
  });
  showNetBar();
}
async function resyncAfterGap(){
  if(!me||!db)return;
  // A key may have changed on another phone while this one was away.
  if(!isGuestMode&&typeof E2E!=='undefined')await E2E.recheck(true).catch(function(){});
  Unsent.restore();
  retryFailedSends();
  if(activeChat)loadMsgs({soft:true});
  if(isGuestMode)return;
  try{await loadGroups();await loadChatMeta()}catch(e){}
  refreshAllViews();askDoor();
  if(typeof loadStories==='function')loadStories();
  if(typeof pollFriendPosts==='function')pollFriendPosts();
  if(typeof postsAgain==='function')postsAgain();
}

/* ---------- Realtime subscriptions ---------- */
function startSubs(u){
  subs.forEach(function(c){db.removeChannel(c)});subs=[];
  var c1=db.channel('acc_'+u).on('postgres_changes',{event:'UPDATE',schema:'public',table:'accounts',filter:'user=eq.'+u},function(p){
    if(!p.new||!me)return;
    var before=myFriends.length,beforeKey=JSON.stringify(myFriends);
    // The live update carries only the public columns, so read your own full row again.
    var got=('friends' in p.new)?Promise.resolve({data:p.new}):fetchMyAccount(me.auth_id);
    got.then(function(res){
    if(!res||!res.data||!me)return 'skip';
    var em=me.email;
    me=res.data;me.email=em;myFriends=me.friends||[];
    rememberAccount(me);
    if(JSON.stringify(myFriends)===beforeKey){refreshMyAvatarUI();return 'skip'}
    return loadNames();
    }).then(function(st){
    if(!me||st==='skip')return;
      var newest=myFriends[myFriends.length-1];
      if(myFriends.length>before&&!(recentSelfAdds[newest]&&Date.now()-recentSelfAdds[newest]<20000)){
        toast((namesByCode[newest]||'شخص جديد')+(askedTook(newest)?' قبل طلبك 🎉':' أضافك عنده 🎉'),'ok',{action:'دردش',onAction:function(){openChat(newest)}});
      }
      loadChatMeta().then(refreshAllViews);
    });
  }).subscribe();
  var c2=db.channel('acc_all_seen').on('postgres_changes',{event:'UPDATE',schema:'public',table:'accounts'},function(p){
    if(p.new&&p.new.code&&me&&p.new.code!==me.code&&myFriends.indexOf(p.new.code)<0&&!codeByUser[p.new.user]&&!('friends' in p.new))refreshMeSoon();
    if(p.new&&p.new.code&&(myFriends.indexOf(p.new.code)>=0||p.new.code===me.code||codeByUser[p.new.user])){
      rememberAccount(p.new);
      renderChatSidebarSoon();
      if(currentTab==='friends')renderFriends();
      if(activeFCode===p.new.code){
        chatTitle(namesByCode[p.new.code]||'صديق');
        $('chat-av').src=getAvatar(p.new.code);
        applyFrameToEl($('chat-av-wrap'),p.new.code);
        updateActiveChatStatus();
      }
      if(selectedProfileCode===p.new.code&&$('friendModal').classList.contains('on')){
        $('fm-av').src=getAvatar(p.new.code);
        applyFrameToEl($('fm-av-wrap'),p.new.code);
      }
      if(me&&p.new.code===me.code){me.frame_style=p.new.frame_style;refreshMyAvatarUI()}
    }
  }).subscribe();
  var c3=db.channel('grps_all').on('postgres_changes',{event:'*',schema:'public',table:'groups'},function(p){
    if(p.eventType==='DELETE'&&activeIsGroup&&p.old&&sameId(p.old.id,activeGrpId)){if(sameId(p.old.id,deletingGrpId))return;handleTempGroupClosedForAll();return}
    loadGroups().then(function(){
      setupTempRoomsListeners();
      loadNames().then(refreshAllViews);
      if(activeIsGroup)updateActiveChatStatus();
    });
  }).subscribe();
  subs=[c1,c2,c3];
}
var _notifyAt={};
function startGlobalUnreadSub(){
  if(globalMsgSub){db.removeChannel(globalMsgSub);globalMsgSub=null}
  if(!me||isGuestMode)return;
  globalMsgSub=db.channel('global_unread_'+me.user)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages'},function(p){
      var m0=p.new;
      if(!m0||!m0.chat_id||!isMyChatId(m0.chat_id))return;
      Kept.put(m0,true);
      E2E.after('g',m0,onGlobalMsgInsert);
    })
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'messages'},function(p){if(p.old)Kept.gone(p.old.id)})
    .on('broadcast',{event:'call'},function(p){onCallTaken(p.payload)})
    .on('broadcast',{event:'read'},function(p){Reads.hear(p.payload)})
    .on('broadcast',{event:'fask'},function(){askDoor(true)})     // from the database itself: somebody asks to add me
    .on('system',{},function(s){if(newsBegan(s))lookForMissed()})
    .subscribe(function(st){if(st==='SUBSCRIBED')Reads.joined()});
}
/* The live news begins a moment after the messages were asked for, and starts over when the line broke. What came in between would be missed:
   once it has begun, one short question tells whether there is anything newer. */
function newsBegan(s){return !!s&&s.extension==='postgres_changes'&&s.status==='ok'}
function newestOf(rows){return rows.reduce(function(a,r){return isReal(r.id)&&(!a||inTurn(r,a)>0)?r:a},null)}
async function anyNewer(ids,than){
  try{
    var q=db.from('messages').select('id').in('chat_id',ids);if(than)q=q.gt('created_at',than.created_at);
    var r=await q.limit(1);return !!(r.data&&r.data.length);
  }catch(e){return false}
}
async function lookForMissed(){
  var who=me,ids=allMyChatIds();if(!me||isGuestMode||Offline.on()||!ids.length)return;
  if(await anyNewer(ids,newestOf(ids.map(function(c){return chatMeta[c]}).filter(Boolean)))&&me===who)loadChatMeta().then(refreshAllViews);
}
function onGlobalMsgInsert(m){
      if(!me)return;
      if(typeof isClearedRow==='function'&&isClearedRow(m.chat_id,m))return;
      setChatMeta(m.chat_id,m);
      if(m.from_user===me.user||Reads.before(m)){renderChatSidebarSoon();return}
      if(activeChat===m.chat_id&&document.visibilityState==='visible'){markChatAsRead(m.chat_id);renderChatSidebarSoon();return}
      setUnread(m.chat_id,(unreadByChat[m.chat_id]&&m.msg_type!=='clear'?unreadAt[m.chat_id]||[]:[]).concat(Date.parse(m.created_at)));
      updateNavUnreadBadge();
      renderChatSidebarSoon();
      if(currentTab==='rooms')renderRooms();
      notifyIncoming(m);
}
function notifyIncoming(m){
  if(typeof chatMuted==='function'&&chatMuted(m.chat_id))return;
  if(m.chat_id.indexOf('group_')!==0&&typeof isBlockedUser==='function'&&isBlockedUser(m.from_user))return;
  var now=Date.now();
  if(_notifyAt[m.chat_id]&&now-_notifyAt[m.chat_id]<7000)return;
  _notifyAt[m.chat_id]=now;
  var isGrp=m.chat_id.indexOf('group_')===0;
  var g=isGrp?myGroups.find(function(x){return 'group_'+x.id===m.chat_id}):null;
  var who=shownName(m.from_user,g);
  var title=isGrp?(g?g.name:appWords('مجموعة')):who;
  var body=(isGrp?who+': ':'')+previewOf(m,false);
  var open=function(){
    if(isGrp&&g)openGroup(g.id);
    else{var code=codeByUser[m.from_user]||myFriends.find(function(c){return cid(me.code,c)===m.chat_id});if(code)openChat(code)}
  };
  if(document.visibilityState==='visible'){
    playMsgSound();
    /* Names and message words go in noi18n spans so an English screen never changes them */
    var nm=function(x){return '<span class="noi18n">'+esc(x)+'</span>'};
    var short=Object.assign({},m,{text:String(m.text||'').slice(0,80)});
    var html=(isGrp&&!g?esc(title):nm(title))+': '+(isGrp?nm(who)+': ':'')+previewOf(short,false,true);
    toast(title+': '+(isGrp?body:previewOf(m,false)).slice(0,90),'',{icon:'chat',action:'افتح',onAction:open,html:html});
  }else{
    tellOutside(title,body.slice(0,140),'chat-'+m.chat_id,{chat:m.chat_id,local:1});
  }
}
/* A message or a call while the app is behind something else. It goes through the service worker, because phones refuse an alert that a
   page makes by itself. A phone that gets the server's alerts is told by them (one alert, not two); a computer sees the words here.
   data: what sw.js opens when it is tapped. more.always: nobody else will say it. */
function tellOutside(title,body,tag,data,more){
  more=more||{};
  try{
    if(!('Notification' in window)||Notification.permission!=='granted'||!navigator.serviceWorker)return;
    if(!more.always&&isTouch()&&pushEnabled())return;
    navigator.serviceWorker.ready.then(function(r){
      return r.getNotifications({tag:tag}).then(function(l){
        var old=l[0]&&l[0].data||{},now=Date.now();
        return r.showNotification(title,{body:body,tag:tag,renotify:!(now-old.at<10000),icon:'./icons/icon-192.png',badge:'./icons/badge-96.png',
          requireInteraction:!!more.stay,data:Object.assign({at:now,n:1},data||{})});
      });
    }).catch(function(){});
  }catch(e){}
}
/* What other devices of this account still show (push_devices.told on the server). pushOpened: this one was opened, so it took all its alerts down
   (clearTrayNotifs in core.js), and its worker can take one away when it is told to, once it is of this version. tookAlerts: it is awake
   behind something else, and took these down by itself. ringTaken: answered or declined here, so it leaves the ones whose app is closed. */
function pushOpened(){
  if(!pushEnabled())return;
  navigator.serviceWorker.getRegistration().then(function(r){
    var u=String(r&&r.active&&r.active.scriptURL||'');
    return db.rpc('push_opened',{p_clears:u.slice(-APP_BUILD_VER.length)===APP_BUILD_VER});
  }).then(function(){},function(){});
}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('controllerchange',pushOpened);     // the new version of it is at work now
function tookAlerts(tags){if(tags.length&&pushEnabled())db.rpc('push_took',{p_tags:tags}).then(function(){},function(){})}
function ringTaken(tag){if(me&&!isGuestMode)db.rpc('ring_taken',{p_tags:[tag]}).then(function(){},function(){})}
/* It answers whether there was one */
async function untellOutside(tag){
  try{
    var r=await navigator.serviceWorker.getRegistration(),l=r?await r.getNotifications({tag:tag}):[];
    l.forEach(function(n){n.close()});
    return l.length>0;
  }catch(e){return false}
}

/* ---------- Profile & settings ---------- */
function shareCodeUrl(){
  var u=location.origin+location.pathname+'?add='+encodeURIComponent(me?me.code:'');
  var nm=me?String(me.name||me.user||'').trim().slice(0,24):'';
  if(nm)u+='&from='+encodeURIComponent(nm);
  return u;
}
/* One tap from the chat list: the phone's own share sheet, or WhatsApp where there is none */
function inviteFriends(){
  if(!me||isGuestMode)return;
  if(navigator.share)shareMyCode();else shareMyCode('wa');
}
function refreshMyAvatarUI(){
  var code=me?me.code:'';
  var url=getAvatar(code);
  $('top-my-av').src=url;$('mp-av').src=url;
  applyFrameToEl($('top-my-av-btn'),code);
  applyFrameToEl($('mp-av-wrap'),code);
  if(typeof storyDecorate==='function')storyDecorate($('mp-av-wrap'),code,true);
  if(code&&typeof renderMyQrArt==='function'&&$('myProfileModal').classList.contains('on'))renderMyQrArt();
  if(typeof window.renderStoreShop==='function')window.renderStoreShop();
}
async function saveMyFrame(style,silent){
  if(!me||isGuestMode)return false;
  style=normalizeFrameStyle(style);
  var prev=getFrameStyle(me.code);
  me.frame_style=style;
  framesByCode[me.code]=style;
  refreshMyAvatarUI();
  try{
    var r=await db.from('accounts').update({frame_style:style}).eq('user',me.user);
    if(r.error){
      me.frame_style=prev;framesByCode[me.code]=prev;refreshMyAvatarUI();
      toast('تعذر حفظ الإطار. تأكد من عمود frame_style في جدول accounts.','err');
      return false;
    }
    if(presenceCh)try{presenceCh.track({code:me.code,user:me.user,avatar:avatarsByCode[me.code]||'',frame:style,at:new Date().toISOString()})}catch(e){}
    if(!silent)toast(style==='none'?'تمت إزالة الإطار ✓':'تم تفعيل إطار صورتك ✓','ok');
    return true;
  }catch(e){
    me.frame_style=prev;framesByCode[me.code]=prev;refreshMyAvatarUI();
    toast('تعذر الاتصال بالإنترنت، حاول مرة أخرى.','err');
    return false;
  }
}
/* تبويبات «حسابي»: الشكل، كودي، الخيارات، الحساب */
var MP_TABS=['look','code','settings','security','account'];
function mpTab(name,keepScroll){
  var box=$('myProfileModal');if(!box)return;
  var lookTab=box.querySelector('.mp-tab[data-tab="look"]');
  if(lookTab)lookTab.classList.toggle('hidden',!me||isGuestMode);
  if(MP_TABS.indexOf(name)<0||(name==='look'&&(!me||isGuestMode)))name=(me&&!isGuestMode)?'look':'code';
  box.querySelectorAll('.mp-tab').forEach(function(b){var on=b.getAttribute('data-tab')===name;b.classList.toggle('active',on);b.setAttribute('aria-selected',on?'true':'false')});
  box.querySelectorAll('.mp-pane').forEach(function(p){p.classList.toggle('hidden',p.getAttribute('data-pane')!==name)});
  lsSet('mp_tab',name);
  if(name==='code'&&typeof renderMyQrArt==='function')renderMyQrArt();
  if(name==='security'&&typeof openSecurityTab==='function')openSecurityTab();
  if(!keepScroll){
    /* The tabs stay in sight while the page moves under them, so where they are says nothing. The part that opens begins right below them */
    var card=box.querySelector('.modal-card'),tabs=box.querySelector('.mp-tabs'),pane=box.querySelector('.mp-pane:not(.hidden)');
    var under=card&&tabs&&pane?tabs.getBoundingClientRect().bottom-pane.getBoundingClientRect().top:0;
    if(under>0)card.scrollTop-=under;
  }
}
function toggleMyProfile(show,tab){
  if(show){
    mpTab(tab||lsGet('mp_tab')||'look',true);
    refreshMyAvatarUI();
    $('mp-name').textContent=me?(me.name||me.user):'';
    $('mycode').textContent=me?me.code:'';
    applyFontScale(lsGet('ui_fs')||'n',true);
    renderSoundSettings();
    applyAppLanguage(getAppLang(), true);
    updatePushBtnUI();
    loadMyGameWins();
    if(typeof refreshBackupUI==='function')refreshBackupUI();
    if(typeof renderE2ESettings==='function')renderE2ESettings();
    if(typeof renderBlockedList==='function'){renderBlockedList();loadBlocks()}
    Addons.emit('profile');
    if(typeof renderSecurity==='function')renderSecurity();
    var ib=$('installBtn');if(ib)ib.classList.remove('hidden');
    showModal('myProfileModal');
    if(typeof renderMyQrArt==='function')renderMyQrArt();
  }else hideModal('myProfileModal');
}
/* ===== إنجازات الألعاب (عدد الفوز على الأصحاب) ===== */
var myGameWinsCache=null;
var GAME_WIN_INFO={xo:['❌','إكس أو'],uno:['🃏','أونو'],snakes:['🐍','السلم والثعبان'],chess:['♟️','الشطرنج'],blockblast:['🧱','بلوك بلاست'],memory:['🧠','الذاكرة'],numtrack:['🔢','تتبّع الأرقام'],sudoku:['🧩','سودوكو']};
/* A game calls this when a round ends (games.js): {game, result: win | loss | draw | record, vs: friend | bot | solo,
   opponent: the friend's code, level: easy | medium | hard, score}. Posting it on your page is in js/gameposts.js,
   asked for the first time that it is needed */
function needGamePosts(ok){if(window.GamePosts){ok();return}loadScript([fileUrl('js/gameposts.js')],function(){if(window.GamePosts)ok()},function(){})}
function gameResultDone(r){
  if(!r||r.result==='draw'||!me||isGuestMode)return;
  needGamePosts(function(){GamePosts.onResult(r)});
}
async function fetchGameWins(code){
  if(!code||isGuestMode||typeof db==='undefined'||!db)return null;
  try{var r=await db.rpc('get_game_wins',{p_code:code});if(r.error)return null;return r.data||[]}catch(e){return null}
}
function gameWinsHTML(rows,isMe){
  var list=(rows||[]).filter(function(x){return x&&x.game&&GAME_WIN_INFO[x.game]&&x.wins>0});
  list.sort(function(a,b){return b.wins-a.wins});
  if(!list.length){
    return isMe?'<div class="gw-empty">ليس لديك فوز حتى الآن. العب مع أصحابك وسيظهر فوزك هنا 🎮</div>':'';
  }
  var total=list.reduce(function(n,x){return n+x.wins},0);
  var times=total===1?'مرة واحدة':(total===2?'مرتين':esc(arDigits(total))+' مرات');
  return '<div class="gw-total">🏆 '+(isMe?'فزت '+times+' على أصحابك':'مجموع الفوز في الألعاب: '+esc(arDigits(total)))+'</div>'
    +'<div class="gw-chips">'+list.map(function(x){var g=GAME_WIN_INFO[x.game];
      return '<span class="gw-chip"><span class="gw-ic">'+g[0]+'</span>'+esc(g[1])+' <b>'+esc(arDigits(x.wins))+'</b></span>'}).join('')+'</div>';
}
async function loadMyGameWins(){
  var box=$('mp-wins'),tg=$('winsToggle'),sec=$('mp-wins-sec');
  if(!box||!sec)return;
  if(!me||isGuestMode){sec.classList.add('hidden');return}
  sec.classList.remove('hidden');
  needGamePosts(function(){GamePosts.openSettings()});
  if(myGameWinsCache){box.innerHTML=gameWinsHTML(myGameWinsCache,true)}
  var rows=await fetchGameWins(me.code);
  if(!rows){if(!myGameWinsCache)sec.classList.add('hidden');return}
  myGameWinsCache=rows;
  box.innerHTML=gameWinsHTML(rows,true);
  if(tg){var sh=rows.length?rows[0].shown!==false:true;tg.checked=sh}
}
async function setShowGameWins(show){
  var tg=$('winsToggle');
  try{
    var r=await db.rpc('set_show_game_wins',{p_show:!!show});
    if(r.error)throw r.error;
    if(myGameWinsCache)myGameWinsCache.forEach(function(x){x.shown=!!show});
    toast(show?'أصبحت إنجازاتك تظهر لأصحابك 🏆':'أصبحت إنجازاتك مخفية عن أصحابك','ok');
  }catch(e){
    if(tg)tg.checked=!show;
    toast('لم أستطع حفظ الإعداد، حاول مرة أخرى','err');
  }
}
async function loadFriendGameWins(code){
  var box=$('fm-wins');if(!box)return;
  box.innerHTML='';box.classList.add('hidden');
  if(typeof syncProfileHighlights==='function')syncProfileHighlights();
  var rows=await fetchGameWins(code);
  if(!rows||selectedProfileCode!==code)return;
  var list=(rows||[]).filter(function(x){return x&&x.game&&GAME_WIN_INFO[x.game]&&x.wins>0});
  list.sort(function(a,b){return b.wins-a.wins});
  if(!list.length){
    if(typeof syncProfileHighlights==='function')syncProfileHighlights();
    return;
  }
  var total=list.reduce(function(n,x){return n+x.wins},0);
  var top3=list.slice(0,3);
  box.innerHTML='<div class="pp-w-ttl">'+ic('trophy','svg-ic-xs')+'<span>الفوز في الألعاب</span><span class="pp-dot">·</span><b>'+esc(arDigits(total))+'</b></div>'
    +'<div class="pp-w-chips">'+top3.map(function(x){return '<span class="pp-w-chip">'+esc(GAME_WIN_INFO[x.game][1])+' <b>'+esc(arDigits(x.wins))+'</b></span>'}).join('')+'</div>';
  box.classList.remove('hidden');
  if(typeof syncProfileHighlights==='function')syncProfileHighlights();
}
function openHelp(){renderAppUpdated();showModal('helpModal')}
function shareMyCode(mode,to){
  if(!me)return;
  var url=shareCodeUrl();
  var txt=appWords('تعال دردش معي في Our chat 👋\nافتح الرابط وسجّل، وسنكون متصلين مباشرة:\n'+url+'\n(كودي: '+me.code+')');
  lsSet('did_share_'+me.user,'1');
  if(mode==='wa')openWhatsApp(txt,to);else shareText('Our chat',txt);
}
async function uploadMyAvatar(input){
  if(!input.files||!input.files[0]||!me)return;
  var file=input.files[0];input.value='';
  if(!/^image\//.test(file.type)){toast('اختر صورة إذا سمحت.','err');return}
  var m=$('m-av');m.className='msg';m.textContent='';
  var stop=toast('جاري رفع صورتك…','',{icon:'camera',ms:20000});
  try{
    file=await readFileNow(file,true);
    if(!file){stop();unreadableToast();return}
    var up=await compressImage(file,512,0.86,false,true);
    if(!up){stop();toast('لا نستطيع فتح هذه الصورة. جرّب صورة أخرى.','err');return}
    var ext=(up.type==='image/jpeg')?'jpg':((file.name.split('.').pop()||'png').toLowerCase());
    var path='avatars/'+me.code+'_'+Date.now()+'.'+ext;
    var res=await db.storage.from('chat-media').upload(path,up,{cacheControl:'3600',upsert:true,contentType:up.type||undefined});
    stop();
    if(res.error){toast('لم تُرفع الصورة. جرّب صورة أخرى أو تأكد من الإنترنت.','err');return}
    var url=db.storage.from('chat-media').getPublicUrl(path).data.publicUrl;
    avatarsByCode[me.code]=url;me.avatar_url=url;
    try{await db.from('accounts').update({avatar_url:url}).eq('user',me.user)}catch(e){}
    refreshMyAvatarUI();
    if(presenceCh)try{presenceCh.track({code:me.code,user:me.user,avatar:url,frame:getFrameStyle(me.code),at:new Date().toISOString()})}catch(e){}
    toast('تم تغيير صورتك ✓','ok');
    renderChatSidebar();
  }catch(e){stop();toast('لم تُرفع الصورة، حاول مرة أخرى.','err')}
}
async function saveName(btn){
  var v=$('i-name').value.trim(),m=$('m-name');
  m.className='msg';m.textContent='';
  if(!v){m.textContent='اكتب اسمك أولًا.';return}
  setBusy(btn,true,'');
  try{
    var r=await db.from('accounts').update({name:v}).eq('user',me.user);
    if(r.error){m.textContent='لم يتم حفظ الاسم، حاول مرة أخرى.';return}
    me.name=v;rememberAccount(me);
    $('mp-name').textContent=v;
    toast('تم حفظ اسمك ✓','ok');
  }finally{setBusy(btn,false)}
}
async function saveEmail(btn){
  var v=$('i-email').value.trim().toLowerCase(),m=$('m-email');
  m.className='msg';m.textContent='';
  if(!/^\S+@\S+\.\S+$/.test(v)){m.textContent='اكتب إيميل صحيح (مثال: name@gmail.com).';return}
  setBusy(btn,true,'');
  try{
    var upd=await db.from('account_private').update({email:v}).eq('auth_id',me.auth_id);
    if(upd.error){m.textContent='لم يتم حفظ الإيميل، حاول مرة أخرى.';return}
    me.email=v;toast('تم حفظ الإيميل ✓','ok');
  }finally{setBusy(btn,false)}
}
async function savePw(btn){
  var v=$('i-pw').value,m=$('m-pw');
  m.className='msg';m.textContent='';
  if(normDigits(v).length<8){m.textContent='كلمة المرور قصيرة، لازم ٨ أحرف أو أرقام على الأقل.';return}
  setBusy(btn,true,'');
  try{
    var r=await db.auth.updateUser({password:normDigits(v)});
    if(r.error){m.textContent='لم تتغير كلمة المرور، حاول مرة أخرى.';return}
    $('i-pw').value='';toast('تم تغيير كلمة المرور ✓','ok');
  }finally{setBusy(btn,false)}
}

/* ---------- Notifications (push) & install ---------- */
function updatePushBtnUI(){
  var btn=$('pushBtn');if(!btn||btn.dataset.busy==='1')return;
  var set=function(text,cls,disabled){btn.innerHTML=ic('bell','svg-ic-sm')+'<span>'+text+'</span>';btn.className='m-btn full '+cls;btn.disabled=!!disabled};
  if(isIOS()&&!isStandalone()){set('ثبّت التطبيق لكي يرن هاتفك','tonal');return}
  if(!pushSupported()){set('التنبيهات لا تعمل في هذا المتصفح','tonal',true);return}
  if(pushEnabled()){set('التنبيهات تعمل ✓ اضغط لتجربتها','tonal');return}
  var perm='default';try{perm=Notification.permission}catch(e){}
  if(perm==='denied'){set('التنبيهات مغلقة، اضغط لتعرف كيف تفتحها','danger-soft');return}
  set('شغّل التنبيهات ورنين المكالمات','success');
}
function urlBase64ToUint8Array(base64String){
  var padding='='.repeat((4-base64String.length%4)%4);
  var base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
  var rawData=window.atob(base64),outputArray=new Uint8Array(rawData.length);
  for(var i=0;i<rawData.length;++i)outputArray[i]=rawData.charCodeAt(i);
  return outputArray;
}
// True when an existing push subscription was made with this server key.
function vapidKeyMatches(sub,key){
  try{
    var cur=sub&&sub.options&&sub.options.applicationServerKey;
    if(!cur)return false;
    var a=new Uint8Array(cur),b=urlBase64ToUint8Array(key);
    if(a.length!==b.length)return false;
    for(var i=0;i<a.length;i++)if(a[i]!==b[i])return false;
    return true;
  }catch(e){return false}
}
// Gives this device's address for alerts to the server, with the chats muted on it. The server answers with its own public key:
// if it is not the one this address was made with, nothing would arrive, so the address is made again with the right one.
async function registerPush(){
  var user=me.user,flag=pushFlagKey(),key=lsGet('push_key')||VAPID_PUBLIC_KEY,sub,r;
  var reg=await Promise.race([navigator.serviceWorker.ready,new Promise(function(_,rej){setTimeout(function(){rej(new Error('sw-timeout'))},9000)})]);
  for(var i=0;i<2;i++){
    sub=await reg.pushManager.getSubscription();
    if(sub&&!vapidKeyMatches(sub,key)){try{await sub.unsubscribe()}catch(e){}sub=null}
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(key)});
    if(!me||me.user!==user)throw new Error('signed-out');
    r=await db.rpc('push_on',{p_sub:sub.toJSON(),p_key:key,p_mutes:typeof getMutes==='function'?getMutes():{}});
    if(r.error)throw r.error;
    if(!r.data||r.data===key){lsSet(flag,'1');return sub}
    key=r.data;lsSet('push_key',key);
  }
  throw new Error('key');
}
// On every start, silently, once permission was given.
async function ensurePushSub(){
  if(!me||isGuestMode||!pushSupported())return;
  var flag=pushFlagKey(),was=pushEnabled();
  try{
    if(Notification.permission!=='granted'){lsDel(flag);return}
    await registerPush();pushOpened();
  }catch(e){if(navigator.onLine!==false&&!/Failed to fetch|NetworkError|Load failed|sw-timeout/i.test(String(e&&e.message||e)))lsDel(flag)}
  if(me&&pushEnabled()!==was){updatePushBtnUI();renderChatSidebar()}
}
var pushMutesTimer=null;
function pushMutesSoon(){clearTimeout(pushMutesTimer);pushMutesTimer=setTimeout(function(){if(me&&pushEnabled())ensurePushSub()},1500)}
// Signing out: this phone must not go on telling about the account.
async function dropPush(){
  var flag=pushFlagKey(),had=lsGet(flag)==='1';lsDel(flag);
  if(!had||!pushSupported())return;
  var off=(async function(){
    try{await db.rpc('push_off')}catch(e){}
    try{var reg=await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch(e){}
  })();
  await Promise.race([off,new Promise(function(ok){setTimeout(ok,2500)})]);
}
async function enablePush(){
  var m=$('m-push');if(m){m.className='msg';m.textContent=''}
  if(isIOS()&&!isStandalone()){showIosInstallHelp('في الآيفون، تعمل التنبيهات ورنين المكالمات فقط بعد أن تثبّت التطبيق على الشاشة الرئيسية.');return}
  if(!pushSupported()){uiAlert('التنبيهات لا تعمل هنا','هذا المتصفح لا يدعم التنبيهات. جرّب Chrome أو Safari الحديث.','bell');return}
  var perm='default';try{perm=Notification.permission}catch(e){}
  if(perm==='denied'){showPermissionHelp('notif');return}
  var btn=$('pushBtn');setBusy(btn,true,'لحظة…');
  try{
    var res=await Notification.requestPermission();
    if(res!=='granted'){if(m)m.textContent='يجب أن تضغط (سماح) لكي يرن هاتفك.';toast('لم تعمل التنبيهات. يجب أن تضغط (سماح).','err');return}
    var sub=await registerPush();
    // The server sends one alert to this device, so it is really seen to work
    var t=await db.functions.invoke('notify',{body:{kind:'test',target_codes:[me.code],endpoint:sub.endpoint}}).catch(function(){return null});
    if(t&&t.data&&t.data.ok)toast('تم! الآن سيرن هاتفك عندما يتصل بك أحد ✓','ok');
    else toast('شغّلنا التنبيهات، لكن تنبيه التجربة لم يخرج. حاول مرة أخرى بعد قليل.','err');
  }catch(e){
    if(m)m.textContent='تعذر تشغيل التنبيهات الآن. حدّث الصفحة وحاول مرة أخرى.';
    toast('تعذر تشغيل التنبيهات الآن.','err');
  }finally{
    setBusy(btn,false);updatePushBtnUI();renderChatSidebar();
  }
}
if(window.__bip)deferredInstall=window.__bip;
window._onBipReady=function(e){
  deferredInstall=e;
  var b=$('installBtn');if(b)b.classList.remove('hidden');
};
window.addEventListener('appinstalled',function(){
  deferredInstall=null;window.__bip=null;
  toast('تم تثبيت Our chat على شاشتك الرئيسية ✓','ok');
});
async function doInstall(){
  var ev=deferredInstall||window.__bip;
  if(ev){
    deferredInstall=null;window.__bip=null;
    try{
      await ev.prompt();
      var choice=await ev.userChoice;
      if(choice&&choice.outcome==='accepted'){
        toast('جارٍ تثبيت Our chat على جهازك…','ok');
      }
    }catch(e){}
    return;
  }
  if(isStandalone()){
    toast('التطبيق مثبت بالفعل ومفتوح الآن على جهازك ✓','ok');
    return;
  }
  if(navigator.getInstalledRelatedApps){
    try{
      var rel=await navigator.getInstalledRelatedApps();
      if(rel&&rel.length){toast('التطبيق مثبت بالفعل على جهازك ✓','ok');return}
    }catch(e){}
  }
  toast('نافذة التثبيت التلقائية من Chrome غير متاحة حالياً (إما أن التطبيق مثبت مسبقاً على جهازك أو أن المتصفح لا يدعم التثبيت المباشر).','err',{ms:5000});
}


/* ---------- Logout ---------- */
async function doLogout(){
  // An add-on says so when something it keeps on this phone goes too
  var more=Object.values(Addons.state().on).map(function(m){return (m.say||{}).leave?' '+appWords(m.say.leave):''}).join('');
  var ok=await uiConfirm('تسجيل الخروج؟',appWords(isOffline()?'لا يوجد إنترنت الآن. إذا خرجت فلن تستطيع الدخول حتى يعود، وستُحذف رسائلك التي لم تُرسل.':Unsent.count()||draftKeys(true).length?'لديك رسائل لم تُرسل بعد، وستُحذف إذا خرجت الآن.':'ستحتاج اسمك وكلمة المرور لكي تدخل مرة أخرى.')+more,'اخرج',true,'logout');
  if(!ok)return;
  await signOutNow(false);
}
async function doDeleteAccount(btn){
  if(!me||isGuestMode)return;
  var user=me.user;
  var ok=await uiDialog({
    title:'تحذف حسابك نهائياً؟',
    html:'<p style="margin:0 0 6px">سيُحذف حسابك ورسائلك وصورك، وستُزال من عند أصحابك ومن مجموعاتك. لن نستطيع استرجاعه بعد ذلك.</p>'
      +'<label for="i-delconf" style="text-align:var(--start)">للتأكيد اكتب اسمك: <b dir="auto">'+esc(user)+'</b></label>'
      +'<input id="i-delconf" autocomplete="off" autocapitalize="off" spellcheck="false" dir="auto">',
    okText:'احذف حسابي',cancelText:'لا، رجوع',danger:true,icon:'trash'
  });
  var typed=(($('i-delconf')||{}).value||'').trim().replace(/\s+/g,' ');
  if(!ok)return;
  if(typed.toLowerCase()!==String(user).toLowerCase()){uiAlert('الاسم لا يطابق','لم يُحذف شيء. اكتب اسمك كما هو بالضبط وحاول مرة أخرى.');return}
  if(btn)btn.disabled=true;
  var stop=toast('جاري حذف حسابك…','',{icon:'trash',ms:30000});
  var r=await accountFn('delete_account',{confirm:typed});
  try{stop()}catch(e){}
  if(btn)btn.disabled=false;
  if(!r||!r.ok){
    var er=r&&r.error,why=er==='no_session'?'انتهت جلستك. اخرج وادخل من جديد، ثم حاول.':er==='tfa_required'?'هذا الجهاز لم يُدخل كلمة المرور الإضافية بعد. اخرج وادخل من جديد بها، ثم حاول.':'حدث خطأ ولم يُحذف الحساب. حاول مرة أخرى بعد قليل.';
    uiAlert('لم يُحذف الحساب',why);return;
  }
  lsDel('sec_reminders_'+user);
  await signOutNow(true);
  toast('حُذف حسابك. شكرًا لأنك جربت Our chat.','ok');
}
async function signOutNow(deleted,localOnly){
  if(!deleted)pingPresence();
  toggleMyProfile(false);hideModal('sharedModal');hideModal('friendModal');
  if(typeof resetPostsState==='function')resetPostsState();
  if(inRoomCall)leaveRoomCall(true);
  if(inCall)endCall();
  if(activeChat)closeChat();
  lsDel('fu');
  await dropPush();
  if(typeof appLockClear==='function')appLockClear();
  if(typeof E2E!=='undefined')E2E.reset();
  Addons.logout();showStrip();
  if(window.Shapes)Shapes.stop();lsDel('ourchat_shape_cur');document.documentElement.removeAttribute('data-shape');
  if(typeof clearWallpaper==='function')clearWallpaper();if(window.Ambient)Ambient.stop();lsDel('ourchat_fx');lsDel('ourchat_fx_where');lsDel('ourchat_prayer');lsDel('ourchat_addon_prayer');lsDel('ourchat_look_cur');document.documentElement.removeAttribute('data-look');document.documentElement.removeAttribute('data-app-theme');
  await Offline.signOut(localOnly?'local':'');
  subs.forEach(function(c){db.removeChannel(c)});subs=[];
  Object.keys(tempRoomChannels).forEach(function(k){db.removeChannel(tempRoomChannels[k])});tempRoomChannels={};
  if(tempExpiryTimer){clearInterval(tempExpiryTimer);tempExpiryTimer=null}
  if(msgSub){db.removeChannel(msgSub);msgSub=null}
  if(globalMsgSub){db.removeChannel(globalMsgSub);globalMsgSub=null}
  if(presenceCh){db.removeChannel(presenceCh);presenceCh=null}
  if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null}
  if(uiStatusTimer){clearInterval(uiStatusTimer);uiStatusTimer=null}
  cleanGlobalCallCh();cleanPeerCallCh();
  if(me)Unsent.clear(me.user);
  draftKeys().forEach(function(k){lsDel(k)});
  me=null;myFriends=[];myGroups=[];namesByCode={};namesByUser={};realNamesByCode={};realNamesByUser={};nicknamesByCode={};friendEmojisByCode={};framesByCode={};userByCode={};codeByUser={};lastSeenByCode={};onlineCodes={};deletedCodes={};if(typeof stopLiveShareQuiet==='function')stopLiveShareQuiet();if(typeof clearLiveStore==='function')clearLiveStore();applyFrameToEl($('top-my-av-btn'),null);
  chatMeta={};unreadByChat={};unreadAt={};Reads.reset();updateNavUnreadBadge();
  pendingPayloads={};   // what this person had not sent is never sent by the next one
  $('tgChatList').innerHTML='';
  showAuth();
}
