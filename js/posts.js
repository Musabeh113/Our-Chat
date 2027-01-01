/* =========================================================
   Person page posts, likes, comments, and reports (lazy-loaded)
   Only mutual non-blocked friends (and self) call the RPCs here.
   ========================================================= */
window.Posts=window.Posts||(function(){
  var draft={text:'',blob:null,previewUrl:'',picking:false};
  var publishing=false;
  var activeCode='',loadSeq=0,postsList=[],postsById={},lastId=null,hasMore=false,moreBusy=false;
  var likeBusy={};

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
    if(!postsList.length){
      var box=$('ppPosts');
      if(box&&$('friendModal')&&$('friendModal').classList.contains('on')&&selectedProfileCode===activeCode){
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
      +'<textarea id="ppComposeText" rows="4" maxlength="2000" dir="auto" placeholder="اكتب شيئاً لأصحابك…" aria-label="نص المنشور"></textarea>'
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
  function showPage(code){
    var box=$('ppPosts');if(!box)return;
    if(isOffline()){box.innerHTML='<div class="pp-empty">تظهر المنشورات عندما يعود الإنترنت.</div>';return}
    activeCode=code;postsList=[];postsById={};lastId=null;hasMore=false;
    box.innerHTML='';
  }
  function reset(){
    loadSeq++;activeCode='';postsList=[];postsById={};lastId=null;hasMore=false;moreBusy=false;likeBusy={};publishing=false;
    clearDraft();
    var box=$('ppPosts');if(box)box.innerHTML='';
    ['ppComposeModal','ppCommentsModal','ppPostMenu','ppRepSheet'].forEach(function(id){if($(id))hideModal(id)});
  }
  return {openComposer:openComposer,showPage:showPage,reset:reset,onPhotoPicked:onPhotoPicked};
})();
