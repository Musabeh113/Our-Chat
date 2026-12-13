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
   - Typed text, captions and file names are locked. Photos, videos and voice notes are not yet.
   All of this is built-in browser crypto (Web Crypto): no extra library, and well under a
   millisecond per message once a chat's key is made. */
var E2E=(function(){
  var V='e2e1',ENC=new TextEncoder(),DEC=new TextDecoder();
  var S=(window.crypto&&window.crypto.subtle)||null;
  var PASS_ITER=600000,LINK_ITER=300000,LINK_MIN=9;
  var acct=null,ring=null,state='off',serverPub=null,initP=null,lastCheck=0;
  var pubs={},seen={},peer={},chatKeys={},plain={},chains={};
  var backup={known:false,has:false,fp:null};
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
  async function ensurePeer(code,fresh){
    var c=peer[code];
    if(c&&!fresh&&Date.now()-c.at<120000)return c;
    var r;try{r=await db.from('accounts').select('code,e2e_pub').eq('code',code).maybeSingle()}catch(e){r={error:e}}
    if(r.error)return c||null;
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
    if(!p.self){var pe=peer[p.code];if(!pe||!pe.pub)return 'plain'}
    if(state==='ready')return 'e2e';
    if(state==='needs_key')return 'locked';
    return 'plain';
  }
  function lockedErr(){var e=new Error('e2e_locked');e.e2eLocked=true;return e}

  /* ---- lock / open one message ---- */
  async function seal(chatId,from,type,text){
    var p=peerOf(chatId);if(!p||!text)return text;
    if(initP)await initP.catch(function(){});
    if(state==='unsupported'||state==='off')return text;
    var otherPub,otherFp;
    if(p.self){if(state!=='ready'){if(state==='needs_key')throw lockedErr();return text}otherFp=ring.cur;otherPub=ring.keys[ring.cur].pub}
    else{
      var pe=await ensurePeer(p.code);
      if(!pe||!pe.pub)return text;
      if(state!=='ready'){if(state==='needs_key')throw lockedErr();return text}
      otherFp=pe.fp;otherPub=pe.pub;
    }
    var myFp=ring.cur,k=await chatKey(chatId,myFp,otherFp,otherPub),iv=rnd(12);
    var ct=new Uint8Array(await S.encrypt({name:'AES-GCM',iv:iv,additionalData:aad(chatId,from,type)},k,ENC.encode(text)));
    var buf=new Uint8Array(12+ct.length);buf.set(iv);buf.set(ct,12);
    return V+'.'+myFp+'.'+otherFp+'.'+b64u(buf);
  }
  // Never throws: for app-made messages (the secretary) that can go unlocked if they must.
  async function sealOrPlain(chatId,from,type,text){try{return await seal(chatId,from,type,text)}catch(e){return text}}
  function isLocked(t){return typeof t==='string'&&t.indexOf(V+'.')===0}
  async function openRow(m){
    if(!m)return m;
    if(m._e2eFail&&m._e2eRaw){m.text=m._e2eRaw}
    if(!isLocked(m.text))return m;
    if(m.id!=null&&plain[m.id]!==undefined){m.text=plain[m.id];m._e2e=true;m._e2eFail=false;return m}
    var raw=m.text,ok=false,txt='';
    try{
      var parts=raw.split('.');if(parts.length!==4)throw 0;
      if(initP)await initP.catch(function(){});
      if(!ring||!me)throw 0;
      var mine=m.from_user===me.user,myFp=mine?parts[1]:parts[2],otherFp=mine?parts[2]:parts[1];
      if(!ring.keys[myFp])throw 0;
      var otherPub=ring.keys[otherFp]?ring.keys[otherFp].pub:pubs[otherFp];
      if(!otherPub){var p=peerOf(m.chat_id);if(p&&p.code){var pe=await ensurePeer(p.code,true);if(pe&&pe.fp===otherFp)otherPub=pe.pub}}
      if(!otherPub)throw 0;
      var k=await chatKey(m.chat_id,myFp,otherFp,otherPub),buf=unb64u(parts[3]);
      var pt=await S.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:aad(m.chat_id,m.from_user,m.msg_type)},k,buf.slice(12));
      txt=DEC.decode(pt);ok=true;
    }catch(e){}
    m._e2e=true;
    if(ok){m.text=txt;m._e2eFail=false;delete m._e2eRaw;if(m.id!=null&&String(m.id).indexOf('tmp_')!==0)plain[m.id]=txt}
    else{m._e2eRaw=raw;m.text='';m._e2eFail=true}
    return m;
  }
  function openRows(rows){return Promise.all((rows||[]).map(openRow))}
  // Keeps realtime messages in order while each one is opened.
  function after(key,row,cb){
    var c=(chains[key]||Promise.resolve()).then(function(){return openRow(row)}).then(function(){try{cb(row)}catch(e){console.error(e)}},function(){});
    chains[key]=c;return c;
  }
  // After our own insert: the server hands back the locked text; show the words we typed.
  function adopt(row,words){if(row&&isLocked(row.text)){row.text=words;row._e2e=true;if(row.id!=null)plain[row.id]=words}return row}

  /* ---- start, per account ---- */
  function reset(){acct=null;ring=null;state='off';serverPub=null;initP=null;pubs={};seen={};peer={};chatKeys={};plain={};chains={};backup={known:false,has:false,fp:null};lastCheck=0}
  function init(){
    if(!me||isGuestMode){if(acct)reset();return Promise.resolve()}
    if(acct===me.user&&initP)return initP;
    var keepRing=(acct===me.user)?ring:null;
    reset();acct=me.user;ring=keepRing;
    var p=(async function(){
      if(!S||!(window.indexedDB||window.__E2E_MEM)||!window.TextEncoder){state='unsupported';return}
      pubs=lsObj('ourchat_e2e_pubs_'+acct);seen=lsObj('ourchat_e2e_seen_'+acct);
      if(!ring){try{ring=await idbGet('ring_'+acct)}catch(e){ring=null}}
      if(!ring)ring={cur:null,keys:{},bk:null};
      var r;try{r=await db.from('accounts').select('e2e_pub').eq('code',me.code).maybeSingle()}catch(e){r={error:e}}
      if(r.error){
        // Offline: use the key already on this phone. Otherwise try again later.
        if(ring.cur&&ring.keys[ring.cur]){state='ready';lastCheck=0}else{state='off';initP=null}
        return;
      }
      serverPub=(r.data&&r.data.e2e_pub)||null;
      if(serverPub){
        var sfp=await fpOf(serverPub);
        if(!pubs[sfp]){pubs[sfp]=serverPub;savePubs()}
        if(ring.keys[sfp]){ring.cur=sfp;state='ready';await saveRing()}
        else{state='needs_key';loadBackupInfo()}
      }else{
        if(!ring.cur||!ring.keys[ring.cur]){
          var kp=await newKeyPair();ring.keys[kp.fp]={pub:kp.pub,priv:kp.priv};ring.cur=kp.fp;
          // Only publish a key this phone can keep (private mode may refuse storage).
          try{await idbPut('ring_'+acct,ring);var back=await idbGet('ring_'+acct);if(!back||!back.keys[kp.fp])throw 0}catch(e){ring={cur:null,keys:{},bk:null};state='unsupported';return}
        }
        var u;try{u=await db.rpc('set_e2e_pub',{p_pub:ring.keys[ring.cur].pub})}catch(e){u={error:e}}
        if(u.error){state='off';initP=null;return}
        serverPub=ring.keys[ring.cur].pub;state='ready';
        if(!pubs[ring.cur]){pubs[ring.cur]=serverPub;savePubs()}
      }
      lastCheck=Date.now();
    })().catch(function(e){console.warn('e2e init',e);state=(ring&&ring.cur)?'ready':'off';if(state==='off')initP=null});
    initP=p;
    p.then(changed);
    return p;
  }
  // Another phone may have started fresh since; look again now and then.
  async function recheck(){
    if(!me||isGuestMode)return;
    if(!initP){await init();return}
    await initP;
    if(Date.now()-lastCheck<60000||state==='unsupported')return;
    lastCheck=Date.now();
    var r;try{r=await db.from('accounts').select('e2e_pub').eq('code',me.code).maybeSingle()}catch(e){return}
    if(r.error)return;
    var pub=(r.data&&r.data.e2e_pub)||null;
    if(!pub||pub===serverPub)return;
    serverPub=pub;var fp=await fpOf(pub);
    if(!pubs[fp]){pubs[fp]=pub;savePubs()}
    var was=state;
    if(ring.keys[fp]){ring.cur=fp;state='ready';await saveRing()}else{state='needs_key';loadBackupInfo()}
    if(was!==state)changed();
  }
  function onChange(fn){listeners.push(fn)}
  function changed(){listeners.forEach(function(fn){try{fn(state)}catch(e){}})}

  /* ---- locked key boxes: password backup and one-time link ---- */
  async function boxKey(secret,salt,iter){
    var base=await S.importKey('raw',ENC.encode(secret),'PBKDF2',false,['deriveKey']);
    return S.deriveKey({name:'PBKDF2',salt:salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function packBox(kind,key,salt,iter){
    var keys=[];
    for(var fp in ring.keys){var j=await S.exportKey('jwk',ring.keys[fp].priv);keys.push({fp:fp,pub:ring.keys[fp].pub,jwk:{kty:j.kty,crv:j.crv,x:j.x,y:j.y,d:j.d}})}
    var iv=rnd(12),body=ENC.encode(JSON.stringify({v:1,cur:ring.cur,keys:keys,pubs:pubs}));
    var ct=new Uint8Array(await S.encrypt({name:'AES-GCM',iv:iv,additionalData:ENC.encode('ourchat-keybox|'+kind)},key,body));
    var buf=new Uint8Array(12+ct.length);buf.set(iv);buf.set(ct,12);
    return JSON.stringify({v:1,salt:b64u(salt),iter:iter,cf:ring.cur,ct:b64u(buf)});
  }
  async function openBox(str,kind,secret){
    var b=JSON.parse(str),salt=unb64u(b.salt),key=await boxKey(secret,salt,b.iter),buf=unb64u(b.ct);
    var pt=await S.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:ENC.encode('ourchat-keybox|'+kind)},key,buf.slice(12));
    return {data:JSON.parse(DEC.decode(pt)),key:key,salt:salt,iter:b.iter};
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
  async function settle(){
    var fp=serverPub?await fpOf(serverPub):null;
    if(fp&&ring.keys[fp]){ring.cur=fp;state='ready'}
    else if(!fp&&ring.cur){state='ready'}
    else state='needs_key';
    await saveRing();chatKeys={};changed();
    return state==='ready';
  }
  async function loadBackupInfo(){
    var r;try{r=await db.from('e2e_keybox').select('box').eq('kind','backup').maybeSingle()}catch(e){r={error:e}}
    if(r.error){backup.known=false;return backup}
    backup.known=true;backup.has=!!(r.data&&r.data.box);backup.fp=null;
    if(backup.has){try{backup.fp=JSON.parse(r.data.box).cf||null}catch(e){}}
    changed();
    return backup;
  }
  async function putBox(kind,box,exp){
    return db.from('e2e_keybox').upsert({auth_id:me.auth_id,kind:kind,box:box,expires_at:exp||null},{onConflict:'auth_id,kind'});
  }
  async function saveBackup(pass){
    if(state!=='ready')throw new Error('not_ready');
    var salt=rnd(16),key=await boxKey(pass,salt,PASS_ITER),box=await packBox('backup',key,salt,PASS_ITER);
    var r=await putBox('backup',box);if(r.error)throw r.error;
    ring.bk={key:key,salt:salt,iter:PASS_ITER};await saveRing();
    backup={known:true,has:true,fp:ring.cur};changed();
  }
  // When a new key is made on a phone that knows the backup password, keep the backup current.
  async function refreshBackup(){
    if(!ring||!ring.bk||!backup.has)return;
    try{var box=await packBox('backup',ring.bk.key,ring.bk.salt,ring.bk.iter);var r=await putBox('backup',box);if(!r.error){backup.fp=ring.cur;changed()}}catch(e){}
  }
  async function removeBackup(){
    var r=await db.from('e2e_keybox').delete().eq('kind','backup');if(r.error)throw r.error;
    ring.bk=null;await saveRing();backup={known:true,has:false,fp:null};changed();
  }
  async function restoreBackup(pass){
    var r=await db.from('e2e_keybox').select('box').eq('kind','backup').maybeSingle();
    if(r.error)throw r.error;if(!r.data)throw new Error('no_backup');
    var o;try{o=await openBox(r.data.box,'backup',pass)}catch(e){throw new Error('bad_secret')}
    await absorb(o.data);ring.bk={key:o.key,salt:o.salt,iter:o.iter};
    return settle();
  }
  var LINK_ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function newLinkCode(){var b=rnd(10),s='';for(var i=0;i<10;i++)s+=LINK_ABC[b[i]%31];return s.slice(0,5)+'-'+s.slice(5)}
  function cleanLink(c){return String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O/g,'0').replace(/I|L/g,'1')}
  async function makeLink(){
    if(state!=='ready')throw new Error('not_ready');
    var code=newLinkCode(),salt=rnd(16),key=await boxKey(cleanLink(code),salt,LINK_ITER);
    var box=await packBox('link',key,salt,LINK_ITER),exp=new Date(Date.now()+LINK_MIN*60000).toISOString();
    var r=await putBox('link',box,exp);if(r.error)throw r.error;
    return {code:code,until:Date.now()+LINK_MIN*60000};
  }
  async function useLink(code){
    var r=await db.from('e2e_keybox').select('box').eq('kind','link').maybeSingle();
    if(r.error)throw r.error;if(!r.data)throw new Error('no_link');
    var o;try{o=await openBox(r.data.box,'link',cleanLink(code))}catch(e){throw new Error('bad_secret')}
    await absorb(o.data);
    try{await db.from('e2e_keybox').delete().eq('kind','link')}catch(e){}
    return settle();
  }
  async function startFresh(){
    if(!S)throw new Error('unsupported');
    var kp=await newKeyPair();
    ring.keys[kp.fp]={pub:kp.pub,priv:kp.priv};
    await idbPut('ring_'+acct,ring);
    var u=await db.rpc('set_e2e_pub',{p_pub:kp.pub});if(u.error)throw u.error;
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
    seal:seal,sealOrPlain:sealOrPlain,openRow:openRow,openRows:openRows,after:after,adopt:adopt,isLocked:isLocked,
    backupInfo:function(){return backup},loadBackupInfo:loadBackupInfo,saveBackup:saveBackup,removeBackup:removeBackup,restoreBackup:restoreBackup,
    makeLink:makeLink,useLink:useLink,startFresh:startFresh,safetyNumber:safetyNumber,
    peerChanged:function(code){var c=peer[code];return !!(c&&c.changed)},
    clearPeerChanged:function(code){if(peer[code])peer[code].changed=false},
    _peers:function(){return peer}};
})();

