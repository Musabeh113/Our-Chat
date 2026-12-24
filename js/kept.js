/* =========================================================
   The chats, kept on this phone to read without internet
   The last messages of each chat are kept as they came from the server (those between two people are still locked with the key of
   their chat, e2e.js), and all of it is locked once more with a key that was made on this phone and cannot be taken out of it.
   Not kept: what is inside a message that is seen once, groups that end after a while, and rooms made for one call.
   What was deleted, cleared, or whose time ran out leaves this phone too: at once if the app hears of it, otherwise when it talks to
   the server again (a chat that was quiet for long is looked at every few days: thin). A photo, a voice note or a file is kept once
   it was opened here, as the scrambled bytes the server has.
   Signing out throws the key away and empties everything (offline.js: wipe).
   ========================================================= */
var Kept=(function(){
  var S=window.crypto&&window.crypto.subtle,ENC=new TextEncoder(),DEC=new TextDecoder();
  var STORES=['meta','chats','tops','files','info'],PER_CHAT=250,FILE_MAX=10*1048576,FILES_MAX=80*1048576,DAY=86400000;
  var gen=0,baseP=null;               // the open database and its key, for the account that is signed in
  var line=Promise.resolve();         // one change after the other
  var where={};                       // message -> its chat, for all that is kept
  var news={};                        // what came live: chat -> message -> [its row, is it new?], or null if it was deleted
  var todo=[],todoT=null;             // what is still to be written, in order: [chat, page, news]. It waits a moment: the screen is drawn first
  var told=[];                        // and what is being written now
  var came={},left={};                // the last minutes: message -> [[when it came or changed, its row, is it new?]], message -> when it went
  var said={};                        // what the server said last time of each chat, so the same is not written again
  var nextEnd=null,sweeping=false;    // the first moment at which a kept message runs out (null: not looked yet)
  var ahead=null;                     // the storage, asked as soon as this file is read (the end of this file): the app opens from it

  /* ---------- storage ---------- */
  function openDb(){
    return new Promise(function(ok,no){
      var r=indexedDB.open('ourchat-kept',1);
      r.onupgradeneeded=function(){STORES.forEach(function(s){r.result.createObjectStore(s)})};
      r.onsuccess=function(){r.result.onclose=function(){baseP=null};ok(r.result)};     // an iPhone may close it behind our back
      r.onerror=r.onblocked=function(){no(r.error)};
    });
  }
  function ask(r){return new Promise(function(ok,no){r.onsuccess=function(){ok(r.result)};r.onerror=function(){no(r.error)}})}
  function done(t){return new Promise(function(ok,no){t.oncomplete=function(){ok()};t.onerror=t.onabort=function(){no(t.error)}})}
  function empty(d,stores){var t=d.transaction(stores||STORES,'readwrite');(stores||STORES).forEach(function(s){t.objectStore(s).clear()});return done(t)}
  function base(){
    if(baseP)return baseP;
    if(!S||!window.indexedDB||!Offline.mine())return Promise.reject(new Error('off'));
    var who=me.auth_id,g=gen;
    var there=async function(t){var m=t.objectStore('meta'),x=await Promise.all([ask(m.get('who')),ask(m.get('key'))]);return x[0]===who?x[1]:null};
    var p=(async function(){
      var a=ahead;ahead=null;a=a&&await Promise.race([a.catch(function(){}),new Promise(function(ok){setTimeout(ok,2500)})]);
      if(a&&a.who===who&&a.key&&g===gen)return {d:a.d,k:a.key,tops:a.tops};
      var d=a?a.d:await openDb(),k=await there(d.transaction('meta')),made,t;
      if(!k){                     // new here, or it is someone else's: that goes
        made=await S.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
        if(g!==gen)throw new Error('gone');
        t=d.transaction(STORES,'readwrite');k=await there(t);     // unless another window was quicker
        if(!k){STORES.forEach(function(s){t.objectStore(s).clear()});t.objectStore('meta').put(who,'who');t.objectStore('meta').put(made,'key');k=made}
        await done(t);
      }
      if(g!==gen)throw new Error('gone');
      return {d:d,k:k};
    })();
    baseP=p;p.catch(function(){if(baseP===p)baseP=null});
    return p;
  }
  async function lock(k,chat,what){
    var iv=window.crypto.getRandomValues(new Uint8Array(12));
    return {iv:iv,b:await S.encrypt({name:'AES-GCM',iv:iv,additionalData:ENC.encode(chat)},k,ENC.encode(JSON.stringify(what)))};
  }
  async function unlock(k,chat,v){return JSON.parse(DEC.decode(await S.decrypt({name:'AES-GCM',iv:v.iv,additionalData:ENC.encode(chat)},k,v.b)))}
  // Changes wait for each other, and none is written after signing out, here or in another window.
  function change(job){
    var g=gen;
    line=line.then(async function(){
      if(g!==gen||!Offline.mine())return;
      try{var b=await base();if(g===gen)await job(b,g)}
      catch(e){
        if(g!==gen)return;
        baseP=null;said={};                     // open it once more next time
        if(e&&e.name==='QuotaExceededError')try{await empty((await base()).d,['files','info'])}catch(x){}     // no room: the messages come first
      }
    });
    return line;
  }
  async function load(b,chat){
    var t=b.d.transaction(['chats','tops']),v=await Promise.all([ask(t.objectStore('chats').get(chat)),ask(t.objectStore('tops').get(chat))]);
    if(!v[0]||!v[1])return null;
    try{var rec=await unlock(b.k,chat,v[0]);rec.to=v[1].to;rec.at=v[1].at;return rec}catch(e){return null}
  }

  /* ---------- what is kept of a chat ----------
     {rows: oldest first, whole: they go back to its beginning, to: nothing is missing up to this moment, at: when the server last said that
     all of them are still so} */
  function ms(r){return Date.parse(r.created_at)||0}
  function inOrder(a,b){return ms(a)-ms(b)||a.id-b.id}
  function copy(r){r=Object.assign({},r);if(r.view_once){r.text=null;r.attachment_url=null}return r}
  /* page: {rows, from, to, asked}. What the server answered for this chat: all there is between «from» (0: its beginning) and «to» at least,
     as it was when it was asked. live: what came or went one by one, as in «news». */
  function mix(chat,old,page,live){
    old=old||{rows:[],whole:false,to:0};
    var by={},here={},whole=old.whole,to=old.to,cut=null,since=false;
    if(page){
      // Did we know everything up to there? Otherwise something may be missing between the two, and what is older is let go. But a chat
      // that is not in the answer at all keeps what it has, until it is asked for by itself (thin).
      var joins=old.to>=page.from;
      if(joins||!page.rows.length)old.rows.forEach(function(r){if(ms(r)<page.from)by[r.id]=r});
      page.rows.forEach(function(r){by[r.id]=here[r.id]=r});
      // What came, changed or went after it was asked is newer than the answer.
      Object.keys(came).forEach(function(id){
        var l=came[id].filter(function(x){return x[0]>=page.asked&&x[1].chat_id===chat});
        if(l.length&&(by[id]||l[0][2])){since=true;by[id]=l.reduce(function(r,x){return Object.assign({},r,x[1])},by[id]||{})}
      });
      Object.keys(left).forEach(function(id){if(by[id]&&left[id]>=page.asked){since=true;delete by[id]}});
      if(joins||page.rows.length){to=Math.max(to,page.to);whole=!page.from||joins&&whole}
    }else old.rows.forEach(function(r){by[r.id]=r});
    var first=old.rows.length?ms(old.rows[0]):Infinity;
    Object.keys(live||{}).forEach(function(id){
      var x=live[id];
      if(!x||left[id])delete by[id];
      else if(by[id])by[id]=Object.assign({},by[id],x[0]);
      else if(x[1]||whole||ms(x[0])>=first)by[id]=x[0];     // a change in one that is older than all that is kept does not bring it back
    });
    // It was cleared for both: what is older than that line goes, unless the server that knows the line still has it.
    var rows=Object.keys(by).map(function(id){return by[id]});
    rows.forEach(function(r){if(r.msg_type==='clear'&&(!cut||ms(r)>ms(cut)))cut=r});
    if(cut)rows=rows.filter(function(r){return ms(r)>=ms(cut)||here[r.id]&&here[cut.id]});
    rows.sort(inOrder);
    if(rows.length>PER_CHAT){rows=rows.slice(-PER_CHAT);whole=false}
    var all=page&&(!page.from||rows.length&&page.from<=ms(rows[0]));
    return {rows:rows,whole:whole||!!cut&&rows[0]===cut,to:to,at:all?Date.now():old.at||0,since:since};
  }
  function tidy(chat,rec){rec.rows=rec.rows.filter(function(r){return !isExpiredRow(r)&&!isClearedRow(chat,r)});return rec}
  function fileOf(r){var u=String(r&&r.attachment_url||''),i=u.indexOf('#');return i>0?u.slice(0,i):''}
  // rec: null to let go of the whole chat.
  async function write(b,g,chat,rec,old){
    var rows=rec?rec.rows:[],top=rows[rows.length-1],end=0,uses={},v,h={};
    (old?old.rows:[]).forEach(function(r){delete where[r.id]});
    rows.forEach(function(r){
      where[r.id]=chat;var f=fileOf(r),x=r.expires_at?Date.parse(r.expires_at):0;
      if(f)uses[f]=1;if(x&&(!end||x<end))end=x;
    });
    if(rec)v=await lock(b.k,chat,{rows:rows,whole:rec.whole});
    if(top)h=await lock(b.k,chat,{row:top,others:rows.filter(function(r){return r.from_user!==me.user}).slice(-100).map(function(r){return [r.created_at,r.delivered?1:0]})});
    if(g!==gen)return;
    b.tops=null;
    var t=b.d.transaction(['chats','tops'],'readwrite'),c=t.objectStore('chats'),l=t.objectStore('tops');
    if(rec){h.to=rec.to;h.at=rec.at;h.end=end;h.n=rows.length;h.whole=rec.whole;c.put(v,chat);l.put(h,chat)}else{c.delete(chat);l.delete(chat)}
    await done(t);
    if(end&&nextEnd!==null&&end<nextEnd)nextEnd=end;
    var out=(old?old.rows:[]).map(fileOf).filter(function(f){return f&&!uses[f]});
    if(out.length)await dropFiles(b,out);
  }
  async function stillSo(b,chat,rec){
    var t=b.d.transaction('tops','readwrite'),l=t.objectStore('tops'),h=await ask(l.get(chat));
    if(h){h.to=rec.to;h.at=rec.at;l.put(h,chat)}
    await done(t);
  }
  function text(rec){return JSON.stringify([rec.rows,rec.whole])}
  function mark(s){for(var h=2166136261,i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h+':'+s.length}
  function tell(x){
    var chat=x[0],page=x[1],live=x[2];told.push(x);
    change(async function(b,g){
      var m=page&&mark(page.from+'|'+page.to+JSON.stringify(page.rows));
      if(m&&said[chat]===m)return;               // the server says the same as before, and nothing came since
      var old=await load(b,chat),rec=tidy(chat,mix(chat,old,page,live)),since=rec.since;
      if(!rec.rows.length&&!rec.whole)rec=null;
      if(!rec&&!old)return;
      if(!rec||!old||text(old)!==text(rec))await write(b,g,chat,rec,old);
      else{rec.rows.forEach(function(r){where[r.id]=chat});if((rec.to!==old.to||rec.at-old.at>3600000)&&g===gen)await stillSo(b,chat,rec)}
      if(m&&!since)said[chat]=m;else delete said[chat];
    }).then(function(){var i=told.indexOf(x);if(i>=0)told.splice(i,1)});
  }

  /* ---------- what the app hears ---------- */
  function mayKeep(chat){
    if(!me||isGuestMode||!isMyChatId(chat))return false;
    return !myGroups.some(function(g){return 'group_'+g.id===chat&&g.is_temp});
  }
  // Said before the server is asked. The newest message we know of, in any chat: the answer holds all that was written until then.
  function asking(){
    var t=0;Object.keys(chatMeta).forEach(function(c){if(/^\d+$/.test(chatMeta[c].id))t=Math.max(t,ms(chatMeta[c]))});
    return {at:Date.now(),to:t};
  }
  function heard(chat,rows,from,to,q){if(mayKeep(chat))todo.push([chat,{rows:rows,from:from,to:to,asked:q.at},null])}
  // The newest messages of one chat, newest first, as they came (before they are opened). all: there are no older ones. q: asking()
  function page(chat,rows,all,q){
    var n=rows.length;stack();
    heard(chat,rows.map(copy),all||!n?0:ms(rows[n-1]),Math.max(q.to,n?ms(rows[0]):0),q);
    later();
  }
  // The newest messages of all these chats together.
  function pages(chats,rows,all,q){
    var n=rows.length,by={};stack();
    rows.forEach(function(r){(by[r.chat_id]=by[r.chat_id]||[]).push(copy(r))});
    chats.forEach(function(c){heard(c,by[c]||[],all||!n?0:ms(rows[n-1]),n?ms(rows[0]):0,q)});
    later();
  }
  function soon(chat,id,what){(news[chat]=news[chat]||{})[id]=what;later()}
  function stack(){var n=news;news={};Object.keys(n).forEach(function(c){todo.push([c,null,n[c]])})}
  function later(){if(!todoT)todoT=setTimeout(flush,800)}
  function flush(){
    clearTimeout(todoT);todoT=null;stack();
    var l=todo,old=Date.now()-600000;todo=[];
    l.forEach(tell);
    Object.keys(came).forEach(function(k){if(came[k][came[k].length-1][0]<old)delete came[k]});
    Object.keys(left).forEach(function(k){if(left[k]<old)delete left[k]});
  }
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flush()});
  // A message that just came (isNew) or changed, as it came. Of a changed one with long words the live news leaves the words out, because
  // they stayed the same: so it is laid over what is known.
  function put(row,isNew){
    if(!row||!/^\d+$/.test(row.id)||left[row.id]||!mayKeep(row.chat_id))return;     // one that was deleted does not come back
    var id=row.id,chat=row.chat_id,was=(news[chat]||{})[id];row=copy(row);
    (came[id]=came[id]||[]).push([Date.now(),row,!!isNew]);
    soon(chat,id,was?[Object.assign({},was[0],row),was[1]||isNew]:[row,!!isNew]);
  }
  function gone(id){
    if(!/^\d+$/.test(id))return;
    left[id]=Date.now();
    var chat=where[id];Object.keys(news).forEach(function(c){if(news[c][id])chat=c});
    if(chat)soon(chat,id,null);
  }
  // The chats that would be missing or short without internet, because they were quiet while the others talked, and those that the server
  // did not look at for three days. from: where the answer that was given to «pages» began.
  function thin(chats,from){
    flush();
    return reading(line,async function(b){
      var t=b.d.transaction('tops').objectStore('tops'),l=await Promise.all([ask(t.getAllKeys()),ask(t.getAll())]),has={};
      l[0].forEach(function(c,i){has[c]=l[1][i]});
      return chats.filter(function(c){var h=has[c];return mayKeep(c)&&(!h||h.to<from||!h.whole&&h.n<60||Date.now()-h.at>3*DAY)});
    },[]);
  }
  // It was cleared on this phone only (block.js), which the server does not know.
  function cleared(chat){flush();tell([chat])}
  // The chats that are still mine; the others leave.
  function only(chats){
    var mine={};chats.forEach(function(c){if(mayKeep(c))mine[c]=1});flush();
    change(async function(b,g){
      var had=await ask(b.d.transaction('chats').objectStore('chats').getAllKeys());
      for(var i=0;i<had.length&&g===gen;i++)if(!mine[had[i]]){delete said[had[i]];await write(b,g,had[i],null,await load(b,had[i]))}
    });
  }
  // Messages whose time ran out leave also while the app is open without internet.
  function sweep(){
    if(!me||isGuestMode||sweeping||nextEnd!==null&&nextEnd>Date.now())return;
    sweeping=true;
    change(async function(b,g){
      var t=b.d.transaction('tops').objectStore('tops'),l=await Promise.all([ask(t.getAllKeys()),ask(t.getAll())]),now=Date.now();
      nextEnd=Infinity;
      for(var i=0;i<l[0].length&&g===gen;i++){
        var chat=l[0][i],end=l[1][i].end;if(!end)continue;
        if(end>now){nextEnd=Math.min(nextEnd,end);continue}
        var old=await load(b,chat);if(old){delete said[chat];await write(b,g,chat,tidy(chat,mix(chat,old)),old)}
      }
    }).then(function(){sweeping=false});
  }

  /* ---------- reading ---------- */
  function allTops(t){t=t.objectStore('tops');return Promise.all([ask(t.getAllKeys()),ask(t.getAll())])}
  // What the storage says, or «other» if it is not there or does not answer. If an iPhone closed it, it is opened once more.
  function reading(after,job,other){
    var p=after.then(function(){return base().then(job).catch(function(){baseP=null;return base().then(job)})});
    return Promise.race([p,new Promise(function(ok){setTimeout(function(){ok(other)},4000)})]).catch(function(){return other});
  }
  // {rows: oldest first, whole}. They still have to be opened (E2E.openRows). What is not written yet counts too, so nobody waits for the
  // storage: the app may be busy writing all the chats just when one of them is opened.
  function read(chat){
    stack();
    var l=told.concat(todo).filter(function(x){return x[0]===chat});
    return reading(Promise.resolve(),function(b){return load(b,chat)},null).then(function(rec){
      l.forEach(function(x){rec=mix(chat,rec,x[1],x[2])});
      return rec?tidy(chat,rec):{rows:[],whole:false};
    });
  }
  // The last message of each chat, and when the others wrote in it, to count what was not read: [{row, others: [time, seen]}]
  function tops(){
    flush();
    return reading(line,async function(b){
      var l=b.tops||await allTops(b.d.transaction('tops')),out=[];b.tops=null;
      var xs=await Promise.all(l[0].map(function(chat,i){return mayKeep(chat)?unlock(b.k,chat,l[1][i]).catch(function(){}):null}));
      for(var i=0;i<xs.length;i++){
        var chat=l[0][i],x=xs[i],rec;if(!x)continue;
        if(isExpiredRow(x.row)||isClearedRow(chat,x.row)){rec=await load(b,chat);rec=rec&&tidy(chat,rec).rows;x.row=rec&&rec[rec.length-1]}
        if(x.row)out.push(x);
      }
      return out;
    },[]);
  }

  /* ---------- photos, voice notes and files ---------- */
  function dropFiles(b,urls){
    var t=b.d.transaction(['files','info'],'readwrite');
    urls.forEach(function(u){t.objectStore('files').delete(u);t.objectStore('info').delete(u)});return done(t);
  }
  function file(url){return reading(Promise.resolve(),function(b){return ask(b.d.transaction('files').objectStore('files').get(url))},null)}
  // m: its message. bytes: scrambled, as they came. The ones that were kept first leave when there are too many.
  function addFile(m,url,bytes){
    var n=bytes.byteLength;if(!m||m.view_once||!url||n>FILE_MAX)return;
    flush();
    change(async function(b){
      if(!where[m.id])return;                   // its message is not kept
      var t=b.d.transaction(['files','info'],'readwrite');
      t.objectStore('files').put(bytes,url);t.objectStore('info').put({n:n,at:Date.now()},url);await done(t);
      var s=b.d.transaction('info').objectStore('info'),l=await Promise.all([ask(s.getAllKeys()),ask(s.getAll())]),sum=0,out=[];
      var all=l[0].map(function(u,i){sum+=l[1][i].n;return {u:u,n:l[1][i].n,at:l[1][i].at}}).sort(function(a,c){return a.at-c.at});
      while(sum>FILES_MAX&&all.length){var o=all.shift();sum-=o.n;out.push(o.u)}
      if(out.length)await dropFiles(b,out);
    });
  }
  function dropFile(url){change(function(b){return dropFiles(b,[url])})}

  function wipe(){
    gen++;clearTimeout(todoT);todoT=null;ahead=null;
    var p=baseP;baseP=null;line=Promise.resolve();where={};news={};todo=[];told=[];came={};left={};said={};nextEnd=null;sweeping=false;
    if(!window.indexedDB)return Promise.resolve();
    return (p?p.then(function(b){return b.d}):openDb()).catch(openDb).then(empty).catch(function(){});
  }
  if(S&&window.indexedDB&&Offline.noted()){
    ahead=openDb().then(async function(d){
      var t=d.transaction(['meta','tops']),m=t.objectStore('meta'),x=await Promise.all([ask(m.get('who')),ask(m.get('key')),allTops(t)]);
      return {d:d,who:x[0],key:x[1],tops:x[2]};
    });
    ahead.catch(function(){});
  }
  return {asking:asking,page:page,pages:pages,put:put,gone:gone,cleared:cleared,only:only,thin:thin,sweep:sweep,read:read,tops:tops,file:file,addFile:addFile,dropFile:dropFile,wipe:wipe};
})();
