/* =========================================================
   Groups (permanent & temporary) and their links
   ========================================================= */
function openCreateGrpModal(mode){
  $('m-group').textContent='';
  showModal('createGrpModal');
  if(typeof window.groupMakeReset==='function')window.groupMakeReset();
  switchCreateGrpMode(mode||'perm');
}
function switchCreateGrpMode(mode){
  var isTemp=(mode==='temp');
  $('cg-tab-perm').classList.toggle('active',!isTemp);
  $('cg-tab-temp').classList.toggle('active',isTemp);
  $('cg-mode-perm').classList.toggle('hidden',isTemp);
  $('cg-mode-temp').classList.toggle('hidden',!isTemp);
  $(isTemp?'cg-mode-temp':'cg-mode-perm').querySelector('.sheet-foot').prepend($('m-group'));     // what is missing is said over the button that is in sight
  if(isTemp&&!$('i-tgname').value.trim())fillRandomTempName();
}
function fillRandomTempName(){
  function one(l){return l[Math.floor(Math.random()*l.length)]}
  $('i-tgname').value=UI_LANG==='ar'?one(['مجلس','ديوانية','سوالف','لقاء','جلسة','قعدة'])+' '+one(['الأهل','الخير','المساء','الربع','اللمة','العائلة'])
    :appWords(one(['مجلس العائلة','لقاء الأصحاب','سوالف المساء','جلسة الجمعة','لمّة الأهل','قعدة الربع']));
}
function toggleCustomDaysInput(){$('tg-custom-days-wrap').classList.toggle('hidden',$('i-tg-dur').value!=='custom_days')}
function computeTempExpiryISO(){
  var sel=$('i-tg-dur').value,M=60*1000,H=60*M,D=24*H;
  var map={'5m':5*M,'10m':10*M,'30m':30*M,'1h':H,'2h':2*H,'3h':3*H,'7d':7*D,'365d':365*D,'3650d':3650*D};
  var ms=map[sel]||H;
  if(sel==='custom_days'){var days=parseInt(normDigits($('i-tg-days').value),10);if(isNaN(days)||days<1)days=1;ms=days*D}
  return new Date(Date.now()+ms).toISOString();
}
async function createGroup(btn){
  var name=$('i-gname').value.trim(),m=$('m-group');
  m.className='msg';m.textContent='';
  if(!name){m.textContent='اكتب اسم المجموعة أولًا.';$('i-gname').focus();return}
  setBusy(btn,true,'ننشئها…');
  try{
    var row={name:name,code:gc(),owner:me.user,members:[me.user],is_temp:false};
    var gr=typeof window.groupMakeRules==='function'?window.groupMakeRules():null;
    if(gr)row.rules=gr;
    var ins=await db.from('groups').insert(row).select().single();
    if(ins.error||!ins.data){m.textContent='حدث خطأ وتعذر إنشاء المجموعة. تأكد من الإنترنت وحاول مرة أخرى.';return}
    $('i-gname').value='';
    if(typeof window.groupMakeReset==='function')window.groupMakeReset();
    hideModal('createGrpModal');
    await loadGroups();refreshAllViews();
    toast('أُنشئت مجموعة "'+name+'" ✓ أضف أصحابك فيها','ok');
    openGroup(ins.data.id);
    setTimeout(function(){openGrpMembersModal(ins.data.id)},250);
  }finally{setBusy(btn,false)}
}
async function createTempGroup(btn){
  var name=$('i-tgname').value.trim(),m=$('m-group');
  m.className='msg';m.textContent='';
  if(!name){fillRandomTempName();name=$('i-tgname').value.trim()}
  setBusy(btn,true,'ننشئها…');
  try{
    var ins=await db.from('groups').insert({
      name:name,code:gc(),owner:me.user,members:[me.user],is_temp:true,
      expires_at:computeTempExpiryISO(),delete_on_leave:$('i-tg-del-leave').checked,guest_counter:0
    }).select().single();
    if(ins.error){m.textContent='حدث خطأ وتعذر إنشاء المجموعة. تأكد من الإنترنت وحاول مرة أخرى.';return}
    $('i-tgname').value='';
    hideModal('createGrpModal');
    await loadGroups();refreshAllViews();
    if(ins.data&&ins.data.id){openGroup(ins.data.id);setTimeout(function(){openGrpMembersModal(ins.data.id)},250)}
  }finally{setBusy(btn,false)}
}
function getTempGroupUrl(g){
  if(!g||!g.code)return '';
  return location.origin+location.pathname+'?join='+encodeURIComponent(g.code);
}
function copyTempLink(){var u=$('gm-temp-url').value;if(u)copyText(u,'تم نسخ الرابط ✓')}
function shareTempLink(mode){
  var u=$('gm-temp-url').value;if(!u)return;
  var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
  var title=g?g.name:appWords('مجموعة');
  var txt=appWords('تعال وانضم إلينا في مجموعة ('+title+') في Our chat:\n'+u);
  if(mode==='wa')openWhatsApp(txt);else shareText(title,txt,u);
}
function copyInstantCallLink(){var u=$('ic-temp-url').value;if(u)copyText(u,'تم نسخ رابط المكالمة ✓')}
function shareInstantCallLink(mode){
  var u=$('ic-temp-url').value;if(!u)return;
  var txt=appWords('تعال كلمني الآن 📞 اضغط الرابط وتدخل المكالمة مباشرة:\n'+u);
  if(mode==='wa')openWhatsApp(txt);else shareText(appWords('مكالمة'),txt,u);
}
function copyCurrentGrpLink(){
  var g=myGroups.find(function(x){return sameId(x.id,activeGrpId||activeCallRoomId)});
  if(!g)return;
  var u=getTempGroupUrl(g);
  if(isCallCode(g.code)){$('ic-temp-url').value=u;showModal('instantCallLinkModal');return}
  copyText(u,'تم نسخ الرابط ✓');
}
async function startInstantCallRoom(){
  if(isGuestMode||!me||needsNet())return;
  for(var i=0;i<myGroups.length;i++){
    if(isCallCode(myGroups[i].code)&&myGroups[i].owner===me.user){openGroup(myGroups[i].id);return}
  }
  var stop=toast('نجهّز رابط المكالمة…','',{icon:'link',ms:15000});
  var callCode='CALL-'+randCode(10);
  var ins=await db.from('groups').insert({
    name:'اتصال',code:callCode,owner:me.user,members:[me.user],is_temp:true,
    expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),delete_on_leave:false,guest_counter:0
  }).select().single();
  stop();
  if(ins.error||!ins.data){toast('حدث خطأ بسيط. تأكد من الإنترنت وحاول مرة أخرى.','err');return}
  await loadGroups();refreshAllViews();
  openGroup(ins.data.id);
  $('ic-temp-url').value=getTempGroupUrl(ins.data);
  showModal('instantCallLinkModal');
}
function openGrpMembersModal(gid){
  if(gid)activeGrpId=activeGrpId||gid;
  var g=myGroups.find(function(x){return sameId(x.id,gid||activeGrpId)});
  if(!g)return;
  $('gm-title').textContent=g.name;
  var tempBox=$('gm-temp-link-box');
  if(g.code){tempBox.classList.remove('hidden');$('gm-temp-url').value=getTempGroupUrl(g)}else tempBox.classList.add('hidden');
  $('gm-temp-link-box').dataset.gid=g.id;
  var addBox=$('gm-friends-to-add');
  var avail=myFriends.filter(function(c){var u=userByCode[c];return u&&(g.members||[]).indexOf(u)<0});
  if(!myFriends.length)addBox.innerHTML='<div class="field-hint">ليس لديك أحد مضاف حتى الآن. أضف أصحابك أولًا من قسم (جهات الاتصال).</div>';
  else if(!avail.length)addBox.innerHTML='<div class="field-hint">كل أصحابك المضافين موجودين في المجموعة ✓</div>';
  else addBox.innerHTML=avail.map(function(c){
    var nm=namesByCode[c]||'صديق';
    return '<div class="member-row add"><span class="member-av-wrap'+frameClass(c)+'"><img src="'+esc(getAvatar(c))+'" alt=""'+fallbackAvatarAttr(nm,c,false)+'>'+frameOverlayHTML(c)+'</span><span class="mr-name">'+esc(nm)+'</span>'
      +'<button type="button" class="m-btn success sm" onclick="addFriendToGroupAndRing('+jsq(g.id)+','+jsq(c)+',this)">'+ic('plus','svg-ic-sm')+'<span>أضف</span></button></div>';
  }).join('');
  var canKickMembers=!!(me&&g.owner===me.user&&!isGuestMode);
  /* Opened from inside this group's call: the members come first, those who are missing on top, each with a bell */
  var inThisCall=!!(inRoomCall&&sameId(activeCallRoomId,g.id)),here=inThisCall?roomUsersHere():{};
  if(inThisCall)here[me.user]=true;
  $('grpMembersModal').classList.toggle('in-call',inThisCall);
  var missing=(g.members||[]).filter(function(mu){return !here[mu]&&!isGuestName(mu)&&codeByUser[mu]});
  $('gm-ring-all').classList.toggle('hidden',!inThisCall||missing.length<2);
  $('gm-current-members').innerHTML=(inThisCall?(g.members||[]).slice().sort(function(a,b){return (here[a]?1:0)-(here[b]?1:0)}):(g.members||[])).map(function(mu){
    var isSelf=!!(me&&mu===me.user);
    var isGrpOwner=(mu===g.owner);
    var badge=isGuestName(mu)?' <span class="temp-badge">ضيف</span>':(isGrpOwner?' <span class="temp-badge" style="background:var(--accent-soft);color:var(--accent)">المدير</span>':'');
    var nm=isSelf?'أنت':(namesByUser[mu]||mu);
    var acts='';
    if(here[mu])badge+=' <span class="temp-badge here">في المكالمة</span>';
    else if(!isSelf&&!isGuestName(mu)){
      var mCode=codeByUser[mu]||'';
      if(mCode){
        acts+='<button type="button" class="m-btn success sm" onclick="ringMemberInGroup('+jsq(g.id)+','+jsq(mCode)+',this)">'+ic('bell','svg-ic-sm')+'<span>رنّ</span></button>';
      }
    }
    if(canKickMembers&&!isSelf&&(!inThisCall||here[mu])){
      acts+='<button type="button" class="m-btn danger-soft sm kick" aria-label="طرد" onclick="kickMemberFromGroup('+jsq(g.id)+','+jsq(mu)+',this)">'+ic('trash','svg-ic-sm')+'<span>طرد</span></button>';
    }
    var curCode=isSelf?(me?me.code:''):(codeByUser[mu]||'');
    return '<div class="member-row"><span class="member-av-wrap'+frameClass(curCode)+'"><img src="'+esc(avatarForUser(mu))+'" alt="">'+frameOverlayHTML(curCode)+'</span><span class="mr-name">'+(isSelf?'<span class="app-word">أنت</span>':esc(nm))+badge+'</span>'+(acts?'<div class="fr-acts">'+acts+'</div>':'')+'</div>';
  }).join('');
  $('btnLeaveOrDelGrp').textContent=(g.is_temp&&me&&g.owner===me.user&&g.delete_on_leave)?'اخرج واحذف المجموعة نهائيًا':'مغادرة المجموعة';
  $('btnLeaveOrDelGrp').dataset.gid=g.id;
  $('btnDelGrpAll').dataset.gid=g.id;
  $('btnDelGrpAll').classList.toggle('hidden',!canDeleteGroup(g)||!!(g.is_temp&&g.delete_on_leave));
  if(typeof window.grpMembersAfter==='function')window.grpMembersAfter(g);
  showModal('grpMembersModal');
}
async function addFriendToGroupAndRing(gid,friendCode,btn){
  var g=myGroups.find(function(x){return sameId(x.id,gid)}),friendUser=userByCode[friendCode];
  if(!g||!friendUser)return;
  setBusy(btn,true,'');
  try{
    if((g.members||[]).indexOf(friendUser)<0){
      var updated=(g.members||[]).concat([friendUser]);
      var r=await db.from('groups').update({members:updated}).eq('id',gid);
      if(r.error){toast('لم تتم الإضافة، حاول مرة أخرى.','err');return}
      g.members=updated;
    }
    sendOneOffSig(friendCode,{type:'group_invite',groupId:g.id,groupName:g.name});
    ringPhones([friendCode],'ginv',{group_id:String(g.id),group_name:g.name});
    toast('أُضيف '+(namesByCode[friendCode]||'')+' للمجموعة ✓','ok');
    await loadGroups();
    openGrpMembersModal(gid);
    refreshAllViews();updateActiveChatStatus();
  }finally{setBusy(btn,false)}
}
function ringMemberInGroup(gid,friendCode,btn){
  var g=myGroups.find(function(x){return sameId(x.id,gid)});
  if(!g||!friendCode)return;
  sendOneOffSig(friendCode,{type:'group_call',groupId:g.id,groupName:g.name});
  ringPhones([friendCode],'gcall',{group_id:String(g.id),group_name:g.name});
  toast('تم إرسال الرنين إلى '+(namesByCode[friendCode]||'العضو')+' ✓','ok');
}
async function kickMemberFromGroup(gid,memberUser,btn){
  var g=myGroups.find(function(x){return sameId(x.id,gid)});
  if(!g||!memberUser)return;
  var mName=namesByUser[memberUser]||memberUser;
  var ok=await uiConfirm('طرد '+mName+'؟','سيتم إخراج '+mName+' من مجموعة "'+g.name+'".','طرد',true,'trash');
  if(!ok)return;
  setBusy(btn,true,'');
  try{
    var updated=(g.members||[]).filter(function(u){return u!==memberUser});
    var r=await db.from('groups').update({members:updated}).eq('id',gid);
    if(r.error){toast('تعذر طرد العضو، حاول مرة أخرى.','err');return}
    g.members=updated;
    if(g.code){
      var kickCh=db.channel('room_av_'+g.code,{config:{broadcast:{self:false}}});
      kickCh.subscribe(function(st){
        if(st==='SUBSCRIBED'){
          kickCh.send({type:'broadcast',event:'av_sig',payload:{type:'kick_peer',targetUser:memberUser}});
          setTimeout(function(){db.removeChannel(kickCh)},600);
        }
      });
    }
    toast('تم طرد '+mName+' من المجموعة','ok');
    await loadGroups();
    openGrpMembersModal(gid);
    refreshAllViews();updateActiveChatStatus();
  }finally{setBusy(btn,false)}
}
var inviteAutoClose=null;
function acceptGrpInvite(){
  stopRingtone();clearTimeout(inviteAutoClose);
  var gid=pendingInviteGrpId,kind=pendingInviteKind;
  if(gid)tellMyDevices('answer',{group:String(gid)},(kind==='call'?'gcall-':'ginv-')+gid);
  pendingInviteGrpId=null;
  hideModal('grpInviteModal');
  if(gid){
    /* An accepted call counts as busy until the join starts, so a language change waits */
    if(kind==='call')window._callAccepting=true;
    loadGroups().then(function(){
      return loadNames();
    }).then(function(){
      refreshAllViews();openGroup(gid);
      if(kind==='call'&&!inRoomCall)joinRoomCall(false,true);
    }).finally(function(){if(kind==='call')window._callAccepting=false});
  }
}
function closeGrpInvite(){
  stopRingtone();clearTimeout(inviteAutoClose);
  pendingInviteGrpId=null;
  hideModal('grpInviteModal');
}
/* «Later», or the phone's back button: this person does not want it now, so their other devices stop too (calls.js) */
modalHooks.grpInviteModal=function(){stopRingtone();clearTimeout(inviteAutoClose);if(pendingInviteGrpId)tellMyDevices('reject',{group:String(pendingInviteGrpId)},(pendingInviteKind==='call'?'gcall-':'ginv-')+pendingInviteGrpId);pendingInviteGrpId=null};
/* ---------- Deleting a group, and handing it over ----------
   The manager (groups.owner) can delete the group for everyone. When they only leave,
   leave_group on the server hands it to the next member, who then gets the same button. */
