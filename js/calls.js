/* =========================================================
   Group call (inside a group or a call link)
   ========================================================= */
var roomPendingIce={},pinnedPeerId=null,callChatHidden=false,activeCallRoomId=null,roomRangAt=0,roomNeedsTapToJoin=false,roomMinimizedToPip=false;
var roomAudioCtx=null,roomAnalyser=null,roomMeterAnim=null;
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
document.addEventListener('touchstart',function(){if(inRoomCall||roomNeedsTapToJoin)unlockAllRoomMedia()},{passive:true});
document.addEventListener('click',function(){if(inRoomCall||roomNeedsTapToJoin)unlockAllRoomMedia()},{passive:true});

async function joinRoomCall(fromUserTap){
  if(inRoomCall||!activeIsGroup||!activeGrpId)return;
  if(window._roomJoining)return;
  if(inCall){toast('لديك مكالمة جارية، أنهِها أولًا.','err');return}
  var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});if(!g)return;
  var requestRoomId=activeGrpId;
  refreshDynamicIceServers();
  var btn=$('grpJoinCallBtn');setBusy(btn,true,'لحظة…');
  window._roomJoining=true;
  try{
    var rawStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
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
      $('grpCallStage').classList.remove('hidden');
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
  window._roomPeerUserKeys={};
  $('grpJoinCallBtn').classList.add('hidden');
  $('grpLeaveCallBtn').classList.remove('hidden');
  $('grpCallStage').classList.remove('hidden');
  updateRoomCallButtons();
  renderLocalRoomTile();
  startRoomVoiceMeter(roomLocalStream);
  renderStageInfo();
  updateActiveChatStatus();
  updateMiniCallBar();
  var myId=getRoomSelfId(),myUKey=getRoomUserKey(),myLabel=(me&&(me.name||me.user))||'مشارك';
  if(roomCallCh){db.removeChannel(roomCallCh);roomCallCh=null}
  roomCallCh=db.channel('room_av_'+g.code,{config:{broadcast:{self:false}}});
  roomCallCh
    .on('broadcast',{event:'av_sig'},function(p){handleRoomAvSignal(p.payload)})
    .subscribe(function(status){
      if(status==='SUBSCRIBED'){
        var announce=function(){
          if(!inRoomCall||!roomCallCh)return;
          roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'join',from:myId,userKey:myUKey,userName:me?me.user:'',name:myLabel}});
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
  var n=0;
  (g.members||[]).forEach(function(mu){
    if(mu===me.user||isGuestName(mu))return;
    var code=codeByUser[mu];if(!code)return;
    n++;
    sendOneOffSig(code,{type:'group_call',groupId:g.id,groupName:g.name});
    triggerPushNotification(code,'مكالمة جماعية: '+g.name,g.id);
  });
  if(n){
    db.from('messages').insert({chat_id:'group_'+g.id,from_user:me.user,text:'مكالمة جماعية',delivered:true,msg_type:'call'}).then(function(){},function(){});
    toast('رنّينا على '+arDigits(n)+(n===1?' شخص':' أشخاص')+' ✓','ok');
  }else toast('لا يوجد أحد آخر في المجموعة لنرن عليه. أضف أصحابك من (الأعضاء).','err');
  renderStageInfo();
}
function renderStageInfo(){
  if(!inRoomCall)return;
  var grid=$('grpVideosGrid');if(!grid)return;
  var peers=grid.querySelectorAll('.grp-tile').length;
  $('stageCount').textContent=peers?('في المكالمة: أنت و'+arDigits(peers)+(peers===1?' شخص':' أشخاص')):'في المكالمة: أنت فقط';
  updateMiniCallBar();
  var emp=$('stageEmpty');
  if(peers){if(emp)emp.remove();return}
  if(!emp){emp=document.createElement('div');emp.id='stageEmpty';emp.className='stage-empty';grid.appendChild(emp)}
  var g=myGroups.find(function(x){return sameId(x.id,activeCallRoomId)});
  if(isGuestMode)emp.innerHTML='<b>بانتظار الباقين…</b><span>عندما يدخل أحد ستسمعه هنا.</span>';
  else if(g&&isCallCode(g.code))emp.innerHTML='<b>بانتظار دخول أحد…</b><span>أرسل رابط المكالمة لمن تريد التحدث معه.</span><button type="button" class="m-btn success sm" onclick="copyCurrentGrpLink()">'+ic('share','svg-ic-sm')+'<span>أرسل الرابط</span></button>';
  else{
    var rang=roomRangAt&&Date.now()-roomRangAt<60000;
    emp.innerHTML='<b>بانتظار انضمام جهات الاتصال…</b><span>'+(rang?'رننّا على الجميع، انتظرهم قليلًا.':'اجعل هواتفهم ترن لكي يدخلوا معك.')+'</span>'
      +(rang?'':'<button type="button" class="m-btn success sm" onclick="ringGroupMembers()">'+ic('bell','svg-ic-sm')+'<span>رنّ على الكل</span></button>');
  }
}
function togglePinTile(tileId){pinnedPeerId=(pinnedPeerId===tileId)?null:tileId;refreshTilesLayout()}
function refreshTilesLayout(){
  var grid=$('grpVideosGrid');if(!grid)return;
  Array.prototype.slice.call(grid.children).forEach(function(t){
    if(!t.classList.contains('grp-tile'))return;
    var isPinned=(t.id===pinnedPeerId);
    t.classList.toggle('pinned',isPinned);
    var pinBadge=t.querySelector('.pin-badge');
    if(isPinned&&!pinBadge){var nameDiv=t.querySelector('.grp-tile-name');if(nameDiv){var b=document.createElement('span');b.className='pin-badge';b.textContent='📌 مثبت';nameDiv.appendChild(b)}}
    else if(!isPinned&&pinBadge)pinBadge.remove();
  });
  if(pinnedPeerId){var tt=$(pinnedPeerId);if(tt)grid.prepend(tt)}
}
function toggleCallChatArea(){
  /* Minimize call stage into draggable floating mini-box so user can chat OR play games while talking! */
  roomMinimizedToPip=!roomMinimizedToPip;
  callChatHidden=false;
  $('msgsScroll').classList.remove('hidden');
  $('chatbar').classList.remove('hidden');
  $('grpCallStage').classList.remove('full-stage');
  $('grpCallStage').classList.toggle('hidden',roomMinimizedToPip);
  closeGrpTools();
  updateMiniCallBar();
}
/* The classroom tools of a group call (raise hand, react, timer, quiz, map) in one small sheet, each with its name */
function toggleGrpTools(){
  var t=$('grpTools');if(!t)return;
  if(t.classList.contains('hidden')){t.classList.remove('hidden');setTimeout(function(){document.addEventListener('pointerdown',grpToolsOutside,true)},0)}
  else closeGrpTools();
  var b=$('grpToolsBtn');if(b)b.setAttribute('aria-expanded',t.classList.contains('hidden')?'false':'true');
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
    if(fromBtn)return;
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
    var isFixed=(getComputedStyle(el).position==='fixed');
    var parent=isFixed?{clientWidth:window.innerWidth,clientHeight:window.innerHeight}:(el.offsetParent||el.parentElement);
    if(!parent)return;
    var maxX=Math.max(0,parent.clientWidth-el.offsetWidth),maxY=Math.max(0,parent.clientHeight-el.offsetHeight);
    el.style.left=Math.max(0,Math.min(maxX,origLeft+pt.clientX-startX))+'px';
    el.style.top=Math.max(0,Math.min(maxY,origTop+pt.clientY-startY))+'px';
  }
  function onUp(){
    // a quick tap that barely moved, off the buttons = bring the call back
    if(dragging&&!fromBtn&&moved<8&&(Date.now()-downT)<500&&typeof el._onTap==='function')el._onTap();
    dragging=false;
  }
  el.addEventListener('mousedown',onDown);window.addEventListener('mousemove',onMove);window.addEventListener('mouseup',onUp);
  el.addEventListener('touchstart',onDown,{passive:true});window.addEventListener('touchmove',onMove,{passive:true});window.addEventListener('touchend',onUp);
}
function renderLocalRoomTile(){
  var pipBox=$('grpSelfPip'),vid=$('grpLocalVid');if(!pipBox||!vid)return;
  makeElementDraggable(pipBox);
  var hasVid=!!(roomLocalStream&&roomLocalStream.getVideoTracks().length>0&&roomCamOn&&!roomMinimizedToPip);
  if(hasVid){pipBox.classList.add('on');vid.srcObject=roomLocalStream;vid.play().catch(function(){})}
  else{pipBox.classList.remove('on');vid.srcObject=null}
  refreshTilesLayout();
  updateMiniCallBar();
}
function ensureRemoteRoomTile(peerId,peerName){
  var grid=$('grpVideosGrid');if(!grid)return null;
  var safeId=peerId.replace(/[^a-zA-Z0-9_-]/g,'_'),tileId='grp-tile-'+safeId,tile=$(tileId);
  if(!tile){
    tile=document.createElement('div');tile.id=tileId;tile.className='grp-tile';
    tile.onclick=function(){togglePinTile(tileId)};
    tile.innerHTML='<video id="grp-vid-'+safeId+'" autoplay playsinline muted></video>'
      +'<audio id="grp-aud-'+safeId+'" autoplay playsinline></audio>'
      +'<div class="grp-tile-center-name" id="grp-cnm-'+safeId+'">'+esc(peerName||'مشارك')+'</div>'
      +'<div class="grp-tile-name" id="grp-nm-'+safeId+'"><span>'+esc(peerName||'مشارك')+'</span></div>';
    var emp=$('stageEmpty');if(emp)emp.remove();
    grid.appendChild(tile);
    if(soundOn())tone(660,0,0.12,0.06);
  }else if(peerName){
    var nmEl=$('grp-nm-'+safeId);if(nmEl){var sp=nmEl.querySelector('span');if(sp)sp.textContent=peerName}
    var cnmEl=$('grp-cnm-'+safeId);if(cnmEl)cnmEl.textContent=peerName;
  }
  refreshTilesLayout();
  renderStageInfo();
  return safeId;
}
function removeRemoteRoomTile(peerId){
  var safeId=peerId.replace(/[^a-zA-Z0-9_-]/g,'_'),tile=$('grp-tile-'+safeId);
  if(tile)tile.remove();
  renderStageInfo();
}
function dropRoomPeer(remoteId){
  if(roomPcs[remoteId]){try{roomPcs[remoteId].close()}catch(e){}delete roomPcs[remoteId]}
  delete roomPendingIce[remoteId];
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
  if(roomLocalStream)roomLocalStream.getTracks().forEach(function(t){p.addTrack(t,roomLocalStream)});
  p.onicecandidate=function(e){
    if(e.candidate&&roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'ice',from:getRoomSelfId(),to:remoteId,candidate:e.candidate}});
  };
  p.ontrack=function(e){
    var stream=(e.streams&&e.streams[0])?e.streams[0]:new MediaStream([e.track]);
    var aud=$('grp-aud-'+safeId);
    if(aud){aud.srcObject=stream;aud.muted=false;aud.volume=1.0;aud.play().catch(function(){})}
    var vid=$('grp-vid-'+safeId),tileEl=$('grp-tile-'+safeId);
    if(vid){
      vid.muted=true;vid.srcObject=stream;
      var checkVid=function(){
        var vt=stream.getVideoTracks(),on=vt.length>0&&vt[0].readyState==='live'&&!vt[0].muted;
        vid.classList.toggle('on',on);if(tileEl)tileEl.classList.toggle('has-video',on);
        if(on)vid.play().catch(function(){});
        updateMiniCallBar();
      };
      checkVid();stream.onaddtrack=checkVid;e.track.onunmute=checkVid;e.track.onmute=checkVid;e.track.onended=checkVid;
    }
  };
  p.oniceconnectionstatechange=function(){if(p.iceConnectionState==='failed'){try{p.restartIce()}catch(e){}}};
  p.onconnectionstatechange=function(){
    if(p.connectionState==='failed'||p.connectionState==='closed'){
      dropRoomPeer(remoteId);
    }
  };
  if(initiator){
    p.createOffer().then(function(offer){return p.setLocalDescription(offer)}).then(function(){
      if(roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'offer',from:getRoomSelfId(),userKey:getRoomUserKey(),to:remoteId,name:(me&&(me.name||me.user))||'مشارك',sdp:p.localDescription}});
    }).catch(function(){});
  }
  return p;
}
async function handleRoomAvSignal(d){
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
  try{
    if(d.type==='join'){
      if(d.name)roomPeerNames[d.from]=d.name;
      if(!roomPcs[d.from]){
        var isInitiator=(myId>d.from);
        createRoomPeerConnection(d.from,d.name,isInitiator);
        if(!isInitiator&&roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'join',from:myId,userKey:myUKey,to:d.from,name:(me&&(me.name||me.user))||'مشارك'}});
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
      if(roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'answer',from:myId,to:d.from,sdp:p.localDescription}});
    }else if(d.type==='answer'){
      var p2=roomPcs[d.from];
      if(p2&&p2.signalingState==='have-local-offer'){await p2.setRemoteDescription(new RTCSessionDescription(d.sdp));await flushRoomIce(d.from)}
    }else if(d.type==='ice'){
      var p3=roomPcs[d.from];
      if(p3&&p3.remoteDescription&&d.candidate){try{await p3.addIceCandidate(new RTCIceCandidate(d.candidate))}catch(e){}}
      else if(d.candidate){if(!roomPendingIce[d.from])roomPendingIce[d.from]=[];roomPendingIce[d.from].push(d.candidate)}
    }else if(d.type==='cam_state'){
      var safeId=d.from.replace(/[^a-zA-Z0-9_-]/g,'_'),vid=$('grp-vid-'+safeId),tileEl=$('grp-tile-'+safeId);
      if(vid){vid.classList.toggle('on',!!d.camOn);if(tileEl)tileEl.classList.toggle('has-video',!!d.camOn);if(d.camOn)vid.play().catch(function(){})}
      updateMiniCallBar();
    }else if(d.type==='leave'){
      var nm=roomPeerNames[d.from];
      dropRoomPeer(d.from);
      if(nm)toast(nm+' خرج من المكالمة','',{icon:'phone',ms:2500});
    }
  }catch(e){console.warn('room signal',e)}
}
function toggleRoomMic(){
  if(!roomLocalStream)return;
  roomMicMuted=!roomMicMuted;
  roomLocalStream.getAudioTracks().forEach(function(t){t.enabled=!roomMicMuted});
  updateRoomCallButtons();
  updateMiniCallBar();
}
async function toggleRoomCam(){
  if(!roomLocalStream)return;
  var vTracks=roomLocalStream.getVideoTracks();
  if(!roomCamOn){
    if(vTracks.length===0){
      try{
        var camStream=await navigator.mediaDevices.getUserMedia({video:true});
        var newTrack=camStream.getVideoTracks()[0];
        roomLocalStream.addTrack(newTrack);
        Object.keys(roomPcs).forEach(function(pid){
          var p=roomPcs[pid];p.addTrack(newTrack,roomLocalStream);
          p.createOffer().then(function(off){return p.setLocalDescription(off)}).then(function(){
            if(roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'offer',from:getRoomSelfId(),userKey:getRoomUserKey(),to:pid,name:(me&&(me.name||me.user))||'مشارك',sdp:p.localDescription}});
          }).catch(function(){});
        });
      }catch(e){mediaErrorHelp(e,'cam');return}
    }else vTracks.forEach(function(t){t.enabled=true});
    roomCamOn=true;
  }else{vTracks.forEach(function(t){t.enabled=false});roomCamOn=false}
  renderLocalRoomTile();updateRoomCallButtons();updateMiniCallBar();
  if(roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:{type:'cam_state',from:getRoomSelfId(),camOn:roomCamOn}});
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
  if(typeof wbSync==='function')wbSync();
}
function leaveRoomCall(keepStageHidden){
  try{ if(typeof wbClose==='function')wbClose(true); }catch(e){}
  try{ if(typeof roomToolsReset==='function')roomToolsReset(); }catch(e){}
  try{ if(typeof groupMapReset==='function')groupMapReset(); }catch(e){}
  closeGrpTools();
  var wasIn=inRoomCall;
  if(window._guestEndChk){clearTimeout(window._guestEndChk);window._guestEndChk=null}
  stopRoomVoiceMeter();
  pinnedPeerId=null;callChatHidden=false;roomMinimizedToPip=false;roomNeedsTapToJoin=false;
  $('msgsScroll').classList.remove('hidden');$('chatbar').classList.remove('hidden');
  $('grpCallStage').classList.remove('full-stage');$('grpSelfPip').classList.remove('on');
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
  inRoomCall=false;activeCallRoomId=null;roomMicMuted=false;roomCamOn=false;
  updateMiniCallBar();
  $('grpVideosGrid').innerHTML='';
  $('grpCallStage').classList.add('hidden');
  $('grpLeaveCallBtn').classList.add('hidden');
  if(!keepStageHidden&&activeIsGroup)$('grpJoinCallBtn').classList.remove('hidden');
  if(wasIn){updateActiveChatStatus();if(soundOn())tone(392,0,0.18,0.06)}
}
function updateMiniCallBar(){
  var bar=$('miniCallBar');if(bar)bar.classList.add('hidden');
  var pip=$('floatingCallPip');if(!pip)return;
  makeElementDraggable(pip,function(){ if(inCall||inRoomCall)expandFloatingCall(); });

  var show1to1=!!(inCall&&callMinimizedToPip);
  var showRoom=!!(inRoomCall&&activeCallRoomId&&(roomMinimizedToPip||activeChat!==('group_'+activeCallRoomId)));

  if(!show1to1&&!showRoom){
    pip.classList.remove('on');
    var v0=$('fcpVideo');if(v0){v0.srcObject=null;v0.classList.remove('on','screen')}
    return;
  }

  pip.classList.add('on');
  var fVid=$('fcpVideo'),fAv=$('fcpAv'),fNm=$('fcpName'),fSub=$('fcpSub');
  var mBtn=$('fcpMicBtn'),cBtn=$('fcpCamBtn');
  var exBtn=pip.querySelector('.fcp-btn.expand'),hgBtn=pip.querySelector('.fcp-btn.hang');
  if(exBtn)exBtn.innerHTML=ic('expand');
  if(hgBtn)hgBtn.innerHTML=SVG_HANGUP;

  if(show1to1){
    var pCode=activeCallPeerCode;
    var pName=namesByCode[pCode]||'صديق';
    fNm.classList.toggle('noi18n',hasRealName(pCode));
    fNm.textContent=pName;
    fSub.textContent=callConnected?arDigits(fmtDur((Date.now()-callStartTs)/1000)):(callAccepted?'رد! جاري الربط…':'يرن…');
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
    fNm.textContent=(g&&!isCallCode(g.code))?(g.name||'مجموعة'):'مكالمة بالرابط';
    fSub.textContent=peersCnt?('معك '+arDigits(peersCnt)+' بالصوت'):'في المكالمة';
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
    $('callOverlay').classList.remove('minimized');
    updateMiniCallBar();
  }else if(inRoomCall&&activeCallRoomId){
    roomMinimizedToPip=false;
    if(activeChat!==('group_'+activeCallRoomId)){
      openGroup(activeCallRoomId);
    }else{
      $('grpCallStage').classList.remove('hidden');
      renderLocalRoomTile();
      updateMiniCallBar();
    }
  }
}
function hangupFloatingCall(){
  if(inCall)endCall();
  else if(inRoomCall)leaveRoomCall(true);
}
function minimizeOneToOneCall(){
  if(!inCall)return;
  callMinimizedToPip=true;
  $('callOverlay').classList.add('minimized');
  if(!isGuestMode&&me&&activeCallPeerCode&&activeFCode!==activeCallPeerCode){
    openChat(activeCallPeerCode);
  }
  updateMiniCallBar();
}
function returnToActiveRoomCall(){expandFloatingCall()}
/* =========================================================
   One-to-one calls
   ========================================================= */
