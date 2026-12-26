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
function unlockAllRoomMedia(){
  if(micBoostCtx&&micBoostCtx.state==='suspended'){try{micBoostCtx.resume()}catch(e){}}
  document.querySelectorAll('#grpVideosGrid audio').forEach(function(el){el.muted=false;el.volume=1.0;el.play().catch(function(){})});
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
  window._roomPeerUserKeys={};
  $('grpJoinCallBtn').classList.add('hidden');
  $('grpLeaveCallBtn').classList.remove('hidden');
  showGrpStage(true);if(overAll)stageOverAll();
  updateRoomCallButtons();
  renderLocalRoomTile();
  startRoomVoiceMeter(roomLocalStream);
  startRoomTalkWatch();
  renderStageInfo();
  updateActiveChatStatus();
  updateMiniCallBar();
  var myUKey=getRoomUserKey(),myLabel=(me&&(me.name||me.user))||'مشارك';
  if(roomCallCh){db.removeChannel(roomCallCh);roomCallCh=null}
  roomCallCh=db.channel('room_av_'+g.code,{config:{broadcast:{self:false}}});
  roomCallCh
    .on('broadcast',{event:'av_sig'},function(p){handleRoomAvSignal(p.payload)})
    .subscribe(function(status){
      if(status==='SUBSCRIBED'){
        var announce=function(){
          if(!inRoomCall||!roomCallCh)return;
          roomSend({type:'join',userKey:myUKey,userName:me?me.user:'',name:myLabel});
        };
        announce();setTimeout(announce,700);
        roomAnnounceTimer=setInterval(announce,3500);
      }
    });
}
function ringGroupMembers(){
  if(!me||isGuestMode)return;
  var g=myGroups.find(function(x){return sameId(x.id,activeCallRoomId||activeGrpId)});if(!g)return;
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
  /* On the big screen the group's name is right above this line, so the count is enough there */
  $('stageCount').textContent=($('grpCallStage').classList.contains('big')?'':'في المكالمة: ')+'أنت'
    +(!peers?' فقط':peers===1?' وشخص واحد':peers===2?' وشخصان':' و'+arDigits(peers)+(peers<11?' أشخاص':' شخصًا'));
  fitTileVideos();updateMiniCallBar();
  var emp=$('stageEmpty');
  if(peers){if(emp)emp.remove();return}
  if(!emp){emp=document.createElement('div');emp.id='stageEmpty';emp.className='stage-empty';grid.appendChild(emp)}
  var g=roomCallGroup();
  if(isGuestMode)emp.innerHTML='<b>بانتظار الباقين…</b><span>عندما يدخل أحد ستسمعه هنا.</span>';
  else if(g&&isCallCode(g.code))emp.innerHTML='<b>بانتظار دخول أحد…</b><span>أرسل رابط المكالمة لمن تريد التحدث معه.</span><button type="button" class="m-btn success sm" onclick="copyCurrentGrpLink()">'+ic('share','svg-ic-sm')+'<span>أرسل الرابط</span></button>';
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
/* Accounts that are in the call with me now */
function roomUsersHere(){
  var k=window._roomPeerUserKeys||{},here={};
  Object.keys(k).forEach(function(pid){if(k[pid].indexOf('acc_')===0)here[k[pid].slice(4)]=true});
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
  var st=$('grpCallStage'),low=0;
  st.querySelectorAll('.wb-top,.wb-head,.rt-strip.on').forEach(function(e){low=Math.max(low,e.getBoundingClientRect().bottom)});
  if(low)st.style.setProperty('--wb-below',Math.round(low-st.getBoundingClientRect().top+8)+'px');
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
    grid.appendChild(tile);
    if(soundOn())tone(660,0,0.12,0.06);
    refreshCallPeople();
  }else if(peerName){
    var nmEl=$('grp-nm-'+safeId);if(nmEl){var sp=nmEl.querySelector('span');if(sp)sp.textContent=peerName}
  }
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
  renderStageInfo();refreshCallPeople();
}
function dropRoomPeer(remoteId){
  if(roomPcs[remoteId]){try{roomPcs[remoteId].close()}catch(e){}delete roomPcs[remoteId]}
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
  roomPcs[remoteId]=p;
  if(roomLocalStream)roomLocalStream.getTracks().forEach(function(t){p.addTrack(t.kind==='audio'?fxVoice():t,roomLocalStream)});
  p.onicecandidate=function(e){
    if(e.candidate&&roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'ice',from:getRoomSelfId(),to:remoteId,candidate:e.candidate}});
  };
  p.ontrack=function(e){
    var stream=(e.streams&&e.streams[0])?e.streams[0]:new MediaStream([e.track]);
    var aud=$('grp-aud-'+safeId);
    if(aud){if(aud.srcObject!==stream)aud.srcObject=stream;aud.muted=false;aud.volume=1.0;aud.play().catch(function(){})}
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
    if(p.connectionState==='failed'||p.connectionState==='closed'){
      dropRoomPeer(remoteId);
    }
  };
  if(initiator){
    /* Leave a place for their camera even while mine is off: a camera that is already on then comes with their first answer */
    try{if(!(roomLocalStream&&roomLocalStream.getVideoTracks().length))p.addTransceiver('video',{direction:'recvonly'})}catch(e){}
    roomOffer(remoteId);
  }
  return p;
}
function roomSend(o){if(roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:Object.assign({from:getRoomSelfId(),fx:fxMine},o)})}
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
    sendRoomOffer(pid,p);
  });
}
function sendRoomOffer(pid,p){
  p._offeredAt=Date.now();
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
  if(p._welcomed)return;p._welcomed=true;
  setTimeout(function(){
    if(!inRoomCall||roomPcs[pid]!==p)return;
    sendRoomState(pid);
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
  if(d.type==='kick_peer'&&me&&d.targetUser===me.user){
    if(guestGrpCode)lsDel('gst_sess_'+guestGrpCode);
    leaveRoomCall(true);
    toast('تم إخراجك من المكالمة من قِبل المنشئ.','err');
    if(isGuestMode)closeChat();
    return;
  }
  if(!d.from||d.from===myId||(d.to&&d.to!==myId))return;
  if(d.wb){ if(typeof wbOnRemote==='function')wbOnRemote(d); return; }
  if(d.rt){ if(typeof roomToolsOnSignal==='function')roomToolsOnSignal(d); return; }
  if(d.gm){ if(typeof groupMapOnSignal==='function')groupMapOnSignal(d); return; }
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
  if(d.type!=='ice'&&d.type!=='leave')fxHeard(d.from,d);
  if(d.type==='join'||d.type==='offer'||d.type==='answer'||d.type==='ice'){
    roomInTurn(d.from,function(){return roomAgree(d,myId,myUKey)});
  }else if(d.type==='cam_state'){
    roomPeerCam[d.from]=!!d.camOn;if(typeof d.micOn==='boolean')roomPeerMic[d.from]=d.micOn;
    var safeId=d.from.replace(/[^a-zA-Z0-9_-]/g,'_'),vid=$('grp-vid-'+safeId),tileEl=$('grp-tile-'+safeId);
    if(vid&&vid._check)vid._check();
    if(tileEl)tileEl.classList.toggle('mic-off',roomPeerMic[d.from]===false);
  }else if(d.type==='leave'){
    var nm=roomPeerNames[d.from];
    dropRoomPeer(d.from);
    if(nm)toast(nm+' خرج من المكالمة','',{icon:'phone',ms:2500});
  }
}
async function roomAgree(d,myId,myUKey){
  if(!inRoomCall)return;
  if(d.type==='join'){
    if(d.name)roomPeerNames[d.from]=d.name;
    var p0=roomPcs[d.from];
    if(!p0){
      var isInitiator=(myId>d.from);
      createRoomPeerConnection(d.from,d.name,isInitiator);
      if(!isInitiator)roomSend({type:'join',userKey:myUKey,to:d.from,name:(me&&(me.name||me.user))||'مشارك'});
    }else if(p0.signalingState==='have-local-offer'&&Date.now()-(p0._offeredAt||0)>3000){
      /* They are here but never answered me: a weak network lost it. Send it again, or the two of us would never connect. */
      sendRoomOffer(d.from,p0);
    }
  }else if(d.type==='offer'){
    var p=createRoomPeerConnection(d.from,d.name,false);
    var collision=p.signalingState!=='stable';
    if(collision){
      if(myId>d.from)return;
      try{await p.setLocalDescription({type:'rollback'})}catch(e){}
    }
    await p.setRemoteDescription(new RTCSessionDescription(d.sdp));
    await flushRoomIce(d.from);
    var ans=await p.createAnswer();await p.setLocalDescription(ans);
    roomSend({type:'answer',to:d.from,sdp:p.localDescription});
    roomWelcome(d.from,p);
    /* a moment later, so people who have not refreshed the app yet have finished with the answer */
    if(roomOwes(p))setTimeout(function(){if(roomPcs[d.from]===p&&roomOwes(p))roomOffer(d.from)},450);
  }else if(d.type==='answer'){
    var p2=roomPcs[d.from];
    if(p2&&p2.signalingState==='have-local-offer'){await p2.setRemoteDescription(new RTCSessionDescription(d.sdp));await flushRoomIce(d.from);roomWelcome(d.from,p2)}
  }else if(d.type==='ice'){
    var p3=roomPcs[d.from];
    if(p3&&p3.remoteDescription&&d.candidate){try{await p3.addIceCandidate(new RTCIceCandidate(d.candidate))}catch(e){}}
    else if(d.candidate){if(!roomPendingIce[d.from])roomPendingIce[d.from]=[];roomPendingIce[d.from].push(d.candidate)}
  }
}
function toggleRoomMic(){
  if(!roomLocalStream)return;
  roomMicMuted=!roomMicMuted;
  roomLocalStream.getAudioTracks().concat(fxTrack||[]).forEach(function(t){t.enabled=!roomMicMuted});
  updateRoomCallButtons();
  updateMiniCallBar();
  sendRoomState();
}
async function toggleRoomCam(){
  if(!roomLocalStream)return;
  var vTracks=roomLocalStream.getVideoTracks();
  if(!roomCamOn){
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
    roomCamOn=true;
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
function updateRoomCallButtons(){
  var mBtn=$('grpMicBtn'),cBtn=$('grpCamBtn');
  if(mBtn){
    mBtn.classList.toggle('is-on',!roomMicMuted);mBtn.classList.toggle('is-off',roomMicMuted);
    mBtn.innerHTML=(roomMicMuted?ic('micOff','svg-ic-sm'):ic('mic','svg-ic-sm'))+'<span>'+(roomMicMuted?'المايك مغلق':'المايك')+'</span>';
    mBtn.setAttribute('aria-pressed',roomMicMuted?'true':'false');
    mBtn.setAttribute('aria-label',roomMicMuted?'شغّل المايك':'كتم المايك');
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
    try{roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'leave',from:getRoomSelfId()}})}catch(e){}
    var oldCh=roomCallCh;roomCallCh=null;
    setTimeout(function(){db.removeChannel(oldCh)},300);
  }
  Object.keys(roomPcs).forEach(function(k){try{roomPcs[k].close()}catch(e){}});
  roomPcs={};roomPendingIce={};window._roomPeerUserKeys={};
  if(roomLocalStream){roomLocalStream.getTracks().forEach(function(t){t.stop()});roomLocalStream=null}
  stopMicBoost();
  inRoomCall=false;activeCallRoomId=null;roomMicMuted=false;roomCamOn=false;if(wasIn)fxEnd();
  updateMiniCallBar();
  roomSigQ={};roomPeerCam={};roomPeerMic={};
  $('grpVideosGrid').innerHTML='';
  showGrpStage(false);
  $('grpLeaveCallBtn').classList.add('hidden');
  if(!keepStageHidden&&activeIsGroup)$('grpJoinCallBtn').classList.remove('hidden');
  if(wasIn){updateActiveChatStatus();if(soundOn())tone(392,0,0.18,0.06)}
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
    mBtn.classList.toggle('off',roomMicMuted);
    mBtn.innerHTML=roomMicMuted?SVG_MIC_OFF:SVG_MIC;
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
  else (inRoomCall?Object.keys(roomPcs).map(function(k){return roomPcs[k]}):pc?[pc]:[]).forEach(function(p){
    var s=p.getSenders().find(function(x){return x.track&&x.track.kind==='audio'});if(s)s.replaceTrack(t).catch(function(){});
  });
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
function unlockRemoteAudio(){var ra=$('remoteAudio');if(ra){ra.muted=false;ra.volume=1.0;ra.play().catch(function(){})}}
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
    var ra=$('remoteAudio');ra.srcObject=stream;ra.play().catch(function(){});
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
  html+=ctrlBtnHTML('','minimizeOneToOneCall()',ic('chat'),'الدردشة','فتح الدردشة');
  html+=ctrlBtnHTML('hang','endCall()',SVG_HANGUP,'إنهاء','إنهاء المكالمة');
  var row=$('callActs');row.classList.add('in-call');row.innerHTML=html;
  syncLocalPip();drawCallAx();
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
  $('remoteAudio').srcObject=null;
  var rv=$('remoteVideo');rv.srcObject=null;rv.classList.remove('on','screen');
  var lv=$('localVideo');lv.srcObject=null;lv.classList.remove('on','screen');currentFacingMode='user';syncLocalPip();
  if(!inRoomCall)fxEnd();
  callMinimizedToPip=false;updateMiniCallBar();
  var ov=$('callOverlay');ov.classList.remove('on','ringing','minimized');ringOver('callOverlay');
  if(wasConnected){toast('انتهت المكالمة ('+arDigits(fmtDur(dur))+')','ok',{icon:'phone'});if(soundOn())tone(392,0,0.18,0.06)}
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
