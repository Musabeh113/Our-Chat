/* =========================================================
   Group call (inside a group or a call link)
   ========================================================= */
var roomPendingIce={},pinnedPeerId=null,callChatHidden=false,activeCallRoomId=null,roomRangAt=0,roomNeedsTapToJoin=false,roomMinimizedToPip=false;
var roomAudioCtx=null,roomAnalyser=null,roomMeterAnim=null;
var roomSigQ={},roomPeerCam={},roomPeerMic={},roomTalkTimer=null,roomBig=false,roomFacing='user';
var micBoostCtx=null,micBoostRawStream=null;
/* Some phone mics capture the voice quietly even with auto-gain, so others hear
   the guest faintly. Route the mic through a modest gain + a limiter (to avoid
   clipping) and send that instead. Fully guarded: on any error, or if WebAudio
   is missing, we keep the original stream untouched. */
function boostRoomMic(stream){
  var ctx=null;
  try{
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC||!stream||!stream.getAudioTracks().length)return stream;
    ctx=new AC();
    if(ctx.state==='suspended'){try{ctx.resume()}catch(e){}}
    var src=ctx.createMediaStreamSource(stream);
    var gain=ctx.createGain();gain.gain.value=1.6;
    var comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-12;comp.knee.value=18;comp.ratio.value=12;comp.attack.value=0.003;comp.release.value=0.25;
    var dest=ctx.createMediaStreamDestination();
    src.connect(gain);gain.connect(comp);comp.connect(dest);
    var outTrack=dest.stream.getAudioTracks()[0];
    if(!outTrack){try{ctx.close()}catch(e){}return stream;}
    micBoostCtx=ctx;micBoostRawStream=stream;
    return dest.stream;
  }catch(e){if(ctx){try{ctx.close()}catch(e2){}}return stream;}
}
function stopMicBoost(){
  if(micBoostRawStream){try{micBoostRawStream.getTracks().forEach(function(t){t.stop()})}catch(e){}micBoostRawStream=null}
  if(micBoostCtx){try{micBoostCtx.close()}catch(e){}micBoostCtx=null}
}
function getRoomSelfId(){
  if(!roomSelfPeerId)roomSelfPeerId=(me?me.user:'u')+'_'+Math.random().toString(36).slice(2,7);
  return roomSelfPeerId;
}
function getRoomUserKey(){
  if(isGuestMode)return 'guest_'+(guestSessionId||guestAssignedName||'g');
  return me&&me.user?('acc_'+me.user):getRoomSelfId();
}
/* A phone call, Siri or a locked screen stops the sound that passes through here ("interrupted", on an iPhone), and it does not always come back by itself */
function roomWake(){
  [micBoostCtx,roomMixCtx].forEach(function(c){if(c&&c.state!=='running'&&c.state!=='closed')try{c.resume().catch(function(){})}catch(e){}});
}
document.addEventListener('visibilitychange',function(){if(inRoomCall&&document.visibilityState==='visible')roomWake()});
function unlockAllRoomMedia(){
  roomWake();
  document.querySelectorAll('#grpVideosGrid audio').forEach(function(el){el.volume=1.0;el.play().catch(function(){})});
  roomHearAll();
  document.querySelectorAll('#grpVideosGrid video').forEach(function(el){el.muted=true;el.play().catch(function(){})});
  if(roomNeedsTapToJoin&&activeIsGroup&&activeGrpId&&!inRoomCall){
    roomNeedsTapToJoin=false;
    joinRoomCall();
  }
}
/* Any tap lets the sound start, and enters a call opened from a link. Not a tap on the arrow that goes back. */
function onRoomTap(e){if((inRoomCall||roomNeedsTapToJoin)&&!(e.target&&e.target.closest&&e.target.closest('.gs-back')))unlockAllRoomMedia()}
document.addEventListener('touchstart',onRoomTap,{passive:true});
document.addEventListener('click',onRoomTap,{passive:true});

async function joinRoomCall(fromUserTap,overAll){
  if(inRoomCall||!activeIsGroup||!activeGrpId)return;
  if(window._roomJoining||needsNet())return;
  if(inCall){toast('لديك مكالمة جارية، أنهِها أولًا.','err');return}
  var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});if(!g)return;
  var requestRoomId=activeGrpId;
  refreshDynamicIceServers();
  var btn=$('grpJoinCallBtn');setBusy(btn,true,'لحظة…');
  window._roomJoining=true;
  try{
    var rawStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    rawStream=await Addons.pipe('mic',rawStream,{where:'room'});
    /* The user may have opened another chat while the mic prompt was up; if so,
       drop this stream so we don't bind the call state to the wrong room. */
    if(!sameId(activeGrpId,requestRoomId)){
      rawStream.getTracks().forEach(function(t){t.stop()});
      window._roomJoining=false;setBusy(btn,false);
      return;
    }
    roomLocalStream=boostRoomMic(rawStream);
  }catch(e){
    window._roomJoining=false;
    setBusy(btn,false);
    /* If opened automatically from a link without a user tap, show a 1-tap button inside the stage instead of failing silently */
    if(!fromUserTap&&isCallCode(g.code)){
      roomNeedsTapToJoin=true;
      $('grpJoinCallBtn').classList.add('hidden');
      showGrpStage(true);
      var grid=$('grpVideosGrid');
      if(grid)grid.innerHTML='<div class="stage-empty" id="stageEmpty"><b>المكالمة جاهزة 📞</b><span>اضغط الزر بالأسفل لفتح الصوت والدخول فوراً</span><button type="button" class="stage-audio-unlock" onclick="roomNeedsTapToJoin=false;joinRoomCall(true)">🔊 اضغط هنا لدخول المكالمة</button></div>';
      return;
    }
    mediaErrorHelp(e,'mic');return;
  }
  window._roomJoining=false;
  setBusy(btn,false);
  roomNeedsTapToJoin=false;
  roomMinimizedToPip=false;
  cancelVoiceIfRecording();vpStop();
  inRoomCall=true;activeCallRoomId=activeGrpId;
  roomMicMuted=false;roomCamOn=false;roomPcs={};roomPeerNames={};roomPendingIce={};roomRangAt=0;
  roomSigQ={};roomPeerCam={};roomPeerMic={};roomFacing='user';
  window._roomPeerUserKeys={};roomClean();
  window.roomJoinedAt=Date.now();if(typeof joinBellReset==='function')joinBellReset();if(typeof callLogReset==='function')callLogReset();
  $('grpJoinCallBtn').classList.add('hidden');
  $('grpLeaveCallBtn').classList.remove('hidden');
  showGrpStage(true);if(overAll)stageOverAll();
  updateRoomCallButtons();
  renderLocalRoomTile();
  startRoomVoiceMeter(roomLocalStream);
  startRoomTalkWatch();
  renderStageInfo();
  updateActiveChatStatus();
  updateMiniCallBar();groupChanged();
  if(roomCallCh){db.removeChannel(roomCallCh);roomCallCh=null}
  /* The server is told which member is behind this phone, before the others hear of it. A slow answer does not keep anybody out. */
  var told=Promise.race([roomTell(),new Promise(function(r){setTimeout(r,1500)})]);
  var ch=roomCallCh=db.channel('room_av_'+g.code,{config:{broadcast:{self:false}}});
  ch.on('broadcast',{event:'av_sig'},function(p){roomTake(p.payload)})
    .subscribe(async function(status){
      if(status!=='SUBSCRIBED'||roomCallCh!==ch)return;
      if(roomAnnounceTimer){roomStir=roomBack=Date.now();roomSayHere();return}          // the connection came back
      roomAnnounceTimer=setInterval(roomTick,ROOM_SOON);
      await told;
      if(roomCallCh!==ch||!inRoomCall)return;
      roomRules();roomSayHere();setTimeout(roomSayHere,700);
      if(typeof joinBellTell==='function')joinBellTell(g);     // a manager whose phone lies locked hears it from the server
    });
}
function ringGroupMembers(){
  if(!me||isGuestMode)return;
  var g=myGroups.find(function(x){return sameId(x.id,activeCallRoomId||activeGrpId)});if(!g)return;
  if(!grpCan(g,me.user).ring){toast('المدراء فقط يرنّون على الكل هنا.','err');return}
  roomRangAt=Date.now();
  var n=0,here=roomUsersHere(),codes=[];
  (g.members||[]).forEach(function(mu){
    if(mu===me.user||isGuestName(mu)||here[mu])return;
    var code=codeByUser[mu];if(!code)return;
    n++;
    codes.push(code);
    sendOneOffSig(code,{type:'group_call',groupId:g.id,groupName:g.name});
  });
  if(n){
    ringPhones(codes,'gcall',{group_id:String(g.id),group_name:g.name});
    db.from('messages').insert({chat_id:'group_'+g.id,from_user:me.user,text:'مكالمة جماعية',delivered:true,msg_type:'call'}).then(function(){},function(){});
    toast('رنّينا على '+(n===1?'شخص واحد':n===2?'شخصين':arDigits(n)+(n<11?' أشخاص':' شخصًا'))+' ✓','ok');
  }else toast('لا يوجد أحد آخر في المجموعة لنرن عليه. أضف أصحابك من (الأعضاء).','err');
  renderStageInfo();
}
function renderStageInfo(){
  if(!inRoomCall)return;
  var grid=$('grpVideosGrid');if(!grid)return;
  var peers=grid.querySelectorAll('.grp-tile').length,n=peers+(placeSelfBox(peers)?1:0);
  grid.setAttribute('data-n',n===7||n===8||n>9?'many':n);      // the columns come from this, in app.css
  var here=roomTops.length?Math.max(peers,Object.keys(roomSeen).length):peers;       // while only the speaker speaks, not everybody has a place on the screen
  /* On the big screen the group's name is right above this line, so the count is enough there */
  $('stageCount').textContent=($('grpCallStage').classList.contains('big')?'':'في المكالمة: ')+'أنت'
    +(!here?' فقط':here===1?' وشخص واحد':here===2?' وشخصان':' و'+arDigits(here)+(here<11?' أشخاص':' شخصًا'));
  fitTileVideos();updateMiniCallBar();
  var emp=$('stageEmpty');
  if(peers){if(emp)emp.remove();return}
  if(!emp){emp=document.createElement('div');emp.id='stageEmpty';emp.className='stage-empty';grid.appendChild(emp)}
  var g=roomCallGroup();
  if(isGuestMode)emp.innerHTML='<b>بانتظار الباقين…</b><span>عندما يدخل أحد ستسمعه هنا.</span>';
  else if(g&&isCallCode(g.code))emp.innerHTML='<b>بانتظار دخول أحد…</b><span>أرسل رابط المكالمة لمن تريد التحدث معه.</span><button type="button" class="m-btn success sm" onclick="copyCurrentGrpLink()">'+ic('share','svg-ic-sm')+'<span>أرسل الرابط</span></button>';
  else if(!grpCan(g,me&&me.user).ring)emp.innerHTML='<b>بانتظار الباقين…</b><span>عندما يبدأ المدير ستسمعه هنا.</span>';
  else{
    var rang=roomRangAt&&Date.now()-roomRangAt<60000;
    emp.innerHTML='<b>بانتظار انضمام جهات الاتصال…</b><span>'+(rang?'رننّا على الجميع، انتظرهم قليلًا.':'اجعل هواتفهم ترن لكي يدخلوا معك.')+'</span>'
      +(rang?'':'<button type="button" class="m-btn success sm" onclick="ringGroupMembers()">'+ic('bell','svg-ic-sm')+'<span>رنّ على الكل</span></button>');
  }
}
/* My own picture floats over theirs while there are one or two of them. With more it takes a place beside them, or it would hide somebody's face. */
function placeSelfBox(peers){
  var box=$('grpSelfPip'),grid=$('grpVideosGrid'),big=$('grpCallStage').classList.contains('big');
  var inside=box.classList.contains('on')&&peers>(big?2:0),was=box.parentNode===grid;
  if(!box._home)box._home=box.parentNode;
  if(inside?grid.lastElementChild!==box:was){
    (inside?grid:box._home).appendChild(box);
    box.style.left=box.style.top=box.style.right=box.style.bottom='';
    if(box.classList.contains('on'))$('grpLocalVid').play().catch(function(){});
  }
  return inside;
}
/* A picture fills its place, unless that would cut most of it away (a phone held upright, seen on a wide screen): then it is shown whole */
function fitTileVideos(){
  document.querySelectorAll('#grpVideosGrid video.on,#grpVideosGrid #grpLocalVid').forEach(function(v){
    var t=v.parentNode,a=v.videoWidth/(v.videoHeight||1),b=t.clientWidth/(t.clientHeight||1);
    if(a&&b)v.classList.toggle('whole',Math.min(a/b,b/a)<0.4);
  });
}
if(window.ResizeObserver&&$('grpVideosGrid'))new ResizeObserver(fitTileVideos).observe($('grpVideosGrid'));
function togglePinTile(tileId){pinnedPeerId=(pinnedPeerId===tileId)?null:tileId;refreshTilesLayout()}
function refreshTilesLayout(){
  var grid=$('grpVideosGrid');if(!grid)return;
  Array.prototype.slice.call(grid.children).forEach(function(t){
    if(!t.classList.contains('grp-tile'))return;
    var isPinned=(t.id===pinnedPeerId);
    t.classList.toggle('pinned',isPinned);
    var pinBadge=t.querySelector('.pin-badge');
    if(isPinned&&!pinBadge){var nameDiv=t.querySelector('.grp-tile-name');if(nameDiv){var b=document.createElement('span');b.className='pin-badge app-word';b.textContent='📌 مثبت';nameDiv.appendChild(b)}}
    else if(!isPinned&&pinBadge)pinBadge.remove();
  });
  if(pinnedPeerId){var tt=$(pinnedPeerId);if(tt)grid.prepend(tt)}
  fitTileVideos();
}
function toggleCallChatArea(fromPop){
  /* Minimize call stage into draggable floating mini-box so user can chat OR play games while talking! */
  roomMinimizedToPip=!roomMinimizedToPip;
  callChatHidden=false;
  $('msgsScroll').classList.remove('hidden');
  $('chatbar').classList.remove('hidden');
  showGrpStage(!roomMinimizedToPip,fromPop);
  closeGrpTools();
  renderLocalRoomTile();
}
/* The group call screen. On a phone it takes the whole screen, like a one-to-one call; on a computer it sits
   above the chat and can be made big. While it is big, the phone's back button makes it small again (it does not
   hang up). Everything that shows or hides the screen goes through here. */
var PHONE_CALL_MQ=window.matchMedia?window.matchMedia('(max-width:759px),(max-height:520px)'):{matches:true};
function roomCallGroup(){return myGroups.find(function(x){return sameId(x.id,activeCallRoomId||activeGrpId)})}
function showGrpStage(on,fromPop){
  var st=$('grpCallStage');if(!st)return;
  st.classList.toggle('hidden',!on);
  st.classList.toggle('idle',!inRoomCall);
  if(!on)roomBig=false;
  syncGrpStage(fromPop);
}
function syncGrpStage(fromPop){
  var st=$('grpCallStage');if(!st)return;
  var on=!st.classList.contains('hidden'),big=on&&(PHONE_CALL_MQ.matches||roomBig);
  st.classList.toggle('big',big);if(!big)ringOver('grpCallStage');
  document.documentElement.classList.toggle('call-big',big);
  if(big){if(!hasLayer('grpcall'))pushLayer('grpcall')}else if(!fromPop)dropLayer('grpcall');
  if(!on)return;
  var g=roomCallGroup(),call=!!(g&&isCallCode(g.code)),t=$('stageTitle');
  t.classList.toggle('noi18n',!!(g&&!call&&g.name));
  t.textContent=call||!g?'مكالمة بالرابط':(g.name||'مجموعة');
  $('stageInvite').classList.toggle('hidden',isGuestMode||!inRoomCall);
  $('stageInvite').setAttribute('aria-label',call?'أرسل رابط المكالمة':'ادعُ إلى المكالمة');
  $('stageBig').classList.toggle('hidden',PHONE_CALL_MQ.matches);
  $('stageBig').innerHTML=ic(roomBig?'shrink':'expand');
  $('stageBig').setAttribute('aria-label',roomBig?'تصغير':'ملء الشاشة');
  renderStageInfo();
}
if(PHONE_CALL_MQ.addEventListener)PHONE_CALL_MQ.addEventListener('change',function(){syncGrpStage()});
/* A group call that is answered, or made big again from the small window, while a game or a photo is open: it comes over them, and on a
   computer it needs the whole screen for that. Its other ways in are left alone, as a new call by link shows the link on top of it. */
