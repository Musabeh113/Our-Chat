/* ---------- تشفير من طرف لطرف للمحادثات الخاصة ----------
   End-to-end encryption for one-to-one chats and "my saved messages".

   - Each account has an ECDH P-256 key pair made on the phone. The private key stays in this
     browser's IndexedDB; only the public key goes to the server (accounts.e2e_pub).
   - Each chat gets its own AES-256-GCM key: ECDH(my private, their public) -> HKDF-SHA-256
     (salt = chat id). Both phones arrive at the same key; the server never can.
   - A locked message is stored as  e2e1.<sender key id>.<other key id>.<iv + ciphertext>
     The chat id, sender and message type are bound in (AAD), so the server can't move a locked
     message to another chat or pass it off as someone else's.
   - Optional: the private key(s) can be saved on the server locked with the person's own
     password (PBKDF2-SHA-256, 600k rounds), or handed to another phone with a one-time code.
   - Typed text, captions and file names are locked. Photos, videos, voice notes and files are
     locked too: each file gets its own random AES-256-GCM key, the file is locked on the phone
     before upload, and its key travels locked with the chat key after "#" in the link.
   All of this is built-in browser crypto (Web Crypto): no extra library, and well under a
   millisecond per message once a chat's key is made. */
var E2E=(function(){
  var V='e2e1',ENC=new TextEncoder(),DEC=new TextDecoder();
  var S=(window.crypto&&window.crypto.subtle)||null;
  var PASS_ITER=600000,LINK_ITER=300000,LINK_MIN=9;
  var acct=null,ring=null,state='off',serverPub=null,initP=null,lastCheck=0,gen=0;
  var ringP=null;                    // this phone's own keys are here: enough to read, whatever the server says
  var pubs={},seen={},peer={},asks={},chatKeys={},plain={},chains={};
  var backup={known:false,has:false,fp:null},backupP=null;
  var listeners=[];

  /* ---- bytes ---- */
  function b64u(u8){var s='';for(var i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
  function unb64u(s){s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
  function rnd(n){return window.crypto.getRandomValues(new Uint8Array(n))}
  async function fpOf(pub){var h=new Uint8Array(await S.digest('SHA-256',unb64u(pub)));return b64u(h).slice(0,11)}

  /* ---- storage on this phone ---- */
  var mem={};
  function memMode(){return !window.indexedDB&&!!window.__E2E_MEM}
  function idb(){return new Promise(function(res,rej){var r=indexedDB.open('ourchat-e2e',1);r.onupgradeneeded=function(){r.result.createObjectStore('ring')};r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}})}
  async function idbGet(k){if(memMode())return mem[k]||null;var d=await idb();return new Promise(function(res,rej){var t=d.transaction('ring','readonly').objectStore('ring').get(k);t.onsuccess=function(){res(t.result||null)};t.onerror=function(){rej(t.error)}})}
  async function idbPut(k,v){if(memMode()){mem[k]=v;return}var d=await idb();return new Promise(function(res,rej){var tx=d.transaction('ring','readwrite');tx.objectStore('ring').put(v,k);tx.oncomplete=function(){res()};tx.onerror=function(){rej(tx.error)}})}
  function saveRing(){return idbPut('ring_'+acct,ring).catch(function(){})}
  // The app opens from this phone, so the keys are asked for as soon as this file is read.
  var ahead={};
  (function(){var u=Offline.noted();if(u&&!memMode()&&window.indexedDB){ahead[u]=idbGet('ring_'+u);ahead[u].catch(function(){})}})();
  function myRing(){
    var a=ahead[acct],now=function(){return idbGet('ring_'+acct)};delete ahead[acct];if(!a)return now();
    return Promise.race([a,new Promise(function(ok,no){setTimeout(no,2500)})]).catch(now);
  }
  // For a recovered key: it must really be kept on this phone before we say it worked.
  async function saveRingStrict(){
    try{await idbPut('ring_'+acct,ring);var back=await idbGet('ring_'+acct);if(!back||!back.keys||Object.keys(ring.keys).some(function(f){return !back.keys[f]}))throw 0}
    catch(e){throw new Error('store_failed')}
  }
  function rev(){return b64u(rnd(9))}
  function lsObj(k){try{return JSON.parse(lsGet(k)||'{}')||{}}catch(e){return {}}}
  function savePubs(){lsSet('ourchat_e2e_pubs_'+acct,JSON.stringify(pubs))}
  function saveSeen(){lsSet('ourchat_e2e_seen_'+acct,JSON.stringify(seen))}

  /* ---- keys ---- */
  async function newKeyPair(){
    var kp=await S.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
    var pub=b64u(new Uint8Array(await S.exportKey('raw',kp.publicKey)));
    return {pub:pub,fp:await fpOf(pub),priv:kp.privateKey};
  }
  function importPub(pub){return S.importKey('raw',unb64u(pub),{name:'ECDH',namedCurve:'P-256'},false,[])}
  function chatKey(chatId,myFp,otherFp,otherPub){
    var ck=chatId+'|'+myFp+'|'+otherFp;
    if(chatKeys[ck])return chatKeys[ck];
    var p=(async function(){
      var pk=await importPub(otherPub);
      var bits=await S.deriveBits({name:'ECDH',public:pk},ring.keys[myFp].priv,256);
      var hk=await S.importKey('raw',bits,'HKDF',false,['deriveKey']);
      var fps=[myFp,otherFp].sort().join('.');
      return S.deriveKey({name:'HKDF',hash:'SHA-256',salt:ENC.encode(chatId),info:ENC.encode('ourchat-e2e1|'+fps)},hk,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    })();
    chatKeys[ck]=p;p.catch(function(){delete chatKeys[ck]});
    return p;
  }
  function aad(chatId,from,type){return ENC.encode('ourchat-e2e1|'+chatId+'|'+from+'|'+(type||'text'))}

  /* ---- which chats ---- */
  function peerOf(chatId){
    if(!me||isGuestMode||!chatId)return null;
    if(chatId===savedMessagesChatId())return {self:true};
    if(chatId.indexOf('group_')===0||chatId.indexOf('saved_')===0)return null;
    var p=chatId.split('_');if(p.length!==2)return null;
    if(p[0]===me.code&&p[1])return {code:p[1]};
    if(p[1]===me.code&&p[0])return {code:p[0]};
    return null;
  }
  // Many messages may need the same key at once, so they share one question. «fresh» means not older than five seconds, and nobody waits
  // longer than that for a question that got no answer: the line may have changed meanwhile.
  function ensurePeer(code,fresh){
    var c=peer[code],now=Date.now(),q=asks[code];
    if(c&&now-c.at<(fresh?5000:120000))return Promise.resolve(c);
    if(!q||now-q.at>5000){
      q=asks[code]={at:now,p:askPeer(code)};
      var fin=function(){if(asks[code]===q)delete asks[code]};q.p.then(fin,fin);
    }
    return q.p;
  }
  async function askPeer(code){
    var c=peer[code];
    var r;try{r=await db.from('accounts').select('code,e2e_pub').eq('code',code).maybeSingle()}catch(e){r={error:e}}
    if(r.error){
      if(c)return c;
      // Can't reach the server: fall back to the key we saw last time, never to "no key".
      var lf=seen[code];if(lf&&pubs[lf])return {pub:pubs[lf],fp:lf,at:0,changed:false};
      return {err:true};
    }
    var pub=(r.data&&r.data.e2e_pub)||null,fp=pub?await fpOf(pub):null;
    var was=c;c={pub:pub,fp:fp,at:Date.now(),changed:!!(was&&was.changed&&was.fp===fp)};peer[code]=c;
    if(pub){
      if(!pubs[fp]){pubs[fp]=pub;savePubs()}
      if(seen[code]&&seen[code]!==fp)c.changed=true;
      if(seen[code]!==fp){seen[code]=fp;saveSeen()}
    }
    return c;
  }
  function mode(chatId){
    var p=peerOf(chatId);if(!p)return 'none';
    if(state==='unsupported'||state==='off')return 'plain';
    if(!p.self){
      var pe=peer[p.code];
      if(pe?!pe.pub:!pubs[seen[p.code]])return pe?'plain':'none';     // not asked yet: the key we saw last time counts, and without one nothing is said
    }
    if(state==='ready')return 'e2e';
    if(state==='needs_key')return 'locked';
    return 'plain';
  }
  function lockedErr(){var e=new Error('e2e_locked');e.e2eLocked=true;return e}
  function retryErr(){var e=new Error('e2e_peer_unknown');e.e2eRetry=true;return e}
  // This phone's own key has not come yet. The message waits for it (chat.js: sealFailed); it never leaves unlocked.
  function noKeyErr(){var e=new Error('e2e_no_key');e.e2eNoKey=true;return e}
  function needKey(){if(state==='needs_key')throw lockedErr();if(state!=='ready')throw noKeyErr()}

  /* ---- lock / open one message ---- */
  async function seal(chatId,from,type,text){
    var p=peerOf(chatId);if(!p||!text)return text;
    await started();
    // Another phone may have started fresh a while ago; look before locking with an old key.
    if(state==='ready'&&Date.now()-lastCheck>300000)await recheck().catch(function(){});
    if(state==='unsupported')return text;
    var otherPub,otherFp;
    if(p.self){needKey();otherFp=ring.cur;otherPub=ring.keys[ring.cur].pub}
    else{
      var pe=await ensurePeer(p.code);
      if(!pe||pe.err)throw state==='off'?noKeyErr():retryErr();
      if(!pe.pub)return text;   // the friend's app has no key: this chat is not locked for anyone
      needKey();
      otherFp=pe.fp;otherPub=pe.pub;
    }
    var myFp=ring.cur,k=await chatKey(chatId,myFp,otherFp,otherPub),iv=rnd(12);
    var ct=new Uint8Array(await S.encrypt({name:'AES-GCM',iv:iv,additionalData:aad(chatId,from,type)},k,ENC.encode(text)));
    var buf=new Uint8Array(12+ct.length);buf.set(iv);buf.set(ct,12);
    return V+'.'+myFp+'.'+otherFp+'.'+b64u(buf);
  }
  // The whole shape, so an old message that just starts with "e2e1." stays readable.
  var LOCK_RE=/^e2e1\.[A-Za-z0-9_-]{11}\.[A-Za-z0-9_-]{11}\.[A-Za-z0-9_-]{38,}$/;
  function isLocked(t){return typeof t==='string'&&LOCK_RE.test(t)}
  // Words we already opened, kept only for exactly the same locked text in the same place.
  function cacheHit(m,raw){var c=m.id!=null&&plain[m.id];return c&&c.r===raw&&c.c===m.chat_id&&c.f===m.from_user&&c.t===(m.msg_type||'text')?c.w:undefined}
  function cachePut(m,raw,w){if(m.id!=null&&String(m.id).indexOf('tmp_')!==0)plain[m.id]={r:raw,c:m.chat_id,f:m.from_user,t:m.msg_type||'text',w:w}}
  // Opens one locked string (a message's words or a file's key) for this chat and sender.
  async function openSealed(chatId,from,type,raw){
    var parts=String(raw).split('.');if(parts.length!==4)throw 0;
    if(ringP)await ringP;
    if(!ring||!me)throw 0;
    var mine=from===me.user,myFp=mine?parts[1]:parts[2],otherFp=mine?parts[2]:parts[1];
    if(!ring.keys[myFp])throw 0;
    var otherPub=ring.keys[otherFp]?ring.keys[otherFp].pub:pubs[otherFp];
    if(!otherPub){var p=peerOf(chatId);if(p&&p.code){var pe=await ensurePeer(p.code,true);if(pe&&pe.fp===otherFp)otherPub=pe.pub}}
    if(!otherPub)throw 0;
    var k=await chatKey(chatId,myFp,otherFp,otherPub),buf=unb64u(parts[3]);
    var pt=await S.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:aad(chatId,from,type)},k,buf.slice(12));
    return DEC.decode(pt);
  }
  // A reply rides inside the (already-sealed) text as: ␞<id>␟<snip>␟<body>. Strip it back out
  // after opening, so the server never sees who replied to whom and no extra column is needed.
  function unwrapReply(m){
    var t=m&&m.text;
    if(typeof t!=='string'||t.charCodeAt(0)!==0x241E)return;
    var i1=t.indexOf('␟',1);if(i1<0)return;
    var i2=t.indexOf('␟',i1+1);if(i2<0)return;
    var rid=t.slice(1,i1);if(!/^[0-9]+$/.test(rid))return;
    m.reply_to=rid;m.reply_snip=t.slice(i1+1,i2);m.text=t.slice(i2+1);
  }
  async function openRow(m){
    if(!m)return m;
    await openMedia(m);
    if(m._e2eFail&&m._e2eRaw){m.text=m._e2eRaw}
    if(!isLocked(m.text)){unwrapReply(m);return m}
    var raw=m.text,hit=cacheHit(m,raw);
    if(hit!==undefined){m.text=hit;m._e2e=true;m._e2eFail=false;delete m._e2eRaw;unwrapReply(m);return m}
    var ok=false,txt='';
    try{txt=await openSealed(m.chat_id,m.from_user,m.msg_type,raw);ok=true}catch(e){}
    m._e2e=true;
    if(ok){m.text=txt;m._e2eFail=false;delete m._e2eRaw;cachePut(m,raw,txt);unwrapReply(m)}
    else{m._e2eRaw=raw;m.text='';m._e2eFail=true}
    return m;
  }
  function openRows(rows){return Promise.all((rows||[]).map(openRow))}
  // Keeps realtime events (new, changed, deleted) in order while each message is opened.
  function queue(key,fn){
    var c=(chains[key]||Promise.resolve()).then(function(){try{return fn()}catch(e){console.error(e)}}).catch(function(e){console.error(e)});
    chains[key]=c;return c;
  }
  function after(key,row,cb){return queue(key,function(){return openRow(row).then(function(){cb(row)})})}
  // After our own insert: the server hands back the locked text; show the words we typed.
  function adopt(row,words){if(row){Kept.put(row,true);if(isLocked(row.text)){cachePut(row,row.text,words);row.text=words;row._e2e=true}else if(words!=null)row.text=words;unwrapReply(row)}return row}

  /* ---- photos, videos, voice notes and files ---- */
  // Each file gets its own random AES-256-GCM key and IV. The file is locked here before upload,
  // so the storage only ever holds scrambled bytes. The file's key, IV and type are locked with
  // the chat key (bound to chat, sender and message type) and kept after "#" in the link.
  var mkCache={},mediaCache={},mediaOrder=[],mediaBytes=0,mediaLoads={},MEDIA_CAP=150*1024*1024;
  var MEDIA_AAD=ENC.encode('ourchat-media1');
  function splitUrl(u){u=String(u||'');var i=u.indexOf('#');return i<0?{base:u,frag:''}:{base:u.slice(0,i),frag:u.slice(i+1)}}
  function mkType(type){return (type||'file')+'#key'}
  // Only types the app shows inline; anything else is handed out as plain bytes (never as a page).
  function safeMime(m,type){
    m=String(m||'').toLowerCase().split(';')[0].trim();
    if(type==='file')return 'application/octet-stream';
    if(/^image\/(jpeg|png|gif|webp|bmp|heic|heif|avif)$/.test(m))return m;
    if(/^(video|audio)\/[a-z0-9.+-]{1,40}$/.test(m))return m;
    return type==='image'?'image/jpeg':'application/octet-stream';
  }
  function bytesOf(blob){return blob.arrayBuffer?blob.arrayBuffer():new Response(blob).arrayBuffer()}
  // Returns null when the chat isn't locked (friend has no key yet): then the file goes as before.
  async function sealMedia(chatId,from,type,blob){
    if(!S||!blob)return null;
    var group=/^group_/.test(String(chatId||''));
    if(!group&&!peerOf(chatId))return null;
    var key=await S.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    var raw=new Uint8Array(await S.exportKey('raw',key)),iv=rnd(12);
    var mk={v:1,k:b64u(raw),iv:b64u(iv),m:safeMime(blob.type,type)};
    var frag;
    if(group){
      // Groups aren't key-exchanged between members yet, so the per-file key rides in the link unsealed.
      // Storage still holds only scrambled bytes: the public URL no longer exposes the raw file.
      frag='u1.'+b64u(ENC.encode(JSON.stringify(mk)));
    }else{
      frag=await seal(chatId,from,mkType(type),JSON.stringify(mk));
      if(!isLocked(frag))return null;
    }
    var ct=await S.encrypt({name:'AES-GCM',iv:iv,additionalData:MEDIA_AAD},key,await bytesOf(blob));
    return {blob:new Blob([ct],{type:'application/octet-stream'}),frag:frag,mk:{k:mk.k,iv:mk.iv,m:mk.m}};
  }
  async function openMedia(m){
    var s=splitUrl(m.attachment_url);
    if(!s.frag)return;
    if(s.frag.indexOf('u1.')===0){
      m._mBase=s.base;
      try{
        var g=JSON.parse(DEC.decode(unb64u(s.frag.slice(3))));
        if(!g||typeof g.k!=='string'||typeof g.iv!=='string')throw 0;
        m._mk={k:g.k,iv:g.iv,m:safeMime(g.m,m.msg_type)};m._mkFail=false;
      }catch(e){m._mk=null;m._mkFail=true}
      return;
    }
    if(!isLocked(s.frag))return;
    m._mBase=s.base;
    var ck=m.chat_id+'|'+m.from_user+'|'+(m.msg_type||'')+'|'+s.frag;
    if(mkCache[ck]){m._mk=mkCache[ck];m._mkFail=false;return}
    try{
      var o=JSON.parse(await openSealed(m.chat_id,m.from_user,mkType(m.msg_type),s.frag));
      if(!o||typeof o.k!=='string'||typeof o.iv!=='string')throw 0;
      m._mk={k:o.k,iv:o.iv,m:safeMime(o.m,m.msg_type)};mkCache[ck]=m._mk;m._mkFail=false;
    }catch(e){m._mk=null;m._mkFail=true}
  }
  function inUse(url){
    try{
      if(typeof vpAudio!=='undefined'&&vpAudio&&vpAudio.src===url)return true;
      var q=String(url).replace(/["\\]/g,'');
      return !!document.querySelector('[src="'+q+'"],[data-src="'+q+'"],[href="'+q+'"]');
    }catch(e){return true}
  }
  function putMedia(base,blob){
    var url=URL.createObjectURL(blob);
    mediaCache[base]={url:url,size:blob.size};mediaOrder.push(base);mediaBytes+=blob.size;
    // Keep memory in check: drop the oldest files that aren't on screen.
    for(var i=0;i<mediaOrder.length-1&&mediaBytes>MEDIA_CAP;){
      var b=mediaOrder[i],c=mediaCache[b];
      if(inUse(c.url)){i++;continue}
      mediaOrder.splice(i,1);delete mediaCache[b];mediaBytes-=c.size;try{URL.revokeObjectURL(c.url)}catch(e){}
    }
    return url;
  }
  function mediaCached(m){var c=m&&m._mk&&m._mBase&&mediaCache[m._mBase];return c?c.url:''}
  // Downloads the scrambled file once, opens it on this phone, and hands back a local link.
  function mediaUrl(m){
    if(!m||!m._mk||!m._mBase||!S)return Promise.reject(new Error('no_key'));
    var base=m._mBase,c=mediaCache[base];
    if(c){var i=mediaOrder.indexOf(base);if(i>=0){mediaOrder.splice(i,1);mediaOrder.push(base)}return Promise.resolve(c.url)}
    if(mediaLoads[base])return mediaLoads[base];
    var mk=m._mk,type=m.msg_type,g=gen;
    var p=(async function(){
      var key=await S.importKey('raw',unb64u(mk.k),{name:'AES-GCM'},false,['decrypt']),pt=null;
      var open=function(b){return S.decrypt({name:'AES-GCM',iv:unb64u(mk.iv),additionalData:MEDIA_AAD},key,b)};
      var ct=await Kept.file(base);
      if(ct)try{pt=await open(ct)}catch(e){Kept.dropFile(base)}     // spoiled: asked for again
      if(!pt){
        if(Offline.on())throw new Error('no_net');
        var res=await fetch(base);if(!res.ok)throw new Error('http');
        ct=await res.arrayBuffer();pt=await open(ct);Kept.addFile(m,base,ct);
      }
      if(stale(g))throw new Error('stale');
      if(mediaCache[base])return mediaCache[base].url;
      return putMedia(base,new Blob([pt],{type:safeMime(mk.m,type)}));
    })();
    mediaLoads[base]=p;
    var fin=function(){if(mediaLoads[base]===p)delete mediaLoads[base]};p.then(fin,fin);
    return p;
  }
  // After our own upload: we still hold the file, so show it without downloading it again.
  function adoptMedia(row,mk,blob,locked){
    if(!row||!mk)return row;
    var s=splitUrl(row.attachment_url);if(!s.frag)return row;
    row._mBase=s.base;row._mk=mk;row._mkFail=false;
    mkCache[row.chat_id+'|'+row.from_user+'|'+(row.msg_type||'')+'|'+s.frag]=mk;
    if(blob&&!mediaCache[s.base])putMedia(s.base,new Blob([blob],{type:safeMime(mk.m,row.msg_type)}));
    if(locked)bytesOf(locked).then(function(b){Kept.addFile(row,s.base,b)},function(){});
    return row;
  }
  function dropMedia(){for(var b in mediaCache){try{URL.revokeObjectURL(mediaCache[b].url)}catch(e){}}mkCache={};mediaCache={};mediaOrder=[];mediaBytes=0;mediaLoads={}}

  /* ---- start, per account ---- */
  function reset(){dropMedia();gen++;acct=null;ring=null;state='off';serverPub=null;initP=ringP=null;pubs={};seen={};peer={};asks={};chatKeys={};plain={};chains={};backup={known:false,has:false,fp:null};backupP=null;lastCheck=0}
  // Each async step checks it still belongs to the same signed-in account.
  function stale(g){return g!==gen}
  // A start that got no answer is tried again by itself: after 15 seconds, then slower and slower, up to 5 minutes.
  // «online», opening a chat and sending a message do not wait for it.
  var againT=null,againN=0,broke=0;
  function againLater(){
    if(againT)return;   // one is waiting already
    againT=setTimeout(function(){againT=null;againN++;if(me&&!isGuestMode&&!initP&&navigator.onLine!==false)init()},Math.min(15000*Math.pow(2,againN),300000));
  }
  // Before a message is locked: wait for the start, and if the last one got no answer ask once more now.
  function started(){return (initP||(state==='off'?init():Promise.resolve())).catch(function(){})}
  function init(){
    if(!me||isGuestMode){if(acct)reset();return Promise.resolve()}
    if(acct===me.user&&initP)return initP;
    var keepRing=(acct===me.user)?ring:null,was=state;if(acct!==me.user)broke=0;
    reset();acct=me.user;ring=keepRing;
    var g=gen,here;
    ringP=new Promise(function(ok){here=ok});
    var p=(async function(){
      if(!S||!(window.indexedDB||window.__E2E_MEM)||!window.TextEncoder){state='unsupported';return}
      pubs=lsObj('ourchat_e2e_pubs_'+acct);seen=lsObj('ourchat_e2e_seen_'+acct);
      if(!ring){var got=null;try{got=await myRing()}catch(e){got=null}if(stale(g))return;ring=got}
      if(!ring)ring={cur:null,keys:{},bk:null};
      if(ring.cur&&ring.keys[ring.cur])state='ready';     // as far as this phone knows. Nothing is locked before the server says so too (started)
      here();
      var r;try{r=await db.from('accounts').select('e2e_pub').eq('code',me.code).maybeSingle()}catch(e){r={error:e}}
      if(stale(g))return;
      if(r.error){
        // Offline: use the key already on this phone. Otherwise try again later.
        if(ring.cur&&ring.keys[ring.cur]){state='ready';lastCheck=0}else{state='off';initP=null}
        return;
      }
      serverPub=(r.data&&r.data.e2e_pub)||null;
      if(serverPub){
        await useServerPub(g);if(stale(g))return;
      }else{
        if(!ring.cur||!ring.keys[ring.cur]){
          var kp=await newKeyPair();if(stale(g))return;
          ring.keys[kp.fp]={pub:kp.pub,priv:kp.priv};ring.cur=kp.fp;
          // Only publish a key this phone can keep (private mode may refuse storage).
          try{await idbPut('ring_'+acct,ring);var back=await idbGet('ring_'+acct);if(!back||!back.keys[kp.fp])throw 0}catch(e){if(stale(g))return;ring={cur:null,keys:{},bk:null};state='unsupported';return}
          if(stale(g))return;
        }
        // Publish only if the account still has no key. If another phone got there first,
        // its key wins and this phone asks to be linked.
        var u;try{u=await db.rpc('init_e2e_pub',{p_pub:ring.keys[ring.cur].pub})}catch(e){u={error:e}}
        if(stale(g))return;
        if(u.error||!u.data){state='off';initP=null;return}
        serverPub=u.data;
        await useServerPub(g);if(stale(g))return;
      }
      lastCheck=Date.now();
    })().catch(function(e){
      if(stale(g))return;console.warn('e2e init',e);
      if(ring&&ring.cur&&serverPub===(ring.keys[ring.cur]||{}).pub){state='ready';return}
      // Not the internet (a silent server is handled above): something this browser cannot do. Asked three times, that is
      // enough; its messages go as they always did there, instead of waiting for a key that will never come.
      if(++broke>2)state='unsupported';else{state='off';initP=null}
    });
    initP=p;p.then(here);
    p.then(function(){
      if(stale(g))return;
      if(initP){clearTimeout(againT);againT=null;againN=0;if(state!=='unsupported')broke=0;changed();return}
      // No answer, as before: there is nothing new to show. Telling the open screen made it ask again at once, without end.
      againLater();if(was!==state)changed();
    });
    return p;
  }
  // The account's published key decides: ready if this phone holds it, otherwise locked.
  async function useServerPub(g){
    var sfp=await fpOf(serverPub);if(stale(g))return;
    if(!pubs[sfp]){pubs[sfp]=serverPub;savePubs()}
    if(ring.keys[sfp]){ring.cur=sfp;state='ready';await saveRing()}
    else{state='needs_key';loadBackupInfo()}
  }
  // Another phone may have started fresh since; look again now and then.
  async function recheck(force){
    if(!me||isGuestMode)return;
    if(!initP){await init();return}
    await initP;
    if((!force&&Date.now()-lastCheck<60000)||state==='unsupported')return;
    var g=gen;lastCheck=Date.now();
    var r;try{r=await db.from('accounts').select('e2e_pub').eq('code',me.code).maybeSingle()}catch(e){return}
    if(r.error||stale(g))return;
    var pub=(r.data&&r.data.e2e_pub)||null;
    if(!pub||pub===serverPub)return;
    serverPub=pub;var was=state;
    await useServerPub(g);if(stale(g))return;
    chatKeys={};
    if(was!==state)changed();
  }
  function onChange(fn){listeners.push(fn)}
  function changed(){listeners.forEach(function(fn){try{fn(state)}catch(e){}})}

  /* ---- locked key boxes: password backup and one-time link ---- */
  async function boxKey(secret,salt,iter){
    var base=await S.importKey('raw',ENC.encode(secret),'PBKDF2',false,['deriveKey']);
    return S.deriveKey({name:'PBKDF2',salt:salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function packBox(kind,key,salt,iter,r){
    var keys=[];
    for(var fp in ring.keys){var j=await S.exportKey('jwk',ring.keys[fp].priv);keys.push({fp:fp,pub:ring.keys[fp].pub,jwk:{kty:j.kty,crv:j.crv,x:j.x,y:j.y,d:j.d}})}
    var iv=rnd(12),body=ENC.encode(JSON.stringify({v:1,cur:ring.cur,keys:keys,pubs:pubs}));
    var ct=new Uint8Array(await S.encrypt({name:'AES-GCM',iv:iv,additionalData:ENC.encode('ourchat-keybox|'+kind)},key,body));
    var buf=new Uint8Array(12+ct.length);buf.set(iv);buf.set(ct,12);
    return JSON.stringify({v:1,r:r,salt:b64u(salt),iter:iter,cf:ring.cur,ct:b64u(buf)});
  }
  async function openBox(str,kind,secret){
    var b=JSON.parse(str),salt=unb64u(b.salt),key=await boxKey(secret,salt,b.iter),buf=unb64u(b.ct);
    var pt=await S.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:ENC.encode('ourchat-keybox|'+kind)},key,buf.slice(12));
    return {data:JSON.parse(DEC.decode(pt)),key:key,salt:salt,iter:b.iter,rev:b.r||null};
  }
  async function absorb(data){
    var n=0;
    for(var i=0;i<(data.keys||[]).length;i++){
      var k=data.keys[i];if(!k||!k.fp||!k.jwk||ring.keys[k.fp])continue;
      var pub=k.pub;if(!pub||(await fpOf(pub))!==k.fp)continue;
      var priv=await S.importKey('jwk',{kty:'EC',crv:'P-256',x:k.jwk.x,y:k.jwk.y,d:k.jwk.d,ext:true},{name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
      ring.keys[k.fp]={pub:pub,priv:priv};n++;
    }
    var ps=data.pubs||{};for(var f in ps){if(!pubs[f]&&typeof ps[f]==='string')pubs[f]=ps[f]}
    savePubs();
    return n;
  }
  // Only says it worked once the key is really kept on this phone.
  async function settle(g){
    if(stale(g))throw new Error('stale');
    var fp=serverPub?await fpOf(serverPub):null,was=state,cur=ring.cur;
    var next=(fp&&ring.keys[fp])?'ready':((!fp&&ring.cur)?'ready':'needs_key');
    if(fp&&ring.keys[fp])ring.cur=fp;
    try{await saveRingStrict()}catch(e){ring.cur=cur;state=was;throw e}
    if(stale(g))throw new Error('stale');
    state=next;chatKeys={};changed();
    return state==='ready';
  }
  function loadBackupInfo(){
    if(backupP)return backupP;
    var g=gen;
    backupP=(async function(){
      var r;try{r=await db.from('e2e_keybox').select('box').eq('kind','backup').maybeSingle()}catch(e){r={error:e}}
      if(stale(g))return backup;
      if(r.error)return backup;
      var nb={known:true,has:!!(r.data&&r.data.box),fp:null};
      if(nb.has){try{nb.fp=JSON.parse(r.data.box).cf||null}catch(e){}}
      var diff=nb.known!==backup.known||nb.has!==backup.has||nb.fp!==backup.fp;
      backup=nb;if(diff)changed();
      return backup;
    })();
    backupP.then(function(){if(!stale(g))backupP=null},function(){if(!stale(g))backupP=null});
    return backupP;
  }
  // Through the server function: replaces a run-out link too, and with "expect" only
  // overwrites the backup if it is still the one this phone saved.
  async function putBox(kind,box,exp,expect){
    return db.rpc('put_e2e_box',{p_kind:kind,p_box:box,p_expires:exp||null,p_expect:expect||null});
  }
  async function saveBackup(pass){
    if(state!=='ready')throw new Error('not_ready');
    var r0=rev(),salt=rnd(16),key=await boxKey(pass,salt,PASS_ITER),box=await packBox('backup',key,salt,PASS_ITER,r0);
    var r=await putBox('backup',box);if(r.error)throw r.error;
    ring.bk={key:key,salt:salt,iter:PASS_ITER,rev:r0};await saveRing();
    backup={known:true,has:true,fp:ring.cur};changed();
  }
  // When a new key is made on a phone that knows the backup password, keep the backup current,
  // but never over a newer backup saved from another phone.
  async function refreshBackup(){
    if(!ring||!ring.bk||!ring.bk.rev||!backup.has)return;
    try{
      var r1=rev(),box=await packBox('backup',ring.bk.key,ring.bk.salt,ring.bk.iter,r1);
      var r=await putBox('backup',box,null,ring.bk.rev);
      if(!r.error&&r.data===true){ring.bk.rev=r1;await saveRing();backup.fp=ring.cur;changed()}
      else if(!r.error){ring.bk=null;await saveRing()}
    }catch(e){}
  }
  async function removeBackup(){
    var r=await db.from('e2e_keybox').delete().eq('kind','backup');if(r.error)throw r.error;
    ring.bk=null;await saveRing();backup={known:true,has:false,fp:null};changed();
  }
  async function restoreBackup(pass){
    var g=gen;
    var r=await db.from('e2e_keybox').select('box').eq('kind','backup').maybeSingle();
    if(r.error)throw r.error;if(!r.data)throw new Error('no_backup');
    var o;try{o=await openBox(r.data.box,'backup',pass)}catch(e){throw new Error('bad_secret')}
    if(stale(g))throw new Error('stale');
    await absorb(o.data);ring.bk={key:o.key,salt:o.salt,iter:o.iter,rev:o.rev};
    return settle(g);
  }
  var LINK_ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function newLinkCode(){var b=rnd(10),s='';for(var i=0;i<10;i++)s+=LINK_ABC[b[i]%31];return s.slice(0,5)+'-'+s.slice(5)}
  function cleanLink(c){return String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O/g,'0').replace(/I|L/g,'1')}
  async function makeLink(){
    if(state!=='ready')throw new Error('not_ready');
    var code=newLinkCode(),salt=rnd(16),key=await boxKey(cleanLink(code),salt,LINK_ITER);
    var box=await packBox('link',key,salt,LINK_ITER,rev()),exp=new Date(Date.now()+LINK_MIN*60000).toISOString();
    var r=await putBox('link',box,exp);if(r.error)throw r.error;
    return {code:code,until:Date.now()+LINK_MIN*60000};
  }
  async function useLink(code){
    var g=gen;
    var r=await db.from('e2e_keybox').select('box').eq('kind','link').maybeSingle();
    if(r.error)throw r.error;if(!r.data)throw new Error('no_link');
    var o;try{o=await openBox(r.data.box,'link',cleanLink(code))}catch(e){throw new Error('bad_secret')}
    if(stale(g))throw new Error('stale');
    await absorb(o.data);
    // Keep the key on this phone first; if that fails the code still works for another try.
    var done=await settle(g);
    // Then remove exactly this code (not a newer one the other phone may have made since).
    if(o.rev)try{await db.rpc('drop_e2e_link',{p_rev:o.rev})}catch(e){}
    return done;
  }
  async function startFresh(){
    if(!S)throw new Error('unsupported');
    var g=gen;
    var kp=await newKeyPair();if(stale(g))throw new Error('stale');
    ring.keys[kp.fp]={pub:kp.pub,priv:kp.priv};
    await idbPut('ring_'+acct,ring);if(stale(g))throw new Error('stale');
    var u=await db.rpc('set_e2e_pub',{p_pub:kp.pub});if(u.error)throw u.error;if(stale(g))throw new Error('stale');
    ring.cur=kp.fp;serverPub=kp.pub;pubs[kp.fp]=kp.pub;savePubs();
    state='ready';await saveRing();chatKeys={};
    await refreshBackup();changed();
    return true;
  }
  // A number both people can compare: the same on both phones only if nobody sits in between.
  async function safetyNumber(code){
    if(state!=='ready')return null;
    var pe=await ensurePeer(code,true);if(!pe||!pe.pub)return null;
    var a=[ring.keys[ring.cur].pub,pe.pub].sort().join('|');
    var h=new Uint8Array(await S.digest('SHA-256',ENC.encode('ourchat-safety|'+a))),out=[];
    for(var i=0;i<4;i++){var n=((h[i*3]<<16)|(h[i*3+1]<<8)|h[i*3+2])%100000;out.push(String(n).padStart(5,'0'))}
    return out.join(' ');
  }

  return {init:init,recheck:recheck,reset:reset,onChange:onChange,
    state:function(){return state},mode:mode,peerOf:peerOf,ensurePeer:ensurePeer,
    seal:seal,openRow:openRow,openSealed:openSealed,sealMedia:sealMedia,mediaUrl:mediaUrl,mediaCached:mediaCached,adoptMedia:adoptMedia,splitUrl:splitUrl,openRows:openRows,after:after,queue:queue,adopt:adopt,isLocked:isLocked,
    backupInfo:function(){return backup},loadBackupInfo:loadBackupInfo,saveBackup:saveBackup,removeBackup:removeBackup,restoreBackup:restoreBackup,
    // --- password-locked blob helpers (used by the encrypted Drive backup) ---
    // The derived key already active on this device (set/restored key backup), or null.
    backupKey:function(){return (ring&&ring.bk&&ring.bk.key)?{key:ring.bk.key,salt:ring.bk.salt,iter:ring.bk.iter}:null},
    keyFromPass:async function(pass){if(!S)throw new Error('unsupported');var salt=rnd(16),key=await boxKey(pass,salt,PASS_ITER);return {key:key,salt:salt,iter:PASS_ITER}},
    encWithKey:async function(info,text){if(!S)throw new Error('unsupported');var iv=rnd(12),ct=new Uint8Array(await S.encrypt({name:'AES-GCM',iv:iv,additionalData:ENC.encode('ourchat-drivebak')},info.key,ENC.encode(text)));var out=new Uint8Array(iv.length+ct.length);out.set(iv);out.set(ct,iv.length);return JSON.stringify({v:1,kind:'drivebak',salt:b64u(info.salt),iter:info.iter,ct:b64u(out)})},
    decText:async function(pass,str){if(!S)throw new Error('unsupported');var b=JSON.parse(str);if(!b||b.kind!=='drivebak')throw new Error('bad_format');var salt=unb64u(b.salt),key=await boxKey(pass,salt,b.iter||PASS_ITER),buf=unb64u(b.ct),pt=await S.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:ENC.encode('ourchat-drivebak')},key,buf.slice(12));return DEC.decode(pt)},
    makeLink:makeLink,useLink:useLink,startFresh:startFresh,safetyNumber:safetyNumber,
    peerChanged:function(code){var c=peer[code];return !!(c&&c.changed)},
    clearPeerChanged:function(code){if(peer[code])peer[code].changed=false},
    _peers:function(){return peer}};
})();

/* ---------- واجهة التشفير ---------- */
function e2eLockedToast(){toast('رسائلك المشفرة مقفلة على هذا الجهاز. افتحها أول.','err',{action:'افتحها',onAction:openE2ESetup})}
// Header lock, the line at the top of the chat, and the banner for a phone without the key.
async function renderE2EChatUi(){
  var chatId=activeChat,lock=$('e2eLock'),bar=$('e2eBannerBar'),kb=$('e2eKeyBar');
  var p=E2E.peerOf(chatId);
  if(!p){if(lock)lock.classList.add('hidden');if(bar)bar.classList.add('hidden');if(kb)kb.classList.add('hidden');drawTop();return}
  paint();
  await E2E.init();
  if(p.code)await E2E.ensurePeer(p.code,true);
  if(activeChat!==chatId)return;
  paint();
  if(E2E.mode(chatId)==='e2e')e2eMaybeOfferBackup();
  function paint(){
    var md=E2E.mode(chatId);
    if(lock)lock.classList.toggle('hidden',md!=='e2e');
    if(bar)bar.classList.toggle('hidden',md!=='locked');
    if(kb){var ch=p.code&&md==='e2e'&&E2E.peerChanged(p.code);kb.classList.toggle('hidden',!ch)}
    drawTop();
  }
}
function e2eNoteHTML(chatId){
  var p=E2E.peerOf(chatId);if(!p)return '';
  var md=E2E.mode(chatId);
  if(md==='e2e')return '<button type="button" id="e2eNote" class="e2e-note" onclick="openE2EInfo(event)">'
    +(p.self?'🔒 رسائلك المحفوظة مشفرة. لا يستطيع أحد غيرك قراءتها، حتى نحن.':'🔒 الرسائل المكتوبة هنا مشفرة من طرف إلى طرف. لا يستطيع أحد غيركما قراءتها، حتى نحن.')
    +'<small>اضغط لتعرف أكثر</small></button>';
  if(md==='plain'&&p.code&&E2E.state()==='ready')return '<div id="e2eNote" class="e2e-note dim">🔓 ستصبح المحادثة مشفرة عندما يحدّث صديقك التطبيق.</div>';
  return '';
}
function e2eDismissKeyChange(){var p=E2E.peerOf(activeChat);if(p&&p.code)E2E.clearPeerChanged(p.code);var kb=$('e2eKeyBar');if(kb)kb.classList.add('hidden')}
async function openE2EInfo(ev){
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  var p=E2E.peerOf(activeChat),num=null;
  if(p&&p.code)num=await E2E.safetyNumber(p.code);
  var html='<p style="margin:0 0 8px">🔒 تُقفل الرسائل والصور والفيديو والرسائل الصوتية والملفات على هاتفك قبل أن تُرسل، ولا تُفتح إلا على هاتف من ترسل إليه. يحفظها الخادم مقفلة، فلا يستطيع أحد فتحها، حتى صاحب التطبيق.</p>'
    +(p&&p.code?'<p style="margin:0 0 8px">وإذا أردت التأكد أن المفتاح هو فعلًا مفتاح صديقك ولا أحد بينكما، قارنا رقم الأمان في الأسفل وأنتما بجانب بعضكما.</p>':'');
  if(num)html+='<p style="margin:0 0 4px">رقم الأمان بينكما:</p><div class="e2e-num noi18n" dir="ltr">'+esc(num)+'</div>'
    +'<p class="field-hint" style="margin:4px 0 0">إذا أردت التأكد، قارن هذا الرقم مع صديقك وأنتما بجانب بعضكما. إذا كان الرقم نفسه، فلا أحد بينكما.</p>';
  var ok=await uiDialog({title:'المحادثة مشفرة',html:html,okText:'إعدادات التشفير',cancelText:'تمام',icon:'lock'});
  if(ok)toggleMyProfile(true,'settings');
}
function e2eMaybeOfferBackup(){
  if(!me||E2E.state()!=='ready')return;
  var k='ourchat_e2e_offered_'+me.user;if(lsGet(k))return;
  E2E.loadBackupInfo().then(function(b){
    if(!b.known||lsGet(k))return;
    lsSet(k,'1');
    if(b.has)return;
    setTimeout(async function(){
      if(document.querySelector('.modal-backdrop.on'))return;
      var ok=await uiDialog({title:'أصبحت محادثاتك مشفرة 🔒',
        text:'أصبحت رسائلك الخاصة مقفلة بمفتاح على هاتفك، ولا يستطيع أحد قراءتها حتى نحن. هل تريد حفظ المفتاح بكلمة سر؟ لكي تستعيد رسائلك القديمة إذا غيّرت هاتفك.',
        okText:'احفظه بكلمة سر',cancelText:'لاحقًا',icon:'lock'});
      if(ok)e2eAskBackupPass();
    },1200);
  });
}
async function e2eAskBackupPass(change){
  var ok=await uiDialog({title:change?'كلمة سر جديدة للتشفير':'احفظ مفتاحك بكلمة سر',
    html:'<p style="margin:0 0 8px">سنحفظ مفتاحك مقفلًا بكلمة السر هذه. لا نستطيع فتحه بدونها، ولا نستطيع استرجاعها لك إذا نسيتها.</p>'
      +'<label for="e2eP1">كلمة السر (٨ حروف أو أكثر)</label><input id="e2eP1" type="password" autocomplete="new-password" dir="auto">'
      +'<label for="e2eP2">اكتبها مرة أخرى</label><input id="e2eP2" type="password" autocomplete="new-password" dir="auto">',
    okText:'احفظ',cancelText:'إلغاء',icon:'lock'});
  if(!ok)return;
  var a=($('e2eP1')||{}).value||'',b=($('e2eP2')||{}).value||'';
  if($('e2eP1'))$('e2eP1').value='';if($('e2eP2'))$('e2eP2').value='';
  if(a.length<8){toast('كلمة السر لازم تكون ٨ حروف أو أكثر.','err');return e2eAskBackupPass(change)}
  if(a!==b){toast('كلمتا السر غير متطابقتين.','err');return e2eAskBackupPass(change)}
  toast('لحظة، نقفل مفتاحك…');
  try{await E2E.saveBackup(a);toast('حُفظ مفتاحك بكلمة السر ✓','ok')}
  catch(e){toast('لم نستطع حفظه الآن. حاول بعد قليل.','err')}
  renderE2ESettings();
}
async function e2eRemoveBackup(){
  var ok=await uiConfirm('هل تريد إزالة النسخة المحفوظة؟','إذا غيّرت هاتفك بعد ذلك، فلن تُفتح رسائلك المشفرة القديمة إلا من جهاز آخر مربوط.','أزلها',true,'trash');
  if(!ok)return;
  try{await E2E.removeBackup();toast('أُزيلت النسخة ✓','ok')}catch(e){toast('لم نستطع إزالتها الآن.','err')}
  renderE2ESettings();
}
async function e2eShowLink(){
  var r;
  try{r=await E2E.makeLink()}catch(e){toast('لم نستطع تجهيز الرمز الآن. حاول بعد قليل.','err');return}
  await uiDialog({title:'ربط جهاز آخر',
    html:'<p style="margin:0 0 8px">في الجهاز الثاني، ادخل بحسابك واختار «عندي رمز ربط»، واكتب هذا الرمز:</p>'
      +'<div class="e2e-code noi18n" dir="ltr">'+esc(r.code)+'</div>'
      +'<p class="field-hint" style="margin:6px 0 0">الرمز صالح ٩ دقائق فقط. لا ترسله لأحد.</p>',
    okText:'تمام',cancelText:false,icon:'lock'});
}
async function openE2ESetup(){
  await E2E.init();
  if(E2E.state()!=='needs_key'){renderE2EChatUi();return}
  var b=await E2E.loadBackupInfo();
  var html='<p style="margin:0 0 10px">في حسابك رسائل مشفرة، ومفتاحها ليس على هذا الجهاز. كيف تريد فتحها؟</p><div class="e2e-opts">'
    +(b.has?'<button type="button" class="m-btn tonal full" onclick="dlgAnswer(false);e2eAskRestore()">🔑 عندي كلمة سر التشفير</button>':'')
    +'<button type="button" class="m-btn tonal full" onclick="dlgAnswer(false);e2eAskLink()">📱 عندي رمز ربط من جهازي الثاني</button>'
    +'<button type="button" class="m-btn outlined full" onclick="dlgAnswer(false);e2eAskFresh()">✨ ابدأ من جديد على هذا الجهاز</button></div>';
  await uiDialog({title:'افتح رسائلك المشفرة',html:html,okText:'لاحقًا',cancelText:false,icon:'lock'});
}
async function e2eAskRestore(){
  var ok=await uiDialog({title:'كلمة سر التشفير',html:'<label for="e2eRP">اكتب كلمة السر التي حفظت بها مفتاحك</label><input id="e2eRP" type="password" autocomplete="current-password" dir="auto">',okText:'افتح',cancelText:'رجوع',icon:'lock'});
  if(!ok)return openE2ESetup();
  var v=($('e2eRP')||{}).value||'';if($('e2eRP'))$('e2eRP').value='';
  if(!v)return e2eAskRestore();
  toast('لحظة، نفتح مفتاحك…');
  try{var done=await E2E.restoreBackup(v);e2eAfterUnlock(done)}
  catch(e){if(e&&e.message==='bad_secret'){toast('كلمة السر غلط.','err');return e2eAskRestore()}if(e&&e.message==='store_failed'){toast('لم نستطع حفظ المفتاح على هذا الجهاز. إذا كنت في التصفح الخفي فاخرج منه، وحاول مرة أخرى.','err');return}toast('لم نستطع فتحه الآن. حاول بعد قليل.','err')}
}
async function e2eAskLink(){
  var ok=await uiDialog({title:'رمز الربط',html:'<p style="margin:0 0 8px">في جهازك الآخر: حسابي ← الخيارات ← «ربط جهاز آخر»، وسيظهر لك رمز.</p><label for="e2eLC">اكتب الرمز</label><input id="e2eLC" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" placeholder="XXXXX-XXXXX">',okText:'افتح',cancelText:'رجوع',icon:'lock'});
  if(!ok)return openE2ESetup();
  var v=($('e2eLC')||{}).value||'';if($('e2eLC'))$('e2eLC').value='';
  if(!v)return e2eAskLink();
  toast('لحظة، نفتح مفتاحك…');
  try{var done=await E2E.useLink(v);e2eAfterUnlock(done)}
  catch(e){
    if(e&&e.message==='bad_secret'){toast('الرمز غلط.','err');return e2eAskLink()}
    if(e&&e.message==='store_failed'){toast('لم نستطع حفظ المفتاح على هذا الجهاز. إذا كنت في التصفح الخفي فاخرج منه، وحاول مرة أخرى.','err');return}
    if(e&&e.message==='no_link'){toast('لم نجد رمزًا صالحًا. اطلب رمزًا جديدًا من جهازك الآخر.','err');return}
    toast('لم نستطع فتحه الآن. حاول بعد قليل.','err');
  }
}
async function e2eAskFresh(){
  var ok=await uiConfirm('تبدأ من جديد؟','لن تُفتح الرسائل المشفرة القديمة على هذا الجهاز. وإذا كان حسابك مفتوحًا على جهاز آخر، فسيحتاج إلى الربط من جديد لكي يقرأ الرسائل الجديدة.','ابدأ من جديد',true,'lock');
  if(!ok)return openE2ESetup();
  try{await E2E.startFresh();toast('أصبح لديك مفتاح جديد، ورسائلك الجديدة مشفرة ✓','ok');e2eRefreshViews()}
  catch(e){toast('لم نستطع الآن. حاول بعد قليل.','err');return}
  var b=await E2E.loadBackupInfo();
  var save;
  if(b&&b.has){
    save=await uiConfirm('احفظ مفتاحك الجديد بكلمة سر؟','لديك نسخة محفوظة لمفتاحك القديم على الخادم، وحفظ المفتاح الجديد سيحل محلها. بعدها لن تُستعاد رسائلك القديمة من هذه النسخة. أتريد المتابعة؟','احفظ الجديد',true,'lock');
  }else{
    save=await uiDialog({title:'احفظ مفتاحك الجديد 🔑',text:'حتى لا تفقد رسائلك إذا مسحت المتصفح أو غيّرت هاتفك، احفظ المفتاح الجديد بكلمة سر الآن.',okText:'احفظه بكلمة سر',cancelText:'لاحقًا',icon:'lock'});
  }
  if(save)e2eAskBackupPass();
}
function e2eAfterUnlock(done){
  if(done)toast('فُتحت رسائلك المشفرة ✓','ok');
  else toast('فُتحت الرسائل القديمة، لكن مفتاحك الحالي في جهاز آخر. اربطه أو ابدأ من جديد.');
  e2eRefreshViews();
}
function e2eRefreshViews(){
  renderE2ESettings();
  if(typeof loadChatMeta==='function')loadChatMeta().then(function(){if(typeof renderChatSidebarSoon==='function')renderChatSidebarSoon()},function(){});
  if(activeChat&&E2E.peerOf(activeChat)){renderE2EChatUi();if(typeof loadMsgs==='function')loadMsgs({soft:true})}
}
async function renderE2ESettings(){
  var sec=$('e2eSec'),st=$('e2eStatusTxt'),box=$('e2eActs');
  if(!sec||!st||!box)return;
  if(!me||isGuestMode){sec.classList.add('hidden');return}
  sec.classList.remove('hidden');
  await E2E.init();
  var s=E2E.state(),b=E2E.backupInfo();
  if(s==='ready'&&!b.known)b=await E2E.loadBackupInfo();
  if(s==='ready'){
    st.textContent='مفعّل. رسائلك الخاصة مقفلة بمفتاح على هذا الجهاز، ولا يستطيع أحد قراءتها حتى نحن.';
    box.innerHTML=(b.has
        ?'<div class="e2e-ok">✓ مفتاحك محفوظ بكلمة سر</div><div class="e2e-row"><button type="button" class="m-btn tonal sm" onclick="e2eAskBackupPass(true)">غيّر كلمة السر</button><button type="button" class="m-btn danger-soft sm" onclick="e2eRemoveBackup()">أزل النسخة</button></div>'
        :'<button type="button" class="m-btn tonal full" onclick="e2eAskBackupPass()">🔑 احفظ مفتاحي بكلمة سر</button>')
      +'<button type="button" class="m-btn outlined full" onclick="e2eShowLink()">📱 ربط جهاز آخر</button>'
      +'<div class="look-hint">إذا غيّرت هاتفك بدون كلمة سر أو جهاز آخر مربوط، فلن تُفتح الرسائل المشفرة القديمة.</div>';
  }else if(s==='needs_key'){
    st.textContent='رسائلك المشفرة مقفلة على هذا الجهاز.';
    box.innerHTML='<button type="button" class="m-btn success full" onclick="openE2ESetup()">🔑 افتح رسائلي المشفرة</button>';
  }else if(s==='unsupported'){
    st.textContent='هذا المتصفح لا يدعم التشفير. حدّث المتصفح أو افتح التطبيق من كروم أو سفاري.';
    box.innerHTML='';
  }else{
    st.textContent='يعمل التشفير تلقائيًا عندما يتصل جهازك بالإنترنت.';
    box.innerHTML='';
  }
}
E2E.onChange(function(){
  if(activeChat&&E2E.peerOf(activeChat))renderE2EChatUi();
  var m=$('myProfileModal');if(m&&m.classList.contains('on'))renderE2ESettings();
  onKeyState();
});
