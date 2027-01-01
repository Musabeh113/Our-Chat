/* =========================================================
   Chat: open/close, messages, sending, voice, images, typing
   ========================================================= */
var PAGE=250,msgRows={},lastRow=null,oldestLoadedTs=null,hasOlderMsgs=false,newBelowCount=0,loadSeq=0;
var pendingPayloads={},typingUsers={},typingTimer=null,lastTypingSent=0,draftTimer=null,lpFired=false,recentSelfAdds={};

function cssEsc(s){s=String(s);return (window.CSS&&CSS.escape)?CSS.escape(s):s.replace(/["\\]/g,'\\$&')}
function msgEl(id){return document.querySelector('#msgs [data-id="'+cssEsc(id)+'"]')}
function isOwner(){var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});return !!(g&&me&&g.owner===me.user)}

/* ---------- Drafts ---------- */
function draftKey(c){return 'draft_'+(me?me.user:'')+'_'+c}
function saveDraft(){
  if(!activeChat||isGuestMode||!me)return;
  var v=$('i-msg').value;
  if(v.trim())lsSet(draftKey(activeChat),v);else lsDel(draftKey(activeChat));
}
function scheduleDraftSave(){clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,600)}
function restoreDraft(){
  var v=(activeChat&&!isGuestMode&&me)?(lsGet(draftKey(activeChat))||''):'';
  $('i-msg').value=v;autoGrowComposer();updateMainAct();
  if(window.Shapes)Shapes.onChat();
}
function clearDraft(){if(activeChat&&me)lsDel(draftKey(activeChat))}
// The words written and not sent, in every chat. They leave this phone when their writer signs out (signOutNow in app.js).
function draftKeys(mine){try{var p=mine?draftKey(''):'draft_';return Object.keys(localStorage).filter(function(k){return k.indexOf(p)===0})}catch(e){return []}}

/* ---------- Composer ---------- */
function setupComposer(){
  var ta=$('i-msg');if(!ta)return;
  ta.addEventListener('input',function(){
    autoGrowComposer();updateMainAct();scheduleDraftSave();
    if(ta.value.trim())sendTyping('text');
  });
  ta.addEventListener('keydown',function(e){
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();send()}
  });
  ta.addEventListener('paste',function(e){
    var files=(e.clipboardData&&e.clipboardData.files)||[];
    var imgs=Array.prototype.filter.call(files,function(f){return /^image\//.test(f.type)});
    if(!imgs.length)return;
    e.preventDefault();
    if(typeof pasteAsk==='function')pasteAsk(imgs.slice(0,6));     // a picture that was pasted is seen before it goes
    else imgs.slice(0,6).forEach(function(f){sendOneFile(f)});
  });
  var sc=$('msgsScroll'),raf=0;
  [['touchstart',true],['touchend',false],['touchcancel',false]].forEach(function(e){sc.addEventListener(e[0],function(){readerHolds=e[1]},{passive:true})});
  sc.addEventListener('scroll',function(){
    var own=Math.abs(sc.scrollTop-ownTop)<=1;     // we moved it (drawMsgs), not the reader
    if(!own){movedAt=Date.now();didMove();daysMove()}
    if(raf)return;
    raf=requestAnimationFrame(function(){raf=0;updateJumpBtn();daysOver();var cm=$('ctxMenu');if(!own&&!cm.classList.contains('hidden'))cm.classList.add('hidden')});
  },{passive:true});
  setupLongPress();setupDoubleTapReact();
  updateMainAct();
}
function autoGrowComposer(){var ta=$('i-msg');if(!ta)return;ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight+2,140)+'px'}
function updateMainAct(){
  var has=!!$('i-msg').value.trim();
  var b=$('mainActBtn'),icn=$('voiceBtn'),lbl=$('mainActLbl');
  if(b.dataset.mode!==(has?'send':'mic')){
    b.dataset.mode=has?'send':'mic';
    icn.innerHTML=has?ic('send','svg-ic flip-x'):ic('mic');
    lbl.textContent=has?'إرسال':'صوت';
    b.setAttribute('aria-label',has?'إرسال الرسالة':'تسجيل رسالة صوتية');
  }
  if(window.Shapes)Shapes.onType(has);
}
function onMainAct(){if($('i-msg').value.trim())send();else if(!(window.Shapes&&Shapes.onMain()))startVoice()}
function focusComposerIfDesktop(){if(!isTouch())setTimeout(function(){try{$('i-msg').focus({preventScroll:true})}catch(e){}},80)}

/* ---------- First-time hint ---------- */
function showChatFirstHintIfNeeded(){$('chatFirstHintBar').classList.toggle('hidden',!!lsGet('chat_hint_seen'))}
function dismissChatFirstHint(){lsSet('chat_hint_seen','1');$('chatFirstHintBar').classList.add('hidden')}

/* ---------- Open / close ---------- */
function leaveCurrentChatState(){
  if(window.Find)Find.close();
  saveDraft();
  cancelVoiceIfRecording();
  vpStop();
  hideEmoji();
  $('ctxMenu').classList.add('hidden');
  if(typeof voClearArmed==='function')voClearArmed();
  if(typeof voClose==='function')voClose();
  typingUsers={};clearTimeout(typingTimer);
  newBelowCount=0;$('jumpBtn').classList.add('hidden');above=[];shownChat=null;
  if(msgSub){db.removeChannel(msgSub);msgSub=null}
  clearStoryReply();
  if(typeof clearReply==='function')clearReply();
  pinnedMsgId=null;var _pb=$('pinnedBar');if(_pb)_pb.classList.add('hidden');
  if(typeof cancelEdit==='function')cancelEdit();
  if(typeof closeAttachMenu==='function')closeAttachMenu();
  if(typeof stopLiveViewer==='function')stopLiveViewer();
}
/* Replying to a friend's story: a small picture of the story sits above the box until you send */
var pendingStoryReply=null;
function setStoryReply(code,url){
  if(!code||!url||!activeChat||!me||activeChat!==cid(me.code,code))return;
  pendingStoryReply={code:code,url:url};
  var img=$('srImg');img.onerror=function(){img.onerror=null;img.removeAttribute('src')};img.src=url;
  $('srName').textContent='رد على حالة '+(namesByCode[code]||'صديقك');
  $('storyReplyBar').classList.remove('hidden');
  setTimeout(function(){try{$('i-msg').focus()}catch(e){}},80);
}
function clearStoryReply(){
  pendingStoryReply=null;
  var b=$('storyReplyBar');if(b)b.classList.add('hidden');
}
function showChatPane(){
  if(!isGuestMode)switchTab('chats');
  else{$('roomsView').classList.add('hidden');$('friendsView').classList.add('hidden');$('chatsHubView').classList.remove('hidden')}
  $('chatsHubView').classList.add('has-active');
  $('tgEmptyState').classList.add('hidden');
  $('activeChatBox').classList.remove('hidden');
  $('app').classList.add('in-chat');
  if(!isGuestMode)pushLayer('chat');
}
function resetChatHeaderToNormal(){
  activeIsAssistant=false;
  showGrpStage(false);
  $('grpJoinCallBtn').classList.add('hidden');
  $('grpLeaveCallBtn').classList.add('hidden');
  $('grpEndAdminBtn').classList.add('hidden');
  $('activeChatBox').classList.remove('call-room');
  $('attachBtn').classList.remove('hidden');
  $('mainActBtn').classList.remove('hidden');
  $('i-msg').placeholder='اكتب رسالتك…';
  applyFrameToEl($('chat-av-wrap'),null);
  if(typeof hideTimerUi==='function')hideTimerUi();
  if(typeof resetBlockUi==='function')resetBlockUi();
  if(typeof window.onChatHeaderReset==='function')window.onChatHeaderReset();
  groupChanged();
  updateMiniCallBar();
}
async function openChat(code){
  if(isGuestMode||!me||!code)return;
  leaveFriendPage();
  var newId=cid(me.code,code);
  if(activeChat===newId&&!$('activeChatBox').classList.contains('hidden')){switchTab('chats');return}
  await cleanupLeftCallRoomIfAny();
  leaveCurrentChatState();
  activeChat=newId;activeIsGroup=false;activeGrpId=null;activeFCode=code;
  resetChatHeaderToNormal();
  showChatPane();
  $('tempBannerBar').classList.add('hidden');
  showChatFirstHintIfNeeded();
  var av=$('chat-av');av.classList.remove('hidden','sq');av.src=getAvatar(code);
  av.onerror=function(){av.onerror=null;av.src=letterAvatar(namesByCode[code]||'؟',code,false)};
  applyFrameToEl($('chat-av-wrap'),code);
  $('chat-title').classList.remove('hidden');
  chatTitle(namesByCode[code]||'صديق');
  $('grpAddBtn').classList.add('hidden');$('grpLinkBtn').classList.add('hidden');
  $('callAudioBtn').classList.remove('hidden');$('callVideoBtn').classList.remove('hidden');
  updateActiveChatStatus();
  renderChatSidebar();
  restoreDraft();
  loadMsgs();
  listenMsgs();
  if(typeof refreshPinnedBar==='function')refreshPinnedBar(activeChat);
  if(typeof onChatOpenedTimer==='function')onChatOpenedTimer();
  if(typeof onChatOpenedSafety==='function')onChatOpenedSafety();
  if(typeof renderE2EChatUi==='function'){renderE2EChatUi();E2E.recheck()}
  focusComposerIfDesktop();
  try{
    var r=await db.from('accounts').select(ACC_COLS).eq('code',code).maybeSingle();
    if(r.data&&activeFCode===code){
      rememberAccount(r.data);
      av.src=getAvatar(code);
      applyFrameToEl($('chat-av-wrap'),code);
      chatTitle(namesByCode[code]||'صديق');
      updateActiveChatStatus();
    }
  }catch(e){}
}
// What stands on top of the chat: somebody's name, or (ours) words of the app, which are translated.
function chatTitle(s,ours){
  var h=$('chat-title');h.classList.toggle('app-word',!!ours);
  setWords(h,s);if(ours)h.removeAttribute('dir');
}
function openGroup(id){
  if(!me&&!isGuestMode)return;
  leaveFriendPage();
  var g=myGroups.find(function(x){return sameId(x.id,id)});
  var chatId='group_'+id;
  if(activeChat===chatId&&!$('activeChatBox').classList.contains('hidden')){if(!isGuestMode)switchTab('chats');return}
  leaveCurrentChatState();
  activeChat=chatId;activeIsGroup=true;activeGrpId=g?g.id:id;activeFCode=null;
  resetChatHeaderToNormal();
  if(typeof renderE2EChatUi==='function')renderE2EChatUi();
  showChatPane();
  showChatFirstHintIfNeeded();
  var isCallRoom=!!(g&&isCallCode(g.code));
  var av=$('chat-av');av.onerror=null;av.classList.remove('hidden');av.classList.add('sq');av.src=groupAvatar(g);
  $('chat-title').classList.remove('hidden');
  chatTitle(isCallRoom?'مكالمة برابط':(g?g.name:'مجموعة'),isCallRoom||!g);
  $('callAudioBtn').classList.add('hidden');$('callVideoBtn').classList.add('hidden');
  var isMyGroup=!!(me&&g&&g.owner===me.user&&!isGuestMode);
  var alreadyInThisCall=(inRoomCall&&sameId(activeCallRoomId,id));
  $('grpJoinCallBtn').classList.toggle('hidden',alreadyInThisCall);
  $('grpLeaveCallBtn').classList.toggle('hidden',!alreadyInThisCall);
  if(alreadyInThisCall)roomMinimizedToPip=false;
  showGrpStage(alreadyInThisCall);
  if(alreadyInThisCall)renderLocalRoomTile();
  $('grpEndAdminBtn').classList.toggle('hidden',!(isCallRoom&&isMyGroup));
  $('activeChatBox').classList.toggle('call-room',isCallRoom);
  updateMiniCallBar();
  if(isGuestMode){$('grpAddBtn').classList.add('hidden');$('grpLinkBtn').classList.add('hidden')}
  else if(isCallRoom){$('grpAddBtn').classList.add('hidden');$('grpLinkBtn').classList.remove('hidden')}
  else{$('grpAddBtn').classList.remove('hidden');$('grpLinkBtn').classList.add('hidden')}
  var tBar=$('tempBannerBar'),endBtn=$('btnEndTempNow');
  if(g&&g.is_temp&&!isCallRoom){
    $('chatFirstHintBar').classList.add('hidden');     // one bar at a time. The hint waits for the next chat
    tBar.classList.remove('hidden');
    $('tempCountdownTxt').textContent='⏳ مجموعة مؤقتة ('+formatRemainingTime(g.expires_at)+')';
    endBtn.classList.toggle('hidden',!(me&&g.owner===me.user&&!isGuestMode));
  }else tBar.classList.add('hidden');
  if(alreadyInThisCall)renderStageInfo();
  updateActiveChatStatus();
  renderChatSidebar();
  restoreDraft();
  loadMsgs();
  listenMsgs();
  if(typeof refreshPinnedBar==='function')refreshPinnedBar(activeChat);
  if(typeof onChatOpenedTimer==='function')onChatOpenedTimer();
  if(typeof onChatOpenedSafety==='function')onChatOpenedSafety();
  if(!isCallRoom)focusComposerIfDesktop();
  if(isCallRoom&&!inRoomCall)joinRoomCall();
}
async function closeChat(fromPop){
  var closingGrpId=activeIsGroup?activeGrpId:null;
  leaveCurrentChatState();
  activeChat=null;activeGrpId=null;activeFCode=null;activeIsGroup=false;
  resetChatHeaderToNormal();
  $('tempBannerBar').classList.add('hidden');
  $('chatFirstHintBar').classList.add('hidden');
  $('app').classList.remove('in-chat');
  if(!fromPop)dropLayer('chat');
  if(isGuestMode){
    if(guestKnockCh){db.removeChannel(guestKnockCh);guestKnockCh=null}
    $('app').classList.remove('on');
    $('gwSpinner').classList.add('hidden');
    $('gwTitle').textContent=isCallCode(guestGrpCode)?'خرجت من المكالمة':'خرجت من المجموعة';
    $('gwSub').textContent='يمكنك إغلاق الصفحة الآن. وإذا أردت التحدث مع أصحابك في أي وقت، أنشئ حسابًا في Our chat.';
    showGuestSignupBtn();
    $('guestWaitScreen').classList.add('on');
    return;
  }
  $('chatsHubView').classList.remove('has-active');
  $('activeChatBox').classList.add('hidden');
  $('tgEmptyState').classList.remove('hidden');
  renderChatSidebar();
  if(closingGrpId){
    var g=myGroups.find(function(x){return sameId(x.id,closingGrpId)});
    if(g&&g.is_temp&&!isCallCode(g.code)&&g.owner===me.user&&g.delete_on_leave){
      await purgeExpiredGroup(g.id);
      await loadGroups();
      refreshAllViews();
      toast('حُذفت المجموعة المؤقتة ورسائلها','ok');
    }
  }
}
async function onChatBack(){
  if(window.Find&&Find.on()){Find.close();return}
  if(isGuestMode){
    var ok=await uiConfirm('هل تريد الخروج؟',isCallCode(guestGrpCode)?'ستخرج من المكالمة.':'ستخرج من المجموعة.','اخرج',true,'logout');
    if(!ok)return;
    if(inRoomCall)leaveRoomCall(true);
    closeChat();return;
  }
  closeChat();
}
function onChatPeerClick(){
  if(isSavedChat(activeChat))return;
  if(activeIsGroup){
    var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
    if(g&&isCallCode(g.code)){
      if(inRoomCall&&sameId(activeCallRoomId,activeGrpId))returnToActiveRoomCall();
      else joinRoomCall(true);
      return;
    }
    if(!isGuestMode&&activeGrpId)openGrpMembersModal();
  }
  else if(activeFCode)openFriendModal(activeFCode);
}
function updateActiveChatStatus(){
  var el=$('chat-status');if(!el)return;
  if(hasActiveTyping()){renderTypingStatus();return}
  if(activeIsGroup){
    var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
    if(g&&isCallCode(g.code))el.textContent=inRoomCall?'المكالمة جارية':'اضغط اتصال لتدخل';
    else if(g){
      var names=(g.members||[]).map(function(u){return {me:!!(me&&u===me.user),n:shownName(u,g)}});
      /* Member names stay as written when the screen is in English; only 'أنت' and the count are translated. */
      el.innerHTML=names.slice(0,4).map(function(x){return x.me?'<span>أنت</span>':'<bdi class="noi18n">'+esc(x.n)+'</bdi>'}).join(listSep())+(names.length>4?'<span> و'+arDigits(names.length-4)+' غيرهم</span>':'');
    }else el.textContent='مجموعة';
    el.className='status-pill';
    return;
  }
  if(isSavedChat(activeChat)){el.textContent='';el.className='status-pill';return}
  if(!activeFCode)return;
  var st=formatPresence(activeFCode);
  el.textContent=st.text;el.className='status-pill'+(st.online?' online':'');
}

/* ---------- Typing indicator (no database, just a live signal) ---------- */
function sendTyping(kind){
  if(!msgSub||!me)return;
  var now=Date.now();if(now-lastTypingSent<2500)return;lastTypingSent=now;
  try{msgSub.send({type:'broadcast',event:'typing',payload:{u:me.user,n:me.name||me.user,k:kind||'text'}})}catch(e){}
}
function hasActiveTyping(){var now=Date.now();return Object.keys(typingUsers).some(function(k){return typingUsers[k].until>now})}
function onTypingSignal(d){
  if(!d||!me||d.u===me.user)return;
  typingUsers[d.u]={n:isGuestName(d.u)?shownName(d.u):d.n||d.u,k:d.k,until:Date.now()+4200};
  renderTypingStatus();
}
function clearTyping(u){if(typingUsers[u]){delete typingUsers[u];updateActiveChatStatus()}}
function renderTypingStatus(){
  var el=$('chat-status');if(!el)return;
  var now=Date.now(),act=Object.keys(typingUsers).filter(function(k){return typingUsers[k].until>now});
  clearTimeout(typingTimer);
  if(!act.length){typingUsers={};updateActiveChatStatus();return}
  var t=typingUsers[act[0]],verb=t.k==='voice'?'يسجّل رسالة صوتية':'يكتب';
  el.textContent=activeIsGroup?(t.n+' '+verb+'…'):(t.k==='voice'?verb+'…':'يكتب الآن…');
  el.className='status-pill typing';
  typingTimer=setTimeout(renderTypingStatus,1200);
}

/* ---------- Loading & rendering messages ---------- */
/* What this phone keeps of a chat (kept.js) is on the screen at once, and what the server says is then laid over it: only what is
   different changes, so nothing moves under the reader's eyes and what plays goes on. The newest messages are drawn first, and those
   before them a few at a time, so a long chat opens as quickly as a short one. */
var FIRST=40;               // how many are drawn at a time
var above=[];               // the ids of those that still wait to be drawn above the others, oldest first
var shownChat=null;         // the chat whose messages are on the screen: not the open one while they are on their way
var cameAt={},goneAt={};    // when a message came, changed or left here: what the server was asked before that does not know it
var readerMoved=false,readerHolds=false,movedAt=0,ownTop=-1;     // did the reader move since the chat was opened, is a finger on it, when it moved last, where we put it
function fromEnd(){var sc=$('msgsScroll');return sc.scrollHeight-sc.scrollTop-sc.clientHeight}
function isNearBottom(){return fromEnd()<160}
function didMove(){if(readerHolds||Math.abs($('msgsScroll').scrollTop-ownTop)>4)readerMoved=true;return readerMoved}
function scrollSelf(top){var sc=$('msgsScroll');sc.scrollTop=top;ownTop=sc.scrollTop;daysOver()}
/* The name of the day stays at the top while its messages move under it. Once they stand still it goes, or it would hide what is being
   read. In its own place, above the first message of the day, it is always there.
   .over: it is on top of a message. .now: the last of those, the day that is being looked at; the days before it are under it. */
