/* =========================================================
   Messages that have not gone yet are kept on this phone, so closing the app does not lose them.
   Words, places and lists are kept from the moment they are sent; files and voice notes once they cannot go, or take long.
   When the app opens again they go by themselves, in the order they were written. What is older than a day waits for a tap,
   because it may not be true any more. One that may have arrived already is looked for first, so nothing goes twice.
   What is in them, words and files alike, is kept locked with a key that was made on this phone and cannot be taken out of it, one
   for each account. Only whose it is, when it was written and in which chat stay open, to put them in order. Signing out throws the
   key away. Where the phone cannot lock, nothing is kept: the message still waits in the open app, as before.
   ========================================================= */
var Unsent=(function(){
  var DAY=86400000,FILE_MAX=25*1024*1024,FILE_COUNT=12,LOCK='ourchat-tab-',TAB=Math.random().toString(36).slice(2,10);
  // Held for as long as this window lives, so another window of the app does not take its messages.
  if(navigator.locks)try{navigator.locks.request(LOCK+TAB,function(){return new Promise(function(){})}).catch(function(){})}catch(e){}

  /* ---------- the notes: one line for each message ---------- */
  function pre(u){return 'unsent_'+u+'|'}
  /* ---------- the lock ---------- */
  var S=window.crypto&&window.crypto.subtle,ENC=new TextEncoder(),DEC=new TextDecoder(),keys={},seq={},dead={};
  function b64(a){var t='',x=new Uint8Array(a),i;for(i=0;i<x.length;i+=32768)t+=String.fromCharCode.apply(null,x.subarray(i,i+32768));return btoa(t)}
  function unb64(t){var b=atob(t),x=new Uint8Array(b.length),i;for(i=0;i<b.length;i++)x[i]=b.charCodeAt(i);return x}
  // The key of this account on this phone, made the first time. Made first and then kept only if there is none yet, in one go,
  // so two windows that ask at the same moment end with the same key.
  function key(u){
    if(!keys[u])keys[u]=(async function(){
      if(!S||!window.indexedDB)throw new Error('no_lock');
      var k=await files('readonly',function(s){return s.get(u)},'keys');if(k)return k;
      k=await S.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      var r=await files('readwrite',function(s){var q=s.get(u);q.onsuccess=function(){if(!q.result)s.put(k,u)};return q},'keys');
      return r||k;
    })();
    keys[u].catch(function(){delete keys[u]});
    return keys[u];
  }
  async function seal(u,id,bytes){var iv=crypto.getRandomValues(new Uint8Array(12));return {iv:iv,b:await S.encrypt({name:'AES-GCM',iv:iv,additionalData:ENC.encode(u+'|'+id)},await key(u),bytes)}}
  async function open(u,id,v){return S.decrypt({name:'AES-GCM',iv:v.iv,additionalData:ENC.encode(u+'|'+id)},await key(u),v.b)}

  function all(u){
    var out=[],i,k,x;
    try{for(i=0;i<localStorage.length;i++){k=localStorage.key(i);if(k&&k.indexOf(pre(u))===0)try{x=JSON.parse(localStorage.getItem(k));if(x&&x.u===u&&x.id&&x.c&&x.k)out.push(x)}catch(e){}}}catch(e){}
    return out;
  }
  // Open: whose, when, which chat and what kind, to find them and put them in order. The rest is locked.
  function write(id,p){
    var f=p.file||p.blob||{},u=me.user,n=seq[id]=(seq[id]||0)+1;
    var head={id:id,u:u,tab:TAB,at:p.at,c:p.chat,k:p.kind,f:p.kept?1:0};
    var body={last:p.last,mt:p.row.msg_type,t:p.text||'',w:p.row.text||'',s:p.storyUrl||'',r:p.reply?{to:p.reply.to,snip:p.reply.snip}:0,v:p.vo?1:0,e:p.sealed||'',
      url:p.url||'',no:p.no?1:0,fn:f.name||'',ft:f.type||'',d:p.dur||0,m:p.mime||''};
    seal(u,id,ENC.encode(JSON.stringify(body))).then(function(x){
      if(seq[id]!==n||dead[id])return;     // a newer line was written, or it went meanwhile
      head.x={iv:b64(x.iv),b:b64(x.b)};head.tab=TAB;
      lsSet(pre(u)+id,JSON.stringify(head));
    }).catch(function(){});
  }
  // A note as it was written: locked, or open if an older version of the app wrote it.
  async function unlock(x){
    if(!x.x)return x;
    var b=JSON.parse(DEC.decode(await open(x.u,x.id,{iv:unb64(x.x.iv),b:unb64(x.x.b)})));
    return Object.assign({},b,{id:x.id,u:x.u,tab:x.tab,at:x.at,c:x.c,k:x.k,f:x.f});
  }
  /* ---------- the files themselves ---------- */
  function files(mode,fn,store){
    store=store||'files';
    return new Promise(function(ok,no){
      var r=indexedDB.open(store==='keys'?'ourchat-unsent-keys':'ourchat-unsent',1);     // apart, so an older window of the app still opens its own
      r.onupgradeneeded=function(){r.result.createObjectStore(store)};
      r.onerror=r.onblocked=function(){no(r.error)};
      r.onsuccess=function(){
        var d=r.result,t,q;
        try{t=d.transaction(store,mode);q=fn(t.objectStore(store))}catch(e){d.close();no(e);return}
        t.oncomplete=function(){d.close();ok(q&&q.result)};
        t.onerror=t.onabort=function(){d.close();no(t.error)};
      };
    });
  }
  function remove(u,id,hasFile){
    dead[id]=1;lsDel(pre(u)+id);
    if(hasFile)files('readwrite',function(s){return s.delete(id)}).catch(function(){});
  }

  /* ---------- while a message is being sent (chat.js, checklist.js) ---------- */
  // Just written. If it is being sent once more, it keeps the time it was first written.
  function keep(id){
    var p=pendingPayloads[id],was=sendingAgain;if(!p||!me||isGuestMode)return;
    var m=chatMeta[p.chat],isFile=p.kind==='file'||p.kind==='voice';
    p.again=!!was;p.at=was&&was.at||serverNow();p.last=was&&was.last!=null?was.last:(m&&Number(m.id)||0);p.back=!!(was&&was.back);p.auto=!!(was&&was.auto);
    if(!isFile)write(id,p);
    else if(was&&was.kept)keepFile(id);
    else setTimeout(function(){if(pendingPayloads[id]===p)keepFile(id)},4000);
  }
  function keepFile(id){
    var p=pendingPayloads[id],b=p&&(p.file||p.blob),u=me&&me.user;
    if(!b||p.kept||p.adopted||!u||isGuestMode||b.size>FILE_MAX||!window.indexedDB)return;
    if(all(u).filter(function(x){return x.f}).length>=FILE_COUNT)return;
    p.kept=true;
    b.arrayBuffer().then(function(a){return seal(u,id,a)}).then(function(x){
      return files('readwrite',function(s){return s.put(x,id)});
    }).then(function(){
      if(pendingPayloads[id]===p&&!p.adopted&&me&&me.user===u)write(id,p);
      else return files('readwrite',function(s){return s.delete(id)});     // it went in the meantime
    }).catch(function(){p.kept=false});
  }
  // On its way now, locked like this. If the app closes before the answer, this is how we know whether it arrived.
  function onWay(id,sealed){var p=pendingPayloads[id];if(!p||!me||isGuestMode)return;p.sealed=sealed;if(p.kept||p.kind!=='file'&&p.kind!=='voice')write(id,p)}
  // The server said no (not a friend any more, too long): asking again by itself is no use.
  function refused(id){var p=pendingPayloads[id];if(!p||!me||isGuestMode)return;p.no=p.tap=true;p.auto=false;if(p.kept||p.kind!=='file'&&p.kind!=='voice')write(id,p)}
  function drop(id,p){if(me)remove(me.user,id,p&&p.kept)}
  var taken={},wentT=null;
  function went(id,p,row){
    drop(id,p);taken[row.id]=1;
    // the same words, written twice in a row: this row is the first one, not the second
    Object.keys(pendingPayloads).forEach(function(k){var q=pendingPayloads[k];if(q.chat===p.chat&&q.text===p.text&&q.last<row.id){q.last=Number(row.id);if(q.kind!=='file'&&q.kind!=='voice'&&me&&!isGuestMode)write(k,q)}});
    if(p.back){clearTimeout(wentT);wentT=setTimeout(function(){toast('أُرسلت الآن رسائلك التي لم تخرج من قبل ✓','ok')},1200)}
  }
  // It was on its way when the line broke. Gives the row if it arrived, false if it did not, null when nobody can tell now.
  async function arrived(p){
    var r,x;
    try{r=await db.from('messages').select('*').eq('chat_id',p.chat).eq('from_user',me.user).gt('id',p.last||0).gte('created_at',new Date(p.at-120000).toISOString()).order('id',{ascending:false}).limit(100)}catch(e){r=null}
    if(!r||r.error||!r.data)return null;
    x=r.data.filter(function(x){return !taken[x.id]&&(p.url?x.attachment_url===p.url:x.text===p.sealed)})[0];
    if(!x)return false;
    await E2E.openRows([x]);
    return x;
  }

  /* ---------- when the app opens again ---------- */
  // Not those of another window that is still open.
  async function claim(list){
    if(!navigator.locks||!navigator.locks.query)return list;
    var q=await navigator.locks.query(),live={};
    (q.held||[]).forEach(function(l){live[l.name]=1});
    return list.filter(function(x){return x.tab===TAB||!live[LOCK+x.tab]});
  }
  async function revive(x){
    x=await unlock(x);
    var auto=!x.no&&serverNow()-x.at<DAY;
    var p={kind:x.k,chat:x.c,text:x.t,storyUrl:x.s,reply:x.r||null,vo:!!x.v,at:x.at,last:x.last,sealed:x.e,url:x.url,no:!!x.no,kept:!!x.f,back:true,failed:true,auto:auto,tap:!auto};
    p.row={id:x.id,chat_id:x.c,from_user:me.user,text:x.w,msg_type:x.mt,delivered:false,created_at:new Date().toISOString(),_failed:true};
    if(x.v)p.row.view_once=true;
    if(x.s)p.row.attachment_url=x.s;
    if(x.r){p.row.reply_to=String(x.r.to);p.row.reply_snip=x.r.snip}
    if(x.f){
      var b=await files('readonly',function(s){return s.get(x.id)});if(!b)return null;
      if(!(b instanceof Blob))b=new Blob([await open(x.u,x.id,b)],{type:x.ft||''});
      if(x.k==='voice'){p.blob=b;p.dur=x.d;p.mime=x.m}else p.file=new File([b],x.fn||'file',{type:x.ft});
      if(x.mt!=='file'){p.localUrl=URL.createObjectURL(b);p.row.attachment_url=p.localUrl}else p.row.attachment_url='#';
    }
    return p;
  }
  var busy=false;
  async function restore(){
    if(busy||!me||isGuestMode)return;
    var u=me.user,list=all(u).filter(function(x){return !pendingPayloads[x.id]}),i,x,p,n=0;
    if(!list.length)return;
    busy=true;
    try{
      var mine=async function(){list=await claim(list);list.forEach(function(x){x.tab=TAB;if(lsGet(pre(u)+x.id))lsSet(pre(u)+x.id,JSON.stringify(x))})};
      if(navigator.locks)await navigator.locks.request('ourchat-unsent',mine);else await mine();     // one window at a time
      list.sort(function(a,b){return a.at-b.at});
      for(i=0;i<list.length;i++){
        x=list[i];
        try{p=serverNow()-x.at<30*DAY?await revive(x):null}catch(e){p=null}
        if(!me||me.user!==u)return;
        if(!p)remove(u,x.id,x.f);
        else if(!pendingPayloads[x.id]&&lsGet(pre(u)+x.id)){pendingPayloads[x.id]=p;n++}
      }
      if(n){showUnsent();renderChatSidebarSoon();retryFailedSends()}
    }catch(e){}finally{busy=false}
  }
  // Signing out: the next person on this phone finds nothing.
  function clear(u){
    all(u).forEach(function(x){remove(u,x.id,x.f)});
    delete keys[u];if(window.indexedDB)files('readwrite',function(s){return s.delete(u)},'keys').catch(function(){});
  }
  function count(){return Object.keys(pendingPayloads).filter(function(k){return pendingPayloads[k].failed&&!pendingPayloads[k].adopted}).length}
  // The newest one of a chat that could not go, for its line in the list of chats.
  function inChat(chat){var k=Object.keys(pendingPayloads),i=k.length,p;while(i--){p=pendingPayloads[k[i]];if(p.chat===chat&&p.failed&&!p.adopted)return p.row}return null}
  return {keep:keep,keepFile:keepFile,onWay:onWay,refused:refused,drop:drop,went:went,arrived:arrived,restore:restore,clear:clear,count:count,inChat:inChat};
})();