function stageOverAll(){
  if(!openWindows('grpCallStage').length)return;
  roomBig=!PHONE_CALL_MQ.matches;syncGrpStage();
  ringFront('grpCallStage');
}
function stageHides(){return !!under.grpCallStage&&under.grpCallStage.length>0}
function toggleStageBig(){
  if(roomBig&&stageHides()){toggleCallChatArea();return}     // its place is under the game: the small window is over it
  roomBig=!roomBig;syncGrpStage();
}
/* Back button on the big screen: on a phone the call becomes the small window over the chat, on a computer it returns to its place */
function grpStageBack(){
  if(PHONE_CALL_MQ.matches||stageHides()){
    if(inRoomCall&&!roomMinimizedToPip)toggleCallChatArea(true);
    else{showGrpStage(false,true);if(!inRoomCall&&activeIsGroup){roomNeedsTapToJoin=false;$('grpJoinCallBtn').classList.remove('hidden')}}
  }else{roomBig=false;syncGrpStage(true)}
}
function onStageBack(){if(hasLayer('grpcall'))history.back();else grpStageBack()}
/* A call by link: send the link. A group: its members, who is here and who is not, with a bell beside each one. */
function inviteToRoomCall(){
  var g=roomCallGroup();if(!g)return;
  if(isCallCode(g.code))copyCurrentGrpLink();else openGrpMembersModal(g.id);
}
/* The members window is open while someone comes in or leaves: show it as it is now */
function refreshCallPeople(){
  var m=$('grpMembersModal');
  if(inRoomCall&&m.classList.contains('on')&&m.classList.contains('in-call'))openGrpMembersModal(activeCallRoomId);
}
/* What people see for somebody in the call. The phone of a guest says "Guest 3"; the group knows the name that he wrote at the door */
function roomShown(n){return isGuestName(n)?shownName(n,roomCallGroup()):n}
/* The name on his place on the screen, and the word guest, which is never cut off */
function roomNameTile(pid,n){
  var el=$('grp-nm-'+pid.replace(/[^a-zA-Z0-9_-]/g,'_'));if(!el)return;
  var says=guestSays(n,roomCallGroup()),sp=el.querySelector('span'),em=el.querySelector('em');
  if(sp)sp.textContent=says||n;
  if(says&&!em){em=document.createElement('em');em.className='app-word';em.textContent='ضيف';if(sp)sp.after(em)}
  else if(!says&&em)em.remove();
}
/* Who of the group is in the call with me now: accounts, and guests by the name they have in the group */
function roomUsersHere(){
  var k=window._roomPeerUserKeys||{},here={};
  Object.keys(k).forEach(function(pid){
    var u=roomNames[pid]||(k[pid].indexOf('acc_')===0?k[pid].slice(4):k[pid].indexOf('guest_')===0?roomPeerNames[pid]:'');
    if(u)here[u]=true;
  });
  return here;
}
/* The classroom tools of a group call (raise hand, react, timer, quiz, map) in one small sheet, each with its name */
function toggleGrpTools(){
  var t=$('grpTools');if(!t)return;
  if(t.classList.contains('hidden')){belowBoardHead();t.classList.remove('hidden');setTimeout(function(){document.addEventListener('pointerdown',grpToolsOutside,true)},0)}
  else closeGrpTools();
  var b=$('grpToolsBtn');if(b)b.setAttribute('aria-expanded',t.classList.contains('hidden')?'false':'true');
}
/* On the board the tools open under its head and under the line of the timer and the raised hands, so all of it stays in sight. */
function belowBoardHead(){
  var st=$('grpCallStage'),box=st.getBoundingClientRect(),low=0;
  st.querySelectorAll('.wb-top,.wb-head,.rt-strip.on').forEach(function(e){
    var r=e.getBoundingClientRect();if(r.top<box.top+box.height/2)low=Math.max(low,r.bottom);     // on a phone on its side that line is at the bottom
  });
  if(low)st.style.setProperty('--wb-below',Math.round(low-box.top+8)+'px');
}
function closeGrpTools(){
  var t=$('grpTools');if(t)t.classList.add('hidden');
  var b=$('grpToolsBtn');if(b)b.setAttribute('aria-expanded','false');
  document.removeEventListener('pointerdown',grpToolsOutside,true);
}
function grpToolsOutside(e){if(!(e.target&&e.target.closest&&e.target.closest('#grpTools,#grpToolsBtn,.wb-c')))closeGrpTools()}
// onTap (optional): fired when the element is tapped without dragging and not on a button —
// used to let a tap on the mini call window bring the call back full-size.
function makeElementDraggable(el,onTap){
  if(!el)return;
  if(onTap)el._onTap=onTap;
  if(el.dataset.dragReady)return;
  el.dataset.dragReady='1';
  var startX=0,startY=0,origLeft=0,origTop=0,dragging=false,moved=0,downT=0,fromBtn=false;
  function onDown(e){
    fromBtn=!!(e.target&&e.target.closest&&e.target.closest('button'));
    if(fromBtn||(el.parentNode&&el.parentNode.id==='grpVideosGrid'))return;      // in its place among the others: nothing to drag
    var pt=e.touches?e.touches[0]:e,rect=el.getBoundingClientRect();
    dragging=true;moved=0;downT=Date.now();startX=pt.clientX;startY=pt.clientY;origLeft=rect.left;origTop=rect.top;
    if(getComputedStyle(el).position==='fixed'){
      el.style.right='auto';el.style.bottom='auto';el.style.left=origLeft+'px';el.style.top=origTop+'px';
    }else{
      var pr=(el.offsetParent||el.parentElement).getBoundingClientRect();
      origLeft=rect.left-pr.left;origTop=rect.top-pr.top;
      el.style.right='auto';el.style.bottom='auto';el.style.left=origLeft+'px';el.style.top=origTop+'px';
    }
  }
  function onMove(e){
    if(!dragging)return;
    var pt=e.touches?e.touches[0]:e;
    moved=Math.max(moved,Math.abs(pt.clientX-startX)+Math.abs(pt.clientY-startY));
    if(moved>=8)el.dataset.moved='1';
    var isFixed=(getComputedStyle(el).position==='fixed');
    var parent=isFixed?{clientWidth:window.innerWidth,clientHeight:window.innerHeight}:(el.offsetParent||el.parentElement);
    if(!parent)return;
    var maxX=Math.max(0,parent.clientWidth-el.offsetWidth),maxY=Math.max(0,parent.clientHeight-el.offsetHeight);
    el.style.left=Math.max(0,Math.min(maxX,origLeft+pt.clientX-startX))+'px';
    el.style.top=Math.max(0,Math.min(maxY,origTop+pt.clientY-startY))+'px';
  }
  function onUp(e){
    // a quick tap that barely moved, off the buttons = bring the call back
    if(dragging&&!fromBtn&&moved<8&&(Date.now()-downT)<500&&typeof el._onTap==='function'){
      if(e&&e.type==='touchend'&&e.cancelable)e.preventDefault();     // or the same tap would also press whatever appears under the finger
      el._onTap();
    }
    dragging=false;
  }
  /* the phone was turned: back to its own corner, or it could be left outside the screen */
  var lastW=window.innerWidth;
  window.addEventListener('resize',function(){if(window.innerWidth===lastW)return;lastW=window.innerWidth;el.style.left=el.style.top=el.style.right=el.style.bottom='';delete el.dataset.moved});
  el.addEventListener('mousedown',onDown);window.addEventListener('mousemove',onMove);window.addEventListener('mouseup',onUp);
  el.addEventListener('touchstart',onDown,{passive:true});window.addEventListener('touchmove',onMove,{passive:true});window.addEventListener('touchend',onUp);
}
function renderLocalRoomTile(){
  var pipBox=$('grpSelfPip'),vid=$('grpLocalVid');if(!pipBox||!vid)return;
  makeElementDraggable(pipBox);
  var hasVid=!!(roomLocalStream&&roomLocalStream.getVideoTracks().length>0&&roomCamOn&&!roomMinimizedToPip);
  if(hasVid){pipBox.classList.add('on');if(vid.srcObject!==roomLocalStream)vid.srcObject=roomLocalStream;vid.play().catch(function(){})}
  else{pipBox.classList.remove('on');vid.srcObject=null}
  pipBox.classList.toggle('back-cam',roomFacing==='environment');
  var fl=$('grpFlipBtn');if(fl)fl.classList.toggle('hidden',!isTouch());
  refreshTilesLayout();
  renderStageInfo();
}
/* Their profile picture, or the first letter of their name. The key says which account they came in with. */
function roomPeerAvatar(peerId,name){
  var k=(window._roomPeerUserKeys||{})[peerId]||'',u=k.indexOf('acc_')===0?k.slice(4):'';
  if(k.indexOf('guest_')===0)return GUEST_AVATAR;
  return codeByUser[u]?getAvatar(codeByUser[u]):letterAvatar(name||'مشارك',u||name,false);
}
function ensureRemoteRoomTile(peerId,peerName){
  var grid=$('grpVideosGrid');if(!grid)return null;
  var safeId=peerId.replace(/[^a-zA-Z0-9_-]/g,'_'),tileId='grp-tile-'+safeId,tile=$(tileId);
  if(!tile){
    tile=document.createElement('div');tile.id=tileId;tile.className='grp-tile';
    tile.onclick=function(){togglePinTile(tileId)};
    tile.innerHTML='<video id="grp-vid-'+safeId+'" autoplay playsinline muted></video>'
      +'<audio id="grp-aud-'+safeId+'" autoplay playsinline></audio>'
      +'<img class="grp-tile-av" id="grp-av-'+safeId+'" alt="">'
      +'<div class="call-fx" id="fx-'+safeId+'" role="status"></div><div class="grp-tile-name" id="grp-nm-'+safeId+'"><i class="grp-mic-off app-word" role="img" aria-label="المايك مغلق">'+ic('micOff','svg-ic-xs')+'</i><span dir="auto">'+esc(peerName||'مشارك')+'</span></div>';
    var emp=$('stageEmpty');if(emp)emp.remove();
    /* The name on it opens the card of that person, where there is one (js/group-people.js: window.groupPerson(user) says whether it did) */
    tile.querySelector('.grp-tile-name').onclick=function(e){var u=roomWho(peerId);if(u&&typeof window.groupPerson==='function'&&window.groupPerson(u))e.stopPropagation()};
    grid.appendChild(tile);
    if(soundOn())tone(660,0,0.12,0.06);
    refreshCallPeople();
  }
  if(peerName)roomNameTile(peerId,peerName);
  var av=$('grp-av-'+safeId),nm=peerName||roomPeerNames[peerId]||'مشارك';
  if(av){var src=roomPeerAvatar(peerId,nm);av.onerror=function(){av.onerror=null;av.src=letterAvatar(nm,nm,false)};if(av.getAttribute('src')!==src)av.src=src}
  tile.classList.toggle('mic-off',roomPeerMic[peerId]===false);fxDraw(peerId);
  refreshTilesLayout();
  renderStageInfo();
  return safeId;
}
/* A ring around whoever is speaking. The level comes with the sound itself, so it costs a slow phone nothing. */
function startRoomTalkWatch(){
  stopRoomTalkWatch();
  roomTalkTimer=setInterval(function(){
    Object.keys(roomPcs).forEach(function(pid){
      var t=$('grp-tile-'+pid.replace(/[^a-zA-Z0-9_-]/g,'_')),lv=0;if(!t)return;
      try{roomPcs[pid].getReceivers().forEach(function(r){
        if(r.track&&r.track.kind==='audio'&&r.getSynchronizationSources)r.getSynchronizationSources().forEach(function(x){lv=Math.max(lv,x.audioLevel||0)});
      })}catch(e){}
      if(lv>0.02&&roomPeerMic[pid]!==false)t._talkAt=Date.now();
      t.classList.toggle('talking',!!t._talkAt&&Date.now()-t._talkAt<800);
    });
  },300);
}
function stopRoomTalkWatch(){if(roomTalkTimer){clearInterval(roomTalkTimer);roomTalkTimer=null}}
function removeRemoteRoomTile(peerId){
  var safeId=peerId.replace(/[^a-zA-Z0-9_-]/g,'_'),tile=$('grp-tile-'+safeId);
  if(tile)tile.remove();
  if(typeof callAudTidy==='function')callAudTidy();
  renderStageInfo();refreshCallPeople();
}
function dropRoomPeer(remoteId){
  if(typeof joinBellGone==='function')joinBellGone(remoteId);
  if(typeof callLogGone==='function')callLogGone(remoteId);     // the small line among the messages (js/calllog.js)
  var old=roomPcs[remoteId];delete roomPcs[remoteId];if(old)try{old.close()}catch(e){}
  delete roomSeen[remoteId];delete roomGot[remoteId];
  delete roomPendingIce[remoteId];delete roomPeerCam[remoteId];delete roomPeerMic[remoteId];delete fxOf[remoteId];
  if(typeof roomToolsDrop==='function')roomToolsDrop(remoteId);
  if(typeof groupMapDrop==='function')groupMapDrop(remoteId);
  if(typeof wbPeerLeft==='function')wbPeerLeft(remoteId);
  if(window._roomPeerUserKeys)delete window._roomPeerUserKeys[remoteId];
  removeRemoteRoomTile(remoteId);
  maybeGuestCallEnded();
}
/* A guest in a call link who loses every peer (dropped connection or the other
   side left) would otherwise stay stuck "inside" a dead call, so the (اتصال)
   button never comes back. Re-check after a short delay (to ride over a peer
   reconnecting), and if truly empty, leave the call so the join button returns. */
