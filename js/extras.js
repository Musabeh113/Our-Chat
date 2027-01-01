/* =========================================================
   More for chats (v136):
     1. Text that is bold, slanted, struck or hidden (*…* _…_ ~…~ ||…|| `…`), and a small bar to make it.
     2. @ in a group: pick a member, who is told even if the group is muted (supabase: messages.mentions).
     3. Reporting a message or a person (supabase: report_abuse). In a locked chat, this phone sends the words itself.
     4. Messages that go later, once or again and again (supabase: sched_add, sched_run). They are locked here first.
     5. A reply that goes by itself while you are away, or to someone who writes for the first time (supabase: auto_reply_set),
        and quick replies kept on this phone, picked with «/».
     6. Meetings in a group: a poll with a time and a place, three answers, a reminder an hour before (supabase: _poll_clean, sched_run).
     7. A small card under a link: its title and its words (supabase/functions/link-preview). No picture, so the site never sees the reader.
   ========================================================= */

/* ---------- small things used by all of them ---------- */
function xTr(s){return (typeof i18nOn!=='undefined'&&i18nOn&&typeof i18nText==='function'&&i18nText(s))||s}
function xSheet(id,title,html){
  var m=$(id);
  if(!m){
    m=document.createElement('div');m.id=id;m.className='modal-backdrop x-sheet';
    m.innerHTML='<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="'+id+'T"><div class="x-hdr"><h3 id="'+id+'T"></h3><button type="button" class="m-icon-btn" onclick="hideModal(\''+id+'\')" aria-label="إغلاق">'+ic('close')+'</button></div><div class="x-body"></div></div>';
    m.addEventListener('click',function(e){if(e.target===m)hideModal(id)});
    document.body.appendChild(m);
  }
  $(id+'T').textContent=title;m.querySelector('.x-body').innerHTML=html;
  m.querySelector('.modal-card').scrollTop=0;
  showModal(id);
  return m;
}
function xPad(n){return (n<10?'0':'')+n}
function xLocalInput(d){return d.getFullYear()+'-'+xPad(d.getMonth()+1)+'-'+xPad(d.getDate())+'T'+xPad(d.getHours())+':'+xPad(d.getMinutes())}
function xWhen(iso,withDay){
  try{var d=new Date(iso);if(isNaN(d.getTime()))return '';
    var o={hour:'numeric',minute:'2-digit'};if(withDay!==false){o.weekday='long';o.day='numeric';o.month='long'}
    return new Intl.DateTimeFormat(uiLocale(),o).format(d);
  }catch(e){return ''}
}
function xMembers(chatId){
  var g=chatGroup(chatId);if(!g)return [];
  var all=(Array.isArray(g.members)?g.members.slice():[]);if(g.owner&&all.indexOf(g.owner)<0)all.push(g.owner);
  return all.filter(function(u,i){return u&&all.indexOf(u)===i&&(!me||u!==me.user)});
}

/* =========================================================
   1. Formatting
   ========================================================= */