var daysT=0;
function daysOver(){
  var all=Array.prototype.slice.call($('msgs').querySelectorAll('.day-sep')),now=all.length-1;
  while(now>=0){var n=all[now].nextElementSibling;if(n&&n.getBoundingClientRect().top<all[now].getBoundingClientRect().bottom-1)break;now--}     // those before it are over a message too
  all.forEach(function(d,i){d.classList.toggle('over',i<=now);d.classList.toggle('now',i===now)});
}
function daysMove(){
  var c=$('msgs').classList;c.add('moves');c.remove('rests');
  clearTimeout(daysT);daysT=setTimeout(function(){daysOver();c.add('rests');c.remove('moves')},1200);
}
function scrollToBottom(smooth){
  var sc=$('msgsScroll');
  if(!smooth)scrollSelf(sc.scrollHeight);
  else try{sc.scrollTo({top:sc.scrollHeight,behavior:'smooth'})}catch(e){scrollSelf(sc.scrollHeight)}
  newBelowCount=0;updateJumpBtn(true);
}
function updateJumpBtn(forceHide){
  var b=$('jumpBtn');if(!b)return;
  var show=!forceHide&&!!activeChat&&!isNearBottom();
  b.classList.toggle('hidden',!show);
  var c=$('jumpCount');
  if(newBelowCount>0&&show){c.textContent=newBelowCount;c.classList.remove('hidden')}else c.classList.add('hidden');
  if(!show)newBelowCount=0;
}
async function loadMsgs(opts){
  opts=opts||{};
  var curChat=activeChat;if(!curChat)return;
  var seq=++loadSeq,soft=!!opts.soft,came=false,here=null;
  var still=function(){return !came&&curChat===activeChat&&seq===loadSeq};
  var unread=soft?0:(unreadByChat[curChat]||0);
  // Up to where it was read until now. Right after the app opened, the server may still be about to say that it was read further on another device.
  var was=soft||!me?0:getLastReadTime(curChat),before=soft||!me||isGuestMode?null:Reads.ready(curChat);
  if(!soft)clearMsgs(still);
  markChatAsRead(curChat);
  if(!soft||Offline.on())here=showKept(curChat,still,unread,soft);
  if(Offline.on()){
    if(!await here&&!soft&&still())sayInstead(noNetHTML());
    return;
  }
  // As many as are on the screen, so what was deleted among the older ones leaves too.
  var want=soft?Math.min(1000,Math.max(PAGE,Object.keys(msgRows).length+20)):PAGE;
  var r,asked=Kept.asking();
  var ca=typeof chatClearedAt==='function'?chatClearedAt(curChat):null;
  try{var q=db.from('messages').select('*').eq('chat_id',curChat);if(ca)q=q.gt('created_at',ca);r=await q.order('created_at',{ascending:false}).limit(want)}catch(e){r={error:e}}
  if(r.data){Kept.page(curChat,r.data,r.data.length<want,asked);await E2E.openRows(r.data)}
  before=r.data?await before:0;
  if(!still())return;
  if(r.error){
    if(soft)return;
    var shown=await here;if(!still())return;
    if(isOffline()){if(!shown)sayInstead(noNetHTML())}
    else if(shown)toast('تعذر جلب الرسائل.','err',{action:'إعادة المحاولة',onAction:function(){if(curChat===activeChat)loadMsgs({soft:true})}});
    else sayInstead('<div class="msgs-err">تعذر جلب الرسائل.<br><button type="button" class="m-btn tonal sm" style="margin-top:10px" onclick="loadMsgs()">إعادة المحاولة</button></div>');
    return;
  }
  came=true;
  if(!soft&&me&&!isGuestMode){     // how many of them are new
    if(before>was){was=before;unread=0;if($('unreadSep'))$('unreadSep').remove()}
    unread=Math.max(unread,r.data.filter(function(m){return m.from_user!==me.user&&(was?Date.parse(m.created_at)>was:!m.delivered)}).length);
  }
  var rows=drawMsgs(r.data.slice().reverse(),{all:r.data.length<want,asked:asked.at,unread:unread,counted:true,soft:soft});
  if(soft)e2mAgain();
  askedAt=asked.at;missedHere();
  markChatAsRead(curChat);
  if(rows.length)setChatMeta(curChat,rows[rows.length-1]);
  if(!activeIsGroup&&me&&!isGuestMode&&document.visibilityState==='visible'){
    var undel=rows.filter(function(m){return m.from_user!==me.user&&!m.delivered}).map(function(m){return m.id});
    if(undel.length){try{await db.from('messages').update({delivered:true}).in('id',undel)}catch(e){}}
  }
}
// Another chat opens: nothing of the one before stays. If it takes a moment, grey bubbles say that something is coming.
function clearMsgs(still){
  above=[];shownChat=null;msgRows={};lastRow=null;cameAt={};goneAt={};readerHolds=false;askedAt=0;
  $('msgs').innerHTML='';
  setTimeout(function(){if(still()&&shownChat!==activeChat&&!$('msgs').firstChild)$('msgs').innerHTML='<div class="msgs-loading"><i></i><i></i><i></i><i></i></div>'},150);
}
function sayInstead(html){$('msgs').innerHTML=html;showUnsent()}
// What this phone keeps of the chat. false: nothing, or it is not needed any more.
async function showKept(chat,still,unread,soft){
  var now=Date.now(),k=await Kept.read(chat);
  await E2E.openRows(k.rows);
  if(!still()||!k.rows.length&&!k.whole)return false;
  var pin=k.rows.filter(function(r){return r.pinned})[0];
  if(pin&&$('pinnedBar').classList.contains('hidden'))showPinned(Object.assign({},pin));     // its bar takes room from the messages, so it comes first
  drawMsgs(k.rows,{all:k.whole,asked:now,unread:unread,soft:soft});
  markChatAsRead(chat);
  if(isOffline())refreshPinnedBar(chat);
  startLiveSweep();     // a live location that nobody updates ends
  return true;
}
function noNetHTML(){return '<div class="msgs-err no-net">'+ic('cloudOff')+'<p>رسائلك السابقة تظهر هنا عندما يعود الإنترنت.</p><p>اكتب رسالتك الآن، وسنرسلها وحدها.</p></div>'}
async function loadOlderMsgs(btn){
  if(!activeChat||!oldestLoadedTs)return;
  var curChat=activeChat,seq=loadSeq;
  setBusy(btn,true,'لحظة…');
  var r;
  var ca=typeof chatClearedAt==='function'?chatClearedAt(curChat):null;
  try{var q=db.from('messages').select('*').eq('chat_id',curChat).lt('created_at',oldestLoadedTs);if(ca)q=q.gt('created_at',ca);r=await q.order('created_at',{ascending:false}).limit(PAGE)}catch(e){r={error:e}}
  if(r&&r.data&&typeof E2E!=='undefined')await E2E.openRows(r.data);
  setBusy(btn,false);
  if(curChat!==activeChat||seq!==loadSeq)return;
  if(r.error){toast('تعذر جلب الرسائل الأقدم.','err');return}
  hasOlderMsgs=r.data.length>=PAGE;
  if(r.data.length)oldestLoadedTs=r.data[r.data.length-1].created_at;
  above=r.data.filter(function(x){return !msgRows[x.id]}).sort(inTurn).map(function(x){msgRows[x.id]=x;return String(x.id)});
  drawAbove(FIRST);
}
function daySepHTML(iso){return '<div class="day-sep" data-day="'+esc(iso)+'">'+esc(dayLabel(iso))+'</div>'}
function isCont(prev,x){
  if(!prev||!x)return false;
  if((prev.msg_type||'text')==='call'||(x.msg_type||'text')==='call')return false;
  if(prev.msg_type==='timer'||x.msg_type==='timer')return false;
  if(prev.msg_type==='clear'||x.msg_type==='clear')return false;
  if(prev.from_user!==x.from_user||dayKeyOf(prev)!==dayKeyOf(x))return false;
  return Math.abs(new Date(x.created_at).getTime()-new Date(prev.created_at).getTime())<5*60*1000;
}
function emptyChatHTML(){
  var chips=activeIsGroup?['السلام عليكم 👋','صباح الخير ☀️','مساء الخير 🌙']:['السلام عليكم 👋','كيف حالك؟ 😊','اشتقت إليك ❤️'];
  var title=activeIsGroup?'ابدأ الحديث مع جهات الاتصال':'قل مرحبًا';
  var sub=activeIsGroup?'اضغط واحدة لتُرسل للجميع مباشرة، أو اكتب رسالتك في الأسفل.':'اضغط واحدة لتُرسل مباشرة، أو اكتب رسالتك في الأسفل.';
  return '<div class="chat-empty"><div class="ce-card"><div class="wave">👋</div><h3>'+title+'</h3>'+(activeIsGroup?'<h3 class="ce-none">لا رسائل هنا بعد</h3>':'')+'<p>'+sub+'</p><div class="quick-chips">'
    +chips.map(function(c){return '<button type="button" class="chip" onclick="sendQuick('+jsq(c)+')">'+esc(c)+'</button>'}).join('')+'</div></div></div>';
}
// What is sent is what the chip shows: in the app's language, not the Arabic it was written in.
function sendQuick(t){dismissChatFirstHint();sendTextMessage((typeof i18nOn!=='undefined'&&i18nOn&&typeof i18nText==='function'&&i18nText(t))||t)}
// What has not gone yet is still there when its chat is opened again, even if the rest cannot be fetched.
function showUnsent(){
  Object.keys(pendingPayloads).forEach(function(k){var p=pendingPayloads[k];if(p.chat===activeChat&&p.row&&!p.adopted&&!msgEl(k))appendMsg(p.row)});
}
// The first message in view and its distance from the top, so the messages can change without moving under the reader's eyes.
function inView(sc){
  var top=sc.getBoundingClientRect().top,l=$('msgs').querySelectorAll('[data-id]'),b;
  for(var i=0;i<l.length;i++){b=l[i].getBoundingClientRect();if(b.bottom>top)return {id:l[i].dataset.id,y:b.top-top}}
  return null;
}
function isReal(id){return /^\d+$/.test(id)}      // the server knows it: not one that is still on its way
function inTurn(a,b){return Date.parse(a.created_at)-Date.parse(b.created_at)||a.id-b.id}
/* Makes the open chat show these messages, oldest first, and touches only what is different. Gives what is shown then.
   o.all: there are none before them. o.asked: when they were asked for; what came, changed or left here since then stays as it is here.
   o.unread: how many of them were not read when the chat was opened. o.counted: with those that came since this phone last knew.
   o.soft: it was open already, so there is no such line. */