function maybeGuestCallEnded(){
  if(!(isGuestMode&&inRoomCall))return;
  if(window._guestEndChk)clearTimeout(window._guestEndChk);
  window._guestEndChk=setTimeout(function(){
    window._guestEndChk=null;
    if(!(isGuestMode&&inRoomCall)||Object.keys(roomPcs).length)return;
    var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
    if(g&&isCallCode(g.code)){
      leaveRoomCall();
      toast('انقطعت المكالمة. اضغط (اتصال) للعودة متى شئت.','',{icon:'phone'});
    }
  },1500);
}
async function flushRoomIce(remoteId){
  var p=roomPcs[remoteId],q=roomPendingIce[remoteId];
  if(!p||!p.remoteDescription||!q)return;
  while(q.length>0){var c=q.shift();try{await p.addIceCandidate(new RTCIceCandidate(c))}catch(e){}}
}
function createRoomPeerConnection(remoteId,remoteName,initiator){
  if(roomPcs[remoteId])return roomPcs[remoteId];
  roomPeerNames[remoteId]=remoteName||roomPeerNames[remoteId]||'مشارك';
  var safeId=ensureRemoteRoomTile(remoteId,roomPeerNames[remoteId]);
  var p=new RTCPeerConnection({iceServers:ICE_SERVERS,iceCandidatePoolSize:10});
  roomPcs[remoteId]=p;p._fresh=!!(roomSeen[remoteId]&&roomSeen[remoteId].fresh);
  try{
    var line=p._line=p.createDataChannel('oc',{negotiated:true,id:7});
    line.onmessage=function(e){roomHeard(remoteId,e.data)};
    line.onopen=function(){if(p._fresh){roomWelcome(remoteId,p);roomCatchUp(remoteId)}};
  }catch(e){}
  if(roomLocalStream)roomLocalStream.getTracks().forEach(function(t){var sn=p.addTrack(t.kind==='audio'?fxVoice():t,roomLocalStream);if(t.kind==='audio'){p._voice=sn;p._want=sn.track}});
  roomFeed(remoteId);
  p.onicecandidate=function(e){if(e.candidate)roomIce(remoteId,p,e.candidate)};
  p.ontrack=function(e){
    var stream=(e.streams&&e.streams[0])?e.streams[0]:new MediaStream([e.track]);
    var aud=$('grp-aud-'+safeId);
    if(aud){if(aud.srcObject!==stream)aud.srcObject=stream;callAud(aud,roomMaySpeak(remoteId));aud.volume=1.0;aud.play().catch(function(){})}
    if(e.track.kind==='audio'){p._heard=e.track;if(roomTops.length)roomFeedAll()}
    var vid=$('grp-vid-'+safeId),tileEl=$('grp-tile-'+safeId);
    if(vid){
      vid.muted=true;vid.srcObject=stream;
      var checkVid=function(){
        var vt=stream.getVideoTracks()[0],cam=roomPeerCam[remoteId];
        /* When two people switch their cameras on together, the browser may keep calling the track silent although its pictures arrive: go by the pictures */
        var on=!!vt&&vt.readyState==='live'&&cam!==false&&(!vt.muted||(cam===true&&vid.videoWidth>0));
        vid.classList.toggle('on',on);if(tileEl)tileEl.classList.toggle('has-video',on);
        if(on)vid.play().catch(function(){});
        fitTileVideos();updateMiniCallBar();
        if(typeof wbSync==='function')wbSync();
      };
      vid._check=vid.onloadedmetadata=vid.onresize=checkVid;
      checkVid();stream.onaddtrack=checkVid;e.track.onunmute=checkVid;e.track.onmute=checkVid;e.track.onended=checkVid;
    }
  };
  p.oniceconnectionstatechange=function(){if(p.iceConnectionState==='failed'){try{p.restartIce()}catch(e){}}};
  p.onsignalingstatechange=function(){if(p.signalingState==='stable'&&p._again)roomOffer(remoteId)};
  p.onconnectionstatechange=function(){
    if(roomPcs[remoteId]!==p)return;
    if(p.connectionState==='connected'){roomPictures();if(roomLine(remoteId))roomCatchUp(remoteId)}
    else if(p.connectionState==='failed'||p.connectionState==='closed'){
      roomGone(remoteId);dropRoomPeer(remoteId);roomPictures();if(roomStrict())roomRules();
      roomStir=Date.now();                                    // the line broke: find each other again without waiting. One word for all that broke together
      if(!roomHereT)roomHereT=setTimeout(function(){roomHereT=null;roomSayHere()},300+Math.random()*700);
    }
  };
  if(initiator){
    /* Leave a place for their camera even while mine is off: a camera that is already on then comes with their first answer */
    try{if(!(roomLocalStream&&roomLocalStream.getVideoTracks().length))p.addTransceiver('video',{direction:'recvonly'})}catch(e){}
    roomOffer(remoteId);
  }
  return p;
}
/* ---------- From phone to phone ----------
   What is said during a call (I am here, the board, a raised hand) used to go through the server to everybody. The server carries a hundred
   such messages a second, for the whole app, and counts one for each phone that hears it: about ten people in a call used all of it.
   Now it goes over the line that two phones have anyway (p._line), and through the server only to find each other, or to an app from before this
   (one that does not say v:2; it would leave a line open and read nothing from it).

   While everybody may speak, everybody has a line to everybody. While only the speaker does (grpRules: speak = stage), people have a line to
   those who manage and to nobody else: 25 people are 24 lines then, and not 300. roomTops are those who manage and are here. The first of them
   passes on what is meant for all, and carries the voice of whoever has the floor. */
var ROOM_SOON=3500,ROOM_CALM=30000,ROOM_REST=90000; // how often I say that I am here: at first, later, and while I only listen
var ROOM_UP=3000;                                   // kilobits a second that a phone sends to all of them together, at most
var roomSeen={},roomTops=[],roomStir=0,roomBack=0,roomHereAt=0,roomHereT=null,roomSaid=0,roomGot={},roomCame={};
var roomNames={},roomNamesOff=false,roomNamesT=null,roomTold=0,roomTelling=false,roomWere=null,roomRulesT=null;
var roomMixCtx=null,roomMixIn={},roomMixOut={};
function roomClean(){
  clearTimeout(roomNamesT);clearTimeout(roomRulesT);clearTimeout(roomHereT);roomNamesT=roomRulesT=roomHereT=null;
  roomSeen={};roomCame={};roomTops=[];roomHeld={};roomStir=Date.now();roomHereAt=0;roomGot={};roomNames={};roomNamesOff=false;roomTold=0;roomTelling=false;roomWere=null;
  if(roomMixCtx)try{roomMixCtx.close()}catch(e){}
  roomMixCtx=null;roomMixIn={};roomMixOut={};
}

/* Who is behind a phone. What it says of itself is enough while everybody may speak; otherwise the server knows (call_enter, call_people), and
   until it has said so nobody is taken for a teacher. */
function roomStage(){var g=roomCallGroup();return !!g&&typeof grpRules==='function'&&grpRules(g).speak==='stage'}
function roomStrict(){var g=roomCallGroup();return roomStage()||!!(g&&g.muted&&Object.keys(g.muted).length)}
function roomWho(pid){
  if(pid===getRoomSelfId())return me?me.user:'';
  if(roomNames[pid])return roomNames[pid];
  var k=(window._roomPeerUserKeys||{})[pid]||'',says=k.indexOf('acc_')===0?k.slice(4):k.indexOf('guest_')===0?(roomPeerNames[pid]||''):'';
  if(!roomStrict()||roomNamesOff||(says&&!grpCan(roomCallGroup(),says).speak))return says;       // nobody makes up a name that may do nothing
  roomAskNames(pid);return '';
}
async function roomTell(){                         // and once a minute that I am still here: those who are not in the call see how many are
  var g=roomCallGroup(),r;if(!g||!g.rules||Date.now()-roomTold<60000||roomTelling)return;             // no rules in its row: a server from before them
  var call=activeCallRoomId;roomTelling=true;
  try{r=await db.rpc('call_enter',{p_gid:String(g.id),p_peer:getRoomSelfId(),p_on:true})}catch(e){r={error:e}}
  roomTelling=false;if(!inRoomCall||!sameId(call,activeCallRoomId))return;
  if(!r.error)roomTold=Date.now()-(roomTold?0:52000);                     // the first time, again soon: my leaving a moment ago may have arrived after it
  else if(/PGRST202|42883/.test(r.error.code||''))roomTold=Infinity;     // it does not know this
  else if(r.error.message==='full'){leaveRoomCall();toast('المكالمة ممتلئة الآن. حاول بعد قليل.','err')}
}
function roomAskNames(pid){
  var s=roomSeen[pid];if(!s||roomNamesT||(s.asked||0)>5)return;
  s.asked=(s.asked||0)+1;
  roomNamesT=setTimeout(async function(){
    var g=roomCallGroup(),r;
    try{r=await db.rpc('call_people',{p_gid:String(g&&g.id)})}catch(e){r={error:e}}
    roomNamesT=null;if(!inRoomCall)return;
    if(r.error)roomNamesOff=/PGRST202|42883/.test(r.error.code||'');
    else(r.data||[]).forEach(function(x){roomNames[x.peer]=x.who;roomCame[x.peer]=Date.parse(x.at)||0});     // a name of a phone never changes
    roomRules();roomUnhold();
  },[60,700,1500,3000,6000,12000][s.asked-1]);
}
function roomCan(pid){var w=roomWho(pid);return w?grpCan(roomCallGroup(),w):null}
function roomMaySpeak(pid){if(!roomStrict())return true;var c=roomCan(pid);return !!(c&&c.speak)}
/* May this message of theirs do what it says? Somebody who is silenced only raises a hand and answers. While only the speaker speaks, the others
   do not open a board or a question for everybody, but they draw where they were let. */
function roomLets(d){
  var lead=roomLeadOnly(d),tool=!lead&&roomToolMsg(d);
  if(lead||tool){
    var w=roomSure(d.from);if(w===null)return 'wait';
    var g=roomCallGroup();
    if(lead)return grpLead(g,w);
    if(d.wb&&!roomDrawOk(w))return false;
    if(!d.wb&&!grpTools(g,w))return false;
  }
  if(!roomStrict())return true;
  var c=roomCan(d.from);
  if(c&&c.speak)return true;
  if(d.rt?/^(hand|quiz_ans)$/.test(d.rt_t):d.wb&&(d.act==='want'||d.act==='pic'&&d.to))return true;
  if(!c||c.silent)return false;
  if(d.rt)return d.rt_t==='emoji';
  if(d.wb)return roomDraws(d)&&typeof wbLetsOthers==='function'&&wbLetsOthers();
  return !!d.gm;
}
/* What only a manager says to everybody: the timer, a question and its end, opening the board and who may draw on it. A phone that is not
   a manager's may still answer a question, raise a hand, send a late comer the board as it is (state, strokes, all), and ask for the picture of a
   sticker or give it to who asks (want, and pic for one of them). */
function roomLeadOnly(d){
  if(d.rt)return /^(timer|timer_stop|quiz|quiz_end|quiz_close)$/.test(d.rt_t);
  if(d.wb)return /^(open|mode|allow|clear|unclear|imgclear)$/.test(d.act)||(d.act==='img'&&!d.late);
  return false;
}
/* What the tools of the group decide (grpTools): reacting, the map, drawing */
function roomToolMsg(d){return d.rt?d.rt_t==='emoji':d.wb?roomDraws(d):!!d.gm}
function roomDraws(d){return /^(begin|pts|end|shape|undo|stk|mv)$/.test(d.act)||d.act==='pic'&&!d.to}
/* May this member draw on the board now? Managers and those they let always; otherwise as the board says, while the group lets everybody */
function roomDrawOk(w){
  var g=roomCallGroup();if(!g)return true;
  if(grpAdmin(g,w)||grpIn(g.tools_ok,w))return !grpSilentUntil(g,w)||grpAdmin(g,w);
  return grpTools(g,w)&&(typeof wbLetsOthers!=='function'||!(typeof wbOpen==='function'&&wbOpen())||wbLetsOthers());     // a board not seen yet comes up with the first stroke
}
/* Who is behind a phone, as the server says (call_people). Until it has, what the phone says of itself, once the server cannot tell.
   null: asked, and what came from there waits for the answer (roomHold). */
function roomSure(pid){
  if(pid===getRoomSelfId())return me?me.user:'';
  if(roomNames[pid])return roomNames[pid];
  var s=roomSeen[pid],k=(window._roomPeerUserKeys||{})[pid]||'';
  if(roomNamesOff||!s||(s.asked||0)>5)return k.indexOf('acc_')===0?k.slice(4):k.indexOf('guest_')===0?(roomPeerNames[pid]||''):'';
  roomAskNames(pid);return null;
}
var roomHeld={};
function roomHold(d){var q=roomHeld[d.from]=roomHeld[d.from]||[];if(q.length<400)q.push(d)}     // a photo of the board is up to 400 pieces (wbOnRemote)
function roomUnhold(){var h=roomHeld;roomHeld={};Object.keys(h).forEach(function(pid){h[pid].forEach(handleRoomAvSignal)})}
/* My own microphone and camera, when it is not my turn */
function roomNotNow(){
  if(roomMaySpeak(getRoomSelfId()))return false;
  var c=grpCan(roomCallGroup(),me&&me.user);
  toast(c.silent?'أسكتك مدير المجموعة الآن.':'المتحدث فقط يتكلم الآن. ارفع يدك.','',{icon:'micOff'});
  return true;
}

/* ---- the lines ---- */
function roomLine(pid){                             // one that broke still says "open" for half a minute
  var p=roomPcs[pid];return p&&p._fresh&&p._line&&p._line.readyState==='open'&&!/^(disconnected|failed|closed)$/.test(p.connectionState)?p._line:null;
}
function roomPut(pid,text){var l=roomLine(pid);if(!l)return false;try{l.send(text);return true}catch(e){return false}}
/* Somebody who manages has a line to all, and hands on what is for one of them. Only where the server has said that they do. */
function roomHandsOn(pid){var w=roomNames[pid];return !!w&&grpCan(roomCallGroup(),w).manage}
function roomSend(o,aloud){                         // aloud: through the server, whoever has a line
  if(!roomCallCh)return;
  var m=Object.assign({from:getRoomSelfId(),fx:fxMine,v:2},o),text;
  if(!aloud&&m.type!=='join'||m.to){
    if(m.to){
      text=JSON.stringify(m);
      if(roomPut(m.to,text))return;
      for(var k in roomPcs)if(k!==m.to&&roomHandsOn(k)&&roomPut(k,text))return;
    }else{
      m.s=++roomSaid;                               // counted: what comes twice is taken once, and what overtakes waits (roomTake)
      text=JSON.stringify(m);
      var out=text.length<9000?roomOutside():null,often=roomOften(m);
      if(out&&(!out.length||often)){
        for(var i in roomPcs)roomPut(i,text);
        if(often&&m.act!=='mv')out.forEach(roomMissed);          // where a sticker stops is told to everybody
        return;
      }
    }
  }
  roomCallCh.send({type:'broadcast',event:'av_sig',payload:m});
}
/* Those who do not hear it without the server. Somebody who came a moment ago is not one of them: they are told how things stand when their line is
   open, or after some seconds without it (roomWelcome). From then on they hear all that is said, and until their line opens that is by the server. */
function roomOutside(){
  var pass=roomTops.length&&roomTops.indexOf(getRoomSelfId())<0&&!!roomLine(roomTops[0]);
  return Object.keys(roomSeen).filter(function(pid){
    var s=roomSeen[pid],p=roomPcs[pid];
    return !roomLine(pid)&&!(s.fresh&&((pass&&roomTops.indexOf(pid)<0)||(Date.now()-s.since<12000&&!(p&&p._welcomed))));
  });
}
/* A hand that draws says fourteen things a second. In a class, one phone without a line would send all of them through the server to all the others,
   and that is more than the server takes for the whole app. So it is not told, and gets the board as it is when it has a line, or now and then. */
function roomOften(m){return !!m.wb&&/^(begin|pts|end|mv)$/.test(m.act)&&Object.keys(roomSeen).length>5}
function roomMissed(pid){var s=roomSeen[pid];if(s&&!s.missed)s.missed=Date.now()}
function roomCatchUp(pid){var s=roomSeen[pid];if(!s||!s.missed)return;s.missed=0;if(typeof wbWelcome==='function')wbWelcome(pid,true)}
function roomHeard(pid,text){
  var d;try{d=JSON.parse(text)}catch(e){return}
  if(!d||typeof d!=='object')return;
  var mine=getRoomSelfId(),own=d.from===pid;
  if(!own&&!roomHandsOn(pid)&&!(pid===roomTops[0]&&!d.type))return;
  if(d.to&&d.to!==mine){
    if(own&&grpAdmin(roomCallGroup(),me&&me.user)&&!roomPut(d.to,text)&&roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:d});
    return;
  }
  /* The first two of them do, so that nothing is lost while one comes or goes. What comes twice is counted (roomTake). */
  var at=roomTops.indexOf(mine);
  if(own&&!d.to&&at>=0&&at<2&&roomTops.indexOf(pid)<0)Object.keys(roomPcs).forEach(function(o){
    if(o!==pid&&roomTops.indexOf(o)<0&&!roomPut(o,text)&&roomOften(d)&&d.act!=='mv')roomMissed(o);
  });
  roomTake(d);
}
/* In the order in which they were said. One that is missing is waited for, not for long, and is still taken when it comes after all. */
function roomTake(d){
  if(!d||typeof d.s!=='number'||!d.from){handleRoomAvSignal(d);return}     // an app from before calls a piece of a photo s too
  var q=roomGot[d.from];
  if(!q){                                           // the first that I hear of them does not wait. One from before it may still be on its way
    q=roomGot[d.from]={n:d.s-1,wait:{},lost:{},t:0};
    for(var i=d.s-1;i>0&&i>d.s-30;i--)q.lost[i]=1;
  }
  if(d.s<=q.n){if(!q.lost[d.s])return;delete q.lost[d.s];handleRoomAvSignal(d);return}
  q.wait[d.s]=d;roomNext(q);
}
function roomNext(q){
  for(var d;(d=q.wait[q.n+1]);){delete q.wait[++q.n];handleRoomAvSignal(d)}
  var left=Object.keys(q.wait).map(Number);
  if(!left.length){clearTimeout(q.t);q.t=0;return}
  if(!q.t)q.t=setTimeout(function(){
    q.t=0;var to=Math.min.apply(null,Object.keys(q.wait).map(Number));
    if(to-q.n<200)while(q.n<to-1)q.lost[++q.n]=1;else q.n=to-1;
    roomNext(q);
  },500);
}

