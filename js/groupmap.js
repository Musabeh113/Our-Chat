/* ============================================================
   Our chat — خريطة مواقع المجتمعين (group live map)
   Opt-in: in a group call, each participant may share their live
   location; everyone sees the markers on one map. Useful to find
   each other at a venue/exhibition. Positions broadcast over the
   room channel (roomCallCh) as av_sig payloads tagged {gm:1};
   calls.js routes them here via groupMapOnSignal(d).
   The map uses Leaflet + OpenStreetMap, lazy-loaded from a CDN; if
   that can't load (offline), a name + open-in-maps list still works.
   Nothing is shared until the user taps "share"; coords are rounded.
   Depends on globals from calls.js: $, roomCallCh, getRoomSelfId,
   me, inRoomCall; and optional toast.
   ============================================================ */
(function(){
  var LEAFLET_CSS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  var LEAFLET_JS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  var SHARE_MS=90000;            // re-broadcast heartbeat
  var STALE_MS=180000;           // drop a marker after this with no update
  var gm={ open:false, sharing:false, watchId:0, hb:0, me:{lat:0,lng:0,has:false}, peers:{}, map:null, layer:{}, L:null, loading:false, fit:'' };
  var box=null, mapEl=null, listEl=null, shareBtn=null;

  function gstage(){ return $('grpCallStage')||null; }
  function self(){ return (typeof getRoomSelfId==='function')?getRoomSelfId():'me'; }
  function selfName(){ return (window.me&&(me.name||me.user))||'مشارك'; }
  function rnd5(n){ return Math.round(n*1e5)/1e5; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function toastSafe(m,k){ try{ if(typeof toast==='function')toast(m,k||''); }catch(e){} }

  function ensureStyle(){
    if($('gmStyle'))return;
    var s=document.createElement('style'); s.id='gmStyle';
    s.textContent=[
      '.gm-box{position:absolute;inset:0;z-index:44;display:none;flex-direction:column;background:var(--meet-dark);color:#fff}',
      '.gm-box.on{display:flex}',
      '.gm-top{display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:700;font-size:calc(15px*var(--fs))}',
      '.gm-top span{flex:1;min-width:0}',
      '.gm-top button{flex:none;width:40px;height:40px;padding:0;border:0;border-radius:50%;background:var(--meet-btn);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}',
      '.gm-map{flex:1;min-height:140px;background:#1a1d22}',
      '.gm-say{margin:0;height:100%;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;color:#c9d4e3;font-size:calc(15px*var(--fs));line-height:1.6}',
      '.gm-list{max-height:34%;overflow:auto;padding:8px 12px;display:flex;flex-direction:column;gap:6px;border-top:1px solid rgba(255,255,255,.1)}',
      '.gm-row{display:flex;align-items:center;gap:8px;font-size:calc(13.5px*var(--fs))}',
      '.gm-row .gm-dot{width:10px;height:10px;border-radius:50%;background:#0a84ff;flex:none}',
      '.gm-av{width:30px;height:30px;border-radius:50%;object-fit:cover;flex:none;background:#333;border:2px solid #0a84ff}',
      '.gm-av.me{border-color:#34c759}',
      '.gm-divicon{background:none;border:0}',
      '.gm-pin{width:40px;height:40px;border-radius:50%;object-fit:cover;border:3px solid #0a84ff;box-shadow:0 1px 4px rgba(0,0,0,.55);background:#333}',
      '.gm-pin.me{border-color:#34c759}',
      '.gm-row a{margin-inline-start:auto;color:#5aa9ff;text-decoration:none;font-weight:600}',
      '.gm-bar{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(255,255,255,.1)}',
      '.gm-share{flex:1;background:var(--ok);border:0;color:var(--ok-ink);font-weight:700;font-size:calc(14px*var(--fs));padding:11px;border-radius:12px;cursor:pointer}',
      '.gm-share.on{background:#c0392b;color:#fff}',
      '.gm-empty{color:#c9d4e3;text-align:center;padding:10px;font-size:calc(13px*var(--fs))}'
    ].join('');
    document.head.appendChild(s);
  }

  function build(){
    var st=gstage(); if(!st)return false;
    ensureStyle();
    if(box&&box.parentNode===st)return true;
    if(box&&box.parentNode){try{box.parentNode.removeChild(box)}catch(e){}}
    box=document.createElement('div'); box.className='gm-box';
    var top=document.createElement('div'); top.className='gm-top';
    var ttl=document.createElement('span'); ttl.textContent='خريطة المجتمعين'; top.appendChild(ttl);
    var fs=document.createElement('button'); fs.type='button'; fs.className='gm-fs'; fs.onclick=function(){ toggleStageBig(); syncFs(); }; top.appendChild(fs);
    var x=document.createElement('button'); x.type='button'; x.className='gm-close'; x.innerHTML=ic('close'); x.setAttribute('aria-label','إغلاق'); x.onclick=function(){close()}; top.appendChild(x);
    mapEl=document.createElement('div'); mapEl.className='gm-map';
    listEl=document.createElement('div'); listEl.className='gm-list';
    var bar=document.createElement('div'); bar.className='gm-bar';
    shareBtn=document.createElement('button'); shareBtn.type='button'; shareBtn.className='gm-share'; shareBtn.onclick=toggleShare;
    bar.appendChild(shareBtn);
    box.appendChild(top); box.appendChild(mapEl); box.appendChild(listEl); box.appendChild(bar);
    st.appendChild(box); syncFs();
    if(window.ResizeObserver)new ResizeObserver(function(){ try{ if(gm.map)gm.map.invalidateSize(); }catch(e){} }).observe(mapEl);   // the phone was turned, or the call made big
    return true;
  }
  /* On a computer: the whole call screen big, with the map in it (on a phone it always is) */
  function syncFs(){ var b=box&&box.querySelector('.gm-fs'); if(b){ b.innerHTML=ic(roomBig?'shrink':'expand'); b.setAttribute('aria-label',roomBig?'تصغير':'ملء الشاشة'); } }

  /* ---------- Leaflet lazy load ---------- */
  function lazyLeaflet(cb){
    if(window.L){ gm.L=window.L; cb(window.L); return; }
    if(gm.loading){ var iv=setInterval(function(){ if(window.L){clearInterval(iv);gm.L=window.L;cb(window.L);} },200); setTimeout(function(){clearInterval(iv); if(!window.L)cb(null);},8000); return; }
    gm.loading=true;
    if(!document.querySelector('link[data-gm="1"]')){ var l=document.createElement('link'); l.rel='stylesheet'; l.href=LEAFLET_CSS; l.setAttribute('data-gm','1'); document.head.appendChild(l); }
    var s=document.createElement('script'); s.src=LEAFLET_JS; s.async=true;
    s.onload=function(){ gm.L=window.L||null; cb(gm.L); };
    s.onerror=function(){ gm.loading=false; cb(null); };
    document.head.appendChild(s);
  }

  /* ---------- transport ---------- */
  function send(obj){
    try{ if(typeof roomCallCh!=='undefined'&&roomCallCh)
      roomCallCh.send({type:'broadcast',event:'av_sig',payload:Object.assign({gm:1,from:self(),name:selfName()},obj)}); }catch(e){}
  }

  /* ---------- open / close ---------- */
  function toggle(){ if(gm.open)close(); else open(); }
  function open(){
    if(!build())return;
    gm.open=true; gm.fit=''; box.classList.add('on');
    if(typeof pushLayer==='function')pushLayer('gmap');
    syncFs(); syncShareBtn();
    if(!gm.map)mapSays('جاري فتح الخريطة…');
    lazyLeaflet(function(L){ mapSays(L?'':'لم نستطع فتح الخريطة. تأكد من الإنترنت، ثم أغلقها وافتحها.'); initMap(L); render(); });
    render();
    try{ var b=$('grpMapBtn'); if(b)b.classList.add('is-on'); }catch(e){}
  }
  /* on the empty place of the map, while there is no map */
  function mapSays(s){ if(mapEl&&!gm.map)mapEl.innerHTML=s?'<p class="gm-say">'+s+'</p>':''; }
  function close(fromPop){
    if(gm.open&&!fromPop&&typeof dropLayer==='function')dropLayer('gmap');
    gm.open=false; if(box)box.classList.remove('on');
    try{ var b=$('grpMapBtn'); if(b)b.classList.remove('is-on'); }catch(e){}
  }

  function initMap(L){
    if(!L||gm.map||!mapEl)return;
    try{
      gm.map=L.map(mapEl,{attributionControl:true,zoomControl:true});
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(gm.map);
      gm.map.setView([25.2048,55.2708],10); // default: Dubai, until we have a point
      setTimeout(function(){ try{gm.map.invalidateSize()}catch(e){} },150);
    }catch(e){ gm.map=null; }
  }

  function myAvatar(){ try{ var u=(window.avatarsByCode&&me&&avatarsByCode[me.code])||(me&&me.avatar_url)||''; return (typeof safeUrl==='function')?safeUrl(u):u; }catch(e){ return ''; } }
  function letterFallback(p){ return (typeof letterAvatar==='function')?letterAvatar(p.name||'؟',p.id,false):''; }
  /* Their picture, or the same coloured letter that stands for them on the call screen */
  function markerSrc(p){
    var av=(p.av&&typeof safeUrl==='function')?safeUrl(p.av):(p.av||''); if(av)return av;
    try{ return (p.me?!isGuestMode&&getAvatar(me.code):roomPeerAvatar(p.id,p.name))||letterFallback(p); }catch(e){ return letterFallback(p); }
  }
  function avatarIcon(L,p){ var src=markerSrc(p); return L.divIcon({className:'gm-divicon',html:'<img class="gm-pin'+(p.me?' me':'')+'" src="'+esc(src)+'" alt="">',iconSize:[44,44],iconAnchor:[22,22],popupAnchor:[0,-22]}); }
  function allPoints(){
    var pts=[]; var now=Date.now();
    if(gm.me.has)pts.push({id:self(),name:selfName(),lat:gm.me.lat,lng:gm.me.lng,me:true,av:myAvatar()});
    Object.keys(gm.peers).forEach(function(k){ var p=gm.peers[k]; if(now-p.ts<STALE_MS)pts.push({id:k,name:p.name,lat:p.lat,lng:p.lng,av:p.av||''}); });
    return pts;
  }
  function render(){
    if(!box)return;
    var pts=allPoints();
    // list (always)
    listEl.innerHTML='';
    if(!pts.length){ var e=document.createElement('div'); e.className='gm-empty'; e.textContent='لا أحد يشارك موقعه الآن'; listEl.appendChild(e); }
    else pts.forEach(function(p){
      var row=document.createElement('div'); row.className='gm-row';
      var av=document.createElement('img'); av.className='gm-av'+(p.me?' me':''); av.alt=''; av.src=markerSrc(p); av.onerror=(function(pp){return function(){this.onerror=null;this.src=letterFallback(pp);};})(p);
      var nm=document.createElement('span'); nm.textContent=p.me?(selfName()+' (أنت)'):p.name;
      var a=document.createElement('a'); a.href='https://www.openstreetmap.org/?mlat='+p.lat+'&mlon='+p.lng+'#map=16/'+p.lat+'/'+p.lng; a.target='_blank'; a.rel='noopener'; a.textContent='فتح';
      row.appendChild(av); row.appendChild(nm); row.appendChild(a); listEl.appendChild(row);
    });
    // map markers
    if(gm.map&&gm.L){
      var L=gm.L, seen={};
      pts.forEach(function(p){ seen[p.id]=1;
        if(gm.layer[p.id]){ gm.layer[p.id].setLatLng([p.lat,p.lng]); }
        else { gm.layer[p.id]=L.marker([p.lat,p.lng],{icon:avatarIcon(L,p)}).addTo(gm.map).bindPopup(esc(p.me?selfName()+' (أنت)':p.name)); }
      });
      Object.keys(gm.layer).forEach(function(id){ if(!seen[id]){ try{gm.map.removeLayer(gm.layer[id])}catch(e){} delete gm.layer[id]; } });
      /* Show everyone when the map opens or someone new appears. Not on every step somebody takes: that would pull the map away while you look around. */
      var who=pts.map(function(p){return p.id}).sort().join(' ');
      if(pts.length&&who!==gm.fit){
        gm.fit=who;
        try{
          if(pts.length===1)gm.map.setView([pts[0].lat,pts[0].lng],15);
          else gm.map.fitBounds(pts.map(function(p){return [p.lat,p.lng];}),{padding:[40,40],maxZoom:16});
        }catch(e){}
      }
    }
  }

  /* ---------- share my location ---------- */
  function toggleShare(){ if(gm.sharing)stopShare(); else startShare(); }
  function startShare(){
    if(!navigator.geolocation){ toastSafe('جهازك لا يدعم تحديد الموقع','err'); return; }
    gm.sharing=true; syncShareBtn();
    gm.watchId=navigator.geolocation.watchPosition(function(pos){
      gm.me={lat:rnd5(pos.coords.latitude),lng:rnd5(pos.coords.longitude),has:true};
      broadcastPos(); render();
    },function(err){
      stopShare(); toastSafe('تعذّر تحديد موقعك. فعّل إذن الموقع.','err');
    },{enableHighAccuracy:true,maximumAge:10000,timeout:20000});
    if(gm.hb)clearInterval(gm.hb);
    gm.hb=setInterval(function(){ if(gm.sharing&&gm.me.has)broadcastPos(); },SHARE_MS);
  }
  function broadcastPos(){ if(gm.me.has)send({gm_t:'pos',lat:gm.me.lat,lng:gm.me.lng,av:myAvatar()}); }
  function stopShare(){
    gm.sharing=false; syncShareBtn();
    if(gm.watchId){try{navigator.geolocation.clearWatch(gm.watchId)}catch(e){} gm.watchId=0;}
    if(gm.hb){clearInterval(gm.hb);gm.hb=0;}
    gm.me={lat:0,lng:0,has:false};
    send({gm_t:'stop'});
    render();
  }
  function syncShareBtn(){ if(shareBtn){ shareBtn.textContent=gm.sharing?'إيقاف المشاركة':'شارك موقعي'; shareBtn.classList.toggle('on',gm.sharing); } }

  /* ---------- incoming ---------- */
  function onSignal(d){
    if(!d||d.from===self())return;
    if(d.gm_t==='pos'&&typeof d.lat==='number'&&typeof d.lng==='number'){ gm.peers[d.from]={name:d.name||'مشارك',lat:d.lat,lng:d.lng,av:(typeof d.av==='string'?d.av:''),ts:Date.now()}; if(gm.open)render(); }
    else if(d.gm_t==='stop'){ delete gm.peers[d.from]; if(gm.map&&gm.layer[d.from]){try{gm.map.removeLayer(gm.layer[d.from])}catch(e){} delete gm.layer[d.from];} if(gm.open)render(); }
  }

  function reset(){
    if(gm.sharing)stopShare();
    gm.peers={}; gm.me={lat:0,lng:0,has:false};
    if(gm.map){ try{gm.map.remove()}catch(e){} gm.map=null; }
    gm.layer={};
    close();
  }

  // expose
  window.gmToggle=toggle;
  window.groupMapOnSignal=onSignal;
  window.groupMapReset=reset;
  window.groupMapBack=function(){ close(true); };
  window.groupMapClose=function(){ if(gm.open)close(); };
  window.groupMapDrop=function(pid){ onSignal({from:pid,gm_t:'stop'}); };   // someone left the call: off the map too
  window.groupMapWelcome=function(){ if(gm.sharing)broadcastPos(); };   // someone joined late: do not make them wait for the next round
})();
