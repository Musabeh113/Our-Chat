/* =========================================================
   خريطة الأصحاب (friends map)
   The faces of the friends who share their live location with you, on one map. A tap on a face: write to them, call them,
   and when they were last seen.
   Nothing new is shared here. A friend is on this map only while their own live share with you runs (chat.js: startLiveShare):
   they chose it, for 15 minutes or an hour, and they can stop it with one tap. Their positions are locked like their messages,
   and travel on the chat's own live channel (llv_<chat>); nothing of them is kept on the server.
   An app on a phone stops sending when it is closed, so each face says when it was last updated.
   «موقعي على الخريطة» (always): off until a person turns it on, for the friends they choose (each has the other, neither blocked).
   While their app is open, the phone locks the place once for each of them, like a message of that chat, and keeps it on the server
   (loc_put): the server holds locked text and a time, never where. Their friends see the last place, with «قبل…», for a day.
   «وضع الشبح» takes it from everyone at once. Every three days the app asks if it should go on.
   The map is Leaflet + OpenStreetMap, fetched when the page opens (as in groupmap.js). Without it the list still works.
   Its look (عادية، داكنة، نيون) is a filter on the map's pictures, kept on this phone.
   ========================================================= */
window.FriendMap=window.FriendMap||(function(){
  var LEAFLET_CSS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  var LEAFLET_JS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  var LOOK_MS=30000;        // the server is asked again this often: a share that began or ended
  var FRESH_MS=30000;       // a share sends every 8 seconds while the app is open. Older than this: the app is closed there, or it lost the net
  var FADE_MS=120000;       // after this the face is pale
  var st={al:{on:false,list:[],known:false,timer:0,last:null,busy:false},look2:'',watch:false,wlook:0,near:{},open:false,map:null,L:null,loading:false,marks:{},shares:{},chans:{},pick:'',fit:'',look:0,tick:0,asking:false,mode:'',myMark:null};
  var bound=typeof WeakSet==='function'?new WeakSet():null;     // live channels that already pass their news here
  var page,mapEl,panel;

  function ar(n){return typeof arDigits==='function'?arDigits(n):String(n)}
  function nameOf(code){return (typeof namesByCode!=='undefined'&&namesByCode[code])||'صديق'}
  function avatarOf(code){try{return getAvatar(code)}catch(e){return ''}}
  function letterOf(code){try{return letterAvatar(nameOf(code),code,false)}catch(e){return ''}}
  function now(){return typeof serverNow==='function'?serverNow():Date.now()}
  /* «قبل ٣ دقائق», the same words as «آخر ظهور» uses */
  function ago(t){
    var m=Math.floor(Math.max(0,now()-t)/60000);
    if(m<1)return 'الآن';
    if(m===1)return 'قبل دقيقة';
    if(m===2)return 'قبل دقيقتين';
    if(m<=10)return 'قبل '+ar(m)+' دقائق';
    if(m<60)return 'قبل '+ar(m)+' دقيقة';
    var h=Math.floor(m/60);
    if(h===1)return 'قبل ساعة';
    if(h===2)return 'قبل ساعتين';
    return 'قبل '+ar(h)+' ساعات';
  }
  function left(until){return shareLeftText(until)}     // chat.js
  /* metres between two points (haversine) */
  function dist(a,b){
    var R=6371000,r=Math.PI/180,dl=(b.lat-a.lat)*r,dg=(b.lng-a.lng)*r;
    var x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dg/2)*Math.sin(dg/2);
    return 2*R*Math.asin(Math.min(1,Math.sqrt(x)));
  }
  function far(m){return m<1000?ar(Math.max(50,Math.round(m/50)*50))+' م':ar((Math.round(m/100)/10).toFixed(1).replace(/\.0$/,''))+' كم'}
  function friendCodes(){
    if(typeof myFriends==='undefined'||!me)return [];
    return myFriends.filter(function(c){return c&&!(typeof deletedCodes!=='undefined'&&deletedCodes[c])&&!(typeof isBlocked==='function'&&isBlocked(c))});
  }
  function codeOfChat(chat){var l=friendCodes();for(var i=0;i<l.length;i++)if(cid(me.code,l[i])===chat)return l[i];return ''}

  /* ---------- the page ---------- */
  function ensureStyle(){
    if($('fmStyle'))return;
    var s=document.createElement('style');s.id='fmStyle';
    s.textContent=[
      '#fmPage{position:fixed;inset:0;z-index:450;display:none;flex-direction:column;background:var(--bg);color:var(--ink)}',
      '#fmPage.on{display:flex}',
      '.fm-top{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:var(--surface);border-bottom:1px solid var(--line)}',
      '.fm-top h1{margin:0;font-size:calc(19px*var(--fs));font-weight:700;line-height:1.3}',
      '.fm-top p{margin:0;font-size:calc(13px*var(--fs));color:var(--sub);line-height:1.4}',
      '.fm-top>div{flex:1;min-width:0}',
      '.fm-map{flex:1;min-height:160px;position:relative;background:var(--surface-2)}',
      '.fm-map .leaflet-bottom{bottom:18px}',
      '.fm-look-dark{background:#000}.fm-look-neon{background:#0e1117}',
      '.fm-look-dark .leaflet-tile{filter:url(#fmDarkF)}',     /* each picture once: lighter for a slow phone than the whole layer */
      '.fm-look-neon .leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) saturate(4) brightness(1.6) contrast(1.15)}',
      '.fm-looks{position:absolute;inset-inline-start:10px;top:10px;z-index:450;display:flex;gap:4px;padding:4px;border-radius:999px;background:var(--surface);box-shadow:0 2px 8px rgba(0,0,0,.25)}',
      '.fm-looks button{min-height:36px;padding:0 12px;border:0;border-radius:999px;background:none;color:var(--ink);font:600 calc(13px*var(--fs))/1 inherit;cursor:pointer}',
      '.fm-looks button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink)}',
      '.fm-al label.fm-row input{width:22px;height:22px;margin:0;accent-color:var(--accent);flex:none}',
      '.fm-al .fm-btns{display:flex;gap:8px;margin-top:6px}.fm-al .fm-btns .m-btn{flex:1}',
      '.fm-mine .fm-two{display:flex;gap:6px;flex:none}',     /* the panel lies over the lowest strip of the map */
      '.fm-say{margin:0;height:100%;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;color:var(--sub);font-size:calc(15px*var(--fs));line-height:1.6}',
      '.fm-panel{background:var(--surface);border-top:1px solid var(--line);border-radius:26px 26px 0 0;margin-top:-18px;position:relative;z-index:500;padding:14px 14px calc(12px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;max-height:58%;overflow:auto;box-shadow:0 -6px 18px rgba(0,0,0,.12)}',
      '.fm-faces{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 4px;scrollbar-width:none}',
      '.fm-face{flex:none;display:flex;flex-direction:column;align-items:center;gap:4px;width:68px;min-height:var(--tap);background:none;border:0;padding:0;color:var(--ink);cursor:pointer}',
      '.fm-face img{width:52px;height:52px;border-radius:50%;object-fit:cover;border:3px solid var(--accent);background:var(--surface-2)}',
      '.fm-face.old img{border-color:var(--line);opacity:.6}',
      '.fm-face span{font-size:calc(12px*var(--fs));max-width:68px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.fm-face small{font-size:calc(12px*var(--fs));color:var(--sub);white-space:nowrap}',
      '.fm-empty{color:var(--sub);font-size:calc(14px*var(--fs));line-height:1.6;text-align:center;padding:4px 6px}',
      '.fm-empty b{display:block;color:var(--ink);font-size:calc(15px*var(--fs));margin-bottom:2px}',
      '.fm-card{display:flex;flex-direction:column;gap:10px}',
      '.fm-who{display:flex;align-items:center;gap:12px}',
      '.fm-who img{width:56px;height:56px;border-radius:50%;object-fit:cover;flex:none;background:var(--surface-2)}',
      '.fm-who>div{flex:1;min-width:0}',
      '.fm-name{font-weight:700;font-size:calc(16px*var(--fs));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.fm-seen{font-size:calc(13px*var(--fs));color:var(--sub)}',
      '.fm-seen.on{color:var(--ok)}',
      '.fm-when{font-size:calc(13px*var(--fs));color:var(--sub);line-height:1.5}',
      '.fm-acts{display:flex;gap:8px;flex-wrap:wrap}',
      '.fm-acts .m-btn{flex:1 1 0;min-width:0}',
      '.fm-mine{display:flex;align-items:center;gap:10px;padding-top:10px;border-top:1px solid var(--line)}',
      '.fm-mine span{flex:1;min-width:0;font-size:calc(14px*var(--fs));line-height:1.4}',
      '.fm-mine .llv-dot{display:inline-block;margin-inline-end:6px}',
      '.fm-pick{display:flex;flex-direction:column;gap:4px}',
      '.fm-pick h2{margin:0 0 4px;font-size:calc(16px*var(--fs))}',
      '.fm-pick .field-hint{margin:0 0 6px}',
      '.fm-row{display:flex;align-items:center;gap:10px;min-height:var(--tap);padding:6px 4px;border:0;border-radius:14px;background:none;color:var(--ink);text-align:start;cursor:pointer;font-size:calc(15px*var(--fs))}',
      '.fm-row:hover{background:var(--surface-2)}',
      '.fm-row img{width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none}',
      '.fm-divicon{background:none;border:0}',
      '.fm-pin{display:flex;flex-direction:column;align-items:center;gap:2px;transform:translateY(-4px)}',
      '.fm-pin img{width:46px;height:46px;border-radius:50%;object-fit:cover;border:3px solid var(--accent);box-shadow:0 2px 6px rgba(0,0,0,.35);background:var(--surface)}',
      '.fm-pin.me img{border-color:var(--ok)}',
      '.fm-pin.old img{opacity:.55;border-color:var(--sub)}',
      '.fm-pin span{background:var(--surface);color:var(--ink);font:600 calc(12px*var(--fs))/1.4 inherit;padding:0 6px;border-radius:999px;box-shadow:0 1px 3px rgba(0,0,0,.25);white-space:nowrap;max-width:110px;overflow:hidden;text-overflow:ellipsis}',
      '.fm-pin.pick img{transform:scale(1.12);border-width:4px}',
      'html.rocket .fm-pin.pick img{transform:none}',
      '.fm-pin img{transition:transform .2s cubic-bezier(.2,.9,.3,1)}'
    ].join('');
    document.head.appendChild(s);
  }
  function build(){
    if(page)return;
    ensureStyle();
    page=document.createElement('section');page.id='fmPage';page.setAttribute('role','dialog');page.setAttribute('aria-modal','true');page.setAttribute('aria-labelledby','fmTitle');
    page.innerHTML='<div class="fm-top"><button type="button" class="m-icon-btn" id="fmBack" aria-label="رجوع">'+ic('back')+'</button>'
      +'<div><h1 id="fmTitle">خريطة الأصحاب</h1><p>من يشاركك موقعه الآن</p></div></div>'
      +'<div class="fm-map" id="fmMap"></div><div class="fm-looks" id="fmLooks" role="group" aria-label="ألوان الخريطة">'
      +[['','عادية'],['dark','داكنة'],['neon','نيون']].map(function(x){return '<button type="button" data-look="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'
      +'<div class="fm-panel" id="fmPanel" aria-live="polite"></div>';
    document.body.appendChild(page);
    /* «داكنة»: near black land, the roads in greys by how big they are, the words light. A road on the map differs from the land around it
       by its brightness (white streets) or by its colour (yellow and orange roads), so both are kept: L = brightness, C = red minus blue.
       Land (bright, no colour) goes black; then the two are added up into one grey. */
    if(!$('fmDarkDefs')){
      var L='.62 .58 .55 .52 .49 .46 .43 .40 .37 .34 .31 .28 .24 .20 .15 .12 .10 .06 .02 0 .38',C='0 .04 .2 .3 .36 .4 .43 .46 .48 .49 .5';
      var d=document.createElement('div');d.id='fmDarkDefs';d.setAttribute('aria-hidden','true');
      d.innerHTML='<svg width="0" height="0" style="position:absolute"><filter id="fmDarkF" color-interpolation-filters="sRGB">'
        +'<feColorMatrix type="matrix" values=".2126 .7152 .0722 0 0  1 0 -1 0 0  0 0 0 0 0  0 0 0 1 0"/>'
        +'<feComponentTransfer><feFuncR type="table" tableValues="'+L+'"/><feFuncG type="table" tableValues="'+C+'"/><feFuncB type="discrete" tableValues="0"/></feComponentTransfer>'
        +'<feColorMatrix type="matrix" values="1 1 0 0 0  1 1 0 0 0  1.05 1.05 0 0 .02  0 0 0 1 0"/></filter></svg>';
      document.body.appendChild(d);
    }
    mapEl=$('fmMap');panel=$('fmPanel');
    $('fmBack').onclick=function(){close()};
    mapEl.appendChild($('fmLooks'));     // over the map, in its corner
    $('fmLooks').querySelectorAll('button').forEach(function(b){b.onclick=function(){setLook(b.dataset.look)}});
    setLook(lsGet('ourchat.maplook')||'');
    if(window.ResizeObserver)new ResizeObserver(function(){try{if(st.map)st.map.invalidateSize()}catch(e){}}).observe(mapEl);
  }

  function open(){
    if(!me||isGuestMode)return;
    build();
    if(st.open)return;
    st.open=true;st.fit='';st.pick='';st.mode='';
    page.classList.add('on');
    pushLayer('fmap');
    if(!st.map)mapSays('جاري فتح الخريطة…');
    lazyLeaflet(function(L){mapSays(L?'':'لم نستطع فتح الخريطة. تأكد من الإنترنت. القائمة تحت تعمل.');initMap(L);draw()});
    draw();
    look();alPrefs();
    st.look=setInterval(look,LOOK_MS);
    st.tick=setInterval(draw,5000);     // «قبل كذا دقيقة» moves on, a share ends
  }
  /* closing from a tap drops its step in the history; the phone's back button has already done that (back) */
  function close(fromPop){
    if(!st.open)return Promise.resolve();
    st.open=false;
    if(!fromPop)dropLayer('fmap');
    if(page)page.classList.remove('on');
    clearInterval(st.look);clearInterval(st.tick);st.look=st.tick=0;
    return quiet();
  }
  /* Our own channels go. One that chat.js had already, it keeps: its card in the open chat goes on with it */
  function quiet(){
    if(st.watch)return Promise.resolve();     // I still share: the friends near me are still looked at
    return Promise.all(Object.keys(st.chans).map(drop));
  }
  /* The open chat may have taken our channel since (chat.js startLiveViewer): then it stays */
  function drop(chat){
    var c=st.chans[chat];delete st.chans[chat];
    if(!c||!c.own||typeof liveViewer!=='undefined'&&liveViewer&&liveViewer.chatId===chat)return Promise.resolve();
    return Promise.race([db.removeChannel(c.ch).catch(function(){}),new Promise(function(r){setTimeout(r,1500)})]);
  }
  /* ---------- near me ----------
     Only while I share my live location, and only friends who share theirs with me: each of us chose to be seen.
     Worked out on this phone: no place goes to the server. Said once, until they are 2 km away again (or a new share). */
  var NEAR_M=500,AGAIN_M=2000,NEW_MS=120000;
  function watch(on){
    if(on){
      if(st.watch)return;
      st.watch=true;st.near={};look();
      st.wlook=setInterval(look,60000);
    }else{
      if(!st.watch||st.al.on)return;     // «موقعي على الخريطة» still runs: the friends near me are still looked at
      st.watch=false;clearInterval(st.wlook);st.wlook=0;st.near={};
      if(!st.open)quiet();
    }
  }
  function near(){
    var m=myPos(),t=now();
    if(!st.watch||!m)return;
    Object.keys(st.shares).forEach(function(k){
      var s=st.shares[k];if(t-s.at>NEW_MS)return;     // an old place says nothing about now
      var d=dist(m,s);
      if(d<=NEAR_M&&!st.near[k]){
        st.near[k]=t;
        toast(nameOf(k)+' بالقرب منك، على بعد '+far(d),'ok',{action:'افتح الخريطة',onAction:function(){open();pick(k,true)}});
        try{if(navigator.vibrate)navigator.vibrate(180)}catch(e){}
      }else if(d>AGAIN_M)delete st.near[k];
    });
  }
  function setLook(l){
    l=l==='dark'||l==='neon'?l:'';
    if(l)lsSet('ourchat.maplook',l);else lsDel('ourchat.maplook');
    mapEl.classList.toggle('fm-look-dark',l==='dark');mapEl.classList.toggle('fm-look-neon',l==='neon');
    $('fmLooks').querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.look===l))});
  }
  function mapSays(s){if(!mapEl||st.map)return;var p=mapEl.querySelector('.fm-say');if(!s){if(p)p.remove();return}if(!p){p=document.createElement('p');p.className='fm-say';mapEl.insertBefore(p,mapEl.firstChild)}p.textContent=s}

  function lazyLeaflet(cb){
    if(window.L){st.L=window.L;cb(window.L);return}
    if(st.loading){var iv=setInterval(function(){if(window.L){clearInterval(iv);st.L=window.L;cb(window.L)}},200);setTimeout(function(){clearInterval(iv);if(!window.L)cb(null)},8000);return}
    st.loading=true;
    if(!document.querySelector('link[data-gm="1"]')){var l=document.createElement('link');l.rel='stylesheet';l.href=LEAFLET_CSS;l.setAttribute('data-gm','1');document.head.appendChild(l)}
    var s=document.createElement('script');s.src=LEAFLET_JS;s.async=true;
    s.onload=function(){st.L=window.L||null;cb(st.L)};
    s.onerror=function(){st.loading=false;cb(null)};
    document.head.appendChild(s);
  }
  function initMap(L){
    if(!L||st.map||!mapEl)return;
    try{
      mapSays('');
      st.map=L.map(mapEl,{attributionControl:true,zoomControl:false});
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(st.map);
      st.map.setView([25.2048,55.2708],10);     // Dubai, until somebody is on it
      st.map.on('click',function(){if(st.pick){st.pick='';draw()}});
      setTimeout(function(){try{st.map.invalidateSize()}catch(e){}},150);
    }catch(e){st.map=null}
  }

  /* ---------- who shares with me ----------
     The newest live location of each friend in the last nine hours (a share lasts 8 hours at most), still running.
     It runs while the map is open, and while I share my own location (watch): then «… بالقرب منك» is worked out here, on this phone. */
  async function look(){
    if(!(st.open||st.watch)||st.asking||!db||!me)return;
    var codes=friendCodes();
    if(!codes.length){st.shares={};draw();return}
    st.asking=true;
    var ids=codes.map(function(c){return cid(me.code,c)}),since=new Date(now()-9*3600000).toISOString(),r;
    try{r=await db.from('messages').select('*').in('chat_id',ids).eq('msg_type','location').neq('from_user',me.user).gt('created_at',since).order('created_at',{ascending:false}).limit(200)}catch(e){r={error:e}}
    st.asking=false;
    if(!(st.open||st.watch)||!r||r.error||!r.data)return;
    try{await E2E.openRows(r.data)}catch(e){}
    var seen={},next={};
    r.data.forEach(function(row){
      var code=codeOfChat(row.chat_id);if(!code||seen[code])return;
      var o=parseLoc(row.text);if(!o||!o.live)return;
      seen[code]=1;     // their newest live share counts, an older one does not
      if(row.live_end||!o.until||o.until<=now()||(typeof liveEnded!=='undefined'&&liveEnded[String(row.id)]))return;
      var old=st.shares[code],at=Date.parse(row.created_at)||now();
      next[code]=old&&old.id===String(row.id)?old:{code:code,chat:row.chat_id,id:String(row.id),from:row.from_user,lat:o.lat,lng:o.lng,until:o.until,at:at};
    });
    await kept(next);
    st.shares=next;
    Object.keys(next).forEach(function(c){if(!next[c].always)listen(next[c].chat)});
    Object.keys(st.chans).forEach(function(chat){if(!Object.keys(next).some(function(c){return next[c].chat===chat&&!next[c].always}))drop(chat)});
    near();draw();
  }
  /* The places my friends keep for me (loc_get): a live share of the same friend counts first, it is newer */
  async function kept(next){
    var r;try{r=await db.rpc('loc_get')}catch(e){return}
    if(!r||r.error||!Array.isArray(r.data))return;
    for(var i=0;i<r.data.length;i++){
      var row=r.data[i],code=row.owner_code;
      if(!code||next[code]||friendCodes().indexOf(code)<0||!E2E.isLocked(row.box))continue;
      var chat=cid(me.code,code),o;
      try{o=parseLoc(await E2E.openSealed(chat,row.owner_user,'fmloc',row.box))}catch(e){o=null}
      var at=Date.parse(row.at)||0;
      if(o&&at)next[code]={code:code,chat:chat,id:'a:'+code,from:row.owner_user,lat:o.lat,lng:o.lng,until:at+86400000,at:at,always:true};
    }
  }
  function listen(chat){
    if(st.chans[chat]&&st.chans[chat].ch.state!=='closed')return;
    var topic='realtime:'+liveTopic(chat),had=db.getChannels().some(function(c){return c.topic===topic});
    var ch=db.channel(liveTopic(chat),{config:{broadcast:{self:false}}});
    if(!bound||!bound.has(ch)){
      ch.on('broadcast',{event:'llp'},function(p){onPacket(chat,p&&p.payload)})
        .on('broadcast',{event:'llend'},function(p){onEnd(chat,p&&p.payload)});
      if(bound)bound.add(ch);
    }
    if(!had)try{ch.subscribe()}catch(e){}
    st.chans[chat]={ch:ch,own:!had};
  }
  function shareIn(chat,id){
    for(var k in st.shares){var s=st.shares[k];if(s.chat===chat&&(id==null||s.id===String(id)))return s}
    return null;
  }
  async function onPacket(chat,pl){
    if(!(st.open||st.watch)||!pl||!pl.b||pl.from===me.user)return;
    var s=shareIn(chat,pl.id);if(!s)return;
    var txt;
    try{txt=E2E.isLocked(pl.b)?await E2E.openSealed(chat,pl.from,'liveloc',pl.b):pl.b}catch(e){return}
    var o=parseLoc(txt);if(!o)return;
    s.lat=o.lat;s.lng=o.lng;s.at=now();
    near();draw();
  }
  function onEnd(chat,pl){
    var s=pl&&shareIn(chat,pl.id);if(!s)return;
    if(typeof markLiveEnded==='function')markLiveEnded(s.id);     // kept on this phone: the next look does not bring it back
    delete st.shares[s.code];
    if(st.pick===s.code)st.pick='';
    draw();
  }

  /* ---------- drawing ---------- */
  function list(){
    var t=now();
    return Object.keys(st.shares).map(function(k){return st.shares[k]}).filter(function(s){return s.until>t})
      .sort(function(a,b){return b.at-a.at});
  }
  function myShare(){
    if(typeof liveShare!=='undefined'&&liveShare&&liveShare.until>now())return {chat:liveShare.chatId,id:liveShare.msgId,until:liveShare.until,lat:liveShare.lat,lng:liveShare.lng};
    var s=typeof readLiveStore==='function'?readLiveStore():null;
    return s&&Number(s.until)>now()?{chat:s.chatId,id:s.msgId,until:Number(s.until)}:null;
  }
  function myPos(){var m=myShare();if(m&&m.lat!=null)return m;return st.al.on&&st.al.last?st.al.last:null}
  function imgTag(code,cls){return '<img'+(cls?' class="'+cls+'"':'')+' src="'+esc(avatarOf(code))+'" alt=""'+fallbackAvatarAttr(nameOf(code),code,false)+'>'}
  function draw(){
    if(!st.open||!panel)return;
    var all=list(),t=now();
    if(st.pick&&!st.shares[st.pick])st.pick='';
    drawMarks(all);
    if(st.mode==='pick'){drawPicker();return}
    if(st.mode==='always'){drawAlways();return}
    var h='',p=st.pick&&st.shares[st.pick];
    if(p){
      var pr=formatPresence(p.code),old=t-p.at>FRESH_MS;
      h+='<div class="fm-card"><div class="fm-who">'+imgTag(p.code)
        +'<div><div class="fm-name"'+dirAttr(nameOf(p.code))+'><span class="noi18n">'+esc(nameOf(p.code))+'</span></div>'
        +'<div class="fm-seen'+(pr.online?' on':'')+'">'+esc(pr.text||'')+'</div></div>'
        +'<button type="button" class="m-icon-btn" data-fm="unpick" aria-label="إغلاق">'+ic('close')+'</button></div>'
        +(myPos()?'<div class="fm-when"><span>'+esc('على بعد '+far(dist(myPos(),p)))+'</span></div>':'')
        +'<div class="fm-when"><span>'+esc((old?'آخر تحديث للموقع ':'حُدّث الموقع ')+ago(p.at))+'</span>'+(p.always?'':' · <span>'+esc(left(p.until))+'</span>')+(old?'<br><span>'+esc('ربما أغلق التطبيق عنده، فلا يتحدّث موقعه.')+'</span>':'')+'</div>'
        +'<div class="fm-acts"><button type="button" class="m-btn" data-fm="chat">'+ic('chat','svg-ic-sm')+'<span>رسالة</span></button>'
        +'<button type="button" class="m-btn tonal" data-fm="call">'+ic('phone','svg-ic-sm')+'<span>اتصال</span></button>'
        +'<a class="m-btn ghost" target="_blank" rel="noopener noreferrer" href="'+esc('https://www.google.com/maps?q='+p.lat+','+p.lng)+'">'+ic('pin','svg-ic-sm')+'<span>الاتجاهات</span></a></div></div>';
    }else if(all.length){
      h+='<div class="fm-faces" role="list">'+all.map(function(s){
        return '<button type="button" role="listitem" class="fm-face'+(t-s.at>FADE_MS?' old':'')+'" data-fm="pick" data-code="'+esc(s.code)+'">'+imgTag(s.code)
          +'<span class="noi18n"'+dirAttr(nameOf(s.code))+'>'+esc(nameOf(s.code))+'</span><small>'+esc(ago(s.at))+'</small></button>';
      }).join('')+'</div>';
    }else{
      h+='<div class="fm-empty"><b>لا أحد يشاركك موقعه الآن</b>يظهر صديقك هنا عندما يختار «بثّ حيّ» من زر الموقع في محادثتكما، أو يضعك في «موقعي على الخريطة».</div>';
    }
    if(friendCodes().length){
      h+=st.al.on
        ?'<div class="fm-mine"><span>'+esc('يراك على الخريطة: '+ar(st.al.list.length)+' من أصحابك')+'</span><span class="fm-two"><button type="button" class="m-btn tonal sm" data-fm="always">تعديل</button><button type="button" class="m-btn danger sm" data-fm="ghost">وضع الشبح</button></span></div>'
        :'<div class="fm-mine"><span>'+esc('موقعي على الخريطة: لا أحد يراه')+'</span><button type="button" class="m-btn tonal sm" data-fm="always">اختر من يراه</button></div>';
    }
    var m=myShare();
    if(m){
      var to=codeOfChat(m.chat);
      h+='<div class="fm-mine"><span><span class="llv-dot"></span>'+'<span>'+esc('تشارك موقعك مع')+'</span> <span class="noi18n"'+dirAttr(nameOf(to))+'>'+esc(to?nameOf(to):'صديق')+'</span> · <span>'+esc(left(m.until))+'</span></span>'
        +'<button type="button" class="m-btn danger sm" data-fm="stop">إيقاف</button></div>';
    }else if(friendCodes().length){
      h+='<div class="fm-mine"><span>'+esc('بثّ حيّ لصديق واحد، لمدة تختارها.')+'</span><button type="button" class="m-btn tonal sm" data-fm="share">'+ic('pin','svg-ic-sm')+'<span>بثّ حيّ</span></button></div>';
    }
    panel.innerHTML=h;
    wire();
  }
  function drawPicker(){
    var codes=friendCodes().slice().sort(function(a,b){return nameOf(a).localeCompare(nameOf(b),'ar')});
    panel.innerHTML='<div class="fm-pick"><h2>مع من تشارك موقعك؟</h2><p class="field-hint">يراه هذا الصديق وحده، ويتوقف وحده بعد المدّة التي تختارها.</p>'
      +codes.map(function(c){return '<button type="button" class="fm-row" data-fm="to" data-code="'+esc(c)+'">'+imgTag(c)+'<span class="noi18n"'+dirAttr(nameOf(c))+'>'+esc(nameOf(c))+'</span></button>'}).join('')
      +'<button type="button" class="m-btn ghost" data-fm="unpick">رجوع</button></div>';
    wire();
  }
  function drawAlways(){
    var codes=friendCodes().slice().sort(function(a,b){return nameOf(a).localeCompare(nameOf(b),'ar')}),on=st.al.on?st.al.list:(lsJson('ourchat.fmlist.'+me.user)||[]);
    panel.innerHTML='<div class="fm-pick fm-al"><h2>من يرى موقعك على الخريطة؟</h2><p class="field-hint">يرى من تختاره آخر مكان لك. يتحدّث مكانك وأنت تفتح التطبيق فقط، ويختفي بعد يوم إن لم تفتحه. يُقفل لكل صديق مثل رسائلكما.</p>'
      +codes.map(function(c){return '<label class="fm-row"><input type="checkbox" data-al="'+esc(c)+'"'+(on.indexOf(c)>=0?' checked':'')+'>'+imgTag(c)+'<span class="noi18n"'+dirAttr(nameOf(c))+'>'+esc(nameOf(c))+'</span></label>'}).join('')
      +'<div class="fm-btns"><button type="button" class="m-btn" data-fm="alsave">احفظ</button><button type="button" class="m-btn ghost" data-fm="unpick">رجوع</button></div></div>';
    wire();
  }
  function lsJson(k){try{var v=JSON.parse(lsGet(k)||'null');return Array.isArray(v)?v:null}catch(e){return null}}
  function wire(){
    panel.querySelectorAll('[data-fm]').forEach(function(b){b.onclick=function(){act(b.dataset.fm,b.dataset.code)}});
  }
  function act(what,code){
    var p=st.shares[st.pick];
    if(what==='pick'){pick(code,true);return}
    if(what==='unpick'){st.pick='';st.mode='';draw();return}
    if(what==='chat'&&p){var c=p.code;close().then(function(){openChat(c)});return}
    if(what==='call'&&p){var c2=p.code;close().then(function(){quickCall(c2,false)});return}
    if(what==='stop'){var m=myShare();if(m)stopMyShare(m.id);setTimeout(draw,300);return}
    if(what==='always'){st.mode='always';draw();return}
    if(what==='alsave'){
      var list=[].map.call(panel.querySelectorAll('input[data-al]:checked'),function(i){return i.dataset.al});
      if(list.length&&!navigator.geolocation){toast('جهازك لا يدعم تحديد الموقع','err');return}
      alSave(list).then(function(ok){if(!ok)return;st.mode='';draw();toast(list.length?'يرى موقعك الآن '+ar(st.al.list.length)+' من أصحابك':'لا أحد يرى موقعك الآن','ok')});
      return;
    }
    if(what==='ghost'){alSave([]).then(function(ok){if(ok){draw();toast('وضع الشبح: لا أحد يرى موقعك الآن','ok')}});return}
    if(what==='share'){
      if(!navigator.geolocation){toast('جهازك لا يدعم تحديد الموقع','err');return}
      st.mode='pick';draw();return;
    }
    if(what==='to'&&code){
      askShareMins().then(function(mins){
        if(!mins)return;
        st.mode='';draw();
        startLiveShare(mins,cid(me.code,code));
        watchMine();
      });
    }
  }
  /* my own face comes once the phone has said where it is */
  function watchMine(){var n=0,iv=setInterval(function(){n++;draw();if(n>12||!st.open||myShare()&&myShare().lat!=null)clearInterval(iv)},1000)}
  function pick(code,fly){
    st.pick=code;st.mode='';
    var s=st.shares[code];
    if(fly&&s&&st.map)try{st.map.setView([s.lat,s.lng],Math.max(st.map.getZoom(),15))}catch(e){}
    draw();
  }

  function pinIcon(L,code,cls,label){
    return L.divIcon({className:'fm-divicon',html:'<div class="fm-pin'+(cls?' '+cls:'')+'"><img src="'+esc(code?avatarOf(code):myPic())+'" alt="" onerror="this.onerror=null;this.src='+esc(JSON.stringify(code?letterOf(code):''))+'"><span class="noi18n"'+dirAttr(label)+'>'+esc(label)+'</span></div>',iconSize:[110,72],iconAnchor:[55,30]});
  }
  function myPic(){try{return getAvatar(me.code)}catch(e){return ''}}
  function drawMarks(all){
    if(!st.map||!st.L)return;
    var L=st.L,seen={},t=now(),pts=[];
    all.forEach(function(s){
      seen[s.code]=1;pts.push([s.lat,s.lng]);
      var cls=(t-s.at>FADE_MS?'old':'')+(st.pick===s.code?' pick':''),k=s.code+'|'+cls,mk=st.marks[s.code];
      if(mk){mk.setLatLng([s.lat,s.lng]);if(mk._fmk!==k){mk.setIcon(pinIcon(L,s.code,cls,nameOf(s.code)));mk._fmk=k}}
      else{
        mk=st.marks[s.code]=L.marker([s.lat,s.lng],{icon:pinIcon(L,s.code,cls,nameOf(s.code)),keyboard:true,title:nameOf(s.code)}).addTo(st.map);
        mk._fmk=k;mk.on('click',(function(c){return function(){pick(c,false)}})(s.code));
      }
    });
    Object.keys(st.marks).forEach(function(c){if(!seen[c]){try{st.map.removeLayer(st.marks[c])}catch(e){}delete st.marks[c]}});
    var m=myPos();
    if(m){
      pts.push([m.lat,m.lng]);
      if(st.myMark)st.myMark.setLatLng([m.lat,m.lng]);
      else st.myMark=L.marker([m.lat,m.lng],{icon:pinIcon(L,'','me','أنت'),keyboard:false}).addTo(st.map);
    }else if(st.myMark){try{st.map.removeLayer(st.myMark)}catch(e){}st.myMark=null}
    /* everybody in sight when the page opens or somebody new comes, not on every step they take: that would pull the map from under the finger */
    var who=all.map(function(s){return s.code}).sort().join(' ')+(m?' me':'');
    if(pts.length&&who!==st.fit){
      st.fit=who;
      try{if(pts.length===1)st.map.setView(pts[0],15);else st.map.fitBounds(pts,{padding:[50,50],maxZoom:16})}catch(e){}
    }
  }

  /* ---------- موقعي على الخريطة (always) ---------- */
  var AL_EVERY=120000,AL_MOVE=40,AL_STILL=600000,REMIND_MS=3*86400000;
  function alKey(){return 'ourchat.fmalways.'+me.user}
  /* my list, as the server has it: another phone of mine may have changed it */
  async function alPrefs(){
    var r;try{r=await db.rpc('loc_prefs_get')}catch(e){return}
    if(!r||r.error)return;
    alSet(Array.isArray(r.data)?r.data:[]);
    draw();
  }
  function alSet(list){
    st.al.list=list.filter(function(c){return friendCodes().indexOf(c)>=0});st.al.known=true;
    var was=st.al.on;st.al.on=st.al.list.length>0;
    if(st.al.on){lsSet(alKey(),'1');lsSet('ourchat.fmlist.'+me.user,JSON.stringify(st.al.list));if(!was)alStart()}
    else{lsDel(alKey());if(was)alStop()}
  }
  async function alSave(list){
    var r;try{r=await db.rpc('loc_prefs_set',{p_viewers:list})}catch(e){r={error:e}}
    if(!r||r.error){toast('لم نستطع الحفظ. تأكد من الإنترنت ثم حاول ثانية.','err');return false}
    var first=!st.al.on&&list.length;
    alSet(Array.isArray(r.data)?r.data:[]);
    if(first)lsSet('ourchat.fmremind.'+me.user,String(Date.now()));
    if(st.al.on)alPush(true);
    return true;
  }
  function alStart(){
    if(st.al.timer)return;
    st.al.timer=setInterval(function(){if(document.visibilityState==='visible')alPush(false)},AL_EVERY);
    document.addEventListener('visibilitychange',alVis);
    alPush(false);watch(true);
  }
  function alStop(){
    clearInterval(st.al.timer);st.al.timer=0;st.al.last=null;
    document.removeEventListener('visibilitychange',alVis);
    if(!myShare())watch(false);
  }
  function alVis(){if(document.visibilityState==='visible')alPush(false)}
  /* where I am now, locked once for each friend who sees me. A friend whose app has no key yet gets nothing: never a place in the open */
  function alPush(force){
    if(!st.al.on||st.al.busy||!navigator.geolocation)return;
    st.al.busy=true;
    navigator.geolocation.getCurrentPosition(async function(pos){
      try{
        var p={lat:rnd5(pos.coords.latitude),lng:rnd5(pos.coords.longitude)},l=st.al.last,t=Date.now();
        if(!force&&l&&dist(l,p)<AL_MOVE&&t-l.sent<AL_STILL){st.al.busy=false;return}
        var items=[],txt=JSON.stringify({lat:p.lat,lng:p.lng,ts:t});
        for(var i=0;i<st.al.list.length;i++){
          var v=st.al.list[i],b;
          try{b=await E2E.seal(cid(me.code,v),me.user,'fmloc',txt)}catch(e){b=null}
          if(b&&E2E.isLocked(b))items.push({v:v,b:b});
        }
        if(items.length){var r=await db.rpc('loc_put',{p_items:items});if(r&&!r.error){p.sent=t;st.al.last=p}}
        else{p.sent=t;st.al.last=p}
        near();draw();
      }catch(e){}
      st.al.busy=false;
    },function(){st.al.busy=false},{enableHighAccuracy:false,maximumAge:60000,timeout:20000});
  }
  /* every three days: «ما زلت تشارك موقعك» */
  function alRemind(){
    if(!st.al.on)return;
    var k='ourchat.fmremind.'+me.user,was=Number(lsGet(k))||0;
    if(!was){lsSet(k,String(Date.now()));return}
    if(Date.now()-was<REMIND_MS)return;
    lsSet(k,String(Date.now()));
    uiDialog({title:'ما زلت تشارك موقعك',text:'يرى '+ar(st.al.list.length)+' من أصحابك آخر مكان لك على الخريطة. تستطيع الإيقاف الآن أو تغيير من يراه من «خريطة الأصحاب».',icon:'pin',okText:'أبقِها',altText:'أوقف المشاركة',cancelText:false}).then(function(v){
      if(v==='alt')alSave([]).then(function(ok){if(ok)toast('وضع الشبح: لا أحد يرى موقعك الآن','ok')});
    });
  }
  /* when the app opens, on a phone where it was on (app.js) */
  function boot(){alPrefs().then(alRemind)}

  return {open:open,close:close,watch:watch,boot:boot,back:function(){close(true)}};
})();