/* While only the speaker speaks, people do not have a line to each other. The first of those who manage tells whoever comes in who is here already,
   and the others when somebody's line is lost. */
function roomFirst(){return roomTops.length>0&&roomTops[0]===getRoomSelfId()}
function roomTellPeople(pid){
  if(!roomFirst())return;
  var k=window._roomPeerUserKeys||{};
  roomSend({type:'people',to:pid,list:Object.keys(roomSeen).filter(function(o){return o!==pid&&roomSeen[o].fresh}).map(function(o){return [o,roomPeerNames[o]||'',k[o]||'']})});
}
function roomPeople(d){
  if(!roomHandsOn(d.from)||!Array.isArray(d.list))return;
  d.list.slice(0,200).forEach(function(x){
    if(!x||typeof x[0]!=='string'||x[0]===getRoomSelfId()||roomSeen[x[0]])return;
    roomSeen[x[0]]={since:0,at:Date.now(),fresh:true};
    if(!roomPeerNames[x[0]])roomPeerNames[x[0]]=String(x[1]||'مشارك').slice(0,80);
    if(!window._roomPeerUserKeys[x[0]])window._roomPeerUserKeys[x[0]]=String(x[2]||'').slice(0,120);
  });
  roomRules();
}
function roomGone(pid){
  if(!roomFirst())return;
  var t=JSON.stringify({type:'leave',from:pid,quiet:1,v:2});
  Object.keys(roomPcs).forEach(function(o){if(o!==pid)roomPut(o,t)});
}

/* ---- finding each other ---- */
function roomSayHere(to){
  if(!inRoomCall||!roomCallCh)return;
  if(typeof to!=='string'){to=undefined;roomHereAt=Date.now()}
  var o={type:'join',userKey:getRoomUserKey(),userName:me?me.user:'',name:(me&&(me.name||me.user))||'مشارك'};if(to)o.to=to;
  roomSend(o);
}
function roomTick(){
  if(!inRoomCall)return;
  var now=Date.now();
  Object.keys(roomSeen).forEach(function(pid){
    var p=roomPcs[pid];
    if((!p||p.connectionState!=='connected')&&now-roomSeen[pid].at>(p||!roomTops.length?95000:200000))dropRoomPeer(pid);             // they went without a word
    else if(!p&&roomWants(pid)&&(roomSeen[pid].tries||0)<9)roomReach(pid);          // I heard them, and they did not hear me ask
    if(p&&p.connectionState==='connected'&&now-(roomSeen[pid].missed||now)>12000)roomCatchUp(pid);       // an app from before: it hears me, and has no line
  });
  if(now-roomBack<15000)roomMend();
  roomTell();roomWake();roomFeedAll();
  if(now-roomHereAt>=(now-roomStir<12000?ROOM_SOON:!roomTops.length||roomTops.indexOf(getRoomSelfId())>=0||!roomLine(roomTops[0])?ROOM_CALM:ROOM_REST)-300)roomSayHere();
}
/* My own network was away and is back (it is another one now, perhaps). The lines that broke with it would be tried for half a minute more: new ones
   instead, one after the other */
function roomMend(){
  Object.keys(roomPcs).filter(function(pid){return /^(disconnected|failed)$/.test(roomPcs[pid].connectionState)}).forEach(function(pid,i){
    var p=roomPcs[pid];
    setTimeout(function(){if(inRoomCall&&roomPcs[pid]===p&&roomSeen[pid]&&p.connectionState!=='connected'){roomForget(pid);roomReach(pid)}},i*80);
  });
}
function roomSaw(d){
  var s=roomSeen[d.from],came=!s;
  if(came)s=roomSeen[d.from]={since:Date.now()};
  s.at=Date.now();s.fresh=d.v>=2;if(d.name)roomPeerNames[d.from]=d.name;
  if(s.asked>5&&!roomNames[d.from])s.asked=3;
  if(came&&typeof joinBellCame==='function')joinBellCame(d.from);
  if(came&&typeof callLogCame==='function')callLogCame(d.from);     // the bell at the door (js/joinbell.js)
  if(!came||!roomStrict())return;
  roomRules();
  /* We have no line, but what I raised or opened is for them too. A moment later, when they have one to somebody who hands it on. */
  setTimeout(function(){
    if(!roomSeen[d.from]||roomPcs[d.from])return;
    if(typeof wbWelcome==='function')wbWelcome(d.from);
    if(typeof roomToolsWelcome==='function')roomToolsWelcome(d.from);
  },4000);
}
function roomWants(pid){return !roomTops.length||roomTops.indexOf(pid)>=0||roomTops.indexOf(getRoomSelfId())>=0||!(roomSeen[pid]||{}).fresh}
/* The line, not the person: they are still in the call */
function roomForget(pid){var p=roomPcs[pid];delete roomPcs[pid];delete roomPendingIce[pid];if(p)try{p.close()}catch(e){}}
/* The one with the greater name offers, the other asks for it */
function roomReach(pid){
  var s=roomSeen[pid]||{};if(roomPcs[pid])return;
  if(getRoomSelfId()>pid){createRoomPeerConnection(pid,roomPeerNames[pid],true);return}
  if(s.next>Date.now())return;
  s.next=Date.now()+1500;s.tries=(s.tries||0)+1;roomSayHere(pid);
}
function roomArrange(){
  var mine=getRoomSelfId(),was=roomTops.join(),all;
  if(!roomStage())roomTops=[];
  else{
    all=[mine].concat(Object.keys(roomSeen));
    roomTops=all.filter(function(pid){var c=roomCan(pid);return !!(c&&c.manage)});
    if(!roomTops.length)roomTops=all.filter(roomMaySpeak);          // nobody who manages is here: whoever has the floor
    /* The one who came first, for as long as they are here: a voice that passes through one phone does not move to another in the middle of a word */
    roomTops.sort(function(a,b){return (roomCame[a]||1e15)-(roomCame[b]||1e15)||(a<b?-1:1)});
    if(!roomTops.length)roomTops=[''];                              // nobody may speak: no lines yet
    Object.keys(roomPcs).forEach(function(pid){
      if(roomWants(pid)||!roomWho(pid))return;
      roomForget(pid);removeRemoteRoomTile(pid);
    });
  }
  /* What changed is the rule, not one person: not all at the same moment */
  Object.keys(roomSeen).forEach(function(pid,i){
    if(!roomPcs[pid]&&roomWants(pid))setTimeout(function(){if(inRoomCall&&roomSeen[pid]&&roomWants(pid))roomReach(pid)},was===roomTops.join()?0:i*60);
  });
}
/* The addresses at which a phone can be reached go inside the offer and the answer; those found later follow together. An app from before takes them one by one. */
function roomGather(p){
  return new Promise(function(done){
    if(p.iceGatheringState==='complete')return done();
    var t=setTimeout(done,700);
    p.addEventListener('icegatheringstatechange',function(){if(p.iceGatheringState==='complete'){clearTimeout(t);done()}});
  });
}
function roomIce(pid,p,c){
  if(!p._told)return;
  if(!p._fresh){roomSend({type:'ice',to:pid,candidate:c});return}
  (p._late=p._late||[]).push(c);p._lateN=0;
  if(!p._lateT)p._lateT=setTimeout(function(){roomLate(pid,p)},1000);
}
/* Said again while there is no sound: the server may have lost it, and for some networks the only address that works is one of these */
function roomLate(pid,p){
  p._lateT=0;
  if(roomPcs[pid]!==p||(p._lateN&&p.connectionState==='connected'))return;
  roomSend({type:'ice',to:pid,candidates:p._late});
  if(++p._lateN<3)p._lateT=setTimeout(function(){roomLate(pid,p)},2500);
}

/* ---- what they hear and see of me ---- */
/* Nothing while my microphone is closed or it is not my turn: silence costs as much to send as a voice. The first of those who manage sends the
   voices of the others who have the floor together with their own. */
function roomFeed(pid){
  var p=roomPcs[pid];if(!p||!p._voice)return;
  var t=roomVoiceFor(pid);if(p._want===t)return;                 // what it was told last: its track changes a moment later
  p._want=t;p._voice.replaceTrack(t).catch(function(){if(p._want===t)p._want=undefined});
}
function roomFeedAll(){Object.keys(roomPcs).forEach(roomFeed);roomMixTidy()}
function roomVoiceFor(pid){
  var mine=roomMicMuted||!roomMaySpeak(getRoomSelfId())?null:fxVoice();
  var old=function(o){return !(roomSeen[o]||{}).fresh};         // an app from before has a line to everybody: it is not to be heard twice, nor to hear twice
  if(!roomTops.length||roomTops[0]!==getRoomSelfId()||roomTops.indexOf(pid)>=0||old(pid))return mine;
  var on=Object.keys(roomPcs).filter(function(o){return o!==pid&&roomTops.indexOf(o)<0&&!old(o)&&roomPcs[o]._heard&&roomPeerMic[o]!==false&&roomMaySpeak(o)});
  return on.length?roomMix((mine?[mine]:[]).concat(on.map(function(o){return roomPcs[o]._heard}))):mine;
}
function roomMix(tracks){
  var key=tracks.map(function(t){return t.id}).sort().join('|'),out=roomMixOut[key];
  try{
    if(!roomMixCtx){
      roomMixCtx=new (window.AudioContext||window.webkitAudioContext)();
      roomMixCtx.onstatechange=function(){if(inRoomCall)roomFeedAll()};
    }
    if(roomMixCtx.state!=='running'){roomWake();return tracks[0]}      // it would be silence: better one voice than none
    if(!out){
      out=roomMixOut[key]=roomMixCtx.createMediaStreamDestination();
      tracks.forEach(function(t){(roomMixIn[t.id]=roomMixIn[t.id]||roomMixCtx.createMediaStreamSource(new MediaStream([t]))).connect(out)});
    }
    out._at=Date.now();
    return out.stream.getAudioTracks()[0];
  }catch(e){return tracks[0]}
}
function roomMixTidy(){
  Object.keys(roomMixOut).forEach(function(k){
    var o=roomMixOut[k];if(Date.now()-o._at<3000)return;
    k.split('|').forEach(function(id){try{roomMixIn[id].disconnect(o)}catch(e){}});
    o.stream.getTracks().forEach(function(t){t.stop()});delete roomMixOut[k];
  });
  var used='|'+Object.keys(roomMixOut).join('|')+'|';            // and the voices that are in none of them any more
  Object.keys(roomMixIn).forEach(function(id){if(used.indexOf('|'+id+'|')<0){try{roomMixIn[id].disconnect()}catch(e){}delete roomMixIn[id]}});
}
/* My camera, to all of them together no more than the phone can send. For more than sixteen people it would be a blur: they have the board. */
function roomPictures(){
  var ids=Object.keys(roomPcs),n=ids.length,each=n<3?0:Math.floor(ROOM_UP/n-62);
  ids.forEach(function(pid){
    var sn=roomVideoSender(roomPcs[pid]);if(!sn||!sn.track)return;
    try{
      var q=sn.getParameters();if(!q.encodings||!q.encodings.length)return;
      var e=q.encodings[0],by=!each||each>=600?1:each>=350?1.5:2,on=!each||each>=120;
      if((e.maxBitrate||0)===each*1000&&e.active===on)return;
      if(each)e.maxBitrate=each*1000;else delete e.maxBitrate;
      e.scaleResolutionDownBy=by;e.active=on;
      sn.setParameters(q).catch(function(){});
    }catch(e2){}
  });
}
function roomHearAll(){
  Object.keys(roomPcs).forEach(function(pid){var a=$('grp-aud-'+pid.replace(/[^a-zA-Z0-9_-]/g,'_'));if(a)callAud(a,roomMaySpeak(pid))});
}

/* ---- the rules of the group, now ----
   After every change of its row, and whenever somebody comes or goes. */
function roomRules(){
  if(!inRoomCall)return;
  var g=roomCallGroup();if(!g)return;
  var now=(g.members||[]).concat(g.owner||[]);
  if(roomWere)roomWere.forEach(function(w){                    // taken out of the group: out of the call too
    if(now.indexOf(w)>=0)return;
    if(me&&w===me.user)roomStillIn();
    else Object.keys(roomSeen).forEach(function(pid){if(roomWho(pid)===w)dropRoomPeer(pid)});
  });
  roomWere=now;
  Object.keys(roomPcs).forEach(function(pid){if(isGuestName(roomPeerNames[pid]))roomNameTile(pid,roomPeerNames[pid])});
  roomArrange();
  if(!roomMaySpeak(getRoomSelfId())&&(!roomMicMuted||roomCamOn)){
    roomMicMuted=true;roomCamOn=false;                          // when it is my turn again, I open them myself
    if(roomLocalStream)roomLocalStream.getTracks().concat(fxTrack||[]).forEach(function(t){t.enabled=false});
    updateRoomCallButtons();renderLocalRoomTile();sendRoomState();
  }else updateRoomCallButtons();
  roomFeedAll();roomHearAll();renderStageInfo();
  if(typeof roomToolsDraw==='function')roomToolsDraw();
  /* a silence that ends by itself */
  clearTimeout(roomRulesT);
  var next=Math.min.apply(null,Object.keys(g.muted||{}).map(function(w){return grpSilentUntil(g,w)||Infinity}).concat(Infinity))-Date.now();
  if(next<864e5)roomRulesT=setTimeout(roomRules,next+300);
}
/* Somebody says that I was taken out. The group knows. */
async function roomStillIn(){
  var g=roomCallGroup();if(!g||!me)return;
  var r;try{r=await db.from('groups').select('owner,members').eq('id',g.id).maybeSingle()}catch(e){return}
  if(r.error||(r.data&&(r.data.owner===me.user||(r.data.members||[]).indexOf(me.user)>=0))||!inRoomCall)return;
  if(guestGrpCode)lsDel('gst_sess_'+guestGrpCode);
  leaveRoomCall(true);
  toast('تم إخراجك من المكالمة من قِبل المنشئ.','err');
  if(isGuestMode)closeChat();
}
/* One step at a time with each person: my own offer and theirs must not run into each other, nor a second offer overtake the answer before it */
function roomInTurn(pid,job){
  roomSigQ[pid]=(roomSigQ[pid]||Promise.resolve()).then(function(){
    return Promise.race([job(),new Promise(function(r){setTimeout(r,8000)})]);
  }).catch(function(e){console.warn('room signal',e)});
}
/* Offer one person what I have now (sound, camera). If the two of us are in the middle of agreeing, it goes right after. */
function roomOffer(pid){
  roomInTurn(pid,async function(){
    var p=roomPcs[pid];if(!p||!roomCallCh)return;
    if(p.signalingState!=='stable'){p._again=true;return}
    p._again=false;
    await p.setLocalDescription(await p.createOffer());
    await roomGather(p);
    if(roomPcs[pid]===p)sendRoomOffer(pid,p);
  });
}
function sendRoomOffer(pid,p){
  p._offeredAt=Date.now();p._told=true;
  clearTimeout(p._again2);p._tries=(p._tries||0)+1;
  if(p._tries<8)p._again2=setTimeout(function(){if(roomPcs[pid]===p&&p.signalingState==='have-local-offer')sendRoomOffer(pid,p)},1500+p._tries*700);      // a weak network lost it, or its answer
  roomSend({type:'offer',userKey:getRoomUserKey(),to:pid,name:(me&&(me.name||me.user))||'مشارك',sdp:p.localDescription});
}
/* Do I have a camera or mic on that this person was never offered? It happens when they were the one to start
   and their offer had room for sound only: a camera that was already on stayed behind. */