function fmtBasic(h){
  return h.replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g,'$1<b>$2</b>')
          .replace(/(^|[^\w_])_(?=\S)([^_\n]*?\S)_(?![\w_])/g,'$1<i>$2</i>')
          .replace(/(^|[^\w~])~(?=\S)([^~\n]*?\S)~(?![\w~])/g,'$1<s>$2</s>');
}
/* h is words that were escaped already, with no link in them */
function fmtInline(h){
  if(!/[*_~`|@]/.test(h))return h;
  var keep=[],myTag=me?'@'+mentionTag(me.user,chatGroup(activeChat)):null;
  function put(x){keep.push(x);return '\u0001'+(keep.length-1)+'\u0002'}
  h=h.replace(/```([\s\S]+?)```/g,function(m,a){return put('<code class="fmt-pre">'+a+'</code>')});
  h=h.replace(/`([^`\n]+)`/g,function(m,a){return put('<code>'+a+'</code>')});
  h=h.replace(/(^|\s)(@[^\s@<>&\u0001\u0002]{1,40})/g,function(m,a,b){var t=/[.,!?؟،؛:)]+$/.exec(b),tail=t?t[0]:'';if(tail)b=b.slice(0,-tail.length);if(b.length<2)return m;return a+put('<span class="men'+(myTag&&b===myTag?' me':'')+'">'+b+'</span>')+tail});
  h=h.replace(/\|\|(?=\S)([^\n]*?\S)\|\|/g,function(m,a){return put('<span class="spl" role="button" tabindex="0" onclick="splShow(event,this)" onkeydown="if(event.key===\'Enter\')splShow(event,this)">'+fmtBasic(a)+'</span>')});
  h=fmtBasic(h);
  for(var i=0;i<3&&/\u0001\d+\u0002/.test(h);i++)h=h.replace(/\u0001(\d+)\u0002/g,function(m,n){return keep[+n]});
  return h;
}
function splShow(e,el){if(e){e.stopPropagation();e.preventDefault()}el.classList.add('open');el.removeAttribute('role');el.removeAttribute('tabindex')}
/* Lines that start with a mark: «# » a heading («## » a smaller one), «> » words quoted, «- » or «• » a point, «1. » a numbered point.
   Only marks and words go in, each escaped first, so a message can never carry its own HTML.
   An app older than this shows the marks as they were typed, and the message still reads well. */
var FMT_LINE=/^(##? |> |[-•] |[0-9٠-٩]{1,2}[.)] )/;
function fmtLines(s,one){
  if(s.indexOf('```')>=0||!/(^|\n)(##? |> |[-•] |[0-9٠-٩]{1,2}[.)] )/.test(s))return null;
  var out='',prevBlock=false;
  s.split('\n').forEach(function(l,i){
    var m=FMT_LINE.exec(l),h;
    if(i&&!m&&!prevBlock)out+='\n';     // a block starts its own line, so it takes no line break of its own
    prevBlock=!!m;
    if(!m){out+=one(l);return}
    var mk=m[1],rest=l.slice(mk.length);
    if(mk[0]==='#')h='<span class="fmt-h'+(mk.length>2?' fmt-h2':'')+'">'+one(rest)+'</span>';
    else if(mk[0]==='>')h='<span class="fmt-q">'+one(rest)+'</span>';
    else if(mk[0]==='-'||mk[0]==='•')h='<span class="fmt-li"><span class="fmt-n" aria-hidden="true">•</span>'+one(rest)+'</span>';
    else h='<span class="fmt-li"><span class="fmt-n">'+esc(mk.trim())+'</span>'+one(rest)+'</span>';
    out+=h;
  });
  return out;
}
/* the buttons for lines: the lines of what is chosen, or the line of the cursor, take the mark. Pressed again, it goes. */
function fmtLine(kind){
  var ta=$('i-msg');if(!ta)return;
  var v=ta.value,a=ta.selectionStart,b=ta.selectionEnd;
  if(b>a&&v[b-1]==='\n')b--;
  var st=v.lastIndexOf('\n',a-1)+1,en=v.indexOf('\n',b);if(en<0)en=v.length;
  var mk={h:'# ',q:'> ',li:'- '}[kind],has=function(l){return kind==='ol'?/^[0-9٠-٩]{1,2}[.)] /.test(l):l.indexOf(mk)===0&&!(kind==='h'&&l.indexOf('## ')===0)};
  var lines=v.slice(st,en).split('\n'),all=lines.every(function(l){return !l.trim()||has(l)}),n=0;
  var out=lines.map(function(l){
    if(!l.trim())return l;
    var bare=l.replace(FMT_LINE,'');
    if(all)return bare;
    n++;return (kind==='ol'?arDigits(n)+'. ':mk)+bare;
  }).join('\n');
  ta.value=v.slice(0,st)+out+v.slice(en);
  try{ta.focus({preventScroll:true});ta.setSelectionRange(st,st+out.length)}catch(e){}
  ta.dispatchEvent(new Event('input',{bubbles:true}));
}
/* the words alone, for a list or a reply: no stars and no lines around them */
function fmtPlain(s){
  return String(s||'').replace(/^(##?|>) /gm,'').replace(/\|\|([^\n]*?)\|\|/g,'▒▒▒').replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g,'$1$2')
    .replace(/(^|[^\w_])_(?=\S)([^_\n]*?\S)_(?![\w_])/g,'$1$2').replace(/(^|[^\w~])~(?=\S)([^~\n]*?\S)~(?![\w~])/g,'$1$2').replace(/`/g,'');
}

/* the small bar over the box where you write, when some words are chosen */
var fmtBarOn=false;
function fmtBarCheck(){
  var ta=$('i-msg'),bar=$('fmtBar');if(!ta||!bar)return;
  var on=document.activeElement===ta&&!!activeChat&&(ta.selectionStart!==ta.selectionEnd||FMT_LINE.test(ta.value.slice(ta.value.lastIndexOf('\n',ta.selectionStart-1)+1)));
  if(on===fmtBarOn)return;fmtBarOn=on;bar.classList.toggle('hidden',!on);
}
function fmtWrap(mark){
  var ta=$('i-msg');if(!ta)return;
  var a=ta.selectionStart,b=ta.selectionEnd,v=ta.value;if(a===b)return;
  var mid=v.slice(a,b),lead=mid.match(/^\s*/)[0],tail=mid.match(/\s*$/)[0];mid=mid.trim();if(!mid)return;
  var out=lead+mark+mid+mark+tail;
  ta.value=v.slice(0,a)+out+v.slice(b);
  try{ta.focus({preventScroll:true});ta.setSelectionRange(a+lead.length,a+out.length-tail.length)}catch(e){}
  ta.dispatchEvent(new Event('input',{bubbles:true}));
}
function fmtBarSetup(){
  var bar=$('chatbar');if(!bar||$('fmtBar'))return;
  bar.insertAdjacentHTML('beforebegin','<div id="fmtBar" class="fmt-bar hidden" role="toolbar" aria-label="شكل الكلام">'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtWrap(\'*\')" aria-label="عريض"><b>B</b></button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtWrap(\'_\')" aria-label="مائل"><i>I</i></button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtWrap(\'~\')" aria-label="مشطوب"><s>S</s></button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtWrap(\'||\')"><span>كلام مخفي</span></button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtWrap(\'`\')" aria-label="خط ثابت"><code>{ }</code></button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtLine(\'h\')"><span>عنوان</span></button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtLine(\'q\')"><span>اقتباس</span></button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtLine(\'li\')" aria-label="قائمة نقاط">•&#8201;—</button>'
    +'<button type="button" onmousedown="event.preventDefault()" onclick="fmtLine(\'ol\')" aria-label="قائمة مرقمة">1.</button></div>'
    +'<div id="xSug" class="x-sug hidden" role="listbox"></div>');
  document.addEventListener('selectionchange',fmtBarCheck);
  var ta=$('i-msg');
  ta.addEventListener('blur',function(){setTimeout(function(){fmtBarCheck();sugHideSoon()},150)});
  ta.addEventListener('keyup',fmtBarCheck);
  ta.addEventListener('input',sugCheck);
  ta.addEventListener('click',sugCheck);
  ta.addEventListener('keydown',sugKey,true);
}

/* A picture pasted into the box: seen first, then sent or left. A screenshot pasted by mistake does not go. */
var pasteUrls=[],pasteFiles=null;
function pasteDrop(){pasteUrls.forEach(function(u){try{URL.revokeObjectURL(u)}catch(e){}});pasteUrls=[];pasteFiles=null}
async function pasteAsk(files){
  var chat=activeChat;if(!chat||!files||!files.length)return;
  files=await Promise.all(files.map(function(f){return readFileNow(f)}));
  if(files.indexOf(null)>=0)unreadableToast();
  files=files.filter(Boolean);if(!files.length||chat!==activeChat)return;
  pasteDrop();pasteFiles={chat:chat,list:files};
  pasteUrls=files.map(function(f){return URL.createObjectURL(f)});
  var one=files.length===1;
  var m=xSheet('xPaste',one?'إرسال هذه الصورة؟':'إرسال هذه الصور؟',
    '<div class="x-paste'+(one?' one':'')+'">'+pasteUrls.map(function(u){return '<img src="'+esc(u)+'" alt="">'}).join('')+'</div>'
    +'<div class="x-paste-acts"><button type="button" class="m-btn tonal" onclick="hideModal(\'xPaste\')">إلغاء</button>'
    +'<button type="button" class="m-btn" id="xPasteGo" onclick="pasteSend()">أرسل</button></div>');
  if(!m.dataset.wired){m.dataset.wired=1;new MutationObserver(function(){if(!m.classList.contains('on'))setTimeout(function(){if(!m.classList.contains('on'))pasteDrop()},400)}).observe(m,{attributes:true,attributeFilter:['class']})}
  setTimeout(function(){var b=$('xPasteGo');if(b)try{b.focus({preventScroll:true})}catch(e){}},60);
}
async function pasteSend(){
  var p=pasteFiles;pasteFiles=null;hideModal('xPaste');
  if(!p||p.chat!==activeChat)return;
  for(var i=0;i<p.list.length;i++)await sendOneFile(p.list[i],p.chat);
}

/* =========================================================
   2. @ in a group, and «/» for a quick reply: one list over the box
   ========================================================= */
function mentionTag(u,g){return String(guestSays(u,g)||namesByUser[u]||u||'').trim().replace(/\s+/g,'_').slice(0,40)}
/* who this message names, among the members of its group */
function mentionsFor(chatId,text){
  if(!text||String(chatId||'').indexOf('group_')!==0||text.indexOf('@')<0)return null;
  var g=chatGroup(chatId),out=xMembers(chatId).filter(function(u){var t='@'+mentionTag(u,g),i=text.indexOf(t);
    while(i>=0){var nx=text.charAt(i+t.length);if(!nx||/[\s.,!?؟،؛:)]/.test(nx))return true;i=text.indexOf(t,i+1)}return false});
  return out.length?out.slice(0,20):null;
}
var sugState=null,sugHideT=null;
function sugHideSoon(){clearTimeout(sugHideT);sugHideT=setTimeout(sugHide,120)}
function sugHide(){var b=$('xSug');if(b){b.classList.add('hidden');b.innerHTML=''}sugState=null}
function sugCheck(){
  clearTimeout(sugHideT);
  var ta=$('i-msg');if(!ta||!activeChat||!me)return sugHide();
  var pos=ta.selectionStart,before=ta.value.slice(0,pos),m,list=[];
  if(activeIsGroup&&(m=/(^|\s)@([^\s@]{0,30})$/.exec(before))){
    var q=m[2].toLowerCase().replace(/_/g,' ');
    list=xMembers(activeChat).map(function(u){return {u:u,n:shownName(u)}})
      .filter(function(x){return !q||x.n.toLowerCase().indexOf(q)>=0}).slice(0,6)
      .map(function(x){return {label:'@'+x.n,put:'@'+mentionTag(x.u,chatGroup(activeChat))+' ',from:pos-m[2].length-1,to:pos}});
  }else if(/^\/[^\n]{0,30}$/.test(before)&&ta.value.indexOf('\n')<0){
    var w=before.slice(1).toLowerCase();
    list=qrList().filter(function(t){return !w||t.toLowerCase().indexOf(w)>=0}).slice(0,6)
      .map(function(t){return {label:t,put:t,from:0,to:ta.value.length,qr:1}});
  }
  if(!list.length)return sugHide();
  sugState={list:list,at:0};sugDraw();
}
function sugDraw(){
  var b=$('xSug');if(!b||!sugState)return;
  b.innerHTML=sugState.list.map(function(x,i){
    return '<button type="button" role="option" class="x-sug-i'+(i===sugState.at?' on':'')+'" onmousedown="event.preventDefault()" onclick="sugPick('+i+')">'
      +(x.qr?'⚡ ':'')+'<span class="noi18n"'+dirAttr(x.label)+'>'+esc(x.label)+'</span></button>'}).join('');
  b.classList.remove('hidden');
}
function sugPick(i){
  var ta=$('i-msg'),x=sugState&&sugState.list[i];if(!ta||!x)return;
  ta.value=ta.value.slice(0,x.from)+x.put+ta.value.slice(x.to);
  var p=x.from+x.put.length;sugHide();
  try{ta.focus({preventScroll:true});ta.setSelectionRange(p,p)}catch(e){}
  ta.dispatchEvent(new Event('input',{bubbles:true}));sugHide();
}
function sugKey(e){
  if(!sugState)return;
  var n=sugState.list.length;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();sugState.at=(sugState.at+(e.key==='ArrowDown'?1:n-1))%n;sugDraw()}
  else if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();e.stopPropagation();sugPick(sugState.at)}
  else if(e.key==='Escape'){e.preventDefault();sugHide()}
}

/* ---------- quick replies: kept on this phone only ---------- */
function qrKey(){return 'ourchat_qr_'+(me?me.user:'')}
function qrList(){
  var v=null;try{v=JSON.parse(lsGet(qrKey())||'null')}catch(e){}
  if(!Array.isArray(v))v=[xTr('تمام 👍'),xTr('سأتصل بك بعد قليل'),xTr('أنا في الطريق 🚗')];
  return v.filter(function(t){return typeof t==='string'&&t.trim()}).slice(0,30);
}
function qrSave(l){lsSet(qrKey(),JSON.stringify(l.slice(0,30)))}
function openQuickReplies(pick){
  if(!me)return;
  var l=qrList();
  var h='<p class="x-hint">'+(pick?'اختر جملة لتضعها في الرسالة، ثم اضغط إرسال.':'جمل جاهزة تكتبها بضغطة. في أي محادثة اكتب / في أول السطر لتظهر لك.')+'</p>'
    +'<div class="x-list">'+(l.length?l.map(function(t,i){
      return '<div class="x-li"><button type="button" class="x-li-t noi18n"'+dirAttr(t)+' onclick="qrUse('+i+')">'+esc(t)+'</button>'
        +'<button type="button" class="m-icon-btn" onclick="qrDel('+i+','+(pick?1:0)+')" aria-label="حذف">'+ic('close','svg-ic-sm')+'</button></div>'}).join(''):'<p class="x-hint">لا توجد ردود بعد.</p>')+'</div>'
    +'<div class="x-row"><input id="qrNew" maxlength="300" placeholder="جملة جديدة" autocomplete="off" onkeydown="if(event.key===\'Enter\'){event.preventDefault();qrAdd('+(pick?1:0)+')}">'
    +'<button type="button" class="m-btn" onclick="qrAdd('+(pick?1:0)+')">إضافة</button></div>';
  xSheet('qrSheet','⚡ الردود السريعة',h);
}
function qrUse(i){
  var t=qrList()[i],ta=$('i-msg');if(!t)return;
  if(!activeChat||!ta){if(typeof copyText==='function')copyText(t,'تم النسخ ✓');return}
  hideModal('qrSheet');
  ta.value=ta.value.trim()?ta.value.replace(/\s*$/,' ')+t:t;
  ta.dispatchEvent(new Event('input',{bubbles:true}));
  try{ta.focus({preventScroll:true})}catch(e){}
}
function qrAdd(pick){
  var inp=$('qrNew'),t=inp&&inp.value.replace(/\s+/g,' ').trim();if(!t)return;
  var l=qrList();if(l.indexOf(t)<0)l.push(t);qrSave(l);openQuickReplies(!!pick);
}
function qrDel(i,pick){
  var l=qrList(),t=l.splice(i,1)[0];qrSave(l);openQuickReplies(!!pick);
  toast('حُذفت الجملة','',{action:'تراجع',onAction:function(){
    var b=qrList();b.splice(Math.min(i,b.length),0,t);qrSave(b);
    if($('qrSheet').classList.contains('on'))openQuickReplies(!!pick);
  }});
}

/* =========================================================
   3. Reporting
   ========================================================= */
var REPORT_WHY=[['spam','رسائل مزعجة أو إعلانات'],['abuse','إساءة أو تنمّر'],['sexual','محتوى جنسي أو غير لائق'],['danger','تهديد أو خطر على أحد'],['scam','احتيال أو طلب مال'],['other','سبب آخر']];
var reportCtx=null;
function rowWords(r){
  if(!r)return '';
  var t=r.msg_type||'text';
  if(r.view_once)return '['+xTr('رسالة تُعرض مرة واحدة')+']';
  if(t==='text'||t==='story_reply'||t==='auto')return r._e2eFail?'[🔒]':String(r.text||'');
  return '['+(typeof replySnipOf==='function'?replySnipOf(r):t)+']';
}
function ctxReport(){
  $('ctxMenu').classList.add('hidden');
  var w=ctxMsg;ctxMsg=null;if(!w)return;
  openReport(w.dataset.id,null);
}
function openReport(mid,code){
  if(!me||isGuestMode||!activeChat)return;
  var row=mid?msgRows[mid]:null;
  if(mid&&(!row||isNaN(Number(mid))))return;
  var who=row?shownName(row.from_user):(namesByCode[code]||'');
  reportCtx={chat:activeChat,mid:mid?Number(mid):null,code:code||null,from:row?row.from_user:(code&&userByCode[code])||null,group:!!activeIsGroup};
  var oneToOne=!activeIsGroup&&!isSavedChat(activeChat);
  var h='<p class="x-hint">'+esc(xTr(row?'الإبلاغ عن رسالة من':'الإبلاغ عن'))+' <b class="noi18n">'+esc(who)+'</b></p>'
    +'<div class="x-radios">'+REPORT_WHY.map(function(r,i){return '<label class="x-radio"><input type="radio" name="repWhy" value="'+r[0]+'"'+(i===0?' checked':'')+'> <span>'+esc(r[1])+'</span></label>'}).join('')+'</div>'
    +'<textarea id="repNote" rows="2" maxlength="500" placeholder="ماذا حدث؟ (اختياري)"></textarea>'
    +(oneToOne&&code?'<label class="x-check"><input type="checkbox" id="repBlock" checked> <span>احظره أيضًا</span></label>':'')
    +'<p class="x-hint">'+(row?'سنرسل إلى فريق Our-Chat هذه الرسالة وأربع رسائل قبلها من هذه المحادثة، ليراجعوها. من أبلغت عنه لا يعرف أنك أبلغت.'
      :'سنرسل إلى فريق Our-Chat آخر خمس رسائل منه في هذه المحادثة، ليراجعوها. من أبلغت عنه لا يعرف أنك أبلغت.')+'</p>'
    +'<button type="button" class="m-btn danger lg full" id="repGo" onclick="sendReport()">أرسل البلاغ</button>';
  xSheet('repSheet','🚩 إبلاغ',h);
}
function reportExcerpt(c){
  var rows=Object.keys(msgRows).map(function(k){return msgRows[k]}).filter(function(r){return r&&r.chat_id===c.chat&&isReal(String(r.id))})
    .sort(function(a,b){return inTurn(a,b)});
  var at=c.mid?rows.findIndex(function(r){return Number(r.id)===c.mid}):-1,pick;
  if(at>=0)pick=rows.slice(Math.max(0,at-4),at+1);
  else pick=rows.filter(function(r){return r.from_user===c.from}).slice(-5);
  return pick.map(function(r){
    return '['+(r.created_at||'')+'] '+(r.from_user===me.user?'(reporter) ':'')+shownName(r.from_user,chatGroup(c.chat))+': '+rowWords(r).slice(0,500);
  }).join('\n').slice(0,3000);
}
async function sendReport(){
  var c=reportCtx;if(!c||!me||needsNet())return;
  var why=(document.querySelector('input[name="repWhy"]:checked')||{}).value||'other';
  var note=($('repNote')||{}).value||'',blk=$('repBlock')&&$('repBlock').checked;
  var btn=$('repGo');if(btn)btn.disabled=true;
  var r;
  try{r=await db.rpc('report_abuse',{p_chat:c.chat,p_mid:c.mid,p_target_code:c.mid?null:c.code,p_reason:why,p_note:note,p_excerpt:reportExcerpt(c)})}catch(e){r={error:e}}
  if(btn)btn.disabled=false;
  if(r.error){toast(/too_many/.test(String(r.error.message||''))?'أرسلت بلاغات كثيرة اليوم. حاول غدًا.':'لم أستطع إرسال البلاغ، حاول مرة أخرى','err');return}
  hideModal('repSheet');reportCtx=null;
  toast('وصل البلاغ، شكرًا لك ✓','ok');
  var code=c.code||(c.from&&codeByUser[c.from]);
  if(blk&&code&&typeof setBlock==='function')setBlock(code,true);
}

/* =========================================================
   4. Messages that go later
   ========================================================= */
var schedCount={};
function openSchedule(){
  if(!activeChat||!me||isGuestMode||isSavedChat(activeChat)||needsNet())return;
  var ta=$('i-msg'),now=new Date(Date.now()+3600000);now.setSeconds(0,0);now.setMinutes(Math.ceil(now.getMinutes()/5)*5);
  var h='<textarea id="schTxt" rows="3" maxlength="6000" placeholder="اكتب الرسالة"></textarea>'
    +'<label class="field-hint" for="schAt">متى تُرسَل؟</label><input id="schAt" type="datetime-local" value="'+xLocalInput(now)+'">'
    +'<label class="field-hint" for="schRep">تكرار</label><select id="schRep"><option value="none">مرة واحدة</option><option value="daily">كل يوم</option><option value="weekly">كل أسبوع</option></select>'
    +'<p class="x-hint">تُرسَل في وقتها حتى لو كان هاتفك مغلقًا. '+(activeIsGroup?'':'تُشفَّر الآن قبل حفظها، فلا يقرؤها أحد غيركما.')+'</p>'
    +'<button type="button" class="m-btn lg full" id="schGo" onclick="schedSave()">⏰ <span>جدولة الرسالة</span></button>'
    +'<button type="button" class="m-btn ghost full" style="margin-top:8px" onclick="schedOpenList()">الرسائل المجدولة في هذه المحادثة</button>';
  xSheet('schSheet','⏰ رسالة مجدولة',h);
  var st=$('schTxt');if(st&&ta&&ta.value.trim())st.value=ta.value;
}
async function schedSave(){
  var chatId=activeChat,t=($('schTxt').value||'').trim(),at=new Date($('schAt').value),rep=$('schRep').value;
  if(!chatId||!t){toast('اكتب الرسالة أولًا','err');return}
  if(isNaN(at.getTime())||at.getTime()<Date.now()+60000){toast('اختر وقتًا بعد دقيقة على الأقل من الآن','err');return}
  if(needsNet())return;
  var btn=$('schGo');btn.disabled=true;
  var sealed,r;
  try{sealed=await E2E.seal(chatId,me.user,'text',t)}catch(e){btn.disabled=false;toast('لم أستطع تشفير الرسالة الآن، حاول بعد قليل','err');return}
  try{r=await db.rpc('sched_add',{p_chat:chatId,p_text:sealed,p_preview:null,p_at:at.toISOString(),p_repeat:rep,p_mentions:mentionsFor(chatId,t)})}catch(e){r={error:e}}
  btn.disabled=false;
  if(r.error){toast(/too_many/.test(String(r.error.message||''))?'عندك ٥٠ رسالة مجدولة، وهذا هو الحد.':'لم أستطع جدولة الرسالة، حاول مرة أخرى','err');return}
  hideModal('schSheet');
  var ta=$('i-msg');if(ta&&ta.value.trim()===t&&chatId===activeChat){ta.value='';ta.dispatchEvent(new Event('input',{bubbles:true}));if(typeof clearDraft==='function')clearDraft()}
  toast(xTr('ستُرسَل')+' '+xWhen(at.toISOString())+' ✓','ok');
  schedRefresh(chatId);
}
async function schedRows(chatId){
  var r;try{r=await db.rpc('sched_list',{p_chat:chatId})}catch(e){r={error:e}}
  if(r.error||!Array.isArray(r.data))return null;
  return Promise.all(r.data.map(async function(x){
    var w=x.text;
    if(E2E.isLocked(w)){try{w=await E2E.openSealed(x.chat_id,me.user,'text',w)}catch(e){w='🔒'}}
    return {id:x.id,at:x.send_at,rep:x.repeat,text:w};
  }));
}
async function schedRefresh(chatId){
  if(!chatId||!me||isGuestMode||isSavedChat(chatId)||String(chatId).indexOf('call')===0)return;
  var l=await schedRows(chatId);if(!l)return;
  schedCount[chatId]=l.length;if(chatId===activeChat)schedPill();
}
function schedPill(){
  var p=$('schPill'),n=activeChat&&schedCount[activeChat]||0;
  if(!p){var bar=$('fmtBar');if(!bar)return;bar.insertAdjacentHTML('beforebegin','<button type="button" id="schPill" class="x-pill hidden" onclick="schedOpenList()"></button>');p=$('schPill')}
  p.classList.toggle('hidden',!n);
  if(n)p.innerHTML='⏰ <span>'+esc(xTr(n===1?'رسالة مجدولة':'رسائل مجدولة'))+'</span> <b>'+esc(arDigits(n))+'</b>';
}
async function schedOpenList(){
  var chatId=activeChat;if(!chatId||needsNet())return;
  var l=await schedRows(chatId);
  if(!l){toast('لم أستطع قراءة الرسائل المجدولة، حاول مرة أخرى','err');return}
  schedCount[chatId]=l.length;schedPill();
  var rep={none:'',daily:'كل يوم',weekly:'كل أسبوع'};
  var h=l.length?'<div class="x-list">'+l.map(function(x){
    return '<div class="x-li"><div class="x-li-t"><small>⏰ '+esc(xWhen(x.at))+(rep[x.rep]?' · <span>'+esc(rep[x.rep])+'</span>':'')+'</small>'
      +'<div class="noi18n"'+dirAttr(x.text)+'>'+esc(String(x.text).slice(0,300))+'</div></div>'
      +'<button type="button" class="m-icon-btn" onclick="schedDel('+Number(x.id)+')" aria-label="حذف">'+ic('trash','svg-ic-sm')+'</button></div>'}).join('')+'</div>'
    :'<p class="x-hint">لا توجد رسائل مجدولة في هذه المحادثة.</p>';
  h+='<button type="button" class="m-btn tonal full" style="margin-top:10px" onclick="hideModal(\'schList\');openSchedule()">➕ <span>رسالة مجدولة جديدة</span></button>';
  xSheet('schList','⏰ الرسائل المجدولة',h);
}
async function schedDel(id){
  if(!(await uiConfirm('تحذف هذه الرسالة المجدولة؟','لن تُرسَل.','احذفها',true)))return;
  var r;try{r=await db.rpc('sched_del',{p_id:id})}catch(e){r={error:e}}
  if(r.error){toast('لم أستطع الحذف، حاول مرة أخرى','err');return}
  schedOpenList();
}

/* =========================================================
   5. The reply that goes by itself
   ========================================================= */
var autoNow=null;
async function openAutoReply(){
  if(!me||isGuestMode||needsNet())return;
  var r;try{r=await db.rpc('auto_reply_get')}catch(e){r={error:e}}
  if(r.error||!r.data){toast('لم أستطع فتح الرد الآلي الآن، حاول بعد قليل','err');return}
  var a=autoNow=r.data,mode=a.away_until?'until':(a.away_from!=null?'hours':'always');
  function hm(m){m=m==null?0:m;return xPad(Math.floor(m/60))+':'+xPad(m%60)}
  var until=a.away_until?xLocalInput(new Date(a.away_until)):xLocalInput(new Date(Date.now()+86400000));
  var h='<div class="set-row"><div><div class="sr-txt">رسالة الغياب</div><div class="sr-sub">تصل لمن يراسلك وأنت غير متاح</div></div>'
      +'<label class="switch" aria-label="رسالة الغياب"><input type="checkbox" id="arAway"'+(a.away_on?' checked':'')+'><span></span></label></div>'
    +'<textarea id="arAwayTx" aria-label="رسالة الغياب" rows="2" maxlength="500" placeholder="أنا مشغول الآن، سأرد عليك لاحقًا."></textarea>'
    +'<div class="x-radios">'
      +'<label class="x-radio"><input type="radio" name="arWhen" value="always"'+(mode==='always'?' checked':'')+'> <span>طوال الوقت</span></label>'
      +'<label class="x-radio"><input type="radio" name="arWhen" value="hours"'+(mode==='hours'?' checked':'')+'> <span>كل يوم من الساعة</span> <input type="time" id="arFrom" value="'+hm(a.away_from==null?1380:a.away_from)+'"> <span>إلى</span> <input type="time" id="arTo" value="'+hm(a.away_to==null?420:a.away_to)+'"></label>'
      +'<label class="x-radio"><input type="radio" name="arWhen" value="until"'+(mode==='until'?' checked':'')+'> <span>حتى</span> <input type="datetime-local" id="arUntil" value="'+until+'"></label>'
    +'</div>'
    +'<div class="set-row"><div><div class="sr-txt">رسالة ترحيب</div><div class="sr-sub">لمن يراسلك أول مرة</div></div>'
      +'<label class="switch" aria-label="رسالة ترحيب"><input type="checkbox" id="arGreet"'+(a.greet_on?' checked':'')+'><span></span></label></div>'
    +'<textarea id="arGreetTx" aria-label="رسالة ترحيب" rows="2" maxlength="500" placeholder="أهلًا بك! شكرًا لرسالتك، سأرد قريبًا."></textarea>'
    +'<p class="x-hint">يعمل في المحادثات الثنائية فقط، ومرة واحدة لكل شخص كل ست ساعات. لا يُرسَل إذا رددت بنفسك قبل قليل. يرسله الخادم وأنت غير متصل، لذلك لا يُشفَّر، ويظهر عليه «رد آلي».</p>'
    +'<button type="button" class="m-btn lg full" id="arGo" onclick="saveAutoReply()">حفظ</button>';
  xSheet('arSheet','🤖 الرد الآلي',h);
  $('arAwayTx').value=a.away_text||'';$('arGreetTx').value=a.greet_text||'';
}
async function saveAutoReply(){
  var on=$('arAway').checked,gon=$('arGreet').checked,at=$('arAwayTx').value.trim(),gt=$('arGreetTx').value.trim();
  var when=(document.querySelector('input[name="arWhen"]:checked')||{}).value||'always';
  if(on&&!at){at=xTr('أنا مشغول الآن، سأرد عليك لاحقًا.')}
  if(gon&&!gt){gt=xTr('أهلًا بك! شكرًا لرسالتك، سأرد قريبًا.')}
  function mins(v){var m=/^(\d{1,2}):(\d{2})/.exec(v||'');return m?Math.min(1439,(+m[1])*60+(+m[2])):null}
  var from=null,to=null,until=null;
  if(when==='hours'){from=mins($('arFrom').value);to=mins($('arTo').value);if(from==null||to==null||from===to){toast('اختر وقتين مختلفين','err');return}}
  if(when==='until'){var u=new Date($('arUntil').value);if(isNaN(u.getTime())||u.getTime()<Date.now()){toast('اختر وقتًا في المستقبل','err');return}until=u.toISOString()}
  var tz='Asia/Dubai';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||tz}catch(e){}
  if(needsNet())return;
  var btn=$('arGo');btn.disabled=true;var r;
  try{r=await db.rpc('auto_reply_set',{p_away_on:on,p_away_text:at,p_away_from:from,p_away_to:to,p_away_until:until,p_tz:tz,p_greet_on:gon,p_greet_text:gt})}catch(e){r={error:e}}
  btn.disabled=false;
  if(r.error){toast('لم أستطع الحفظ، حاول مرة أخرى','err');return}
  hideModal('arSheet');autoNow=r.data;autoSetupLine();
  toast(on||gon?'الرد الآلي يعمل ✓':'الرد الآلي متوقف ✓','ok');
}
function autoSetupLine(){
  var s=$('xAutoSub');if(!s)return;
  s.textContent=xTr(autoNow&&(autoNow.away_on||autoNow.greet_on)?'يعمل الآن':'رسالة غياب وترحيب، وجمل جاهزة');
}
function autoSettingsSetup(){
  var ax=$('axProfile');if(!ax||$('xAutoSec'))return;
  ax.insertAdjacentHTML('beforebegin','<section class="prof-sec" id="xAutoSec"><div class="sec-h">🤖 الرد الآلي والردود السريعة</div>'
    +'<div class="look-hint" id="xAutoSub">رسالة غياب وترحيب، وجمل جاهزة</div>'
    +'<button type="button" class="m-btn tonal full" onclick="openAutoReply()">🤖 <span>الرد الآلي</span></button>'
    +'<button type="button" class="m-btn ghost full" style="margin-top:8px" onclick="openQuickReplies(false)">⚡ <span>الردود السريعة</span></button>'
    +'<button type="button" class="m-btn ghost full" style="margin-top:8px" onclick="openPhrases()">💬 <span>ردود على عبارات</span></button></section>');
}

/* =========================================================
   5b. A reply to a phrase: «السلام عليكم» gets «وعليكم السلام» by itself.
   The words of a chat are locked, and the server cannot read them, so this phone reads and answers, while the app is open or
   behind another app. The list is kept on this phone. What it sends starts with an unseen mark (PHR_MARK): the app shows «رد آلي»
   over it, and never answers a message that has it, so two phones that answer each other stop after one reply.
   No more than PHR_HOUR replies in a chat in an hour, the same phrase once in PHR_SAME, and nothing to a message older than 10 minutes.
   ========================================================= */
var PHR_MARK='\u2063',PHR_HOUR=3,PHR_SAME=2*3600000,phrSent={};
var PHR_START=[['السلام عليكم','وعليكم السلام ورحمة الله وبركاته'],['سلام عليكم','وعليكم السلام'],['صباح الخير','صباح النور'],['مساء الخير','مساء النور'],['جمعة مباركة','علينا وعليك، جمعة طيبة'],['عيد مبارك','وعليك، كل عام وأنت بخير']];
function phrKey(){return 'ourchat_phr_'+(me?me.user:'')}
function phrGet(){
  var o=null;try{o=JSON.parse(lsGet(phrKey())||'null')}catch(e){}
  if(!o||!Array.isArray(o.list))o={on:false,groups:false,list:PHR_START.map(function(p){return {a:p[0],b:p[1]}})};
  return o;
}
function phrSave(o){lsSet(phrKey(),JSON.stringify({on:!!o.on,groups:!!o.groups,list:o.list.slice(0,40)}))}
/* the same words however they are written: no short vowels, one alef, no marks around them */
function phrNorm(s){
  return String(s||'').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
}
function phrMatch(list,text){
  var t=phrNorm(text);if(!t)return null;
  for(var i=0;i<list.length;i++){
    var a=phrNorm(list[i].a);
    if(a&&(t===a||t.indexOf(a+' ')===0))return list[i];     // the phrase, or the phrase and more after it
  }
  return null;
}
function phrHear(m){
  if(!me||isGuestMode||!m||m.from_user===me.user||m._e2eFail)return;
  var t=m.msg_type||'text';if(t!=='text'&&t!=='story_reply')return;
  var txt=String(m.text||'');if(!txt||txt.charAt(0)===PHR_MARK)return;
  var chat=m.chat_id,grp=chat.indexOf('group_')===0;
  if(isSavedChat(chat)||m.view_once)return;
  var o=phrGet();if(!o.on||grp&&!o.groups)return;
  if(grp){var g=chatGroup(chat);if(!g||isCallCode(g.code))return}
  else if(typeof isBlockedUser==='function'&&isBlockedUser(m.from_user))return;
  var at=Date.parse(m.created_at);if(!(at>serverNow()-600000))return;
  var r=phrMatch(o.list,txt);if(!r||!String(r.b||'').trim())return;
  var now=Date.now(),log=(phrSent[chat]||[]).filter(function(x){return now-x.at<PHR_SAME});phrSent[chat]=log;
  if(log.filter(function(x){return now-x.at<3600000}).length>=PHR_HOUR||log.some(function(x){return x.a===r.a}))return;
  log.push({a:r.a,at:now});
  // another phone of this account may answer too, or they answer by hand: wait a moment, and send only if nothing of theirs came after it
  setTimeout(function(){
    var last=chatMeta[chat];
    if(!me||last&&last.from_user===me.user&&Date.parse(last.created_at)>=at)return;
    sendTextMessage(PHR_MARK+String(r.b).trim(),chat,null,null,false);
  },1200+Math.random()*2500);
}
/* the words of a message, with «رد آلي» over it when it was a reply to a phrase */
function phrTag(txt){return String(txt||'').charAt(0)===PHR_MARK?'<div class="auto-tag">🤖 <span>رد آلي</span></div>':''}
function openPhrases(){
  if(!me||isGuestMode)return;
  var o=phrGet();
  var h='<div class="set-row"><div><div class="sr-txt">الرد على عبارات</div><div class="sr-sub">يرد وحده حين يكتب أحد عبارة من القائمة</div></div>'
      +'<label class="switch" aria-label="الرد على عبارات"><input type="checkbox" id="phrOn"'+(o.on?' checked':'')+' onchange="phrSet()"><span></span></label></div>'
    +'<div class="set-row"><div><div class="sr-txt">في المجموعات أيضًا</div><div class="sr-sub">يرد على من يكتبها في المجموعة</div></div>'
      +'<label class="switch" aria-label="في المجموعات أيضًا"><input type="checkbox" id="phrGrp"'+(o.groups?' checked':'')+' onchange="phrSet()"><span></span></label></div>'
    +'<input id="phrA" class="phr-in" maxlength="60" placeholder="إذا كتب…" aria-label="إذا كتب">'
    +'<div class="x-row"><input id="phrB" class="phr-in" maxlength="300" placeholder="أرد بـ…" aria-label="أرد بـ"><button type="button" class="m-btn" onclick="phrAdd()">أضف</button></div>'
    +'<div class="x-list" id="phrList">'+o.list.map(function(p,i){
      return '<div class="x-li"><div class="x-li-t"><small>إذا كتب</small><span class="noi18n" dir="auto">'+esc(p.a)+'</span><small class="phr-out">أرد</small><span class="noi18n" dir="auto">'+esc(p.b)+'</span></div>'
        +'<button type="button" class="m-icon-btn" onclick="phrDel('+i+')" aria-label="احذف">'+ic('close')+'</button></div>'}).join('')+'</div>'
    +'<p class="x-hint">يرد هذا الهاتف ما دام التطبيق مفتوحًا أو في الخلفية، لأن الرسائل مشفرة ولا يقرؤها الخادم. القائمة محفوظة في هذا الهاتف. يظهر على الرد «رد آلي»، ولا يرد على رد آلي، ولا أكثر من ثلاث مرات في المحادثة في الساعة.</p>';
  xSheet('phrSheet','💬 ردود على عبارات',h);
}
function phrSet(){var o=phrGet();o.on=$('phrOn').checked;o.groups=$('phrGrp').checked;phrSave(o);if(o.on)toast('الرد على العبارات يعمل ✓','ok')}
function phrAdd(){
  var a=$('phrA').value.replace(/\s+/g,' ').trim(),b=$('phrB').value.replace(/\s+/g,' ').trim();
  if(!a||!b){toast('اكتب العبارة والرد','err');return}
  if(!phrNorm(a)){toast('اكتب كلمات في العبارة','err');return}
  var o=phrGet();o.list=o.list.filter(function(p){return phrNorm(p.a)!==phrNorm(a)});o.list.unshift({a:a,b:b});phrSave(o);openPhrases();
}
function phrDel(i){
  var o=phrGet(),p=o.list.splice(i,1)[0];phrSave(o);openPhrases();
  toast('حُذفت العبارة','',{action:'تراجع',onAction:function(){var b=phrGet();b.list.splice(Math.min(i,b.list.length),0,p);phrSave(b);if($('phrSheet').classList.contains('on'))openPhrases()}});
}

/* =========================================================
   6. Meetings in a group
   ========================================================= */
var EV_ANS=['سأحضر','ربما','لن أحضر'],EV_PIC=['✅','🤔','❌'];
function openEventCreator(){
  if(!activeChat||!activeIsGroup||!me||isGuestMode||needsNet())return;
  var d=new Date(Date.now()+86400000);d.setHours(18,0,0,0);
  var h='<label class="field-hint" for="evT">العنوان</label><input id="evT" maxlength="200" placeholder="مثال: عشاء العائلة" autocomplete="off">'
    +'<label class="field-hint" for="evAt">الموعد</label><input id="evAt" type="datetime-local" value="'+xLocalInput(d)+'">'
    +'<label class="field-hint" for="evPl">المكان (اختياري)</label><input id="evPl" maxlength="150" placeholder="مثال: بيت الجد" autocomplete="off">'
    +'<label class="field-hint" for="evNo">ملاحظة (اختياري)</label><textarea id="evNo" rows="2" maxlength="500"></textarea>'
    +'<p class="x-hint">يختار كل عضو: سأحضر أو ربما أو لن أحضر. ويصل تذكير للمجموعة قبل الموعد بساعة.</p>'
    +'<button type="button" class="m-btn lg full" id="evGo" onclick="sendEvent()">📅 <span>إرسال الموعد</span></button>';
  xSheet('evSheet','📅 موعد جديد',h);
}
async function sendEvent(){
  var chatId=activeChat,t=$('evT').value.replace(/\s+/g,' ').trim(),at=new Date($('evAt').value),pl=$('evPl').value.replace(/\s+/g,' ').trim(),no=$('evNo').value.trim();
  if(!chatId||!activeIsGroup||!me)return;
  if(!t){toast('اكتب عنوان الموعد','err');return}
  if(isNaN(at.getTime())||at.getTime()<Date.now()){toast('اختر موعدًا في المستقبل','err');return}
  if(needsNet())return;
  var ev={at:at.toISOString()};if(pl)ev.place=pl;if(no)ev.note=no;
  var text='📅 '+t+'\n🗓 '+xWhen(ev.at)+(pl?'\n📍 '+pl:'')+'\n'+EV_ANS.map(function(x){return '• '+x}).join('\n');
  var btn=$('evGo');btn.disabled=true;var r;
  try{r=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:text,delivered:false,msg_type:'poll',poll:{q:t,o:EV_ANS,m:false,ev:ev}}).select().single()}catch(e){r={error:e}}
  btn.disabled=false;
  if(r.error||!r.data){toast('لم أستطع إرسال الموعد، حاول مرة أخرى','err');return}
  hideModal('evSheet');
  playSentSound(chatId);
  if(activeChat===chatId&&typeof onMsgInsert==='function')onMsgInsert(r.data);
}
function evBodyHTML(x,sender,meta){
  var p=pollOf(x),ev=p.ev||{},v=pollVotes(x),counts=[0,0,0],mine=(me&&Array.isArray(v[me.user]))?v[me.user][0]:-1,eid=esc(x.id);
  Object.keys(v).forEach(function(k){var a=v[k];if(Array.isArray(a)&&a.length&&a[0]>=0&&a[0]<3)counts[a[0]]++});
  var past=Date.parse(ev.end||ev.at)+3600000*(ev.end?0:2)<Date.now(),closed=!!p.closed,off=closed||past||x._pending;
  var tag=closed?'أُلغي الموعد أو أُغلق':past?'انتهى الموعد':'موعد';
  var h=sender+'<div class="poll ev'+(off?' closed':'')+'">'
    +'<div class="poll-tag">📅 <span>'+esc(tag)+'</span></div>'
    +'<div class="poll-q noi18n"'+dirAttr(p.q)+'>'+esc(p.q)+'</div>'
    +'<div class="ev-when">🗓 '+esc(xWhen(ev.at))+'</div>'
    +(ev.place?'<a class="ev-place noi18n" href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(ev.place)+'" target="_blank" rel="noopener noreferrer"'+dirAttr(ev.place)+'>📍 '+esc(ev.place)+'</a>':'')
    +(ev.note?'<div class="ev-note noi18n"'+dirAttr(ev.note)+'>'+esc(ev.note)+'</div>':'')
    +'<div class="ev-opts">'+EV_ANS.map(function(a,i){
      return '<button type="button" class="ev-opt'+(mine===i?' on':'')+'"'+(off?' disabled':'')+' onclick="pollVote('+jsq(x.id)+','+i+')" aria-pressed="'+(mine===i?'true':'false')+'">'
        +'<span>'+EV_PIC[i]+'</span><span>'+esc(a)+'</span><b>'+esc(arDigits(counts[i]))+'</b></button>'}).join('')+'</div>'
    +'<div class="poll-foot"><button type="button" class="poll-link" onclick="pollShowVoters('+jsq(x.id)+')"'+(counts[0]+counts[1]+counts[2]?'':' disabled')+'>من سيحضر؟</button>'
    +(past?'':'<button type="button" class="poll-link" onclick="evToCalendar('+jsq(x.id)+')">أضف إلى تقويمي</button>')
    +(!closed&&!past&&!x._pending&&pollCanClose(x)?'<button type="button" class="poll-link" onclick="pollClose('+jsq(x.id)+')">إغلاق الموعد</button>':'')
    +'</div></div>';
  return h+meta;
}
function evIcsDate(iso){return new Date(iso).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')}
function evIcsText(s){return String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[,;]/g,function(c){return '\\'+c})}
function evToCalendar(id){
  var row=msgRows[id],p=pollOf(row),ev=p&&p.ev;if(!ev)return;
  var end=ev.end||new Date(Date.parse(ev.at)+3600000).toISOString();
  var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Our chat//EN','BEGIN:VEVENT','UID:ourchat-'+row.id+'@musabeh113.github.io','DTSTAMP:'+evIcsDate(new Date().toISOString()),
    'DTSTART:'+evIcsDate(ev.at),'DTEND:'+evIcsDate(end),'SUMMARY:'+evIcsText(p.q)].concat(ev.place?['LOCATION:'+evIcsText(ev.place)]:[],ev.note?['DESCRIPTION:'+evIcsText(ev.note)]:[],
    ['BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY','DESCRIPTION:'+evIcsText(p.q),'END:VALARM','END:VEVENT','END:VCALENDAR']).join('\r\n');
  var url=URL.createObjectURL(new Blob([ics],{type:'text/calendar'})),a=document.createElement('a');
  a.href=url;a.download='event.ics';document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url)},30000);
}
/* the reminder that the server writes an hour before: «⏰ title», the time, the meeting's number */
function evremHTML(x,sender,sp,meta){
  var l=String(x.text||'').split('\n'),title=l[0].replace(/^⏰\s*/,''),at=l[1],mid=/^\d+$/.test(l[2]||'')?l[2]:'';
  return sender+'<div class="evrem"><b>⏰ <span>تذكير بموعد</span></b>'
    +'<div class="noi18n"'+dirAttr(title)+'>'+esc(title)+'</div>'
    +(at&&!isNaN(Date.parse(at))?'<small>'+esc(xWhen(at))+'</small>':'')
    +(mid?'<button type="button" class="poll-link" onclick="jumpToMsg('+jsq(mid)+')">عرض الموعد</button>':'')+'</div>'+sp+meta;
}
/* A welcome that the server says in a group when somebody comes in (supabase: 20270102130000_group_welcome.sql) */
function welcomeHTML(x,sender,sp,meta){
  return sender+'<div class="auto-tag">👋 <span>ترحيب المجموعة</span></div><span class="txt">'+linkifyText(String(x.text||''))+'</span>'+sp+meta;
}
/* The button under «قواعد المجموعة», for the managers */
function welcomeRow(g,after,show){
  var b=$('gpWb');
  if(!b&&after){
    b=document.createElement('button');b.id='gpWb';b.type='button';
    b.innerHTML=ic('chat')+'<span class="gpI"><b>رسالة الترحيب</b><span class="gpM">تظهر في المجموعة لكل من يدخل</span></span>';
    after.insertAdjacentElement('afterend',b);
  }
  if(!b)return;
  b.onclick=function(){openWelcome(g.id)};
  b.classList.toggle('hidden',!show);
}
var welGid=null;
async function openWelcome(gid){
  if(!me||isGuestMode||needsNet())return;
  var r;try{r=await db.rpc('group_welcome_get',{p_gid:String(gid)})}catch(e){r={error:e}}
  if(r.error||!r.data){toast('لم أستطع فتح رسالة الترحيب الآن، حاول بعد قليل','err');return}
  welGid=gid;
  var h='<div class="set-row"><div><div class="sr-txt">رحّب بمن يدخل</div><div class="sr-sub">رسالة في المجموعة باسم من دخل، مرة في اليوم لكل شخص</div></div>'
      +'<label class="switch" aria-label="رحّب بمن يدخل"><input type="checkbox" id="welOn"'+(r.data.on?' checked':'')+'><span></span></label></div>'
    +'<textarea id="welTx" aria-label="رسالة الترحيب" rows="3" maxlength="300" placeholder="أهلًا {الاسم}! سعداء بك معنا."></textarea>'
    +'<p class="x-hint">اكتب {الاسم} حيث تريد أن يظهر اسم من دخل. الرسالة تظهر للجميع، ولا تنبّه هواتفهم.</p>'
    +'<button type="button" class="m-btn lg full" id="welGo" onclick="saveWelcome()">حفظ</button>';
  xSheet('welSheet','رسالة الترحيب',h);
  $('welTx').value=r.data.text||'';
}
async function saveWelcome(){
  var on=$('welOn').checked,t=$('welTx').value.trim();
  if(on&&!t)t=xTr('أهلًا {الاسم}! سعداء بك معنا.');
  if(needsNet()||welGid==null)return;
  var btn=$('welGo');btn.disabled=true;var r;
  try{r=await db.rpc('group_welcome_set',{p_gid:String(welGid),p_on:on,p_text:t})}catch(e){r={error:e}}
  btn.disabled=false;
  if(r.error){toast('لم أستطع الحفظ، حاول مرة أخرى','err');return}
  hideModal('welSheet');toast(on?'رسالة الترحيب تعمل ✓':'رسالة الترحيب متوقفة ✓','ok');
}
function autoHTML(x,sender,sp,meta){
  return sender+'<div class="auto-tag">🤖 <span>رد آلي</span></div><span class="txt">'+linkifyText(String(x.text||''))+'</span>'+sp+meta;
}