function canDeleteGroup(g){return !!(g&&me&&!isGuestMode&&g.owner===me.user&&!isCallCode(g.code))}
var deletingGrpId=null;
async function deleteGroupForAll(gid){
  var g=myGroups.find(function(x){return sameId(x.id,gid)});
  if(!canDeleteGroup(g)||deletingGrpId!=null)return;
  if(!(await uiConfirm('هل تحذف "'+g.name+'" للجميع؟','ستُحذف المجموعة وكل رسائلها عند جميع الأعضاء، ولا يمكن استرجاعها.','احذفها للجميع',true,'trash')))return;
  deletingGrpId=g.id;
  var ok=false;
  try{
    /* the server refuses quietly, so make sure we still manage it before touching the messages */
    var cur=await db.from('groups').select('owner').eq('id',g.id).maybeSingle();
    if(!cur.error&&cur.data&&cur.data.owner===me.user){
      var dm=await db.from('messages').delete().eq('chat_id','group_'+g.id);
      if(!dm.error){
        var dg=await db.from('groups').delete().eq('id',g.id).select('id');
        ok=!dg.error&&!!(dg.data&&dg.data.length);
      }
    }
  }catch(e){}
  if(ok){
    hideModal('grpMembersModal');
    if(inRoomCall&&sameId(activeCallRoomId,g.id))leaveRoomCall(true);
    announceGroupClosed(g);
    myGroups=myGroups.filter(function(x){return !sameId(x.id,g.id)});
    if(sameId(activeGrpId,g.id))await closeChat();
  }
  deletingGrpId=null;
  await loadGroups();refreshAllViews();
  if(ok)toast('حُذفت المجموعة','ok');else toast('تعذر حذف المجموعة، حاول مرة أخرى.','err');
}
/* Tell someone who owns the group now because the one before left it, or whom its owner made a manager (also if it happened while the app was closed) */
function noteNewManager(){
  if(!me||isGuestMode)return;
  var key='grp_owners_'+me.user,old={},now={};
  try{old=JSON.parse(lsGet(key)||'{}')||{}}catch(e){}
  myGroups.forEach(function(g){
    if(isCallCode(g.code))return;
    var was=old[g.id]||'',own=g.owner===me.user,adm=!own&&grpAdmin(g,me.user);
    now[g.id]=(adm?'+':'')+g.owner;
    if(was&&was!==me.user&&(own||adm&&was[0]!=='+'))
      toast((own?'أصبحت مالك مجموعة "':'أصبحت مديرًا في مجموعة "')+g.name+'"','ok',{ms:9000,action:'الأعضاء',onAction:function(){openGrpMembersModal(g.id)}});
  });
  lsSet(key,JSON.stringify(now));
}
async function leaveGroup(){
  var gid=$('btnLeaveOrDelGrp').dataset.gid||activeGrpId;
  var g=myGroups.find(function(x){return sameId(x.id,gid)});if(!g)return;
  if(g.is_temp&&g.owner===me.user&&g.delete_on_leave){
    if(!(await uiConfirm('هل تخرج وتحذف المجموعة؟','ستُحذف المجموعة المؤقتة وكل رسائلها نهائيًا.','احذفها',true,'trash')))return;
    hideModal('grpMembersModal');
    await purgeExpiredGroup(g.id);
    if(sameId(activeGrpId,g.id))await closeChat();
    await loadGroups();refreshAllViews();
    toast('حُذفت المجموعة','ok');return;
  }
  if(canDeleteGroup(g)){
    var rest=(g.members||[]).filter(function(u){return u!==me.user&&!isGuestName(u)}),next=rest.filter(function(u){return grpAdmin(g,u)})[0]||rest[0];     // as the server does
    if(!next)return deleteGroupForAll(g.id);
    var ans=await uiDialog({icon:'logout',title:'هل تخرج من "'+g.name+'"؟',
      text:'إذا خرجت فقط، يصبح '+(namesByUser[next]||next)+' مالك المجموعة. وإذا حذفتها، تُحذف هي ورسائلها عند الجميع.',
      okText:'اخرج فقط',altText:'احذفها للجميع',cancelText:'لا، رجوع'});
    if(ans==='alt')return deleteGroupForAll(g.id);
    if(!ans)return;
  }else if(!(await uiConfirm('هل تخرج من "'+g.name+'"؟','لن تصلك رسائلها بعد ذلك.','اخرج',true,'logout')))return;
  hideModal('grpMembersModal');
  if(inRoomCall&&sameId(activeCallRoomId,g.id))leaveRoomCall(true);
  var lr=await db.rpc('leave_group',{p_gid:String(g.id)});
  if(lr.error){toast('تعذر إخراجك، حاول مرة أخرى.','err');return}
  if(sameId(activeGrpId,g.id))await closeChat();
  await loadGroups();refreshAllViews();
  toast('خرجت من المجموعة','ok');
}
/* tell anyone waiting on the group's link that it is over */
function announceGroupClosed(g){
  if(!g||!g.code)return;
  if(tempRoomChannels[g.code]){
    tempRoomChannels[g.code].send({type:'broadcast',event:'room_closed',payload:{groupId:g.id}});
  }else{
    var tmpCh=db.channel('temp_room_'+g.code,{config:{broadcast:{self:false}}});
    tmpCh.subscribe(function(st){
      if(st==='SUBSCRIBED'){
        tmpCh.send({type:'broadcast',event:'room_closed',payload:{groupId:g.id}});
        setTimeout(function(){db.removeChannel(tmpCh)},600);
      }
    });
  }
}
async function purgeExpiredGroup(gid){
  if(!gid)return;
  try{
    announceGroupClosed(myGroups.find(function(x){return sameId(x.id,gid)}));
    await db.from('messages').delete().eq('chat_id','group_'+gid);
    await db.from('groups').delete().eq('id',gid);
    myGroups=myGroups.filter(function(x){return !sameId(x.id,gid)});
  }catch(e){}
}
window.addEventListener('pagehide',function(){
  if(isGuestMode||!me||!activeIsGroup||!activeGrpId)return;
  var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
  if(g&&g.is_temp&&g.owner===me.user&&g.delete_on_leave){
    var hdrs={'apikey':SKEY,'Authorization':'Bearer '+(currentAccessToken||SKEY)};
    try{
      fetch(SURL+'/rest/v1/messages?chat_id=eq.group_'+g.id,{method:'DELETE',headers:hdrs,keepalive:true});
      fetch(SURL+'/rest/v1/groups?id=eq.'+g.id,{method:'DELETE',headers:hdrs,keepalive:true});
    }catch(e){}
  }
});
async function deleteTempGroupNow(gid){
  if(!gid)return;
  if(!(await uiConfirm('تنهي المجموعة الآن؟','ستُحذف المجموعة المؤقتة وكل رسائلها عند الجميع.','أنهها واحذفها',true,'trash')))return;
  await purgeExpiredGroup(gid);
  if(sameId(activeGrpId,gid))await closeChat();
  await loadGroups();refreshAllViews();
  toast('حُذفت المجموعة','ok');
}
async function endAndDeleteRoomNow(){
  if(!activeGrpId)return;
  if(!(await uiConfirm('تنهي المكالمة للكل؟','سيخرج الجميع وسيتوقف الرابط عن العمل.','أنهها',true,'hangup')))return;
  var gid=activeGrpId;
  leaveRoomCall(true);
  await purgeExpiredGroup(gid);
  activeGrpId=null;
  await closeChat();
  await loadGroups();refreshAllViews();
  toast('انتهت المكالمة','ok');
}
function formatRemainingTime(expIso){
  if(!expIso)return '';
  var diff=new Date(expIso).getTime()-Date.now();
  if(diff<=0)return 'منتهية';
  var sec=Math.floor(diff/1000),days=Math.floor(sec/86400);
  if(days>=1)return 'باقي '+arDigits(days)+' يوم';
  var hrs=Math.floor(sec/3600),mins=Math.floor((sec%3600)/60),remSec=sec%60;
  if(hrs>=1)return 'باقي '+arDigits(hrs)+' س و'+arDigits(mins)+' د';
  return 'باقي '+arDigits(mins)+' د و'+arDigits(remSec)+' ث';
}
function startTempGroupsMonitor(){
  if(tempExpiryTimer)clearInterval(tempExpiryTimer);
  tempExpiryTimer=setInterval(async function(){
    var now=Date.now();
    for(var i=0;i<myGroups.length;i++){
      var g=myGroups[i];
      if(g.is_temp&&g.expires_at&&new Date(g.expires_at).getTime()<=now){
        await purgeExpiredGroup(g.id);
        if(sameId(activeGrpId,g.id))handleTempGroupClosedForAll();
        else if(!isGuestMode){await loadGroups();refreshAllViews()}
      }
    }
    if(activeIsGroup&&activeGrpId){
      var cg=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
      if(cg&&cg.is_temp&&cg.expires_at&&!isCallCode(cg.code))$('tempCountdownTxt').textContent='⏳ مجموعة مؤقتة ('+formatRemainingTime(cg.expires_at)+')';
    }
  },1000);
}
async function cleanupLeftCallRoomIfAny(){
  if(isGuestMode||!me||!activeIsGroup||!activeGrpId)return;
  var prevG=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
  if(prevG&&prevG.is_temp&&!isCallCode(prevG.code)&&prevG.owner===me.user&&prevG.delete_on_leave){
    await purgeExpiredGroup(prevG.id);
    refreshAllViews();
  }
}