function drawMsgs(rows,o){
  var box=$('msgs'),sc=$('msgsScroll'),had=msgRows,first=shownChat!==activeChat,moved=didMove(),end=fromEnd()<4,near=isNearBottom(),seen=first||end?null:inView(sc);
  var from=rows.length&&!o.all?Date.parse(rows[0].created_at):-Infinity,by={},joins=false,older=false,newest=null,changed=false,more=0;
  rows=rows.filter(function(r){by[r.id]=1;joins=joins||!!had[r.id];return !(goneAt[r.id]>=o.asked)}).map(function(r){return had[r.id]&&cameAt[r.id]>=o.asked?had[r.id]:r});
  Object.keys(had).forEach(function(id){
    var r=had[id];if(!isReal(id))return;
    if(!newest||inTurn(r,newest)>0)newest=r;
    if(by[id])return;
    if(cameAt[id]>=o.asked)rows.push(r);
    else if(joins&&Date.parse(r.created_at)<from){rows.push(r);older=true}     // the reader brought it before, and the answer does not go back that far
  });
  rows.sort(inTurn);
  if(!older)hasOlderMsgs=!o.all;
  oldestLoadedTs=rows.length?rows[0].created_at:null;
  var at={};rows.forEach(function(r,i){at[r.id]=i;if(!had[r.id]&&r.from_user!==me.user&&(newest?inTurn(r,newest)>0:!first))more++});
  // The line above what is new: where it stands, or before the first of those that were not read or that this phone did not know.
  var line=$('unreadSep'),mark=null,n=line,i;
  if(line){while(n&&!(n.dataset.id in at))n=n.nextElementSibling;if(n)mark=n.dataset.id}
  else if(!o.soft)for(n=(o.unread||0)+(o.counted?0:more),i=rows.length;n>0&&i--;)if(rows[i].from_user!==me.user&&!--n)mark=String(rows[i].id);
  // From which one on they are drawn now. What is drawn already stays, and those before it wait above.
  var kids=Array.prototype.slice.call(box.children),top=kids.filter(function(el){return el.classList.contains('older-wrap')||el.id==='e2eNote'})[0];
  var wait=kids.filter(function(el){return el.dataset.pending||el.dataset.failed}),els={},seps={},start=-1;
  kids.forEach(function(el){
    var id=el.dataset.id,d=el.dataset.day;
    if(id in at){els[id]=el;if(start<0)start=at[id]}
    else if(d){d=dayKeyOf({created_at:d});if(!seps[d])seps[d]=el}
  });
  start=Math.min(start<0?rows.length:start,Math.max(0,rows.length-FIRST),mark===null?rows.length:Math.max(0,at[mark]-10));
  above=rows.slice(0,start).map(function(r){return String(r.id)});
  msgRows={};wait.forEach(function(el){if(had[el.dataset.id])msgRows[el.dataset.id]=had[el.dataset.id]});
  rows.forEach(function(r){msgRows[r.id]=r});
  // One after the other: what is there already and right is passed by, what is new is put in, and what should not be there is taken away.
  var stop=wait[0]||null,blank=box.querySelector(':scope>.chat-empty'),html='',prev=null;
  if(stop&&kids.indexOf(stop)+wait.length!==kids.length)wait.forEach(function(el){box.appendChild(el)});     // those on their way stand at the end
  var cur=top?top.nextElementSibling:box.firstElementChild;if(cur===stop)cur=null;
  function put(before){if(!html)return;if(before)before.insertAdjacentHTML('beforebegin',html);else box.insertAdjacentHTML('beforeend',html);html='';changed=true}
  function upTo(el){while(cur&&cur!==el){var x=cur.nextElementSibling;cur.remove();changed=true;cur=x===stop?null:x}}
  function pass(el){     // true: it stands where it should
    if(!el||!cur||cur!==el&&(cur.compareDocumentPosition(el)&5)!==4)return false;     // not there, or not further on
    upTo(el);put(el);cur=el.nextElementSibling;if(cur===stop)cur=null;return true;
  }
  function day(x){if(!pass(seps[dayKeyOf(x)]))html+=daySepHTML(x.created_at)}
  rows.slice(start).forEach(function(x){
    var cont=isCont(prev,x),id=String(x.id);
    if(!prev||dayKeyOf(prev)!==dayKeyOf(x))day(x);
    if(id===mark&&!pass(line))html+='<div class="unread-sep" id="unreadSep"><span>رسائل جديدة</span></div>';
    if(!pass(els[id]))html+=msgHTML(x,cont);else if(freshen(els[id],had[id],x,cont))changed=true;
    prev=x;
  });
  var w=wait[0]&&msgRows[wait[0].dataset.id];
  if(w&&(!prev||dayKeyOf(prev)!==dayKeyOf(w)))day(w);
  if(!rows.length&&!wait.length&&!pass(blank))html+=emptyChatHTML();
  upTo(null);put(stop);
  shownChat=activeChat;sayDays();if(drawTop(true))changed=true;recomputeLastRow();
  if(!o.soft)showUnsent();
  // Where the reader is now
  if(!o.soft&&(first||!moved||more&&(end||near))){readerMoved=false;movedAt=0;goToNew()}
  else if(!changed){}
  else if(end||near&&(more||first))scrollToBottom(false);
  else{
    var a=seen&&msgEl(seen.id);if(a)scrollSelf(sc.scrollTop+a.getBoundingClientRect().top-sc.getBoundingClientRect().top-seen.y);
    newBelowCount+=more;updateJumpBtn();
  }
  if(above.length)aboveSoon();
  return rows;
}
// A chat opens at the line above what is new, otherwise at its end.
function goToNew(){
  var l=$('unreadSep'),sc=$('msgsScroll');if(!l){scrollToBottom(false);return}
  var a=l.getBoundingClientRect(),b=sc.getBoundingClientRect();
  scrollSelf(sc.scrollTop+a.top-b.top-(b.height-a.height)/2);newBelowCount=0;updateJumpBtn();
}
// The same message as the server has it now. true: it looks different.
function freshen(el,old,row,cont){
  var was=el.classList.contains('cont'),h;
  if(was===cont&&(old===row||JSON.stringify(old)===JSON.stringify(row)))return false;
  h=old?msgHTML(old,was):'';
  if(msgHTML(row,cont)===h||typeof pollBusy==='object'&&pollBusy[row.id])return false;
  var t=el.querySelector('.meta .tick');
  if(t&&h&&was===cont&&msgHTML(Object.assign({},row,{delivered:old.delivered,reactions:old.reactions}),cont)===h){     // seen, or a reaction: the rest stays, it may be playing
    t.outerHTML=tickHTML(row);refreshReacts(row.id);
  }else el.outerHTML=msgHTML(row,cont,false);
  return true;
}
// The next ones above, and what is being read stays where it is.
function drawAbove(n){
  var box=$('msgs'),sc=$('msgsScroll'),rows=above.splice(-n).map(function(id){return msgRows[id]}).filter(Boolean),h=sc.scrollHeight,t=sc.scrollTop,end=fromEnd()<4;
  var top=box.querySelector(':scope>.older-wrap,:scope>#e2eNote'),html='',prev=null;didMove();
  if(rows.length){
    if(top)top.remove();
    rows.forEach(function(x){
      if(!prev||dayKeyOf(prev)!==dayKeyOf(x))html+=daySepHTML(x.created_at);
      html+=msgHTML(x,isCont(prev,x));prev=x;
    });
    // the first one that stood there may go on from the last of these
    var sep=box.querySelector(':scope>.day-sep'),el=box.querySelector(':scope>[data-id]'),x=el&&msgRows[el.dataset.id];
    if(x&&dayKeyOf(prev)===dayKeyOf(x)){
      if(sep)sep.remove();
      if(isCont(prev,x)!==el.classList.contains('cont'))el.outerHTML=msgHTML(x,isCont(prev,x),false);
    }
    box.insertAdjacentHTML('afterbegin',html);
  }
  if(!above.length)drawTop(true);
  scrollSelf(end?sc.scrollHeight:t+sc.scrollHeight-h);
  if(above.length)aboveSoon();
}
// First the screen is painted, then the next ones come; not while it is being moved, unless their place is nearly reached.
var aboveN=0;
function aboveSoon(){
  var n=++aboveN;
  requestAnimationFrame(function(){setTimeout(function go(){
    if(n!==aboveN||!above.length)return;
    if((readerHolds||Date.now()-movedAt<150)&&$('msgsScroll').scrollTop>800)setTimeout(go,100);else drawAbove(FIRST);
  },0)});
}
// What stands above the oldest message: a button for those before it, or a line about the encryption. Not while some still wait to be drawn.
function drawTop(quiet){
  if(shownChat!==activeChat)return false;
  var box=$('msgs'),sc=$('msgsScroll'),old=box.querySelector(':scope>.older-wrap,:scope>#e2eNote'),html='';
  if(above.length){}
  else if(!hasOlderMsgs)html=e2eNoteHTML(activeChat);
  else if(isOffline())html='<div class="older-wrap older-net">'+ic('cloudOff','svg-ic-sm')+'<span>الرسائل الأقدم تظهر عندما يعود الإنترنت.</span></div>';
  else html='<div class="older-wrap"><button type="button" class="m-btn tonal sm" onclick="loadOlderMsgs(this)">عرض الرسائل الأقدم</button></div>';
  if(old?old._is===html:!html)return false;
  var h=quiet?0:sc.scrollHeight,t=quiet?0:sc.scrollTop,end=!quiet&&fromEnd()<4;
  if(old)old.remove();
  if(html){box.insertAdjacentHTML('afterbegin',html);box.firstElementChild._is=html}
  if(!quiet)scrollSelf(end?sc.scrollHeight:t+sc.scrollHeight-h);
  return true;
}
// «today» is «yesterday» once midnight has passed
var daysSaid='';
function sayDays(){
  var d=dayKeyOf({created_at:new Date()}),was=daysSaid;daysSaid=d;
  if(was&&was!==d)Array.prototype.forEach.call($('msgs').querySelectorAll('.day-sep'),function(el){el.textContent=dayLabel(el.dataset.day)});
}
// The names may have come after the messages: in a group it says who wrote them.
function sayNames(){
  if(!activeIsGroup)return;
  var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
  if(g&&!isCallCode(g.code)){chatTitle(g.name);$('chat-av').src=groupAvatar(g)}
  Array.prototype.forEach.call($('msgs').querySelectorAll('[data-id] .sender'),function(el){
    var r=msgRows[el.closest('[data-id]').dataset.id],n=r&&shownName(r.from_user,g);
    if(n&&el.textContent!==n)el.textContent=n;
  });
}
function recomputeLastRow(){
  var els=$('msgs').querySelectorAll('[data-id]');
  lastRow=null;
  for(var i=els.length-1;i>=0;i--){var r=msgRows[els[i].getAttribute('data-id')];if(r){lastRow=r;break}}
}
function appendMsg(x,isNew){
  var el=$('msgs');if(!el)return;
  var emp=el.querySelector('.chat-empty');if(emp)emp.remove();
  var near=isNearBottom(),mine=x.from_user===(me&&me.user);
  if(mine)readerMoved=true;
  msgRows[x.id]=x;
  var html='';
  if(!lastRow||dayKeyOf(lastRow)!==dayKeyOf(x))html+=daySepHTML(x.created_at);
  html+=msgHTML(x,isCont(lastRow,x),isNew);
  el.insertAdjacentHTML('beforeend',html);
  lastRow=x;
  if(near||mine)scrollToBottom(true);
  else{newBelowCount++;updateJumpBtn()}
}
// Beside a message that has not gone: what it is waiting for, or a button to send it again.
// It goes by itself once there is internet: nothing went wrong, and there is nothing to do.
function waitsForNet(id){var p=pendingPayloads[id];return !!p&&!!p.auto&&!p.tap&&!p.waitKey&&(isOffline()||!!p.lost)}
function unsentNote(x){
  if(waitsForNet(x.id))return '<span class="fail-note wait">ستُرسل عندما يعود الإنترنت</span>';
  if(!x._wait)return '<button type="button" class="fail-note" onclick="retrySend('+jsq(x.id)+')">لم يتم إرسال، اضغط هنا وأعد الإرسال</button>';
  if(E2E.state()==='needs_key')return '<button type="button" class="fail-note wait" onclick="openE2ESetup()">🔒 افتح رسائلك المشفرة</button>';
  return '<button type="button" class="fail-note wait" onclick="retrySend('+jsq(x.id)+')">🔒 بانتظار التشفير</button>';
}
function tickHTML(x){
  if(x._failed&&waitsForNet(x.id))return '<span class="tick" role="img" aria-label="ستُرسل عندما يعود الإنترنت" title="ستُرسل عندما يعود الإنترنت">'+ic('clock','svg-ic-xs')+'</span>';
  if(x._failed&&x._wait)return '<span class="tick" role="img" aria-label="بانتظار التشفير" title="بانتظار التشفير">'+ic('clock','svg-ic-xs')+'</span>';
  if(x._failed)return '<span class="tick fail" title="لم يتم إرسال">!</span>';
  if(x._pending)return '<span class="tick" role="img" aria-label="جاري الإرسال" title="جاري الإرسال">'+ic('clock','svg-ic-xs')+'</span>';
  if(!activeIsGroup&&x.delivered)return '<span class="tick seen" role="img" aria-label="شوهدت" title="شوهدت">'+ic('doneAll','svg-ic-xs')+'</span>';
  return '<span class="tick sent" role="img" aria-label="أُرسلت" title="أُرسلت">'+ic('check','svg-ic-xs')+'</span>';
}
function isEmojiOnly(t){
  t=String(t||'').trim();
  if(!t||t.length>24)return false;
  try{
    if(!/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\u20e3|[\u{1F1E6}-\u{1F1FF}]|\s)+$/u.test(t))return false;
    if(!/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u.test(t))return false;
    var n;
    if(window.Intl&&Intl.Segmenter)n=Array.from(new Intl.Segmenter('ar',{granularity:'grapheme'}).segment(t.replace(/\s/g,''))).length;
    else n=Array.from(t.replace(/\s/g,'')).length/2;
    return n<=3;
  }catch(e){return false}
}
// Links, and the shape of the words around them (*bold* _slanted_ ~struck~ ||hidden|| `fixed`, and lines that start with # > - 1.: js/extras.js)
function linkifyText(s){
  s=String(s==null?'':s);
  if(typeof fmtLines==='function'){var ln=fmtLines(s,linkifyLine);if(ln!=null)return ln}
  return linkifyLine(s);
}
function linkifyLine(s){
  var re=/((?:https?:\/\/|www\.)[^\s<>"']+|[a-zA-Z0-9-]+\.(?:github\.io|com|net|org|io|app|me|co|ae)(?:\/[^\s<>"']*)?)/gi,out='',last=0,m;
  var words=function(t){t=esc(t);return typeof fmtInline==='function'?fmtInline(t):t};
  while((m=re.exec(s))){
    var clean=m[0].replace(/[.,!?؛،)]+$/,''),trail=m[0].slice(clean.length);
    var href=/^https?:\/\//i.test(clean)?clean:('https://'+clean);
    out+=words(s.slice(last,m.index))+'<a class="chat-link" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(clean)+'</a>'+esc(trail);
    last=re.lastIndex;
  }
  return out+words(s.slice(last));
}
function msgHTML(x,cont,isNew){
  var mine=!!(me&&x.from_user===me.user),t=x.msg_type||'text';
  if(t==='call')return callLogHTML(x);
  if(t==='timer')return timerLogHTML(x);
  if(t==='clear')return clearLogHTML(x);
  var sender='';
  if(activeIsGroup&&!mine&&!cont)sender='<div class="sender" style="color:'+senderColor(x.from_user)+'">'+esc(shownName(x.from_user))+'</div>';
  // «معدّلة» goes in already translated: a longer word put in later would push the last message off the screen
  var ed=x.edited_at?'<span class="mt mt-ed">'+esc((typeof i18nText==='function'&&i18nOn&&i18nText('معدّلة'))||'معدّلة')+'<span> · </span></span>':'',tm=esc(fmtTime(x.created_at));
  var meta='<span class="meta">'+ed+'<span class="mt">'+tm+'</span>'+(mine?tickHTML(x):'')+'</span>';
  var sp='<span class="meta-sp" data-t="'+tm+'">'+ed+'</span>'; // the room the time needs after the words (css: .meta-sp)
  var bcls='bub',body,url=safeUrl(x.attachment_url);
  // A locked photo, video, voice note or file: shown from a copy opened on this phone.
  var isMedia=t==='image'||t==='video'||t==='file'||t==='voice',enc=isMedia&&!!x._mk,eid=esc(x.id);
  if(enc)url=E2E.mediaCached(x);
  var stk=t==='image'&&!x._e2eFail&&STK.exec(x.text||'');     // a sticker that a person made: its words are a mark, nobody reads them
  if(stk)x=Object.assign({},x,{text:url||enc?'':'✨ ملصق'});
  var capHTML=x.text&&!x._e2eFail?'<div class="cap"><span class="txt">'+linkifyText(x.text)+'</span>'+sp+'</div>':'';
  // View-once message: no content, no menu (so it can't be copied/forwarded/quoted), opened once in its own viewer.
  if(x.view_once&&!x._pending&&!x._failed&&typeof voMsgHTML==='function'){
    return voMsgHTML(x,sender,sp+meta,mine,eid);
  }
  if(isMedia&&x._mkFail){
    body=sender+'<span class="e2e-fail">🔒 ملف مشفر لا يُفتح على هذا الجهاز</span>'+sp+meta;
  }else if((t==='image'||t==='video')&&(url||enc)&&shapeHas('lines')&&Shapes.picOff(x)){
    body=sender+Shapes.picHTML(x)+capHTML+meta;
  }else if(stk&&(url||enc)){
    bcls+=' emoji-only'+(url?'':' e2m-wait');
    body=sender+stickerHTML(eid,url,stk[1])+meta;
  }else if(t==='image'&&enc&&!url){
    bcls+=' img-bub e2m-wait'+(x.text?'':' no-cap');
    body=sender+'<button type="button" class="img-open" onclick="openLightbox(this)" data-src="" data-e2m="'+eid+'" aria-label="فتح الصورة"><img alt="صورة" onload="onMsgImgLoad(this)"></button>'+capHTML+meta;
    e2mHydrateSoon();
  }else if(t==='video'&&enc&&!url){
    bcls+=' img-bub';
    body=sender+'<button type="button" class="e2m-video" onclick="e2mOpenVideo(this)" data-e2m="'+eid+'" aria-label="تشغيل الفيديو">'+ic('play')+'<span>فيديو مشفر، اضغط للتشغيل</span></button>'+(capHTML||'<div style="height:20px"></div>')+meta;
  }else if(t==='file'&&enc&&!url){
    body=sender+'<a class="file-chip" href="#" onclick="return e2mOpenFile(this)" data-e2m="'+eid+'">'+ic('file','svg-ic-sm')+'<span'+(x.text?' class="noi18n"':'')+'>'+esc(x.text||'ملف مرفق')+'</span></a>'+sp+meta;
  }else if(t==='voice'&&enc){
    bcls+=' voice-bub';
    body=sender+voicePlayerHTML(x,url)+meta;
  }else if(t==='image'&&url){
    bcls+=' img-bub'+(x.text?'':' no-cap');
    body=sender+'<button type="button" class="img-open" onclick="openLightbox(this)" data-src="'+esc(url)+'" aria-label="فتح الصورة"><img src="'+esc(url)+'" alt="صورة" loading="lazy" onload="onMsgImgLoad(this)"></button>'
      +(x.text?'<div class="cap"><span class="txt">'+linkifyText(x.text)+'</span>'+sp+'</div>':'')+meta;
  }else if(t==='video'&&url){
    bcls+=' img-bub';
    body=sender+'<video src="'+esc(url)+'" controls playsinline preload="metadata" style="display:block;max-width:min(280px,66vw);max-height:360px;border-radius:14px;background:#000"></video>'
      +(x.text?'<div class="cap"><span class="txt">'+linkifyText(x.text)+'</span>'+sp+'</div>':'<div style="height:20px"></div>')+meta;
  }else if(t==='file'&&url){
    body=sender+'<a class="file-chip" href="'+esc(url)+'" target="_blank" rel="noopener"'+(enc?' download="'+esc(x.text||'file')+'"':'')+'>'+ic('file','svg-ic-sm')+'<span'+(x.text?' class="noi18n"':'')+'>'+esc(x.text||'ملف مرفق')+'</span></a>'+sp+meta;
  }else if(t==='story_reply'){
    var owner=mine?(namesByCode[activeFCode]||'صديقك'):'';
    body=sender+'<button type="button" class="story-quote" onclick="openStoryQuote(this)" data-src="'+esc(url)+'" aria-label="الحالة التي رُدّ عليها">'
      +(url?'<img src="'+esc(url)+'" alt="" loading="lazy" onerror="if(!isOffline())this.closest(\'.story-quote\').classList.add(\'gone\')">':'')
      +'<span class="sq-txt"><b>'+esc(mine?('رد على حالة '+owner):'رد على حالتك')+'</b><small class="sq-gone">الحالة انتهت</small></span></button>'
      +(x._e2eFail?'<span class="e2e-fail">🔒 رسالة مشفرة لا تُفتح على هذا الجهاز</span>':'<span class="txt">'+linkifyText(String(x.text||''))+'</span>')+sp+meta;
  }else if(t==='voice'&&url){
    bcls+=' voice-bub';
    body=sender+voicePlayerHTML(x)+meta;
  }else if(t==='poll'&&typeof pollOf==='function'&&pollOf(x)){
    bcls+=' poll-bub';
    body=pollOf(x).ev&&typeof evBodyHTML==='function'?evBodyHTML(x,sender,meta):pollBodyHTML(x,sender,meta);
  }else if(t==='auto'&&typeof autoHTML==='function'){
    body=autoHTML(x,sender,sp,meta);
  }else if(t==='gwelcome'&&typeof welcomeHTML==='function'){
    bcls+=' welcome-bub';
    body=welcomeHTML(x,sender,sp,meta);
  }else if(t==='evrem'&&typeof evremHTML==='function'){
    bcls+=' evrem-bub';
    body=evremHTML(x,sender,sp,meta);
  }else if(t==='location'){
    var lo=parseLoc(x.text);
    if(lo&&lo.live){
      bcls+=' loc-bub';
      body=sender+liveLocHTML(x.id,lo.lat,lo.lng,x.live_end?Math.min(lo.until||0,Date.parse(x.live_end)||0):(lo.until||0),mine)+sp+meta;
    }else if(lo){
      var mapsUrl='https://www.google.com/maps?q='+lo.lat+','+lo.lng;
      bcls+=' loc-bub';
      body=sender+'<a class="loc-card" href="'+esc(mapsUrl)+'" target="_blank" rel="noopener noreferrer">'+ic('pin','loc-pin')+'<span class="loc-tx"><b>موقع</b><small class="loc-open">افتح في الخرائط</small></span></a>'+sp+meta;
    }else{
      body=sender+'<span class="e2e-fail">🔒 موقع مشفر لا يُفتح على هذا الجهاز</span>'+sp+meta;
    }
  }else if(t==='checklist'&&typeof parseChecklist==='function'){
    var clv=parseChecklist(x.text);
    if(clv){
      bcls+=' cl-bub';
      body=sender+checklistHTML(x.id,clv,mine,x)+sp+meta;
    }else{
      body=sender+'<span class="e2e-fail">🔒 قائمة مشفرة لا تُفتح على هذا الجهاز</span>'+sp+meta;
    }
  }else if(x._e2eFail){
    body=sender+'<span class="e2e-fail">🔒 رسالة مشفرة لا تُفتح على هذا الجهاز</span>'+sp+meta;
  }else if(t==='ax'){
    var ax=Addons.draw(x.text);if(ax.bare)bcls+=' emoji-only';
    body=sender+ax.html+(ax.bare?'':sp)+meta;
  }else{
    var txt=String(x.text||'');
    if(isEmojiOnly(txt)){bcls+=' emoji-only'+(ed?' ed':'');body=sender+'<span class="emo">'+esc(txt)+'</span>'+meta}
    else body=sender+(typeof phrTag==='function'?phrTag(txt):'')+'<span class="txt">'+linkifyText(txt)+'</span>'+(typeof lpSlot==='function'&&!x._pending&&!x._failed?lpSlot(txt,!!x.expires_at):'')+Addons.foot(x.id)+sp+meta;
  }
  if(x.reply_to){
    var rq='<button type="button" class="reply-quote" onclick="jumpToMsg('+jsq(String(x.reply_to))+')">'+ic('reply','svg-ic-xs')+(x.reply_snip?'<span class="rq-snip noi18n"'+dirAttr(x.reply_snip)+'>'+esc(x.reply_snip)+'</span>':'<span class="rq-snip">رسالة</span>')+'</button>';
    body=body.replace(sender,sender+rq);
  }
  var canDel=mine||(activeIsGroup&&isOwner());
  var attrs=' data-id="'+esc(x.id)+'" data-type="'+esc(t)+'"'+(canDel?' data-del="1"':'')+(x._pending?' data-pending="1"':'')+(x._failed?' data-failed="1"':'');
  var tail=(x._pending||x._failed)?'':'<button type="button" class="dots-btn" onclick="showCtx(event,this.closest(\'.mwrap\'))" aria-label="خيارات الرسالة">'+ic('more','svg-ic-xs')+'</button>';
  if(x._failed)tail=unsentNote(x);
  var rx=reactsHTML(x);
  return '<div class="mwrap '+(mine?'me':'them')+(cont?' cont':'')+(isNew?' new':'')+(rx?' has-react':'')+'"'+attrs+'><div class="'+bcls+'">'+body+'</div>'+tail+rx+'</div>';
}

/* ---------- Emoji reactions ---------- */
var REACT_EMOJIS=['👍','❤️','😂','😮','😢','🙏'];
var REACT_ALLOWED=REACT_EMOJIS.concat(['🔥','👏','🎉','😍']);
function reactsOf(x){var r=x&&x.reactions;return (r&&typeof r==='object'&&!Array.isArray(r))?r:{}}
function reactsHTML(x){
  var r=reactsOf(x),keys=Object.keys(r);if(!keys.length)return '';
  var counts={},order=[],mineE=me?r[me.user]:null;
  keys.forEach(function(k){var e=r[k];if(REACT_ALLOWED.indexOf(e)<0)return;if(!counts[e]){counts[e]=0;order.push(e)}counts[e]++});
  if(!order.length)return '';
  order.sort(function(a,b){return counts[b]-counts[a]||REACT_ALLOWED.indexOf(a)-REACT_ALLOWED.indexOf(b)});
  var total=order.reduce(function(n,e){return n+counts[e]},0);
  return '<button type="button" class="reacts'+(mineE?' mine':'')+'" onclick="showReactors(this)" aria-label="التفاعلات">'
    +order.slice(0,3).map(function(e){return '<span class="rx-e">'+esc(e)+'</span>'}).join('')
    +(total>1?'<span class="rx-n">'+esc(arDigits(total))+'</span>':'')+'</button>';
}
function refreshReacts(id){
  var el=msgEl(id),row=msgRows[id];if(!el||!row)return;
  var old=el.querySelector(':scope > .reacts');if(old)old.remove();
  var h=reactsHTML(row);
  el.classList.toggle('has-react',!!h);
  if(h)el.insertAdjacentHTML('beforeend',h);
}
async function doReact(id,emoji){
  var row=msgRows[id];
  if(!row||!me||isNaN(Number(id))||row._pending||row._failed||needsNet())return;
  var prev=reactsOf(row),next=Object.assign({},prev);
  if(emoji&&prev[me.user]===emoji)emoji=null;
  if(emoji)next[me.user]=emoji;else delete next[me.user];
  row.reactions=next;refreshReacts(id);
  if(emoji){var el=msgEl(id),b=el&&el.querySelector(':scope > .reacts');if(b){b.classList.remove('pop');void b.offsetWidth;b.classList.add('pop')}}
  try{if(navigator.vibrate)navigator.vibrate(10)}catch(e){}
  var r;
  try{r=await db.rpc('react_message',{p_id:Number(id),p_emoji:emoji||null})}catch(e){r={error:e}}
  var cur=msgRows[id];if(!cur)return;
  if(r.error){cur.reactions=prev;refreshReacts(id);toast('لم أستطع حفظ التفاعل، حاول مرة أخرى','err');return}
  if(r.data&&typeof r.data==='object'){cur.reactions=r.data;refreshReacts(id)}
}
function ctxReact(i){
  $('ctxMenu').classList.add('hidden');
  var w=ctxMsg;ctxMsg=null;
  if(w&&REACT_EMOJIS[i])doReact(w.dataset.id,REACT_EMOJIS[i]);
}
function showReactors(btn){
  var w=btn.closest('.mwrap'),row=w&&msgRows[w.dataset.id];if(!row)return;
  var r=reactsOf(row),by={};
  Object.keys(r).forEach(function(k){var e=r[k];if(REACT_ALLOWED.indexOf(e)<0)return;
    var nm=(me&&k===me.user)?appWords('أنت'):shownName(k);(by[e]=by[e]||[]).push(nm)});
  var lines=Object.keys(by).map(function(e){return e+' '+by[e].join(listSep())});
  if(!lines.length)return;
  var mineE=me&&r[me.user];
  toast(lines.join('  ·  '),'',mineE?{action:'أزل تفاعلي',onAction:function(){doReact(w.dataset.id,mineE)}}:undefined);
}
function setupDoubleTapReact(){
  var box=$('msgs');if(!box)return;
  var lastT=0,lastId=null;
  box.addEventListener('click',function(e){
    var b=e.target.closest('.bub');
    if(!b||e.target.closest('a,button,video,.vplayer,.img-open,.story-quote'))return;
    var w=b.closest('.mwrap');if(!w||w.dataset.pending||w.dataset.failed)return;
    var now=Date.now(),id=w.dataset.id;
    if(id===lastId&&now-lastT<350){lastT=0;lastId=null;var row=msgRows[id];
      if(row&&!(me&&reactsOf(row)[me.user]==='❤️'))doReact(id,'❤️');
      try{var s=window.getSelection&&window.getSelection();if(s&&s.removeAllRanges)s.removeAllRanges()}catch(x){}
      return}
    lastT=now;lastId=id;
  });
}
function openStoryQuote(btn){
  if(!btn||btn.classList.contains('gone')||!btn.dataset.src)return;
  openLightbox(btn);
}
function callLogHTML(x){
  var info=callInfo(x),title,btn='';
  var icn=info.missed?'missed':(info.video?'video':'phone');
  if(info.group){
    title=info.mine?'بدأت مكالمة جماعية':esc(info.who)+' بدأ مكالمة جماعية';
    var fresh=Date.now()-new Date(x.created_at).getTime()<3*3600*1000;
    if(fresh&&activeIsGroup&&!inRoomCall)btn='<button type="button" class="cl-btn" onclick="joinRoomCall()">انضم</button>';
  }else if(info.mine){
    title=esc(info.short);
  }else if(info.missed){
    /* in a private chat the caller is the person at the top, so the name only makes the card longer */
    title='<b>'+esc(info.short)+'</b>'+(activeIsGroup?' من '+esc(info.who):'');
  }else{
    title=esc(info.who)+' اتصل عليك'+(info.detail?' ('+esc(info.detail)+')':'');
  }
  if(info.missed&&!activeIsGroup&&!isGuestMode)btn='<button type="button" class="cl-btn" onclick="startCall('+(info.video?'true':'false')+')" aria-label="رد الاتصال">'+ic(info.video?'video':'phone','svg-ic-sm')+'<span>اتصل</span></button>';
  return '<div class="call-log'+(info.missed?' missed':'')+'" data-id="'+esc(x.id)+'" data-type="call"><span class="cl-ic">'+ic(icn,'svg-ic-sm')+'</span>'
    +'<span class="cl-txt"><span>'+title+'</span><small>'+esc(fmtTime(x.created_at))+'</small></span>'+btn+'</div>';
}
function onMsgImgLoad(img){
  var sc=$('msgsScroll');
  if(sc.scrollHeight-sc.scrollTop-sc.clientHeight<img.offsetHeight+220)sc.scrollTop=sc.scrollHeight;
}

/* ---------- Voice note player ---------- */
var vpAudio=null,vpCur=null;
/* «0:12␟fx␟robot»: the length, and the voice it was changed to with the add-on «مغيّر الصوت». Everyone sees that it was changed, with the
   add-on and without it. A voice this version does not know yet has the mask. */
var VOICES={sinjab:'🐿️',amlaq:'🗿',robot:'🤖',game:'🎮',hijaz:'🎤',mega:'📢',radio:'📻',wadi:'🏔️',bahr:'🌊',battery:'🪫',aks:'⏪'};
function fxSay(v){return (VOICES[v]||'🎭')+' صوت معدّل'}
function voiceFx(t){return (/^\d+:\d\d␟fx␟([a-z]{2,10})$/.exec(t||'')||[])[1]||''}
function voicePlayerHTML(x,src){
  var dur=parseDur(x.text),fx=voiceFx(x.text),bars='',seed=hashStr(x.id||x.attachment_url)||7;
  for(var i=0;i<28;i++){seed=(seed*1103515245+12345)&0x7fffffff;bars+='<i style="height:'+(24+(seed%76))+'%"></i>'}
  var enc=!!x._mk;
  return '<div class="vplayer" data-src="'+esc(enc?(src||''):x.attachment_url)+'"'+(enc?' data-e2m="'+esc(x.id)+'"':'')+' data-dur="'+(dur||'')+'">'
    +'<button type="button" class="vp-btn" onclick="vpToggle(this)" aria-label="تشغيل الرسالة الصوتية">'+ic('play')+'</button>'
    +'<div class="vp-body"><div class="vp-wave" onclick="vpSeek(event,this)"><div class="vp-bars">'+bars+'</div><div class="vp-bars fg">'+bars+'</div></div>'
    +'<div class="vp-time">'+(dur?arDigits(fmtDur(dur)):'رسالة صوتية')+'</div>'
    +(fx?'<button type="button" class="vp-fx" onclick="offerAddon(\'voice\',true)">'+fxSay(fx)+'</button>':'')+'</div>'
    +'<button type="button" class="vp-rate'+(vpRate>1?' fast':'')+'" onclick="vpCycleRate()" aria-label="سرعة التشغيل '+vpRateLabel()+'">'+vpRateLabel()+'</button></div>';
}
function vpRender(pl,frac,playing,elapsed){
  if(!pl)return;
  var fg=pl.querySelector('.vp-bars.fg');if(fg)fg.style.clipPath='inset(0 0 0 '+(100-Math.round(Math.max(0,Math.min(1,frac))*100))+'%)';
  var b=pl.querySelector('.vp-btn');
  if(b&&b.dataset.st!==(playing?'1':'0')){b.dataset.st=playing?'1':'0';b.innerHTML=ic(playing?'pause':'play');b.setAttribute('aria-label',playing?'إيقاف':'تشغيل الرسالة الصوتية')}
  var tm=pl.querySelector('.vp-time'),dur=+pl.dataset.dur||0;
  if(tm)tm.textContent=(playing||frac>0)?arDigits(fmtDur(elapsed||0)):(dur?arDigits(fmtDur(dur)):'رسالة صوتية');
}
function vpStop(){
  vpWant++;
  if(vpAudio){try{vpAudio.pause()}catch(e){}}
  if(vpCur)vpRender(vpCur,0,false,0);
  vpAudio=null;vpCur=null;
}
var vpWant=0;
/* One speed for every voice message: normal, one and a half, double. It changes what is playing now, and the next one keeps it. */
var vpRate=1;
function vpRateLabel(){return arDigits(vpRate).replace('.',UI_LANG==='ar'?'٫':'.')+'×'}
function vpSetRate(a){a.defaultPlaybackRate=a.playbackRate=vpRate}       // the default too: loading a sound puts the speed back to it
function vpCycleRate(){
  vpRate=vpRate===1?1.5:vpRate===1.5?2:1;
  if(vpAudio)vpSetRate(vpAudio);
  document.querySelectorAll('.vp-rate').forEach(function(b){
    b.textContent=vpRateLabel();b.classList.toggle('fast',vpRate>1);b.setAttribute('aria-label','سرعة التشغيل '+vpRateLabel());
  });
}
function vpToggle(btn){
  var pl=btn.closest('.vplayer');if(!pl)return;
  if(!pl.dataset.src&&pl.dataset.e2m){
    // A locked voice note: open it on this phone first, then play.
    if(pl.dataset.opening)return;pl.dataset.opening='1';
    vpStop();var tok=++vpWant;
    e2mRowUrl(pl.dataset.e2m).then(function(u){
      delete pl.dataset.opening;pl.dataset.src=u;
      // Play only if nothing else was started meanwhile and the chat is still open.
      if(tok===vpWant&&pl.isConnected)vpToggle(btn);
    },function(){delete pl.dataset.opening;if(tok===vpWant&&pl.isConnected)fileFail('لم نستطع فتح الرسالة الصوتية الآن. حاول مرة أخرى.')});
    return;
  }
  vpWant++;
  if(vpCur===pl&&vpAudio){if(vpAudio.paused)vpAudio.play().catch(function(){vpFail(pl)});else vpAudio.pause();return}
  vpStop();
  var a=new Audio();vpAudio=a;vpCur=pl;a.preload='auto';a.src=pl.dataset.src;
  vpSetRate(a);
  var durOf=function(){return (isFinite(a.duration)&&a.duration>0)?a.duration:(+pl.dataset.dur||0)};
  a.addEventListener('loadedmetadata',function(){if(isFinite(a.duration)&&a.duration>0&&!pl.dataset.dur)pl.dataset.dur=Math.round(a.duration)});
  a.addEventListener('timeupdate',function(){if(vpAudio!==a)return;var d=durOf();vpRender(pl,d?a.currentTime/d:0,!a.paused,a.currentTime)});
  a.addEventListener('play',function(){if(vpAudio===a)vpRender(pl,durOf()?a.currentTime/durOf():0,true,a.currentTime)});
  a.addEventListener('pause',function(){if(vpAudio===a)vpRender(pl,durOf()?a.currentTime/durOf():0,false,a.currentTime)});
  a.addEventListener('ended',function(){if(vpAudio===a){vpRender(pl,0,false,0);vpAudio=null;vpCur=null}});
  a.addEventListener('error',function(){if(vpAudio===a){vpFail(pl);vpRender(pl,0,false,0);vpAudio=null;vpCur=null}});
  a.play().catch(function(){vpFail(pl)});
}
function vpFail(pl){
  var src=pl&&pl.dataset.src;
  if(pl&&pl.dataset.e2m){toast('لم تعمل الرسالة الصوتية على هذا الجهاز.','err');return}
  toast('لم تعمل الرسالة الصوتية على هذا الجهاز.','err',{action:'افتحها',onAction:function(){src=safeUrl(src);if(src)window.open(src,'_blank','noopener')}});
}
function vpSeek(e,wave){
  var pl=wave.closest('.vplayer');
  if(!vpAudio||vpCur!==pl)return;
  var r=wave.getBoundingClientRect(),frac=Math.max(0,Math.min(1,(r.right-e.clientX)/r.width));
  var d=(isFinite(vpAudio.duration)&&vpAudio.duration>0)?vpAudio.duration:(+pl.dataset.dur||0);
  if(d)try{vpAudio.currentTime=frac*d}catch(x){}
}

/* ---------- Realtime for the open chat ---------- */
function listenMsgs(){
  if(msgSub){db.removeChannel(msgSub);msgSub=null}
  newsAt=0;
  var chatId=activeChat;if(!chatId||Offline.on())return;
  msgSub=db.channel('msgs_'+chatId,{config:{broadcast:{self:false}}})
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'chat_id=eq.'+chatId},function(p){Kept.put(p.new,true);E2E.after('c'+chatId,p.new,function(row){if(activeChat===chatId)onMsgInsert(row)})})
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'messages',filter:'chat_id=eq.'+chatId},function(p){Kept.put(p.new);if(p.new&&p.new.view_once&&p.new.vo_seen){if(activeChat===chatId)onMsgUpdate(p.new);return}E2E.after('c'+chatId,p.new,function(row){if(activeChat===chatId)onMsgUpdate(row)})})
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'messages'},function(p){E2E.queue('c'+chatId,function(){if(activeChat!==chatId||!p.old||p.old.id==null)return;goneAt[p.old.id]=Date.now();if(msgRows[p.old.id])removeMsgEl(p.old.id)})})
    .on('broadcast',{event:'typing'},function(p){if(activeChat===chatId)onTypingSignal(p.payload)})
    .on('system',{},function(s){if(activeChat===chatId&&newsBegan(s)){newsAt=Date.now();missedHere()}})
    .subscribe();
  startLiveViewer(chatId);
}
// The open chat: its messages were asked for before its live news began. Is there one that nobody told us about? (app.js: lookForMissed)
var newsAt=0,askedAt=0;
async function missedHere(){
  var chat=activeChat;if(!askedAt||askedAt>newsAt||shownChat!==chat||Offline.on())return;
  askedAt=Date.now();
  if(await anyNewer([chat],newestOf(Object.keys(msgRows).map(function(id){return msgRows[id]})))&&chat===activeChat)loadMsgs({soft:true});
}
function findPendingMatch(row){
  var keys=Object.keys(pendingPayloads);
  for(var i=0;i<keys.length;i++){
    var p=pendingPayloads[keys[i]];
    if(p.adopted||p.failed||p.chat!==row.chat_id)continue;
    if(p.kind==='text'&&(row.msg_type==='text'||row.msg_type==='story_reply')&&p.text===row.text)return keys[i];
    if(p.kind==='ax'&&row.msg_type==='ax'&&p.text===row.text)return keys[i];
    if(p.kind!=='text'&&p.url&&p.url===row.attachment_url)return keys[i];
  }
  return null;
}
function onMsgInsert(row){
  if(!row||!row.id)return;
  cameAt[row.id]=Date.now();
  if(row.msg_type==='timer')onTimerMsg(row);
  if(row.msg_type==='clear')onClearMsg(row);
  if(typeof isClearedRow==='function'&&isClearedRow(row.chat_id||activeChat,row))return;
  if(msgEl(row.id))return;
  if(me&&row.from_user===me.user){
    var tmpId=findPendingMatch(row);
    if(tmpId){
      Unsent.drop(tmpId,pendingPayloads[tmpId]);
      pendingPayloads[tmpId].adopted=row.id;
      var el=msgEl(tmpId);
      msgRows[row.id]=row;delete msgRows[tmpId];
      if(window.Shapes)Shapes.onSent(row);
      if(el)el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);else appendMsg(row,true);
      if(lastRow&&lastRow.id===tmpId)lastRow=row;
      setChatMeta(activeChat,row);
      return;
    }
  }else{
    clearTyping(row.from_user);
    if(document.visibilityState==='visible'&&!(typeof chatMuted==='function'&&chatMuted(activeChat)))playMsgSound();
  }
  appendMsg(row,true);
  setChatMeta(activeChat,row);
  if(!activeIsGroup&&me&&row.from_user!==me.user&&document.visibilityState==='visible')markDel(row.id);
  markChatAsRead(activeChat);
  renderChatSidebarSoon();
}
// When a message with long words changes (it was seen, a reaction), the live news leaves out the words, because they stayed the same.
function stayedSame(row,old){
  Object.keys(old).forEach(function(k){
    var from=/^(reply_|_e2e)/.test(k)?'text':/^_m/.test(k)?'attachment_url':k;     // the column it was made of
    if(!(from in row)&&(from!==k||k[0]!=='_'))row[k]=old[k];
  });
}
function onMsgUpdate(row){
  if(!row||!row.id)return;
  cameAt[row.id]=Date.now();
  if(typeof isClearedRow==='function'&&isClearedRow(row.chat_id||activeChat,row))return;
  var old=msgRows[row.id];
  if(old)stayedSame(row,old);
  msgRows[row.id]=row;
  if((!!(old&&old.pinned))!==(!!row.pinned))refreshPinnedBar(row.chat_id);
  var el=msgEl(row.id);if(!el)return;
  if((row.msg_type||'text')==='call'){el.outerHTML=callLogHTML(row);return}
  if(old&&row.msg_type==='poll'&&(JSON.stringify(old.poll)!==JSON.stringify(row.poll)||JSON.stringify(old.poll_votes||{})!==JSON.stringify(row.poll_votes||{}))){
    if(typeof pollBusy==='object'&&pollBusy[row.id])return;
    el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);return;
  }
  if(old&&row.msg_type==='checklist'&&JSON.stringify(old.cl_ticks||{})!==JSON.stringify(row.cl_ticks||{})){
    el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);return;
  }
  if(old&&old.text===row.text&&old.attachment_url===row.attachment_url){
    var mt=el.querySelector('.meta');
    if(mt&&me&&row.from_user===me.user){var t=mt.querySelector('.tick');if(t)t.outerHTML=tickHTML(row)}
    if(JSON.stringify(reactsOf(old))!==JSON.stringify(reactsOf(row)))refreshReacts(row.id);
    return;
  }
  el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);
}
function takeMsgEl(id){
  Kept.gone(id);goneAt[id]=Date.now();
  var el=msgEl(id);
  if(el){
    var prevEl=el.previousElementSibling,nextEl=el.nextElementSibling;
    el.remove();
    if(prevEl&&prevEl.classList.contains('day-sep')&&(!nextEl||nextEl.classList.contains('day-sep')))prevEl.remove();
  }
  delete msgRows[id];
  recomputeLastRow();
}
function removeMsgEl(id){
  takeMsgEl(id);
  if(activeChat){if(lastRow)chatMeta[activeChat]=lastRow;else delete chatMeta[activeChat];renderChatSidebarSoon()}
}
async function markDel(id){try{await db.from('messages').update({delivered:true}).eq('id',id)}catch(e){}}

