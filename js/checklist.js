/* ===== قائمة التحقق (checklist) =====
   A checklist is just a message: msg_type 'checklist', its content a sealed JSON
   {t:title, items:[...]} — sealed and unsealed exactly like a location message, so
   it rides the same E2EE as every other message and needs no new table.
   Ticking is per-device: each phone remembers which items it checked in localStorage
   (keyed by the message id), because the client has no UPDATE right on messages. So a
   tick is a private note-to-self on that device, never shared or stored on the server. */
(function(){
  var CL_MAX_ITEMS=20, CL_STORE='ourchat.cl.';

  function clKey(id){return CL_STORE+String(id)}
  function clGetChecked(id){
    try{var a=JSON.parse(localStorage.getItem(clKey(id))||'[]');return Array.isArray(a)?a.map(Number):[]}catch(e){return []}
  }
  function clSetChecked(id,arr){
    try{localStorage.setItem(clKey(id),JSON.stringify(arr.slice(0,CL_MAX_ITEMS)))}catch(e){}
  }

  /* An incoming checklist's text is already unsealed by the time it reaches render. */
  function parseChecklist(t){
    try{
      var o=JSON.parse(t);
      if(o&&typeof o.t==='string'&&Array.isArray(o.items)){
        var items=o.items.filter(function(x){return typeof x==='string'}).slice(0,CL_MAX_ITEMS);
        return {t:o.t,items:items};
      }
    }catch(e){}
    return null;
  }

  /* Build the bubble body for one checklist message, honouring this device's ticks. */
  function checklistHTML(msgId,cl,mine){
    var set=clGetChecked(msgId),sset={};set.forEach(function(i){sset[i]=1});
    var items=cl.items||[],done=0;
    var idArg=String(msgId).replace(/['\\]/g,'\\$&');
    var rows=items.map(function(it,i){
      var on=!!sset[i];if(on)done++;
      return '<button type="button" class="cl-item'+(on?' on':'')+'" data-i="'+i+'" onclick="checklistToggle(\''+idArg+'\','+i+')" aria-pressed="'+(on?'true':'false')+'">'
        +'<span class="cl-box">'+ic(on?'checkCircle':'circle','svg-ic-sm')+'</span>'
        +'<span class="cl-it-tx">'+esc(it)+'</span></button>';
    }).join('');
    return '<div class="cl-card" data-cl="'+esc(String(msgId))+'">'
      +'<div class="cl-ttl">'+ic('doneAll','svg-ic-sm')+'<span class="cl-ttl-tx">'+esc(cl.t||'قائمة تحقق')+'</span></div>'
      +'<div class="cl-items">'+rows+'</div>'
      +'<div class="cl-prog"><span class="noi18n">'+arDigits(done)+' / '+arDigits(items.length)+'</span></div></div>';
  }

  function checklistToggle(msgId,idx){
    idx=Number(idx);
    var set=clGetChecked(msgId),at=set.indexOf(idx);
    if(at>=0)set.splice(at,1);else set.push(idx);
    clSetChecked(msgId,set);
    checklistRedraw(msgId);
  }

  /* Repaint every on-screen copy of this checklist in place (no re-fetch, no DB). */
  function checklistRedraw(msgId){
    var set=clGetChecked(msgId),sset={};set.forEach(function(i){sset[i]=1});
    [].slice.call(document.querySelectorAll('.cl-card')).forEach(function(card){
      if(card.getAttribute('data-cl')!==String(msgId))return;
      var items=[].slice.call(card.querySelectorAll('.cl-item')),done=0;
      items.forEach(function(btn){
        var i=Number(btn.getAttribute('data-i')),on=!!sset[i];
        btn.classList.toggle('on',on);
        btn.setAttribute('aria-pressed',on?'true':'false');
        var box=btn.querySelector('.cl-box');
        if(box)box.innerHTML=ic(on?'checkCircle':'circle','svg-ic-sm');
        if(on)done++;
      });
      var prog=card.querySelector('.cl-prog');
      if(prog)prog.innerHTML='<span class="noi18n">'+arDigits(done)+' / '+arDigits(items.length)+'</span>';
    });
  }

  /* ---- composer ---- */
  function clRead(){
    var t=($('clTitle').value||'').replace(/\s+/g,' ').trim(),items=[];
    [].slice.call($('clItems').querySelectorAll('input')).forEach(function(inp){
      var v=inp.value.replace(/\s+/g,' ').trim();if(v)items.push(v);
    });
    return {t:t,items:items};
  }
  function clCheck(){
    var c=clRead(),box=$('clItems'),n=box.querySelectorAll('input').length;
    var add=$('clAddBtn');if(add)add.classList.toggle('hidden',n>=CL_MAX_ITEMS);
    [].slice.call(box.querySelectorAll('.cl-opt-row button')).forEach(function(b){b.classList.toggle('hidden',n<=1)});
    $('clSendBtn').disabled=!(c.t&&c.items.length>=1);
  }
  function clAddItem(){
    var box=$('clItems'),n=box.querySelectorAll('input').length;if(n>=CL_MAX_ITEMS)return null;
    var row=document.createElement('div');row.className='cl-opt-row';
    row.innerHTML='<input type="text" maxlength="100" placeholder="بند '+esc(arDigits(n+1))+'" oninput="clCheck()" onkeydown="clItemKey(event,this)">'
      +'<button type="button" class="m-icon-btn" onclick="clDelItem(this)" aria-label="حذف هذا البند">'+ic('close','svg-ic-sm')+'</button>';
    box.appendChild(row);clCheck();
    return row.querySelector('input');
  }
  function clItemKey(e,inp){
    if(e.key!=='Enter')return;e.preventDefault();
    var all=[].slice.call($('clItems').querySelectorAll('input')),at=all.indexOf(inp);
    if(at<all.length-1)all[at+1].focus();else{var nx=clAddItem();if(nx)nx.focus()}
  }
  function clDelItem(btn){
    var box=$('clItems');if(box.querySelectorAll('input').length<=1)return;
    btn.closest('.cl-opt-row').remove();
    [].slice.call(box.querySelectorAll('input')).forEach(function(inp,i){inp.placeholder='بند '+arDigits(i+1)});
    clCheck();
  }
  function openChecklistCreator(){
    if(!activeChat||!me||isGuestMode)return;
    $('clTitle').value='';$('clItems').innerHTML='';
    clAddItem();clAddItem();clAddItem();
    showModal('clModal');
    setTimeout(function(){try{$('clTitle').focus({preventScroll:true})}catch(e){}},90);
  }

  /* send — mirrors a one-time location message exactly (seal → insert → adopt). */
  async function sendChecklistPayload(c,chatId){
    chatId=chatId||activeChat;
    if(!chatId||!me||!c||!c.t||!c.items||!c.items.length)return;
    var payload=JSON.stringify({t:c.t,items:c.items.slice(0,CL_MAX_ITEMS)});
    var tmpId=newTmpId();
    var row={id:tmpId,chat_id:chatId,from_user:me.user,text:payload,msg_type:'checklist',delivered:false,created_at:new Date().toISOString(),_pending:true};
    pendingPayloads[tmpId]={kind:'checklist',text:payload,chat:chatId};
    if(chatId===activeChat)appendMsg(row,true);
    if(navigator.onLine===false){markFailed(tmpId,false);return}
    pingPresence();
    var sealed;
    try{sealed=await E2E.seal(chatId,me.user,'checklist',payload)}catch(e){if(pendingPayloads[tmpId]){markFailed(tmpId,!!(e&&e.e2eLocked));if(e&&e.e2eLocked)e2eLockedToast()}return}
    var ins;
    try{ins=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:'checklist'}).select().single()}catch(e){ins={error:e}}
    if(!pendingPayloads[tmpId])return;
    if(ins.error||!ins.data){markFailed(tmpId);sendBlockNote(ins);return}
    resolvePending(tmpId,E2E.adopt(ins.data,payload));
  }
  async function sendChecklist(){
    var c=clRead();
    if(!c.t||!c.items.length){clCheck();return}
    var btn=$('clSendBtn');btn.disabled=true;
    hideModal('clModal');
    await sendChecklistPayload(c,activeChat);
    btn.disabled=false;
  }

  // expose
  window.parseChecklist=parseChecklist;
  window.checklistHTML=checklistHTML;
  window.checklistToggle=checklistToggle;
  window.checklistRedraw=checklistRedraw;
  window.openChecklistCreator=openChecklistCreator;
  window.clAddItem=clAddItem;
  window.clItemKey=clItemKey;
  window.clDelItem=clDelItem;
  window.clCheck=clCheck;
  window.sendChecklist=sendChecklist;
  window.sendChecklistPayload=sendChecklistPayload;
})();