/* ---------- Join links for people who already have an account ---------- */
async function handleJoinLinkAsMember(code){
  /* Clear any leftover guest session for this link so account & guest never overlap */
  lsDel('gst_sess_'+code);
  var r;
  try{r=await db.rpc('group_by_code',{p_code:code})}catch(e){r={error:e}}
  if(r.error){toast('تعذر فتح الرابط. تأكد من الإنترنت.','err');return}
  var g=(r.data&&r.data[0])||null;
  if(!g||(g.expires_at&&new Date(g.expires_at).getTime()<=Date.now())){
    uiAlert(isCallCode(code)?'انتهت المكالمة':'الرابط منتهي',isCallCode(code)?'صاحب المكالمة أنهاها.':'حُذفت المجموعة أو انتهى وقتها.','timer');return;
  }
  if(isCallCode(code)){
    if((g.members||[]).indexOf(me.user)<0){
      var up=await db.rpc('join_group_by_code',{p_code:code});
      if(up.error||!up.data||!up.data.length){toast('تعذر إدخالك إلى المكالمة، حاول مرة أخرى.','err');return}
      g.members=(g.members||[]).concat([me.user]);
    }
    if(!myGroups.some(function(x){return sameId(x.id,g.id)}))myGroups.push(g);
    loadGroups().then(function(){return loadNames()}).then(refreshAllViews);
    openGroup(g.id);
    return;
  }
  if((g.members||[]).indexOf(me.user)>=0){await loadGroups();refreshAllViews();openGroup(g.id);return}
  memberKnockFlow(g);
}
function memberKnockFlow(g){
  if(typeof window.groupDoorAskMember==='function'){window.groupDoorAskMember(g);return}
  memberKnocking=true;
  $('gwSpinner').classList.remove('hidden');
  $('gwTitle').textContent='نطلب لك الدخول…';
  $('gwSub').textContent='بانتظار موافقة صاحب مجموعة "'+g.name+'".';
  $('gwBtn').textContent='إلغاء';$('gwBtn').classList.remove('hidden');
  $('guestWaitScreen').classList.add('on');
  var myKnockId='usr_'+me.user;
  if(guestKnockCh){db.removeChannel(guestKnockCh);guestKnockCh=null}
  guestKnockCh=db.channel('temp_room_'+g.code,{config:{broadcast:{self:false}}});
  guestKnockCh
    .on('broadcast',{event:'knock_reply'},async function(p){
      var d=p.payload||{};
      if(d.guestId!==myKnockId||!memberKnocking)return;
      stopMemberKnock();
      if(d.approved){
        toast('وافق صاحب المجموعة ✓','ok');
        await loadGroups();await loadNames();refreshAllViews();openGroup(g.id);
      }else uiAlert('لم يُقبل طلبك','لم يسمح صاحب المجموعة بالدخول الآن.','info');
    })
    .on('broadcast',{event:'room_closed'},function(){if(memberKnocking){stopMemberKnock();uiAlert('المجموعة انتهت','صاحب المجموعة أنهاها.','timer')}})
    .subscribe(function(st){
      if(st==='SUBSCRIBED'){
        var sendKnock=function(){
          if(!memberKnocking||!guestKnockCh){if(guestKnockTimer){clearInterval(guestKnockTimer);guestKnockTimer=null}return}
          guestKnockCh.send({type:'broadcast',event:'knock',payload:{guestId:myKnockId,groupId:g.id,groupCode:g.code,memberUser:me.user,memberName:me.name||me.user}});
        };
        sendKnock();guestKnockTimer=setInterval(sendKnock,3500);
      }
    });
  clearTimeout(guestWaitSlowTimer);
  guestWaitSlowTimer=setTimeout(function(){
    if(memberKnocking)$('gwSub').textContent='ربما لم يفتح صاحب المجموعة التطبيق الآن. ابقَ هنا، وعندما يفتحه سيصله طلبك.';
  },20000);
}
function stopMemberKnock(){
  if(typeof window.groupDoorStopAsk==='function'){window.groupDoorStopAsk();return}
  memberKnocking=false;
  if(guestKnockTimer){clearInterval(guestKnockTimer);guestKnockTimer=null}
  clearTimeout(guestWaitSlowTimer);
  if(guestKnockCh){db.removeChannel(guestKnockCh);guestKnockCh=null}
  $('guestWaitScreen').classList.remove('on');
  $('gwBtn').classList.add('hidden');
}
function showGuestSignupBtn(){var b=$('gwBtn');b.textContent='أنشئ حسابًا في Our chat';b.classList.remove('hidden')}
function onGuestWaitBtn(){
  if(memberKnocking){stopMemberKnock();return}
  location.href=location.pathname;
}
/* Opened a link without being signed in, and has an account: sign in, and then the same link opens (boot, in core.js).
   A call that is left takes its step out of the browser's history first (dropLayer), and that would call off the way to the new page. */
