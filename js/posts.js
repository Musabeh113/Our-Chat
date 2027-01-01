/* =========================================================
   Person page posts, likes, comments, and reports (lazy-loaded)
   Only mutual non-blocked friends (and self) call the RPCs here.
   ========================================================= */
window.Posts=window.Posts||(function(){
  var draft={text:'',blob:null,previewUrl:'',picking:false};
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
    if(/too_many/.test(m)){
      if(kind==='post')toast('نشرت ٣٠ منشوراً اليوم. حاول غداً.','err');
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
  function revokePreview(){
    if(draft.previewUrl){try{URL.revokeObjectURL(draft.previewUrl)}catch(e){}draft.previewUrl=''}
  }
  function clearDraft(){
    draft.text='';draft.blob=null;revokePreview();
    var ta=$('ppComposeText');if(ta)ta.value='';
    syncComposerUI();
  }
  function ensureComposer(){
    var m=$('ppComposeModal');if(m)return m;
    m=document.createElement('div');
    m.id='ppComposeModal';
    m.className='modal-backdrop x-sheet';
    m.innerHTML='<div class="modal-card pp-compose-card" role="dialog" aria-modal="true" aria-labelledby="ppComposeTitle">'
      +'<div class="x-hdr"><h3 id="ppComposeTitle">منشور جديد</h3>'
      +'<button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'ppComposeModal\')" aria-label="إغلاق">'+ic('close')+'</button></div>'
      +'<div class="pp-aud-line">'+ic('people','svg-ic-xs')+'<span>يراه أصحابك فقط</span></div>'
      +'<textarea id="ppComposeText" rows="4" maxlength="2000" placeholder="اكتب شيئاً لأصحابك…" aria-label="نص المنشور"></textarea>'
      +'<input type="file" id="ppPhotoInput" accept="image/*" class="hidden">'
      +'<div id="ppPreviewBox" class="pp-preview hidden">'
      +'<img id="ppPreviewImg" alt="معاينة الصورة">'
      +'<button type="button" class="pp-rm-pic" id="ppRmPicBtn" aria-label="إزالة الصورة">'+ic('close','svg-ic-sm')+'</button>'
      +'</div>'
      +'<div class="pp-compose-meta">'
      +'<button type="button" class="m-btn tonal sm" id="ppAddPicBtn">'+ic('camera','svg-ic-sm')+'<span id="ppAddPicLbl">إضافة صورة</span></button>'
      +'<span id="ppComposeCount"></span>'
      +'</div>'
      +'<button type="button" class="m-btn lg full" id="ppPublishBtn" disabled>انشر</button>'
      +'</div>';
    m.addEventListener('click',function(e){if(e.target===m)hideModal('ppComposeModal')});
    document.body.appendChild(m);
    var ta=$('ppComposeText');
    ta.addEventListener('input',function(){draft.text=ta.value;syncComposerUI()});
    $('ppAddPicBtn').addEventListener('click',function(){var inp=$('ppPhotoInput');if(inp)inp.click()});
    $('ppRmPicBtn').addEventListener('click',function(){draft.blob=null;revokePreview();syncComposerUI()});
    $('ppPhotoInput').addEventListener('change',onPhotoPicked);
    $('ppPublishBtn').addEventListener('click',publish);
    return m;
  }
  function syncComposerUI(){
    var ta=$('ppComposeText');if(ta&&ta.value!==draft.text)ta.value=draft.text;
    var pv=$('ppPreviewBox'),im=$('ppPreviewImg'),lbl=$('ppAddPicLbl'),cnt=$('ppComposeCount'),btn=$('ppPublishBtn');
    if(pv&&im){
      if(draft.blob&&draft.previewUrl){im.src=draft.previewUrl;pv.classList.remove('hidden')}
      else{im.removeAttribute('src');pv.classList.add('hidden')}
    }
    if(lbl)lbl.textContent=draft.blob?'تغيير الصورة':'إضافة صورة';
    var len=(draft.text||'').length;
    if(cnt)cnt.textContent=len?arDigits(len)+' / '+arDigits(2000):'';
    var hasStuff=!!(String(draft.text||'').trim()||draft.blob);
    if(btn&&btn.dataset.busy!=='1')btn.disabled=!hasStuff||draft.picking;
  }
  function openComposer(pickPhoto){
    if(!me||isGuestMode)return;
    ensureComposer();
    syncComposerUI();
    showModal('ppComposeModal');
    if(pickPhoto){
      var inp=$('ppPhotoInput');
      if(inp)setTimeout(function(){inp.click()},80);
    }
  }
  async function drawJpeg(file){
    var url='';
    try{
      url=URL.createObjectURL(file);
      var img=await new Promise(function(res,rej){
        var im=new Image();
        im.onload=function(){res(im)};
        im.onerror=rej;
        im.src=url;
      });
      var w=img.naturalWidth,h=img.naturalHeight;
      if(!w||!h)return null;
      var sc=Math.min(1,1280/Math.max(w,h));
      var cw=Math.max(1,Math.round(w*sc)),ch=Math.max(1,Math.round(h*sc));
      var cv=document.createElement('canvas');
      cv.width=cw;cv.height=ch;
      var ctx=cv.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,cw,ch);
      ctx.drawImage(img,0,0,cw,ch);
      var blob=await new Promise(function(res){cv.toBlob(res,'image/jpeg',0.86)});
      if(!blob||!blob.size)return null;
      return blob;
    }catch(e){return null}
    finally{if(url)try{URL.revokeObjectURL(url)}catch(e){}}
  }
  async function onPhotoPicked(e){
    var inp=e.target,raw=inp&&inp.files&&inp.files[0];
    if(inp)inp.value='';
    if(!raw)return;
    draft.picking=true;syncComposerUI();
    try{
      // Read immediately before any property access (e.g. file.size): Chrome on Android may revoke unreadable files.
      var f=await readFileNow(raw,true);
      if(!f){unreadableToast();return}
      if(f.size>25*1024*1024){toast('الصورة كبيرة جداً.','err');return}
      var jpeg=await drawJpeg(f);
      if(!jpeg){toast('لم نستطع فتح هذه الصورة. جرّب صورة أخرى.','err');return}
      revokePreview();
      draft.blob=jpeg;
      draft.previewUrl=URL.createObjectURL(jpeg);
    }finally{draft.picking=false;syncComposerUI()}
  }
  async function publish(){
    if(publishing||draft.picking||!me||isGuestMode)return;
    var body=String(draft.text||'').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g,'');
    if(body.length>2000){toast('النص طويل جداً. الحد الأقصى ٢٠٠٠ حرف.','err');return}
    if(!body&&!draft.blob)return;
    if(needsNet())return;
    var btn=$('ppPublishBtn');
    publishing=true;setBusy(btn,true,'جارٍ النشر…');
    var mediaPath=null,uploaded=false;
    try{
      if(draft.blob){
        mediaPath='posts/'+me.code+'_'+Date.now()+'_'+rand16()+'.jpg';
        var up=await db.storage.from('chat-media').upload(mediaPath,draft.blob,{cacheControl:'86400',upsert:false,contentType:'image/jpeg'});
        if(up.error){handleErr(up.error,'post');return}
        uploaded=true;
      }
      var r=await db.rpc('post_new',{p_body:body||null,p_media:mediaPath||null});
      if(r.error){
        if(uploaded&&mediaPath){try{await db.storage.from('chat-media').remove([mediaPath])}catch(x){}}
        handleErr(r.error,'post');
        return;
      }
      clearDraft();
      hideModal('ppComposeModal');
      toast('نُشر منشورك ✓','ok');
      if($('friendModal')&&$('friendModal').classList.contains('on')&&selectedProfileCode===me.code){
        showPage(me.code);
      }
    }catch(err){
      if(uploaded&&mediaPath){try{await db.storage.from('chat-media').remove([mediaPath])}catch(x){}}
      handleErr(err,'post');
    }finally{
      publishing=false;setBusy(btn,false);syncComposerUI();
    }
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
      +'<span class="pp-aud">'+ic('people','svg-ic-xs')+'<span>للأصحاب</span></span>'
      +'<span class="pp-dot">·</span>'
      +'<span class="pp-time">'+esc(ago(p.at))+'</span>'
      +'<button type="button" class="m-icon-btn plain pp-post-more" onclick="Posts.openPostMenu('+id+')" aria-label="خيارات المنشور">'+ic('more','svg-ic-sm')+'</button>'
      +'</div>';
    if(p.body){
      h+='<div class="pp-body-wrap">'
        +'<div class="pp-post-txt clamped"><span class="noi18n" dir="auto">'+linkifyText(p.body)+'</span></div>'
        +'<button type="button" class="txt-btn pp-expand hidden" onclick="Posts.expandPost(this)">المزيد</button>'
        +'</div>';
    }
    if(url){
      h+='<button type="button" class="pp-img-btn" data-src="'+esc(url)+'" onclick="openLightbox(this)" aria-label="فتح الصورة">'
        +'<img src="'+esc(url)+'" alt="صورة المنشور" loading="lazy"></button>';
    }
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
    if(!p||!el)return;
    var liked=!!p.liked;
    el.classList.toggle('liked',liked);
    el.setAttribute('aria-pressed',liked?'true':'false');
    el.innerHTML=ic(liked?'heart':'heartLine','svg-ic-sm')+'<span>إعجاب</span><b class="pp-cnt">'+esc(arDigits(Math.max(0,Number(p.likes||0))))+'</b>';
  }
  function syncCommentCountDOM(id){
    var p=postsById[id],el=document.querySelector('#ppPosts .pp-post[data-pid="'+id+'"] .pp-cm-btn .pp-cnt');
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
    try{r=await db.rpc('post_list',{p_code:code,p_before:before||null,p_limit:20})}
    catch(e){r={error:e}}
    return r;
  }
  async function showPage(code){
    var box=$('ppPosts');if(!box)return;
    var seq=++loadSeq;
    activeCode=code;postsList=[];postsById={};lastId=null;hasMore=false;moreBusy=false;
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
    }
    renderMoreBtn(box);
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
        ?'<button type="button" class="timer-opt pp-opt-danger" onclick="hideModal(\'ppPostMenu\');Posts.deletePost('+id+')"><span class="cm-ic">'+ic('trash','svg-ic-sm')+'</span><span class="to-txt"><b>احذف المنشور</b></span></button>'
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
    ['ppComposeModal','ppCommentsModal','ppPostMenu','ppRepSheet'].forEach(function(id){if($(id))hideModal(id)});
  }
  return {
    openComposer:openComposer,showPage:showPage,loadMore:loadMore,expandPost:expandPost,
    toggleLike:toggleLike,openPostMenu:openPostMenu,deletePost:deletePost,
    openComments:openComments,loadMoreComments:loadMoreComments,sendComment:sendComment,
    deleteComment:deleteComment,openCommenter:openCommenter,again:again,
    openReport:openReport,sendReport:sendReport,reset:reset,onPhotoPicked:onPhotoPicked
  };
})();