/* ---------- Sending (instant bubble, then confirm) ---------- */
function newTmpId(){return 'tmp_'+Date.now()+'_'+Math.random().toString(36).slice(2,7)}
function resolvePending(tmpId,row){
  var p=pendingPayloads[tmpId];delete pendingPayloads[tmpId];
  if(p){Unsent.went(tmpId,p,row);againStep=0}
  if(p&&p.localUrl)setTimeout(function(){try{URL.revokeObjectURL(p.localUrl)}catch(e){}},30000);
  if(row.chat_id)setChatMeta(row.chat_id,row);
  renderChatSidebarSoon();
  if(row.chat_id!==activeChat)return;
  if(typeof isClearedRow==='function'&&isClearedRow(row.chat_id,row)){var te=msgEl(tmpId);if(te)te.remove();delete msgRows[tmpId];if(lastRow&&lastRow.id===tmpId)recomputeLastRow();return}
  var tmpEl=msgEl(tmpId),realEl=msgEl(row.id);
  cameAt[row.id]=Date.now();
  msgRows[row.id]=row;delete msgRows[tmpId];
  if(window.Shapes)Shapes.onSent(row);
  if(realEl){if(tmpEl&&tmpEl!==realEl)tmpEl.remove();if(lastRow&&lastRow.id===tmpId)recomputeLastRow();return}
  if(tmpEl)tmpEl.outerHTML=msgHTML(row,tmpEl.classList.contains('cont'),false);
  else appendMsg(row,false);
  if(lastRow&&lastRow.id===tmpId)lastRow=row;
}
function markFailed(tmpId,quiet){
  var p=pendingPayloads[tmpId];
  if(p&&p.adopted){delete pendingPayloads[tmpId];return}     // it did arrive: we saw it come in, only the answer was lost
  if(p){p.failed=true;Unsent.keepFile(tmpId);renderChatSidebarSoon();if(p.auto&&!p.tap)tryAgainSoon()}
  var row=(p&&p.row)||msgRows[tmpId];
  if(row){
    row._pending=false;row._failed=true;
    var el=msgEl(tmpId),near=isNearBottom();
    if(el){el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);if(near)scrollToBottom(false)}   // the note makes it taller
  }
  if(!quiet)toast(isOffline()?'لا يوجد إنترنت. سنرسل رسالتك عندما يعود.':'لم يتم إرسال الرسالة. اضغط عليها لكي تعيد الإرسال.','err');
}
// It did not go in. If the server answered (not a friend any more, too long), it waits for a tap. If the line broke while the phone
// still says it has internet, nothing went wrong on our side: it waits like a message written without internet, and is tried again
// by itself (tryAgainSoon). Sent again, it finds out first whether it arrived after all (retrySend), so it never goes twice.
function sendFailed(tmpId,r){
  var p=pendingPayloads[tmpId],c=r&&r.error&&r.error.code,lost=!c||/^(PGRST(00|30)|5|08|40)/.test(String(c));
  if(!p||p.adopted||p.no||!lost||isBig(p)){markFailed(tmpId);sendBlockNote(r,tmpId);return}
  var first=!p.again&&!Object.keys(pendingPayloads).some(function(k){return k!==tmpId&&pendingPayloads[k].lost});
  p.auto=true;p.lost=true;markFailed(tmpId,true);
  if(first)toast('لا يوجد إنترنت. سنرسل رسالتك عندما يعود.','err');
}
// A photo, a file or a voice note is sent whole each time: on a weak line it is not tried again and again, only when the internet
// comes back (online), when the app opens, or by a tap.
function isBig(p){return p.kind==='file'||p.kind==='voice'}
// While some wait to go by themselves: tried again now and then, sooner at first, while the app is open. The phone does not always
// say when the internet is back, and a weak line comes and goes without a word.
var againT=null,againStep=0;
function tryAgainSoon(){
  if(againT)return;
  againT=setTimeout(function(){
    againT=null;
    var left=Object.keys(pendingPayloads).some(function(k){var p=pendingPayloads[k];return p.failed&&p.auto&&!p.tap&&!p.adopted&&!isBig(p)});
    if(!left||!me){againStep=0;return}
    if(document.visibilityState==='visible'&&!isOffline())resend(function(p){return p.auto&&!p.tap&&!p.waitKey&&!isBig(p)});
    againStep=Math.min(againStep+1,3);tryAgainSoon();
  },[15000,30000,60000,120000][againStep]);
}
// Not now: there is no internet, or something written before it in this chat still waits for the key and it stands behind it,
// so they arrive in order. Either way it goes by itself later, even if the person has left the chat by then.
var sendingAgain=null;     // the message that is being sent once more, while its new bubble is made
function mustWait(tmpId){
  var p=pendingPayloads[tmpId];
  if(isOffline()){p.auto=true;markFailed(tmpId,true);return true}     // the bubble itself says what it waits for (unsentNote)
  if(sendingAgain||!Object.keys(pendingPayloads).some(function(k){var q=pendingPayloads[k];return q!==p&&q.waitKey&&q.chat===p.chat}))return false;
  p.waitKey=true;p.row._wait=true;markFailed(tmpId,true);
  if(E2E.state()==='needs_key')e2eLockedToast();else E2E.init();   // asks for the key once more now
  return true;
}
// It could not be locked. Without this phone's key it waits here, and goes by itself once the key comes (onKeyState).
// If only the friend's key could not be read, it is like any message that did not go.
function sealFailed(tmpId,e){
  var p=pendingPayloads[tmpId];if(!p)return;
  var locked=!!(e&&e.e2eLocked);
  if(!locked&&!(e&&e.e2eNoKey)){markFailed(tmpId);return}
  var first=!Object.keys(pendingPayloads).some(function(k){return pendingPayloads[k].waitKey});
  p.waitKey=true;p.row._wait=true;markFailed(tmpId,true);
  if(locked)e2eLockedToast();
  else if(first)toast('لا نستطيع تشفير رسالتك الآن. سنرسلها تلقائيًا عندما نستطيع.');
  if(E2E.state()==='ready')onKeyState();   // the key came in the meantime
}
async function retrySend(tmpId,quiet){
  var p=pendingPayloads[tmpId],o,there;if(!p||p.looking)return;
  if(p.sealed){     // it was on its way when the line broke, so it may be there already
    p.looking=true;there=await Unsent.arrived(p);p.looking=false;
    if(pendingPayloads[tmpId]!==p||p.hold)return;
    if(there){resolvePending(tmpId,there);return}
    if(there===null){p.auto=!p.no;markFailed(tmpId,quiet);return}
  }
  delete pendingPayloads[tmpId];
  takeMsgEl(tmpId);
  sendingAgain=p;
  try{
    if(p.kind==='text')return sendTextMessage(p.text,p.chat,p.storyUrl,p.reply,!!p.vo);
    if(p.kind==='file')return sendOneFile(p.file,p.chat,p.reply,!!p.vo,p.row&&isStickerText(p.row.text)?p.row.text:undefined);
    if(p.kind==='voice')return uploadVoice(p.blob,p.dur,p.chat,p.mime,voiceFx(p.row.text));
    if(p.kind==='loc'){o=parseLoc(p.text);return o&&sendLocationMessage(o.lat,o.lng,p.chat)}
    if(p.kind==='checklist'&&typeof sendChecklistPayload==='function'){o=parseChecklist(p.text);return o&&sendChecklistPayload(o,p.chat)}
    if(p.kind==='ax')return sendTyped(p.text,p.chat,p.reply);
  }finally{sendingAgain=null;Unsent.drop(tmpId,p)}
}
// Sends again the ones that fit, in each chat one after the other, so they arrive in the order they were written.
function resend(fits){
  if(isOffline())return;
  Object.keys(pendingPayloads).forEach(function(k){
    var p=pendingPayloads[k];if(!p.failed||!fits(p))return;
    E2E.queue('s'+p.chat,function(){
      if(pendingPayloads[k]!==p||p.hold)return;
      var r=retrySend(k,true);if(p.kind==='file'||p.kind==='voice')return;   // words do not wait for a file before them
      return Promise.race([r,new Promise(function(ok){setTimeout(ok,15000)})]);   // nor for ever behind one that hangs
    });
  });
}
// Back online: every message of the open chat, and from any chat those that were promised to go by themselves.
// Not one that waits for a tap (p.tap): the server refused it, or it is from another day.
function retryFailedSends(){resend(function(p){return p.waitKey?E2E.state()==='ready':!p.tap&&(p.auto||p.chat===activeChat)})}
// This phone's key came, or it is on another phone, or this browser cannot lock at all: tell the messages that wait for it.
var keyStateSeen='';
function onKeyState(){
  var st=E2E.state(),news=st!==keyStateSeen;keyStateSeen=st;
  var ks=Object.keys(pendingPayloads).filter(function(k){return pendingPayloads[k].waitKey});
  if(!ks.length)return;
  if(st==='ready'){resend(function(p){return p.waitKey});return}
  if(!news)return;
  ks.forEach(function(k){
    var p=pendingPayloads[k],el=msgEl(k);
    if(st==='unsupported'){p.waitKey=false;p.row._wait=false}
    if(el)el.outerHTML=msgHTML(p.row,el.classList.contains('cont'),false);
  });
  if(st==='needs_key')e2eLockedToast();
}
/* ---------- Reply to a message (the reference rides inside the sealed text) ---------- */
var pendingReply=null; // {to, snip, chat, who}
function wrapReplyText(to,snip,body){
  return '␞'+String(to)+'␟'+String(snip||'').replace(/[␞␟\r\n]+/g,' ').slice(0,80)+'␟'+String(body==null?'':body);
}
function replySnipOf(row){
  var t=row&&row.msg_type;
  if(t==='image')return isStickerText(row.text)?'✨ ملصق':'📷 صورة';
  if(t==='video')return '🎬 فيديو';
  if(t==='voice')return '🎤 رسالة صوتية';
  if(t==='file')return '📄 '+String(row.text||'ملف');
  if(t==='location')return '📍 موقع';
  if(t==='poll')return row.poll&&row.poll.ev?'📅 '+String(row.poll.q||'موعد'):'📊 تصويت';
  if(t==='evrem')return '⏰ '+String(row.text||'').split('\n')[0].replace(/^⏰\s*/,'');
  if(t==='ax')return Addons.label(row.text);
  var w=String((row&&row.text)||'');if(typeof fmtPlain==='function')w=fmtPlain(w);
  return w.replace(/\s+/g,' ').trim().slice(0,80);
}
function startReply(id){
  var row=msgRows[id];
  if(!row||row._pending||row._failed||isNaN(Number(id)))return;
  if(window.Find)Find.close(id);
  var who=(me&&row.from_user===me.user)?'نفسك':activeIsGroup?shownName(row.from_user):namesByUser[row.from_user]||'صديقك';
  pendingReply={to:String(row.id),snip:replySnipOf(row),chat:activeChat,who:who};
  var bar=$('replyBar');
  if(bar){var w=$('replyBarWho'),s=$('replyBarSnip');if(w)w.textContent='رد على '+who;if(s)setWords(s,pendingReply.snip);bar.classList.remove('hidden')}
  var el=$('i-msg');if(el)el.focus();
}
function clearReply(){pendingReply=null;var bar=$('replyBar');if(bar)bar.classList.add('hidden')}
function takeReply(chatId){
  if(!pendingReply)return null;
  var r=(pendingReply.chat===chatId&&/^[0-9]+$/.test(String(pendingReply.to)))?pendingReply:null;
  clearReply();return r;
}
function ctxReply(){$('ctxMenu').classList.add('hidden');var w=ctxMsg;ctxMsg=null;if(w)startReply(w.dataset.id)}
/* ---- Pinned message: one per chat, both sides see it in a banner (msg_pin RPC) ---- */
var pinnedMsgId=null;
async function ctxPin(){
  $('ctxMenu').classList.add('hidden');
  var w=ctxMsg;ctxMsg=null;
  if(!w)return;
  var id=w.dataset.id,row=msgRows[id];
  if(!row||isNaN(Number(id))||needsNet())return;
  var on=!row.pinned,chatId=activeChat,r;
  try{r=await db.rpc('msg_pin',{p_id:Number(id),p_on:on})}catch(e){r={error:e}}
  if(r&&r.error){
    var m=String(r.error.message||r.error.code||r.error||'');
    if(/msg_pin|PGRST202|does not exist|not found|404/i.test(m))toast('التثبيت غير مفعّل بعد','err');
    else if(/not_allowed/.test(m))toast('لا يمكنك تثبيت هذه الرسالة','err');
    else toast('تعذّر تثبيت الرسالة','err');
    return;
  }
  Object.keys(msgRows).forEach(function(k){if(msgRows[k]&&msgRows[k].chat_id===chatId)msgRows[k].pinned=false});
  if(on&&msgRows[id])msgRows[id].pinned=true;
  refreshPinnedBar(chatId);
  toast(on?'ثُبّتت الرسالة ✓':'أُلغي التثبيت','ok');
}
async function refreshPinnedBar(chatId){
  chatId=chatId||activeChat;
  var bar=$('pinnedBar');if(!bar)return;
  if(!chatId||chatId!==activeChat){bar.classList.add('hidden');pinnedMsgId=null;return}
  var r;
  if(isOffline())r={data:Object.keys(msgRows).filter(function(k){return msgRows[k].pinned}).map(function(k){return Object.assign({},msgRows[k])})};
  else try{r=await db.from('messages').select('id,chat_id,from_user,text,msg_type,attachment_url,created_at,pinned').eq('chat_id',chatId).eq('pinned',true).limit(1)}catch(e){r={error:e}}
  if(chatId!==activeChat)return;
  var row=(r&&!r.error&&r.data&&r.data[0])||null;
  if(!row){bar.classList.add('hidden');pinnedMsgId=null;return}
  if(typeof E2E!=='undefined'){try{await E2E.openRows([row])}catch(e){}}
  if(chatId===activeChat)showPinned(row);
}
function showPinned(row){
  var bar=$('pinnedBar'),tx=$('pinnedBarTxt'),sn=replySnipOf(row),stay=bar.classList.contains('hidden')&&isNearBottom();
  pinnedMsgId=row.id;
  tx.classList.toggle('noi18n',!!sn);setWords(tx,sn||'رسالة مثبّتة');
  bar.classList.remove('hidden');
  if(stay)scrollToBottom(false); /* the bar takes room from the messages: keep the last one in view */
}
function jumpToPinned(){if(pinnedMsgId)jumpToMsg(pinnedMsgId)}
async function unpinCurrent(){
  if(!pinnedMsgId||needsNet())return;
  var id=pinnedMsgId,chatId=activeChat,r;
  try{r=await db.rpc('msg_pin',{p_id:Number(id),p_on:false})}catch(e){r={error:e}}
  if(r&&r.error){toast('تعذّر إلغاء التثبيت','err');return}
  if(msgRows[id])msgRows[id].pinned=false;
  refreshPinnedBar(chatId);
}
/* ---- Edit your own text message (goes through the msg_edit RPC; body stays sealed) ---- */
var editingMsg=null;
function ctxEdit(){
  $('ctxMenu').classList.add('hidden');
  var w=ctxMsg;ctxMsg=null;
  var row=w&&msgRows[w.dataset.id];
  if(!row||!me||row.from_user!==me.user||needsNet())return;
  if(window.Find)Find.close(row.id);
  editingMsg={id:row.id,chatId:activeChat};
  clearReply();if(typeof clearStoryReply==='function')clearStoryReply();
  var el=$('i-msg');if(el){el.value=String(row.text||'');autoGrowComposer();updateMainAct();el.focus();}
  var bar=$('editBar');if(bar)bar.classList.remove('hidden');
}
function cancelEdit(){
  editingMsg=null;
  var bar=$('editBar');if(bar)bar.classList.add('hidden');
  var el=$('i-msg');if(el){el.value='';autoGrowComposer();updateMainAct();}
}
async function doEditSend(em,v){
  var row=msgRows[em.id];
  if(!row){toast('تعذّر تعديل الرسالة','err');return}
  if(v===String(row.text||''))return; // unchanged
  var plain=row.reply_to?wrapReplyText(row.reply_to,row.reply_snip,v):v;
  var sealed;
  try{sealed=await E2E.seal(em.chatId,me.user,'text',plain)}catch(e){toast(e&&e.e2eLocked?'الرسائل المشفّرة مقفلة على هذا الجهاز':'تعذّر تعديل الرسالة','err');return}
  var r;
  try{r=await db.rpc('msg_edit',{p_id:Number(em.id),p_text:sealed})}catch(e){r={error:e}}
  if(r&&r.error){
    var m=String(r.error.message||r.error.code||r.error||'');
    if(/msg_edit|PGRST202|does not exist|not found|404/i.test(m))toast('تعديل الرسائل غير مفعّل بعد','err');
    else if(/not_allowed/.test(m))toast('لا يمكنك تعديل هذه الرسالة','err');
    else toast('تعذّر تعديل الرسالة','err');
    return;
  }
  row.text=v;row.edited_at=(r&&r.data)||new Date().toISOString();
  var el=msgEl(em.id);if(el)el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);
  toast('عُدّلت الرسالة ✓','ok');
}
function jumpToMsg(id){
  if(above.indexOf(String(id))>=0)drawAbove(above.length);
  readerMoved=true;
  var el=msgEl(id);
  if(!el){toast('الرسالة الأصلية غير ظاهرة الآن','');return}
  if(window.Shapes)Shapes.wake();
  try{el.scrollIntoView({behavior:'smooth',block:'center'})}catch(e){el.scrollIntoView()}
  var b=el.querySelector('.bub');if(b){b.classList.remove('flash');void b.offsetWidth;b.classList.add('flash')}
}

