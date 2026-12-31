/* =========================================================
   What two people sent each other, on the page of one of them (friendModal)
   Photos, videos, voice notes, links and files of their chat, newest first, in five kinds. A tap opens it here.
   It is all found and opened on this phone: what two people send each other is locked, and the server cannot read it.
   It asks the server for the same messages that the chat asks for (js/chat.js), only by kind. Nothing is kept or sent.
   Stickers have a kind of their own: the ones a person made (a photo) and the ones of the add-ons (msg_type 'ax', js/addons.js).
   Left out: what was seen once (view_once), what has gone (disappearing), and what was cleared from the chat.
   ========================================================= */
window.Media=window.Media||(function(){
  var KINDS=[['image','image','صور'],['video','video','فيديو'],['voice','mic','صوت'],['link','link','روابط'],['file','file','ملفات'],['sticker','emoji','ملصقات']];
  var NONE={image:'لا توجد صور بينكما بعد.',video:'لا توجد فيديوهات بينكما بعد.',voice:'لا توجد رسائل صوتية بينكما بعد.',link:'لا توجد روابط بينكما بعد.',file:'لا توجد ملفات بينكما بعد.',sticker:'لا توجد ملصقات بينكما بعد.'};
  var FILES=['image','video','voice','file','ax'],PAGE=60,TPAGE=200,STRIP=4,ENOUGH=12;
  var LINK=/((?:https?:\/\/|www\.)[^\s<>"']+|[a-zA-Z0-9-]+\.(?:github\.io|com|net|org|io|app|me|co|ae)(?:\/[^\s<>"']*)?)/gi;
  var st=null;          // the person whose page is open: their chat, and what was found so far (f: files, t: words with links)
  var kind='image',audio=null,playing='',looker=null;

  function fresh(code){
    st={code:code,chat:cid(me.code,code),files:[],links:[],byId:{},
      fOld:null,tOld:null,fMore:true,tMore:true,fBusy:null,tBusy:null,fErr:false,tErr:false};
    return st;
  }
  function same(s){return st===s}
  // The kind it is shown under. An add-on message that is not a sticker is not shown.
  function axStk(x){return x.msg_type==='ax'&&!x._e2eFail&&String(x.text||'').split('␟')[1]==='stk1'}
  function kindOf(x){return x.msg_type==='ax'?(axStk(x)?'sticker':''):x.msg_type==='image'&&isStickerText(x.text)?'sticker':x.msg_type}

  /* ---------- from the server ---------- */
  function linksOf(x){
    var out=[],t=String(x.text||''),m,had={};
    LINK.lastIndex=0;
    while((m=LINK.exec(t))){
      var clean=m[0].replace(/[.,!?؛،)]+$/,''),href=/^https?:\/\//i.test(clean)?clean:'https://'+clean,host='';
      try{host=new URL(href).hostname.replace(/^www\./i,'')}catch(e){continue}
      if(!/^https?:$/i.test(new URL(href).protocol)||had[href])continue;
      had[href]=1;out.push({row:x,href:href,host:host,show:clean});
    }
    return out;
  }
  // w: 'f' the photos, videos, voice notes and files, 't' the words (for the links in them). One page older each time.
  function more(s,w){
    var busy=w+'Busy';
    if(s[busy])return s[busy];
    return s[busy]=(async function(){
      var files=w==='f',n=files?PAGE:TPAGE,old=s[w+'Old'],r;
      var ca=typeof chatClearedAt==='function'?chatClearedAt(s.chat):null;
      try{
        var q=db.from('messages').select('*').eq('chat_id',s.chat);
        q=files?q.in('msg_type',FILES):q.eq('msg_type','text');
        if(ca)q=q.gt('created_at',ca);
        if(old)q=q.lt('created_at',old);
        r=await q.order('created_at',{ascending:false}).limit(n);
      }catch(e){r={error:e}}
      if(r&&r.data)try{await E2E.openRows(r.data)}catch(e){}
      s[busy]=null;
      if(!same(s))return;
      if(!r||r.error||!Array.isArray(r.data)){s[w+'Err']=true;return}
      s[w+'Err']=false;
      if(r.data.length<n)s[w+'More']=false;
      if(r.data.length)s[w+'Old']=r.data[r.data.length-1].created_at;
      var now=Date.now();
      r.data.forEach(function(x){
        if(x.view_once||x.expires_at&&Date.parse(x.expires_at)<=now)return;
        if(files){
          if(x._mkFail||!kindOf(x)||s.byId[x.id])return;
          if(x.msg_type!=='ax'&&!x._mk&&!plainUrl(x))return;
          s.byId[x.id]=x;s.files.push(x);
        }else if(!x._e2eFail)linksOf(x).forEach(function(l){s.links.push(l)});
      });
    })();
  }
  function plainUrl(x){return safeUrl(String(x.attachment_url||'').split('#')[0])}
  function shownUrl(x){return x._mk?E2E.mediaCached(x):plainUrl(x)}
  function urlOf(x){
    if(x._mk)return E2E.mediaUrl(x);
    var u=plainUrl(x);return u?Promise.resolve(u):Promise.reject(new Error('no_url'));
  }
  function count(s,k){return k==='link'?s.links.length:s.files.filter(function(x){return kindOf(x)===k}).length}
  // Pages are fetched until there are enough of this kind to fill the sheet, or there is no more.
  async function fill(){
    var s=st,k=kind,w=k==='link'?'t':'f',tries=0;
    while(same(s)&&kind===k&&s[w+'More']&&!s[w+'Err']&&count(s,k)<ENOUGH&&tries<4){
      tries++;var p=more(s,w);draw();await p;
    }
    if(same(s)){draw();if(w==='f')drawStrip(s)}
  }

  /* ---------- on the page of the person ---------- */
  function strip(code){
    if(!me||!code)return;
    var s=fresh(code);
    drawStrip(s);
    more(s,'f').then(function(){if(same(s)){drawStrip(s);if(isOpen())draw()}});
  }
  function thumbHTML(x){
    var u=shownUrl(x);
    return '<span class="md-th" data-md="'+esc(x.id)+'">'+(u?'<img src="'+esc(u)+'" alt="">':'<img alt="">')+'</span>';
  }
  function drawStrip(s){
    var box=$('fmMedia');if(!box||selectedProfileCode!==s.code)return;
    style();
    var pics=s.files.filter(function(x){return kindOf(x)==='image'}).slice(0,STRIP);
    box.innerHTML='<button type="button" class="fm-media-row" onclick="Media.open()">'
      +'<span class="fmm-ic">'+ic('image')+'</span>'
      +'<span class="fmm-t"><b>الوسائط</b><small>صور، فيديو، صوت، روابط، ملفات</small></span>'
      +(pics.length?'<span class="fmm-pics" aria-hidden="true">'+pics.map(thumbHTML).join('')+'</span>':'')
      +'<svg class="svg-ic-sm flip-x fmm-go" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(ICONS.back||'')+'"/></svg></button>';
    look(box);
  }

  /* ---------- the sheet ---------- */
  function isOpen(){var m=$('mediaModal');return !!(m&&m.classList.contains('on'))}
  function build(){
    if($('mediaModal'))return;
    style();
    document.body.insertAdjacentHTML('beforeend',
      '<div id="mediaModal" class="modal-backdrop" onclick="if(event.target===this)hideModal(\'mediaModal\')">'
      +'<div class="modal-card md-card" role="dialog" aria-modal="true" aria-labelledby="mdTitle">'
      +'<div class="modal-hdr"><div class="md-hd"><h3 id="mdTitle">الوسائط</h3><span id="mdWho" class="md-who noi18n" dir="auto"></span></div>'
      +'<button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'mediaModal\')" aria-label="إغلاق">'+ic('close')+'</button></div>'
      +'<div id="mdKinds" class="md-kinds" role="group" aria-label="ما نوع الوسائط؟">'
      +KINDS.map(function(k){return '<button type="button" class="chip" data-kind="'+k[0]+'" aria-pressed="false">'+ic(k[1],'svg-ic-sm')+'<span>'+k[2]+'</span></button>'}).join('')
      +'</div><div id="mdList" class="md-list"></div></div></div>'
      +'<div id="mdView" class="modal-backdrop md-view" onclick="if(event.target===this)hideModal(\'mdView\')">'
      +'<div class="md-vcard" role="dialog" aria-modal="true" aria-label="فيديو"><div class="md-vbar"><button type="button" class="m-icon-btn" onclick="hideModal(\'mdView\')" aria-label="إغلاق">'+ic('close')+'</button></div>'
      +'<video id="mdVideo" controls playsinline preload="metadata"></video></div></div>');
    $('mdKinds').addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b||b.dataset.kind===kind)return;
      kind=b.dataset.kind;stop();draw();fill();
      try{b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'})}catch(e){}
      $('mdList').scrollTop=0;
    });
    modalHooks.mediaModal=function(){stop()};
    modalHooks.mdView=function(){var v=$('mdVideo');try{v.pause()}catch(e){}v.removeAttribute('src');try{v.load()}catch(e){}};
  }
  function open(k){
    if(!st||!me)return;
    build();
    $('mdWho').textContent=namesByCode[st.code]||'';
    kind=k||(KINDS.map(function(x){return x[0]}).filter(function(x){return x!=='link'&&count(st,x)})[0])||'image';
    draw();showModal('mediaModal');fill();
  }
  function who(x){return x.from_user===me.user?'<span>أنت</span>':'<span class="noi18n" dir="auto">'+esc(namesByCode[st.code]||shownName(x.from_user))+'</span>'}
  function when(x){return '<span>'+esc(dayLabel(x.created_at))+'</span>'}
  function tileHTML(x){
    if(x.msg_type==='ax')return '<button type="button" class="md-tile" data-md="'+esc(x.id)+'" onclick="Media.show(this)" aria-label="ملصق">'+Addons.draw(x.text).html+'</button>';
    var vid=x.msg_type==='video',u=vid?'':shownUrl(x),id=esc(x.id);
    return '<button type="button" class="md-tile'+(vid?' vid':'')+'" data-md="'+id+'" onclick="Media.show(this)" aria-label="'+(vid?'تشغيل الفيديو':kindOf(x)==='sticker'?'ملصق':'فتح الصورة')+'">'
      +(vid?'<span class="md-play">'+ic('play')+'</span><small class="md-day">'+when(x)+'</small>':(u?'<img src="'+esc(u)+'" alt="">':'<img alt="">'))+'</button>';
  }
  function rowHTML(x){
    var id=esc(x.id),t=x.msg_type;
    if(t==='voice'){
      var d=/^\d{1,3}:\d\d$/.test(String(x.text||''))?' · <bdi dir="ltr">'+esc(arDigits(x.text))+'</bdi>':'';
      return '<div class="md-row"><button type="button" class="m-icon-btn md-pl'+(playing===String(x.id)?' on':'')+'" data-md="'+id+'" onclick="Media.play(this)" aria-label="تشغيل الرسالة الصوتية">'+ic(playing===String(x.id)&&audio&&!audio.paused?'pause':'play')+'</button>'
        +'<span class="md-rt"><b>'+who(x)+'</b><small>'+when(x)+d+'</small></span></div>';
    }
    var nm=!x._e2eFail&&x.text?'<b class="noi18n" dir="auto">'+esc(x.text)+'</b>':'<b>ملف مرفق</b>';
    return '<button type="button" class="md-row" data-md="'+id+'" onclick="Media.file(this)"><span class="md-ri">'+ic('file')+'</span>'
      +'<span class="md-rt">'+nm+'<small>'+who(x)+' · '+when(x)+'</small></span>'+ic('download','svg-ic-sm md-end')+'</button>';
  }
  function linkHTML(l){
    return '<a class="md-row" href="'+esc(l.href)+'" target="_blank" rel="noopener noreferrer"><span class="md-ri">'+ic('link')+'</span>'
      +'<span class="md-rt"><b class="noi18n"><bdi dir="ltr">'+esc(l.host)+'</bdi></b><small class="md-url noi18n"><bdi dir="ltr">'+esc(l.show)+'</bdi></small><small>'+who(l.row)+' · '+when(l.row)+'</small></span></a>';
  }
  function draw(){
    var s=st,list=$('mdList');if(!s||!list)return;
    $('mdKinds').querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.kind===kind?'true':'false')});
    var isL=kind==='link',w=isL?'t':'f',items=isL?s.links:s.files.filter(function(x){return kindOf(x)===kind}),html='';
    if(items.length){
      if(kind==='image'||kind==='video'||kind==='sticker')html='<div class="md-grid'+(kind==='sticker'?' stk':'')+'">'+items.map(tileHTML).join('')+'</div>';
      else html='<div class="md-rows">'+items.map(isL?linkHTML:rowHTML).join('')+'</div>';
    }
    if(s[w+'Busy'])html+='<p class="md-wait" role="status">جارٍ التحميل…</p>';
    else if(s[w+'Err'])html+='<div class="md-note"><p>'+(isOffline()?'تظهر الوسائط عندما يعود الإنترنت.':'تعذر جلب الوسائط.')+'</p><button type="button" class="m-btn tonal sm" onclick="Media.again()">إعادة المحاولة</button></div>';
    else if(s[w+'More'])html+='<button type="button" class="m-btn tonal full md-more" onclick="Media.older()">عرض الأقدم</button>';
    else if(!items.length)html='<div class="empty-state"><div class="es-ic">'+ic(KINDS.filter(function(k){return k[0]===kind})[0][1])+'</div><p>'+NONE[kind]+'</p></div>';
    list.innerHTML=html;
    look(list);
  }

  /* ---------- the locked photos are opened when they come into sight ---------- */
  function look(root){
    var l=root.querySelectorAll('[data-md] img:not([src])');if(!l.length)return;
    if(!looker&&window.IntersectionObserver)looker=new IntersectionObserver(function(es){
      es.forEach(function(e){if(e.isIntersecting){looker.unobserve(e.target);openPic(e.target)}});
    },{rootMargin:'120px'});
    l.forEach(function(im){if(looker)looker.observe(im);else openPic(im)});
  }
  function openPic(im){
    var el=im.closest('[data-md]'),x=st&&el&&st.byId[el.dataset.md];if(!x)return;
    urlOf(x).then(function(u){if(!im.getAttribute('src'))im.src=u},function(){el.classList.add(isOffline()?'md-net':'md-bad')});
  }

  /* ---------- a tap ---------- */
  function rowOf(el){return st&&el&&st.byId[el.getAttribute('data-md')]}
  function show(el){
    var x=rowOf(el);if(!x||el.dataset.opening)return;
    if(x.msg_type==='ax'){var im=el.querySelector('img'),b0=document.createElement('button');if(im&&im.getAttribute('src')){b0.setAttribute('data-src',im.src);openLightbox(b0)}return}
    el.dataset.opening='1';el.classList.add('busy');
    urlOf(x).then(function(u){
      delete el.dataset.opening;el.classList.remove('busy');
      if(x.msg_type==='video'){var v=$('mdVideo');v.src=u;showModal('mdView');v.play().catch(function(){});return}
      var b=document.createElement('button');b.setAttribute('data-src',u);openLightbox(b);
    },function(){
      delete el.dataset.opening;el.classList.remove('busy');
      fileFail(x.msg_type==='video'?'لم نستطع فتح الفيديو الآن. حاول مرة أخرى.':'لم نستطع فتح الصورة الآن. حاول مرة أخرى.');
    });
  }
  function file(el){
    var x=rowOf(el);if(!x)return;
    urlOf(x).then(function(u){downloadUrl(u,x._e2eFail?'file':x.text||'file')},function(){fileFail('لم نستطع فتح الملف الآن. حاول مرة أخرى.')});
  }
  function sync(){
    document.querySelectorAll('#mdList .md-pl').forEach(function(b){
      var on=b.dataset.md===playing;b.classList.toggle('on',on);
      b.innerHTML=ic(on&&audio&&!audio.paused?'pause':'play');
    });
  }
  function stop(){if(audio){try{audio.pause()}catch(e){}audio.onpause=audio.onplay=audio.onended=null;audio=null}playing='';sync()}
  function play(el){
    var x=rowOf(el),id=el.dataset.md;if(!x)return;
    if(playing===id&&audio){if(audio.paused)audio.play().catch(function(){});else audio.pause();return}
    stop();playing=id;sync();
    if(typeof vpAudio!=='undefined'&&vpAudio)try{vpAudio.pause()}catch(e){}     // the one playing in the chat
    urlOf(x).then(function(u){
      if(playing!==id)return;
      audio=new Audio(u);audio.onplay=audio.onpause=sync;audio.onended=function(){playing='';audio=null;sync()};
      audio.play().catch(function(){});
    },function(){if(playing===id){playing='';sync()}fileFail('لم نستطع فتح الرسالة الصوتية الآن. حاول مرة أخرى.')});
  }
  function older(){var s=st;if(!s)return;var w=kind==='link'?'t':'f',p=more(s,w);draw();p.then(function(){if(same(s)){draw();if(w==='f')drawStrip(s)}})}
  function again(){if(!st)return;st.fErr=st.tErr=false;fill()}

  /* ---------- how it looks: here, so the app does not carry it until a page is opened ---------- */
  function style(){
    if($('mdStyle'))return;
    var s=document.createElement('style');s.id='mdStyle';
    s.textContent=
      '#fmMedia:not(:empty){margin-top:12px}'
      +'.fm-media-row{display:flex;align-items:center;gap:10px;width:100%;min-height:var(--tap,44px);padding:10px 12px;border:0;border-radius:16px;background:var(--surface-2);color:var(--ink);font:inherit;text-align:start;cursor:pointer}'
      +'.fmm-ic,.md-ri{flex:none;width:38px;height:38px;border-radius:12px;background:var(--accent-soft);color:var(--accent);display:flex;align-items:center;justify-content:center}'
      +'.fmm-t,.md-rt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}'
      +'.fmm-t b,.md-rt b{font-size:calc(15px*var(--fs));font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      +'.fmm-t small,.md-rt small{font-size:calc(13px*var(--fs));color:var(--sub)}'
      +'.fmm-pics{flex:none;display:flex;gap:4px}'
      +'.md-th{display:block;width:36px;height:36px;border-radius:9px;overflow:hidden;background:var(--surface)}'
      +'.md-th img,.md-tile img{display:block;width:100%;height:100%;object-fit:cover}'
      +'.md-th img:not([src]),.md-tile img:not([src]){visibility:hidden}'
      +'.fmm-go{flex:none;color:var(--sub)}'
      +'@media(max-width:400px){.fmm-pics .md-th:nth-child(n+3){display:none}}'
      +'html[data-fs="xl"] .fmm-pics .md-th:nth-child(n+2){display:none}'
      +'.md-card{display:flex;flex-direction:column;min-height:min(560px,80vh);min-height:min(560px,80dvh)}'
      +'.md-hd{min-width:0;display:flex;flex-direction:column}'
      +'.md-who{font-size:calc(13px*var(--fs));color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      +'.md-kinds{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -20px 10px;padding:6px 20px;flex:none;position:sticky;top:-20px;z-index:1;background:var(--surface)}'
      +'.md-kinds::-webkit-scrollbar{display:none}'
      +'.md-kinds .chip{flex:none;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;min-height:40px;padding:8px 12px}'
      +'@media(max-width:460px){.md-kinds .chip .svg-ic-sm{display:none}}'
      +'.md-kinds .chip[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}'
      +'.md-list{flex:1}'
      +'.md-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}'
      +'@media(min-width:601px){.md-grid{grid-template-columns:repeat(4,1fr)}}'
      +'.md-tile{position:relative;aspect-ratio:1;border:0;padding:0;border-radius:10px;overflow:hidden;background:var(--surface-2);cursor:pointer;color:var(--ink)}'
      +'.md-tile.vid{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}'
      +'.md-play{width:42px;height:42px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:flex;align-items:center;justify-content:center}'
      +'.md-day{font-size:calc(12px*var(--fs));color:var(--sub)}'
      +'.md-tile.busy{opacity:.6}'
      +'.md-grid.stk .md-tile{background:none}'
      +'.md-grid.stk .md-tile img{object-fit:contain;width:100%;height:100%}'
      +'.md-grid.stk .md-tile>span{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%}'
      +'.md-grid.stk .md-tile .emo{font-size:calc(40px*var(--fs))}'
      +'.md-tile.md-bad::after,.md-tile.md-net::after,.md-th.md-bad::after{content:"";position:absolute;inset:0;background:var(--surface-2)}'
      +'.md-th{position:relative}'
      +'.md-rows{display:flex;flex-direction:column;gap:4px}'
      +'.md-row{display:flex;align-items:center;gap:10px;width:100%;min-height:56px;padding:8px 10px;border:0;border-radius:14px;background:none;color:var(--ink);font:inherit;text-align:start;text-decoration:none;cursor:pointer}'
      +'.md-row:hover{background:var(--surface-2)}'
      +'.md-url{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:start}'
      +'.md-end{color:var(--sub)}'
      +'.md-pl{flex:none;width:44px;height:44px;border-radius:50%;background:var(--accent-soft);color:var(--accent)}'
      +'.md-pl.on{background:var(--accent);color:var(--accent-ink)}'
      +'.md-wait,.md-note{text-align:center;color:var(--sub);font-size:calc(14px*var(--fs));padding:18px 8px}'
      +'.md-note p{margin:0 0 10px}'
      +'.md-more{margin-top:12px}'
      +'.md-view{background:rgba(0,0,0,.9)}'
      +'.md-vcard{width:100%;max-width:720px;display:flex;flex-direction:column;align-items:stretch;padding:8px;padding-bottom:calc(8px + env(safe-area-inset-bottom))}'
      +'.md-vbar{display:flex;justify-content:flex-end;padding:calc(4px + env(safe-area-inset-top)) 4px 8px}'
      +'.md-vbar .m-icon-btn{background:rgba(255,255,255,.16);color:#fff}'
      +'#mdVideo{display:block;width:100%;max-height:75vh;max-height:75dvh;border-radius:12px;background:#000}'
      +'@media(max-width:600px){.md-view{align-items:center}}';
    document.head.appendChild(s);
  }

  return {strip:strip,open:open,show:show,file:file,play:play,older:older,again:again};
})();