/* =========================================================
   7. Link cards
   ========================================================= */
// Kept on the phone, so that the cards are there without internet. Not for a message that disappears: its link goes with it. Signing out clears it (offline.js).
var LP_CACHE='ourchat_links',lpMem=null,lpBusy=0,lpWait=[],lpT=null;
lsDel('ourchat_lp');     // the list before v151, which kept those links too
function lpStore(){if(!lpMem){try{lpMem=JSON.parse(lsGet(LP_CACHE)||'{}')||{}}catch(e){lpMem={}}}return lpMem}
function lpKeep(u,v,once){
  var s=lpStore(),k=Object.keys(s);s[u]=Object.assign({at:Date.now()},v);if(once)s[u].once=1;
  if(k.length>300)k.sort(function(a,b){return (s[a].at||0)-(s[b].at||0)}).slice(0,k.length-250).forEach(function(x){delete s[x]});
  lsSet(LP_CACHE,JSON.stringify(s,function(u,v){return v&&v.once?undefined:v}));
}
function firstLink(t){
  var m=/(https?:\/\/[^\s<>"']+)/i.exec(String(t||''));if(!m)return '';
  var u=m[1].replace(/[.,!?؛،)\]]+$/,'');return u.length<=500?u:'';
}
function lpSlot(t,once){
  var u=firstLink(t);if(!u||isGuestMode)return '';
  return '<div class="lp" data-lp="'+esc(u)+'"'+(once?' data-once="1"':'')+'></div>';
}
function lpCard(u,v){
  var host='';try{host=new URL(u).hostname.replace(/^www\./,'')}catch(e){}
  return '<a class="lp-card" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'
    +(v.t?'<b class="noi18n"'+dirAttr(v.t)+'>'+esc(v.t)+'</b>':'')
    +(v.d?'<small class="noi18n"'+dirAttr(v.d)+'>'+esc(v.d)+'</small>':'')
    +'<span class="noi18n">🔗 '+esc(v.s||host)+'</span></a>';
}
function lpSoon(){clearTimeout(lpT);lpT=setTimeout(lpHydrate,60)}
function lpHydrate(){
  var box=$('msgs');if(!box)return;
  box.querySelectorAll('.lp:not(.lp-done)').forEach(function(el){
    var u=el.getAttribute('data-lp'),c=lpStore()[u];el.classList.add('lp-done');
    if(c&&Date.now()-(c.at||0)<7*86400000){if(c.t||c.d)el.innerHTML=lpCard(u,c);return}
    if(isOffline())return;
    lpWait.push([u,el]);
  });
  lpNext();
}
async function lpNext(){
  while(lpBusy<2&&lpWait.length){
    var j=lpWait.shift(),u=j[0],once=j[1].hasAttribute('data-once');
    var c=lpStore()[u];if(c&&Date.now()-(c.at||0)<7*86400000){lpFill(u);continue}
    lpBusy++;
    (async function(u,once){
      var r=null;
      try{r=await Promise.race([db.functions.invoke('link-preview',{body:{url:u}}),new Promise(function(ok){setTimeout(function(){ok(null)},9000)})])}catch(e){}
      lpBusy--;
      var d=r&&r.data;
      if(d&&d.ok)lpKeep(u,{t:String(d.t||'').slice(0,160),d:String(d.d||'').slice(0,300),s:String(d.s||'').slice(0,60)},once);
      else if(d&&d.ok===false&&d.error!=='busy')lpKeep(u,{t:'',d:''},once);
      lpFill(u);lpNext();
    })(u,once);
  }
}
function lpFill(u){
  var c=lpStore()[u];if(!c||!(c.t||c.d))return;
  document.querySelectorAll('#msgs .lp').forEach(function(el){if(el.getAttribute('data-lp')===u&&!el.firstChild)el.innerHTML=lpCard(u,c)});
}