/* ---------- «ملفاتي» menu (file / location / game / poll / screen) ---------- */
function openAttachMenu(e){
  if(e&&e.stopPropagation)e.stopPropagation();
  var m=$('attachMenu');if(!m)return;
  /* Show each item only where it works: a poll needs a group, screen-share a one-to-one call,
     and sharing a game needs a real (non-guest) account. */
  var grp=!!activeIsGroup, guest=!!isGuestMode;
  var amG=$('amGame');if(amG)amG.style.display=guest?'none':'';
  var amP=$('amPoll');if(amP)amP.style.display=(grp&&!guest)?'':'none';
  var amE=$('amEvent');if(amE)amE.style.display=(grp&&!guest)?'':'none';
  var amC=$('amSched');if(amC)amC.style.display=(guest||isSavedChat(activeChat))?'none':'';
  var amQ=$('amQuick');if(amQ)amQ.style.display=guest?'none':'';
  var amS=$('amScreen');if(amS)amS.style.display=(!grp&&callConnected&&activeCallPeerCode===activeFCode&&canShareScreen())?'':'none';
  var amV=$('amViewOnce');if(amV)amV.style.display=(grp||guest)?'none':''; // view-once: 1:1 only
  m.querySelectorAll('.ax-item').forEach(function(b){b.remove()});
  m.insertAdjacentHTML('beforeend',Addons.items('attach').map(function(x){
    return '<button type="button" class="ctx-item ax-item" role="menuitem" onclick="closeAttachMenu();Addons.open('+jsq(x.addon)+',\'attach\')">'+x.pic+'<span>'+esc(x.label)+'</span></button>'}).join(''));
  m.classList.remove('hidden');
  var b=$('attachBtn').getBoundingClientRect(),mw=m.offsetWidth||220,mh=m.offsetHeight||110;
  m.style.left=Math.max(8,Math.min(b.left,window.innerWidth-mw-8))+'px';
  m.style.top=Math.max(8,b.top-mh-8)+'px';
}
function closeAttachMenu(){var m=$('attachMenu');if(m)m.classList.add('hidden')}
/* Share a game from inside a chat: pick a game, and the invite goes straight to the chat partner. */
function shareGameFromChat(){
  if(isGuestMode){toast('سجّل دخولك أولًا لمشاركة لعبة','err');return}
  // Groups / no friend open the store normally; a 1:1 opens it in "share to this friend" mode.
  if(activeIsGroup||!activeFCode||typeof openGamesModal!=='function'||typeof CHALLENGE_GAMES!=='object'||typeof inviteFriendToGame!=='function'){
    if(typeof openGamesModal==='function')openGamesModal();return;
  }
  gmShareToFriend=activeFCode;
  gamesBrowseAll=false;
  if(typeof storeSetStoreTab==='function')storeSetStoreTab('games');     // it may have been left on the add-ons
  if(typeof showGamesStep==='function')showGamesStep('store');
  if(typeof showModal==='function')showModal('gamesModal');
}

/* ---------- Share location: one-time pin, or a time-limited live stream ---------- */
function rnd5(n){return Math.round(n*1e5)/1e5}
function geoErrMsg(err){return err&&err.code===1?'لم يُسمح بالوصول إلى موقعك. فعّل إذن الموقع لهذا الموقع من إعدادات المتصفح ثم حاول ثانية':'تعذّر تحديد موقعك، حاول مرة أخرى'}
function shareLocation(){
  if(!activeChat)return;
  if(!navigator.geolocation){toast('جهازك لا يدعم تحديد الموقع','err');return}
  if(liveShare&&liveShare.chatId===activeChat){toast('أنت تشارك موقعك مباشرةً الآن','');return}
  uiDialog({title:'مشاركة موقعك',text:'تُرسل موقعك الحالي مرة واحدة، أو بثًّا حيًّا يتحدّث لحظة بلحظة ويمكنك إيقافه متى شئت. كله مشفّر مثل رسائلك.',icon:'pin',okText:'موقعي الآن',altText:'بثّ حيّ',cancelText:'إلغاء'}).then(function(v){
    if(!v)return;
    if(v==='alt'){
      askShareMins().then(function(m){if(m)startLiveShare(m)});
      return;
    }
    toast('أحدّد موقعك…','');
    navigator.geolocation.getCurrentPosition(function(pos){
      sendLocationMessage(rnd5(pos.coords.latitude),rnd5(pos.coords.longitude));
    },function(err){
      toast(geoErrMsg(err),'err');
    },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  });
}
// This text was written on another phone, so nothing but numbers comes out of here (the card is built from them).
function parseLoc(t){
  try{var o=JSON.parse(t);if(o&&typeof o.lat==='number'&&typeof o.lng==='number')return {lat:o.lat,lng:o.lng,live:o.live?1:0,until:Number(o.until)||0}}catch(e){}
  return null;
}

/* How long a live share runs: 15 minutes, an hour, or 8 hours (a day out). Never without an end, and the bar at the top says
   for as long as it runs that the location is shared (drawLocBar). Resolves with the minutes, or 0. */
var pickedMins=0;
function askShareMins(){
  pickedMins=0;
  var p=uiDialog({title:'مدّة البثّ الحيّ',icon:'pin',cancelText:'رجوع',
    html:'<p>لأيّ مدّة يرى صديقك موقعك مباشرةً؟ يمكنك الإيقاف قبل انتهاء المدّة.</p><div class="dur-picks">'
      +[[15,'١٥ دقيقة'],[60,'ساعة واحدة'],[480,'٨ ساعات']].map(function(x){return '<button type="button" class="m-btn tonal lg full" onclick="pickedMins='+x[0]+';dlgAnswer(true)">'+x[1]+'</button>'}).join('')+'</div>'});
  $('dlgOk').classList.add('hidden');     // the three choices are the answer. The next dialog shows it again (uiDialog sets its class)
  return p.then(function(ok){return ok?pickedMins:0});
}
/* «تنتهي بعد ٤٠ دقيقة», «تنتهي بعد ٣ ساعات» */
function shareLeftText(until){
  var m=Math.max(1,Math.ceil((until-Date.now())/60000)),h;
  if(m===1)return 'تنتهي بعد دقيقة';
  if(m===2)return 'تنتهي بعد دقيقتين';
  if(m<=10)return 'تنتهي بعد '+arDigits(m)+' دقائق';
  if(m<60)return 'تنتهي بعد '+arDigits(m)+' دقيقة';
  h=Math.round(m/60);
  if(h===1)return 'تنتهي بعد ساعة';
  if(h===2)return 'تنتهي بعد ساعتين';
  return 'تنتهي بعد '+arDigits(h)+' ساعات';
}
/* The bar under the top of the app, for as long as a live share of mine runs: with whom, until when, and «إيقاف» */
var locBarTimer=null;
function drawLocBar(){
  var b=$('locBar');if(!b)return;
  var s=liveShare||((function(){var x=readLiveStore();return x&&Number(x.until)>Date.now()?{chatId:x.chatId,msgId:x.msgId,until:Number(x.until)}:null})());
  if(!s||!me){b.classList.add('hidden');clearInterval(locBarTimer);locBarTimer=null;return}
  var code=myFriends.filter(function(c){return cid(me.code,c)===s.chatId})[0],nm=(code&&namesByCode[code])||'صديق';
  b.innerHTML='<span class="llv-dot"></span><span class="lb-tx"><span>تشارك موقعك مع</span> <b class="noi18n"'+dirAttr(nm)+'>'+esc(nm)+'</b> · <span>'+esc(shareLeftText(Number(s.until)))+'</span></span>'
    +'<button type="button" class="m-btn danger sm" onclick="stopMyShare('+jsq(String(s.msgId))+')">إيقاف</button>';
  b.classList.remove('hidden');
  if(!locBarTimer)locBarTimer=setInterval(drawLocBar,30000);
}
/* While I share, the friends who share with me are looked at too, on this phone only: «… بالقرب منك» (js/friendmap.js) */
function nearWatch(on){
  if(!on){if(window.FriendMap&&FriendMap.watch)FriendMap.watch(false);return}
  if(window.FriendMap&&FriendMap.watch){FriendMap.watch(true);return}
  loadScript([fileUrl('js/friendmap.js')],function(){if(window.FriendMap&&FriendMap.watch&&liveShare)FriendMap.watch(true)});
}

/* ----- Live location: the stream rides on a Supabase broadcast channel, so nothing
   is written to the database per update and no movement trail is ever stored. Only
   the "started" message is saved; each position is sealed like the chat's content. ----- */
var liveShare=null;   // sender: {chatId,until,msgId,ch,watchId,timer,lastSent}
var liveViewer=null;  // receiver: {chatId,ch}
var liveSweepTimer=null;
var liveEnded=Object.create(null); // msgIds known truly ended this session (stop/llend/expiry) — sticky
var LIVE_HB_MS=8000;     // sender re-sends its last position this often, so a still sender keeps "pinging"
var LIVE_STALE_MS=22000; // receiver ends a live card after this long with no position packet (then revives on a fresh one)
function liveTopic(chatId){return 'llv_'+chatId}
/* We remember an active share (its id + end time) so the sender can still stop it,
   or resume it, after leaving the chat or reloading — the in-memory state is gone then. */
var LIVE_STORE_KEY='ourchat.liveshare.v1';
function saveLiveStore(chatId,msgId,until){try{localStorage.setItem(LIVE_STORE_KEY,JSON.stringify({chatId:chatId,msgId:String(msgId),until:Number(until)||0}))}catch(e){}}
function clearLiveStore(){try{localStorage.removeItem(LIVE_STORE_KEY)}catch(e){}}
function readLiveStore(){try{var s=JSON.parse(localStorage.getItem(LIVE_STORE_KEY)||'null');return (s&&s.chatId&&s.msgId)?s:null}catch(e){return null}}
function isMyActiveShare(id){id=String(id);if(liveShare&&String(liveShare.msgId)===id)return true;var s=readLiveStore();return !!(s&&String(s.msgId)===id&&Number(s.until)>Date.now())}
/* A share that was truly ended (stop/llend/expiry) is remembered across reloads too, so its
   card never comes back to life: liveEnded lives only in memory, but until is saved in the
   message, so after a reload an un-expired-but-stopped card would otherwise look live again. */
var LIVE_ENDED_KEY='ourchat.liveended.v1';
function loadEndedStore(){try{var o=JSON.parse(localStorage.getItem(LIVE_ENDED_KEY)||'{}');return (o&&typeof o==='object'&&!Array.isArray(o))?o:{}}catch(e){return {}}}
function pruneEnded(o){var now=Date.now();Object.keys(o).forEach(function(k){var u=Number(o[k])||0;if(u>0&&u<now-600000)delete o[k]});var keys=Object.keys(o);if(keys.length>60)keys.slice(0,keys.length-60).forEach(function(k){delete o[k]});return o}
function recordEndedPersist(id,until){if(id==null)return;try{var o=loadEndedStore();o[String(id)]=Number(until)||0;pruneEnded(o);localStorage.setItem(LIVE_ENDED_KEY,JSON.stringify(o))}catch(e){}}
function seedEndedFromStore(){try{var o=loadEndedStore();Object.keys(o).forEach(function(k){liveEnded[k]=1})}catch(e){}}
seedEndedFromStore();
async function startLiveShare(mins,to){     // to: a chat that is not the open one (js/friendmap.js)
  var chatId=to||activeChat;if(!chatId||!me)return;
  if(!navigator.geolocation){toast('جهازك لا يدعم تحديد الموقع','err');return}
  toast('أبدأ البثّ الحيّ…','');
  navigator.geolocation.getCurrentPosition(async function(pos){
    var lat=rnd5(pos.coords.latitude),lng=rnd5(pos.coords.longitude);
    var until=Date.now()+mins*60000,payload=JSON.stringify({lat:lat,lng:lng,live:1,until:until});
    var tmpId=newTmpId();
    var row={id:tmpId,chat_id:chatId,from_user:me.user,text:payload,msg_type:'location',delivered:false,created_at:new Date().toISOString(),_pending:true};
    pendingPayloads[tmpId]={kind:'loc',text:payload,chat:chatId,row:row};
    if(chatId===activeChat)appendMsg(row,true);
    if(mustWait(tmpId))return;
    pingPresence();
    var sealed;
    try{sealed=await E2E.seal(chatId,me.user,'location',payload)}catch(e){sealFailed(tmpId,e);return}
    var ins;
    try{ins=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:'location'}).select().single()}catch(e){ins={error:e}}
    if(!pendingPayloads[tmpId])return;
    if(ins.error||!ins.data){markFailed(tmpId);sendBlockNote(ins);return}
    var done=E2E.adopt(ins.data,payload);
    resolvePending(tmpId,done);
    beginLiveShare(chatId,String(done.id),until,lat,lng);
    toast('بدأ البثّ الحيّ. تستطيع الإيقاف من البطاقة في أي وقت.','');
  },function(err){
    toast(geoErrMsg(err),'err');
  },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
function beginLiveShare(chatId,msgId,until,lat0,lng0){
  stopLiveShareQuiet();
  if(liveViewer&&liveViewer.chatId===chatId)stopLiveViewer(); // avoid a duplicate topic on our own client
  var ch=db.channel(liveTopic(chatId),{config:{broadcast:{self:false}}});
  try{ch.subscribe()}catch(e){}
  liveShare={chatId:chatId,until:until,msgId:String(msgId),ch:ch,watchId:null,timer:null,hb:null,lastSent:0,lat:lat0,lng:lng0};
  saveLiveStore(chatId,msgId,until);
  liveSend(lat0,lng0,true);
  updateLiveCard(msgId,lat0,lng0);
  liveShare.watchId=navigator.geolocation.watchPosition(function(pos){
    var lat=rnd5(pos.coords.latitude),lng=rnd5(pos.coords.longitude);
    liveSend(lat,lng,false);updateLiveCard(msgId,lat,lng);
  },function(e){},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
  // heartbeat: keep pinging the last position even while standing still, so the other
  // side can tell "still live" from "stopped/lost" and end the card on its own.
  liveShare.hb=setInterval(function(){if(liveShare)liveSend(liveShare.lat,liveShare.lng,true)},LIVE_HB_MS);
  liveShare.timer=setTimeout(function(){stopLiveShare()},Math.max(1000,until-Date.now()));
  startLiveSweep();
  drawLocBar();nearWatch(true);
}
async function liveSend(lat,lng,force){
  if(!liveShare||!liveShare.ch||!me)return;
  liveShare.lat=lat;liveShare.lng=lng;
  var now=Date.now();if(!force&&now-liveShare.lastSent<6000)return;liveShare.lastSent=now;
  var payload=JSON.stringify({lat:lat,lng:lng,ts:now});
  var body;try{body=await E2E.seal(liveShare.chatId,me.user,'liveloc',payload)}catch(e){body=null}
  if(body==null)return;
  try{liveShare.ch.send({type:'broadcast',event:'llp',payload:{id:liveShare.msgId,from:me.user,b:body}})}catch(e){}
}
function stopLiveShareQuiet(){
  clearLiveStore();drawLocBar();nearWatch(false);
  if(!liveShare)return;var ls=liveShare;liveShare=null;
  if(ls.watchId!=null)try{navigator.geolocation.clearWatch(ls.watchId)}catch(e){}
  if(ls.hb)clearInterval(ls.hb);
  if(ls.timer)clearTimeout(ls.timer);
  if(ls.ch)try{db.removeChannel(ls.ch)}catch(e){}
  return ls;
}
async function stopLiveShare(){
  if(!liveShare)return;var ls=liveShare;liveShare=null;
  if(ls.watchId!=null)try{navigator.geolocation.clearWatch(ls.watchId)}catch(e){}
  if(ls.hb)clearInterval(ls.hb);
  if(ls.timer)clearTimeout(ls.timer);
  markLiveEnded(ls.msgId);
  clearLiveStore();
  liveEndOnServer(ls.msgId);
  drawLocBar();nearWatch(false);
  toast('أوقفت مشاركة موقعك','');
  // Flush the "ended" signal to the other side BEFORE tearing down the channel;
  // removing the channel first aborts the push, so their card would stay "live".
  if(ls.ch){
    var end={type:'broadcast',event:'llend',payload:{id:ls.msgId,from:me&&me.user}};
    try{await ls.ch.send(end)}catch(e){}
    try{await ls.ch.send(end)}catch(e){}
    try{db.removeChannel(ls.ch)}catch(e){}
  }
  if(activeChat===ls.chatId)startLiveViewer(ls.chatId);
}
/* The end is written on the message too, so that a phone that was not listening (its app was closed, or the friends map opens later)
   does not show the share as running until its time is up. A phone whose server does not have live_loc_end yet only misses that. */
function liveEndOnServer(id){if(db&&me&&isReal(id))db.rpc('live_loc_end',{p_id:Number(id)}).then(function(){},function(){})}
/* Stop my own share from its card. Works whether or not the in-memory share
   survived (after a reload it hasn't): then we end the stored share directly. */
function stopMyShare(id){
  id=String(id);
  if(liveShare&&String(liveShare.msgId)===id){stopLiveShare();return}
  var s=readLiveStore();
  var chatId=(s&&String(s.msgId)===id&&s.chatId)||activeChat;
  toast('أوقفت مشاركة موقعك','');
  endStoredShareNow({chatId:chatId,msgId:id,until:(s&&s.until)||0});
}
async function endStoredShareNow(s){
  if(!s||!s.msgId)return;
  clearLiveStore();
  markLiveEnded(s.msgId); // sticky: can't be revived, and updates the card if it's on screen
  liveEndOnServer(s.msgId);
  drawLocBar();nearWatch(false);
  if(!s.chatId||!db||!me)return;
  try{
    var ch=db.channel(liveTopic(s.chatId),{config:{broadcast:{self:false}}});
    try{ch.subscribe()}catch(e){}
    var end={type:'broadcast',event:'llend',payload:{id:String(s.msgId),from:me.user}};
    setTimeout(async function(){ // let the socket connect before pushing, else the end is dropped
      try{await ch.send(end)}catch(e){}
      try{await ch.send(end)}catch(e){}
      try{db.removeChannel(ch)}catch(e){}
    },900);
  }catch(e){}
}
/* On boot: a share we left running keeps its promise — resume broadcasting (which also
   brings the «إيقاف» button back on the card). If we can't get a location, end it cleanly. */
function resumeLiveShareFromStore(){
  if(!me||!db||!navigator.geolocation)return;
  var s=readLiveStore();if(!s)return;
  if(liveEnded[String(s.msgId)]){clearLiveStore();return}             // it was stopped/ended — never bring it back
  if(liveShare&&String(liveShare.msgId)===String(s.msgId))return;     // already live
  if(Date.now()>=Number(s.until)){endStoredShareNow(s);return}        // expired while the app was closed
  navigator.geolocation.getCurrentPosition(function(pos){
    var s2=readLiveStore();if(!s2||String(s2.msgId)!==String(s.msgId))return; // stopped meanwhile
    if(Date.now()>=Number(s2.until)){endStoredShareNow(s2);return}
    beginLiveShare(s2.chatId,String(s2.msgId),Number(s2.until),rnd5(pos.coords.latitude),rnd5(pos.coords.longitude));
  },function(err){ endStoredShareNow(s); },{enableHighAccuracy:true,timeout:15000,maximumAge:60000});
}
/* ----- receiver side ----- */
function startLiveViewer(chatId){
  if(!chatId)return;
  if(liveShare&&liveShare.chatId===chatId)return; // we're the sender here; our own card updates directly
  if(liveViewer&&liveViewer.chatId===chatId)return;
  stopLiveViewer();
  var ch=db.channel(liveTopic(chatId),{config:{broadcast:{self:false}}});
  ch.on('broadcast',{event:'llp'},function(p){onLivePacket(chatId,p.payload)})
    .on('broadcast',{event:'llend'},function(p){if(p&&p.payload)markLiveEnded(p.payload.id)})
    .subscribe();
  liveViewer={chatId:chatId,ch:ch};
  startLiveSweep();
}
function stopLiveViewer(){if(liveViewer){try{db.removeChannel(liveViewer.ch)}catch(e){}liveViewer=null}}
async function onLivePacket(chatId,pl){
  if(!pl||!pl.b||(me&&pl.from===me.user))return;
  var txt;
  try{txt=E2E.isLocked(pl.b)?await E2E.openSealed(chatId,pl.from,'liveloc',pl.b):pl.b}catch(e){return}
  var o=parseLoc(txt);if(!o)return;
  // A fresh packet revives a card that was ended only by a stale timeout (never one truly stopped).
  if(!liveEnded[String(pl.id)]){
    var el0=pl.id!=null?msgEl(pl.id):null,c0=el0&&el0.querySelector('.loc-card.live.ended'),u0=c0?Number(c0.dataset.until)||0:0;
    if(c0&&u0&&Date.now()<u0)c0.outerHTML=liveLocHTML(pl.id,o.lat,o.lng,u0,false);
  }
  updateLiveCard(pl.id,o.lat,o.lng);
  var el=pl.id!=null?msgEl(pl.id):null,card=el&&el.querySelector('.loc-card.live');
  if(card)card.dataset.seen=String(Date.now());
  startLiveSweep();
}
/* ----- the live card in the bubble ----- */
function liveLocHTML(id,lat,lng,until,mine){
  var ended=!(until&&Date.now()<until)||!!liveEnded[String(id)];
  var href='https://www.google.com/maps?q='+lat+','+lng;
  var sharing=!!(mine&&isMyActiveShare(id)&&!ended);
  var title=ended?'انتهت المشاركة الحيّة':'مشاركة حيّة';
  var sub=ended?'افتح آخر موقع':(mine?'تشارك موقعك الآن':'يتحدّث لحظيًا');
  return '<div class="loc-card live'+(ended?' ended':'')+'" data-llv="'+esc(String(id))+'" data-until="'+(until||0)+'" data-seen="'+Date.now()+'">'
    +'<a class="loc-face" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+ic('pin','loc-pin')
    +'<span class="loc-tx"><b>'+(ended?'':'<span class="llv-dot"></span>')+esc(title)+'</b><small class="loc-open">'+esc(sub)+'</small></span></a>'
    +(sharing?'<button type="button" class="llv-stop" onclick="stopMyShare(\''+String(id)+'\')">إيقاف</button>':'')+'</div>';
}
function updateLiveCard(id,lat,lng){
  var el=id!=null?msgEl(id):null;if(!el)return;
  var card=el.querySelector('.loc-card.live');if(!card||card.classList.contains('ended'))return;
  if(lat!=null&&lng!=null){var a=card.querySelector('.loc-face');if(a)a.href='https://www.google.com/maps?q='+lat+','+lng}
}
function markLiveEnded(id,sticky){
  var el=id!=null?msgEl(id):null;
  var card=el&&el.querySelector('.loc-card.live');
  if(id!=null&&sticky!==false){ // sticky end (stop/llend/expiry) can't be revived, even after a reload; stale end can
    liveEnded[String(id)]=1;
    recordEndedPersist(id,(card&&Number(card.dataset.until))||(Date.now()+3600000));
  }
  if(!card||card.classList.contains('ended'))return;
  card.classList.add('ended');
  var dot=card.querySelector('.llv-dot');if(dot)dot.remove();
  var b=card.querySelector('.loc-tx b');if(b)b.textContent='انتهت المشاركة الحيّة';
  var s=card.querySelector('.loc-open');if(s)s.textContent='افتح آخر موقع';
  var st=card.querySelector('.llv-stop');if(st)st.remove();
}
function startLiveSweep(){
  if(liveSweepTimer)return;
  liveSweepTimer=setInterval(function(){
    var now=Date.now(),cards=document.querySelectorAll('.loc-card.live:not(.ended)'),any=false;
    for(var i=0;i<cards.length;i++){
      var c=cards[i],w=c.closest('.mwrap'),id=w&&w.dataset.id;
      var mineActive=liveShare&&String(liveShare.msgId)===String(id); // our own active share updates its own card
      var u=Number(c.dataset.until)||0;
      if(u&&now>=u){markLiveEnded(id);continue}                       // time's up: a real end
      if(!mineActive){var seen=Number(c.dataset.seen)||0;if(seen&&now-seen>LIVE_STALE_MS){markLiveEnded(id,false);continue}} // no packets: stale end (revivable)
      any=true;
    }
    if(!any&&!liveShare){clearInterval(liveSweepTimer);liveSweepTimer=null}
  },5000);
}
async function sendLocationMessage(lat,lng,chatId){
  chatId=chatId||activeChat;
  if(!chatId||!me||typeof lat!=='number'||typeof lng!=='number')return;
  var tmpId=newTmpId(),payload=JSON.stringify({lat:lat,lng:lng});
  var row={id:tmpId,chat_id:chatId,from_user:me.user,text:payload,msg_type:'location',delivered:false,created_at:new Date().toISOString(),_pending:true};
  pendingPayloads[tmpId]={kind:'loc',text:payload,chat:chatId,row:row};
  Unsent.keep(tmpId);
  if(chatId===activeChat){appendMsg(row,true);playSentSound(chatId)}
  if(mustWait(tmpId))return;
  pingPresence();
  var sealed;
  try{sealed=await E2E.seal(chatId,me.user,'location',payload)}catch(e){sealFailed(tmpId,e);return}
  Unsent.onWay(tmpId,sealed);
  var ins;
  try{ins=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:'location'}).select().single()}catch(e){ins={error:e}}
  if(!pendingPayloads[tmpId])return;
  if(ins.error||!ins.data){sendFailed(tmpId,ins);return}
  resolvePending(tmpId,E2E.adopt(ins.data,payload));
}

