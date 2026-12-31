/* ---------- «📊 تصويت» in groups ----------
   A poll is a group message (msg_type 'poll'). Its "poll" holds {q, o:[answers], m: more than one},
   and "poll_votes" holds {member: [answer numbers]}. Votes change only through vote_poll on the server,
   so everyone sees the same count; the maker (or the group owner) can end it with close_poll.
   The message text is a plain summary, so an older copy of the app still shows the question. */
var POLL_MAX=10;
function pollOf(x){var p=x&&x.poll;return (p&&typeof p==='object'&&Array.isArray(p.o)&&p.o.length>=2)?p:null}
function pollVotes(x){var v=x&&x.poll_votes;return (v&&typeof v==='object'&&!Array.isArray(v))?v:{}}
function pollQuestion(m){var p=pollOf(m);if(p)return String(p.q||'');return String((m&&m.text)||'').split('\n')[0].replace(/^📊\s*/,'').trim()}
function pollCanClose(x){return !!(me&&x&&(x.from_user===me.user||(activeIsGroup&&typeof isOwner==='function'&&isOwner())))}

/* the bubble */
function pollBodyHTML(x,sender,meta){
  var p=pollOf(x),v=pollVotes(x),n=p.o.length,counts=[],voters=0,mineV=(me&&Array.isArray(v[me.user]))?v[me.user]:[],closed=!!p.closed,eid=esc(x.id);
  for(var i=0;i<n;i++)counts.push(0);
  Object.keys(v).forEach(function(k){var a=v[k];if(!Array.isArray(a)||!a.length)return;voters++;a.forEach(function(c){if(c>=0&&c<n)counts[c]++})});
  var max=Math.max.apply(null,counts.concat([1]));
  var h=sender+'<div class="poll'+(closed?' closed':'')+'">'
    +'<div class="poll-tag">📊 <span>'+(closed?'انتهى التصويت':'تصويت')+'</span></div>'
    +'<div class="poll-q noi18n"'+dirAttr(p.q)+'>'+esc(p.q)+'</div>'
    +'<div class="poll-how">'+(closed?'النتيجة النهائية':(p.m?'يمكنك اختيار أكثر من جواب':'اختر جوابًا واحدًا'))+'</div>';
  p.o.forEach(function(o,i){
    var on=mineV.indexOf(i)>=0,pct=voters?Math.round(counts[i]*100/voters):0,top=closed&&counts[i]>0&&counts[i]===max;
    h+='<button type="button" class="poll-opt'+(on?' on':'')+(top?' top':'')+'"'+(closed||x._pending?' disabled':'')+' onclick="pollVote('+jsq(x.id)+','+i+')" aria-pressed="'+(on?'true':'false')+'">'
      +'<span class="po-box" aria-hidden="true">'+(on?'✓':'')+'</span>'
      +'<span class="po-txt noi18n"'+dirAttr(o)+'>'+esc(o)+'</span>'
      +'<span class="po-n">'+esc(arDigits(counts[i]))+'</span>'
      +'<span class="po-bar" style="width:'+pct+'%"></span></button>';
  });
  h+='<div class="poll-foot"><button type="button" class="poll-link" onclick="pollShowVoters('+jsq(x.id)+')"'+(voters?'':' disabled')+'>'
    +esc(voters?(voters===1?'صوت واحد':(arDigits(voters)+' أصوات')):'لا توجد أصوات بعد')+'</button>';
  if(!closed&&!x._pending&&pollCanClose(x))h+='<button type="button" class="poll-link" onclick="pollClose('+jsq(x.id)+')">إنهاء التصويت</button>';
  h+='</div></div>';
  return h+meta;
}