/* ---------- واجهة التشفير ---------- */
function e2eLockedToast(){toast('رسائلك المشفرة مقفولة على هذا الجهاز. افتحها أول.','err',{action:'افتحها',onAction:openE2ESetup})}
// Header lock, the line at the top of the chat, and the banner for a phone without the key.
async function renderE2EChatUi(){
  var chatId=activeChat,lock=$('e2eLock'),bar=$('e2eBannerBar'),kb=$('e2eKeyBar');
  var p=E2E.peerOf(chatId);
  if(!p){if(lock)lock.classList.add('hidden');if(bar)bar.classList.add('hidden');if(kb)kb.classList.add('hidden');var n0=$('e2eNote');if(n0)n0.remove();return}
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
    var el=$('msgs');if(!el)return;
    var old=$('e2eNote'),html=e2eNoteHTML(chatId);
    if(old){if(html)old.outerHTML=html;else old.remove()}
    else if(html&&!el.querySelector('.older-wrap')&&!el.querySelector('.msgs-loading'))el.insertAdjacentHTML('afterbegin',html);
  }
}
function e2eNoteHTML(chatId){
  var p=E2E.peerOf(chatId);if(!p)return '';
  var md=E2E.mode(chatId);
  if(md==='e2e')return '<button type="button" id="e2eNote" class="e2e-note" onclick="openE2EInfo(event)">'
    +(p.self?'🔒 رسائلك المحفوظة مشفرة. ما أحد غيرك يقدر يقراها، حتى إحنا.':'🔒 الرسائل المكتوبة هنا مشفرة من طرف لطرف. ما أحد غيركم يقدر يقراها، حتى إحنا.')
    +'<small>اضغط لتعرف أكثر</small></button>';
  if(md==='plain'&&p.code&&E2E.state()==='ready')return '<div id="e2eNote" class="e2e-note dim">🔓 المحادثة بتصير مشفرة أول ما يحدّث صاحبك التطبيق.</div>';
  return '';
}
function e2eDismissKeyChange(){var p=E2E.peerOf(activeChat);if(p&&p.code)E2E.clearPeerChanged(p.code);var kb=$('e2eKeyBar');if(kb)kb.classList.add('hidden')}
async function openE2EInfo(ev){
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  var p=E2E.peerOf(activeChat),num=null;
  if(p&&p.code)num=await E2E.safetyNumber(p.code);
  var html='<p style="margin:0 0 8px">🔒 الرسائل المكتوبة تنقفل على جوالك قبل لا تطلع، وما تنفتح إلا على جوال اللي ترسل له. السيرفر يحفظها مقفولة، فما أحد يقدر يقراها، حتى صاحب التطبيق.</p>'
    +'<p style="margin:0 0 8px">الصور والفيديو والرسائل الصوتية ما زالت بدون تشفير، وتشفيرها جاي.</p>';
  if(num)html+='<p style="margin:0 0 4px">رقم الأمان بينكم:</p><div class="e2e-num noi18n" dir="ltr">'+esc(num)+'</div>'
    +'<p class="field-hint" style="margin:4px 0 0">لو تبي تتأكد، قارن هذا الرقم مع صاحبك وانتم جنب بعض. إذا نفس الرقم، ما أحد بينكم.</p>';
  var ok=await uiDialog({title:'المحادثة مشفرة',html:html,okText:'إعدادات التشفير',cancelText:'تمام',icon:'lock'});
  if(ok)toggleMyProfile(true,'settings');
}
function e2eMaybeOfferBackup(){
  if(!me||E2E.state()!=='ready')return;
  var k='ourchat_e2e_offered_'+me.user;if(lsGet(k))return;
  E2E.loadBackupInfo().then(function(b){
    if(!b.known||b.has||lsGet(k))return;
    lsSet(k,'1');
    setTimeout(async function(){
      if(document.querySelector('.modal-backdrop.on'))return;
      var ok=await uiDialog({title:'محادثاتك صارت مشفرة 🔒',
        text:'رسائلك الخاصة صارت مقفولة بمفتاح على جوالك، ما أحد يقدر يقراها حتى إحنا. تبي تحفظ المفتاح بكلمة سر؟ عشان لو غيّرت جوالك ترجع لك رسائلك القديمة.',
        okText:'احفظه بكلمة سر',cancelText:'بعدين',icon:'lock'});
      if(ok)e2eAskBackupPass();
    },1200);
  });
}
async function e2eAskBackupPass(change){
  var ok=await uiDialog({title:change?'كلمة سر جديدة للتشفير':'احفظ مفتاحك بكلمة سر',
    html:'<p style="margin:0 0 8px">بنحفظ مفتاحك مقفول بكلمة السر هذي. ما نقدر نفتحه بدونها، وما نقدر نرجعها لك لو نسيتها.</p>'
      +'<label for="e2eP1">كلمة السر (٨ حروف أو أكثر)</label><input id="e2eP1" type="password" autocomplete="new-password" dir="auto">'
      +'<label for="e2eP2">اكتبها مرة ثانية</label><input id="e2eP2" type="password" autocomplete="new-password" dir="auto">',
    okText:'احفظ',cancelText:'إلغاء',icon:'lock'});
  if(!ok)return;
  var a=($('e2eP1')||{}).value||'',b=($('e2eP2')||{}).value||'';
  if($('e2eP1'))$('e2eP1').value='';if($('e2eP2'))$('e2eP2').value='';
  if(a.length<8){toast('كلمة السر لازم تكون ٨ حروف أو أكثر.','err');return e2eAskBackupPass(change)}
  if(a!==b){toast('كلمتين السر مو نفس بعض.','err');return e2eAskBackupPass(change)}
  toast('لحظة، نقفل مفتاحك…');
  try{await E2E.saveBackup(a);toast('انحفظ مفتاحك بكلمة السر ✓','ok')}
  catch(e){toast('ما قدرنا نحفظه الحين. جرب بعد شوي.','err')}
  renderE2ESettings();
}
async function e2eRemoveBackup(){
  var ok=await uiConfirm('تشيل النسخة المحفوظة؟','لو غيّرت جوالك بعدها، رسائلك المشفرة القديمة ما بتنفتح إلا من جهاز ثاني مربوط.','شيلها',true,'trash');
  if(!ok)return;
  try{await E2E.removeBackup();toast('انشالت النسخة ✓','ok')}catch(e){toast('ما قدرنا نشيلها الحين.','err')}
  renderE2ESettings();
}
async function e2eShowLink(){
  var r;
  try{r=await E2E.makeLink()}catch(e){toast('ما قدرنا نجهز الرمز الحين. جرب بعد شوي.','err');return}
  await uiDialog({title:'ربط جهاز ثاني',
    html:'<p style="margin:0 0 8px">في الجهاز الثاني، ادخل بحسابك واختار «عندي رمز ربط»، واكتب هذا الرمز:</p>'
      +'<div class="e2e-code noi18n" dir="ltr">'+esc(r.code)+'</div>'
      +'<p class="field-hint" style="margin:6px 0 0">الرمز يشتغل ٩ دقايق بس. لا ترسله لأحد.</p>',
    okText:'تمام',cancelText:false,icon:'lock'});
}
async function openE2ESetup(){
  await E2E.init();
  if(E2E.state()!=='needs_key'){renderE2EChatUi();return}
  var b=await E2E.loadBackupInfo();
  var html='<p style="margin:0 0 10px">حسابك فيه رسائل مشفرة، ومفتاحها مو على هذا الجهاز. كيف تبي تفتحها؟</p><div class="e2e-opts">'
    +(b.has?'<button type="button" class="m-btn tonal full" onclick="dlgAnswer(false);e2eAskRestore()">🔑 عندي كلمة سر التشفير</button>':'')
    +'<button type="button" class="m-btn tonal full" onclick="dlgAnswer(false);e2eAskLink()">📱 عندي رمز ربط من جهازي الثاني</button>'
    +'<button type="button" class="m-btn outlined full" onclick="dlgAnswer(false);e2eAskFresh()">✨ ابدأ من جديد على هذا الجهاز</button></div>';
  await uiDialog({title:'افتح رسائلك المشفرة',html:html,okText:'بعدين',cancelText:false,icon:'lock'});
}
async function e2eAskRestore(){
  var ok=await uiDialog({title:'كلمة سر التشفير',html:'<label for="e2eRP">اكتب كلمة السر اللي حفظت فيها مفتاحك</label><input id="e2eRP" type="password" autocomplete="current-password" dir="auto">',okText:'افتح',cancelText:'رجوع',icon:'lock'});
  if(!ok)return openE2ESetup();
  var v=($('e2eRP')||{}).value||'';if($('e2eRP'))$('e2eRP').value='';
  if(!v)return e2eAskRestore();
  toast('لحظة، نفتح مفتاحك…');
  try{var done=await E2E.restoreBackup(v);e2eAfterUnlock(done)}
  catch(e){if(e&&e.message==='bad_secret'){toast('كلمة السر غلط.','err');return e2eAskRestore()}toast('ما قدرنا نفتحه الحين. جرب بعد شوي.','err')}
}
async function e2eAskLink(){
  var ok=await uiDialog({title:'رمز الربط',html:'<p style="margin:0 0 8px">في جهازك الثاني: حسابي ← الخيارات ← «ربط جهاز ثاني»، وبيطلع لك رمز.</p><label for="e2eLC">اكتب الرمز</label><input id="e2eLC" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" placeholder="XXXXX-XXXXX">',okText:'افتح',cancelText:'رجوع',icon:'lock'});
  if(!ok)return openE2ESetup();
  var v=($('e2eLC')||{}).value||'';if($('e2eLC'))$('e2eLC').value='';
  if(!v)return e2eAskLink();
  toast('لحظة، نفتح مفتاحك…');
  try{var done=await E2E.useLink(v);e2eAfterUnlock(done)}
  catch(e){
    if(e&&e.message==='bad_secret'){toast('الرمز غلط.','err');return e2eAskLink()}
    if(e&&e.message==='no_link'){toast('ما لقينا رمز شغال. اطلب رمز جديد من جهازك الثاني.','err');return}
    toast('ما قدرنا نفتحه الحين. جرب بعد شوي.','err');
  }
}
async function e2eAskFresh(){
  var ok=await uiConfirm('تبدأ من جديد؟','الرسائل المشفرة القديمة ما بتنفتح على هذا الجهاز. وإذا حسابك مفتوح على جهاز ثاني، بيحتاج يرتبط من جديد عشان يقرا الرسائل الجديدة.','ابدأ من جديد',true,'lock');
  if(!ok)return openE2ESetup();
  try{await E2E.startFresh();toast('صار عندك مفتاح جديد، ورسائلك الجديدة مشفرة ✓','ok');e2eRefreshViews()}
  catch(e){toast('ما قدرنا الحين. جرب بعد شوي.','err')}
}
function e2eAfterUnlock(done){
  if(done)toast('انفتحت رسائلك المشفرة ✓','ok');
  else toast('انفتحت الرسائل القديمة، بس مفتاحك الحالي في جهاز ثاني. اربطه أو ابدأ من جديد.');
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
    st.textContent='مفعّل. رسائلك الخاصة مقفولة بمفتاح على هذا الجهاز، ما أحد يقدر يقراها حتى إحنا.';
    box.innerHTML=(b.has
        ?'<div class="e2e-ok">✓ مفتاحك محفوظ بكلمة سر</div><div class="e2e-row"><button type="button" class="m-btn tonal sm" onclick="e2eAskBackupPass(true)">غيّر كلمة السر</button><button type="button" class="m-btn danger-soft sm" onclick="e2eRemoveBackup()">شيل النسخة</button></div>'
        :'<button type="button" class="m-btn tonal full" onclick="e2eAskBackupPass()">🔑 احفظ مفتاحي بكلمة سر</button>')
      +'<button type="button" class="m-btn outlined full" onclick="e2eShowLink()">📱 ربط جهاز ثاني</button>'
      +'<div class="look-hint">لو غيّرت جوالك بدون كلمة سر أو جهاز ثاني مربوط، الرسائل المشفرة القديمة ما بتنفتح.</div>';
  }else if(s==='needs_key'){
    st.textContent='رسائلك المشفرة مقفولة على هذا الجهاز.';
    box.innerHTML='<button type="button" class="m-btn success full" onclick="openE2ESetup()">🔑 افتح رسائلي المشفرة</button>';
  }else if(s==='unsupported'){
    st.textContent='هذا المتصفح ما يدعم التشفير. حدّث المتصفح أو افتح التطبيق من كروم أو سفاري.';
    box.innerHTML='';
  }else{
    st.textContent='التشفير يشتغل لحاله أول ما يتصل جهازك بالإنترنت.';
    box.innerHTML='';
  }
}
E2E.onChange(function(){
  if(activeChat&&E2E.peerOf(activeChat))renderE2EChatUi();
  var m=$('myProfileModal');if(m&&m.classList.contains('on'))renderE2ESettings();
});
