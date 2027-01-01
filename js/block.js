/* Our chat: كتم وحظر.
   الكتم: على هذا الجوال فقط. المحادثة المكتومة ما تطلع لها نغمة ولا تنبيه،
   ولا يرن اتصالها (يطلع بهدوء وتقدر ترد)، والرسائل توصل عادي وتبان في القائمة.
   نحفظ نسخة من قائمة الكتم في ذاكرة المتصفح (Cache) لكي عامل الخلفية sw.js
   يقراها ويطلع تنبيه الاتصال بدون صوت لو البرنامج مسكر.
   الحظر: على السيرفر (جدول blocks). المحظور لا يستطيع يراسلك ولا يتصل فيك ولا
   يرى حالتك، وأنت بعد ما تراسله حتى تلغي الحظر. رسائل المجموعات تبقى مثل
   ما هي، فقط هو لا يستطيع يرن عليك ولا يوصلك تنبيه دعوة منه حتى في مجموعة. */
var myBlocked={},_blkOwner=null,_blkGen=0;
/* القائمة لصاحب الحساب الحالي بس: لو تغير الحساب نفضيها */
function _blkSync(){var o=me&&me.code||null;if(o!==_blkOwner){_blkOwner=o;myBlocked={};_blkGen++}}
function _muteKey(){return 'ourchat_mutes_'+(me&&me.user||'')}
function getMutes(){try{return JSON.parse(lsGet(_muteKey())||'{}')||{}}catch(e){return {}}}
function saveMutes(m){lsSet(_muteKey(),JSON.stringify(m||{}));syncMutesToSw();if(typeof pushMutesSoon==='function')pushMutesSoon()}
var MUTE_PREFS_CACHE='ourchat-prefs',MUTE_PREFS_URL='./__prefs/mutes';
function syncMutesToSw(){
  try{
    if(!('caches' in window)||!me||!me.code)return;
    var body=JSON.stringify({code:me.code,mutes:getMutes(),lang:UI_LANG});
    caches.open(MUTE_PREFS_CACHE).then(function(c){return c.put(MUTE_PREFS_URL,new Response(body,{headers:{'Content-Type':'application/json'}}))}).catch(function(){});
  }catch(e){}
}
/* اتصال من صديق محادثته مكتومة، أو من مجموعة مكتومة */
function callFromMuted(code){return !!(code&&me&&me.code&&chatMuted(cid(me.code,code)))}
function groupMuted(gid){return gid!=null&&gid!==''&&chatMuted('group_'+gid)}
function chatMuted(chatId){
  if(!chatId)return false;
  var m=getMutes(),u=m[chatId];
  if(u===undefined)return false;
  if(u===0)return true;
  if(u>Date.now())return true;
  delete m[chatId];saveMutes(m);return false;
}
function setChatMute(chatId,ms){
  var m=getMutes();
  if(ms===null)delete m[chatId];else m[chatId]=ms===0?0:Date.now()+ms;
  saveMutes(m);
  renderMuteUi();
  if(typeof renderChatSidebarSoon==='function')renderChatSidebarSoon();
}
var MUTE_OPTS=[
  {k:'8h',ms:8*3600e3,t:'٨ ساعات'},
  {k:'1w',ms:7*86400e3,t:'أسبوع'},
  {k:'ever',ms:0,t:'دائماً'}
];
function muteUntilText(chatId){
  var u=getMutes()[chatId];
  if(u===0)return 'مكتومة دائماً';
  if(!u)return '';
  var d=new Date(u),same=d.toDateString()===new Date().toDateString();
  return 'مكتومة حتى '+(same?'':fmtDayShort(d)+' ')+fmtMuteTime(d);
}
function fmtDayShort(d){try{return new Intl.DateTimeFormat(uiLocale(),{weekday:'long'}).format(d)}catch(e){return ''}}
function fmtMuteTime(d){try{return new Intl.DateTimeFormat(uiLocale(),{hour:'numeric',minute:'2-digit'}).format(d)}catch(e){return ''}}
function openMutePicker(chatId){
  chatId=chatId||activeChat;if(!chatId||!me||isGuestMode)return;
  var on=chatMuted(chatId);
  $('muteOpts').innerHTML=MUTE_OPTS.map(function(o){
    return '<button type="button" class="timer-opt" onclick="pickMute('+jsq(chatId)+','+o.ms+')"><span class="to-dot"></span><span class="to-txt"><b>'+esc(o.t)+'</b></span></button>';
  }).join('')+(on?'<button type="button" class="timer-opt on" onclick="pickMute('+jsq(chatId)+',null)"><span class="to-dot"></span><span class="to-txt"><b>🔔 ألغِ الكتم</b><small>'+esc(muteUntilText(chatId))+'</small></span></button>':'');
  showModal('muteModal');
}
function pickMute(chatId,ms){
  hideModal('muteModal');
  setChatMute(chatId,ms);
  toast(ms===null?'عاد التنبيه لهذه المحادثة 🔔':'🔕 '+muteUntilText(chatId),'ok');
}
function renderMuteUi(){
  var b=$('muteBtn');if(!b)return;
  var ok=!!activeChat&&!!me&&!isGuestMode&&!(typeof activeIsCallRoom==='function'&&activeIsCallRoom());
  /* the header keeps only the calls and «⋮»; a small 🔕 by the name shows when the chat is muted */
  b.dataset.ok=ok?'1':'';
  var on=ok&&chatMuted(activeChat);
  b.classList.toggle('hidden',!on);
  if(on)b.title=muteUntilText(activeChat);
  renderChatMoreBtn();
}
function renderChatMoreBtn(){
  var m=$('chatMoreBtn');if(!m)return;
  m.classList.toggle('hidden',!(activeChat&&me&&!isGuestMode));
}
/* Search inside the chat (js/find.js). The file comes when «⋮» opens, so the keyboard is there with the first tap. */
function needFind(ok,no){if(window.Find){if(ok)ok()}else loadScript([fileUrl('js/find.js')],ok,no)}
function openFind(){var c=activeChat;needFind(function(){if(c===activeChat)Find.open()},function(){toast('تعذر فتح البحث. تأكد من الإنترنت.','err')})}
/* «⋮» in the chat header: search, mute, disappearing messages, encryption, members or profile */
function openChatMenu(){
  if(!activeChat||!me||isGuestMode)return;
  var chatId=activeChat,opts=[];
  function opt(icon,title,sub,fn){opts.push('<button type="button" class="timer-opt" onclick="hideModal(\'chatMenuModal\');'+fn+'"><span class="cm-ic">'+icon+'</span><span class="to-txt"><b>'+esc(title)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span></button>')}
  needFind();opt(ic('search','svg-ic-sm'),'بحث في المحادثة','كلمة أو صورة أو صوت أو رابط','openFind()');
  var ga=$('grpAddBtn');
  if(activeIsGroup&&ga&&!ga.classList.contains('hidden')){var og=grpOpen();opt('👥',og&&grpAdmin(og,me.user)?'إدارة المجموعة':'أعضاء المجموعة','','openGrpMembersModal()')}
  var mb=$('muteBtn');
  if(mb&&mb.dataset.ok){var mu=chatMuted(chatId);opt(mu?'🔕':'🔔',mu?'المحادثة مكتومة':'كتم المحادثة',mu?muteUntilText(chatId):'لا تصدر نغمة ولا تنبيه','openMutePicker()')}
  var tb=$('timerBtn');
  if(tb&&tb.dataset.ok){var ts=(typeof chatTimerSec==='object'&&chatTimerSec[chatId])||0;opt('⏳','الرسائل المختفية',ts?('تختفي بعد '+timerLabel(ts)):'مطفية','openTimerPicker()')}
  if(typeof E2E==='object'&&E2E.mode&&E2E.mode(chatId)==='e2e')opt('🔒','التشفير ورقم الأمان','الرسائل هنا مشفرة','openE2EInfo()');
  var write=mayWriteHere(),room=typeof activeIsCallRoom==='function'&&activeIsCallRoom();
  if(write&&activeIsGroup&&!room&&typeof openPollCreator==='function')opt('📊','تصويت جديد','سؤال وأجوبة، وكل عضو يختار','openPollCreator()');
  if(write&&activeIsGroup&&!room&&typeof openEventCreator==='function')opt('📅','موعد جديد','وقت ومكان، ويختار كل عضو هل سيحضر','openEventCreator()');
  if(write&&chatId.indexOf('saved_')!==0&&!room&&typeof openSchedule==='function')opt('⏰','رسالة مجدولة','تُكتب الآن وتُرسَل في وقتها','openSchedule()');
  opt('🧹','مسح المحادثة',(chatId.indexOf('saved_')===0?'من هذا الجهاز، أو حذف نهائي من كل الأجهزة':activeIsGroup?'من هذا الجهاز عندك فقط':'عندك فقط، أو عندك وعند الطرف الآخر'),'clearChatHistory()');
  var eb=$('grpEndAdminBtn');     // on a phone there is no room for it in the header
  if(eb&&!eb.classList.contains('hidden'))opt('📵','إنهاء المكالمة للكل','يخرج الجميع ويتوقف الرابط عن العمل','endAndDeleteRoomNow()');
  if(!activeIsGroup&&activeFCode&&chatId.indexOf('saved_')!==0&&typeof canAddToChat==='function'&&canAddToChat())opt('➕','أضف صديقًا إلى المحادثة','تصبح مجموعة مؤقتة ليوم واحد، فيها السبورة والأدوات','openAddToChat()');
  if(!activeIsGroup&&activeFCode)opt('👤','الملف الشخصي','والحظر من هنا','openFriendModal('+jsq(activeFCode)+')');
  if(!activeIsGroup&&activeFCode&&chatId.indexOf('saved_')!==0&&typeof openReport==='function')opt('🚩','إبلاغ عن هذا الشخص','يراجعه فريق Our-Chat','openReport(null,'+jsq(activeFCode)+')');
  if(!opts.length){toast('لا توجد خيارات لهذه المحادثة.','ok');return}
  $('chatMenuOpts').innerHTML=opts.join('');
  showModal('chatMenuModal');
  setTimeout(function(){var b=document.querySelector('#chatMenuOpts button');if(b)try{b.focus({preventScroll:true})}catch(e){}},90);
}

/* ---------- مسح المحادثة: عندك فقط، في هذا الجهاز ----------
   نحفظ وقت آخر رسالة ظاهرة لحظة المسح، ونخفي كل ما قبله أو يساويه.
   نأخذ الوقت من الخادم (وقت الرسالة) لا من ساعة الجهاز، حتى لا تختفي رسالة
   جديدة لو كانت ساعة الجهاز متقدمة. الرسائل تبقى عند الطرف الآخر. */
function _clrKey(){return 'ourchat_clears_'+(me&&me.user||'')}
function getClears(){try{var o=JSON.parse(lsGet(_clrKey())||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}}
function chatClearedAt(chatId){if(!chatId)return null;var v=getClears()[chatId];return typeof v==='string'&&v&&!isNaN(new Date(v).getTime())?v:null}
function isClearedRow(chatId,row){
  if(!row||!row.created_at)return false;
  var c=chatClearedAt(chatId||row.chat_id);if(!c)return false;
  var t=new Date(row.created_at).getTime();
  return !isNaN(t)&&t<=new Date(c).getTime();
}
function _newestShownTs(chatId){
  var best=null,bt=-1;
  /* رسائل الخادم فقط (رقمها عدد): الرسائل المحلية مثل tmp_ وsec_ وقتها من ساعة الجهاز */
  function see(r){if(!r||!r.created_at||!/^\d+$/.test(String(r.id)))return;var t=new Date(r.created_at).getTime();if(!isNaN(t)&&t>bt){bt=t;best=r.created_at}}
  if(activeChat===chatId&&typeof msgRows==='object')Object.keys(msgRows).forEach(function(k){see(msgRows[k])});
  if(typeof chatMeta==='object')see(chatMeta[chatId]);
  return best;
}
async function clearChatHistory(){
  if(!activeChat||!me||isGuestMode)return;
  var chatId=activeChat;
  /* الرسائل المحلية (مثل ردود السكرتير التي لم تُحفظ) تُزال بإعادة التحميل؛ الرسائل التي تُرسل الآن أو فشلت تبقى ليعيد إرسالها */
  var localOnly=activeChat===chatId&&typeof msgRows==='object'&&Object.keys(msgRows).some(function(k){return !/^\d+$/.test(k)&&!(typeof pendingPayloads==='object'&&pendingPayloads[k])});
  /* للمحادثة المحفوظة (المساعد) نكمل حتى لو لا يظهر شيء، فقد تبقى نسخ على الخادم بعد إخفاء محلي سابق */
  if(!_newestShownTs(chatId)&&!localOnly&&chatId.indexOf('saved_')!==0){toast('لا توجد رسائل لمسحها.','ok');return}
  /* المحادثة الخاصة: يختار بين جهازه فقط أو الطرفين. المجموعات والرسائل المحفوظة: جهازه فقط */
  var isPriv=!activeIsGroup&&chatId.indexOf('group_')!==0&&chatId.indexOf('saved_')!==0;
  var isSaved=chatId.indexOf('saved_')===0;
  var canBoth=isPriv&&!!_newestShownTs(chatId);
  var ok;
  if(canBoth){
    ok=await uiDialog({title:'تمسح هذه المحادثة؟',text:'اختر: من هذا الجهاز عندك فقط، أو من عندك وعند الطرف الآخر. لا يمكن إرجاعها.',
      okText:'امسحها من جهازي فقط',altText:'امسحها عند الطرفين',cancelText:'لا، رجوع',danger:true,icon:'trash'});
  }else if(isSaved){
    if(_newestShownTs(chatId)){
      ok=await uiDialog({title:'تحذف رسائل محادثة المساعد؟',text:'اختر: إخفاؤها من هذا الجهاز فقط، أو حذفها نهائيًا من كل أجهزتك. لا يمكن إرجاعها.',
        okText:'من هذا الجهاز فقط',altText:'احذفها نهائيًا',cancelText:'لا، رجوع',danger:true,icon:'trash'});
    }else{
      /* لا رسائل محمّلة لإخفائها محليًا، فالخيار الوحيد المعقول هو الحذف النهائي من كل الأجهزة */
      ok=(await uiConfirm('تحذف رسائل محادثة المساعد نهائيًا؟','تُحذف كل رسائل هذه المحادثة من كل أجهزتك. لا يمكن إرجاعها.','احذفها نهائيًا',true,'trash'))?'alt':false;
    }
  }else{
    ok=await uiConfirm('تمسح هذه المحادثة؟','ستختفي الرسائل من هذا الجهاز عندك فقط، وتبقى عند الطرف الآخر وفي أجهزتك الأخرى. لا يمكن إرجاعها هنا.','امسحها',true,'trash');
  }
  if(!ok||!me||chatId!==activeChat)return;
  var ts=_newestShownTs(chatId);
  if(ok==='alt'){
    if(isSaved){
      /* حذف نهائي لكل رسائل محادثة المساعد من الخادم: تختفي من كل أجهزة المستخدم. حذف "الكل" بلا حدٍّ زمني، فلا تبقى رسالة لم تصل هذا الجهاز بعد، ولا يعتمد على ساعة الجهاز */
      var rs;try{rs=await db.rpc('clear_saved_chat',{p_chat:chatId})}catch(e){rs={error:e}}
      if(!rs||rs.error){toast('تعذر حذف الرسائل. تحقق من الاتصال وحاول مرة أخرى.','err');return}
      if(chatId!==activeChat)return;
    }else{
      if(!ts)return;
      var nm=(activeFCode&&namesByCode[activeFCode])||'الطرف الآخر';
      var sure=await uiConfirm('تمسحها عند الطرفين؟','تُحذف كل رسائل هذه المحادثة حتى الآن من عندك ومن عند '+nm+' وفي كل الأجهزة، ويظهر له سطر بأنك مسحتها. لا يمكن إرجاعها.','امسحها عند الطرفين',true,'trash');
      if(!sure||!me||chatId!==activeChat)return;
      var rr;try{rr=await db.rpc('clear_chat_both',{p_chat:chatId,p_before:ts})}catch(e){rr={error:e}}
      if(!rr||rr.error){toast('تعذر مسح المحادثة عند الطرفين. تحقق من الاتصال وحاول مرة أخرى.','err');return}
      if(chatId!==activeChat)return;
    }
  }
  if(ts){
    /* لا نرجع وقت المسح إلى الوراء أبدًا */
    var prevTs=chatClearedAt(chatId);if(prevTs&&new Date(prevTs).getTime()>=new Date(ts).getTime())ts=prevTs;
    var m=getClears();m[chatId]=ts;
    try{localStorage.setItem(_clrKey(),JSON.stringify(m))}catch(e){}
    /* بعد الحذف النهائي الناجح، فشل كتابة العلامة المحلية لا يُبطل الحذف من الخادم */
    if(chatClearedAt(chatId)!==ts&&!(isSaved&&ok==='alt')){toast('تعذر مسح المحادثة. قد تكون مساحة التخزين ممتلئة.','err');return}
  }
  Kept.cleared(chatId);delete notedAt[chatId];
  if(typeof chatMeta==='object')delete chatMeta[chatId];
  if(typeof unreadByChat==='object'&&unreadByChat[chatId]){delete unreadByChat[chatId];if(typeof updateNavUnreadBadge==='function')updateNavUnreadBadge()}
  /* إعادة تحميل هادئة: تبقي الرسائل التي تُرسل الآن أو فشلت، مع زر إعادة الإرسال */
  /* نزيل الرسائل من الشاشة فورًا (حتى لو تعذر جلب الرسائل من الخادم)، ونبقي المعلقة والفاشلة */
  var box=$('msgs');
  if(box&&activeChat===chatId){
    above.forEach(function(id){delete msgRows[id]});above=[];
    Array.prototype.forEach.call(box.querySelectorAll('.mwrap:not([data-pending]):not([data-failed]),.day-sep,.unread-sep'),function(el){if(el.dataset&&el.dataset.id&&typeof msgRows==='object')delete msgRows[el.dataset.id];el.remove()});
    if(typeof recomputeLastRow==='function')recomputeLastRow();
  }
  if(typeof loadMsgs==='function')await loadMsgs({soft:true});
  if(typeof renderChatSidebarSoon==='function')renderChatSidebarSoon();
  toast(ok==='alt'?(isSaved?'حُذفت رسائل محادثة المساعد نهائيًا.':'مُسحت المحادثة عندك وعند الطرف الآخر.'):'مُسحت المحادثة من هذا الجهاز.','ok');
}
/* سطر يظهر للطرفين عندما يمسح أحدهما المحادثة عند الطرفين */
function clearLogText(x){
  var mine=!!(me&&x&&x.from_user===me.user);
  return mine?'مسحتَ المحادثة عند الطرفين':((namesByUser[x.from_user]||x.from_user||'')+' مسح المحادثة عند الطرفين');
}
function clearLogHTML(x){
  return '<div class="call-log clear-log" data-id="'+esc(x.id)+'" data-type="clear"><span class="cl-ic">'+ic('trash','svg-ic-sm')+'</span>'
    +'<span class="cl-txt"><span>'+esc(clearLogText(x))+'</span><small>'+esc(fmtTime(x.created_at))+'</small></span></div>';
}
/* عند وصول سطر المسح: نزيل من الشاشة كل رسائل الخادم الأقدم منه (احتياطًا إن تأخرت إشارات الحذف) */
function onClearMsg(row){
  if(!row||row.msg_type!=='clear'||activeChat!==row.chat_id)return;
  var t=new Date(row.created_at).getTime();if(!isFinite(t))return;
  var box=$('msgs');
  Object.keys(msgRows).forEach(function(id){
    if(!/^\d+$/.test(id)||String(id)===String(row.id))return;
    var r=msgRows[id];if(!r||!(new Date(r.created_at).getTime()<=t))return;
    removeMsgEl(id);
  });
  if(box)Array.prototype.forEach.call(box.querySelectorAll('.day-sep,.unread-sep'),function(el){
    var n=el.nextElementSibling;if(!n||n.classList.contains('day-sep')||n.classList.contains('unread-sep'))el.remove();
  });
}

/* ---------- الحظر ---------- */
async function loadBlocks(){
  _blkSync();
  syncMutesToSw();
  if(!me||isGuestMode||!db)return;
  var owner=_blkOwner,gen=_blkGen;
  var r;try{r=await db.from('blocks').select('blocked_code')}catch(e){return}
  /* لا نكتب فوق حظر أو فك حظر صار بعد ما بدأت القراية */
  _blkSync();
  if(owner!==_blkOwner||gen!==_blkGen)return;
  if(!r||r.error||!Array.isArray(r.data))return;
  myBlocked={};r.data.forEach(function(x){if(x&&x.blocked_code)myBlocked[x.blocked_code]=true});
  renderBlockUi();renderBlockedList();
  if(typeof renderChatSidebarSoon==='function')renderChatSidebarSoon();
  Offline.saveSoon();
}
function isBlocked(code){_blkSync();return !!(code&&myBlocked[code])}
function isBlockedUser(user){var c=user&&typeof codeByUser!=='undefined'?codeByUser[user]:null;return isBlocked(c)}
/* ننتظر إشارة إنهاء المكالمة تطلع قبل ما نحفظ الحظر (بحد أقصى ٣ ثواني) */
async function _waitSigsSent(){
  for(var i=0;i<30;i++){
    if(typeof sigOut==='undefined'||(!sigOut.length&&!sigSending&&!sigFlushTimer))return;
    await new Promise(function(r){setTimeout(r,100)});
  }
}
async function setBlock(code,on){
  if(!me||isGuestMode||!code||code===me.code)return false;
  var nm=namesByCode[code]||'هذا الشخص';
  if(on){
    var ok=await uiConfirm('تحظر '+nm+'؟','لن يستطيع مراسلتك ولا الاتصال بك ولا رؤية حالتك، ولن تستطيع أنت مراسلته حتى تلغي الحظر. الرسائل القديمة تبقى، ولن يصله إشعار بأنك حظرته.','احظره',true,'shield');
    if(!ok)return false;
    /* لو في مكالمة معه، نسكرها قبل الحظر عشان يوصله إنها انتهت */
    if(typeof inCall!=='undefined'&&inCall&&typeof activeCallPeerCode!=='undefined'&&activeCallPeerCode===code&&typeof endCall==='function'){endCall();await _waitSigsSent()}
  }
  _blkSync();_blkGen++;
  var owner=_blkOwner,prev=!!myBlocked[code];
  if(on)myBlocked[code]=true;else delete myBlocked[code];
  renderBlockUi();
  var r;try{r=await db.rpc('set_block',{p_code:code,p_on:!!on})}catch(e){r={error:e}}
  _blkSync();
  if(owner!==_blkOwner)return false;
  if(r.error){
    if(prev)myBlocked[code]=true;else delete myBlocked[code];
    renderBlockUi();
    toast(/too_many/.test(String(r.error.message||r.error))?'وصلت إلى الحد الأقصى للمحظورين.':'لم أستطع، تأكد من الإنترنت وحاول مرة أخرى.','err');
    return false;
  }
  renderBlockedList();
  if(typeof renderChatSidebarSoon==='function')renderChatSidebarSoon();
  if(typeof selectedProfileCode!=='undefined'&&selectedProfileCode===code)renderFriendSafety(code);
  toast(on?'🚫 حظرت '+nm:'شلت الحظر عن '+nm,'ok');
  return true;
}
function renderBlockUi(){
  var bar=$('blockBannerBar');if(!bar)return;
  var code=(!activeIsGroup&&typeof activeFCode!=='undefined')?activeFCode:null;
  var b=!!(activeChat&&code&&isBlocked(code));
  bar.classList.toggle('hidden',!b);
  var cb=$('chatbar');
  if(cb){if(b){if(!cb.classList.contains('hidden')){cb.classList.add('hidden');cb._blockHid=true}}
    else if(cb._blockHid){cb.classList.remove('hidden');cb._blockHid=false}}
  ['callAudioBtn','callVideoBtn'].forEach(function(id){var x=$(id);if(x&&!activeIsGroup)x.classList.toggle('hidden',b)});
}
function onChatOpenedSafety(){renderMuteUi();renderBlockUi()}
/* يرجع الشريط والكتابة لما نطلع من محادثة محظورة أو نفتح غيرها */
function resetBlockUi(){
  var bar=$('blockBannerBar');if(bar)bar.classList.add('hidden');
  var cb=$('chatbar');if(cb&&cb._blockHid){cb.classList.remove('hidden');cb._blockHid=false}
  var mb=$('muteBtn');if(mb){mb.classList.add('hidden');mb.dataset.ok=''}
}
function renderFriendSafety(code){
  var box=$('fmSafety');if(!box)return;
  if(!code||!me||isGuestMode){box.innerHTML='';return}
  var chatId=cid(me.code,code),m=chatMuted(chatId),b=isBlocked(code);
  box.innerHTML='<button type="button" class="m-btn tonal sm" onclick="openMutePicker('+jsq(chatId)+')"><span>'+(m?'🔕':'🔔')+'</span><span>'+(m?'مكتوم':'كتم')+'</span></button>'
    +'<button type="button" class="m-btn '+(b?'tonal':'danger-soft')+' sm" onclick="setBlock('+jsq(code)+','+(!b)+')"><span>🚫</span><span>'+(b?'ألغِ الحظر':'حظر')+'</span></button>';
  if(selectedProfileCode===code&&$('friendModal')&&$('friendModal').classList.contains('on')){
    if(typeof renderProfileStories==='function')renderProfileStories(code);
    if(typeof refreshProfilePosts==='function')refreshProfilePosts(code);
  }
}
function renderBlockedList(){
  _blkSync();
  var sec=$('blockSec'),box=$('blockList');if(!sec||!box)return;
  var codes=Object.keys(myBlocked);
  sec.classList.toggle('hidden',!me||isGuestMode);
  if(!codes.length){box.innerHTML='<div class="look-hint">لم تحظر أحدًا.</div>';return}
  box.innerHTML=codes.map(function(c){
    var nm=namesByCode[c]||c;
    return '<div class="set-row"><div class="sr-txt"><span class="noi18n">'+esc(nm)+'</span></div>'
      +'<button type="button" class="m-btn tonal sm" onclick="setBlock('+jsq(c)+',false)">ألغِ الحظر</button></div>';
  }).join('');
}
