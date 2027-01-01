/* =========================================================
   Family: add / remove people, profile card
   ========================================================= */
function openAddFriendModal(mode){
  $('m-friend').textContent='';
  showModal('addFriendModal');
  switchAddFriendMode(mode||'code');
}
function closeAddFriendModal(){hideModal('addFriendModal')}
modalHooks.addFriendModal=function(){stopQrScanner();nearClose()};
function switchAddFriendMode(mode){
  var isQr=(mode==='qr'),isNear=(mode==='near'),isText=!isQr&&!isNear;
  $('af-tab-near').classList.toggle('active',isNear);
  $('af-tab-qr').classList.toggle('active',isQr);
  $('af-tab-code').classList.toggle('active',isText);
  $('af-mode-near').classList.toggle('hidden',!isNear);
  $('af-mode-qr').classList.toggle('hidden',!isQr);
  $('af-mode-code').classList.toggle('hidden',!isText);
  if(isQr)loadJsQr();else stopQrScanner();
  if(isNear){$('m-friend').textContent='';nearOpen()}else nearClose();
  $('afContacts').classList.add('hidden');
  if(isText)afStart();
}
/* One field for a phone number, an e-mail and a code. What it holds says which. Where the numbers are not open yet (Door), it is one of the other two. */
function afKind(){
  var v=normDigits($('i-fc').value).replace(/[\s().\-\u2010-\u2015\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'');
  return v.indexOf('@')>=0?'email':Door.open&&/^\+?\d+$/.test(v)?'phone':'code';
}
var afNow='';
function afStart(){
  var pads=Door.open&&isTouch();
  $('afLbl').textContent=Door.open?'رقم هاتفه أو بريده أو كوده':'كوده أو بريده';
  $('i-fc').placeholder=Door.open?'':'FAM-XXXXX';
  $('afKeys').classList.toggle('hidden',!pads);
  $('i-fc').inputMode=pads?'tel':'text';afPad();
  var pick=Door.open&&'contacts' in navigator&&!!window.ContactsManager;
  $('afContacts').classList.toggle('hidden',!pick);
  $('afMine').classList.toggle('hidden',!(Door.open&&!Door.tail));
  $('afCountry').innerHTML='';
  if(Door.open)needPhone(null,function(){});     // so that it is here with the first tap
  afNow='';afTyping();
}
/* Most people write a number here, so the keys are the ones of a phone. This button brings the letters, and the numbers back */
function afPad(turn){
  var f=$('i-fc'),b=$('afKeys');
  if(turn){f.inputMode=f.inputMode==='tel'?'text':'tel';f.blur();f.focus()}
  var tel=f.inputMode==='tel';
  b.textContent=tel?'ABC':'123';b.setAttribute('aria-label',tel?'لوحة الحروف':'لوحة الأرقام');
}
function afTyping(){
  var k=afKind();
  if(k==='phone')needPhone(function(){if(afKind()==='phone')Phone.country($('i-fc').value)});else $('afCountry').classList.add('hidden');
  $('afGo').textContent=$('i-fc').value.trim()?'أرسل طلب إضافة':'إضافة';
  if(k===afNow)return;afNow=k;
  $('afHint').textContent=k==='phone'?'':k==='email'?'يجب أن يكون لديك بريد إلكتروني محفوظ في حسابك، وأن يكون الشخص قد أضاف بريده الإلكتروني في حسابه أيضاً.':'الكود في صفحة «حسابي» عند صاحبه، ويبدأ بـ FAM.';
}
function addTyped(){
  var k=afKind();
  if(k==='phone')needPhone(function(){Phone.add($('i-fc').value)});
  else if(k==='email')addFriendByEmail();
  else addFriend();
}
function needPhone(ok,no){if(window.Phone){if(ok)ok()}else loadScript([fileUrl('js/phone.js')],ok,no||function(){toast('تعذر فتح هذه الصفحة. تأكد من الإنترنت.','err')})}
async function addFriendByEmail(){
  var em=($('i-fc').value||'').trim().toLowerCase(),m=$('m-friend'),btn=$('btnAddFriend');
  m.className='msg';m.textContent='';
  if(!me)return;
  var myEmail=(me.email||'').trim().toLowerCase();
  if(!myEmail||!/^\S+@\S+\.\S+$/.test(myEmail)){
    m.textContent='يجب أولاً حفظ بريدك الإلكتروني في إعدادات حسابك لتتمكن من الإضافة بالإيميل.';
    return;
  }
  if(!em||!/^\S+@\S+\.\S+$/.test(em)){
    m.textContent='يرجى إدخال بريد إلكتروني صحيح.';
    return;
  }
  setBusy(btn,true,'جارٍ البحث…');
  try{
    var r=await db.rpc('find_account_by_email',{p_email:em});
    if(r.error){m.textContent=isTooMany(r)?'حاولت كثيرًا خلال وقت قصير. انتظر قليلًا وحاول مرة أخرى.':'تعذر الاتصال بالشبكة، يرجى المحاولة مرة أخرى.';return}
    r.data=(r.data||[])[0]||null;
    if(!r.data){
      m.textContent='لم يتم العثور على حساب بهذا البريد الإلكتروني أو لم يضف بريد إلكتروني في حسابه.';
      return;
    }
    var targetAcc=r.data,c=targetAcc.code;
    if(!c){m.textContent='هذا الحساب لا يملك رمزاً تعريفياً.';return}
    if(c===me.code){m.textContent='هذا هو بريدك الإلكتروني الخاص.';return}
    if(myFriends.indexOf(c)>=0){
      m.className='msg ok';m.textContent='هذا الشخص مضاف مسبقاً في قائمتك.';
      setTimeout(function(){closeAddFriendModal();openChat(c)},700);
      return;
    }
    await askByCode(c,m,false,targetAcc);
  }finally{setBusy(btn,false);afNow='';afTyping()}
}
function extractFriendCode(raw){
  if(!raw)return '';
  var s=normDigits(String(raw)).trim();
  try{if(s.indexOf('add=')>=0){var u=new URL(s);var p=u.searchParams.get('add');if(p)return p.trim().toUpperCase()}}catch(e){}
  var m=s.match(/FAM-[A-Z0-9]{4,8}/i);
  if(m)return m[0].toUpperCase();
  return s.toUpperCase().replace(/\s+/g,'');
}
async function startQrScanner(){
  var m=$('m-friend');m.className='msg ok';m.textContent='جاري تشغيل الكاميرا…';
  loadJsQr(async function(){
    try{
      qrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
      var vid=$('qrVideo');vid.srcObject=qrStream;await vid.play();
      $('qrCamWrap').classList.remove('hidden');
      $('btnStartQrCam').classList.add('hidden');
      $('btnStopQrCam').classList.remove('hidden');
      m.textContent='وجّه الكاميرا إلى المربع الظاهر في هاتف قريبك…';
      tickQrScan();
    }catch(e){
      m.className='msg';
      m.textContent='لم تُفتح الكاميرا. يمكنك اختيار صورة المربع من الاستوديو أو كتابة الكود بنفسك.';
      if(e&&e.name==='NotAllowedError')showPermissionHelp('cam');
    }
  });
}
function tickQrScan(){
  var vid=$('qrVideo'),canvas=$('qrCanvas');
  if(!qrStream||!vid)return;
  if(vid.readyState===vid.HAVE_ENOUGH_DATA&&window.jsQR){
    canvas.width=vid.videoWidth;canvas.height=vid.videoHeight;
    var ctx=canvas.getContext('2d');ctx.drawImage(vid,0,0,canvas.width,canvas.height);
    var imgData=ctx.getImageData(0,0,canvas.width,canvas.height);
    var codeObj=window.jsQR(imgData.data,imgData.width,imgData.height,{inversionAttempts:'dontInvert'});
    if(codeObj&&codeObj.data){
      var extracted=extractFriendCode(codeObj.data);
      if(extracted){stopQrScanner();$('i-fc').value=extracted;switchAddFriendMode('code');addFriend();return}
    }
  }
  qrScanAnim=requestAnimationFrame(tickQrScan);
}
function stopQrScanner(){
  if(qrScanAnim){cancelAnimationFrame(qrScanAnim);qrScanAnim=null}
  if(qrStream){qrStream.getTracks().forEach(function(t){t.stop()});qrStream=null}
  var vid=$('qrVideo');if(vid)vid.srcObject=null;
  var w=$('qrCamWrap');if(w)w.classList.add('hidden');
  var b1=$('btnStartQrCam');if(b1)b1.classList.remove('hidden');
  var b2=$('btnStopQrCam');if(b2)b2.classList.add('hidden');
}
function scanQrFromFile(input){
  if(!input.files||!input.files[0])return;
  var file=input.files[0];input.value='';
  var m=$('m-friend');m.className='msg ok';m.textContent='جاري قراءة الصورة…';
  loadJsQr(function(){
    var reader=new FileReader();
    reader.onload=function(ev){
      var img=new Image();
      img.onload=function(){
        var canvas=$('qrCanvas');canvas.width=img.width;canvas.height=img.height;
        var ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
        var imgData=ctx.getImageData(0,0,canvas.width,canvas.height);
        var codeObj=window.jsQR&&window.jsQR(imgData.data,imgData.width,imgData.height,{inversionAttempts:'attemptBoth'});
        if(codeObj&&codeObj.data){$('i-fc').value=extractFriendCode(codeObj.data);switchAddFriendMode('code');addFriend()}
        else{m.className='msg';m.textContent='الصورة غير واضحة. جرّب صورة أوضح أو اكتب الكود بنفسك.'}
      };
      img.src=ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}
async function addFriend(){
  var c=extractFriendCode($('i-fc').value),m=$('m-friend'),btn=$('btnAddFriend');
  m.className='msg';m.textContent='';
  if(!c){m.textContent=Door.open?'اكتب رقمه أو بريده أو كوده أولًا.':'اكتب كود الشخص أولًا، أو صوّر المربع بالكاميرا.';return}
  if(!me)return;
  if(c===me.code){m.textContent='هذا كودك أنت! اكتب كود قريبك.';return}
  var openAfter=openChatAfterAdd;openChatAfterAdd=false;
  if(myFriends.indexOf(c)>=0){
    m.className='msg ok';m.textContent='هذا الشخص موجود عندك من قبل.';
    setTimeout(function(){closeAddFriendModal();openChat(c)},700);return;
  }
  setBusy(btn,true,'نرسل الطلب…');
  try{
    await askByCode(c,m,openAfter);
  }finally{setBusy(btn,false);afNow='';afTyping()}
}
/* Nobody is added without saying yes (supabase: friend_ask_code). The other one gets a request and an alert; whoever asks waits.
   If they had asked me first, we are friends at once. known: what the e-mail search already showed of them */
var ASKED='ourchat_asked';
function askedList(){try{return JSON.parse(lsGet(ASKED)||'[]')}catch(e){return []}}
function askedNote(c){var l=askedList().filter(function(x){return x!==c});l.push(c);lsSet(ASKED,JSON.stringify(l.slice(-50)))}
/* When one of them says yes, my list of friends grows (app.js): then the words are «قبل طلبك», not «أضافك» */
function askedTook(c){var l=askedList();if(l.indexOf(c)<0)return false;lsSet(ASKED,JSON.stringify(l.filter(function(x){return x!==c})));return true}
async function askByCode(c,m,openAfter,known){
  var r;try{r=await db.rpc('friend_ask_code',{p_code:c})}catch(e){r={error:e}}
  if(r.error||!r.data){m.textContent=isTooMany(r)?'حاولت كثيرًا خلال وقت قصير. انتظر قليلًا وحاول مرة أخرى.':'لم يصل الطلب. تأكد من الإنترنت وحاول مرة أخرى.';return}
  var st=r.data.state,p=r.data.person||known||{},nm=p.name||p.user||'';
  if(st==='none'){m.textContent='لم نعثر على أحد بهذا الكود. تأكد من الحروف والأرقام (مثال: FAM-AB12C).';return}
  if(st==='me'){m.textContent='هذا كودك أنت! اكتب كود قريبك.';return}
  $('i-fc').value='';
  if(st==='sent'){
    askedNote(c);
    m.className='msg ok';m.textContent='أُرسل طلبك إلى '+nm+' ✓ عندما يقبله تجده في محادثاتك.';
    return;
  }
  // friend, done
  if(p.code)await nowFriends(p);
  m.className='msg ok';m.textContent=st==='done'?'تمت إضافة '+nm+' ✓':'هذا الشخص موجود عندك من قبل.';
  setTimeout(function(){
    closeAddFriendModal();m.textContent='';
    if(st==='friend'||openAfter){openChat(c);if(openAfter&&st==='done')toast('أصبحت عند '+nm+' 🎉 ابدأ بالسلام','ok',{ms:4500});return}
    toast('أُضيف '+nm+' عندك 🎉','ok',{action:'دردش',onAction:function(){openChat(c)}});
  },700);
}
function isMyPage(code){return !!(me&&!isGuestMode&&code&&code===me.code)}
function canSeePostsOf(code){
  if(!me||isGuestMode||!code)return false;
  if(code===me.code)return true;
  if(typeof isBlocked==='function'&&isBlocked(code))return false;
  return myFriends.indexOf(code)>=0;
}
function openMyPage(){
  if(!me||isGuestMode)return;
  if($('myProfileModal')&&$('myProfileModal').classList.contains('on'))toggleMyProfile(false);
  openFriendModal(me.code);
}
function refreshFriendStatusOnly(code){
  if(!code||isMyPage(code))return;
  var st=formatPresence(code),stEl=$('fm-status');
  if(!stEl)return;
  stEl.textContent=st.text;
  stEl.className='f-status pp-status'+(st.online?' online':'');
}
function syncProfileHighlights(){
  var hl=$('ppHighlights'),st=$('ppStories'),wn=$('fm-wins');
  if(!hl||!st||!wn)return;
  hl.classList.toggle('hidden',st.classList.contains('hidden')&&wn.classList.contains('hidden'));
}
function renderProfileStories(code){
  var box=$('ppStories');if(!box)return;
  var allowed=!!(code&&me&&!isGuestMode&&(code===me.code||(myFriends.indexOf(code)>=0&&!(typeof isBlocked==='function'&&isBlocked(code)))));
  var list=allowed&&typeof activeStories==='function'?activeStories(code):[];
  var two=list.slice(-2).reverse();
  if(!two.length){box.innerHTML='';box.classList.add('hidden');syncProfileHighlights();return}
  box.innerHTML=two.map(function(s){
    var ago=typeof svAgo==='function'?svAgo(s.created_at):'';
    var seen=code!==me.code&&typeof storySeen==='object'&&!!storySeen[s.id];
    var u=safeUrl(s.url||'');
    return '<button type="button" class="pp-st-card'+(seen?' seen':'')+'" onclick="openStories('+jsq(code)+',false,'+jsq(s.id)+')" aria-label="حالة '+esc(ago)+'">'
      +(u?'<img src="'+esc(u)+'" alt="" loading="lazy">':'')
      +'<span>'+esc(ago)+'</span></button>';
  }).join('');
  box.classList.remove('hidden');
  syncProfileHighlights();
}
function needPosts(ok,no){
  if(window.Posts){if(ok)ok();return}
  loadScript([fileUrl('js/posts.js')],function(){if(window.Posts&&ok)ok()},no||function(){toast('تعذر فتح هذه الصفحة. تأكد من الإنترنت.','err')});
}
function refreshProfilePosts(code){
  var sec=$('ppPostsSec'),box=$('ppPosts');if(!sec||!box)return;
  if(!canSeePostsOf(code)){sec.classList.add('hidden');box.innerHTML='';return}
  sec.classList.remove('hidden');
  needPosts(function(){
    if(selectedProfileCode===code&&$('friendModal').classList.contains('on'))Posts.showPage(code);
  },function(){
    if(selectedProfileCode===code&&$('friendModal').classList.contains('on'))
      box.innerHTML='<div class="pp-empty pp-again">تظهر المنشورات عندما يعود الإنترنت.</div>';
  });
}
/* Internet is back (resyncAfterGap): what could not come is asked for again */
function postsAgain(){
  if(selectedProfileCode&&$('friendModal').classList.contains('on')&&document.querySelector('#ppPosts .pp-again'))refreshProfilePosts(selectedProfileCode);
  if(window.Posts)Posts.again();
}
/* This page fills the phone: a chat that opens from a story, an alert or a call would be under it (openChat, openGroup) */
function leaveFriendPage(){['ppRepSheet','ppPostMenu','ppCommentsModal','ppComposeModal','ppAltSheet','ppAudSheet','ppChosenSheet','ppViewer','ppFriendMenu','friendModal'].forEach(function(id){hideModal(id)})}
function openPostComposer(withPhoto){
  if(!me||isGuestMode)return;
  needPosts(function(){Posts.openComposer(!!withPhoto)});
}
function refreshFriendModalUI(code){
  if(!code)return;
  var mine=isMyPage(code);
  var nm=mine?(me.name||me.user):(namesByCode[code]||'صديق');
  var realNm=mine?nm:(realNamesByCode[code]||nm);
  var ov=mine?{}:(nicknamesByCode[code]||{});
  var tEl=$('ppTitle');if(tEl)tEl.textContent=mine?'صفحتي':myFriends.indexOf(code)>=0?'صفحة صديق':'الملف الشخصي';
  var more=$('ppMoreBtn');if(more)more.classList.toggle('hidden',mine||isGuestMode);
  var acts=$('ppActs');if(acts)acts.classList.toggle('hidden',mine);
  var sub=$('ppMySub');if(sub)sub.classList.toggle('hidden',!mine);
  var bar=$('ppMyBar');if(bar)bar.classList.toggle('hidden',!mine);
  var av=$('fm-av');av.onerror=function(){av.onerror=null;av.src=letterAvatar(nm,code,false)};av.src=getAvatar(code);
  applyFrameToEl($('fm-av-wrap'),code);
  if(typeof storyDecorate==='function')storyDecorate($('fm-av-wrap'),code);
  var nmEl=$('fm-name');nmEl.textContent=nm;var d=wordsDir(nm);if(d)nmEl.setAttribute('dir',d);else nmEl.removeAttribute('dir');
  var rnEl=$('fm-real-name');
  if(!mine&&ov.nickname&&ov.nickname.trim()&&ov.nickname.trim()!==realNm){
    rnEl.textContent='الاسم الأصلي: '+realNm;
    rnEl.classList.remove('hidden');
  }else{
    rnEl.textContent='';
    rnEl.classList.add('hidden');
  }
  var stEl=$('fm-status');
  if(mine){stEl.textContent='';stEl.className='f-status pp-status hidden'}
  else{
    var st=formatPresence(code);
    stEl.textContent=st.text;
    stEl.className='f-status pp-status'+(st.online?' online':'');
  }
  $('fm-code').textContent='الكود: '+code;
  renderProfileStories(code);
}
function openFriendModal(code){
  selectedProfileCode=code;
  var sc=$('ppScroll');if(sc)sc.scrollTop=0;
  refreshFriendModalUI(code);
  if(typeof loadFriendGameWins==='function')loadFriendGameWins(code);
  if(typeof renderFriendSafety==='function')renderFriendSafety(code);
  var md=$('fmMedia');
  if(isMyPage(code)){if(md){md.innerHTML='';md.classList.add('hidden')}}
  else if(md){md.classList.remove('hidden')}
  showModal('friendModal');
  if(!isMyPage(code))profileMedia(code);
  refreshProfilePosts(code);
}
function openFriendMoreMenu(){
  var c=selectedProfileCode;if(!c||isMyPage(c)||!me||isGuestMode)return;
  var chatId=cid(me.code,c),mu=typeof chatMuted==='function'&&chatMuted(chatId),b=typeof isBlocked==='function'&&isBlocked(c);
  var isFr=myFriends.indexOf(c)>=0,nm=namesByCode[c]||'خيارات';
  var h='<div class="pp-code-box"><div><span class="pp-code-lbl">الكود</span><bdi class="noi18n pp-code-val" dir="ltr">'+esc(c)+'</bdi></div>'
    +'<button type="button" class="m-btn tonal sm" onclick="hideModal(\'ppFriendMenu\');copyText('+jsq(c)+',\'تم نسخ الكود ✓\')">'+ic('copy','svg-ic-sm')+'<span>نسخ الكود</span></button></div>'
    +'<div class="timer-opts">'
    +'<button type="button" class="timer-opt" onclick="hideModal(\'ppFriendMenu\');openMutePicker('+jsq(chatId)+')"><span class="cm-ic">'+ic('bell','svg-ic-sm')+'</span><span class="to-txt"><b>'+(mu?'مكتوم':'كتم المحادثة')+'</b><small>'+(mu&&typeof muteUntilText==='function'?esc(muteUntilText(chatId)):'لا تصدر نغمة ولا تنبيه')+'</small></span></button>'
    +'<button type="button" class="timer-opt" onclick="hideModal(\'ppFriendMenu\');setBlock('+jsq(c)+','+(!b)+')"><span class="cm-ic">'+ic('shield','svg-ic-sm')+'</span><span class="to-txt"><b>'+(b?'ألغِ الحظر':'حظر')+'</b><small>'+(b?'يعود قادرًا على مراسلتك ورؤية منشوراتك':'لن يستطيع مراسلتك ولا رؤية حالتك أو منشوراتك')+'</small></span></button>'
    +(isFr?'<button type="button" class="timer-opt pp-opt-danger" onclick="hideModal(\'ppFriendMenu\');deleteFriendFromProfile()"><span class="cm-ic">'+ic('trash','svg-ic-sm')+'</span><span class="to-txt"><b>حذف من قائمتي</b></span></button>':'')
    +'</div>';
  xSheet('ppFriendMenu',nm,h);
  var ht=$('ppFriendMenuT');if(ht)ht.classList.toggle('noi18n',!!namesByCode[c]);
}
/* What the two sent each other: photos, videos, voice notes, links and files (js/media.js, fetched when the page opens) */
function profileMedia(code){
  var box=$('fmMedia');if(!box)return;
  box.innerHTML='';
  if(!me||isGuestMode||!code||isMyPage(code)||!window.E2E)return;
  var go=function(){if(window.Media&&selectedProfileCode===code&&$('friendModal').classList.contains('on'))Media.strip(code)};
  if(window.Media)go();else loadScript([fileUrl('js/media.js')],go);
}
async function upsertFriendOverride(code,nextNick,nextAvUrl){
  if(!me||!code||isGuestMode)return {error:new Error('no-session')};
  nextNick=String(nextNick||'').trim();
  nextAvUrl=String(nextAvUrl||'').trim();
  if(!nextNick&&!nextAvUrl){
    var del=await db.from('nicknames').delete().eq('owner_user',me.user).eq('friend_code',code);
    if(del.error)return del;
    delete nicknamesByCode[code];
  }else{
    var payload={owner_user:me.user,friend_code:code,nickname:nextNick||null,custom_avatar_url:nextAvUrl||null,updated_at:new Date().toISOString()};
    var up=await db.from('nicknames').upsert(payload,{onConflict:'owner_user,friend_code'});
    if(up.error)return up;
    nicknamesByCode[code]={nickname:nextNick,custom_avatar_url:nextAvUrl};
  }
  syncDisplayNameForCode(code);
  refreshAllViews();
  if(activeFCode===code){
    chatTitle(namesByCode[code]||'صديق');
    $('chat-av').src=getAvatar(code);
    applyFrameToEl($('chat-av-wrap'),code);
  }
  if(selectedProfileCode===code&&$('friendModal').classList.contains('on')){
    refreshFriendModalUI(code);
  }
  return {error:null};
}
async function uploadCustomAvatarFileForFriend(code,file){
  if(!me||!code||!file)return {error:new Error('missing-args')};
  if(!/^image\//.test(file.type))return {error:new Error('not-image')};
  try{
    var upFile=await compressImage(file,512,0.86,false,true);
    if(!upFile)return {error:new Error('not-image')};
    var ext=(upFile.type==='image/jpeg')?'jpg':((file.name.split('.').pop()||'png').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg');
    var path='custom-avatars/'+me.code+'_'+code+'_'+Date.now()+'.'+ext;
    var up=await db.storage.from('chat-media').upload(path,upFile,{cacheControl:'3600',upsert:true,contentType:upFile.type||undefined});
    if(up.error)return {error:up.error};
    var url=db.storage.from('chat-media').getPublicUrl(path).data.publicUrl;
    var curNick=(nicknamesByCode[code]&&nicknamesByCode[code].nickname)||'';
    return await upsertFriendOverride(code,curNick,url);
  }catch(e){return {error:e}}
}
function closeFriendModal(){hideModal('friendModal')}
function chatFromProfile(){var c=selectedProfileCode;closeFriendModal();if(c)openChat(c)}
async function quickCall(code,video){
  if(!code)return;
  await openChat(code);
  if(activeFCode===code)startCall(!!video);
}
function callFromProfile(video){var c=selectedProfileCode;closeFriendModal();if(c)quickCall(c,video)}
async function deleteFriendFromProfile(){
  var c=selectedProfileCode;if(!c)return;
  var fname=namesByCode[c]||'هذا الشخص';
  var ok=await uiConfirm('حذف '+fname+'؟','سيُحذف من قائمتك وتُحذف أنت من قائمته. الرسائل القديمة تبقى.','احذفه',true,'trash');
  if(!ok)return;
  var nf=myFriends.filter(function(x){return x!==c});
  var r1=await db.rpc('remove_friend',{p_code:c});
  if(r1.error){toast('لم يتم الحذف، حاول مرة أخرى.','err');return}
  myFriends=nf;
  closeFriendModal();
  if(activeFCode===c)closeChat();
  refreshAllViews();
  toast('حُذف '+fname+' من قائمتك','ok');
}

/* =========================================================
   «أضف من بجانبي»: two phones side by side, a 4-digit number,
   one types the other's number and the other says yes.
   ========================================================= */
var nearTimer=null,nearPinNow='',nearBusy=false,nearSeen={},nearDoneFor=null,nearOutKey='';
function nearActive(){
  var mdl=$('addFriendModal'),box=$('af-mode-near');
  return !!(mdl&&mdl.classList.contains('on')&&box&&!box.classList.contains('hidden'));
}
function nearAvatarHTML(p){
  var src=p.avatar_url||letterAvatar(p.name||'؟',p.code,false);
  return '<img class="near-av" src="'+esc(src)+'" alt="" onerror="this.onerror=null;this.src=letterAvatar('+jsq(p.name||'؟')+','+jsq(p.code)+',false)">';
}
async function nearOpen(){
  nearDoneFor=null;nearSeen={};nearOutKey=null;
  $('nearPin').textContent='····';$('nearLeft').textContent='';$('nearList').innerHTML='';
  $('i-near').value='';
  await nearRestart();
  nearStartPolling();
}
async function nearRestart(){
  var r;
  try{r=await db.rpc('nearby_start')}catch(e){r={error:e}}
  if(r.error||!r.data){
    $('nearPin').textContent='····';
    $('nearLeft').textContent='لم نستطع جلب رقم، تأكد من الإنترنت وحاول مرة أخرى.';
    return false;
  }
  nearPinNow=String(r.data);
  $('nearPin').textContent=nearPinNow;
  $('nearLeft').textContent='';
  return true;
}
function nearStartPolling(){
  nearStopPolling();
  nearTimer=setInterval(function(){if(!document.hidden)nearPoll()},2000);
}
function nearStopPolling(){if(nearTimer){clearInterval(nearTimer);nearTimer=null}}
function nearClose(){
  var was=!!nearTimer||!!nearPinNow;
  nearStopPolling();nearPinNow='';
  if(was&&me&&!isGuestMode){try{db.rpc('nearby_stop').then(function(){},function(){})}catch(e){}}
}
async function nearPoll(){
  if(!nearActive()){nearStopPolling();return}
  if(nearBusy)return;
  nearBusy=true;
  try{
    var r;try{r=await db.rpc('nearby_status')}catch(e){r={error:e}}
    if(r.error||!r.data||!nearActive())return;
    var s=r.data;
    if(!s.pin||s.pin==='----'||s.left<=0){
      if(!s.out||s.out.state!=='wait'){await nearRestart();return}
    }
    if(s.pin&&s.pin!=='----'&&s.pin!==nearPinNow){nearPinNow=s.pin;$('nearPin').textContent=s.pin}
    $('nearLeft').textContent=s.left>0?('الرقم صالح '+Math.ceil(s.left/60)+' دقائق'):'';
    if(s.out&&s.out.state==='done'){nearFinish(s.out);return}
    nearRender(s.incoming||[],s.out||null);
  }finally{nearBusy=false}
}
function nearRender(incoming,out){
  var h='';
  incoming.forEach(function(p){
    if(myFriends.indexOf(p.code)>=0&&!nearSeen[p.code]){nearSeen[p.code]=1;nearAnswer(p.code,true,null);return}
    h+='<div class="near-card">'+nearAvatarHTML(p)
      +'<div class="near-txt"><b>'+esc(p.name||'شخص')+'</b><span>يريد أن يضيفك. هل هو الشخص الذي بجانبك؟</span></div>'
      +'<div class="near-acts"><button type="button" class="m-btn sm" onclick="nearAnswer('+jsq(p.code)+',true,this)">نعم، أضفه</button>'
      +'<button type="button" class="m-btn tonal sm" onclick="nearAnswer('+jsq(p.code)+',false,this)">لا</button></div></div>';
  });
  if(out){
    if(out.state==='wait')h+='<div class="near-card wait">'+nearAvatarHTML(out)
      +'<div class="near-txt"><b>'+esc(out.name||'شخص')+'</b><span>ننتظر موافقته من هاتفه…</span></div></div>';
    else if(out.state==='declined')h+='<div class="near-card no">'+nearAvatarHTML(out)
      +'<div class="near-txt"><b>'+esc(out.name||'شخص')+'</b><span>لم يوافق. تأكد أنك كتبت الرقم الصحيح للشخص.</span></div></div>';
  }
  var key=h;
  if(key!==nearOutKey){nearOutKey=key;$('nearList').innerHTML=h}
}
async function nearPick(){
  var v=normDigits($('i-near').value||'').replace(/\D/g,''),m=$('m-friend'),btn=$('btnNearPick');
  m.className='msg';m.textContent='';
  if(v.length!==4){m.textContent='اكتب الرقم الظاهر في هاتف الشخص الذي بجانبك (٤ أرقام).';return}
  setBusy(btn,true,'ندوّره…');
  try{
    var r;try{r=await db.rpc('nearby_pick',{p_pin:v})}catch(e){r={error:e}}
    if(r.error||!r.data){m.textContent='لم نستطع الوصول، تأكد من الإنترنت وحاول مرة أخرى.';return}
    var st=r.data.state;
    if(st==='self'){m.textContent='هذا رقمك أنت! اكتب الرقم الظاهر في هاتف الشخص الذي بجانبك.';return}
    if(st==='none'){m.textContent='لم نجد أحدًا بهذا الرقم. تأكد أنه فتح «أضف من بجانبي» وأن الرقم صحيح.';return}
    if(st==='too_many'){m.textContent='جربت أرقامًا كثيرة. انتظر قليلًا وحاول لاحقًا.';return}
    if(st==='expired'){await nearRestart();m.textContent='تجدد رقمك. اكتب رقمه مرة أخرى.';return}
    $('i-near').value='';
    if(st==='done'){nearFinish(r.data.person);return}
    if(st==='wait'){
      m.className='msg ok';m.textContent='تم! الآن اطلب من '+(r.data.person&&r.data.person.name||'الشخص الذي بجانبك')+' أن يوافق من هاتفه.';
      nearRender([],{code:r.data.person.code,name:r.data.person.name,avatar_url:r.data.person.avatar_url,state:'wait'});
    }
  }finally{setBusy(btn,false)}
}
async function nearAnswer(code,yes,btn){
  if(btn)setBusy(btn,true,yes?'نضيفه…':'…');
  var r;try{r=await db.rpc('nearby_answer',{p_code:code,p_yes:!!yes})}catch(e){r={error:e}}
  if(btn)setBusy(btn,false);
  if(r.error||!r.data){toast('لم نستطع الوصول، حاول مرة أخرى.','err');return}
  if(r.data.state==='done'){nearFinish(r.data.person);return}
  var card=btn&&btn.closest&&btn.closest('.near-card');if(card)card.remove();
  nearOutKey=null;nearPoll();
}
async function nearFinish(p){
  if(!p||!p.code||nearDoneFor===p.code)return;
  nearDoneFor=p.code;
  nearStopPolling();
  var c=p.code,nm=p.name||'صديقك';
  if(myFriends.indexOf(c)<0){myFriends=myFriends.concat([c]);recentSelfAdds[c]=Date.now()}
  try{await loadNames();await loadChatMeta();refreshAllViews()}catch(e){}
  closeAddFriendModal();
  openChat(c);
  toast('أُضيف '+nm+' عندك 🎉 ابدأ بالسلام','ok',{ms:4500});
}

/* =========================================================
   «محمد يريد إضافتك»: someone who has my phone number asks, and nobody is added before I say yes.
   The server knows who waits, what I have here of my own number, and whether the numbers are open to me yet (supabase: friend_door).
   My number itself, and asking others by theirs: js/phone.js, which comes when it is needed.
   ========================================================= */
var Door={open:false,nocode:false,tail:'',findable:false,checked:true,asks:[]},askBusy=false;
/* rang: it was heard just now, while the app is open */
async function askDoor(rang){
  if(!me||isGuestMode)return;
  var who=me.user,r;
  try{r=await db.rpc('friend_door')}catch(e){return}
  if(r.error||!r.data||!Array.isArray(r.data.asks)||!me||me.user!==who)return;
  var had=Door.asks.map(function(a){return a.id});
  Door=r.data;
  var a=rang&&Door.asks.filter(function(x){return had.indexOf(x.id)<0})[0],l=$('tgChatList');
  drawDoor();codeAgain();
  if(a&&!(l.offsetParent&&l.scrollTop<40))toast((a.name||'شخص')+' يريد إضافتك','',{icon:'personAdd',ms:6000,action:'افتح',onAction:showAsks});
}
function drawDoor(){renderChatSidebarSoon();phoneRow();Offline.saveSoon()}
function showAsks(){
  if(isGuestMode||!me)return;
  if(activeChat&&!$('tgChatList').offsetParent)closeChat();
  switchTab('chats');$('tgChatList').scrollTop=0;
}
/* Above the chats, one at a time */
function askCardHTML(){
  var a=Door.asks[0],n=Door.asks.length-1,id=+a.id;
  return '<div class="ask-card" role="group" aria-label="طلب إضافة"><div class="ask-who">'+nearAvatarHTML(a)
    +'<div class="near-txt"><b><span class="noi18n" dir="auto">'+esc(a.name||'شخص')+'</span> <span>يريد إضافتك</span></b>'
    +(a.how==='code'?'<bdi class="noi18n" dir="ltr">'+esc(a.code||'')+'</bdi>':'<span>عنده رقم هاتفك</span>')+'</div></div>'
    +'<div class="btn-pair"><button type="button" class="m-btn" onclick="askAnswer('+id+',true,this)">اقبل</button>'
    +'<button type="button" class="m-btn tonal" onclick="askAnswer('+id+',false,this)">لا، شكرًا</button></div>'
    +'<button type="button" class="m-btn ghost sm full err" onclick="askBlock('+id+')">احظره</button>'
    +(n?'<div class="ask-more">'+(n===1?'وينتظرك طلب آخر':n===2?'وينتظرك طلبان آخران':'وينتظرك '+arDigits(n)+(n<11?' طلبات أخرى':' طلبًا آخر'))+'</div>':'')+'</div>';
}
function dropAsk(id){Door.asks=Door.asks.filter(function(a){return +a.id!==id});drawDoor()}
async function askAnswer(id,yes,btn){
  if(askBusy||needsNet())return;
  askBusy=true;setBusy(btn,true,yes?'نضيفه…':'لحظة…');
  var r;try{r=await db.rpc('friend_answer',{p_id:id,p_yes:yes})}catch(e){r={error:e}}
  askBusy=false;
  if(r.error||!r.data){setBusy(btn,false);toast('لم نستطع الوصول، حاول مرة أخرى.','err');return}
  dropAsk(id);
  var p=r.data.person;
  if(!p){toast(yes?'انتهى هذا الطلب.':'لن يعرف أنك رفضت.');return}
  await nowFriends(p);
  toast('أُضيف '+(p.name||'صديقك')+' عندك 🎉','ok',{action:'دردش',onAction:function(){openChat(p.code)}});
}
async function askBlock(id){
  var a=Door.asks.filter(function(x){return +x.id===id})[0];
  if(!a||askBusy||needsNet())return;
  if(!namesByCode[a.code])namesByCode[a.code]=a.name;
  if(!await setBlock(a.code,true))return;
  try{await db.rpc('friend_answer',{p_id:id,p_yes:false})}catch(e){}     // or it would be back when the block is lifted
  dropAsk(id);
}
async function nowFriends(p){
  if(myFriends.indexOf(p.code)<0){myFriends=myFriends.concat([p.code]);recentSelfAdds[p.code]=Date.now()}
  try{await loadNames();await loadChatMeta();refreshAllViews()}catch(e){}
}
/* «رقم هاتفي» in «حسابي» */
function phoneRow(){
  $('phoneSec').classList.toggle('hidden',!Door.open);
  $('helpPhone').classList.toggle('hidden',!Door.open);
  $('phoneSub').innerHTML=Door.tail?'<bdi class="noi18n" dir="ltr">••• ••• •'+esc(Door.tail)+'</bdi>':'ليجدك به من عنده رقمك';
  $('phoneBtn').textContent=Door.tail?'افتح':'أضفه';
}
function openMyPhone(){needPhone(function(){Phone.mine()})}
/* A phone with little memory may close the app while they read the message with the code: when it opens again, so does the page for it */
var codeLooked=false;
function codeAgain(){
  if(codeLooked)return;codeLooked=true;
  try{var w=JSON.parse(sessionStorage.getItem('ourchat_code')||'null');if(w&&!w.shut&&w.u===me.user&&Date.now()-w.t<600000)openMyPhone()}catch(e){}
}

/* =========================================================
   New friend posts badge (kept outside js/posts.js so the app
   does not download js/posts.js on boot).
   ========================================================= */
var postLatestByCode={},postPollAt=0,postPollOwner='',postPollBusy=false;
var POST_POLL_GAP=300000,POST_WEEK_MS=7*86400000;
function postSeenKey(){return 'ourchat_pseen_'+(me?me.user:'')}
function loadPostSeen(){
  if(!me)return {};
  try{var o=JSON.parse(lsGet(postSeenKey())||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}
}
function markPostsSeen(code,maxId){
  if(!me||isGuestMode||!code||code===me.code)return;
  var seen=loadPostSeen(),prev=Number(seen[code]||0);
  var next=Math.max(prev,Number((postLatestByCode[code]&&postLatestByCode[code].id)||0),Number(maxId||0));
  if(next>prev){
    seen[code]=next;
    lsSet(postSeenKey(),JSON.stringify(seen));
    if(currentTab==='friends'&&typeof renderFriends==='function')renderFriends();
  }
}
function hasUnseenPost(code){
  if(!me||isGuestMode||!code||code===me.code||myFriends.indexOf(code)<0)return false;
  if(typeof isBlocked==='function'&&isBlocked(code))return false;
  var it=postLatestByCode[code];
  if(!it||!isFinite(it.atMs))return false;
  if(serverNow()-it.atMs>POST_WEEK_MS)return false;
  return it.id>Number(loadPostSeen()[code]||0);
}
async function pollFriendPosts(){
  if(!me||isGuestMode||!db||typeof isOffline==='function'&&isOffline())return;
  if(postPollOwner!==me.user){postLatestByCode={};postPollAt=0;postPollOwner=me.user}
  if(!myFriends.length||postPollBusy)return;
  if(postPollAt&&Date.now()-postPollAt<POST_POLL_GAP)return;
  var who=me.user;
  postPollBusy=true;postPollAt=Date.now();
  try{
    var r=await db.rpc('post_list2',{p_code:null,p_before:null,p_limit:50});
    if(!me||me.user!==who)return;
    if(r.error||!Array.isArray(r.data)){postPollAt=0;return}
    var next={};
    r.data.forEach(function(p){
      if(!p||!p.code||p.code===me.code||p.mine)return;
      var id=Number(p.id),atMs=Date.parse(p.at);
      if(!isFinite(id)||!isFinite(atMs))return;
      if(!next[p.code]||id>next[p.code].id)next[p.code]={id:id,atMs:atMs};
    });
    postLatestByCode=next;
    if(currentTab==='friends'&&typeof renderFriends==='function')renderFriends();
  }catch(e){postPollAt=0}
  finally{postPollBusy=false}
}
function resetPostsState(){
  postLatestByCode={};postPollAt=0;postPollOwner='';postPollBusy=false;
  hideModal('ppFriendMenu');
  if(window.Posts&&typeof Posts.reset==='function')Posts.reset();
  try{if(window.caches)caches.delete('ourchat-postmedia')}catch(e){}      // the copies of friends' photos on this phone (js/posts.js)
  if($('ppFriendsCompose')){$('ppFriendsCompose').innerHTML='';$('ppFriendsCompose').classList.add('hidden')}
}
