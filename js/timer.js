/* Our chat: disappearing messages.
   Each chat can choose: messages disappear after a day, after a week, or never.
   The choice lives in the "chat_timers" table and is changed with set_chat_timer.
   The server stamps each new message with its end time, hides it once that time
   passes, and a cleanup removes it and its file from the server. */
var chatTimerSec={};
var TIMER_OPTS=[
  {s:0,t:'بدون حذف',d:'تبقى الرسائل كما هي'},
  {s:86400,t:'بعد يوم',d:'كل رسالة جديدة تختفي بعد ٢٤ ساعة'},
  {s:604800,t:'بعد أسبوع',d:'كل رسالة جديدة تختفي بعد ٧ أيام'}
];
function timerLabel(s){s=+s||0;return s===86400?'يوم':(s===604800?'أسبوع':'')}
function activeIsCallRoom(){
  if(!activeIsGroup)return false;
  var g=myGroups.find(function(x){return sameId(x.id,activeGrpId)});
  return !!(g&&isCallCode(g.code));
}
function timerChatOk(){return !!activeChat&&!!me&&!isGuestMode&&!activeIsCallRoom()}
function canSetTimer(){return !activeIsGroup||isOwner()}
function hideTimerUi(){
  var b=$('timerBtn'),bar=$('timerBannerBar');
  if(b){b.classList.add('hidden');b.dataset.ok=''}
  if(bar)bar.classList.add('hidden');
}
function renderTimerUi(){
  var btn=$('timerBtn'),bar=$('timerBannerBar');if(!btn||!bar)return;
  var known=timerChatOk()&&Object.prototype.hasOwnProperty.call(chatTimerSec,activeChat);
  btn.dataset.ok=known?'1':'';
  var s=known?(chatTimerSec[activeChat]||0):0;
  /* a small ⏳ by the name instead of a header button and a banner, so the header stays readable */
  btn.classList.toggle('hidden',!s);
  btn.setAttribute('aria-label',s?('الرسائل تختفي بعد '+timerLabel(s)):'الرسائل المختفية');
  btn.title=s?('الرسائل الجديدة تختفي بعد '+timerLabel(s)):'الرسائل المختفية';
  bar.classList.add('hidden');
}
async function loadChatTimer(chatId){
  if(!chatId||!me||isGuestMode)return;
  var r;
  try{r=await db.from('chat_timers').select('seconds').eq('chat_id',chatId).maybeSingle()}catch(e){r={error:e}}
  if(r.error)return;
  chatTimerSec[chatId]=r.data?(+r.data.seconds||0):0;
  if(activeChat===chatId)renderTimerUi();
}
function onChatOpenedTimer(){
  hideTimerUi();
  if(!timerChatOk())return;
  if(Object.prototype.hasOwnProperty.call(chatTimerSec,activeChat))renderTimerUi();
  loadChatTimer(activeChat);
}
function openTimerPicker(){
  if(!timerChatOk())return;
  var cur=chatTimerSec[activeChat]||0,can=canSetTimer();
  $('timerOpts').innerHTML=TIMER_OPTS.map(function(o){
    return '<button type="button" class="timer-opt'+(o.s===cur?' on':'')+'"'+(can?' onclick="pickTimer('+o.s+')"':' disabled')+'>'
      +'<span class="to-dot"></span><span class="to-txt"><b>'+esc(o.t)+'</b><small>'+esc(o.d)+'</small></span></button>';
  }).join('');
  $('timerNote').textContent=!can?'صاحب المجموعة فقط يستطيع تغييرها.'
    :(activeIsGroup?'يتغير للجميع في المجموعة، وتظهر لهم رسالة صغيرة بأنك غيّرته.':'يتغير للطرفين، وتظهر رسالة صغيرة في المحادثة.');
  showModal('timerModal');
}
async function pickTimer(s){
  var chat=activeChat;if(!chat)return;
  hideModal('timerModal');
  s=+s||0;
  var prev=chatTimerSec[chat]||0;if(prev===s||needsNet())return;
  chatTimerSec[chat]=s;if(activeChat===chat)renderTimerUi();
  var r;
  try{r=await db.rpc('set_chat_timer',{p_chat:chat,p_seconds:s})}catch(e){r={error:e}}
  if(r.error){
    chatTimerSec[chat]=prev;if(activeChat===chat)renderTimerUi();
    var m=String((r.error&&(r.error.message||r.error))||'');
    toast(isTooMany(r)?'غيّرتها كثيرًا خلال وقت قصير. حاول بعد قليل.'
      :(/not_friends/.test(m)?'يجب أن يكون من أصحابك لكي تغيّرها.':'لم أستطع تغييرها، حاول مرة أخرى.'),'err');
    return;
  }
  toast(s?('أصبحت الرسائل الجديدة تختفي بعد '+timerLabel(s)):'أطفأت الرسائل المختفية','ok');
}
function timerLogText(x){
  var s=parseInt(x&&x.text,10)||0,mine=!!(me&&x&&x.from_user===me.user);
  var who=mine?'أنت':shownName(x&&x.from_user,chatGroup(x&&x.chat_id));
  if(!s)return who+' '+(mine?'طفّيت':'أطفأ')+' الرسائل المختفية';
  return who+' '+(mine?'شغّلت':'شغّل')+' الرسائل المختفية: الجديدة تختفي بعد '+timerLabel(s);
}
function timerLogHTML(x){
  return '<div class="call-log timer-log" data-id="'+esc(x.id)+'" data-type="timer" onclick="openTimerPicker()"><span class="cl-ic">'+ic('clock','svg-ic-sm')+'</span>'
    +'<span class="cl-txt"><span>'+esc(timerLogText(x))+'</span><small>'+esc(fmtTime(x.created_at))+'</small></span></div>';
}
function onTimerMsg(row){
  if(!row||row.msg_type!=='timer')return;
  chatTimerSec[row.chat_id]=parseInt(row.text,10)||0;
  if(activeChat===row.chat_id)renderTimerUi();
}
function isExpiredRow(x){
  if(!x||!x.expires_at)return false;
  var t=Date.parse(x.expires_at);
  return isFinite(t)&&t<=Date.now();
}
/* Messages whose time ran out leave the open chat and the chat list on their own. */
function sweepExpiredMsgs(){
  if(!me||isGuestMode)return;
  Kept.sweep();
  Object.keys(msgRows).forEach(function(id){if(isExpiredRow(msgRows[id]))removeMsgEl(id)});
  var changed=false;
  Object.keys(chatMeta||{}).forEach(function(c){if(isExpiredRow(chatMeta[c])){delete chatMeta[c];changed=true}});
  if(changed)renderChatSidebarSoon();
}
setInterval(sweepExpiredMsgs,30000);
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')sweepExpiredMsgs()});