/* voting: one answer, or several when the poll allows it; tapping your answer again takes it back */
var pollBusy={};
async function pollVote(id,i){
  var row=msgRows[id],p=pollOf(row);
  if(!row||!p||!me||p.closed||row._pending||isNaN(Number(id))||pollBusy[id]||needsNet())return;
  var prev=pollVotes(row),cur=Array.isArray(prev[me.user])?prev[me.user].slice():[],next;
  if(p.m){var at=cur.indexOf(i);if(at>=0)cur.splice(at,1);else cur.push(i);cur.sort(function(a,b){return a-b});next=cur}
  else next=(cur.length===1&&cur[0]===i)?[]:[i];
  var nv=Object.assign({},prev);if(next.length)nv[me.user]=next;else delete nv[me.user];
  row.poll_votes=nv;pollRedraw(id);
  try{if(navigator.vibrate)navigator.vibrate(10)}catch(e){}
  pollBusy[id]=true;var r;
  try{r=await db.rpc('vote_poll',{p_id:Number(id),p_choices:next})}catch(e){r={error:e}}
  pollBusy[id]=false;
  var now=msgRows[id];if(!now)return;
  if(r.error){
    now.poll_votes=prev;
    if(/poll_closed/.test(String(r.error.message||r.error))){now.poll=Object.assign({},pollOf(now),{closed:true});toast('انتهى هذا التصويت.','err')}
    else toast('لم أستطع حفظ صوتك، حاول مرة أخرى','err');
    pollRedraw(id);return;
  }
  if(r.data&&typeof r.data==='object'){now.poll_votes=r.data;pollRedraw(id)}
}
function pollRedraw(id){var el=msgEl(id),row=msgRows[id];if(el&&row)el.outerHTML=msgHTML(row,el.classList.contains('cont'),false)}

/* who chose what */
function pollShowVoters(id){
  var row=msgRows[id],p=pollOf(row);if(!p)return;
  var v=pollVotes(row),by=p.o.map(function(){return []});
  Object.keys(v).forEach(function(k){(v[k]||[]).forEach(function(c){if(by[c])by[c].push(k)})});
  var nm=function(k){return (me&&k===me.user)?'<span>أنت</span>':'<bdi class="noi18n">'+esc(shownName(k))+'</bdi>'};
  // An event's answers are the app's own words, so they are shown in the app's language; a poll's are what its maker wrote.
  var ev=!!p.ev&&typeof EV_ANS!=='undefined';
  // The number is dir="ltr": once the words before it were translated, Chrome showed its brackets the wrong way round.
  var h='<div class="poll-voters">'+p.o.map(function(o,i){
    return '<div class="pv-opt">'+(ev&&EV_ANS[i]?'<b>'+(EV_PIC[i]||'')+' '+esc(EV_ANS[i])+'</b>':'<b class="noi18n">'+esc(o)+'</b>')+' <small dir="ltr">('+esc(arDigits(by[i].length))+')</small>'
      +'<div class="pv-names">'+(by[i].length?by[i].map(nm).join('<span>'+listSep()+'</span>'):'<span>لا أحد</span>')+'</div></div>';
  }).join('')+'</div>';
  uiDialog({title:ev?'من سيحضر؟':'نتيجة التصويت',html:h,okText:'تمام',cancelText:false,icon:'info'});
}

/* end the poll (its maker or the group owner): nobody can vote after, the result stays */
async function pollClose(id){
  var row=msgRows[id];if(!row||!pollOf(row)||needsNet())return;
  var ev=!!pollOf(row).ev;
  if(!(await (ev?uiConfirm('هل تغلق الموعد؟','لن يستطيع أحد أن يغيّر جوابه بعد الآن، وتبقى الأجوبة ظاهرة للجميع.','أغلق الموعد',false,'check')
    :uiConfirm('هل تنهي التصويت؟','لن يستطيع أحد التصويت بعد الآن، وتبقى النتيجة ظاهرة للجميع.','أنهِ التصويت',false,'check'))))return;
  var r;try{r=await db.rpc('close_poll',{p_id:Number(id)})}catch(e){r={error:e}}
  if(r.error||!r.data){toast(ev?'لم أستطع إغلاق الموعد، حاول مرة أخرى':'لم أستطع إنهاء التصويت، حاول مرة أخرى','err');return}
  var now=msgRows[id];if(now){now.poll=r.data;pollRedraw(id)}
}