function roomOwes(p){
  try{return p.getTransceivers().some(function(t){
    if(!t.sender||!t.sender.track||!/^send/.test(t.direction||''))return false;
    return !t.mid||(!!t.currentDirection&&!/^send/.test(t.currentDirection));
  })}catch(e){return false}
}
/* Someone came in, and we can now hear each other both ways: tell them how things stand here, so they miss nothing that was sent before */
function roomWelcome(pid,p){
  if(p._welcomed)return;
  if(p._fresh&&!roomLine(pid)&&!p._waited){p._waited=setTimeout(function(){if(roomPcs[pid]===p)roomWelcome(pid,p)},4000);return}      // it goes over the line, once that is open
  p._welcomed=true;
  setTimeout(function(){
    if(!inRoomCall||roomPcs[pid]!==p)return;
    sendRoomState(pid);roomTellPeople(pid);
    if(typeof wbWelcome==='function')wbWelcome(pid);
    if(typeof roomToolsWelcome==='function')roomToolsWelcome(pid);
    if(typeof groupMapWelcome==='function')groupMapWelcome(pid);
  },300);
}
function sendRoomState(to){
  var o={type:'cam_state',camOn:roomCamOn,micOn:!roomMicMuted};if(to)o.to=to;
  roomSend(o);
}
function handleRoomAvSignal(d){
  if(!inRoomCall||!d)return;
  var myId=getRoomSelfId(),myUKey=getRoomUserKey();
  if(d.type==='kick_peer'){if(me&&d.targetUser===me.user)roomStillIn();return}
  if(!d.from||d.from===myId||(d.to&&d.to!==myId))return;
  if(d.wb||d.rt||d.gm){
    var ok=roomLets(d);
    if(ok==='wait'){roomHold(d);return}
    if(!ok)return;
    if(d.wb){ if(typeof wbOnRemote==='function')wbOnRemote(d); }
    else if(d.rt){ if(typeof roomToolsOnSignal==='function')roomToolsOnSignal(d); }
    else if(typeof groupMapOnSignal==='function')groupMapOnSignal(d);
    return;
  }
  /* Prevent echo: if same user joins from another tab/device, drop duplicate connection */
  if(d.userKey&&d.userKey===myUKey){
    if(d.type==='join'||d.type==='offer'){
      leaveRoomCall(true);
      toast('فُتحت المكالمة في نافذة أخرى، فأوقفنا الصوت هنا لمنع الصدى.','err');
    }
    return;
  }
  if(d.userKey){
    window._roomPeerUserKeys=window._roomPeerUserKeys||{};
    Object.keys(window._roomPeerUserKeys).forEach(function(oldPid){
      if(oldPid!==d.from&&window._roomPeerUserKeys[oldPid]===d.userKey)dropRoomPeer(oldPid);
    });
    window._roomPeerUserKeys[d.from]=d.userKey;
  }
  if(d.type==='join'||d.type==='offer')roomSaw(d);
  if(d.type!=='ice'&&d.type!=='leave')fxHeard(d.from,d);
  if(d.type==='join'||d.type==='offer'||d.type==='answer'||d.type==='ice'){
    roomInTurn(d.from,function(){return roomAgree(d,myId,myUKey)});
  }else if(d.type==='cam_state'){
    roomPeerCam[d.from]=!!d.camOn;if(typeof d.micOn==='boolean')roomPeerMic[d.from]=d.micOn;
    var safeId=d.from.replace(/[^a-zA-Z0-9_-]/g,'_'),vid=$('grp-vid-'+safeId),tileEl=$('grp-tile-'+safeId);
    if(vid&&vid._check)vid._check();
    if(tileEl)tileEl.classList.toggle('mic-off',roomPeerMic[d.from]===false);
    if(roomTops.length)roomFeedAll();
  }else if(d.type==='leave'){
    var nm=roomPeerNames[d.from];
    if(!d.quiet&&typeof joinBellLeft==='function')joinBellLeft(d.from);
    if(!d.quiet&&typeof callLogLeft==='function')callLogLeft(d.from);
    dropRoomPeer(d.from);roomRules();
    if(nm&&!d.quiet)toast(roomShown(nm)+' خرج من المكالمة','',{icon:'phone',ms:2500});
  }else if(d.type==='people')roomPeople(d);
}
function roomAgreed(d,p){p._theirs=callIdOf(d);p._agreed=Date.now();if(roomSeen[d.from])roomSeen[d.from].tries=0}
async function roomAgree(d,myId,myUKey){
  if(!inRoomCall)return;
  if(d.type==='join'){
    if(d.name)roomPeerNames[d.from]=d.name;
    var p0=roomPcs[d.from];
    /* They ask me for a line that I think we have: theirs is gone, and mine has not noticed yet */
    if(p0&&(p0.signalingState==='closed'||(d.to&&p0.signalingState==='stable'&&p0.remoteDescription&&Date.now()-(p0._agreed||0)>4000))){roomForget(d.from);p0=null}
    if(!p0){if(roomWants(d.from))roomReach(d.from)}
    else if(p0.signalingState==='have-local-offer'&&Date.now()-(p0._offeredAt||0)>3000){
      /* They are here but never answered me: a weak network lost it. Send it again, or the two of us would never connect. */
      sendRoomOffer(d.from,p0);
    }
  }else if(d.type==='offer'){
    if(roomPcs[d.from]&&roomPcs[d.from]._theirs&&roomPcs[d.from]._theirs!==callIdOf(d))roomForget(d.from);       // a new line of theirs, in place of one that broke
    var p=createRoomPeerConnection(d.from,d.name,false);p._fresh=d.v>=2;
    var collision=p.signalingState!=='stable';
    if(collision){
      if(myId>d.from)return;
      try{await p.setLocalDescription({type:'rollback'})}catch(e){}
    }
    await p.setRemoteDescription(new RTCSessionDescription(d.sdp));roomAgreed(d,p);
    await flushRoomIce(d.from);
    var ans=await p.createAnswer();await p.setLocalDescription(ans);
    await roomGather(p);if(roomPcs[d.from]!==p)return;
    roomSend({type:'answer',to:d.from,sdp:p.localDescription});p._told=true;
    [1800,4500].forEach(function(ms){setTimeout(function(){       // still no sound: my answer may have been lost
      if(roomPcs[d.from]===p&&p.signalingState==='stable'&&!/^(connected|failed|closed)$/.test(p.connectionState))roomSend({type:'answer',to:d.from,sdp:p.localDescription});
    },ms)});
    roomWelcome(d.from,p);roomPictures();
    /* a moment later, so people who have not refreshed the app yet have finished with the answer */
    if(roomOwes(p))setTimeout(function(){if(roomPcs[d.from]===p&&roomOwes(p))roomOffer(d.from)},450);
  }else if(d.type==='answer'){
    var p2=roomPcs[d.from];
    if(p2&&p2.signalingState==='have-local-offer'){p2._fresh=d.v>=2;await p2.setRemoteDescription(new RTCSessionDescription(d.sdp));roomAgreed(d,p2);p2._tries=0;await flushRoomIce(d.from);roomWelcome(d.from,p2);roomPictures()}
  }else if(d.type==='ice'){
    var p3=roomPcs[d.from],cs=Array.isArray(d.candidates)?d.candidates:d.candidate?[d.candidate]:[];
    for(var i=0;i<cs.length;i++){
      if(p3&&p3.remoteDescription){try{await p3.addIceCandidate(new RTCIceCandidate(cs[i]))}catch(e){}}
      else (roomPendingIce[d.from]=roomPendingIce[d.from]||[]).push(cs[i]);
    }
  }
}
function toggleRoomMic(){
  if(!roomLocalStream)return;
  if(roomMicMuted&&roomNotNow())return;
  roomMicMuted=!roomMicMuted;
  roomLocalStream.getAudioTracks().concat(fxTrack||[]).forEach(function(t){t.enabled=!roomMicMuted});
  roomFeedAll();
  updateRoomCallButtons();
  updateMiniCallBar();
  sendRoomState();
}
async function toggleRoomCam(){
  if(!roomLocalStream)return;
  var vTracks=roomLocalStream.getVideoTracks();
  if(!roomCamOn){
    if(roomNotNow())return;
    if(vTracks.length===0){
      try{
        var camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:roomFacing}});
        var newTrack=camStream.getVideoTracks()[0];
        if(!roomLocalStream){newTrack.stop();return}
        roomLocalStream.addTrack(newTrack);
        Object.keys(roomPcs).forEach(function(pid){
          var p=roomPcs[pid],sn=roomVideoSender(p);
          if(sn)sn.replaceTrack(newTrack);else{p.addTrack(newTrack,roomLocalStream);roomOffer(pid)}
        });
      }catch(e){mediaErrorHelp(e,'cam');return}
    }else vTracks.forEach(function(t){t.enabled=true});
    roomCamOn=true;roomPictures();
  }else{vTracks.forEach(function(t){t.enabled=false});roomCamOn=false}
  renderLocalRoomTile();updateRoomCallButtons();updateMiniCallBar();
  sendRoomState();
}
/* Where my camera already goes to this person, if it was ever sent */
function roomVideoSender(p){
  var t=p.getTransceivers().find(function(t){return t.receiver.track.kind==='video'&&/^send/.test(t.direction||'')});
  return t?t.sender:null;
}
/* Front or back camera, for showing a notebook or a book to everyone */
async function switchRoomCamera(){
  if(!roomLocalStream||!roomCamOn||window._roomFlipping)return;
  window._roomFlipping=true;
  var was=roomFacing,want=was==='user'?'environment':'user',old=roomLocalStream.getVideoTracks()[0],nt=null;
  var openCam=function(f){return navigator.mediaDevices.getUserMedia({video:{facingMode:f}}).then(function(st){return st.getVideoTracks()[0]})};
  try{
    try{nt=await openCam(want)}
    catch(e){ /* some phones cannot open the second camera while the first is on */
      if(old)old.stop();
      try{nt=await openCam(want)}
      catch(e2){toast('تعذر قلب الكاميرا.','err');want=was;try{nt=await openCam(was)}catch(e3){}}
    }
    if(!roomLocalStream){if(nt)nt.stop();return}
    roomLocalStream.getVideoTracks().forEach(function(t){t.stop();roomLocalStream.removeTrack(t)});
    if(nt)roomLocalStream.addTrack(nt);
    roomFacing=want;roomCamOn=!!nt;
    Object.keys(roomPcs).forEach(function(pid){var sn=roomVideoSender(roomPcs[pid]);if(sn)sn.replaceTrack(nt).catch(function(){})});
    roomPictures();
    $('grpLocalVid').srcObject=null;renderLocalRoomTile();
    if(!nt){updateRoomCallButtons();sendRoomState()}
  }finally{window._roomFlipping=false}
}
function startRoomVoiceMeter(stream){
  stopRoomVoiceMeter();
  try{
    var AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx||!stream)return;
    roomAudioCtx=new AudioCtx();
    var src=roomAudioCtx.createMediaStreamSource(stream);
    roomAnalyser=roomAudioCtx.createAnalyser();roomAnalyser.fftSize=64;src.connect(roomAnalyser);
    var dataArr=new Uint8Array(roomAnalyser.frequencyBinCount),meterEl=$('grpVoiceMeter'),bars=meterEl?meterEl.querySelectorAll('span'):[];
    var weights=[0.55,0.8,1.0,0.9,1.0,0.75,0.5];
    (function tickMeter(){
      if(!roomAnalyser||!inRoomCall)return;
      roomAnalyser.getByteFrequencyData(dataArr);
      var sum=0;for(var i=0;i<12;i++)sum+=dataArr[i];
      var avg=roomMicMuted?0:sum/12;
      if(meterEl)meterEl.classList.toggle('active',avg>14);
      for(var b=0;b<bars.length;b++)bars[b].style.height=(roomMicMuted?4:Math.max(4,Math.min(20,Math.round((avg/140)*20*weights[b]))))+'px';
      roomMeterAnim=requestAnimationFrame(tickMeter);
    })();
  }catch(e){}
}
function stopRoomVoiceMeter(){
  if(roomMeterAnim){cancelAnimationFrame(roomMeterAnim);roomMeterAnim=null}
  if(roomAudioCtx){try{roomAudioCtx.close()}catch(e){}roomAudioCtx=null}
  roomAnalyser=null;
  var meterEl=$('grpVoiceMeter');
  if(meterEl){meterEl.classList.remove('active');meterEl.querySelectorAll('span').forEach(function(s){s.style.height='5px'})}
}
/* My microphone is closed and I cannot open it: only the speaker speaks now, or a manager silenced me. It shows a lock then, not that I muted myself. */
function roomMicShut(){return roomMicMuted&&!roomMaySpeak(getRoomSelfId())}
var MIC_SHUT='المايك مقفل. ارفع يدك لتتكلم';
function updateRoomCallButtons(){
  var mBtn=$('grpMicBtn'),cBtn=$('grpCamBtn');
  if(mBtn){
    var shut=roomMicShut();
    mBtn.classList.toggle('is-on',!roomMicMuted);mBtn.classList.toggle('is-off',roomMicMuted&&!shut);
    mBtn.innerHTML=ic(shut?'lock':roomMicMuted?'micOff':'mic','svg-ic-sm')+'<span>'+(shut?'مقفل':roomMicMuted?'المايك مغلق':'المايك')+'</span>';
    mBtn.setAttribute('aria-pressed',roomMicMuted?'true':'false');
    mBtn.setAttribute('aria-label',shut?MIC_SHUT:roomMicMuted?'شغّل المايك':'كتم المايك');
  }
  if(cBtn){
    cBtn.classList.toggle('is-on',roomCamOn);cBtn.classList.toggle('is-off',!roomCamOn);
    cBtn.innerHTML=(roomCamOn?ic('video','svg-ic-sm'):ic('videoOff','svg-ic-sm'))+'<span>'+(roomCamOn?'الكاميرا':'الكاميرا مغلقة')+'</span>';
    cBtn.setAttribute('aria-pressed',roomCamOn?'false':'true');
    cBtn.setAttribute('aria-label',roomCamOn?'أغلق الكاميرا':'شغّل الكاميرا');
  }
  drawCallAx();
  if(typeof wbSync==='function')wbSync();
}
function leaveRoomCall(keepStageHidden){
  try{ if(typeof wbClose==='function')wbClose(true); }catch(e){}
  try{ if(typeof roomToolsReset==='function')roomToolsReset(); }catch(e){}
  try{ if(typeof groupMapReset==='function')groupMapReset(); }catch(e){}
  closeGrpTools();
  var wasIn=inRoomCall;
  if(window._guestEndChk){clearTimeout(window._guestEndChk);window._guestEndChk=null}
  stopRoomVoiceMeter();stopRoomTalkWatch();
  pinnedPeerId=null;callChatHidden=false;roomMinimizedToPip=false;roomNeedsTapToJoin=false;
  $('msgsScroll').classList.remove('hidden');$('chatbar').classList.remove('hidden');
  $('grpSelfPip').classList.remove('on');placeSelfBox(0);
  if(roomAnnounceTimer){clearInterval(roomAnnounceTimer);roomAnnounceTimer=null}
  if(roomCallCh){
    try{roomSend({type:'leave'},true)}catch(e){}
    var oldCh=roomCallCh,oldG=roomCallGroup();roomCallCh=null;
    setTimeout(function(){db.removeChannel(oldCh)},300);
    if(oldG&&oldG.rules)Promise.resolve(db.rpc('call_enter',{p_gid:String(oldG.id),p_peer:getRoomSelfId(),p_on:false})).catch(function(){});
  }
  var lines=roomPcs;roomPcs={};Object.keys(lines).forEach(function(k){try{lines[k].close()}catch(e){}});roomClean();
  roomPendingIce={};window._roomPeerUserKeys={};
  if(roomLocalStream){roomLocalStream.getTracks().forEach(function(t){t.stop()});roomLocalStream=null}
  stopMicBoost();
  inRoomCall=false;activeCallRoomId=null;roomMicMuted=false;roomCamOn=false;if(wasIn)fxEnd();
  updateMiniCallBar();
  roomSigQ={};roomPeerCam={};roomPeerMic={};
  $('grpVideosGrid').innerHTML='';if(typeof callAudTidy==='function')callAudTidy();
  showGrpStage(false);
  $('grpLeaveCallBtn').classList.add('hidden');
  if(!keepStageHidden&&activeIsGroup)$('grpJoinCallBtn').classList.remove('hidden');
  if(wasIn){updateActiveChatStatus();groupChanged();if(soundOn())tone(392,0,0.18,0.06)}
}
/* Until someone moves it, the small window of a call stands under the head of the chat and its banners. */
function placePip(){
  var pip=$('floatingCallPip');if(!pip.classList.contains('on')||pip.dataset.moved)return;
  var top=$('app').classList.contains('in-chat')?$('msgsScroll').getBoundingClientRect().top:0;
  pip.style.top=top>0?Math.round(top+8)+'px':'';
}
if(window.ResizeObserver)new ResizeObserver(placePip).observe($('msgsScroll'));     // a banner came or went
function updateMiniCallBar(){
  var pip=$('floatingCallPip');if(!pip)return;
  makeElementDraggable(pip,function(){ if(inCall||inRoomCall)expandFloatingCall(); });

  /* no second call from the head of another chat. In the chat of this very call the button brings it back (startCall) */
  var other=inCall&&activeCallPeerCode!==activeFCode;
  $('callAudioBtn').setAttribute('aria-disabled',other);$('callVideoBtn').setAttribute('aria-disabled',other);

  var show1to1=!!(inCall&&callMinimizedToPip);
  var showRoom=!!(inRoomCall&&activeCallRoomId&&(roomMinimizedToPip||activeChat!==('group_'+activeCallRoomId)));

  if(!show1to1&&!showRoom){
    pip.classList.remove('on');
    var v0=$('fcpVideo');if(v0){v0.srcObject=null;v0.classList.remove('on','screen')}
    return;
  }

  pip.classList.add('on');placePip();
  var fVid=$('fcpVideo'),fAv=$('fcpAv'),fNm=$('fcpName'),fSub=$('fcpSub');
  var mBtn=$('fcpMicBtn'),cBtn=$('fcpCamBtn');
  var exBtn=pip.querySelector('.fcp-btn.expand'),hgBtn=pip.querySelector('.fcp-btn.hang');
  if(exBtn)exBtn.innerHTML=ic('expand');
  if(hgBtn)hgBtn.innerHTML=SVG_HANGUP;

  if(show1to1){
    var pCode=activeCallPeerCode;
    var pName=namesByCode[pCode]||'صديق';
    fNm.classList.toggle('noi18n',hasRealName(pCode));
    setWords(fNm,pName);
    fSub.textContent=fxLine()+(callConnected?arDigits(fmtDur((Date.now()-callStartTs)/1000)):(callAccepted?'رد! جاري الربط…':'يرن…'));
    fAv.src=getAvatar(pCode);
    mBtn.classList.toggle('off',micMuted);
    mBtn.innerHTML=micMuted?SVG_MIC_OFF:SVG_MIC;
    cBtn.classList.toggle('off',camOff);
    cBtn.innerHTML=camOff?SVG_CAM_OFF:SVG_CAM;

    var rv=$('remoteVideo');
    var hasRemoteVid=!!(rv&&rv.srcObject&&rv.classList.contains('on'));
    var hasLocalVid=!!(localStream&&localStream.getVideoTracks().length>0&&!camOff);
    if(hasRemoteVid){
      fVid.classList.remove('self-mir');fVid.classList.toggle('screen',rv.classList.contains('screen'));
      if(fVid.srcObject!==rv.srcObject)fVid.srcObject=rv.srcObject;
      fVid.classList.add('on');fVid.play().catch(function(){});
    }else if(hasLocalVid){
      fVid.classList.add('self-mir');fVid.classList.toggle('screen',!!screenSharing);
      if(fVid.srcObject!==localStream)fVid.srcObject=localStream;
      fVid.classList.add('on');fVid.play().catch(function(){});
    }else{
      fVid.srcObject=null;fVid.classList.remove('on','self-mir');
    }
  }else if(showRoom){
    var g=myGroups.find(function(x){return sameId(x.id,activeCallRoomId)});
    var peersCnt=Object.keys(roomPcs).length;
    fNm.classList.toggle('noi18n',!!(g&&!isCallCode(g.code)&&g.name));
    setWords(fNm,(g&&!isCallCode(g.code))?(g.name||'مجموعة'):'مكالمة بالرابط');
    fSub.textContent=fxLine()+(peersCnt?('معك '+arDigits(peersCnt)+' بالصوت'):'في المكالمة');
    fAv.src=g?groupAvatar(g):CALL_AVATAR;
    var shut=roomMicShut();
    mBtn.classList.toggle('off',roomMicMuted&&!shut);
    mBtn.innerHTML=shut?ic('lock'):roomMicMuted?SVG_MIC_OFF:SVG_MIC;
    cBtn.classList.toggle('off',!roomCamOn);
    cBtn.innerHTML=roomCamOn?SVG_CAM:SVG_CAM_OFF;

    /* Show remote video if someone has cam on, else local cam if enabled */
    var remoteVidStream=null;
    var remVids=document.querySelectorAll('#grpVideosGrid video.on');
    if(remVids.length>0&&remVids[0].srcObject)remoteVidStream=remVids[0].srcObject;
    var hasLocalRoomVid=!!(roomLocalStream&&roomLocalStream.getVideoTracks().length>0&&roomCamOn);
    if(remoteVidStream){
      fVid.classList.remove('self-mir');
      if(fVid.srcObject!==remoteVidStream)fVid.srcObject=remoteVidStream;
      fVid.classList.add('on');fVid.play().catch(function(){});
    }else if(hasLocalRoomVid){
      fVid.classList.add('self-mir');
      if(fVid.srcObject!==roomLocalStream)fVid.srcObject=roomLocalStream;
      fVid.classList.add('on');fVid.play().catch(function(){});
    }else{
      fVid.srcObject=null;fVid.classList.remove('on','self-mir');
    }
  }
}
function onFloatingCallMic(){
  if(inCall)toggleMic();
  else if(inRoomCall)toggleRoomMic();
}
function onFloatingCallCam(){
  if(inCall)toggleCam();
  else if(inRoomCall)toggleRoomCam();
}
function expandFloatingCall(){
  if(inCall){
    callMinimizedToPip=false;
    $('callOverlay').classList.remove('minimized');ringFront('callOverlay');
    updateMiniCallBar();
  }else if(inRoomCall&&activeCallRoomId){
    roomMinimizedToPip=false;
    if(activeChat!==('group_'+activeCallRoomId)){
      openGroup(activeCallRoomId);
    }else{
      showGrpStage(true);
      renderLocalRoomTile();
      updateMiniCallBar();
    }
    stageOverAll();
  }
}
function hangupFloatingCall(){
  if(inCall)endCall();
  else if(inRoomCall)leaveRoomCall(true);
}
function minimizeOneToOneCall(){
  if(!inCall)return;
  callMinimizedToPip=true;
  $('callOverlay').classList.add('minimized');ringOver('callOverlay');
  if(!isGuestMode&&me&&activeCallPeerCode&&activeFCode!==activeCallPeerCode){
    openChat(activeCallPeerCode);
  }
  updateMiniCallBar();
}
function returnToActiveRoomCall(){expandFloatingCall()}
/* ---------- A changed voice ----------
   An add-on (addons/voice) can change my voice in a call. Whoever hears it has to know: their app writes «صوت معدّل» by my name, and plays
   two short notes when it starts, for someone with the phone at the ear. An app that does so says it: its signals have fx, the voice it has
   now, '' for the natural one. While someone here has an app too old for that, my voice stays natural. */
