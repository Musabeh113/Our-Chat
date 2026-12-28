/* Who may do what in a group.

   The server decides (supabase/migrations/20261227130000_group_managers.sql). This reads the same row of the group and gives the
   same answer, so that the screen and the call do not offer what would be refused. A change to a rule goes to both.

     admins    who manages beside the owner
     rules     {type: friends|class|lecture|meeting, join: members|ask|closed, write: all|admins, speak: all|stage, tools: all|admins}
     speakers  who has the floor while speak = stage
     tools_ok  who may react, share the map and draw while tools = admins (supabase/migrations/20261228190000_group_tools.sql)
     muted     {a member: until when, or null until it is lifted}

   A person is the name that is in g.members: a user name, or "Guest 3". A group without rules is as it always was. */
function grpRules(g){var r=(g&&g.rules)||{};return{type:r.type||'friends',join:r.join||'members',write:r.write||'all',speak:r.speak||'all',tools:r.tools||'all'}}
function grpIn(list,n){return Array.isArray(list)&&list.indexOf(n)>=0}
function grpAdmin(g,n){return !!(g&&n&&(g.owner===n||(grpIn(g.admins,n)&&grpIn(g.members,n))))}
/* 0: not silenced. Otherwise until when, and Infinity until somebody lifts it */
function grpSilentUntil(g,n){
  if(!g||!n||!g.muted||!Object.prototype.hasOwnProperty.call(g.muted,n)||grpAdmin(g,n))return 0;
  if(g.muted[n]===null)return Infinity;
  var t=Date.parse(g.muted[n]);return t>Date.now()?t:0;
}
function grpCan(g,n){
  var r=grpRules(g),adm=grpAdmin(g,n),till=grpSilentUntil(g,n);
  return{
    own:!!(g&&n&&g.owner===n),                                     // makes managers, deletes the group
    manage:adm,                                                    // rules, the door, silencing, the floor
    silent:till,
    write:adm||(!till&&r.write!=='admins'),
    speak:adm||(!till&&(r.speak!=='stage'||grpIn(g&&g.speakers,n))),
    add:adm||r.join==='members',                                   // brings friends in
    ring:adm||(!till&&r.write!=='admins'&&r.speak!=='stage')       // starts a call that rings everybody
  };
}
/* The tools of a call. The timer, a question for all and opening the board are the managers'. Reacting, the map and drawing are everybody's,
   or, while tools = admins, the managers' and of those whom they let (tools_ok). */
function grpLead(g,n){return !g||grpAdmin(g,n)}
function grpTools(g,n){return !g||grpAdmin(g,n)||(!grpSilentUntil(g,n)&&(grpRules(g).tools!=='admins'||grpIn(g.tools_ok,n)))}
/* What I may do to somebody else here. Nobody silences or takes out the owner, and a manager not another manager. */
function grpMay(g,mine,n){
  var other=!!(g&&n&&n!==mine&&n!==g.owner),own=!!(g&&mine&&g.owner===mine);
  return{silence:other&&grpAdmin(g,mine)&&!grpAdmin(g,n),remove:other&&(own||(grpAdmin(g,mine)&&!grpAdmin(g,n))),promote:other&&own&&!/^Guest \d+$/.test(n)};
}
/* A line above or under the messages comes or goes: whoever reads the newest message still sees it */
function keepAtEnd(change){var end=fromEnd()<4;change();if(end)scrollSelf($('msgsScroll').scrollHeight)}
/* In the group that is open now */
function grpOpen(){return activeIsGroup&&me&&myGroups.find(function(x){return sameId(x.id,activeGrpId)&&!isCallCode(x.code)})||null}
function mayWriteHere(){var g=grpOpen();return !g||grpCan(g,me.user).write}
function mayDeleteOf(n){var g=grpOpen();return !!g&&grpAdmin(g,me.user)&&!grpAdmin(g,n)}      // a message of theirs: the owner may delete any (isOwner)

/* Why the server refused, in words */
var GRP_WHY={
  muted:'أسكتك مدير المجموعة الآن.',admins_only:'المدراء فقط يكتبون الآن.',join_closed:'المدراء فقط يضيفون الأعضاء هنا.',
  not_allowed:'هذا للمدراء فقط.',is_admin:'لا يمكن هذا مع مدير.',bad_member:'لم يعد في المجموعة.',not_found:'انتهت هذه المجموعة.',
  too_many:'وصل العدد إلى حده.',too_many_here:'في المكالمة أكثر من ١٦ شخصًا. أعطِ الكلمة لمن يريد أن يتكلم.',full:'المكالمة ممتلئة الآن. حاول بعد قليل.'
};
function grpWhy(e){return GRP_WHY[(e&&e.message)||e]||'حدث خطأ بسيط. تأكد من الإنترنت وحاول مرة أخرى.'}
/* Asks the server for a change, puts the answer in the group's row on this phone, and draws again:
     await grpDo(g.id,'group_mute',{p_user:'ali',p_minutes:10},btn)
   Gives what the server answered, or undefined after saying why not. The other phones hear of the change by themselves. */
var GRP_COL={group_admin:'admins',group_rules:'rules',group_speaker:'speakers',group_mute:'muted',group_remove:'members',group_tools:'tools_ok'};
async function grpDo(gid,name,args,btn){
  var r;setBusy(btn,true,'');
  try{r=await db.rpc(name,Object.assign({p_gid:String(gid)},args))}catch(e){r={error:e}}
  setBusy(btn,false);
  if(r.error){
    toast(grpWhy(r.error),'err');
    if(/^(not_allowed|not_found|bad_member|is_admin)$/.test(r.error.message))loadGroups().then(refreshAllViews);     // what this phone knew is old
    return undefined;
  }
  var g=myGroups.find(function(x){return sameId(x.id,gid)});
  if(g&&GRP_COL[name])g[GRP_COL[name]]=r.data;
  refreshAllViews();updateActiveChatStatus();groupChanged();
  return r.data===null?true:r.data;
}
/* Another chat was opened, a group's row changed, or I came into its call or left it. The call goes by the new rules, and the screens of the group
   (js/group-*.js) draw themselves again: window.groupUi() looks for itself at activeIsGroup, activeGrpId and inRoomCall. */
function groupChanged(){
  if(inRoomCall)roomRules();
  if(typeof window.groupUi==='function')window.groupUi();
}