function guestSignIn(){
  if(inRoomCall)leaveRoomCall(true);
  (function go(){if(dropTimer||onTheWayBack)setTimeout(go,50);else location.href=location.pathname+'?join='+encodeURIComponent(guestGrpCode)+'&in=1'})();
}

/* =========================================================
   Guests (people without an account, from a link)
   ========================================================= */
async function startGuestJoinFlow(gCode){
  isGuestMode=true;guestGrpCode=gCode;guestEntered=false;
  document.documentElement.classList.add('guest-mode');
  var isCallLink=isCallCode(gCode);
  $('gwTitle').textContent=isCallLink?'جاري دخول المكالمة…':'جاري الاتصال بالمجموعة…';
  $('gwSub').textContent=isCallLink?'لحظة وحدة.':'بانتظار موافقة صاحب المجموعة على دخولك.';
  var gSess=null;
  try{gSess=(await db.auth.getSession()).data.session}catch(e){gSess=null}
  if(!gSess){try{var an=await db.auth.signInAnonymously();gSess=an&&an.data&&an.data.session}catch(e){gSess=null}}
  if(!gSess){
    $('gwSpinner').classList.add('hidden');
    $('gwTitle').textContent='تعذر الاتصال';
    $('gwSub').textContent='تأكد أن الإنترنت يعمل وحدّث الصفحة.';
    return;
  }
  currentAccessToken=gSess.access_token;
  guestAuthId=gSess.user.id;
  guestSessionId='gst_'+String(guestAuthId).replace(/-/g,'').slice(0,12);
  var r;
  try{r=await db.rpc('group_by_code',{p_code:gCode})}catch(e){r={error:e}}
  if(r.error){
    $('gwSpinner').classList.add('hidden');
    $('gwTitle').textContent='تعذر الاتصال';
    $('gwSub').textContent='تأكد أن الإنترنت يعمل وحدّث الصفحة.';
    return;
  }
  var g=(r.data&&r.data[0])||null;
  if(!g){
    $('gwSpinner').classList.add('hidden');
    $('gwTitle').textContent=isCallLink?'انتهت هذه المكالمة':'حُذفت المجموعة أو انتهى وقتها';
    $('gwSub').textContent=isCallLink?'صاحب المكالمة أنهاها.':'لا تستطيع الدخول لأن صاحب المجموعة أنهاها.';
    showGuestSignupBtn();
    return;
  }
  guestGrpObj=g;
  var jr=null;
  try{jr=await db.rpc('join_group_by_code',{p_code:gCode})}catch(e){jr=null}
  var joinedName=jr&&!jr.error&&jr.data&&jr.data[0]&&jr.data[0].name;
  if(joinedName){
    var fresh=await refetchGroupAsGuest(g.id);if(fresh)g=fresh;
    guestAssignedName=joinedName;
    lsSet('gst_sess_'+gCode,JSON.stringify({id:guestSessionId,name:joinedName}));
    enterAsGuest(g,joinedName);
    if(isCallLink)toast('دخلت المكالمة كضيف ('+joinedName+'). إذا كان لديك حساب سجّل دخولك لكي يظهر اسمك.', '', {
      icon:'login', action:'دخول بحسابي', ms:6500,
      onAction:guestSignIn
    });
    return;
  }
  if(isCallLink){
    $('gwSpinner').classList.add('hidden');
    $('gwTitle').textContent='تعذر إدخالك إلى المكالمة';
    $('gwSub').textContent='حدّث الصفحة وحاول مرة أخرى.';
    return;
  }
  if(typeof window.groupDoorAskGuest==='function'){window.groupDoorAskGuest(g);return}
  guestKnockCh=db.channel('temp_room_'+g.code,{config:{broadcast:{self:false}}});
  guestKnockCh
    .on('broadcast',{event:'knock_reply'},function(p){
      var d=p.payload||{};
      if(d.guestId!==guestSessionId||guestEntered)return;
      if(guestKnockTimer){clearInterval(guestKnockTimer);guestKnockTimer=null}
      clearTimeout(guestWaitSlowTimer);
      if(d.approved){
        guestEntered=true;
        guestAssignedName=d.guestName||'Guest 1';
        lsSet('gst_sess_'+gCode,JSON.stringify({id:guestSessionId,name:guestAssignedName}));
        refetchGroupAsGuest(g.id).then(function(fresh){enterAsGuest(fresh||g,guestAssignedName)});
      }else{
        guestEntered=true;
        $('gwSpinner').classList.add('hidden');
        $('gwTitle').textContent='لم يُقبل طلب الدخول';
        $('gwSub').textContent='لم يسمح صاحب المجموعة بالدخول الآن.';
        showGuestSignupBtn();
      }
    })
    .on('broadcast',{event:'room_closed'},function(){handleTempGroupClosedForAll()})
    .subscribe(function(status){
      if(status==='SUBSCRIBED'){
        var sendKnock=function(){
          if(guestEntered){if(guestKnockTimer){clearInterval(guestKnockTimer);guestKnockTimer=null}return}
          guestKnockCh.send({type:'broadcast',event:'knock',payload:{guestId:guestSessionId,authId:guestAuthId,groupId:g.id,groupCode:g.code}});
        };
        sendKnock();guestKnockTimer=setInterval(sendKnock,3500);
      }
    });
  guestWaitSlowTimer=setTimeout(function(){
    if(!guestEntered)$('gwSub').textContent='ربما لم يفتح صاحب المجموعة التطبيق الآن. ابقَ في هذه الصفحة، وعندما يفتحه سيصله طلبك.';
  },20000);
}
async function refetchGroupAsGuest(gid){
  try{var fr=await db.from('groups').select('*').eq('id',gid).maybeSingle();return fr.data||null}catch(e){return null}
}
function enterAsGuest(g,gName){
  guestEntered=true;
  if(guestKnockTimer){clearInterval(guestKnockTimer);guestKnockTimer=null}
  clearTimeout(guestWaitSlowTimer);
  $('guestWaitScreen').classList.remove('on');
  document.documentElement.classList.remove('is-join');
  hideSplash();
  $('auth').style.display='none';
  $('app').classList.add('on');
  $('mainNav').classList.add('hidden');
  $('topBarActions').classList.add('hidden');
  $('tgSidebar').classList.add('hidden');
  me={user:gName,name:gName,code:'GUEST-'+guestSessionId.toUpperCase()};
  myGroups=[g];
  var cDel=db.channel('guest_grp_watch_'+g.id)
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'groups',filter:'id=eq.'+g.id},function(){handleTempGroupClosedForAll()})
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'groups',filter:'id=eq.'+g.id},function(p){
      if(p.new){myGroups=[p.new];(p.new.members||[]).forEach(function(mu){if(!namesByUser[mu])namesByUser[mu]=mu});updateActiveChatStatus();groupChanged()}
    }).subscribe();
  subs=[cDel];
  (g.members||[]).forEach(function(mu){namesByUser[mu]=mu});
  db.from('accounts').select(ACC_COLS).in('user',(g.members||[]).filter(function(mu){return !isGuestName(mu)})).then(function(res){
    (res.data||[]).forEach(rememberAccount);updateActiveChatStatus();
  },function(){});
  openGroup(g.id);
  toast('أهلاً! دخلت باسم '+(guestSays(gName,g)||gName),'ok');
}
function handleTempGroupClosedForAll(){
  var wasCall=isCallCode(guestGrpCode)||!!(activeGrpId&&myGroups.some(function(g){return sameId(g.id,activeGrpId)&&isCallCode(g.code)}));
  var wasPerm=!wasCall&&myGroups.some(function(g){return sameId(g.id,activeGrpId)&&!g.is_temp});
  if(inRoomCall)leaveRoomCall(true);
  if(msgSub){db.removeChannel(msgSub);msgSub=null}
  if(guestKnockCh){db.removeChannel(guestKnockCh);guestKnockCh=null}
  if(isGuestMode){
    if(globalMsgSub){db.removeChannel(globalMsgSub);globalMsgSub=null}
    if(tempExpiryTimer){clearInterval(tempExpiryTimer);tempExpiryTimer=null}
    $('app').classList.remove('on');
    $('gwSpinner').classList.add('hidden');
    $('gwTitle').textContent=wasCall?'انتهت المكالمة':wasPerm?'حُذفت المجموعة':'انتهت المجموعة المؤقتة';
    $('gwSub').textContent=wasCall?'صاحب المكالمة أنهاها.':wasPerm?'حذفها مالك المجموعة، وحُذفت رسائلها عند الجميع.':'أنهاها صاحب المجموعة أو انتهى وقتها، وحُذفت الدردشة بالكامل.';
    showGuestSignupBtn();
    $('guestWaitScreen').classList.add('on');
  }else{
    closeChat();
    loadGroups().then(refreshAllViews);
    uiAlert(wasCall?'انتهت المكالمة':wasPerm?'حُذفت المجموعة':'انتهت المجموعة المؤقتة',wasCall?'صاحب المكالمة أنهاها.':wasPerm?'حذفها مالك المجموعة، وحُذفت رسائلها عند الجميع.':'انتهى وقتها أو أنهاها صاحبها، وحُذفت رسائلها بالكامل.','timer');
  }
}