var fxOf={},fxMine='',fxTrack=null;     // fxOf: the others' voices, null for an old app. In a call of two there is only 'call'
var fxCall=null;     // the add-on leaves here: end(), for when it has to stop (a name: who came in with an old app), and seen(), for when their phone shows the mark
function fxDraw(k){var el=$('fx-'+k.replace(/[^a-zA-Z0-9_-]/g,'_'));if(el)el.textContent=fxOf[k]?fxSay(fxOf[k]):''}
function fxHeard(k,d){
  var v=typeof d.fx==='string'&&/^[a-z]{0,10}$/.test(d.fx)?d.fx:null;if(v===fxOf[k])return;
  if(v&&!fxOf[k]){tone(988,0,0.13,0.1);tone(1319,0.14,0.24,0.1)}
  fxOf[k]=v;fxDraw(k);updateMiniCallBar();
  if(v===null&&fxCall)fxCall.end(d.name||'مشارك');
}
/* Where there is room for one line: the small window, the board */
function fxLine(){for(var k in fxOf)if(fxOf[k])return fxSay(fxOf[k])+' · ';return ''}
function fxVoice(){var s=roomLocalStream||localStream;return fxTrack||(s&&s.getAudioTracks()[0])||null}
/* My voice is v from now on, and track goes out in place of the microphone */
function fxSet(v,track){
  fxMine=v;fxTrack=v?track:null;if(v)track.enabled=!(inRoomCall?roomMicMuted:micMuted);
  if(inRoomCall)sendRoomState();else if(inCall)sendSigTo(activeCallPeerCode,{type:'fx_state',fx:v});
  var t=fxVoice();
  if(screenMixDest)mixVoice(t);
  else if(inRoomCall)roomFeedAll();
  else if(pc){var s=pc.getSenders().find(function(x){return x.track&&x.track.kind==='audio'});if(s)s.replaceTrack(t).catch(function(){})}
  drawCallAx();
}
function fxEnd(){var c=fxCall;fxCall=fxTrack=null;fxMine='';fxOf={};fxDraw('call');drawCallAx();if(c)c.end()}
/* Its button. Blue, with the face of the voice, while it is on */
function drawCallAx(){
  var h=Addons.items('call').map(function(x){
    return '<button type="button"'+(fxMine?' class="on"':'')+' onclick="Addons.open('+jsq(x.addon)+',\'call\')" aria-label="'+esc(x.label)+'">'+(fxMine?'<span class="ax-ic">'+VOICES[fxMine]+'</span>':x.pic)+'<span>'+esc(x.label)+'</span></button>';
  }).join('');
  $('callAx').innerHTML=callConnected?h:'';$('grpAx').innerHTML=inRoomCall?h:'';
}

/* =========================================================
   One-to-one calls
   ========================================================= */
var callDurSec=0,currentFacingMode='user',callMinimizedToPip=false;
function setupGlobalCallCh(){
  cleanGlobalCallCh();
  if(!me||!me.code||isGuestMode)return;
  globalCallCh=db.channel('inbox_call_'+me.code,{config:{broadcast:{self:false}}});
  globalCallCh.on('broadcast',{event:'signal'},function(p){handleSig(p.payload)}).subscribe(function(st){if(st==='SUBSCRIBED')answerMissedRing()});
  globalPlayCh=db.channel('inbox_play_'+me.code,{config:{broadcast:{self:false}}});
  globalPlayCh.on('broadcast',{event:'signal'},function(p){if(typeof rpOnPlaySig==='function')rpOnPlaySig(p.payload)}).subscribe();
  if(typeof rpLoadMine==='function')rpLoadMine();
}
var globalPlayCh=null;
function cleanGlobalCallCh(){if(globalCallCh){db.removeChannel(globalCallCh);globalCallCh=null}if(globalPlayCh){db.removeChannel(globalPlayCh);globalPlayCh=null}}
function cleanPeerCallCh(){peerChReady=false;peerSigQueue=[];if(peerCallCh){db.removeChannel(peerCallCh);peerCallCh=null}}
/* Signals (calls, game moves, invites) go into the other person's call inbox
   through Realtime's send-only door, so nobody has to open someone else's inbox.
   Queued signals leave together, in order, one request at a time. */
var sigOut=[],sigFlushTimer=null,sigSending=false;
/* Game players who are not friends (from «جاهز للعب») get game signals in their game-only inbox */
function sigInboxFor(targetCode,payload){
  var t=payload&&typeof payload.type==='string'?payload.type:'';
  if(!/^(game_|sl_|uno_|chess_|mem_|bb_)/.test(t))return 'inbox_call_';
  return (typeof rpName==='function'&&rpName(targetCode)&&!rpIsFriend(targetCode))?'inbox_play_':'inbox_call_';
}
function postSig(targetCode,payload){
  sigOut.push({topic:sigInboxFor(targetCode,payload)+targetCode,event:'signal',payload:payload,private:true});
  if(!sigFlushTimer&&!sigSending)sigFlushTimer=setTimeout(flushSigs,20);
}
async function flushSigs(){
  sigFlushTimer=null;
  if(sigSending||!sigOut.length||!db)return;
  sigSending=true;
  var batch=sigOut.splice(0,50);
  try{
    var tok=currentAccessToken;
    try{var s=await db.auth.getSession();if(s&&s.data&&s.data.session)tok=s.data.session.access_token}catch(e){}
    for(var i=0;i<3;i++){
      var r=null;
      try{r=await fetch(SURL+'/realtime/v1/api/broadcast',{method:'POST',headers:{'apikey':SKEY,'Authorization':'Bearer '+(tok||SKEY),'Content-Type':'application/json'},body:JSON.stringify({messages:batch})})}catch(e){}
      if(r&&r.ok){batch=null;break}
      if(r&&r.status<500)break;
      await new Promise(function(res){setTimeout(res,400*(i+1))});
    }
    if(batch)await legacySendSigs(batch);
  }finally{
    sigSending=false;
    if(sigOut.length)flushSigs();
  }
}
/* Old way, kept as a fallback: open the inbox, send, close. */
function legacySendSigs(batch){
  return batch.reduce(function(prev,m){return prev.then(function(){return new Promise(function(done){
    var ch=db.channel(m.topic,{config:{broadcast:{self:false}}}),fin=false;
    function end(){if(fin)return;fin=true;setTimeout(function(){try{db.removeChannel(ch)}catch(e){}},1500);done()}
    ch.subscribe(function(st){
      if(st==='SUBSCRIBED'){try{ch.send({type:'broadcast',event:m.event,payload:m.payload})}catch(e){}end()}
      else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT'||st==='CLOSED')end();
    });
    setTimeout(end,8000);
  })})},Promise.resolve());
}
function sendSigTo(targetCode,data){
  if(!targetCode||!me)return;
  var payload=Object.assign({from:me.user,fromCode:me.code,fromName:me.name||me.user},data);
  if(activeCallPeerCode!==targetCode){cleanPeerCallCh();activeCallPeerCode=targetCode}
  postSig(targetCode,payload);
}
function sendOneOffSig(targetCode,data){
  if(!targetCode||!me||!db)return;
  if(activeCallPeerCode===targetCode){sendSigTo(targetCode,data);return}
  var payload=Object.assign({from:me.user,fromCode:me.code,fromName:me.name||me.user},data);
  postSig(targetCode,payload);
}
/* One account rings on all its devices. The one that answers, declines, or is busy says so to the others on the account's own channel
   (startGlobalUnreadSub in app.js), so they stop ringing and do not call it missed. A call is known by the number in its offer, which is
   the same on every device; a group call by its group. */
var callsTaken={};
function callIdOf(offer){return (String(offer&&offer.sdp&&offer.sdp.sdp||'').match(/^o=\S+ (\d+)/m)||[])[1]||''}
function tellMyDevices(how,what,alert){     // alert: the name of its alert (pushTag in sw.js), for the devices whose app is closed
  if(what.id)callsTaken[what.id]=Date.now();
  if(alert&&how!=='busy')ringTaken(alert);
  if(!(what.id||what.group)||!globalMsgSub||isGuestMode)return;
  try{globalMsgSub.send({type:'broadcast',event:'call',payload:Object.assign({how:how},what)})}catch(e){}
}
function onCallTaken(d){
  if(!d||!me)return;
  if(d.group){
    callsTaken['group_'+d.group]=Date.now();
    if(sameId(pendingInviteGrpId,d.group))closeGrpInvite();
    untellOutside('gcall-'+d.group);untellOutside('ginv-'+d.group);tookAlerts(['gcall-'+d.group,'ginv-'+d.group]);
    return;
  }
  if(!d.id)return;
  callsTaken[d.id]=Date.now();
  if(!inCall||callIsOutgoing||callAccepted||callIdOf(window._pendOffer)!==d.id)return;     // it does not ring here
  var from=activeCallPeerCode;endCall(true);
  if(d.how!=='busy')tookAlerts(['call-'+from]);
  if(d.how==='answer')toast('رددت على المكالمة من جهازك الآخر','',{icon:'phone'});
  else if(d.how==='busy')missedCallToast(from);
}
function missedCallToast(code){
  toast('فاتتك مكالمة من '+(namesByCode[code]||''),'err',{action:'اتصل',onAction:function(){quickCall(code,false)}});
}
/* Rings the phones of people whose app is closed. kind: call, vcall, gcall, ginv, game, chal (sw.js has the words). True when at least one phone took it. */
async function ringPhones(codes,kind,more){
  if(!codes.length||!db)return false;
  try{var r=await db.functions.invoke('notify',{body:Object.assign({kind:kind,target_codes:codes},more||{})});return !!(r&&r.data&&r.data.ok)}catch(e){return false}
}
/* A closed app misses the call itself: only the alert reaches the phone. So while I am calling, the phone is told again every ten seconds,
   and when the app opens there it asks me (ring_again) and the call is sent once more. */