/* making a poll */
function openPollCreator(){
  if(!activeChat||!activeIsGroup||!me||isGuestMode||needsNet())return;
  $('pollQ').value='';$('pollOpts').innerHTML='';$('pollMulti').checked=false;
  pollAddOpt();pollAddOpt();
  showModal('pollModal');
  setTimeout(function(){try{$('pollQ').focus({preventScroll:true})}catch(e){}},90);
}
function pollAddOpt(){
  var box=$('pollOpts'),n=box.querySelectorAll('input').length;if(n>=POLL_MAX)return;
  var row=document.createElement('div');row.className='poll-opt-row';
  row.innerHTML='<input type="text" maxlength="100" placeholder="الجواب '+esc(arDigits(n+1))+'" oninput="pollCheck()" onkeydown="pollOptKey(event,this)">'
    +'<button type="button" class="m-icon-btn" onclick="pollDelOpt(this)" aria-label="حذف هذا الجواب">'+ic('close','svg-ic-sm')+'</button>';
  box.appendChild(row);pollCheck();
  return row.querySelector('input');
}
function pollOptKey(e,inp){
  if(e.key!=='Enter')return;e.preventDefault();
  var all=[].slice.call($('pollOpts').querySelectorAll('input')),at=all.indexOf(inp);
  if(at<all.length-1)all[at+1].focus();else{var nx=pollAddOpt();if(nx)nx.focus()}
}
function pollDelOpt(btn){
  var box=$('pollOpts');if(box.querySelectorAll('input').length<=2)return;
  btn.closest('.poll-opt-row').remove();
  [].slice.call(box.querySelectorAll('input')).forEach(function(inp,i){inp.placeholder='الجواب '+arDigits(i+1)});
  pollCheck();
}
function pollRead(){
  var q=$('pollQ').value.replace(/\s+/g,' ').trim(),seen={},o=[],dup=false;
  [].slice.call($('pollOpts').querySelectorAll('input')).forEach(function(inp){
    var t=inp.value.replace(/\s+/g,' ').trim();if(!t)return;
    var k=t.toLowerCase();if(seen[k]){dup=true;return}seen[k]=1;o.push(t);
  });
  return {q:q,o:o,m:!!$('pollMulti').checked,dup:dup};
}
function pollCheck(){
  var p=pollRead(),box=$('pollOpts'),n=box.querySelectorAll('input').length;
  $('pollAddBtn').classList.toggle('hidden',n>=POLL_MAX);
  [].slice.call(box.querySelectorAll('.poll-opt-row button')).forEach(function(b){b.classList.toggle('hidden',n<=2)});
  $('pollNote').textContent=p.dup?'جوابان متشابهان، غيّر أحدهما.':'';
  $('pollSendBtn').disabled=!(p.q&&p.o.length>=2&&!p.dup);
}
async function sendPoll(){
  var p=pollRead(),chatId=activeChat;
  if(!chatId||!activeIsGroup||!me||!p.q||p.o.length<2||p.dup){pollCheck();return}
  var btn=$('pollSendBtn');btn.disabled=true;
  var text='📊 '+p.q+'\n'+p.o.map(function(x){return '• '+x}).join('\n');
  var r;
  try{r=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:text,delivered:false,msg_type:'poll',poll:{q:p.q,o:p.o,m:p.m}}).select().single()}catch(e){r={error:e}}
  btn.disabled=false;
  if(r.error||!r.data){toast('لم أستطع إرسال التصويت، حاول مرة أخرى','err');return}
  hideModal('pollModal');
  playSentSound(chatId);
  if(activeChat===chatId&&typeof onMsgInsert==='function')onMsgInsert(r.data);
}
