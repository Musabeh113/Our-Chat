/* =========================================================
   Person page posts, likes, comments, and reports (lazy-loaded)
   Only mutual non-blocked friends (and self) call the RPCs here.
   ========================================================= */
window.Posts=window.Posts||(function(){
  var draft={text:'',items:[],audience:'friends',chosen:[],picking:false};
  var publishing=false;
  var activeCode='',loadSeq=0,postsList=[],postsById={},lastId=null,hasMore=false,moreBusy=false;
  var likeBusy={};
  var cmPostId=null,cmSeq=0,cmRows=[],cmLastId=null,cmHasMore=false,cmMoreBusy=false,cmSending=false;
  var repCtx=null,repSending=false;

  function errText(err){return String((err&&(err.message||err.details||err))||'')}
  function handleErr(err,kind,postId){
    var m=errText(err);
    if(/account_suspended/.test(m)){
      toast('حسابك موقوف، فلا تستطيع النشر الآن.','err');
      if(typeof statusCheck==='function')statusCheck(true);
      return;
    }
    if(/too_many_media/.test(m)){toast('الحد الأقصى ٢٠ صورة وفيديو واحد.','err');return}
    if(/too_many/.test(m)){
      if(kind==='post')toast('نشرت كثيراً اليوم. حاول غداً.','err');
      else if(kind==='comment')toast('علّقت كثيراً. حاول بعد قليل.','err');
      else if(kind==='report')toast('أرسلت بلاغات كثيرة اليوم. حاول غدًا.','err');
      else toast('لم أستطع، حاول مرة أخرى.','err');
      return;
    }
    if(/not_found/.test(m)){
      toast('هذا المنشور لم يعد موجوداً.','err');
      if(postId!=null)dropPostCard(Number(postId));
      return;
    }
    if(/quota/.test(m)){toast('وصلت إلى مساحتك، وهي ١٥٠ ميجابايت. احذف منشوراً قديماً ثم حاول.','err');return}
    if(/bad_audience/.test(m)){toast('بعض من اخترتهم ليسوا أصحاباً لك الآن. اختر من جديد.','err');return}
    if(/too_big/.test(m)){toast('أحد الملفات كبير جداً.','err');return}
    if(/too_long/.test(m)){toast('أطول من المسموح: النص ٢٠٠٠ حرف، والفيديو ٣٠ ثانية.','err');return}
    if(/bad_media/.test(m)){draft.items.forEach(function(x){x.asset=null});toast('لم يُقبل أحد الملفات. حاول مرة أخرى.','err');return}
    if(/bad_photo/.test(m)){
      toast('لم تُقبل الصورة. جرّب صورة أخرى.','err');
      return;
    }
    toast('لم أستطع، حاول مرة أخرى.','err');
  }
  function dropPostCard(id){
    delete postsById[id];
    postsList=postsList.filter(function(p){return Number(p.id)!==id});
    var el=document.querySelector('#ppPosts .pp-post[data-pid="'+id+'"]');
    if(el)el.remove();
    if(vw&&vw.id===id)hideModal('ppViewer');
    syncTabs();
    if(cmPostId===id&&$('ppCommentsModal'))hideModal('ppCommentsModal');
    if(repCtx&&repCtx.post===id&&$('ppRepSheet'))hideModal('ppRepSheet');
    if(!postsList.length){
      var box=$('ppPosts');
      if(box&&$('friendModal')&&$('friendModal').classList.contains('on')&&selectedProfileCode===activeCode){
        if(hasMore){showPage(activeCode);return}     // older ones are still there
        box.innerHTML='<div class="pp-empty">'+(activeCode===(me&&me.code)?'لم تنشر شيئاً بعد.':'لم ينشر شيئاً بعد.')+'</div>';
      }
    }
  }
  function rand16(){
    var chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var b=new Uint8Array(16),o='';
    (window.crypto||window.msCrypto).getRandomValues(b);
    for(var i=0;i<16;i++)o+=chars[b[i]%chars.length];
    return o;
  }
  /* ---------- Photos and a video of a post: made small on this phone, then kept in posts-media ---------- */
  var MAX_IMG=20,MAX_VID_S=30,MAX_VID_B=25*1024*1024,BUCKET='posts-media',CACHE='ourchat-postmedia';
  var VID_TYPES={'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'};
  var WHY={oneVid:'يمكن إضافة فيديو واحد فقط في المنشور.',long:'الفيديو أطول من ٣٠ ثانية. اختر مقطعاً أقصر.',big:'الفيديو كبير جداً. الحد الأقصى ٢٥ ميجابايت.',
    vtype:'لا يمكن نشر هذا النوع من الفيديو. جرّب مقطعاً آخر.',many:'الحد الأقصى ٢٠ صورة في المنشور.',iread:'لم نستطع فتح بعض الصور. جرّب صوراً أخرى.',
    vread:'لم نستطع فتح هذا الفيديو. جرّب مقطعاً آخر.'};
  function canvasBlob(cv,type,q){return new Promise(function(res){try{cv.toBlob(res,type,q)}catch(e){res(null)}})}
  // WebP where the phone can make it, otherwise JPEG. Drawing it again leaves out what the camera wrote in the file (the place too)
  async function encodeFrom(src,w,h,maxSide,q){
    var sc=Math.min(1,maxSide/Math.max(w,h)),cw=Math.max(1,Math.round(w*sc)),ch=Math.max(1,Math.round(h*sc));
    var cv=document.createElement('canvas');cv.width=cw;cv.height=ch;
    var ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cw,ch);ctx.drawImage(src,0,0,cw,ch);
    var b=await canvasBlob(cv,'image/webp',q);
    if(b&&b.size&&b.type==='image/webp')return {blob:b,type:'image/webp',ext:'webp',w:cw,h:ch};
    b=await canvasBlob(cv,'image/jpeg',q);
    return b&&b.size?{blob:b,type:'image/jpeg',ext:'jpg',w:cw,h:ch}:null;
  }
  function loadImg(url){return new Promise(function(res,rej){var im=new Image();im.onload=function(){res(im)};im.onerror=rej;im.src=url})}
  function waitEv(el,ev,ms){
    return new Promise(function(res,rej){
      var t=setTimeout(function(){done();rej(new Error('timeout'))},ms||15000);
      function ok(){done();res()}
      function bad(){done();rej(new Error('media'))}
      function done(){clearTimeout(t);el.removeEventListener(ev,ok);el.removeEventListener('error',bad)}
      el.addEventListener(ev,ok);el.addEventListener('error',bad);
    });
  }
  async function prepImage(file){
    var url=URL.createObjectURL(file);
    try{
      var im=await loadImg(url),w=im.naturalWidth,h=im.naturalHeight;
      if(!w||!h)return null;
      var full=await encodeFrom(im,w,h,1600,0.82),th=await encodeFrom(im,w,h,400,0.75);
      if(!full||!th||full.blob.size>6*1024*1024)return null;
      return {kind:'image',blob:full.blob,type:full.type,ext:full.ext,w:full.w,h:full.h,dur:null,thumb:th.blob,thumbType:th.type,thumbExt:th.ext};
    }catch(e){return null}
    finally{try{URL.revokeObjectURL(url)}catch(e){}}
  }
  async function prepVideo(file){
    var nm=String(file.name||''),type=VID_TYPES[file.type]?file.type
      :/\.mov$/i.test(nm)?'video/quicktime':/\.webm$/i.test(nm)?'video/webm':/\.mp4$/i.test(nm)?'video/mp4':'';
    if(!type)return {err:'vtype'};
    if(file.size>MAX_VID_B)return {err:'big'};
    var url=URL.createObjectURL(file),v=document.createElement('video');
    v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
    try{
      var meta=waitEv(v,'loadedmetadata');v.src=url;await meta;
      var dur=v.duration;
      // Some phones save a video without its length in the file: going to its end tells it
      if(dur===Infinity){var dc=waitEv(v,'durationchange',5000);v.currentTime=1e7;await dc;dur=v.duration}
      if(!isFinite(dur)||dur<=0)return {err:'vread'};
      if(dur>MAX_VID_S+0.4)return {err:'long'};
      var sk=waitEv(v,'seeked');v.currentTime=Math.min(0.1,dur/2);await sk;
      var w=v.videoWidth,h=v.videoHeight;
      if(!w||!h)return {err:'vread'};
      var th=await encodeFrom(v,w,h,400,0.75);
      if(!th)return {err:'vread'};
      return {kind:'video',blob:file,type:type,ext:VID_TYPES[type],w:Math.min(w,10000),h:Math.min(h,10000),
        dur:Math.min(MAX_VID_S,Math.round(dur)),thumb:th.blob,thumbType:th.type,thumbExt:th.ext};
    }catch(e){return {err:'vread'}}
    finally{try{v.removeAttribute('src');v.load()}catch(e){}try{URL.revokeObjectURL(url)}catch(e){}}
  }
  function fmtDur(s){s=Math.max(0,Math.round(Number(s)||0));return arDigits(Math.floor(s/60)+':'+(s%60<10?'0':'')+(s%60))}
  function busyText(btn,text){var s=btn&&btn.dataset.busy==='1'&&btn.querySelector('span:last-child');if(s)s.textContent=text}
  function revokeDraft(){draft.items.forEach(function(it){if(it.url)try{URL.revokeObjectURL(it.url)}catch(e){}})}
  function clearDraft(){
    revokeDraft();
    draft.text='';draft.items=[];draft.audience='friends';draft.chosen=[];
    var ta=$('ppComposeText');if(ta)ta.value='';
    syncComposerUI();
  }
  function ensureComposer(){
    var m=$('ppComposeModal');if(m)return m;
    m=document.createElement('div');
    m.id='ppComposeModal';
    m.className='modal-backdrop x-sheet';
    m.innerHTML='<div class="modal-card pp-compose-card" role="dialog" aria-modal="true" aria-labelledby="ppComposeTitle">'
      +'<div class="x-hdr"><h3 id="ppComposeTitle">منشور جديد</h3><span id="ppMediaCount" class="pp-mcount"></span>'
      +'<button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'ppComposeModal\')" aria-label="إغلاق">'+ic('close')+'</button></div>'
      +'<div id="ppStrip" class="pp-strip hidden"></div>'
      +'<div id="ppAltHint" class="pp-hint hidden">المس صورة لتصفها لمن لا يراها</div>'
      +'<textarea id="ppComposeText" rows="3" maxlength="2000" placeholder="اكتب شيئاً…" aria-label="نص المنشور"></textarea>'
      +'<input type="file" id="ppPhotoInput" accept="image/*,video/mp4,video/webm,video/quicktime" multiple class="hidden">'
      +'<div class="pp-compose-meta">'
      +'<button type="button" class="m-btn tonal sm" id="ppAddPicBtn">'+ic('camera','svg-ic-sm')+'<span>صور أو فيديو</span></button>'
      +'<span id="ppComposeCount"></span>'
      +'</div>'
      +'<div class="pp-aud-lbl" id="ppAudLbl">من يراه؟</div>'
      +'<div class="pp-aud-chips" role="radiogroup" aria-labelledby="ppAudLbl">'
      +'<button type="button" class="chip" role="radio" data-aud="friends" onclick="Posts.setAudience(\'friends\')">أصحابي</button>'
      +'<button type="button" class="chip" role="radio" data-aud="chosen" onclick="Posts.setAudience(\'chosen\')">أصحاب أختارهم</button>'
      +'<button type="button" class="chip" role="radio" data-aud="me" onclick="Posts.setAudience(\'me\')">أنا فقط</button>'
      +'</div>'
      +'<div id="ppChosenLine" class="pp-hint hidden"></div>'
      +'<button type="button" class="m-btn lg full" id="ppPublishBtn" disabled>انشر</button>'
      +'</div>';
    m.addEventListener('click',function(e){if(e.target===m)hideModal('ppComposeModal')});
    document.body.appendChild(m);
    var ta=$('ppComposeText');
    ta.addEventListener('input',function(){draft.text=ta.value;syncComposerUI()});
    $('ppAddPicBtn').addEventListener('click',pick);
    $('ppPhotoInput').addEventListener('change',onFilesPicked);
    $('ppPublishBtn').addEventListener('click',publish);
    return m;
  }
  function pick(){var inp=$('ppPhotoInput');if(inp&&!draft.picking)inp.click()}
  function counts(){
    var n={img:0,vid:0};
    draft.items.forEach(function(x){if(x.kind==='video')n.vid++;else n.img++});
    return n;
  }
  function tileHTML(it){
    var k=jsq(it.key);
    return '<div class="pp-tile">'
      +'<button type="button" class="pp-tile-img" onclick="Posts.editAlt('+k+')" aria-label="'+esc(it.kind==='video'?'وصف الفيديو':'وصف الصورة')+'"><img src="'+esc(it.url)+'" alt=""></button>'
      +(it.kind==='video'?'<span class="pp-tile-dur" dir="ltr">'+esc(fmtDur(it.dur))+'</span>':'')
      +(it.alt?'<span class="pp-tile-alt" title="فيها وصف">'+ic('check','svg-ic-xs')+'</span>':'')
      +'<button type="button" class="pp-tile-x" onclick="Posts.removeItem('+k+')" aria-label="إزالة">'+ic('close','svg-ic-xs')+'</button>'
      +'</div>';
  }
  function syncComposerUI(){
    var ta=$('ppComposeText');if(ta&&ta.value!==draft.text)ta.value=draft.text;
    var strip=$('ppStrip'),hint=$('ppAltHint'),mc=$('ppMediaCount'),cnt=$('ppComposeCount'),btn=$('ppPublishBtn');
    var n=counts();
    if(strip){
      if(draft.items.length){
        strip.innerHTML=draft.items.map(tileHTML).join('')
          +(n.img<MAX_IMG||!n.vid?'<button type="button" class="pp-tile-add" onclick="Posts.pick()" aria-label="إضافة صور أو فيديو">'+ic('plus')+'</button>':'');
        strip.classList.remove('hidden');
      }else{strip.innerHTML='';strip.classList.add('hidden')}
    }
    if(hint)hint.classList.toggle('hidden',!draft.items.length);
    if(mc)mc.textContent=n.img?arDigits(n.img)+' من '+arDigits(MAX_IMG):'';
    var len=(draft.text||'').length;
    if(cnt)cnt.textContent=draft.picking?'لحظة…':len?arDigits(len)+' / '+arDigits(2000):'';
    document.querySelectorAll('#ppComposeModal .pp-aud-chips .chip').forEach(function(c){
      var on=c.getAttribute('data-aud')===draft.audience;
      c.setAttribute('aria-pressed',on?'true':'false');c.setAttribute('aria-checked',on?'true':'false');
    });
    var line=$('ppChosenLine');
    if(line){
      if(draft.audience==='chosen'){
        line.innerHTML='<span>'+esc(draft.chosen.length?'يراه '+arDigits(draft.chosen.length)+' من أصحابك':'لم تختر أحداً بعد')+'</span> <button type="button" class="txt-btn" onclick="Posts.openChosen()">اختر</button>';
        line.classList.remove('hidden');
      }else if(draft.audience==='me'){line.textContent='لا يراه أحد غيرك.';line.classList.remove('hidden')}
      else line.classList.add('hidden');
    }
    var hasStuff=!!(String(draft.text||'').trim()||draft.items.length);
    if(btn&&btn.dataset.busy!=='1')btn.disabled=!hasStuff||draft.picking;
  }
  function openComposer(pickNow){
    if(!me||isGuestMode)return;
    ensureComposer();
    syncComposerUI();
    showModal('ppComposeModal');
    if(pickNow)setTimeout(pick,80);
  }
  function addItem(it){
    it.key=rand16();it.asset=null;it.alt='';
    it.url=URL.createObjectURL(it.thumb);
    draft.items.push(it);
  }
  async function onFilesPicked(e){
    var inp=e.target,list=inp&&inp.files?Array.prototype.slice.call(inp.files):[];
    if(inp)inp.value='';
    if(!list.length||draft.picking)return;
    draft.picking=true;syncComposerUI();
    var why='';
    try{
      for(var i=0;i<list.length;i++){
        var raw=list[i],isVid=/^video\//.test(raw.type||'')||/\.(mp4|mov|webm)$/i.test(raw.name||'');
        var n=counts();
        if(isVid&&n.vid){why=why||'oneVid';continue}
        if(!isVid&&n.img>=MAX_IMG){why=why||'many';continue}
        // Read at once, before anything else is asked of the file: Chrome on Android may take an unread one back
        var f=await readFileNow(raw,!isVid);
        if(!f){why=why||(isVid?'vread':'iread');continue}
        if(isVid){
          var v=await prepVideo(f);
          if(!v||v.err){why=why||(v&&v.err)||'vread';continue}
          addItem(v);
        }else{
          var im=f.size>40*1024*1024?null:await prepImage(f);
          if(!im){why=why||'iread';continue}
          addItem(im);
        }
        syncComposerUI();
      }
    }finally{draft.picking=false;syncComposerUI()}
    if(why)toast(WHY[why]||'لم أستطع إضافة بعض الملفات.','err');
  }
  function itemByKey(k){for(var i=0;i<draft.items.length;i++)if(draft.items[i].key===k)return draft.items[i];return null}
  function removeItem(k){
    var it=itemByKey(k);if(!it||publishing)return;
    if(it.url)try{URL.revokeObjectURL(it.url)}catch(e){}
    draft.items=draft.items.filter(function(x){return x!==it});
    syncComposerUI();
  }
  function editAlt(k){
    var it=itemByKey(k);if(!it)return;
    xSheet('ppAltSheet',it.kind==='video'?'وصف الفيديو':'وصف الصورة',
      '<img class="pp-alt-img" src="'+esc(it.url)+'" alt="">'
      +'<textarea id="ppAltText" rows="3" maxlength="300" placeholder="مثال: أخي يلعب الكرة في الحديقة" aria-label="الوصف"></textarea>'
      +'<p class="x-hint">يقرؤه قارئ الشاشة لمن لا يرى الصورة.</p>'
      +'<button type="button" class="m-btn lg full" onclick="Posts.saveAlt('+jsq(k)+')">احفظ</button>');
    var ta=$('ppAltText');if(ta)ta.value=it.alt||'';
  }
  function saveAlt(k){
    var it=itemByKey(k),ta=$('ppAltText');
    if(it&&ta)it.alt=String(ta.value||'').replace(/^\s+|\s+$/g,'').slice(0,300);
    hideModal('ppAltSheet');syncComposerUI();
  }
  // Who sees it. chosen: the friends picked in openChosen
  var audCtx=null;      // null: the new post. A number: a post of mine that is being changed
  function setAudience(a){
    if(a==='chosen'){openChosen(null);return}
    draft.audience=a;syncComposerUI();
  }
  function openChosen(postId){
    audCtx=postId==null?null:Number(postId);
    var p=audCtx!=null?postsById[audCtx]:null;
    var had=p?(p.chosen||[]):draft.chosen;
    var list=(myFriends||[]).filter(function(c){return c&&c!==(me&&me.code)&&!(typeof isBlocked==='function'&&isBlocked(c))});
    if(!list.length){toast('ليس لديك أصحاب بعد.','err');return}
    list.sort(function(a,b){return String(namesByCode[a]||a).localeCompare(String(namesByCode[b]||b))});
    var h='<div class="pp-pick-list">'+list.map(function(c){
        var nm=namesByCode[c]||c;
        return '<label class="pp-pick"><input type="checkbox" value="'+esc(c)+'"'+(had.indexOf(c)>=0?' checked':'')+'>'
          +'<img class="pp-pick-av" src="'+esc(getAvatar(c))+'" alt=""'+fallbackAvatarAttr(nm,c,false)+'>'
          +'<span class="noi18n"'+dirAttr(nm)+'>'+esc(nm)+'</span></label>';
      }).join('')+'</div>'
      +'<button type="button" class="m-btn lg full" onclick="Posts.saveChosen()">تم</button>';
    xSheet('ppChosenSheet','من يراه؟',h);
  }
  async function saveChosen(){
    var picked=Array.prototype.map.call(document.querySelectorAll('#ppChosenSheet input[type=checkbox]:checked'),function(x){return x.value});
    if(!picked.length){toast('اختر صديقاً واحداً على الأقل.','err');return}
    if(audCtx==null){
      draft.chosen=picked;draft.audience='chosen';
      hideModal('ppChosenSheet');syncComposerUI();
      return;
    }
    var ok=await changeAudience(audCtx,'chosen',picked);
    if(ok)hideModal('ppChosenSheet');
  }
  async function sha256Hex(blob){
    var d=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    return Array.prototype.map.call(new Uint8Array(d),function(x){return (x<16?'0':'')+x.toString(16)}).join('');
  }
  // One photo or the video, and its small picture. Answers with the number the server gave it
  async function uploadItem(it){
    var name=rand16()+rand16().slice(0,8),path=me.code+'/'+name+'.'+it.ext,thumb=me.code+'/'+name+'_t.'+it.thumbExt;
    var sha=await sha256Hex(it.blob),st=db.storage.from(BUCKET);
    var a=await st.upload(path,it.blob,{cacheControl:'31536000',upsert:false,contentType:it.type});
    if(a.error)throw a.error;
    var b=await st.upload(thumb,it.thumb,{cacheControl:'31536000',upsert:false,contentType:it.thumbType});
    if(b.error)throw b.error;
    var r=await db.rpc('media_register',{p_path:path,p_thumb:thumb,p_kind:it.kind,p_bytes:it.blob.size,
      p_w:it.w||null,p_h:it.h||null,p_dur:it.kind==='video'?it.dur:null,p_sha:sha});
    if(r.error)throw r.error;
    return Number(r.data);
  }
  async function publish(){
    if(publishing||draft.picking||!me||isGuestMode)return;
    var body=String(draft.text||'').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g,'');
    if(body.length>2000){toast('النص طويل جداً. الحد الأقصى ٢٠٠٠ حرف.','err');return}
    if(!body&&!draft.items.length)return;
    if(draft.audience==='chosen'&&!draft.chosen.length){openChosen(null);return}
    if(needsNet())return;
    var btn=$('ppPublishBtn');
    publishing=true;setBusy(btn,true,'جارٍ النشر…');
    try{
      var items=draft.items.slice(),ids=[];
      for(var i=0;i<items.length;i++){
        if(items.length>1)busyText(btn,'أجهّز '+arDigits(i+1)+' من '+arDigits(items.length)+'…');
        if(!items[i].asset)items[i].asset=await uploadItem(items[i]);     // kept: a second try does not upload it again
        ids.push(items[i].asset);
      }
      busyText(btn,'جارٍ النشر…');
      var r=await db.rpc('post_publish',{p_body:body||null,p_assets:ids,p_alts:items.map(function(x){return x.alt||''}),
        p_audience:draft.audience,p_chosen:draft.audience==='chosen'?draft.chosen:null});
      if(r.error){handleErr(r.error,'post');return}
      clearDraft();
      hideModal('ppComposeModal');
      toast('نُشر منشورك ✓','ok');
      if($('friendModal')&&$('friendModal').classList.contains('on')&&selectedProfileCode===me.code)showPage(me.code);
    }catch(err){handleErr(err,'post')}
    finally{publishing=false;setBusy(btn,false);syncComposerUI()}
  }

  /* ---------- Opening them: a link for one hour, and a copy on this phone for the photos ---------- */
  var signed={},objUrls={},cacheChecked=false;
  function cacheKey(p){return 'https://posts-media.invalid/'+p}
  async function signPaths(paths){
    var now=Date.now(),need=paths.filter(function(p){return p&&!(signed[p]&&signed[p].exp>now+60000)});
    if(need.length){
      var r;
      try{r=await db.storage.from(BUCKET).createSignedUrls(need,3600)}catch(e){r={error:e}}
      if(!r.error&&Array.isArray(r.data))r.data.forEach(function(x){
        if(x&&x.signedUrl&&x.path&&!x.error)signed[x.path]={u:x.signedUrl,exp:now+3500000};
      });
    }
    return paths.map(function(p){return signed[p]?signed[p].u:''});
  }
  async function openCache(){
    if(!window.caches)return null;
    try{
      var c=await caches.open(CACHE);
      if(!cacheChecked){      // the copies of photos seen: 400 at most, the oldest go first
        cacheChecked=true;
        c.keys().then(function(k){if(k.length>400)k.slice(0,k.length-300).forEach(function(q){c.delete(q)})}).catch(function(){});
      }
      return c;
    }catch(e){return null}
  }
  // Every <img data-mpath> under root gets its photo
  async function fillMedia(root){
    if(!root)return;
    var els=Array.prototype.slice.call(root.querySelectorAll('img[data-mpath]:not([data-filled])'));
    if(!els.length)return;
    var paths=[];
    els.forEach(function(el){el.setAttribute('data-filled','1');var p=el.getAttribute('data-mpath');if(p&&paths.indexOf(p)<0)paths.push(p)});
    var c=await openCache(),need=[];
    for(var i=0;i<paths.length;i++){
      var p=paths[i];
      if(objUrls[p])continue;
      if(c){try{var hit=await c.match(cacheKey(p));if(hit){objUrls[p]=URL.createObjectURL(await hit.blob());continue}}catch(e){}}
      need.push(p);
    }
    if(need.length&&!isOffline()){
      var urls=await signPaths(need);
      await Promise.all(need.map(function(p,j){
        if(!urls[j])return null;
        return fetch(urls[j]).then(function(r){return r.ok?r.blob():null}).then(function(b){
          if(!b||!b.size)return;
          objUrls[p]=URL.createObjectURL(b);
          if(c)return c.put(cacheKey(p),new Response(b,{headers:{'Content-Type':b.type||'image/webp'}})).catch(function(){});
        }).catch(function(){});
      }));
    }
    els.forEach(function(el){
      var u=objUrls[el.getAttribute('data-mpath')];
      if(u){el.src=u;el.classList.remove('pp-wait')}
      else{el.removeAttribute('data-filled');el.classList.add('pp-broken')}
    });
  }
  function dropMediaCopies(){
    Object.keys(objUrls).forEach(function(p){try{URL.revokeObjectURL(objUrls[p])}catch(e){}});
    objUrls={};signed={};cacheChecked=false;
  }
  /* ---------- An album in a post, the grid of photos, and the viewer ---------- */
  function audLabel(p){
    if(!p.mine||!p.audience||p.audience==='friends')return ic('people','svg-ic-xs')+'<span>للأصحاب</span>';
    if(p.audience==='me')return ic('lock','svg-ic-xs')+'<span>لي فقط</span>';
    return ic('person','svg-ic-xs')+'<span>لأصحاب مختارين</span>';
  }
  /* A game result (js/gameposts.js): «فزت على سارة», the game, how many rounds. The server gives the name only when it may be shown */
  var GP_LVL={easy:'سهل',medium:'متوسط',hard:'صعب'};
  function gameHTML(g){
    var info=(typeof GAME_WIN_INFO!=='undefined'&&GAME_WIN_INFO[g.g])||['🎮','لعبة'];
    var n=Math.max(1,Math.round(Number(g.n)||1)),sc=g.sc==null?null:Number(g.sc);
    var who=g.vs==='bot'?'<span>الروبوت</span>':(g.on?'<b class="noi18n" dir="auto">'+esc(g.on)+'</b>':'<span>صديق</span>');
    var t=g.r==='record'?'<span>رقم قياسي جديد</span>'
      :g.r==='loss'?'<span>خسرت أمام</span> '+who
      :g.vs==='solo'?'<span>أنهيت اللعبة</span>'
      :'<span>فزت على</span> '+who;
    var sub=['<span>'+esc(info[1])+'</span>'];
    if(GP_LVL[g.lvl])sub.push('<span>'+GP_LVL[g.lvl]+'</span>');
    if(sc!=null&&isFinite(sc)){
      if(g.g==='blockblast')sub.push('<span>'+esc(arDigits(sc))+' نقطة</span>');
      else if(g.g==='sudoku'||g.g==='numtrack')sub.push('<span dir="ltr">'+esc(fmtDur(sc))+'</span>');
    }
    if(n>1)sub.push('<span>'+(n===2?'مرتين':esc(arDigits(n))+(n>10?' مرة':' مرات'))+'</span>');
    return '<div class="pp-game'+(g.r==='loss'?' loss':'')+'">'
      +'<span class="pp-game-ic" aria-hidden="true">'+info[0]+'</span>'
      +'<div class="pp-game-txt"><div class="pp-game-t">'+t+'</div>'
      +'<div class="pp-game-s">'+sub.join('<span class="pp-dot">·</span>')+'</div></div></div>';
  }
  function albumHTML(p){
    var m=p.media||[],n=m.length;
    return '<div class="pp-alb n'+Math.min(n,4)+'">'+m.slice(0,4).map(function(x,i){
      return '<button type="button" class="pp-alb-tile" onclick="Posts.openViewer('+Number(p.id)+','+i+')"'
        +(x.alt?' aria-label="'+esc(x.alt)+'"':' aria-label="'+esc(x.kind==='video'?'تشغيل الفيديو':'فتح الصورة')+'"')+'>'
        +'<img class="pp-wait" data-mpath="'+esc(x.thumb||x.path)+'" alt="">'
        +(x.kind==='video'?'<span class="pp-alb-play">'+ic('play','svg-ic-xs')+'<span dir="ltr">'+esc(fmtDur(x.dur))+'</span></span>':'')
        +(i===3&&n>4?'<span class="pp-alb-more">+'+esc(arDigits(n-4))+'</span>':'')
        +'</button>';
    }).join('')+'</div>';
  }
  // Tabs over the posts of a page: the posts, and the grid of their photos
  var tab='posts';
  function ensureTabs(){
    var sec=$('ppPostsSec'),box=$('ppPosts');
    if(!sec||!box||$('ppTabs'))return;
    sec.insertAdjacentHTML('afterbegin','<div id="ppTabs" class="pp-tabs hidden" role="tablist">'
      +'<button type="button" role="tab" id="ppTabPosts" onclick="Posts.setTab(\'posts\')">المنشورات</button>'
      +'<button type="button" role="tab" id="ppTabGrid" onclick="Posts.setTab(\'grid\')">الصور</button></div>');
    box.insertAdjacentHTML('afterend','<div id="ppGrid" class="pp-grid hidden"></div>');
  }
  function syncTabs(){
    ensureTabs();
    var tabs=$('ppTabs'),grid=$('ppGrid'),box=$('ppPosts');if(!tabs||!grid||!box)return;
    var any=postsList.some(function(p){return p.media&&p.media.length});
    if(!any)tab='posts';
    tabs.classList.toggle('hidden',!any);
    $('ppTabPosts').setAttribute('aria-selected',tab==='posts'?'true':'false');
    $('ppTabGrid').setAttribute('aria-selected',tab==='grid'?'true':'false');
    box.classList.toggle('hidden',tab!=='posts');
    grid.classList.toggle('hidden',tab!=='grid');
    if(tab==='grid')renderGrid();
  }
  function renderGrid(){
    var grid=$('ppGrid');if(!grid)return;
    var h='';
    postsList.forEach(function(p){
      (p.media||[]).forEach(function(x,i){
        h+='<button type="button" class="pp-grid-tile" onclick="Posts.openViewer('+Number(p.id)+','+i+')"'
          +' aria-label="'+esc(x.alt||(x.kind==='video'?'تشغيل الفيديو':'فتح الصورة'))+'">'
          +'<img class="pp-wait" data-mpath="'+esc(x.thumb||x.path)+'" alt="">'
          +(x.kind==='video'?'<span class="pp-alb-play">'+ic('play','svg-ic-xs')+'<span dir="ltr">'+esc(fmtDur(x.dur))+'</span></span>':'')
          +(p.mine&&p.audience==='me'&&i===0?'<span class="pp-grid-lock">'+ic('lock','svg-ic-xs')+'</span>':'')
          +'</button>';
      });
    });
    grid.innerHTML='<div class="pp-grid-in">'+h+'</div>'
      +(hasMore?'<button type="button" class="m-btn tonal full pp-more-btn" onclick="Posts.loadMore()">عرض الأقدم</button>':'');
    fillMedia(grid);
  }
  function setTab(t){tab=t==='grid'?'grid':'posts';syncTabs()}

  var vw=null;     // the post in the viewer, and the photo in sight
  function ensureViewer(){
    var m=$('ppViewer');if(m)return m;
    m=document.createElement('div');
    m.id='ppViewer';
    m.className='modal-backdrop pp-vw';
    m.innerHTML='<div class="pp-vw-card" role="dialog" aria-modal="true" aria-labelledby="ppVwName">'
      +'<div class="pp-vw-hdr">'
      +'<button type="button" class="m-icon-btn" onclick="hideModal(\'ppViewer\')" aria-label="رجوع">'+ic('back')+'</button>'
      +'<div class="pp-vw-who"><b id="ppVwName" class="noi18n"></b><small id="ppVwSub"></small></div>'
      +'<button type="button" id="ppVwAltBtn" class="m-btn ghost sm hidden" onclick="Posts.showAlt()">الوصف</button>'
      +'</div>'
      +'<div id="ppVwTrack" class="pp-vw-track"></div>'
      +'<div id="ppVwDots" class="pp-vw-dots" aria-hidden="true"></div>'
      +'<div id="ppVwTxt" class="pp-vw-txt noi18n hidden" dir="auto"></div>'
      +'<div class="pp-vw-bar">'
      +'<button type="button" id="ppVwLike" class="pp-act-pill pp-like-btn" onclick="Posts.vwLike()"></button>'
      +'<button type="button" id="ppVwCm" class="pp-act-pill" onclick="Posts.vwComments()"></button>'
      +'</div></div>';
    document.body.appendChild(m);
    if(typeof modalHooks==='object')modalHooks.ppViewer=closeViewerMedia;     // a video does not go on playing behind
    var track=$('ppVwTrack'),t=0;
    track.addEventListener('scroll',function(){clearTimeout(t);t=setTimeout(onSlide,60)},{passive:true});
    return m;
  }
  function vwLike(){if(vw)toggleLike(vw.id)}
  function vwComments(){if(vw)openComments(vw.id)}
  function vwIndex(){
    var tr=$('ppVwTrack');if(!tr||!tr.clientWidth)return 0;
    return Math.round(Math.abs(tr.scrollLeft)/tr.clientWidth);
  }
  function onSlide(){
    if(!vw)return;
    var p=postsById[vw.id];if(!p)return;
    var i=Math.max(0,Math.min((p.media||[]).length-1,vwIndex()));
    if(i!==vw.i){
      var old=$('ppVwTrack').children[vw.i],v=old&&old.querySelector('video');
      if(v)try{v.pause()}catch(e){}
    }
    vw.i=i;syncViewer();loadSlide(i);loadSlide(i+1);
  }
  function syncViewer(){
    var p=vw&&postsById[vw.id];if(!p)return;
    var n=p.media.length,x=p.media[vw.i]||{};
    $('ppVwName').textContent=p.mine?(me.name||me.user):(namesByCode[p.code]||'');
    // Two pieces side by side: a dot between them reads like the Arabic zero
    $('ppVwSub').innerHTML='<span>'+esc(ago(p.at))+'</span>'+(n>1?'<span class="pp-vw-pos">'+esc(arDigits(vw.i+1)+' من '+arDigits(n))+'</span>':'');
    $('ppVwAltBtn').classList.toggle('hidden',!x.alt);
    $('ppVwDots').innerHTML=n>1&&n<=12?p.media.map(function(m,i){return '<i'+(i===vw.i?' class="on"':'')+'></i>'}).join(''):'';
    var tx=$('ppVwTxt');
    if(p.body){tx.textContent=p.body;tx.classList.remove('hidden')}else tx.classList.add('hidden');
    var liked=!!p.liked,lk=$('ppVwLike');
    lk.classList.toggle('liked',liked);lk.setAttribute('aria-pressed',liked?'true':'false');
    lk.innerHTML=ic(liked?'heart':'heartLine','svg-ic-sm')+'<span>إعجاب</span><b class="pp-cnt">'+esc(arDigits(Math.max(0,Number(p.likes||0))))+'</b>';
    $('ppVwCm').innerHTML=ic('chat','svg-ic-sm')+'<span>تعليقات</span><b class="pp-cnt">'+esc(arDigits(Math.max(0,Number(p.comments||0))))+'</b>';
  }
  // The photo itself (the small one shows until it comes), or the video with a link for one hour
  async function loadSlide(i){
    var p=vw&&postsById[vw.id],tr=$('ppVwTrack');if(!p||!tr)return;
    var x=p.media[i],sl=tr.children[i];if(!x||!sl||sl.getAttribute('data-ready'))return;
    sl.setAttribute('data-ready','1');
    if(x.kind==='video'){
      var v=sl.querySelector('video');
      if(x.thumb&&objUrls[x.thumb])v.poster=objUrls[x.thumb];
      var u=(await signPaths([x.path]))[0];
      if(u)v.src=u;else{sl.removeAttribute('data-ready');sl.classList.add('pp-broken')}
    }else fillMedia(sl);
  }
  function openViewer(id,start){
    var p=postsById[Number(id)];if(!p||!p.media||!p.media.length)return;
    ensureViewer();
    vw={id:Number(p.id),i:Math.max(0,Math.min(p.media.length-1,Number(start)||0))};
    var tr=$('ppVwTrack');
    tr.innerHTML=p.media.map(function(x){
      var small=x.thumb&&objUrls[x.thumb]?' src="'+esc(objUrls[x.thumb])+'"':'';
      return '<figure class="pp-vw-slide">'+(x.kind==='video'
        ?'<video controls playsinline preload="metadata"'+(x.alt?' aria-label="'+esc(x.alt)+'"':'')+'></video>'
        :'<img data-mpath="'+esc(x.path)+'"'+small+' alt="'+esc(x.alt||'')+'">')+'</figure>';
    }).join('');
    showModal('ppViewer');
    document.body.classList.add('pp-vw-on'); // what opens from the viewer comes over it
    syncViewer();
    requestAnimationFrame(function(){
      var sl=tr.children[vw.i];if(sl)sl.scrollIntoView({block:'nearest',inline:'start'});
      loadSlide(vw.i);loadSlide(vw.i+1);
    });
  }
  function showAlt(){
    var p=vw&&postsById[vw.id],x=p&&p.media[vw.i];
    if(x&&x.alt)xSheet('ppAltView','الوصف','<p class="pp-alt-read noi18n" dir="auto">'+esc(x.alt)+'</p>');
  }
  function closeViewerMedia(){
    document.body.classList.remove('pp-vw-on');
    var tr=$('ppVwTrack');if(!tr)return;
    tr.querySelectorAll('video').forEach(function(v){try{v.pause();v.removeAttribute('src');v.load()}catch(e){}});
    tr.innerHTML='';vw=null;
  }
  // Who sees a post of mine, changed afterwards
  function openAudience(id){
    id=Number(id);var p=postsById[id];if(!p||!p.mine)return;
    var cur=p.audience||'friends',o=function(a,t,icn){
      return '<button type="button" class="timer-opt'+(cur===a?' on':'')+'" onclick="Posts.pickAudience('+id+','+jsq(a)+')"><span class="cm-ic">'+ic(icn,'svg-ic-sm')+'</span><span class="to-txt"><b>'+t+'</b></span></button>';
    };
    xSheet('ppAudSheet','من يراه؟','<div class="timer-opts">'+o('friends','أصحابي','people')+o('chosen','أصحاب أختارهم','person')+o('me','أنا فقط','lock')+'</div>');
  }
  function pickAudience(id,a){
    hideModal('ppAudSheet');
    if(a==='chosen'){openChosen(id);return}
    changeAudience(id,a,null);
  }
  async function changeAudience(id,a,chosen){
    var p=postsById[id];if(!p||needsNet())return false;
    var r;
    try{r=await db.rpc('post_edit',{p_id:id,p_body:p.body||null,p_alts:null,p_audience:a,p_chosen:chosen})}
    catch(e){r={error:e}}
    if(r.error){handleErr(r.error,'post',id);return false}
    p.audience=a;p.chosen=a==='chosen'?chosen:null;
    var el=document.querySelector('#ppPosts .pp-post[data-pid="'+id+'"] .pp-aud');
    if(el)el.innerHTML=audLabel(p);
    if(tab==='grid')renderGrid();
    toast('تغيّر من يراه ✓','ok');
    return true;
  }
  function mediaUrl(p){
    if(!p||!/^posts\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/.test(String(p)))return '';
    try{
      var u=db.storage.from('chat-media').getPublicUrl(p).data.publicUrl;
      return /^https?:\/\//i.test(String(u||''))?u:'';
    }catch(e){return ''}
  }
  function ago(iso){return serverNow()-Date.parse(iso)>7*86400000?dayLabel(iso):svAgo(iso)}     // after a week: the day
  function postHTML(p){
    var id=Number(p.id),liked=!!p.liked,likes=Math.max(0,Number(p.likes||0)),cms=Math.max(0,Number(p.comments||0));
    var url=p.media_path?mediaUrl(p.media_path):'';
    var h='<article class="pp-post" data-pid="'+id+'">'
      +'<div class="pp-post-hdr">'
      +'<span class="pp-aud">'+audLabel(p)+'</span>'
      +'<span class="pp-dot">·</span>'
      +'<span class="pp-time">'+esc(ago(p.at))+'</span>'
      +'<button type="button" class="m-icon-btn plain pp-post-more" onclick="Posts.openPostMenu('+id+')" aria-label="خيارات المنشور">'+ic('more','svg-ic-sm')+'</button>'
      +'</div>';
    if(p.game&&p.game.g)h+=gameHTML(p.game);
    else if(p.body){
      h+='<div class="pp-body-wrap">'
        +'<div class="pp-post-txt clamped"><span class="noi18n" dir="auto">'+linkifyText(p.body)+'</span></div>'
        +'<button type="button" class="txt-btn pp-expand hidden" onclick="Posts.expandPost(this)">المزيد</button>'
        +'</div>';
    }
    if(url){
      h+='<button type="button" class="pp-img-btn" data-src="'+esc(url)+'" onclick="openLightbox(this)" aria-label="فتح الصورة">'
        +'<img src="'+esc(url)+'" alt="صورة المنشور" loading="lazy"></button>';
    }
    if(p.media&&p.media.length)h+=albumHTML(p);
    h+='<div class="pp-post-acts">'
      +'<button type="button" class="pp-act-pill pp-like-btn'+(liked?' liked':'')+'" aria-pressed="'+(liked?'true':'false')+'" onclick="Posts.toggleLike('+id+')">'
      +ic(liked?'heart':'heartLine','svg-ic-sm')+'<span>إعجاب</span><b class="pp-cnt">'+esc(arDigits(likes))+'</b></button>'
      +'<button type="button" class="pp-act-pill pp-cm-btn" onclick="Posts.openComments('+id+')">'
      +ic('chat','svg-ic-sm')+'<span>تعليقات</span><b class="pp-cnt">'+esc(arDigits(cms))+'</b></button>'
      +'</div></article>';
    return h;
  }
  function measureClamps(root){
    if(!root)return;
    root.querySelectorAll('.pp-post-txt.clamped').forEach(function(el){
      var btn=el.parentNode&&el.parentNode.querySelector('.pp-expand');
      if(!btn)return;
      var lines=(String(el.textContent||'').split('\n').length>8);
      if(lines||el.scrollHeight>el.clientHeight+2)btn.classList.remove('hidden');
    });
  }
  function expandPost(btn){
    var txt=btn&&btn.parentNode&&btn.parentNode.querySelector('.pp-post-txt');
    if(txt)txt.classList.remove('clamped');
    if(btn)btn.remove();
  }
  function syncLikeDOM(id){
    var p=postsById[id],el=document.querySelector('#ppPosts .pp-post[data-pid="'+id+'"] .pp-like-btn');
    if(vw&&vw.id===id)syncViewer();
    if(!p||!el)return;
    var liked=!!p.liked;
    el.classList.toggle('liked',liked);
    el.setAttribute('aria-pressed',liked?'true':'false');
    el.innerHTML=ic(liked?'heart':'heartLine','svg-ic-sm')+'<span>إعجاب</span><b class="pp-cnt">'+esc(arDigits(Math.max(0,Number(p.likes||0))))+'</b>';
  }
  function syncCommentCountDOM(id){
    var p=postsById[id],el=document.querySelector('#ppPosts .pp-post[data-pid="'+id+'"] .pp-cm-btn .pp-cnt');
    if(vw&&vw.id===id)syncViewer();
    if(!p||!el)return;
    el.textContent=arDigits(Math.max(0,Number(p.comments||0)));
  }
  function renderMoreBtn(box){
    var old=box.querySelector('.pp-more-btn');if(old)old.remove();
    if(hasMore){
      box.insertAdjacentHTML('beforeend','<button type="button" class="m-btn tonal full pp-more-btn" onclick="Posts.loadMore()">عرض الأقدم</button>');
    }
  }
  async function fetchPosts(code,before){
    var r;
    try{r=await db.rpc('post_list2',{p_code:code,p_before:before||null,p_limit:20})}
    catch(e){r={error:e}}
    return r;
  }
  async function showPage(code){
    var box=$('ppPosts');if(!box)return;
    var seq=++loadSeq;
    activeCode=code;postsList=[];postsById={};lastId=null;hasMore=false;moreBusy=false;
    tab='posts';syncTabs();
    if(isOffline()){box.innerHTML='<div class="pp-empty pp-again">تظهر المنشورات عندما يعود الإنترنت.</div>';return}
    box.innerHTML='<div class="pp-empty">جارٍ التحميل…</div>';
    var r=await fetchPosts(code,null);
    if(seq!==loadSeq||selectedProfileCode!==code)return;
    if(r.error||!Array.isArray(r.data)){
      if(isOffline())box.innerHTML='<div class="pp-empty pp-again">تظهر المنشورات عندما يعود الإنترنت.</div>';
      else box.innerHTML='<div class="pp-empty pp-again">لم أستطع، حاول مرة أخرى.<br><button type="button" class="m-btn tonal sm" onclick="refreshProfilePosts(selectedProfileCode)">إعادة المحاولة</button></div>';
      return;
    }
    var rows=r.data;
    if(me&&code!==me.code)markPostsSeen(code,rows.length?rows[0].id:0);     // only now: they are about to be on the screen
    if(!rows.length){
      box.innerHTML='<div class="pp-empty">'+(me&&code===me.code?'لم تنشر شيئاً بعد.':'لم ينشر شيئاً بعد.')+'</div>';
      return;
    }
    rows.forEach(function(p){p.id=Number(p.id);postsList.push(p);postsById[p.id]=p});
    lastId=postsList[postsList.length-1].id;
    hasMore=rows.length===20;
    box.innerHTML=postsList.map(postHTML).join('');
    renderMoreBtn(box);
    requestAnimationFrame(function(){measureClamps(box)});
    fillMedia(box);syncTabs();
  }
  async function loadMore(){
    if(moreBusy||!hasMore||!activeCode||needsNet())return;
    var box=$('ppPosts');if(!box)return;
    var seq=loadSeq,code=activeCode,btn=box.querySelector('.pp-more-btn');
    moreBusy=true;if(btn)setBusy(btn,true,'جارٍ التحميل…');
    var r=await fetchPosts(code,lastId);
    moreBusy=false;
    if(seq!==loadSeq||selectedProfileCode!==code)return;
    if(r.error||!Array.isArray(r.data)){
      if(btn)setBusy(btn,false);
      handleErr(r.error,'list');
      return;
    }
    var rows=r.data.filter(function(p){return !postsById[Number(p.id)]});
    if(btn)btn.remove();
    rows.forEach(function(p){p.id=Number(p.id);postsList.push(p);postsById[p.id]=p});
    if(r.data.length)lastId=Number(r.data[r.data.length-1].id);
    hasMore=r.data.length===20;
    if(rows.length){
      box.insertAdjacentHTML('beforeend',rows.map(postHTML).join(''));
      requestAnimationFrame(function(){measureClamps(box)});
      fillMedia(box);
    }
    renderMoreBtn(box);
    syncTabs();
  }
  async function toggleLike(id){
    id=Number(id);
    var p=postsById[id];if(!p||likeBusy[id]||needsNet())return;
    var prevLiked=!!p.liked,prevLikes=Math.max(0,Number(p.likes||0));
    p.liked=!prevLiked;
    p.likes=Math.max(0,prevLikes+(p.liked?1:-1));
    syncLikeDOM(id);
    likeBusy[id]=true;
    var r;
    try{r=await db.rpc('post_like',{p_id:id,p_on:p.liked})}
    catch(e){r={error:e}}
    likeBusy[id]=false;
    if(r.error){
      if(postsById[id]){p.liked=prevLiked;p.likes=prevLikes;syncLikeDOM(id)}
      handleErr(r.error,'like',id);
      return;
    }
    if(postsById[id]&&r.data!=null&&isFinite(Number(r.data))){
      p.likes=Math.max(0,Number(r.data));
      syncLikeDOM(id);
    }
  }
  function openPostMenu(id){
    id=Number(id);
    var p=postsById[id];if(!p||!me||isGuestMode)return;
    var h='<div class="timer-opts">'
      +(p.mine
        ?'<button type="button" class="timer-opt" onclick="hideModal(\'ppPostMenu\');Posts.openAudience('+id+')"><span class="cm-ic">'+ic('people','svg-ic-sm')+'</span><span class="to-txt"><b>من يراه؟</b></span></button>'
        +'<button type="button" class="timer-opt pp-opt-danger" onclick="hideModal(\'ppPostMenu\');Posts.deletePost('+id+')"><span class="cm-ic">'+ic('trash','svg-ic-sm')+'</span><span class="to-txt"><b>احذف المنشور</b></span></button>'
        :'<button type="button" class="timer-opt" onclick="hideModal(\'ppPostMenu\');Posts.openReport('+id+',null)"><span class="cm-ic">'+ic('flag','svg-ic-sm')+'</span><span class="to-txt"><b>إبلاغ</b></span></button>')
      +'</div>';
    xSheet('ppPostMenu','خيارات المنشور',h);
  }
  async function deletePost(id){
    id=Number(id);
    var p=postsById[id];if(!p||!p.mine)return;
    var ok=await uiConfirm('حذف المنشور؟','سيُحذف المنشور وتعليقاته عند الجميع، ولا يمكن إرجاعه.','احذف المنشور',true,'trash');
    if(!ok||needsNet())return;
    var r;
    try{r=await db.rpc('post_delete',{p_id:id})}
    catch(e){r={error:e}}
    if(r.error){handleErr(r.error,'delete',id);return}
    dropPostCard(id);
    toast('حُذف المنشور ✓','ok');
  }
  function ensureComments(){
    var m=$('ppCommentsModal');if(m)return m;
    m=document.createElement('div');
    m.id='ppCommentsModal';
    m.className='modal-backdrop x-sheet';
    m.innerHTML='<div class="modal-card pp-cm-card" role="dialog" aria-modal="true" aria-labelledby="ppCmTitle">'
      +'<div class="x-hdr"><h3 id="ppCmTitle">التعليقات</h3>'
      +'<button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'ppCommentsModal\')" aria-label="إغلاق">'+ic('close')+'</button></div>'
      +'<div id="ppCmList" class="pp-cm-list"></div>'
      +'<form id="ppCmForm" class="pp-cm-form">'
      +'<textarea id="ppCommentText" rows="1" maxlength="500" placeholder="اكتب تعليقاً…" aria-label="اكتب تعليقاً"></textarea>'
      +'<button type="submit" id="ppCommentSend" class="m-btn sm" disabled>إرسال</button>'
      +'</form></div>';
    m.addEventListener('click',function(e){if(e.target===m)hideModal('ppCommentsModal')});
    document.body.appendChild(m);
    var ta=$('ppCommentText'),btn=$('ppCommentSend');
    ta.addEventListener('input',function(){if(btn&&btn.dataset.busy!=='1')btn.disabled=!ta.value.trim()});
    $('ppCmForm').addEventListener('submit',function(e){e.preventDefault();sendComment()});
    return m;
  }
  function commentHTML(c){
    var cid=Number(c.id),postId=Number(cmPostId);
    var known=!!(c.code&&(me&&c.code===me.code||myFriends.indexOf(c.code)>=0));
    var dispName=c.code
      ?(me&&c.code===me.code?(me.name||me.user):(namesByCode[c.code]||c.name||'شخص'))
      :(c.name||'شخص');
    var avHtml='';
    if(!c.code){
      avHtml='<img class="pp-cm-av" src="'+esc(letterAvatar(dispName,dispName,false))+'" alt="">';
    }else if(known){
      if(c.frame_style&&typeof framesByCode==='object'&&!framesByCode[c.code])framesByCode[c.code]=normalizeFrameStyle(c.frame_style);
      var avSrc=getAvatar(c.code);
      avHtml='<span class="pp-cm-av-wrap'+frameClass(c.code)+'"><img class="pp-cm-av" src="'+esc(avSrc)+'" alt=""'+fallbackAvatarAttr(dispName,c.code,false)+'>'+frameOverlayHTML(c.code)+'</span>';
    }else{
      var extSrc=safeUrl(c.avatar_url||'')||letterAvatar(dispName,c.code,false);
      avHtml='<img class="pp-cm-av" src="'+esc(extSrc)+'" alt=""'+fallbackAvatarAttr(dispName,c.code,false)+'>';
    }
    var head=known
      ?'<button type="button" class="pp-cm-who" onclick="Posts.openCommenter('+jsq(c.code)+')">'+avHtml+'<b class="pp-cm-name noi18n"'+dirAttr(dispName)+'>'+esc(dispName)+'</b></button>'
      :'<div class="pp-cm-head">'+avHtml+'<b class="pp-cm-name noi18n"'+dirAttr(dispName)+'>'+esc(dispName)+'</b></div>';
    return '<div class="pp-cm" data-cid="'+cid+'">'+head
      +'<div class="pp-cm-body"><span class="noi18n" dir="auto">'+linkifyText(c.body)+'</span></div>'
      +'<div class="pp-cm-foot">'
      +'<span>'+esc(ago(c.at))+'</span>'
      +(c.can_delete?'<button type="button" class="pp-cm-act danger" onclick="Posts.deleteComment('+cid+')">احذف</button>':'')
      +(!c.mine?'<button type="button" class="pp-cm-act" onclick="Posts.openReport('+postId+','+cid+')">'+ic('flag','svg-ic-xs')+'<span>إبلاغ</span></button>':'')
      +'</div></div>';
  }
  function renderCmMore(box){
    var old=box.querySelector('.pp-cm-more');if(old)old.remove();
    if(cmHasMore){
      box.insertAdjacentHTML('beforeend','<button type="button" class="m-btn tonal sm full pp-cm-more" onclick="Posts.loadMoreComments()">عرض تعليقات أخرى</button>');
    }
  }
  async function fetchComments(postId,after){
    var r;
    try{r=await db.rpc('post_comments_list',{p_post:Number(postId),p_after:after||null})}
    catch(e){r={error:e}}
    return r;
  }
  async function openComments(id){
    id=Number(id);if(!me||isGuestMode)return;
    ensureComments();
    var seq=++cmSeq;
    cmPostId=id;cmRows=[];cmLastId=null;cmHasMore=false;cmMoreBusy=false;
    var ta=$('ppCommentText'),btn=$('ppCommentSend');
    if(ta)ta.value='';
    if(btn&&btn.dataset.busy!=='1')btn.disabled=true;
    showModal('ppCommentsModal');
    loadComments(id,seq);
  }
  async function loadComments(id,seq){
    var box=$('ppCmList');
    if(isOffline()){box.innerHTML='<div class="pp-empty pp-again">تظهر التعليقات عندما يعود الإنترنت.</div>';return}
    box.innerHTML='<div class="pp-empty">جارٍ التحميل…</div>';
    var r=await fetchComments(id,null);
    if(seq!==cmSeq||cmPostId!==id)return;
    if(r.error||!Array.isArray(r.data)){
      if(isOffline())box.innerHTML='<div class="pp-empty pp-again">تظهر التعليقات عندما يعود الإنترنت.</div>';
      else if(/not_found/.test(errText(r.error)))handleErr(r.error,'comment',id);
      else box.innerHTML='<div class="pp-empty pp-again">لم أستطع، حاول مرة أخرى.<br><button type="button" class="m-btn tonal sm" onclick="Posts.again()">إعادة المحاولة</button></div>';
      return;
    }
    var rows=r.data;
    if(!rows.length){box.innerHTML='<div class="pp-empty">لا توجد تعليقات بعد.</div>';return}
    cmRows=rows.map(function(x){x.id=Number(x.id);return x});
    cmLastId=cmRows[cmRows.length-1].id;
    cmHasMore=rows.length===100;
    box.innerHTML=cmRows.map(commentHTML).join('');
    renderCmMore(box);
  }
  async function loadMoreComments(){
    if(cmMoreBusy||!cmHasMore||cmPostId==null||needsNet())return;
    var box=$('ppCmList'),seq=cmSeq,postId=cmPostId,btn=box&&box.querySelector('.pp-cm-more');
    cmMoreBusy=true;if(btn)setBusy(btn,true,'جارٍ التحميل…');
    var r=await fetchComments(postId,cmLastId);
    cmMoreBusy=false;
    if(seq!==cmSeq||cmPostId!==postId)return;
    if(r.error||!Array.isArray(r.data)){
      if(btn)setBusy(btn,false);
      handleErr(r.error,'comment',postId);
      return;
    }
    if(btn)btn.remove();
    var had={};cmRows.forEach(function(x){had[Number(x.id)]=1});
    var fresh=r.data.filter(function(x){return !had[Number(x.id)]}).map(function(x){x.id=Number(x.id);return x});
    cmRows=cmRows.concat(fresh);
    if(r.data.length)cmLastId=Number(r.data[r.data.length-1].id);
    cmHasMore=r.data.length===100;
    if(fresh.length&&box)box.insertAdjacentHTML('beforeend',fresh.map(commentHTML).join(''));
    if(box)renderCmMore(box);
  }
  async function sendComment(){
    if(cmSending||cmPostId==null||!me||isGuestMode)return;
    var ta=$('ppCommentText'),btn=$('ppCommentSend');
    var body=String(ta&&ta.value||'').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g,'');
    if(!body)return;
    if(body.length>500){toast('التعليق طويل جداً. الحد الأقصى ٥٠٠ حرف.','err');return}
    if(needsNet())return;
    var postId=cmPostId,seq=cmSeq;
    cmSending=true;setBusy(btn,true,'…');
    try{
      var r=await db.rpc('post_comment',{p_post:postId,p_body:body});
      if(r.error){handleErr(r.error,'comment',postId);return}
      if(ta)ta.value='';
      if(postsById[postId]){
        postsById[postId].comments=Math.max(0,Number(postsById[postId].comments||0)+1);
        syncCommentCountDOM(postId);
      }
      var listR=await fetchComments(postId,cmLastId);
      if(seq===cmSeq&&cmPostId===postId&&!listR.error&&Array.isArray(listR.data)){
        var box=$('ppCmList');
        if(box){
          if(!cmRows.length)box.innerHTML='';
          var oldMore=box.querySelector('.pp-cm-more');if(oldMore)oldMore.remove();
          var had={};cmRows.forEach(function(x){had[Number(x.id)]=1});
          var fresh=listR.data.filter(function(x){return !had[Number(x.id)]}).map(function(x){x.id=Number(x.id);return x});
          cmRows=cmRows.concat(fresh);
          if(fresh.length){
            cmLastId=fresh[fresh.length-1].id;
            box.insertAdjacentHTML('beforeend',fresh.map(commentHTML).join(''));
          }
          cmHasMore=listR.data.length===100;
          renderCmMore(box);
          box.scrollTop=box.scrollHeight;
        }
      }
    }catch(err){handleErr(err,'comment',postId)}
    finally{
      cmSending=false;setBusy(btn,false);
      if(btn&&ta)btn.disabled=!ta.value.trim();
    }
  }
  /* It was deleted, here or by somebody else */
  function dropComment(cid,postId){
    cmRows=cmRows.filter(function(x){return Number(x.id)!==cid});
    var el=document.querySelector('#ppCmList .pp-cm[data-cid="'+cid+'"]');if(el)el.remove();
    if(postsById[postId]){
      postsById[postId].comments=Math.max(0,Number(postsById[postId].comments||0)-1);
      syncCommentCountDOM(postId);
    }
    var box=$('ppCmList');
    if(box&&cmPostId===postId&&!cmRows.length)box.innerHTML='<div class="pp-empty">لا توجد تعليقات بعد.</div>';
  }
  /* not_found about a comment: the post itself may well be there */
  function commentGone(cid,postId){
    dropComment(cid,postId);
    toast('هذا التعليق لم يعد موجوداً.','err');
  }
  /* Internet is back: what could not come is asked for again (postsAgain in family.js) */
  function again(){
    var m=$('ppCommentsModal');
    if(m&&m.classList.contains('on')&&cmPostId!=null&&m.querySelector('.pp-again'))loadComments(cmPostId,++cmSeq);
  }
  async function deleteComment(cid){
    cid=Number(cid);
    var postId=cmPostId;
    var ok=await uiConfirm('حذف التعليق؟','سيُحذف هذا التعليق عند الجميع.','احذف',true,'trash');
    if(!ok||needsNet())return;
    var r;
    try{r=await db.rpc('post_comment_delete',{p_id:cid})}
    catch(e){r={error:e}}
    if(r.error){
      if(/not_found/.test(errText(r.error)))commentGone(cid,postId);
      else handleErr(r.error,'comment',postId);
      return;
    }
    dropComment(cid,postId);
    toast('حُذف التعليق ✓','ok');
  }
  function openCommenter(code){
    if(!code)return;
    hideModal('ppCommentsModal');
    openFriendModal(code);
  }
  function openReport(postId,commentId){
    if(!me||isGuestMode)return;
    postId=Number(postId);
    commentId=commentId!=null?Number(commentId):null;
    var reasons=(typeof REPORT_WHY==='object'&&Array.isArray(REPORT_WHY)&&REPORT_WHY.length)
      ?REPORT_WHY
      :[['spam','رسائل مزعجة أو إعلانات'],['abuse','إساءة أو تنمّر'],['sexual','محتوى جنسي أو غير لائق'],['danger','تهديد أو خطر على أحد'],['scam','احتيال أو طلب مال'],['other','سبب آخر']];
    repCtx={post:postId,comment:commentId};
    var what=commentId
      ?'سنرسل إلى فريق Our-Chat هذا التعليق مع المنشور الذي كُتب تحته ليراجعوهما. من أبلغت عنه لا يعرف أنك أبلغت.'
      :'سنرسل إلى فريق Our-Chat هذا المنشور ليراجعوه. من أبلغت عنه لا يعرف أنك أبلغت.';
    var h='<div class="x-radios">'+reasons.map(function(r,i){
        return '<label class="x-radio"><input type="radio" name="ppRepWhy" value="'+esc(r[0])+'"'+(i===0?' checked':'')+'> <span>'+esc(r[1])+'</span></label>';
      }).join('')+'</div>'
      +'<textarea id="ppRepNote" rows="2" maxlength="500" placeholder="ماذا حدث؟ (اختياري)" aria-label="تفاصيل البلاغ"></textarea>'
      +'<p class="x-hint">'+esc(what)+'</p>'
      +'<button type="button" class="m-btn danger lg full" id="ppRepGo" onclick="Posts.sendReport()">أرسل البلاغ</button>';
    xSheet('ppRepSheet','إبلاغ',h);
    var hdr=$('ppRepSheetT');
    if(hdr)hdr.innerHTML=ic('flag','svg-ic-sm')+' <span>إبلاغ</span>';
  }
  async function sendReport(){
    if(repSending||!repCtx||!me||isGuestMode||needsNet())return;
    var why=(document.querySelector('input[name="ppRepWhy"]:checked')||{}).value||'other';
    var note=String(($('ppRepNote')||{}).value||'').trim();
    var btn=$('ppRepGo'),ctx=repCtx;
    repSending=true;if(btn)setBusy(btn,true,'جارٍ الإرسال…');
    var r;
    try{r=await db.rpc('post_report',{p_post:ctx.post,p_comment:ctx.comment,p_reason:why,p_note:note||null})}
    catch(e){r={error:e}}
    repSending=false;if(btn)setBusy(btn,false);
    if(r.error){
      if(ctx.comment!=null&&/not_found/.test(errText(r.error))){hideModal('ppRepSheet');repCtx=null;commentGone(ctx.comment,ctx.post)}
      else handleErr(r.error,'report',ctx.post);
      return;
    }
    hideModal('ppRepSheet');repCtx=null;
    toast('وصل البلاغ، شكرًا لك ✓','ok');
  }
  function reset(){
    loadSeq++;cmSeq++;activeCode='';postsList=[];postsById={};lastId=null;hasMore=false;moreBusy=false;likeBusy={};publishing=false;
    cmPostId=null;cmRows=[];cmLastId=null;cmHasMore=false;cmMoreBusy=false;cmSending=false;repCtx=null;repSending=false;
    clearDraft();
    var box=$('ppPosts');if(box)box.innerHTML='';
    ['ppComposeModal','ppCommentsModal','ppPostMenu','ppRepSheet','ppViewer','ppAltSheet','ppChosenSheet','ppAudSheet','ppAltView'].forEach(function(id){if($(id))hideModal(id)});
    closeViewerMedia();dropMediaCopies();tab='posts';audCtx=null;
  }
  return {
    openComposer:openComposer,showPage:showPage,loadMore:loadMore,expandPost:expandPost,
    toggleLike:toggleLike,openPostMenu:openPostMenu,deletePost:deletePost,
    openComments:openComments,loadMoreComments:loadMoreComments,sendComment:sendComment,
    deleteComment:deleteComment,openCommenter:openCommenter,again:again,
    openReport:openReport,sendReport:sendReport,reset:reset,
    pick:pick,removeItem:removeItem,editAlt:editAlt,saveAlt:saveAlt,setAudience:setAudience,openChosen:openChosen,saveChosen:saveChosen,
    openViewer:openViewer,showAlt:showAlt,setTab:setTab,vwLike:vwLike,vwComments:vwComments,openAudience:openAudience,pickAudience:pickAudience
  };
})();