var ringPhoneTimer=null;
function keepRinging(code,kind){
  clearInterval(ringPhoneTimer);
  var left=3;
  ringPhones([code],kind).then(function(took){if(!took)clearInterval(ringPhoneTimer)});
  ringPhoneTimer=setInterval(function(){
    if(!(inCall&&callIsOutgoing&&!callAccepted&&activeCallPeerCode===code)||left--<1){clearInterval(ringPhoneTimer);return}
    ringPhones([code],kind);
  },10000);
}
/* The app opened after a ring: sw.js wrote down who it was. More than a minute later there is nobody left to answer. */
var answeringRing=false;
async function answerMissedRing(){
  if(answeringRing||!me||isGuestMode||!('caches' in window))return;
  answeringRing=true;
  try{
    var c=await caches.open(MUTE_PREFS_CACHE),x=await c.match('./__prefs/ring'),r=x?await x.json():null;
    if(!r)return;
    await c.delete('./__prefs/ring');
    if(!me||Date.now()-r.at>60000)return;
    if(r.k==='gcall'){if(!inRoomCall&&!inCall)handleSig({type:'group_call',groupId:r.group,groupName:r.gname,fromCode:r.code,fromName:r.from});return}
    for(var i=0;i<3&&me&&r.code;i++){
      if(inCall||inRoomCall||$('dialogModal').classList.contains('on'))return;     // it is ringing here now
      sendOneOffSig(r.code,{type:'ring_again'});
      await new Promise(function(ok){setTimeout(ok,2500)});
    }
  }catch(e){}finally{answeringRing=false}
}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')answerMissedRing()});
function unlockRemoteAudio(){var ra=$('remoteAudio');if(ra){callAud(ra,true);ra.volume=1.0;ra.play().catch(function(){})}}
/* Whether a voice may be heard now. How loud, and from which speaker, is js/callaudio.js */
function callAud(el,on){if(typeof callAudOn==='function')callAudOn(el,on);else el.muted=!on}
async function flushPendingIce(){
  if(!pc||!pc.remoteDescription||!window._pendIce)return;
  while(window._pendIce.length>0){var cand=window._pendIce.shift();try{await pc.addIceCandidate(new RTCIceCandidate(cand))}catch(e){}}
}
async function logCallInChat(peerCode,withVideo){
  if(!me||!peerCode)return null;
  try{
    var r=await db.from('messages').insert({chat_id:cid(me.code,peerCode),from_user:me.user,text:withVideo?'مكالمة كاميرا':'مكالمة صوتية',delivered:true,msg_type:'call'}).select().single();
    return (r&&r.data)?r.data.id:null;
  }catch(e){return null}
}
function finalizeCallLog(){
  if(!callLogId||!callLogBase)return;
  var detail=callEndReason==='connected'?arDigits(fmtDur(callDurSec)):(callEndReason==='busy'?'مشغول':'لم يتم الرد');
  var id=callLogId;callLogId=null;
  db.from('messages').update({text:callLogBase+'، '+detail}).eq('id',id).then(function(){},function(){});
}
async function startCall(withVideo){
  if(activeIsGroup||!activeFCode)return;
  if(needsNet())return;
  if(inCall){if(activeCallPeerCode===activeFCode)expandFloatingCall();else toast('لديك مكالمة جارية الآن.','err');return}
  if(inRoomCall){
    if(!(await uiConfirm('أنت في مكالمة جماعية','هل تريد الخروج منها والاتصال؟','اخرج واتصل',false,'phone')))return;
    leaveRoomCall(true);
  }
  cancelVoiceIfRecording();vpStop();
  inCall=true;isVideoCall=!!withVideo;activeCallPeerCode=activeFCode;
  callIsOutgoing=true;callConnected=false;callAccepted=false;callEndReason='';callLogId=null;callDurSec=0;
  micMuted=false;camOff=!isVideoCall;window._pendIce=[];
  refreshDynamicIceServers();
  unlockRemoteAudio();
  showCallUI('جاري الاتصال…',false,activeCallPeerCode);
  startRingtone(false);
  callLogBase=isVideoCall?'مكالمة كاميرا':'مكالمة صوتية';
  logCallInChat(activeCallPeerCode,isVideoCall).then(function(id){callLogId=id;if(!inCall&&id)finalizeCallLog()});
  try{
    localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:isVideoCall?{facingMode:'user'}:false});
    localStream=await Addons.pipe('mic',localStream,{where:'call'});
  }catch(e){
    stopRingtone();callEndReason='cancel';endCall(true);
    mediaErrorHelp(e,isVideoCall?'cam':'mic');return;
  }
  if(!inCall){localStream.getTracks().forEach(function(t){t.stop()});localStream=null;return}
  try{
    setupLocalVideoPreview();
    pc=makePc();
    localStream.getTracks().forEach(function(t){pc.addTrack(t,localStream)});
    var offer=await pc.createOffer();await pc.setLocalDescription(offer);
    sendSigTo(activeCallPeerCode,{type:'offer',sdp:offer,video:isVideoCall,fx:''});
    keepRinging(activeCallPeerCode,isVideoCall?'vcall':'call');
    if(!callAccepted)$('callStatus').textContent='يرن…';
  }catch(e){toast('تعذر بدء المكالمة، حاول مرة أخرى.','err');endCall(true);return}
  waitForAnswer(45000);
}
function waitForAnswer(ms){
  clearTimeout(callNoAnswerTimer);
  callNoAnswerTimer=setTimeout(function(){
    if(inCall&&callIsOutgoing&&!callAccepted){
      callEndReason='noanswer';
      toast('لم يتم الرد على المكالمة. حاول بعد قليل أو أرسل له رسالة.','err');
      endCall();
    }
  },ms);
}
function setupLocalVideoPreview(){
  var lv=$('localVideo');
  makeElementDraggable($('localPip'));
  if(screenSharing&&screenTrack){lv.srcObject=new MediaStream([screenTrack]);lv.classList.add('on','screen');syncLocalPip();return}
  if(localStream&&localStream.getVideoTracks().length>0&&!camOff){lv.srcObject=localStream;lv.classList.add('on')}
  else{lv.srcObject=null;lv.classList.remove('on')}
  syncLocalPip();
}
/* The small window that holds my picture follows it: on or off, wide while I share my screen,
   not mirrored with the back camera (so writing can be read), and with the flip button on phones. */
function syncLocalPip(){
  var lv=$('localVideo'),pip=$('localPip');if(!lv||!pip)return;
  pip.classList.toggle('on',lv.classList.contains('on'));
  pip.classList.toggle('screen',lv.classList.contains('screen'));
  pip.classList.toggle('back-cam',currentFacingMode==='environment');
  var f=$('flipCamBtn');if(f)f.classList.toggle('hidden',screenSharing||!isTouch());
}
function makePc(){
  var p=new RTCPeerConnection({iceServers:ICE_SERVERS});
  p.onicecandidate=function(e){if(e.candidate&&activeCallPeerCode)sendSigTo(activeCallPeerCode,{type:'ice',candidate:e.candidate})};
  p.ontrack=function(e){
    var stream=e.streams[0]||new MediaStream([e.track]);
    var ra=$('remoteAudio');ra.srcObject=stream;callAud(ra,true);ra.play().catch(function(){});
    if(e.track.kind==='video'||stream.getVideoTracks().length>0){
      var rv=$('remoteVideo');rv.muted=true;rv.srcObject=stream;rv.classList.add('on');rv.play().catch(function(){});
    }
  };
  function checkConnected(){
    var st=p.connectionState||p.iceConnectionState;
    if(st==='connected'||st==='completed'){
      if(!callConnected&&inCall){
        callConnected=true;callAccepted=true;callStartTs=Date.now();
        renderActiveCallControls(); /* the whiteboard (and screen sharing on a computer) can be used from now on */
        clearTimeout(callNoAnswerTimer);
        stopRingtone();
        $('callOverlay').classList.remove('ringing');
        $('callStatus').textContent='متصل';
        if(callTimerInt)clearInterval(callTimerInt);
        callTimerInt=setInterval(function(){var tStr=arDigits(fmtDur((Date.now()-callStartTs)/1000));$('callStatus').textContent='متصل '+tStr;if(callMinimizedToPip&&$('fcpSub'))$('fcpSub').textContent=fxLine()+tStr},1000);
      }
    }else if(st==='disconnected'){
      if(callConnected)$('callStatus').textContent='الإنترنت ضعيف… نحاول إعادة الصوت';
    }else if(st==='failed'){
      if(inCall){toast('انقطعت المكالمة بسبب الإنترنت.','err');endCall()}
    }
  }
  p.onconnectionstatechange=checkConnected;
  p.oniceconnectionstatechange=checkConnected;
  return p;
}
async function handleSig(data){
  if(!data||!me||data.from===me.user)return;
  /* المحظور ما يرن عليك (السيرفر بعد يمنعه). إنهاء المكالمة يمر دايماً عشان تتسكر عدل */
  if(typeof isBlocked==='function'&&data.type!=='hangup'&&String(data.type||'').indexOf('group_')!==0&&(isBlocked(data.fromCode)||(data.from&&isBlockedUser(data.from))))return;
  if(data.type==='to_group'){if(typeof onToGroup==='function')onToGroup(data);return}     // a friend was brought into our call (js/threeway.js)
  if(data.type==='group_invite'||data.type==='group_call'){
    var isCallSig=data.type==='group_call';
    if(isCallSig&&inRoomCall&&sameId(activeCallRoomId,data.groupId)){tellMyDevices('answer',{group:String(data.groupId)},'gcall-'+data.groupId);return}
    if(Date.now()-(callsTaken['group_'+data.groupId]||0)<5000)return;     // answered on another device before it rang here
    if(inCall)return;
    pendingInviteGrpId=data.groupId;pendingInviteKind=isCallSig?'call':'invite';
    var gname=data.groupName||'مجموعة',who=data.fromName||data.from;
    $('gi-title').textContent=isCallSig?('مكالمة جماعية: '+gname):('دعوة لمجموعة: '+gname);
    $('gi-desc').textContent=isCallSig?(who+' يتصل على المجموعة الآن.'):(who+' أضافك إلى المجموعة ويرن عليك.');
    $('gi-accept').textContent=isCallSig?'انضم للمكالمة':'ادخل المجموعة';
    showModal('grpInviteModal');
    if(!(typeof groupMuted==='function'&&groupMuted(data.groupId)))startRingtone(true);
    clearTimeout(inviteAutoClose);
    inviteAutoClose=setTimeout(function(){
      if($('grpInviteModal').classList.contains('on')){
        var gid=data.groupId;closeGrpInvite();
        toast((isCallSig?'فاتتك مكالمة جماعية في ':'دعوة جديدة لمجموعة ')+gname,'err',{action:'افتحها',onAction:function(){loadGroups().then(function(){refreshAllViews();openGroup(gid)})}});
      }
    },40000);
    loadGroups().then(function(){return loadNames()}).then(refreshAllViews);
    return;
  }
  /* Their app was closed when I called, and has just opened: send the call once more, and give them time to answer */
  if(data.type==='ring_again'){
    if(inCall&&callIsOutgoing&&!callAccepted&&activeCallPeerCode===data.fromCode&&pc&&pc.localDescription){
      clearInterval(ringPhoneTimer);
      sendSigTo(data.fromCode,{type:'offer',sdp:pc.localDescription,video:isVideoCall,fx:''});
      waitForAnswer(40000);
    }
    return;
  }
  if(data.type==='offer'){
    if(callsTaken[callIdOf(data)])return;     // answered or declined already, here or on another device
    if(inCall&&!callIsOutgoing&&!callAccepted&&activeCallPeerCode===data.fromCode){window._pendOffer=data;return}     // the same call again: it rings already
    if(inCall){sendOneOffSig(data.fromCode,{type:'busy'});tellMyDevices('busy',{id:callIdOf(data)});return}
    inCall=true;isVideoCall=!!data.video;activeCallPeerCode=data.fromCode;
    callIsOutgoing=false;callConnected=false;callAccepted=false;window._pendIce=[];
    if(data.fromName&&data.from)realNamesByUser[data.from]=data.fromName;
    if(data.fromName&&data.fromCode){realNamesByCode[data.fromCode]=data.fromName;syncDisplayNameForCode(data.fromCode)}
    /* المحادثة مكتومة: الاتصال يطلع بهدوء بدون نغمة ولا هزاز ولا تنبيه */
    var quietCall=typeof callFromMuted==='function'&&callFromMuted(data.fromCode);
    showCallUI(isVideoCall?'يتصل فيك فيديو':'يتصل فيك',true,data.fromCode);
    if(!quietCall)startRingtone(true);
    window._pendOffer=data;
    if(!quietCall&&document.visibilityState!=='visible')tellOutside(appWords((namesByCode[data.fromCode]||data.fromName||'')+' يتصل فيك'),appWords('اضغط لكي ترد'),'call-'+data.fromCode,{code:data.fromCode},{stay:true});
    clearTimeout(callNoAnswerTimer);
    callNoAnswerTimer=setTimeout(function(){
      if(inCall&&!callIsOutgoing&&!callAccepted){
        endCall(true);missedCallToast(data.fromCode);
      }
    },50000);
  }else if(data.type==='offer_renego'&&pc){
    await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    var ansR=await pc.createAnswer();await pc.setLocalDescription(ansR);
    sendSigTo(data.fromCode,{type:'answer',sdp:ansR,fx:fxMine});
  }else if(data.type==='answer'&&pc){
    callAccepted=true;clearTimeout(callNoAnswerTimer);fxHeard('call',data);
    stopRingtone();
    if(!callConnected)$('callStatus').textContent='رد! جاري الربط…';
    try{if(pc.signalingState==='have-local-offer'){await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));await flushPendingIce()}}catch(e){}
  }else if(data.type==='ice'){
    if(pc&&pc.remoteDescription){try{await pc.addIceCandidate(new RTCIceCandidate(data.candidate))}catch(e){}}
    else{if(!window._pendIce)window._pendIce=[];window._pendIce.push(data.candidate)}
  }else if(data.type==='fx_state'){
    if(!inCall||!callAccepted||activeCallPeerCode!==data.fromCode)return;     // the other devices of this account get it too
    fxHeard('call',data);sendSigTo(data.fromCode,{type:'fx_seen'});
  }else if(data.type==='fx_seen'){
    if(fxCall)fxCall.seen();
  }else if(data.type==='draw'){
    if(typeof wbOnRemote==='function')wbOnRemote(data);
  }else if(data.type==='cam_state'){
    var rv=$('remoteVideo');if(rv){if(rv.srcObject)rv.classList.toggle('on',!!data.camOn);rv.classList.toggle('screen',!!data.screen)}
    if(typeof wbSync==='function')wbSync();
  }else if(data.type==='hangup'){
    if(activeCallPeerCode&&data.fromCode&&data.fromCode!==activeCallPeerCode)return;
    var missed=inCall&&!callIsOutgoing&&!callAccepted;
    endCall(true);if(missed)missedCallToast(data.fromCode);
  }else if(data.type==='reject'){
    if(!inCall||!callIsOutgoing)return;
    stopRingtone();callEndReason='rejected';
    toast('لم يستطع الرد الآن. حاول بعد قليل.','err');
    endCall(true);
  }else if(data.type==='busy'){
    if(!inCall||!callIsOutgoing)return;
    stopRingtone();callEndReason='busy';
    toast('الخط مشغول، لديه مكالمة أخرى. حاول بعد قليل.','err');
    endCall(true);
  }
}
async function acceptCall(withVideo){
  if(!window._pendOffer)return;
  stopRingtone();clearTimeout(callNoAnswerTimer);
  untellOutside('call-'+window._pendOffer.fromCode);
  unlockRemoteAudio();
  if(inRoomCall)leaveRoomCall(true);
  cancelVoiceIfRecording();vpStop();
  var data=window._pendOffer;window._pendOffer=null;
  callAccepted=true;tellMyDevices('answer',{id:callIdOf(data)},'call-'+data.fromCode);
  activeCallPeerCode=data.fromCode;isVideoCall=!!withVideo;micMuted=false;camOff=!isVideoCall;fxHeard('call',data);
  $('callStatus').textContent='جاري الربط…';
  try{
    localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:isVideoCall?{facingMode:'user'}:false});
    localStream=await Addons.pipe('mic',localStream,{where:'call'});
  }catch(e){
    sendSigTo(data.fromCode,{type:'reject'});
    endCall(true);
    mediaErrorHelp(e,isVideoCall?'cam':'mic');return;
  }
  if(!callAccepted){localStream.getTracks().forEach(function(t){t.stop()});localStream=null;return}     // the caller hung up meanwhile
  try{
    setupLocalVideoPreview();
    pc=makePc();
    localStream.getTracks().forEach(function(t){pc.addTrack(t,localStream)});
    await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    await flushPendingIce();
    var ans=await pc.createAnswer();await pc.setLocalDescription(ans);
    sendSigTo(activeCallPeerCode,{type:'answer',sdp:ans,fx:''});
    renderActiveCallControls();
    if(!isGuestMode&&me&&activeFCode!==data.fromCode)openChat(data.fromCode);
  }catch(e){toast('تعذر الرد على المكالمة، حاول مرة أخرى.','err');endCall()}
}
function toggleMic(){
  if(!localStream)return;
  micMuted=!micMuted;
  localStream.getAudioTracks().concat(fxTrack||[]).forEach(function(t){t.enabled=!micMuted});
  renderActiveCallControls();
}
async function toggleCam(){
  if(!localStream)return;
  if(screenSharing){toast('أوقف مشاركة الشاشة أولًا.','err');return}
  var vTracks=localStream.getVideoTracks();
  if(vTracks.length===0){
    try{
      var vs=await navigator.mediaDevices.getUserMedia({video:{facingMode:currentFacingMode}});
      var vt=vs.getVideoTracks()[0];
      localStream.addTrack(vt);isVideoCall=true;camOff=false;
      if(pc){
        pc.addTrack(vt,localStream);
        var offer=await pc.createOffer();await pc.setLocalDescription(offer);
        sendSigTo(activeCallPeerCode,{type:'offer_renego',sdp:offer});
      }
      setupLocalVideoPreview();renderActiveCallControls();
      sendSigTo(activeCallPeerCode,{type:'cam_state',camOn:true});
    }catch(e){mediaErrorHelp(e,'cam')}
    return;
  }
  camOff=!camOff;
  vTracks.forEach(function(t){t.enabled=!camOff});
  setupLocalVideoPreview();renderActiveCallControls();
  sendSigTo(activeCallPeerCode,{type:'cam_state',camOn:!camOff});
}
async function switchCallCamera(){
  if(!localStream)return;
  currentFacingMode=(currentFacingMode==='user')?'environment':'user';
  try{
    var vs=await navigator.mediaDevices.getUserMedia({video:{facingMode:currentFacingMode}});
    var newVt=vs.getVideoTracks()[0];
    localStream.getVideoTracks().forEach(function(t){t.stop();localStream.removeTrack(t)});
    localStream.addTrack(newVt);
    if(pc){var sender=pc.getSenders().find(function(s){return s.track&&s.track.kind==='video'})||pc.getSenders().find(function(s){return !s.track});if(sender)await sender.replaceTrack(newVt)}
    camOff=false;setupLocalVideoPreview();renderActiveCallControls();
  }catch(e){toast('تعذر قلب الكاميرا.','err')}
}
/* Screen sharing in a one-to-one call. Browsers allow it on computers only (phones can watch it,
   not send it). The screen goes out on the call's video line, so the other side needs nothing new. */