var callDurSec=0,currentFacingMode='user',callMinimizedToPip=false;
function setupGlobalCallCh(){
  cleanGlobalCallCh();
  if(!me||!me.code||isGuestMode)return;
  globalCallCh=db.channel('inbox_call_'+me.code,{config:{broadcast:{self:false}}});
  globalCallCh.on('broadcast',{event:'signal'},function(p){handleSig(p.payload)}).subscribe();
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
async function triggerPushNotification(targetCode,customTitle,groupId){
  var b={target_code:targetCode,title:customTitle||''};
  if(groupId!=null&&groupId!=='')b.group_id=String(groupId);
  try{await db.functions.invoke('notify',{body:b})}catch(e){}
}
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
  if(inCall){toast('لديك مكالمة جارية الآن.','err');return}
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
    sendSigTo(activeCallPeerCode,{type:'offer',sdp:offer,video:isVideoCall});
    triggerPushNotification(activeCallPeerCode);
    if(!callAccepted)$('callStatus').textContent='يرن…';
  }catch(e){toast('تعذر بدء المكالمة، حاول مرة أخرى.','err');endCall(true);return}
  clearTimeout(callNoAnswerTimer);
  callNoAnswerTimer=setTimeout(function(){
    if(inCall&&callIsOutgoing&&!callAccepted){
      callEndReason='noanswer';
      toast('لم يتم الرد على المكالمة. حاول بعد قليل أو أرسل له رسالة.','err');
      endCall();
    }
  },45000);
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
        callTimerInt=setInterval(function(){var tStr=arDigits(fmtDur((Date.now()-callStartTs)/1000));$('callStatus').textContent='متصل '+tStr;if(callMinimizedToPip&&$('fcpSub'))$('fcpSub').textContent=tStr},1000);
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
var incomingNotif=null;
async function handleSig(data){
  if(!data||!me||data.from===me.user)return;
  /* المحظور ما يرن عليك (السيرفر بعد يمنعه). إنهاء المكالمة يمر دايماً عشان تتسكر عدل */
  if(typeof isBlocked==='function'&&data.type!=='hangup'&&String(data.type||'').indexOf('group_')!==0&&(isBlocked(data.fromCode)||(data.from&&isBlockedUser(data.from))))return;
  if(data.type==='group_invite'||data.type==='group_call'){
    var isCallSig=data.type==='group_call';
    if(isCallSig&&inRoomCall&&sameId(activeCallRoomId,data.groupId))return;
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
  if(data.type==='offer'){
    if(inCall){sendOneOffSig(data.fromCode,{type:'busy'});return}
    inCall=true;isVideoCall=!!data.video;activeCallPeerCode=data.fromCode;
    callIsOutgoing=false;callConnected=false;callAccepted=false;window._pendIce=[];
    if(data.fromName&&data.from)realNamesByUser[data.from]=data.fromName;
    if(data.fromName&&data.fromCode){realNamesByCode[data.fromCode]=data.fromName;syncDisplayNameForCode(data.fromCode)}
    /* المحادثة مكتومة: الاتصال يطلع بهدوء بدون نغمة ولا هزاز ولا تنبيه */
    var quietCall=typeof callFromMuted==='function'&&callFromMuted(data.fromCode);
    showCallUI(isVideoCall?'يتصل فيك فيديو':'يتصل فيك',true,data.fromCode);
    if(!quietCall)startRingtone(true);
    window._pendOffer=data;
    try{
      if(!quietCall&&document.visibilityState!=='visible'&&'Notification' in window&&Notification.permission==='granted'){
        incomingNotif=new Notification((data.fromName||'')+' يتصل فيك',{body:'اضغط لكي ترد',tag:'call',requireInteraction:true,icon:'./icons/icon-192.png'});
        incomingNotif.onclick=function(){try{window.focus()}catch(e){}incomingNotif.close()};
      }
    }catch(e){}
    clearTimeout(callNoAnswerTimer);
    callNoAnswerTimer=setTimeout(function(){
      if(inCall&&!callIsOutgoing&&!callAccepted){
        var nm=namesByCode[data.fromCode]||data.fromName||'';
        endCall(true);
        toast('فاتتك مكالمة من '+nm,'err',{action:'اتصل',onAction:function(){quickCall(data.fromCode,false)}});
      }
    },50000);
  }else if(data.type==='offer_renego'&&pc){
    await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    var ansR=await pc.createAnswer();await pc.setLocalDescription(ansR);
    sendSigTo(data.fromCode,{type:'answer',sdp:ansR});
  }else if(data.type==='answer'&&pc){
    callAccepted=true;clearTimeout(callNoAnswerTimer);
    stopRingtone();
    if(!callConnected)$('callStatus').textContent='رد! جاري الربط…';
    try{if(pc.signalingState==='have-local-offer'){await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));await flushPendingIce()}}catch(e){}
  }else if(data.type==='ice'){
    if(pc&&pc.remoteDescription){try{await pc.addIceCandidate(new RTCIceCandidate(data.candidate))}catch(e){}}
    else{if(!window._pendIce)window._pendIce=[];window._pendIce.push(data.candidate)}
  }else if(data.type==='draw'){
    if(typeof wbOnRemote==='function')wbOnRemote(data);
  }else if(data.type==='cam_state'){
    var rv=$('remoteVideo');if(rv){if(rv.srcObject)rv.classList.toggle('on',!!data.camOn);rv.classList.toggle('screen',!!data.screen)}
    if(typeof wbSync==='function')wbSync();
  }else if(data.type==='hangup'){
    if(activeCallPeerCode&&data.fromCode&&data.fromCode!==activeCallPeerCode)return;
    if(inCall&&!callIsOutgoing&&!callAccepted){
      var nm2=namesByCode[data.fromCode]||data.fromName||'';
      endCall(true);
      toast('فاتتك مكالمة من '+nm2,'err',{action:'اتصل',onAction:function(){quickCall(data.fromCode,false)}});
    }else endCall(true);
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
  try{if(incomingNotif)incomingNotif.close()}catch(e){}
  unlockRemoteAudio();
  if(inRoomCall)leaveRoomCall(true);
  cancelVoiceIfRecording();vpStop();
  var data=window._pendOffer;window._pendOffer=null;
  callAccepted=true;
  activeCallPeerCode=data.fromCode;isVideoCall=!!withVideo;micMuted=false;camOff=!isVideoCall;
  $('callStatus').textContent='جاري الربط…';
  try{
    localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:isVideoCall?{facingMode:'user'}:false});
  }catch(e){
    sendSigTo(data.fromCode,{type:'reject'});
    endCall(true);
    mediaErrorHelp(e,isVideoCall?'cam':'mic');return;
  }
  try{
    setupLocalVideoPreview();
    pc=makePc();
    localStream.getTracks().forEach(function(t){pc.addTrack(t,localStream)});
    await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    await flushPendingIce();
    var ans=await pc.createAnswer();await pc.setLocalDescription(ans);
    sendSigTo(activeCallPeerCode,{type:'answer',sdp:ans});
    renderActiveCallControls();
    if(!isGuestMode&&me&&activeFCode!==data.fromCode)openChat(data.fromCode);
  }catch(e){toast('تعذر الرد على المكالمة، حاول مرة أخرى.','err');endCall()}
}
function toggleMic(){
  if(!localStream)return;
  micMuted=!micMuted;
  localStream.getAudioTracks().forEach(function(t){t.enabled=!micMuted});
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
var screenAudioTrack=null,screenAudioSender=null,screenPrevAudioTrack=null,screenMixCtx=null,screenMixDest=null;
function mixInScreenAudio(sat){
  try{
    var AC=window.AudioContext||window.webkitAudioContext; if(!AC||!pc){try{sat.stop()}catch(e){}return;}
    screenMixCtx=new AC();
    screenMixDest=screenMixCtx.createMediaStreamDestination();
    var micTrack=localStream&&localStream.getAudioTracks()[0];
    if(micTrack){try{screenMixCtx.createMediaStreamSource(new MediaStream([micTrack])).connect(screenMixDest)}catch(e){}}
    try{screenMixCtx.createMediaStreamSource(new MediaStream([sat])).connect(screenMixDest)}catch(e){}
    var mixed=screenMixDest.stream.getAudioTracks()[0];
    if(mixed){ var asender=pc.getSenders().find(function(x){return x.track&&x.track.kind==='audio'}); if(asender){screenPrevAudioTrack=asender.track;screenAudioSender=asender;asender.replaceTrack(mixed);} }
    screenAudioTrack=sat;
    sat.onended=function(){ unmixScreenAudio(); };
  }catch(e){ try{sat.stop()}catch(_){} }
}
function unmixScreenAudio(){
  try{ if(screenAudioSender){ var mic=localStream&&localStream.getAudioTracks()[0]; var back=(mic&&mic.readyState==='live')?mic:((screenPrevAudioTrack&&screenPrevAudioTrack.readyState==='live')?screenPrevAudioTrack:null); screenAudioSender.replaceTrack(back); } }catch(e){}
  if(screenAudioTrack){try{screenAudioTrack.onended=null;screenAudioTrack.stop()}catch(e){}}
  try{if(screenMixCtx)screenMixCtx.close()}catch(e){}
  screenAudioTrack=null;screenAudioSender=null;screenPrevAudioTrack=null;screenMixCtx=null;screenMixDest=null;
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
  syncLocalPip();
  if(board)wbSync();
  updateMiniCallBar();
}
function rejectCall(){
  stopRingtone();clearTimeout(callNoAnswerTimer);
  if(window._pendOffer){sendSigTo(window._pendOffer.fromCode,{type:'reject'});window._pendOffer=null}
  endCall(true);
}
function endCall(silent){
  var wasIn=inCall,wasConnected=callConnected,outgoing=callIsOutgoing;
  var dur=wasConnected?Math.round((Date.now()-callStartTs)/1000):0;
  stopRingtone();
  clearTimeout(callNoAnswerTimer);callNoAnswerTimer=null;
  if(callTimerInt){clearInterval(callTimerInt);callTimerInt=null}
  try{if(incomingNotif){incomingNotif.close();incomingNotif=null}}catch(e){}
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
  callMinimizedToPip=false;updateMiniCallBar();
  var ov=$('callOverlay');ov.classList.remove('on','ringing','minimized');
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
    var h=ctrlBtnHTML('accept','acceptCall('+(isVideoCall?'true':'false')+')',isVideoCall?SVG_CAM:SVG_PHONE,'رد');
    if(isVideoCall)h+=ctrlBtnHTML('','acceptCall(false)',SVG_MIC,'رد بالصوت');
    h+=ctrlBtnHTML('hang','rejectCall()',SVG_HANGUP,'رفض');
    $('callActs').classList.remove('in-call');
    $('callActs').innerHTML=h;
  }else renderActiveCallControls();
  callMinimizedToPip=false;
  var ov=$('callOverlay');ov.classList.remove('minimized');ov.classList.add('on','ringing');
}