function send(){
  var el=$('i-msg'),v=el.value.trim();
  if(!v||!activeChat||editingMsg&&needsNet())return;
  el.value='';autoGrowComposer();updateMainAct();clearDraft();hideEmoji();dismissChatFirstHint();
  lastTypingSent=0;
  if(editingMsg){var em=editingMsg;cancelEdit();doEditSend(em,v);return}
  if(typeof window.onBeforeSendText==='function'&&window.onBeforeSendText(v,activeChat)===true)return;
  var sr=pendingStoryReply;
  if(sr&&me&&activeChat===cid(me.code,sr.code)){clearStoryReply();clearReply();sendTextMessage(v,null,sr.url);return}
  sendTextMessage(v,null,null,takeReply(activeChat));
}
async function sendTextMessage(v,chatId,storyUrl,replyInfo,once){   // once: sent again, and it was (not) a view-once message
  chatId=chatId||activeChat;
  if(!v||!chatId||!me)return false;
  var tmpId=newTmpId(),mType=storyUrl?'story_reply':'text';
  var rep=(!storyUrl&&replyInfo&&replyInfo.to)?replyInfo:null;
  var plain=rep?wrapReplyText(rep.to,rep.snip,v):v;
  var vo=once!==undefined?once:(mType==='text'&&typeof voTakeArmed==='function')?voTakeArmed(chatId):false;
  var row={id:tmpId,chat_id:chatId,from_user:me.user,text:v,msg_type:mType,delivered:false,created_at:new Date().toISOString(),_pending:true};
  if(vo)row.view_once=true;
  if(storyUrl)row.attachment_url=storyUrl;
  if(rep){row.reply_to=String(rep.to);row.reply_snip=rep.snip}
  pendingPayloads[tmpId]={kind:'text',text:v,chat:chatId,storyUrl:storyUrl||'',reply:rep,vo:vo,row:row};
  Unsent.keep(tmpId);
  if(chatId===activeChat){appendMsg(row,true);playSentSound(chatId)}
  if(mustWait(tmpId))return false;
  pingPresence();
  var ins,sealed;
  try{sealed=await E2E.seal(chatId,me.user,mType,plain)}catch(e){sealFailed(tmpId,e);return false}
  var insRow={chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:mType};
  if(vo)insRow.view_once=true;
  var named=typeof mentionsFor==='function'?mentionsFor(chatId,v):null;if(named)insRow.mentions=named;
  if(storyUrl)insRow.attachment_url=storyUrl;
  Unsent.onWay(tmpId,sealed);
  try{ins=await db.from('messages').insert(insRow).select().single()}catch(e){ins={error:e}}
  if(!pendingPayloads[tmpId])return false;
  if(ins.error||!ins.data){sendFailed(tmpId,ins);return false}
  resolvePending(tmpId,E2E.adopt(ins.data,plain));
  return true;
}
// What an add-on sends (js/addons.js). It is locked, kept and sent again like any other message: the server only knows that its type is «ax».
async function sendTyped(plain,chatId,replyInfo){
  chatId=chatId||activeChat;
  if(!plain||!chatId||!me)return false;
  var tmpId=newTmpId(),rep=replyInfo&&replyInfo.to?replyInfo:null;
  var full=rep?wrapReplyText(rep.to,rep.snip,plain):plain;
  var row={id:tmpId,chat_id:chatId,from_user:me.user,text:plain,msg_type:'ax',delivered:false,created_at:new Date().toISOString(),_pending:true};
  if(rep){row.reply_to=String(rep.to);row.reply_snip=rep.snip}
  pendingPayloads[tmpId]={kind:'ax',text:plain,chat:chatId,reply:rep,row:row};
  Unsent.keep(tmpId);
  if(chatId===activeChat){appendMsg(row,true);playSentSound(chatId)}
  if(mustWait(tmpId))return false;
  pingPresence();
  var ins,sealed;
  try{sealed=await E2E.seal(chatId,me.user,'ax',full)}catch(e){sealFailed(tmpId,e);return false}
  Unsent.onWay(tmpId,sealed);
  try{ins=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:'ax'}).select().single()}catch(e){ins={error:e}}
  if(!pendingPayloads[tmpId])return false;
  if(ins.error||!ins.data){sendFailed(tmpId,ins);return false}
  resolvePending(tmpId,E2E.adopt(ins.data,full));
  return true;
}
// From the panel of an add-on (ctx.send in js/addons.js): to the open chat, as an answer if one was started
function sendAx(what,move,chatId){
  hideEmoji();chatId=chatId||activeChat;var rep=takeReply(chatId);
  return what instanceof Blob?sendSticker(what,move,chatId,rep):sendTyped(what,chatId,rep);
}

/* ---------- Stickers that a person made (the add-on «ملصقاتي», addons/mystickers) ----------
   One is a picture whose words are a mark: words ␟stkp ␟ how it moves. So it is sent and locked like any picture. Everyone sees it as a sticker,
   with or without the add-on, and also when the add-on is not there any more. */
var STK=/^[^␟]{0,40}␟stkp(?:␟([a-z]{3,10}))?$/;
function isStickerText(t){return STK.test(t||'')}
function sendSticker(pic,move,chatId,rep){
  var x=/^image\/(png|gif|webp)$/.exec(pic.type);
  return sendOneFile(new File([pic],'sticker.'+(x?x[1]:'webp'),{type:pic.type}),chatId,rep,false,'✨ ملصق␟stkp'+(move?'␟'+move:''));
}
function stickerHTML(id,url,move){
  if(!url)e2mHydrateSoon();
  return '<button type="button" class="img-open stk-open" data-src="'+esc(url)+'"'+(url?'':' data-e2m="'+id+'"')+' aria-label="ملصق">'
    +'<img class="ax-stk"'+(url?' src="'+esc(url)+'"':'')+' alt="" width="160" height="160" decoding="async" onload="stkCame(this,\''+(move||'')+'\')"></button>';
}
/* How a still one moves (the motion is chosen by its maker, so every phone shows it): 4 at most in the app, the newest first; a round of some
   2.5 s, a rest of 2, six rounds each time it comes; out of sight or off the page, it stops at once. Only transform and opacity move. */