var screenSharing=false,screenTrack=null,screenPrevTrack=null,screenSender=null;
var screenAudioTrack=null,screenAudioSender=null,screenPrevAudioTrack=null,screenMixCtx=null,screenMixDest=null,screenMixVoice=null;
function mixVoice(t){
  if(screenMixVoice)screenMixVoice.disconnect();
  screenMixVoice=screenMixCtx.createMediaStreamSource(new MediaStream([t]));screenMixVoice.connect(screenMixDest);
}
function mixInScreenAudio(sat){
  try{
    var AC=window.AudioContext||window.webkitAudioContext; if(!AC||!pc){try{sat.stop()}catch(e){}return;}
    screenMixCtx=new AC();
    screenMixDest=screenMixCtx.createMediaStreamDestination();
    try{mixVoice(fxVoice())}catch(e){}
    try{screenMixCtx.createMediaStreamSource(new MediaStream([sat])).connect(screenMixDest)}catch(e){}
    var mixed=screenMixDest.stream.getAudioTracks()[0];
    if(mixed){ var asender=pc.getSenders().find(function(x){return x.track&&x.track.kind==='audio'}); if(asender){screenPrevAudioTrack=asender.track;screenAudioSender=asender;asender.replaceTrack(mixed);} }
    screenAudioTrack=sat;
    sat.onended=function(){ unmixScreenAudio(); };
  }catch(e){ try{sat.stop()}catch(_){} }
}
function unmixScreenAudio(){
  try{ if(screenAudioSender){ var mic=fxVoice(); var back=(mic&&mic.readyState==='live')?mic:((screenPrevAudioTrack&&screenPrevAudioTrack.readyState==='live')?screenPrevAudioTrack:null); screenAudioSender.replaceTrack(back); } }catch(e){}
  if(screenAudioTrack){try{screenAudioTrack.onended=null;screenAudioTrack.stop()}catch(e){}}
  try{if(screenMixCtx)screenMixCtx.close()}catch(e){}
  screenAudioTrack=null;screenAudioSender=null;screenPrevAudioTrack=null;screenMixCtx=screenMixDest=screenMixVoice=null;
}
function canShareScreen(){
  var md=navigator.mediaDevices;
  if(!md||typeof md.getDisplayMedia!=='function')return false;
  return !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent||'');
}
async function toggleScreenShare(){
  if(screenSharing){await stopScreenShare();return}
  if(!pc||!localStream||!callConnected){toast('ابدأ المكالمة أول، وبعدها شارك الشاشة.','err');return}
  if(!canShareScreen()){toast('مشاركة الشاشة تعمل من الكمبيوتر فقط. ومن الهاتف يمكنك مشاهدتها إذا شاركها صديقك.','err');return}
  var ds,callPc=pc,callPeer=activeCallPeerCode;
  var dmv={video:{frameRate:{ideal:15,max:30}}};
  try{ds=await navigator.mediaDevices.getDisplayMedia(Object.assign({audio:true},dmv))}
  catch(e){
    if(e&&(e.name==='NotAllowedError'||e.name==='AbortError'))return;
    try{ds=await navigator.mediaDevices.getDisplayMedia(dmv)}
    catch(e2){if(e2&&e2.name!=='NotAllowedError'&&e2.name!=='AbortError')toast('تعذرت مشاركة الشاشة.','err');return}
  }
  var st=ds.getVideoTracks()[0];if(!st)return;
  if(!pc||!inCall||pc!==callPc||activeCallPeerCode!==callPeer){st.stop();return}
  try{st.contentHint='detail'}catch(e){}
  var sender=pc.getSenders().find(function(x){return x.track&&x.track.kind==='video'});
  try{
    if(sender){screenPrevTrack=sender.track;await sender.replaceTrack(st);screenSender=sender}
    else{
      screenPrevTrack=null;
      screenSender=pc.addTrack(st,localStream);
      var offer=await pc.createOffer();await pc.setLocalDescription(offer);
      sendSigTo(activeCallPeerCode,{type:'offer_renego',sdp:offer});
    }
  }catch(e){st.stop();screenSender=null;toast('تعذرت مشاركة الشاشة.','err');return}
  screenTrack=st;screenSharing=true;
  var sat=ds.getAudioTracks()[0]; if(sat&&pc)mixInScreenAudio(sat);
  st.onended=function(){if(screenSharing&&screenTrack===st)stopScreenShare()};
  var lv=$('localVideo');lv.srcObject=new MediaStream([st]);lv.classList.add('on','screen');syncLocalPip();
  sendSigTo(activeCallPeerCode,{type:'cam_state',camOn:true,screen:true});
  renderActiveCallControls();
  toast(screenAudioTrack?'صديقك يرى شاشتك ويسمع صوتها الآن.':'صديقك يرى شاشتك الآن.','ok');
}
async function stopScreenShare(silent){
  if(!screenSharing&&!screenTrack)return;
  unmixScreenAudio();
  var st=screenTrack,sender=screenSender,prev=screenPrevTrack;
  screenSharing=false;screenTrack=null;screenSender=null;screenPrevTrack=null;
  if(st){st.onended=null;try{st.stop()}catch(e){}}
  if(pc&&sender){try{await sender.replaceTrack(prev&&prev.readyState==='live'?prev:null)}catch(e){}}
  var lv=$('localVideo');if(lv)lv.classList.remove('screen');
  if(silent)return;
  setupLocalVideoPreview();
  var camLive=!!(localStream&&localStream.getVideoTracks().length&&!camOff);
  if(activeCallPeerCode)sendSigTo(activeCallPeerCode,{type:'cam_state',camOn:camLive,screen:false});
  renderActiveCallControls();
}
function ctrlBtnHTML(cls,onclick,icon,label,says,disabled){
  return '<div class="ctrl-wrap"><button type="button" class="ctrl-btn '+cls+'" onclick="'+onclick+'" aria-label="'+(says||label)+'"'+(disabled?' disabled':'')+'>'+icon+'</button><span class="ctrl-lbl">'+label+'</span></div>';
}
/* One row that never moves: mic, camera, whiteboard, chat, end. The words under a button say how it is now;
   what a tap does is in its spoken label. Flipping the camera sits on my own picture. */
function renderActiveCallControls(){
  var board=typeof wbIsActive==='function';
  var html=ctrlBtnHTML(micMuted?'off':'','toggleMic()',micMuted?SVG_MIC_OFF:SVG_MIC,micMuted?'المايك مغلق':'المايك',micMuted?'شغّل المايك':'كتم المايك');
  html+=ctrlBtnHTML(camOff&&isVideoCall?'off':'','toggleCam()',camOff?SVG_CAM_OFF:SVG_CAM,camOff?'الكاميرا مغلقة':'الكاميرا',camOff?'شغّل الكاميرا':'أغلق الكاميرا');
  if(canShareScreen())html+=ctrlBtnHTML(screenSharing?'on':'','toggleScreenShare()',ic('screen'),screenSharing?'أوقف المشاركة':'شارك الشاشة','',!callConnected);
  if(board)html+=ctrlBtnHTML((wbIsActive()?'on':'')+(wbHasNews()?' news':''),'wbToggle()',ic('board'),'السبورة','',!callConnected);
  html+=ctrlBtnHTML('','openCallAudio()',ic('volume'),'الصوت','صوت المكالمة');     // js/callaudio.js: louder, and which speaker
  html+=ctrlBtnHTML('','minimizeOneToOneCall()',ic('chat'),'الدردشة','فتح الدردشة');
  html+=ctrlBtnHTML('hang','endCall()',SVG_HANGUP,'إنهاء','إنهاء المكالمة');
  var row=$('callActs');row.classList.add('in-call');row.innerHTML=html;
  syncLocalPip();drawCallAx();if(typeof syncCallAdd==='function')syncCallAdd();
  if(board)wbSync();
  updateMiniCallBar();
}
function rejectCall(){
  stopRingtone();clearTimeout(callNoAnswerTimer);
  if(window._pendOffer){tellMyDevices('reject',{id:callIdOf(window._pendOffer)},'call-'+window._pendOffer.fromCode);sendSigTo(window._pendOffer.fromCode,{type:'reject'});window._pendOffer=null}
  endCall(true);
}
function endCall(silent){
  var wasIn=inCall,wasConnected=callConnected,outgoing=callIsOutgoing;
  var dur=wasConnected?Math.round((Date.now()-callStartTs)/1000):0;
  stopRingtone();
  clearTimeout(callNoAnswerTimer);callNoAnswerTimer=null;
  if(callTimerInt){clearInterval(callTimerInt);callTimerInt=null}
  clearInterval(ringPhoneTimer);
  if(wasIn&&!outgoing&&activeCallPeerCode)untellOutside('call-'+activeCallPeerCode);
  if(!silent&&inCall&&activeCallPeerCode)sendSigTo(activeCallPeerCode,{type:'hangup'});
  if(wasIn&&outgoing){
    if(wasConnected)callEndReason='connected';else if(!callEndReason)callEndReason='noanswer';
    callDurSec=dur;finalizeCallLog();
  }
  inCall=false;callConnected=false;callAccepted=false;callIsOutgoing=false;
  window._pendOffer=null;window._pendIce=[];
  cleanPeerCallCh();
  activeCallPeerCode=null;
  if(typeof wbClose==='function')wbClose(true);
  if(screenSharing||screenTrack)stopScreenShare(true);
  if(localStream){localStream.getTracks().forEach(function(t){t.stop()});localStream=null}
  if(pc){try{pc.close()}catch(e){}pc=null}
  $('remoteAudio').srcObject=null;if(typeof callAudTidy==='function')callAudTidy();
  var rv=$('remoteVideo');rv.srcObject=null;rv.classList.remove('on','screen');
  var lv=$('localVideo');lv.srcObject=null;lv.classList.remove('on','screen');currentFacingMode='user';syncLocalPip();
  if(!inRoomCall)fxEnd();
  callMinimizedToPip=false;updateMiniCallBar();
  var ov=$('callOverlay');ov.classList.remove('on','ringing','minimized');ringOver('callOverlay');
  if(wasConnected&&!window._callMoving){toast('انتهت المكالمة ('+arDigits(fmtDur(dur))+')','ok',{icon:'phone'});if(soundOn())tone(392,0,0.18,0.06)}
}
function showCallUI(status,incoming,peerCode){
  var pName=namesByCode[peerCode]||'صديق';
  $('callTitle').textContent=isVideoCall?'مكالمة فيديو':'مكالمة صوتية';
  $('callStatus').textContent=status;
  var av=$('callPeerAv');av.onerror=function(){av.onerror=null;av.src=letterAvatar(pName,peerCode,false)};av.src=getAvatar(peerCode);
  applyFrameToEl($('callPeerAvWrap'),peerCode);
  $('callPeerName').textContent=pName;
  if(incoming){
    var tw=$('toastWrap');if(tw)tw.innerHTML='';
    var h=ctrlBtnHTML('accept','acceptCall('+(isVideoCall?'true':'false')+')',isVideoCall?SVG_CAM:SVG_PHONE,'ردّ');     // with its shadda: «رد» alone is the reply to a message, and has other words in English
    if(isVideoCall)h+=ctrlBtnHTML('','acceptCall(false)',SVG_MIC,'رد بالصوت');
    h+=ctrlBtnHTML('hang','rejectCall()',SVG_HANGUP,'رفض');
    $('callActs').classList.remove('in-call');
    $('callActs').innerHTML=h;
  }else renderActiveCallControls();
  callMinimizedToPip=false;
  var ov=$('callOverlay');ov.classList.remove('minimized');ov.classList.add('on','ringing');ringFront('callOverlay');
}