/* ---------- Host side: approving people who knock ---------- */
function setupTempRoomsListeners(){
  if(isGuestMode||!me)return;
  var activeCodes={};
  myGroups.forEach(function(g){
    if(((typeof grpCan==='function'&&grpCan(g,me.user).manage)||g.owner===me.user)&&g.code){
      activeCodes[g.code]=g;
      if(!tempRoomChannels[g.code]){
        var ch=db.channel('temp_room_'+g.code,{config:{broadcast:{self:false}}});
        ch.on('broadcast',{event:'knock'},function(p){handleIncomingGuestKnock(p.payload)}).subscribe();
        tempRoomChannels[g.code]=ch;
      }
    }
  });
  Object.keys(tempRoomChannels).forEach(function(c){if(!activeCodes[c]){db.removeChannel(tempRoomChannels[c]);delete tempRoomChannels[c]}});
}
function handleIncomingGuestKnock(data){
  if(!data||!data.groupCode||!data.guestId||!me)return;
  var g=myGroups.find(function(x){return x.code===data.groupCode});
  if(!g)return;
  if(data.v===2){if(typeof window.groupDoorOnKnock==='function')window.groupDoorOnKnock(g.id,data.guestId);return}
  if(g.owner!==me.user)return;
  var key=data.groupCode+'_'+data.guestId,ch=tempRoomChannels[data.groupCode];
  if(approvedGuestsMap[key]){
    if(ch)ch.send({type:'broadcast',event:'knock_reply',payload:{guestId:data.guestId,approved:true,guestName:approvedGuestsMap[key]}});
    return;
  }
  if(rejectedGuestsMap[key]){
    if(ch)ch.send({type:'broadcast',event:'knock_reply',payload:{guestId:data.guestId,approved:false}});
    return;
  }
  if(pendingGuestKnock&&pendingGuestKnock.guestId===data.guestId)return;
  if(pendingGuestKnock&&$('guestKnockModal').classList.contains('on'))return;
  var isMember=!!data.memberUser;
  var nextNum=(g.guest_counter||0)+1;
  var label=isMember?(data.memberName||data.memberUser):('Guest '+nextNum);
  pendingGuestKnock={guestId:data.guestId,authId:data.authId||'',groupId:g.id,groupCode:g.code,groupName:g.name,guestNum:isMember?null:nextNum,guestName:label,memberUser:isMember?data.memberUser:null};
  $('gk-title').textContent=label+' يريد الدخول';
  $('gk-desc').textContent=isMember?(label+' من مستخدمي Our chat فتح رابط مجموعة "'+g.name+'". هل تسمح له بالدخول؟'):('ضيف بدون حساب فتح رابط مجموعة "'+g.name+'". هل تسمح له بالدخول؟');
  showModal('guestKnockModal');
  if(!(typeof groupMuted==='function'&&groupMuted(g.id)))startRingtone(true);
}
modalHooks.guestKnockModal=function(){stopRingtone();if(pendingGuestKnock)rejectGuestKnock(true)};
async function approveGuestKnock(){
  stopRingtone();
  var req=pendingGuestKnock;pendingGuestKnock=null;
  hideModal('guestKnockModal');
  if(!req)return;
  var key=req.groupCode+'_'+req.guestId;
  var memberName=req.memberUser||req.guestName;
  var g=myGroups.find(function(x){return sameId(x.id,req.groupId)});
  if(g&&req.memberUser){
    var mem=g.members||[];
    var updatedMembers=mem.indexOf(memberName)>=0?mem:mem.concat([memberName]);
    var ur=await db.from('groups').update({members:updatedMembers}).eq('id',g.id);
    if(ur.error){toast('تعذر إدخاله، حاول مرة أخرى.','err');return}
    g.members=updatedMembers;
  }else if(g){
    if(!req.authId){toast('الضيف يستخدم نسخة قديمة. اطلب منه تحديث الصفحة وطلب الدخول مرة أخرى.','err');return}
    var ar=await db.rpc('approve_group_guest',{p_gid:String(g.id),p_auth:req.authId});
    if(ar.error||!ar.data){toast('تعذر إدخاله، حاول مرة أخرى.','err');return}
    memberName=ar.data;
  }
  approvedGuestsMap[key]=memberName;
  var ch=tempRoomChannels[req.groupCode];
  if(ch)ch.send({type:'broadcast',event:'knock_reply',payload:{guestId:req.guestId,approved:true,guestName:memberName}});
  toast('دخل '+memberName+' ✓','ok');
  await loadGroups();await loadNames();
  refreshAllViews();updateActiveChatStatus();
}
function rejectGuestKnock(fromHook){
  stopRingtone();
  var req=pendingGuestKnock;pendingGuestKnock=null;
  if(!fromHook)hideModal('guestKnockModal');
  if(!req)return;
  rejectedGuestsMap[req.groupCode+'_'+req.guestId]=true;
  var ch=tempRoomChannels[req.groupCode];
  if(ch)ch.send({type:'broadcast',event:'knock_reply',payload:{guestId:req.guestId,approved:false}});
}
