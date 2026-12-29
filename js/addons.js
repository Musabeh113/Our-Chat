/* =========================================================
   Add-ons: what someone turns on in the store
   The app has fixed places where an add-on can help: the microphone, the menu of a message, the faces, a game that was won... A note on
   this phone says which add-on answers there. Its buttons come from that note, and its code only when it is first needed.
   An add-on is a folder, addons/<id>/<version>/, and a line in addons/catalog.json that says where it helps, what it may do, and what
   each of its files must be. Whatever it takes from here (a panel, a timer, a listener) goes by itself when it stops.
   What it puts in a message (msg_type 'ax') is drawn here too, so everyone sees it, with or without the add-on.
   ========================================================= */
var Addons=(function(){
  var DIR=new URL('./addons/',document.baseURI).href;     // from the page. import() by itself would look next to this script
  var CACHE='ourchat-addons-v1',GRACE=14*86400000,WAIT=2500;
  var st={},live={},foots={},busy=false;

  /* ---------- the note: what is on, and what is owned ---------- */
  // Read when first asked for: the wallet may answer before the sign-in is complete.
  function S(){
    var u=me?me.user:'';
    if(st.u!==u){st={u:u,at:0,own:{},on:{}};if(u)try{Object.assign(st,JSON.parse(lsGet('ourchat_addons_'+u)||'{}'),{u:u})}catch(e){}}
    return st;
  }
  function save(){lsSet('ourchat_addons_'+st.u,JSON.stringify(st))}
  function appVer(){return Number(String(APP_BUILD_VER).split('-v')[1])||0}
  function fail(id){return function(e){console.error('addon '+id,e)}}
  function owns(id){
    var s=S(),m=s.on[id],o=s.own;
    if(m&&m.billingType==='free')return true;
    return id in o&&(!o[id]||Date.parse(o[id])>Date.now())&&Date.now()-s.at<GRACE;
  }
  // The server's word, with the wallet (theme.js): {id: until when, or null for ever}
  function sync(own){
    S().own=own||{};st.at=Date.now();save();
    Object.keys(live).forEach(function(id){if(!owns(id))stop(id)});
    refresh().catch(fail('catalog'));
  }

  /* ---------- the places where an add-on helps ---------- */
  // A broken note counts as nothing on.
  function users(hook){
    try{return Object.keys(S().on).filter(function(id){var m=st.on[id];return owns(id)&&((m.hooks||[]).indexOf(hook)>=0||m.ui&&m.ui[hook])})}catch(e){fail('note')(e);return []}
  }
  function tell(id,hook,data){start(id).then(function(a){if(a.on[hook])return a.on[hook](data,a.ctx)}).catch(fail(id))}
  function emit(hook,data){users(hook).forEach(function(id){tell(id,hook,data)})}
  // The value goes through the add-ons in turn, without one that breaks or is slow.
  async function pipe(hook,value,info){
    for(var ids=users(hook),i=0;i<ids.length;i++)try{
      value=await within(function(late){return start(ids[i]).then(function(a){
        if(!late.aborted&&a.on[hook])return a.on[hook](value,Object.assign({late:late},info),a.ctx);
      })})||value;
    }catch(e){fail(ids[i])(e)}
    return value;
  }
  function within(job){
    var ab=new AbortController(),t;
    return Promise.race([job(ab.signal),new Promise(function(_,no){t=setTimeout(function(){ab.abort();no(new Error('slow'))},WAIT)})]).finally(function(){clearTimeout(t)});
  }
  // Buttons and tabs, from the note. pic: one of the app's own icons, or an emoji.
  function items(slot,type){
    var out=[];
    users(slot).forEach(function(id){
      (st.on[id].ui&&st.on[id].ui[slot]||[]).forEach(function(x){
        if(!type||!x.for||x.for.indexOf(type)>=0)out.push({addon:id,label:x.label,pic:ICONS[x.icon]?ic(x.icon,'svg-ic-sm'):'<span class="ax-ic">'+esc(x.icon)+'</span>'});
      });
    });
    return out;
  }
  function open(id,slot,arg){
    return start(id).then(function(a){return a.open(slot,arg,a.ctx)}).catch(function(e){fail(id)(e);toast('تعذّر فتح الإضافة. تأكد من الإنترنت وحاول مرة أخرى.','err')});
  }

  /* ---------- starting and stopping ---------- */
  function login(){emit('login');refresh().catch(fail('catalog'));moveIn()}
  // What add-ons kept on this phone goes when someone signs out. Which ones are on stays.
  function logout(){
    var end='_'+S().u;Object.keys(live).forEach(function(id){stop(id)});Object.keys(st.on).forEach(forget);foots={};
    try{Object.keys(localStorage).forEach(function(k){if(k.indexOf('ourchat_ax_')===0&&k.slice(k.indexOf('_',11))===end)lsDel(k)})}catch(e){}
  }
  // Until v126 the prayer alert was a part of the app. Whoever had it has it still.
  function moveIn(){
    if(S().on.prayer||lsGet('ourchat_addon_prayer')!=='1'&&!/"on":true/.test(lsGet('ourchat_prayer')))return;
    catalog().then(function(l){return install(l.find(function(m){return m.id==='prayer'}))}).catch(function(e){fail('prayer')(e);addEventListener('online',moveIn,{once:true})});
  }
  function start(id){
    var m=S().on[id];
    if(live[id])return live[id];
    if(!m||!owns(id))return Promise.reject(new Error('off'));
    var p=live[id]=download(m).then(function(dir){return import(dir+m.entry)}).then(async function(mod){
      var a=Object.assign({on:{}},mod.default);a.ctx=context(id,m);
      try{if(a.init)await a.init(a.ctx);if(a.activate)await a.activate(a.ctx)}catch(e){a.ctx.end();throw e}
      return a;
    });
    p.catch(function(){if(live[id]===p)delete live[id]});
    return p;
  }
  // why: 'remove', when someone takes it off
  async function stop(id,why){
    var p=live[id];if(!p)return;delete live[id];hideEmoji();
    try{var a=await p;try{if(a.deactivate)await a.deactivate(a.ctx,why)}finally{a.ctx.end()}}catch(e){fail(id)(e)}
  }
  // What an add-on gets from the app
  function context(id,m){
    var ab=new AbortController(),undo=[],may=m.permissions||[],key='ourchat_ax_'+id+'_'+me.user;
    var c={id:id,signal:ab.signal,state:{},t:appWords,toast:toast,
      onEnd:function(f){undo.push(f)},
      every:function(ms,f){var h=setInterval(f,ms);undo.push(function(){clearInterval(h)})},
      get:function(d){try{return Object.assign({},d,JSON.parse(lsGet(key)||'{}'))}catch(e){return d}},
      set:function(v){lsSet(key,JSON.stringify(Object.assign(c.get({}),v)))},
      foot:function(msg,text){foots[msg]=text;redraw(msg)},
      // A box of its own: no styles get in or out, only the colours of the look (--surface, --ink) get in
      mount:function(parent,css){
        var h=document.createElement('div'),r=h.attachShadow({mode:'open'}),s=document.createElement('style');
        h.dataset.addon=id;s.textContent=css||'';r.appendChild(s);parent.appendChild(h);undo.push(function(){h.remove()});return r;
      },
      // Its section in «حسابي», with the app's styles
      section:function(){
        var s=document.createElement('section');s.className='prof-sec';s.dataset.addon=id;$('axProfile').appendChild(s);undo.push(function(){s.remove()});return s;
      },
      end:function(){ab.abort();while(undo.length)try{undo.pop()()}catch(e){fail(id)(e)}}};
    if(may.indexOf('send')>=0)c.send=sendAx;
    if(may.indexOf('cloud')>=0)c.cloud=function(name,body){return db.functions.invoke(name,{body:body})};
    return c;
  }

  /* ---------- its files ---------- */
  // What there is to add: one of the app's own files
  var list=null;
  function catalog(){
    if(!list)(list=fetch(fileUrl('addons/catalog.json')).then(function(r){if(!r.ok)throw new Error('http_'+r.status);return r.json()})).catch(function(){list=null});
    return list;
  }
  // Brings what is missing, before every start too. The browser refuses a file that the catalog does not know.
  async function download(m){
    var c=await caches.open(CACHE),dir=DIR+m.id+'/'+m.version+'/';
    await Promise.all(Object.keys(m.integrityHash).map(async function(f){
      if(await c.match(dir+f))return;
      var r=await fetch(dir+f,{integrity:m.integrityHash[f],cache:'no-cache'});
      if(!r.ok)throw new Error('http_'+r.status);
      await c.put(dir+f,r);
    }));
    return dir;
  }
  // Turns it on, or puts a newer version in its place once every file of it is here.
  async function install(m){
    if(m.gone)return;
    if(appVer()<(m.minAppVersion||0))throw new Error('old_app');
    var s=S(),dir=await download(m);if(S()!==s)return;     // someone else signed in
    await stop(m.id);s.on[m.id]=m;s.ver=s.ver||APP_BUILD_VER;save();
    await sweep(m.id,dir);
    if(users('login').indexOf(m.id)>=0)tell(m.id,'login');
  }
  // Once after every new version of the app, and only for someone who has something on. gone: tools/remove-addon.js
  async function refresh(){
    var s=S(),ok=true;if(busy||s.ver===APP_BUILD_VER||!Object.keys(s.on).length||isOffline())return;
    busy=true;
    try{
      var l=await catalog();
      for(var i=0;i<l.length;i++){var m=l[i];if(s.on[m.id]&&s.on[m.id].version!==m.version)await (m.gone?remove(m.id):install(m)).catch(function(e){ok=false;fail(m.id)(e)})}
      if(ok&&S()===s){s.ver=APP_BUILD_VER;save()}
    }finally{busy=false}
  }
  async function remove(id){
    await stop(id,'remove');delete S().on[id];save();forget(id);
    await sweep(id);
  }
  // What an add-on kept: settings and pictures
  function forget(id){var k='ourchat_ax_'+id;lsDel(k+'_'+S().u);try{indexedDB.deleteDatabase(k)}catch(e){}}
  async function sweep(id,keep){
    var c=await caches.open(CACHE);
    (await c.keys()).forEach(function(q){if(q.url.indexOf(DIR+id+'/')===0&&!(keep&&q.url.indexOf(keep)===0))c.delete(q)});
  }

  /* ---------- what an add-on put in a message ----------
     The text is: words for whoever cannot see it ␟ what it is ␟ its data. It comes from another phone, so it is not trusted: the address
     of a sticker is made here, from its name. */
  var STK=/^([a-z0-9-]{2,24})@(\d{1,4})\/([a-z0-9-]{1,32})(\+a)?$/;
  var GONE=[];     // packs whose pictures were taken away
  function parts(t){var p=String(t||'').split('␟');return {alt:p[0].slice(0,120),kind:p[1]||'',data:p.slice(2).join('␟')}}
  function label(t){return parts(t).alt}
  function draw(t){
    var p=parts(t),s=p.kind==='stk1'&&STK.exec(p.data),alt=appWords(p.alt);
    if(!s)return {html:'<span class="txt">'+esc(alt)+'</span><small class="ax-old">'+esc(appWords('حدّث التطبيق لعرض هذه الرسالة كاملة'))+'</small>'};
    if(GONE.indexOf(s[1])>=0)return {bare:true,html:named(alt)};
    var src=DIR+'packs/'+s[1]+'/'+s[2]+'/'+s[3];
    return {bare:true,html:'<img class="ax-stk" data-ax="'+(s[4]?esc(src+'.a.webp'):'')+'" src="'+src+'.webp" alt="'+esc(alt)+'" width="160" height="160" loading="lazy" decoding="async">'};
  }
  // The one that moves is heavier, and comes later
  function move(img,src){var a=new Image();img.onload=null;a.onload=function(){img.src=src};a.src=src}
  // Never seen here, and no internet: its emoji, large, and its name
  function miss(img){img.outerHTML=named(img.alt)}
  // Heard here, so a message carries no code
  function seen(e){
    var t=e.target,a=t.getAttribute&&t.getAttribute('data-ax');if(a==null)return;
    if(e.type=='error')return miss(t);
    t.removeAttribute('data-ax');if(a)move(t,a);
  }
  document.addEventListener('load',seen,true);document.addEventListener('error',seen,true);
  function named(t){
    var e=t.split(' ')[0],big=isEmojiOnly(e);if(big)t=t.slice(e.length).trim();
    return '<span>'+(big?'<span class="emo">'+esc(e)+'</span>':'')+(t?'<small class="ax-old noi18n"'+dirAttr(t)+'>'+esc(t)+'</small>':'')+'</span>';
  }
  // Words an add-on put under a message on this phone, like its translation
  function foot(id){return foots[id]?'<div class="ax-foot noi18n"'+dirAttr(foots[id])+'>'+esc(foots[id])+'</div>':''}
  function redraw(id){
    var el=msgEl(id),r=msgRows[id],near=isNearBottom();if(!el||!r)return;
    el.outerHTML=msgHTML(r,el.classList.contains('cont'),false);if(near)scrollToBottom(false);
  }

  return {login:login,logout:logout,sync:sync,owns:owns,emit:emit,pipe:pipe,items:items,open:open,start:start,stop:stop,install:install,remove:remove,catalog:catalog,
    label:label,draw:draw,move:move,miss:miss,foot:foot,state:S,live:function(){return Object.keys(live)}};
})();
