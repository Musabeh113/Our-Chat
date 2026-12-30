/* Our chat — صديق ثالث في المحادثة (js/threeway.js)

   In a chat between two, or a call between two, a friend can be brought in. The two and the friend then have a temporary group of their own,
   for a day, with what a group has: its call, the board and the tools. In a call, both phones move to the group's call by themselves
   (a message 'to_group'), and the friend's phone rings. A phone with an older version does not know that message: it is asked to the group's
   call a little later, as any member is.

   Nothing new on the server: it is a temporary group like the ones made by hand (groups.js), and its owner is whoever brought the friend in. */
(function(){
var W=window,busy=false;

function peer(){return (W.inCall&&W.callAccepted&&W.activeCallPeerCode)||(!W.activeIsGroup&&W.activeFCode)||null}
function shortName(n){n=String(n||'').trim();return n.length>14?n.slice(0,13)+'…':n}

W.canAddToChat=function(){
  var p=peer();return !!(p&&W.me&&!W.isGuestMode&&!W.inRoomCall&&(W.myFriends||[]).some(function(c){return c!==p&&W.userByCode[c]}));
};
W.openAddToChat=async function(){
  var p=peer();if(!p||!me||isGuestMode||busy)return;
  if(inRoomCall){toast('أنت في مكالمة جماعية الآن.','err');return}
  var list=(myFriends||[]).filter(function(c){return c!==p&&userByCode[c]});
  if(!list.length){toast('ليس لديك صديق آخر تضيفه. أضف أصحابك أولًا من جهات الاتصال.','err');return}
  var html='<div class="tw-note">تصبح المحادثة مجموعة مؤقتة ليوم واحد، فيها السبورة وأدوات المكالمة الجماعية.</div><div class="tw-list">'
    +list.map(function(c){
      var nm=namesByCode[c]||'صديق';
      return '<button type="button" class="tw-row" data-c="'+esc(c)+'"><img src="'+esc(getAvatar(c))+'" alt=""'+fallbackAvatarAttr(nm,c,false)+'><span class="noi18n" dir="auto">'+esc(nm)+'</span></button>';
    }).join('')+'</div>';
  var pick=null,body=$('dlgBody');
  function onTap(e){var b=e.target.closest&&e.target.closest('.tw-row');if(!b)return;pick=b.dataset.c;dlgAnswer(true)}
  var wait=uiDialog({icon:'personAdd',title:'أضف صديقًا إلى المحادثة',html:html,okText:'رجوع',cancelText:false});
  body.addEventListener('click',onTap);
  await wait;body.removeEventListener('click',onTap);
  if(pick)bringIn(p,pick);
};

async function bringIn(peerCode,friendCode){
  var peerU=userByCode[peerCode],friendU=userByCode[friendCode];if(!peerU||!friendU||busy)return;
  if(needsNet())return;
  busy=true;var stop=toast('نجهّز المجموعة…','',{icon:'people',ms:15000});
  try{
    /* My name last: I do not need to read it. All three see this name, each in their own language, so the comma is that of the names */
    var names=[namesByCode[peerCode]||peerU,namesByCode[friendCode]||friendU,me.name||me.user].map(shortName);
    var name=names.join(names.every(function(n){return /[\u0600-\u06FF]/.test(n)})?'، ':', ');
    var ins=await db.from('groups').insert({
      name:name,code:gc(),owner:me.user,members:[me.user],is_temp:true,
      expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),delete_on_leave:false,guest_counter:0
    }).select().single();
    if(ins.error||!ins.data)throw ins.error||new Error('no group');
    var g=ins.data,up=await db.from('groups').update({members:[me.user,peerU,friendU]}).eq('id',g.id);
    if(up.error)throw up.error;
    var inCallNow=!!(inCall&&callAccepted&&activeCallPeerCode===peerCode);
    if(inCallNow){
      sendSigTo(peerCode,{type:'to_group',groupId:g.id,groupName:name,addName:namesByCode[friendCode]||friendU});
      W._callMoving=true;try{endCall()}finally{W._callMoving=false}
    }
    stop();stop=null;
    await loadGroups();refreshAllViews();
    openGroup(g.id);
    if(inCallNow){
      await joinRoomCall(true);
      sendOneOffSig(friendCode,{type:'group_call',groupId:g.id,groupName:name});
      ringPhones([friendCode],'gcall',{group_id:String(g.id),group_name:name});
      /* a phone that did not move by itself (an older version) is asked as any member is */
      setTimeout(function(){
        if(inRoomCall&&sameId(activeCallRoomId,g.id)&&!roomUsersHere()[peerU])sendOneOffSig(peerCode,{type:'group_call',groupId:g.id,groupName:name});
      },10000);
      toast('صارت المكالمة جماعية. نرنّ على '+(namesByCode[friendCode]||''),'ok',{icon:'people'});
    }else{
      [peerCode,friendCode].forEach(function(c){sendOneOffSig(c,{type:'group_invite',groupId:g.id,groupName:name})});
      ringPhones([peerCode,friendCode],'ginv',{group_id:String(g.id),group_name:name});
      toast('صارت المحادثة مجموعة مؤقتة ليوم واحد ✓','ok',{icon:'people'});
    }
  }catch(e){
    toast('تعذّر إنشاء المجموعة. تأكد من الإنترنت وحاول مرة أخرى.','err');
  }finally{if(stop)stop();busy=false}
}

/* The other phone of the call: whoever I was talking to brought a friend in. Off to the group's call. */
W.onToGroup=async function(d){
  if(!inCall||!callAccepted||activeCallPeerCode!==d.fromCode)return;
  W._callMoving=true;try{endCall(true)}finally{W._callMoving=false}
  await loadGroups();refreshAllViews();
  var g=myGroups.find(function(x){return sameId(x.id,d.groupId)});
  if(!g){toast('انتهت المكالمة.','err');return}
  if(inCall||inRoomCall)return;
  openGroup(g.id);
  await joinRoomCall(true);
  toast((namesByCode[d.fromCode]||d.fromName||'')+' أضاف '+(d.addName||'صديقًا')+'. صارت المكالمة جماعية','ok',{icon:'people'});
};
W.syncCallAdd=function(){var b=$('callAddBtn');if(b)b.classList.toggle('hidden',!W.canAddToChat())};
})();