var STK_EYES=[[37,42],[63,42]],STK_TOP=[50,12];     // eyes and top of the head, in % (the editor's guide)
var STK_E={io:'ease-in-out',out:'cubic-bezier(.2,.8,.3,1)',back:'cubic-bezier(.34,1.56,.64,1)'};
// ms, o: the point it turns on, e: easing, k: [offset, transform, opacity], once, fx: what goes with it
var STK_MOVES={
  bounce:{ms:1100,o:'50% 100%',k:[[0,'none'],[.35,'translateY(-12%)'],[.55,'scale(1.05,.95)'],[1,'none']]},
  pulse:{ms:1200,k:[[0,'none'],[.5,'scale(1.1)'],[1,'none']]},
  spin:{ms:2400,e:'linear',k:[[0,'rotate(0deg)'],[1,'rotate(360deg)']]},
  shake:{ms:900,k:[[0,'none'],[.2,'translateX(-5%) rotate(-3deg)'],[.4,'translateX(5%) rotate(3deg)'],[.6,'translateX(-5%) rotate(-3deg)'],[.8,'translateX(5%) rotate(3deg)'],[1,'none']]},
  float:{ms:2400,k:[[0,'none'],[.5,'translateY(-7%)'],[1,'none']]},
  wiggle:{ms:1400,o:'50% 90%',k:[[0,'none'],[.25,'rotate(-9deg)'],[.5,'none'],[.75,'rotate(9deg)'],[1,'none']]},
  laugh:{ms:900,o:'50% 100%',e:STK_E.out,k:[[0,'none'],[.18,'scale(1.08,.9)'],[.4,'translateY(-7%) scale(.95,1.06)'],[.62,'scale(1.04,.96)'],[.8,'translateY(-2%)'],[1,'none']],fx:'laugh'},
  cry:{ms:1600,o:'50% 100%',k:[[0,'none'],[.1,'translateX(-1.5%)'],[.2,'translateX(1.5%)'],[.3,'translateX(-1.5%)'],[.4,'translateX(1.5%)'],[.5,'none'],[1,'none']],fx:'cry'},
  hearteyes:{ms:1000,k:[[0,'none'],[.3,'scale(1.05)'],[.5,'none'],[.7,'scale(1.04)'],[1,'none']],fx:'hearteyes'},
  mindblown:{ms:2000,o:'50% 100%',k:[[0,'none'],[.1,'translateX(-1%)'],[.2,'translateX(1.5%)'],[.3,'translateX(-2.5%)'],[.4,'translateX(3.5%)'],[.5,'translateX(-4.5%)'],[.58,'none'],[.7,'translateY(-10%) scale(1.06)'],[.85,'none'],[1,'none']],fx:'mindblown'},
  shock:{ms:1300,o:'50% 100%',k:[[0,'none'],[.1,'translateY(-9%) scale(1.15)'],[.22,'scale(1.1)'],[.27,'translateX(-2%) scale(1.08)'],[.32,'translateX(2%) scale(1.08)'],[.37,'translateX(-2%) scale(1.06)'],[.42,'translateX(2%) scale(1.04)'],[.5,'none'],[1,'none']]},
  jelly:{ms:1400,o:'50% 100%',e:STK_E.out,k:[[0,'none'],[.15,'scale(1.14,.86)'],[.3,'scale(.9,1.1)'],[.45,'scale(1.06,.94)'],[.6,'scale(.97,1.03)'],[.75,'scale(1.01,.99)'],[1,'none']]},
  popin:{ms:800,once:1,e:STK_E.back,k:[[0,'scale(0)',0],[.55,'scale(1.12)',1],[.8,'scale(.96)'],[1,'none']]},
  sparkle:{ms:2000,k:[[0,'none'],[.5,'scale(1.03)'],[1,'none']],fx:'sparkle'},
  hearts:{ms:2000,k:[[0,'none'],[.5,'translateY(-3%)'],[1,'none']],fx:'hearts'}
};
// from tools/stickers/draw.mjs
var STK_SVG={
  drop:'<svg viewBox="-12 -16 24 30"><path d="M0,-13 C7,-4 9,1 9,5 A9,9 0 0 1 -9,5 C-9,1 -7,-4 0,-13 Z" fill="#62c3f2" stroke="#42240f" stroke-width="3"/><path d="M-4,5 Q-3,9 1,10" fill="none" stroke="#c4ebff" stroke-width="2.6" stroke-linecap="round"/></svg>',
  heart:'<svg viewBox="-28 -24 56 46"><path d="M0,18 C-26,0 -22,-20 -9,-20 C-3,-20 0,-15 0,-12 C0,-15 3,-20 9,-20 C22,-20 26,0 0,18 Z" fill="#e4483a" stroke="#42240f" stroke-width="4" stroke-linejoin="round"/><path d="M-13,-9 Q-12,-14 -8,-14" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity=".85"/></svg>',
  star:'<svg viewBox="-14 -14 28 28"><path d="M0,-12L2.8,-3.9L11.4,-3.7L4.6,1.5L7.1,9.7L0,4.8L-7.1,9.7L-4.6,1.5L-11.4,-3.7L-2.8,-3.9Z" fill="#ffe27a" stroke="#42240f" stroke-width="2.4" stroke-linejoin="round"/></svg>'
};
// [shape, x%, y%, size%, keyframes, phase], 12 at most
function stkFx(n){
  var l=[],i,a;
  if(n==='laugh')[-1,1].forEach(function(s){l.push(['drop',50+s*21,44,13,[{opacity:0,transform:'scale(.4)'},{opacity:1,transform:'scale(1)',offset:.2},{transform:'translate('+s*120+'%,-90%) rotate('+s*35+'deg)',offset:.55},{opacity:0,transform:'translate('+s*170+'%,40%) rotate('+s*60+'deg)'}],0])});
  if(n==='cry')STK_EYES.forEach(function(e){[0,.5].forEach(function(p){l.push(['drop',e[0],e[1]+9,12,[{opacity:0,transform:'scale(.5)'},{opacity:1,transform:'scale(1)',offset:.12},{opacity:1,transform:'translateY(230%)',offset:.8},{opacity:0,transform:'translateY(270%)'}],p])})});
  if(n==='hearteyes')STK_EYES.forEach(function(e){l.push(['heart',e[0],e[1],24,[{transform:'scale(.9)'},{transform:'scale(1.18)',offset:.3},{transform:'scale(.92)',offset:.5},{transform:'scale(1.12)',offset:.7},{transform:'scale(.9)'}],0,1])});
  if(n==='mindblown')for(i=0;i<8;i++){a=(-160+i*20)*Math.PI/180;l.push(['star',STK_TOP[0],STK_TOP[1],9,[{opacity:0,transform:'scale(.3)'},{opacity:0,transform:'scale(.3)',offset:.62},{opacity:1,transform:'scale(1)',offset:.7},{opacity:0,transform:'translate('+Math.round(Math.cos(a)*260)+'%,'+Math.round(Math.sin(a)*260)+'%) rotate(120deg) scale(.6)'}],0])}
  if(n==='sparkle')[[12,18],[88,14],[92,62],[8,70],[72,92],[28,90]].forEach(function(p,j){l.push(['star',p[0],p[1],11,[{opacity:0,transform:'scale(0)'},{opacity:1,transform:'scale(1) rotate(45deg)',offset:.5},{opacity:0,transform:'scale(0) rotate(90deg)'}],j/6])});
  if(n==='hearts')[20,44,68,32,80,56].forEach(function(x,j){l.push(['heart',x,92,12,[{opacity:0,transform:'scale(.6)'},{opacity:1,transform:'translateY(-80%) scale(1)',offset:.15},{opacity:0,transform:'translate('+(j%2?30:-30)+'%,-560%) scale(.8)'}],j/6])});
  return l;
}
var stkLite=function(){return document.documentElement.classList.contains('rocket')||matchMedia('(prefers-reduced-motion:reduce)').matches||(navigator.deviceMemory||8)<=2};
// some 2.5 s, or as often as it is told
function stkMove(el,move,times){
  var m=STK_MOVES[move];if(!m||!el.animate)return;
  stkStop(el);
  var calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  times=m.once||calm?1:times||Math.ceil(2500/m.ms);
  var o={duration:m.ms,iterations:times,easing:'linear'},all=[];
  el.style.transformOrigin=m.o||'50% 50%';
  var base=el.animate(m.k.map(function(k){var f={transform:k[1],offset:k[0],easing:m.e||STK_E.io};if(k[2]!=null)f.opacity=k[2];return f}),o);
  all.push(base);
  var host=el.parentNode;
  if(m.fx&&host&&host.getRootNode()===document){     // the effect is the point of these moves: a slow phone gets fewer pieces, never none
    var few=stkLite(),fx=document.createElement('span');fx.className='stk-fx';fx.setAttribute('aria-hidden','true');host.appendChild(fx);el.stkLayer=fx;
    if(m.fx==='sparkle'&&!few){var g=document.createElement('i');g.className='stk-glow';fx.appendChild(g);all.push(g.animate([{opacity:.25},{opacity:.6},{opacity:.25}],o))}
    stkFx(m.fx).filter(function(p,i,l){return !few||l.length<5||i%2===0}).forEach(function(p){
      var s=document.createElement('i');s.innerHTML=STK_SVG[p[0]];s.style.cssText='left:'+p[1]+'%;top:'+p[2]+'%;width:'+p[3]+'%;margin:-'+p[3]/2+'% 0 0 -'+p[3]/2+'%';if(p[6])s.style.opacity=1;
      fx.appendChild(s);all.push(s.animate(p[4],{duration:m.ms,iterations:times,iterationStart:p[5],easing:'ease-out'}));
    });
  }
  el.stkAll=all;
  base.onfinish=base.oncancel=function(){if(el.stkAll===all)stkStop(el)};     // cancelled from outside too: all of it goes
  if(!el.stkSched){stkExtra.add(el);stkPick()}     // one moved by hand (the editor, the big window) counts among the 4 too
  stkSweepOn();
  return base;
}
function stkStop(el){
  (el.stkAll||[]).forEach(function(a){a.cancel()});el.stkAll=null;
  if(el.stkLayer){el.stkLayer.remove();el.stkLayer=null}
  if(stkExtra.delete(el))setTimeout(stkPick);
}
var STK_MAX=4,stkOn=new Set(),stkSeen=new Set(),stkExtra=new Set(),stkSweep=0;
var stkEye=window.IntersectionObserver&&new IntersectionObserver(function(l){
  l.forEach(function(e){var i=e.target.stkImg;if(!i)return;var was=i.stkIn;i.stkIn=e.isIntersecting&&e.intersectionRatio>=.6;if(!i.stkIn)stkRest(i);else if(!was)i.stkLeft=i.stkMax});     // each time it comes: its rounds again
  stkPick();
},{threshold:[0,.6]});
function stkWatch(img,move,rank){     // rank: bigger is newer
  if(!STK_MOVES[move]||!stkEye)return;
  img.dataset.mv=move;img.stkRank=rank||0;img.stkLeft=img.stkMax=stkLite()?1:STK_MOVES[move].once?1:6;
  var box=img.parentNode;box.stkImg=img;stkSeen.add(img);stkEye.observe(box);
}
function stkRest(i){clearTimeout(i.stkT);stkStop(i);stkOn.delete(i)}
function stkPick(){
  stkSeen.forEach(function(i){if(!i.isConnected){stkRest(i);stkSeen.delete(i);if(stkEye)stkEye.unobserve(i.parentNode)}});     // gone: nothing of it is kept
  stkExtra.forEach(function(el){if(!el.isConnected)stkStop(el)});
  var want=Array.from(stkSeen).filter(function(i){return i.stkIn&&(i.stkLeft>0||stkOn.has(i))}).sort(function(a,b){return b.stkRank-a.stkRank}).slice(0,Math.max(0,STK_MAX-stkExtra.size));
  stkOn.forEach(function(i){if(want.indexOf(i)<0)stkRest(i)});
  want.forEach(function(i){if(!stkOn.has(i)){stkOn.add(i);stkRound(i)}});
}
function stkRound(i){
  if(!stkOn.has(i))return;
  if(i.stkLeft--<=0){stkOn.delete(i);stkPick();return}     // its turn is over: the next one moves
  i.stkSched=1;var a=stkMove(i,i.dataset.mv);if(!a){stkOn.delete(i);return}
  a.addEventListener('finish',function(){i.stkT=setTimeout(function(){stkRound(i)},2000)});
}
// while anything moves: what left the page stops within 0.25 s
function stkSweepOn(){
  if(stkSweep)return;
  stkSweep=setInterval(function(){
    var gone=Array.from(stkOn).concat(Array.from(stkExtra)).some(function(e){return !e.isConnected});
    if(gone)stkPick();
    if(!stkOn.size&&!stkExtra.size){clearInterval(stkSweep);stkSweep=0}
  },250);
}
function stkCame(img,move){
  if(!move)return;
  var w=img.closest('.mwrap'),n=w&&Number(w.dataset.id);
  if(stkEye)stkWatch(img,move,isFinite(n)&&n>0?n:Number.MAX_SAFE_INTEGER);else stkMove(img,move);
}
// One of a pack moves for some seconds when it comes. A tap: once more. The browser starts it again only if it seems to be another picture
function stkAgain(img){
  var s=img.dataset.a||img.src;if(!/\.a\.webp$/.test(s))return;img.dataset.a=s;
  fetch(s).then(function(r){return r.blob()}).then(function(b){var u=URL.createObjectURL(b);img.onload=function(){URL.revokeObjectURL(u)};img.src=u}).catch(function(){});
}
// Which pack a sticker of a message is from: its add-on has the same name, but for «ملصقات المجلس» (stickers)
function stkPack(img){var m=/\/addons\/packs\/([a-z0-9-]{2,24})\/(\d{1,4})\/([a-z0-9-]{1,32})(\.a)?\.webp$/.exec(img.dataset.a||img.src||'');return m&&{id:m[1],v:m[2],name:m[3]}}
/* The sound of a sticker, only when someone taps it, and not when «صوت الملصقات» is off. It is notes in sounds.json beside the pictures,
   that the app plays itself (tone in js/core.js): it comes from the site, so it is checked, and kept short and quiet. A pack without it is silent */
var stkSounds={};
function stkSound(p){
  if(!p||!stkSoundOn())return;
  var k=p.id+'/'+p.v;
  if(!stkSounds[k])stkSounds[k]=fetch('./addons/packs/'+k+'/sounds.json').then(function(r){return r.ok?r.json():{}}).then(function(j){return j&&j.list||{}}).catch(function(){delete stkSounds[k];return {}});
  stkSounds[k].then(function(l){var n=l[p.name];if(Array.isArray(n))n.slice(0,12).forEach(function(x){
    var f=+x[0],at=+x[1],d=+x[2],v=+x[3],to=+x[5];
    if(f>=40&&f<=8000&&at>=0&&at<=2&&d>0&&d<=1.5&&v>0)tone(f,at,d,Math.min(v,.15),/^(triangle|square)$/.test(x[4])?x[4]:'sine',to>=40&&to<=8000?to:0);
  })});
}
// The picture in a message, as a file
async function picOf(row){
  var r=await fetch(row._mk?await E2E.mediaUrl(row):safeUrl(row.attachment_url));if(!r.ok)throw new Error('http_'+r.status);
  return r.blob();
}
// A tap on a sticker offers its add-on to someone who does not have it. One that a person made can then be kept.
async function tapSticker(el){
  var b=el.closest('.stk-open'),row=b&&msgRows[b.closest('.mwrap').dataset.id];
  if(!b){var p=stkPack(el),id=!p||p.id==='majlis'?'stickers':p.id;stkSound(p);if(Addons.state().on[id])stkAgain(el);else offerAddon(id);return}
  if(!b.dataset.src){openLightbox(b);return}     // it has not come yet: asked for once more
  await offerAddon('mystickers',true);
  if(row&&Addons.state().on.mystickers)Addons.open('mystickers','tap',row);
}
// The server refuses messages to someone who isn't your friend (anymore), and very long ones
function sendBlockNote(r,tmpId){
  var e=String((r&&r.error&&(r.error.message||r.error))||'');
  if(tmpId&&r&&r.error&&r.error.code&&!/^(PGRST(00|30)|5|08|40)/.test(String(r.error.code)))Unsent.refused(tmpId);     // an answer, not a broken line
  if(/^(muted|admins_only)$/.test(e))toast(grpWhy(e),'err');
  else if(/not_friends/.test(e))toast('لا تستطيع مراسلته، لأنه ليس من أصحابك الآن.','err');
  else if(/messages_text_len/.test(e))toast('الرسالة طويلة جدًا. قسّمها إلى أكثر من رسالة.','err');
  else if(/account_suspended/.test(e)){toast('حسابك موقوف، فلا تستطيع الإرسال الآن.','err');if(typeof statusCheck==='function')statusCheck(true)}
}

/* ---------- Images & files ---------- */
// keepClear (photos in a chat): a PNG or WebP with see-through parts, like a cut-out, stays see-through, and a moving one is not touched.
// anew (a story, the picture of an account): drawn again every time, however small the file is, so what goes up is the picture and nothing else. Null when it cannot be
// opened. Only a GIF stays as it is, because it would stop moving.
async function compressImage(file,maxSide,quality,keepClear,anew){
  maxSide=maxSide||1600;quality=quality||0.82;
  if(!file||(anew?await isGif(file):!/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.type)))return file;
  if(file.size<300*1024&&maxSide>=1600&&!anew)return file;
  var mayClear=keepClear&&/^image\/(png|webp)$/i.test(file.type);
  if(mayClear&&await picMoves(file))return file;
  try{
    var url=URL.createObjectURL(file);
    var img=await new Promise(function(res,rej){var im=new Image();im.onload=function(){res(im)};im.onerror=rej;im.src=url});
    var w=img.naturalWidth,hgt=img.naturalHeight,sc=Math.min(1,maxSide/Math.max(w,hgt));
    var cw=Math.max(1,Math.round(w*sc)),ch=Math.max(1,Math.round(hgt*sc));
    var cv=document.createElement('canvas');cv.width=cw;cv.height=ch;
    var ctx=cv.getContext('2d'),clear=mayClear&&picHasClear(img);
    if(!clear){ctx.fillStyle='#fff';ctx.fillRect(0,0,cw,ch)}
    ctx.drawImage(img,0,0,cw,ch);
    URL.revokeObjectURL(url);
    var blob=await new Promise(function(res){cv.toBlob(res,clear?'image/webp':'image/jpeg',quality)});     // iPhone gives a PNG for WebP: still see-through
    if(!blob||blob.size>=file.size&&!anew)return anew?null:file;
    var ext=clear?(blob.type==='image/webp'?'.webp':'.png'):'.jpg';
    return new File([blob],(file.name||'photo').replace(/\.[^.]+$/,'')+ext,{type:blob.type||'image/jpeg'});
  }catch(e){return anew?null:file}
}
async function isGif(file){try{return /^GIF8/.test(await file.slice(0,6).text())}catch(e){return false}}
function picHasClear(img){
  try{
    var c=document.createElement('canvas');c.width=c.height=48;var x=c.getContext('2d');x.drawImage(img,0,0,48,48);
    var d=x.getImageData(0,0,48,48).data;for(var i=3;i<d.length;i+=4)if(d[i]<250)return true;
  }catch(e){}
  return false;
}
// An animated WebP (ANIM) or PNG (acTL) has its mark near the start
async function picMoves(file){
  try{
    var b=new Uint8Array(await file.slice(0,262144).arrayBuffer()),s='';
    for(var i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);
    return /^RIFF[\s\S]{4}WEBPVP8X/.test(s)&&s.indexOf('ANIM')>0||s.indexOf('\x89PNG')===0&&s.indexOf('acTL')>0&&s.indexOf('acTL')<(s.indexOf('IDAT')>>>0);
  }catch(e){return false}
}
function fileKind(file){
  if(/^image\//.test(file.type)||/\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(file.name||''))return 'image';
  return /^video\//.test(file.type)||/\.(mp4|webm|mov|m4v|ogv|3gp|mkv)$/i.test(file.name||'')?'video':'file';
}
function tooBig(file){return fileKind(file)!=='image'&&file.size>50*1024*1024-16}     // photos are made smaller before they go
function sendFile(input){
  if(!input.files||!input.files.length||!activeChat)return;
  var files=Array.prototype.slice.call(input.files,0,10);input.value='';
  var rep=takeReply(activeChat);
  // All of them are read now, while the phone still lets the page read them: some pickers allow it only for a moment.
  (async function(){files=await Promise.all(files.map(readFileNow));if(files.indexOf(null)>=0)unreadableToast();files=files.filter(Boolean);for(var i=0;i<files.length;i++)await sendOneFile(files[i],null,i===0?rep:null)})();
}
function unreadableToast(){toast('تعذّرت قراءة هذا الملف من جهازك. احفظه في الجهاز أولًا، ثم أرسله من جديد.','err')}
/* A copy of the file in memory, so the picture shown and every try to send it read the same bytes.
   null: the phone gave a file that cannot be read, or an empty one (a photo still in the cloud, or one it no longer lets the page open).
   One too big to send is left as it is: it is turned down before it is read.
   pic: a photo from a field for photos. It is read before anything else is asked about it: Chrome on Android can refuse one whose size was asked
   for first (Chromium 40123366). */
async function readFileNow(file,pic){
  if(!file||file._read||!pic&&file.size>60*1024*1024)return file;
  try{
    var b=await (file.arrayBuffer?file.arrayBuffer():new Response(file).arrayBuffer());
    if(!b||!b.byteLength)return null;
    var c;
    try{c=new File([b],file.name||'file',{type:file.type||'',lastModified:file.lastModified||Date.now()})}
    catch(e){c=new Blob([b],{type:file.type||''});c.name=file.name||'file'}
    c._read=true;return c;
  }catch(e){return null}
}
async function sendOneFile(file,chatId,replyInfo,once,stk){     // true: it arrived. stk: it is a sticker, and this is its mark
  chatId=chatId||activeChat;
  if(!file||!chatId||!me)return;
  if(tooBig(file)){toast('الملف كبير جداً. الحد الأقصى ٥٠ ميجابايت.','err');return}
  file=await readFileNow(file);
  if(!file){unreadableToast();return}
  var mType=fileKind(file),isImg=mType==='image',isVid=mType==='video';
  // View-once applies to images/videos only (armed from «ملفاتي»); never plain files.
  if(stk&&!isImg)stk=undefined;
  var vo=stk?false:once!==undefined?once:(isImg||isVid)&&typeof voTakeArmed==='function'?voTakeArmed(chatId):false;
  var tmpId=newTmpId(),localUrl=(isImg||isVid)?URL.createObjectURL(file):'';
  var txtVal=stk||((isImg||isVid)?'':(file.name||'ملف'));
  var rep=(replyInfo&&replyInfo.to)?replyInfo:null;
  var plain=rep?wrapReplyText(rep.to,rep.snip,txtVal):txtVal;
  var row={id:tmpId,chat_id:chatId,from_user:me.user,text:txtVal,msg_type:mType,attachment_url:localUrl||'#',created_at:new Date().toISOString(),_pending:true};
  if(vo)row.view_once=true;
  if(rep){row.reply_to=String(rep.to);row.reply_snip=rep.snip}
  pendingPayloads[tmpId]={kind:'file',file:file,chat:chatId,localUrl:localUrl,reply:rep,vo:vo,row:row};
  Unsent.keep(tmpId);
  if(chatId===activeChat){appendMsg(row,true);playSentSound(chatId)}
  if(mustWait(tmpId))return;
  // Lock the file name first, so a phone without the key doesn't upload a file it can't send.
  var sealed;
  try{sealed=await E2E.seal(chatId,me.user,mType,plain)}catch(e){sealFailed(tmpId,e);return}
  if(!pendingPayloads[tmpId])return;
  var upFile=isImg&&!stk?await compressImage(file,0,0,true):file;     // a sticker keeps its file: a moving one would stop moving
  // In a locked chat the file itself is locked here; the storage gets scrambled bytes only.
  var lock=null;
  try{lock=await E2E.sealMedia(chatId,me.user,mType,upFile)}catch(e){sealFailed(tmpId,e);return}
  if(!pendingPayloads[tmpId])return;
  var ext=lock?'bin':((upFile.type==='image/jpeg')?'jpg':((String(upFile.name||file.name||'').split('.').pop()||'bin').toLowerCase().replace(/[^a-z0-9]/g,'')||'bin'));
  var path=chatId+'/'+Date.now()+'_'+Math.random().toString(36).slice(2,8)+'.'+ext;
  var up;
  try{up=await db.storage.from('chat-media').upload(path,lock?lock.blob:upFile,{cacheControl:'3600',upsert:false,contentType:lock?'application/octet-stream':(upFile.type||undefined)})}catch(e){up={error:e}}
  if(!pendingPayloads[tmpId])return;
  if(up.error){markFailed(tmpId);return}
  var url=db.storage.from('chat-media').getPublicUrl(path).data.publicUrl+(lock?'#'+lock.frag:'');
  pendingPayloads[tmpId].url=url;Unsent.onWay(tmpId,sealed);
  var ins;
  try{ins=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:mType,attachment_url:url,view_once:!!vo}).select().single()}catch(e){ins={error:e}}
  if(!pendingPayloads[tmpId])return;
  if(ins.error||!ins.data){sendFailed(tmpId,ins);return}
  var done=E2E.adopt(ins.data,plain);if(lock)E2E.adoptMedia(done,lock.mk,upFile,lock.blob);
  resolvePending(tmpId,done);
  return true;
}

/* ---------- Voice notes: tap once to record, then send or cancel ---------- */
function pickRecMime(){
  if(!window.MediaRecorder||!MediaRecorder.isTypeSupported)return '';
  var c=['audio/mp4;codecs=mp4a.40.2','audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus'];
  for(var i=0;i<c.length;i++){try{if(MediaRecorder.isTypeSupported(c[i]))return c[i]}catch(e){}}
  return '';
}
async function startVoice(){
  if(isRec||recStarting||!activeChat)return;
  if(!window.MediaRecorder||!navigator.mediaDevices){uiAlert('التسجيل لا يعمل هنا','هذا المتصفح لا يدعم تسجيل الصوت. جرّب Chrome أو Safari الحديث.','micOff');return}
  recStarting=true;
  var stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
  catch(e){recStarting=false;mediaErrorHelp(e,'mic');return}
  stream=await Addons.pipe('mic',stream,{where:'voice'});
  recStarting=false;
  if(!activeChat){stream.getTracks().forEach(function(t){t.stop()});return}
  recStream=stream;recChat=activeChat;audioChunks=[];recMime=pickRecMime();
  try{mediaRec=recMime?new MediaRecorder(stream,{mimeType:recMime}):new MediaRecorder(stream)}
  catch(e){try{mediaRec=new MediaRecorder(stream);recMime=''}catch(e2){stream.getTracks().forEach(function(t){t.stop()});uiAlert('التسجيل لا يعمل هنا','تعذر بدء التسجيل على هذا الجهاز.','micOff');return}}
  mediaRec.ondataavailable=function(e){if(e.data&&e.data.size>0)audioChunks.push(e.data)};
  mediaRec.onstop=onRecStop;
  try{mediaRec.start(1000)}catch(e){mediaRec.start()}
  isRec=true;recStartTs=Date.now();
  hideEmoji();drawRecAx();
  $('chatbar').classList.add('hidden');$('recBar').classList.remove('hidden');
  $('recTime').textContent=arDigits('0:00');
  recTimer=setInterval(function(){
    var s=(Date.now()-recStartTs)/1000;
    $('recTime').textContent=arDigits(fmtDur(Math.floor(s)));
    sendTyping('voice');
    if(s>=300){toast('وصلت إلى الحد (٥ دقائق)، سنرسل التسجيل.','ok');finishVoice(true)}
  },500);
  sendTyping('voice');
}
function finishVoice(sendIt){
  if(!isRec||!mediaRec)return;
  recSendOnStop=!!sendIt;isRec=false;
  clearInterval(recTimer);recTimer=null;
  try{mediaRec.stop()}catch(e){}
  if(recStream){recStream.getTracks().forEach(function(t){t.stop()})}
  $('recBar').classList.add('hidden');$('chatbar').classList.remove('hidden');
}
function cancelVoiceIfRecording(){if(isRec)finishVoice(false)}
/* An add-on may have a button here (addons/voice). It ends the recording and gets it, and nothing goes out before a voice is chosen there. */
var recTo='';
function drawRecAx(){
  var l=Addons.items('rec');recTo='';$('recBar').classList.toggle('ax',!!l.length);
  $('recAx').innerHTML=l.map(function(x){return '<button type="button" class="m-btn tonal" onclick="recTo='+jsq(x.addon)+';finishVoice(true)">'+x.pic+'<span>'+esc(x.label)+'</span></button>'}).join('');
}
async function recToAddon(id,blob,durSec,chatId,mime){
  var rec={blob:blob,dur:durSec,mime:mime,send:function(b,d,m,fx){uploadVoice(b,d,chatId,m,fx)}};
  await Addons.open(id,'rec',rec);
  if(!rec.open&&await uiDialog({title:'لم يُفتح مغيّر الصوت',text:'هل ترسل التسجيل بصوتك الطبيعي؟',okText:'أرسله',cancelText:'احذفه',icon:'mic'}))rec.send(blob,durSec,mime);
}
function onRecStop(){
  var chunks=audioChunks,to=recTo;audioChunks=[];recTo='';
  var durSec=Math.round((Date.now()-recStartTs)/1000);
  var chatId=recChat,mime=(mediaRec&&mediaRec.mimeType)||recMime||'audio/webm';
  recStream=null;mediaRec=null;
  if(!recSendOnStop)return;
  if(durSec<1||!chunks.length){toast('التسجيل قصير. اضغط المايك وتكلم، ثم اضغط (إرسال).','err');return}
  var blob=new Blob(chunks,{type:mime.split(';')[0]});
  if(to)recToAddon(to,blob,durSec,chatId,mime);else uploadVoice(blob,durSec,chatId,mime);
}
// fx: the voice it was changed to, if it was
async function uploadVoice(blob,durSec,chatId,mime,fx){
  if(!me||!chatId)return;
  var base=(mime||'audio/webm').split(';')[0];
  var ext=base.indexOf('mp4')>=0?'m4a':(base.indexOf('ogg')>=0?'ogg':'webm');
  var tmpId=newTmpId(),localUrl=URL.createObjectURL(blob),durTxt=fmtDur(durSec)+(fx?'␟fx␟'+fx:'');
  var row={id:tmpId,chat_id:chatId,from_user:me.user,text:durTxt,msg_type:'voice',attachment_url:localUrl,created_at:new Date().toISOString(),_pending:true};
  pendingPayloads[tmpId]={kind:'voice',blob:blob,dur:durSec,chat:chatId,mime:mime,localUrl:localUrl,row:row};
  Unsent.keep(tmpId);
  if(chatId===activeChat){appendMsg(row,true);playSentSound(chatId)}
  if(mustWait(tmpId))return;
  // In a locked chat: lock the length shown and the recording itself before upload.
  var sealed,lock=null,vblob=new Blob([blob],{type:base});
  try{sealed=await E2E.seal(chatId,me.user,'voice',durTxt);lock=await E2E.sealMedia(chatId,me.user,'voice',vblob)}
  catch(e){sealFailed(tmpId,e);return}
  if(!pendingPayloads[tmpId])return;
  var path=chatId+'/voice_'+Date.now()+'_'+Math.random().toString(36).slice(2,8)+'.'+(lock?'bin':ext),up;
  try{up=await db.storage.from('chat-media').upload(path,lock?lock.blob:blob,{cacheControl:'3600',upsert:false,contentType:lock?'application/octet-stream':base})}catch(e){up={error:e}}
  if(!pendingPayloads[tmpId])return;
  if(up.error){markFailed(tmpId);return}
  var url=db.storage.from('chat-media').getPublicUrl(path).data.publicUrl+(lock?'#'+lock.frag:'');
  pendingPayloads[tmpId].url=url;Unsent.onWay(tmpId,sealed);
  var ins;
  try{ins=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:'voice',attachment_url:url}).select().single()}catch(e){ins={error:e}}
  if(!pendingPayloads[tmpId])return;
  if(ins.error||!ins.data){sendFailed(tmpId,ins);return}
  var done=E2E.adopt(ins.data,durTxt);if(lock)E2E.adoptMedia(done,lock.mk,vblob,lock.blob);
  resolvePending(tmpId,done);
}

