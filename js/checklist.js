/* ===== قائمة التحقق (checklist) =====
   A checklist is a message: msg_type 'checklist', its content a sealed JSON
   {t:title, items:[...]} — sealed/unsealed exactly like a location message.
   Ticking is SHARED when the server supports it: each person's ticked indexes are
   kept on the message in cl_ticks {user id:[indexes]}, changed only through the
   cl_set RPC, so both sides see what the other ticked (it rides the same realtime
   path as poll votes). Indexes carry no item text, so the server learns nothing
   readable. If the cl_set RPC isn't there yet, ticking falls back to this device
   only (localStorage), so an older/un-migrated server still works. */
(function(){
  var CL_MAX_ITEMS=20, CL_STORE='ourchat.cl.';
  var clShareOff=false;   // flips true if the server has no cl_set RPC → local-only
  var clBusy={};          // msgId → true while our own toggle is in flight

  function clKey(id){return CL_STORE+String(id)}
  function clGetChecked(id){
    try{var a=JSON.parse(localStorage.getItem(clKey(id))||'[]');return Array.isArray(a)?a.map(Number):[]}catch(e){return []}
  }
  function clSetChecked(id,arr){
    try{localStorage.setItem(clKey(id),JSON.stringify(arr.slice(0,CL_MAX_ITEMS)))}catch(e){}
  }

  // The shared ticks map on a message row, or null if the server/row has none yet.
  function clSharedMap(row){var v=row&&row.cl_ticks;return (v&&typeof v==='object'&&!Array.isArray(v))?v:null}
  function clHasShared(row){return !clShareOff && !!clSharedMap(row)}
  // My ticked indexes: from the shared map when present, else from this device.
  function clMyChecked(msgId,row){
    var m=clHasShared(row)?clSharedMap(row):null;
    if(m){var mine=m[me&&me.user];return Array.isArray(mine)?mine.map(Number):[]}
    return clGetChecked(msgId);
  }
  // Repaint one message fully from its current row (used after a tick or an incoming update).
  function clRedrawMsg(msgId){
    if(typeof msgEl!=='function'||typeof msgHTML!=='function')return;
    var el=msgEl(msgId),row=(typeof msgRows!=='undefined')&&msgRows[msgId];
    if(el&&row)el.outerHTML=msgHTML(row,el.classList.contains('cont'),false);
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

  // Who else (not me) ticked index i, from the shared map → list of display names.
  function clOthersFor(map,i){
    var out=[];if(!map)return out;
    Object.keys(map).forEach(function(u){
      if(me&&u===me.user)return;
      var arr=map[u];if(Array.isArray(arr)&&arr.indexOf(i)>=0){
        out.push(isGuestName(u)?shownName(u):namesByUser[u]||'صديقك');
      }
    });
    return out;
  }
  function clOtherBadge(names){
    if(!names.length)return '';
    var t=names.length===1?('✓ '+esc(names[0])):('✓ '+esc(arDigits(names.length)));
    return '<span class="cl-other" title="'+esc(names.join(listSep()))+'">'+t+'</span>';
  }

  /* Build the bubble body for one checklist message. Shows my ticks (tap to toggle)
     and, when ticks are shared, a small mark on each item the other side ticked. */
  function checklistHTML(msgId,cl,mine,row){
    var set=clMyChecked(msgId,row),sset={};set.forEach(function(i){sset[i]=1});
    var map=clHasShared(row)?clSharedMap(row):null;
    var items=cl.items||[],done=0;
    var idArg=String(msgId).replace(/['\\]/g,'\\$&');
    var rows=items.map(function(it,i){
      var on=!!sset[i];if(on)done++;
      var others=map?clOtherBadge(clOthersFor(map,i)):'';
      return '<button type="button" class="cl-item'+(on?' on':'')+'" data-i="'+i+'" onclick="checklistToggle(\''+idArg+'\','+i+')" aria-pressed="'+(on?'true':'false')+'">'
        +'<span class="cl-box">'+ic(on?'checkCircle':'circle','svg-ic-sm')+'</span>'
        +'<span class="cl-it-tx noi18n"'+dirAttr(it)+'>'+esc(it)+'</span>'+others+'</button>';
    }).join('');
    return '<div class="cl-card" data-cl="'+esc(String(msgId))+'">'
      +'<div class="cl-ttl">'+ic('doneAll','svg-ic-sm')+(cl.t?'<span class="cl-ttl-tx noi18n"'+dirAttr(cl.t)+'>'+esc(cl.t)+'</span>':'<span class="cl-ttl-tx">قائمة تحقق</span>')+'</div>'
      +'<div class="cl-items">'+rows+'</div>'
      +'<div class="cl-prog"><span class="noi18n">'+arDigits(done)+' / '+arDigits(items.length)+'</span></div></div>';
  }

  async function checklistToggle(msgId,idx){
    idx=Number(idx);
    var row=(typeof msgRows!=='undefined')&&msgRows[msgId];
    var numeric=/^[0-9]+$/.test(String(msgId));
    // Shared path: message is on the server, sharing not disabled, and we're not already mid-toggle.
    if(numeric && !clShareOff && typeof db!=='undefined' && me && !clBusy[msgId]){
      if(needsNet())return;
      var cur=clMyChecked(msgId,row),at=cur.indexOf(idx),next=cur.slice();
      if(at>=0)next.splice(at,1);else next.push(idx);
      // optimistic: show it now
      if(row){var m=clSharedMap(row)||{};m[me.user]=next;row.cl_ticks=m}
      clSetChecked(msgId,next); // keep the local copy in step too
      clRedrawMsg(msgId);
      clBusy[msgId]=true;
      var r;
      try{r=await db.rpc('cl_set',{p_id:Number(msgId),p_checked:next})}catch(e){r={error:e}}
      clBusy[msgId]=false;
      if(r&&!r.error){
        if(row&&r.data&&typeof r.data==='object')row.cl_ticks=r.data;
        clRedrawMsg(msgId);
        return;
      }
      // RPC missing (server not migrated yet) → fall back to device-only from now on.
      var em=String((r&&r.error&&(r.error.message||r.error.code||r.error))||'');
      if(/cl_set|function|PGRST202|does not exist|not found|404/i.test(em)){
        clShareOff=true;
        if(row)delete row.cl_ticks;
        clRedrawMsg(msgId);
        return;
      }
      // a real error (e.g. not_allowed): revert
      if(row){var m2=clSharedMap(row)||{};m2[me.user]=cur;row.cl_ticks=m2}
      clSetChecked(msgId,cur);
      clRedrawMsg(msgId);
      if(typeof toast==='function')toast('تعذّر حفظ العلامة، حاول مرة أخرى','err');
      return;
    }
    // Local-only path (pending message, or server without sharing).
    var s=clGetChecked(msgId),a2=s.indexOf(idx);
    if(a2>=0)s.splice(a2,1);else s.push(idx);
    clSetChecked(msgId,s);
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
    pendingPayloads[tmpId]={kind:'checklist',text:payload,chat:chatId,row:row};
    Unsent.keep(tmpId);
    if(chatId===activeChat){appendMsg(row,true);playSentSound(chatId)}
    if(mustWait(tmpId))return;
    pingPresence();
    var sealed;
    try{sealed=await E2E.seal(chatId,me.user,'checklist',payload)}catch(e){sealFailed(tmpId,e);return}
    Unsent.onWay(tmpId,sealed);
    var ins;
    try{ins=await db.from('messages').insert({chat_id:chatId,from_user:me.user,text:sealed,delivered:false,msg_type:'checklist'}).select().single()}catch(e){ins={error:e}}
    if(!pendingPayloads[tmpId])return;
    if(ins.error||!ins.data){markFailed(tmpId);sendBlockNote(ins,tmpId);return}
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