/* =========================================================
   8. Admins and stopped accounts (supabase: my_status). One small question when the app opens.
      An admin's phone then downloads the reports page (js/admin.js). Nobody else downloads it.
   ========================================================= */
var myStatus=null,banShown=false;
async function statusCheck(again){
  if(!me||isGuestMode||typeof db==='undefined')return;
  var r;try{r=await db.rpc('my_status')}catch(e){return}
  if(!r||r.error||!r.data||!me)return;
  myStatus=r.data;
  if(myStatus.ban&&(!banShown||again))showBanned(myStatus.ban);
  if(!myStatus.admin)return;
  if(window.Admin)Admin.start(myStatus);
  else loadScript([fileUrl('js/admin.js')],function(){if(window.Admin)Admin.start(myStatus)});
}
function showBanned(b){
  banShown=true;
  var until=b&&b.until,h='<p class="x-hint">'+esc(xTr(until?'أوقف فريق Our-Chat حسابك مؤقتًا بعد بلاغ عنه. لا تستطيع إرسال الرسائل أو نشر حالة حتى':'أوقف فريق Our-Chat حسابك نهائيًا بعد بلاغ عنه، لأنه خالف قواعد البرنامج. لا تستطيع إرسال الرسائل أو نشر حالة.'))
    +(until?' <b class="noi18n">'+esc(xWhen(until))+'</b>':'')+'</p>'
    +'<p class="x-hint">تستطيع قراءة محادثاتك القديمة.</p>'
    +'<button type="button" class="m-btn lg full" onclick="hideModal(\'banSheet\')">حسنًا</button>'
    +'<button type="button" class="m-btn ghost full" style="margin-top:8px" onclick="hideModal(\'banSheet\');doLogout()">تسجيل الخروج</button>';
  xSheet('banSheet','⛔ حسابك موقوف',h);
}

/* =========================================================
   Hooks into the rest of the app
   ========================================================= */
(function(){
  /* each time a chat opens: how many messages wait to go later */
  if(typeof onChatOpenedSafety==='function'){
    var was=onChatOpenedSafety;
    window.onChatOpenedSafety=function(){var r=was.apply(this,arguments);try{sugHide();schedPill();schedRefresh(activeChat)}catch(e){}return r};
  }
  function ready(){fmtBarSetup();autoSettingsSetup()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
})();