/* ---------- Emoji ---------- */
function buildEmoji(){
  $('emojiPanel').innerHTML=EMOJIS.map(function(e){return '<button type="button" onclick="insEmoji('+jsq(e)+')">'+e+'</button>'}).join('');
}
function toggleEmoji(e){
  if(e)e.stopPropagation();
  var p=$('emojiPanel');
  if(p.classList.contains('hidden')){
    var bar=$('chatbar').getBoundingClientRect();
    p.style.bottom=Math.max(12,window.innerHeight-bar.top+8)+'px';p.style.setProperty('--room',bar.top-100+'px');
    p.classList.remove('hidden');
    drawEmojiTabs(p);
  }else p.classList.add('hidden');
}
// Tabs above the faces, for someone who has an add-on there, like stickers. What it shows takes the place of the faces, and next time the
// panel opens where it was.
var emojiTab='';
function drawEmojiTabs(p){
  var old=p.querySelector('.ax-tabs'),l=Addons.items('emoji');if(old)old.remove();
  if(l.length)p.insertAdjacentHTML('afterbegin','<div class="ax-tabs" role="tablist">'+[{addon:'',pic:ic('emoji','svg-ic-sm'),label:'وجوه'}].concat(l).map(function(x){
    return '<button type="button" role="tab" class="m-btn sm" data-tab="'+esc(x.addon)+'" onclick="showEmojiTab('+jsq(x.addon)+')">'+x.pic+'<span>'+esc(x.label)+'</span></button>'}).join('')+'</div>');
  showEmojiTab(l.some(function(x){return x.addon===emojiTab})?emojiTab:'');
}
async function showEmojiTab(id){
  var p=$('emojiPanel'),show=function(){p.querySelectorAll('[data-addon]').forEach(function(h){h.hidden=h.dataset.addon!==emojiTab})};
  emojiTab=id;p.classList.toggle('ax-on',!!id);p.scrollTop=0;show();
  p.querySelectorAll('[data-tab]').forEach(function(b){var on=b.dataset.tab===id;b.setAttribute('aria-selected',on);b.classList.toggle('tonal',on);b.classList.toggle('ghost',!on);if(on)b.scrollIntoView({block:'nearest',inline:'nearest'})});
  if(!id)return;
  await Addons.open(id,'emoji',p);show();     // someone may have gone back to the faces meanwhile
  if(emojiTab===id&&!p.querySelector('[data-addon="'+id+'"]'))showEmojiTab('');     // it did not open
}
function hideEmoji(){var p=$('emojiPanel');if(p)p.classList.add('hidden')}
function insEmoji(e){
  var i=$('i-msg');
  try{
    var s=typeof i.selectionStart==='number'?i.selectionStart:i.value.length,en=typeof i.selectionEnd==='number'?i.selectionEnd:s;
    if(document.activeElement!==i&&!i.value)s=en=0;
    i.setRangeText(e,s,en,'end');
  }catch(x){i.value+=e}
  autoGrowComposer();updateMainAct();scheduleDraftSave();
  if(!isTouch())i.focus();
}

/* ---------- Message menu (long-press, right-click or ⋯) ---------- */
function setupLongPress(){
  var box=$('msgs'),timer=null,sx=0,sy=0,target=null;
  box.addEventListener('touchstart',function(e){
    var b=e.target.closest('.bub');
    if(!b||e.target.closest('a,.vp-btn,.vp-wave,.vp-rate,.cl-btn,.fail-note,.chip'))return;
    target=b.closest('.mwrap');
    var t=e.touches[0];sx=t.clientX;sy=t.clientY;
    clearTimeout(timer);
    timer=setTimeout(function(){
      timer=null;
      if(!target)return;
      lpFired=true;
      try{if(navigator.vibrate)navigator.vibrate(15)}catch(x){}
      showCtx({clientX:sx,clientY:sy},target);
      target=null;
    },480);
  },{passive:true});
  box.addEventListener('touchmove',function(e){
    if(!timer)return;var t=e.touches[0];
    if(Math.abs(t.clientX-sx)>10||Math.abs(t.clientY-sy)>10){clearTimeout(timer);timer=null;target=null}
  },{passive:true});
  ['touchend','touchcancel'].forEach(function(ev){box.addEventListener(ev,function(){clearTimeout(timer);timer=null;target=null},{passive:true})});
  box.addEventListener('click',function(e){if(lpFired){lpFired=false;e.preventDefault();e.stopPropagation()}},true);
  box.addEventListener('contextmenu',function(e){
    var w=e.target.closest('.mwrap');
    if(!w||e.target.closest('a'))return;
    e.preventDefault();
    if(isTouch())return;
    showCtx(e,w);
  });
}
function showCtx(e,wrap){
  if(e&&e.stopPropagation)e.stopPropagation();
  if(!wrap||wrap.dataset.pending)return;
  if(wrap.dataset.type==='vo')return; // view-once: no menu (no copy/forward/reply-quote)
  ctxMsg=wrap;
  var row=msgRows[wrap.dataset.id]||{},t=wrap.dataset.type||'text',items=[];
  var write=mayWriteHere();       // an answer, a change and a pin are writing too
  if(window.Find&&Find.folded())items.push(['chat','اذهب إلى مكانها','Find.go(ctxMsg.dataset.id)','']);
  if(write&&t!=='call'&&t!=='timer'&&t!=='clear'&&!isNaN(Number(wrap.dataset.id)))items.push(['reply','رد','ctxReply()','']);
  var unsent=!!wrap.dataset.failed;   // not gone yet: it can only be copied or deleted
  if(!unsent&&canForwardRow(row,t))items.push(['send','إعادة توجيه','ctxForward()','']);
  if(write&&t==='text'&&row.text&&me&&row.from_user===me.user&&!isNaN(Number(wrap.dataset.id)))items.push(['edit','تعديل','ctxEdit()','']);
  if(write&&t!=='call'&&t!=='timer'&&t!=='clear'&&!isNaN(Number(wrap.dataset.id)))items.push(['pinTop',row.pinned?'إلغاء التثبيت':'تثبيت','ctxPin()','']);
  var isStk=t==='image'&&isStickerText(row.text);
  if((t==='text'||t==='image'||t==='story_reply')&&row.text&&!isStk)items.push(['copy','نسخ الكلام','ctxCopy()','']);
  if(!unsent&&t==='image')items.push(['download','حفظ الصورة','ctxSaveFile()','']);
  if(!unsent&&t==='video')items.push(['download','حفظ الفيديو','ctxSaveFile()','']);
  if(!unsent&&(t==='file'||t==='voice'))items.push(['download','تنزيل','ctxSaveFile()','']);
  if(!unsent&&!row._e2eFail&&!row._mkFail&&t!=='call'&&t!=='timer'&&t!=='clear')Addons.items('msg:menu',isStk?'sticker':t).forEach(function(x){items.push(['',esc(x.label),'ctxAddon('+jsq(x.addon)+')','',x.pic])});
  if(!unsent&&me&&!isGuestMode&&row.from_user&&row.from_user!==me.user&&!isSavedChat(activeChat)&&!isNaN(Number(wrap.dataset.id))&&typeof ctxReport==='function')items.push(['','إبلاغ','ctxReport()','danger','<span class="ctx-emo" aria-hidden="true">🚩</span>']);
  if(wrap.dataset.del||(!unsent&&!isNaN(Number(wrap.dataset.id))&&mayDeleteOf(row.from_user)))items.push(['trash','حذف الرسالة',unsent?'ctxDropUnsent()':'ctxDelete()','danger']);
  var canReact=!isNaN(Number(wrap.dataset.id))&&!!me;
  if(!items.length&&!canReact)return;
  var menu=$('ctxMenu'),myE=me?reactsOf(row)[me.user]:null;
  menu.innerHTML=(canReact?'<div class="react-bar" role="group" aria-label="تفاعل">'+REACT_EMOJIS.map(function(e,i){
      return '<button type="button" class="rb-e'+(myE===e?' on':'')+'" onclick="ctxReact('+i+')" aria-label="تفاعل '+e+'">'+e+'</button>'}).join('')+'</div>':'')
    +items.map(function(it){return '<button type="button" class="ctx-item '+it[3]+'" role="menuitem" onclick="'+it[2]+'">'+(it[4]||ic(it[0],'svg-ic-sm'+(it[0]==='send'?' flip-x':'')))+'<span>'+it[1]+'</span></button>'}).join('');
  menu.classList.remove('hidden');
  var x=(e&&e.clientX)||window.innerWidth/2,y=(e&&e.clientY)||window.innerHeight/2;
  var mw=menu.offsetWidth||200,mh=menu.offsetHeight||120;
  menu.style.left=Math.max(8,Math.min(x-mw/2,window.innerWidth-mw-8))+'px';
  menu.style.top=Math.max(8,Math.min(y+8,window.innerHeight-mh-8))+'px';
}
document.addEventListener('click',function(e){
  var cm=$('ctxMenu');if(cm&&!e.target.closest('#ctxMenu'))cm.classList.add('hidden');
  var am=$('attachMenu');if(am&&!e.target.closest('#attachMenu')&&!e.target.closest('#attachBtn'))am.classList.add('hidden');
  if(!e.target.closest('#emojiPanel')&&!e.target.closest('#emojiBtn'))hideEmoji();
  var stk=e.target.closest('.stk-open,.ax-stk');if(stk&&stk.closest('#msgs'))tapSticker(stk);
});
function ctxAddon(id){
  $('ctxMenu').classList.add('hidden');
  var r=ctxMsg&&msgRows[ctxMsg.dataset.id];ctxMsg=null;
  if(r)Addons.open(id,'msg:menu',r);
}
/* ---------- forward (إعادة توجيه) ---------- */
// Only types we can rebuild from the message's own (already-unsealed) content.
function canForwardRow(row,t){
  if(!row||isGuestMode)return false;
  if((t==='text'||t==='story_reply')&&row.text)return true;
  if(t==='location'){var lo=parseLoc(row.text);return !!(lo&&!lo.live)}
  if(t==='checklist'&&typeof parseChecklist==='function')return !!parseChecklist(row.text);
  if(t==='ax')return !!row.text;
  if(t==='image')return isStickerText(row.text)&&!row._mkFail;
  return false;
}
function ctxForward(){
  $('ctxMenu').classList.add('hidden');
  var r=ctxMsg&&msgRows[ctxMsg.dataset.id];ctxMsg=null;
  if(r&&me)Shared.pass(r,forwardTo);
}
/* The same words, place, list or sticker to one chat, as a message of mine. */
function forwardTo(row,chatId){
  var t=row.msg_type||'text',x;
  if((t==='text'||t==='story_reply')&&row.text)sendTextMessage(String(row.text),chatId);
  else if(t==='location'&&(x=parseLoc(row.text))&&!x.live)sendLocationMessage(x.lat,x.lng,chatId);
  else if(t==='checklist'&&(x=parseChecklist(row.text)))sendChecklistPayload(x,chatId);
  else if(t==='ax'&&row.text)sendTyped(row.text,chatId);
  else if(t==='image'&&isStickerText(row.text))picOf(row).then(function(b){sendSticker(b,STK.exec(row.text)[1],chatId)},function(){toast('تعذّر إرسال الملصق. تأكد من الإنترنت وحاول مرة أخرى.','err')});
  else{toast('لا يمكن إعادة توجيه هذا النوع','err');return false}
  return true;
}
function ctxCopy(){
  $('ctxMenu').classList.add('hidden');
  var r=ctxMsg&&msgRows[ctxMsg.dataset.id];
  if(r&&r.text){
    var txt=String(r.text).replace(/^احفظ لي هذه الرسالة\s*:?\s*/,'').trim()||r.text;
    copyText(txt,'تم نسخ الرسالة ✓');
  }
}
function ctxSaveFile(){
  $('ctxMenu').classList.add('hidden');
  var r=ctxMsg&&msgRows[ctxMsg.dataset.id];if(!r||!r.attachment_url)return;
  var t=r.msg_type,ext=t==='image'?'jpg':(t==='video'?'mp4':(t==='voice'?'m4a':'bin'));
  var nm=(t==='file'&&r.text)?r.text:('dardashatna-'+Date.now()+'.'+ext);
  if(r._mk){E2E.mediaUrl(r).then(function(u){downloadUrl(u,nm)},function(){fileFail('لم نستطع فتح الملف الآن. حاول مرة أخرى.')});return}
  if(r._mkFail||needsNet())return;
  downloadUrl(r.attachment_url,nm);
}
async function ctxDelete(){
  $('ctxMenu').classList.add('hidden');
  if(!ctxMsg)return;
  var w=ctxMsg;ctxMsg=null;
  if(needsNet())return;
  var ok=await uiConfirm('حذف الرسالة؟','ستُحذف عند الجميع، ولن تستطيع استرجاعها.','احذفها',true,'trash');
  if(!ok)return;
  var id=w.dataset.id;
  var r=await db.from('messages').delete().eq('id',id);
  if(r&&r.error){toast('تعذر حذف الرسالة، حاول مرة أخرى.','err');return}
  removeMsgEl(id);
  toast('حُذفت الرسالة','ok');
}
// A message that has not gone: it stays on this phone only, so deleting it means it is never sent.
async function ctxDropUnsent(){
  $('ctxMenu').classList.add('hidden');
  var id=ctxMsg&&ctxMsg.dataset.id,p=id&&pendingPayloads[id];ctxMsg=null;if(!p)return;
  p.hold=true;   // not sent behind the question
  var ok=await uiConfirm('حذف الرسالة؟','لم تُرسل بعد، ولن تُرسل إذا حذفتها.','احذفها',true,'trash');
  p.hold=false;
  if(!ok){resend(function(q){return q===p&&(p.auto||p.waitKey&&E2E.state()==='ready')});return}
  delete pendingPayloads[id];takeMsgEl(id);Unsent.drop(id,p);renderChatSidebarSoon();
  if(p.localUrl)try{URL.revokeObjectURL(p.localUrl)}catch(e){}
  toast('حُذفت الرسالة','ok');
}

/* ---------- Image viewer ---------- */
function openLightbox(btn){
  var src=btn.getAttribute('data-src');
  if(!src&&btn.getAttribute('data-e2m')){if(btn.getAttribute('data-e2m-st')==='x'&&needsNet())return;btn.removeAttribute('data-e2m-st');e2mHydrate();return}
  if(!src||src==='#')return;
  $('lbImg').src=src;
  $('lightbox').classList.add('on');
  pushLayer('lightbox');
}
function closeLightbox(fromPop){
  var lb=$('lightbox');if(!lb.classList.contains('on'))return;
  lb.classList.remove('on');$('lbImg').removeAttribute('src');
  if(!fromPop)dropLayer('lightbox');
}
async function downloadUrl(url,name){
  url=safeUrl(url);if(!url)return;
  try{
    var res=await fetch(url,{mode:'cors'});if(!res.ok)throw new Error('http');
    var b=await res.blob(),a=document.createElement('a'),x=/^image\/(png|gif|webp)$/.exec(b.type);     // a cut-out or a moving one is not a .jpg
    a.href=URL.createObjectURL(b);a.download=x&&name?name.replace(/\.jpg$/,'.'+x[1]):name||'download';
    document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},2000);
    toast('تم الحفظ ✓','ok');
  }catch(e){window.open(url,'_blank','noopener')}
}
function downloadLightbox(){var s=$('lbImg').getAttribute('src');if(s)downloadUrl(s,'dardashatna-'+Date.now()+'.jpg')}

/* ---------- Locked photos, videos and files: opened on this phone ---------- */
function fileFail(t){if(!needsNet())toast(t,'err')}
function e2mRowUrl(id){var row=msgRows[id];return row&&row._mk?E2E.mediaUrl(row):Promise.reject(new Error('no_row'))}
function e2mSel(id){return '[data-e2m="'+String(id).replace(/["\\]/g,'')+'"]'}
var _e2mT=null;
function e2mHydrateSoon(){if(typeof lpSoon==='function')lpSoon();if(_e2mT)return;_e2mT=setTimeout(function(){_e2mT=null;e2mHydrate()},0)}
function e2mHydrate(){
  document.querySelectorAll('.img-open[data-e2m]:not([data-e2m-st])').forEach(function(b){
    var id=b.getAttribute('data-e2m');if(!msgRows[id])return;
    b.setAttribute('data-e2m-st','1');
    e2mRowUrl(id).then(function(u){
      document.querySelectorAll('.img-open'+e2mSel(id)).forEach(function(el){
        el.setAttribute('data-src',u);var im=el.querySelector('img');if(im)im.src=u;
        var bub=el.closest('.bub'),n=el.querySelector('.e2m-note');if(bub)bub.classList.remove('e2m-wait','e2m-bad','e2m-net');if(n)n.remove();
      });
    },function(){
      document.querySelectorAll('.img-open'+e2mSel(id)).forEach(function(el){
        el.setAttribute('data-e2m-st','x');var bub=el.closest('.bub'),net=isOffline(),n=el.querySelector('.e2m-note');
        if(bub){bub.classList.toggle('e2m-net',net);bub.classList.toggle('e2m-bad',!net)}
        if(n&&!net)n.remove();
        if(net&&!n)el.insertAdjacentHTML('beforeend','<span class="e2m-note">'+ic('cloudOff')+'<span>تظهر الصورة عندما يعود الإنترنت</span></span>');
      });
    });
  });
}
// What could not come while there was no internet is asked for once more.
function e2mAgain(){
  var all=function(q,fn){Array.prototype.forEach.call($('msgs').querySelectorAll(q),fn)};
  all('.img-open[data-e2m-st="x"]',function(b){b.removeAttribute('data-e2m-st')});e2mHydrateSoon();
  all('img[src]',function(im){if(im.complete&&!im.naturalWidth)im.src=im.getAttribute('src')});
  all('video',function(v){if(v.error)v.load()});
}
function e2mRerender(id){
  var el=msgEl(id),row=msgRows[id];if(!el||!row)return;
  el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);
}
function e2mOpenVideo(btn){
  var id=btn.getAttribute('data-e2m');if(btn.dataset.opening)return;
  btn.dataset.opening='1';btn.classList.add('busy');
  e2mRowUrl(id).then(function(){e2mRerender(id);var v=msgEl(id)&&msgEl(id).querySelector('video');if(v)v.play().catch(function(){})},
    function(){delete btn.dataset.opening;btn.classList.remove('busy');fileFail('لم نستطع فتح الفيديو الآن. حاول مرة أخرى.')});
}
function e2mOpenFile(a){
  var id=a.getAttribute('data-e2m'),row=msgRows[id];if(!row)return false;
  e2mRowUrl(id).then(function(u){downloadUrl(u,row.text||'file');e2mRerender(id)},function(){fileFail('لم نستطع فتح الملف الآن. حاول مرة أخرى.')});
  return false;
}
