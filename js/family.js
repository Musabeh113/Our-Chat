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
  var isQr=(mode==='qr'),isEmail=(mode==='email'),isNear=(mode==='near');
  $('af-tab-near').classList.toggle('active',isNear);
  $('af-tab-qr').classList.toggle('active',isQr);
  $('af-tab-email').classList.toggle('active',isEmail);
  $('af-tab-code').classList.toggle('active',!isQr&&!isEmail&&!isNear);
  $('af-mode-near').classList.toggle('hidden',!isNear);
  $('af-mode-qr').classList.toggle('hidden',!isQr);
  $('af-mode-email').classList.toggle('hidden',!isEmail);
  $('af-mode-code').classList.toggle('hidden',isQr||isEmail||isNear);
  if(!isQr)stopQrScanner();
  if(isNear){$('m-friend').textContent='';nearOpen()}else nearClose();
}
async function addFriendByEmail(){
  var em=($('i-fe-add').value||'').trim().toLowerCase(),m=$('m-friend'),btn=$('btnAddFriendEmail');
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
    var nf=myFriends.concat([c]);
    recentSelfAdds[c]=Date.now();
    myFriends=nf;
    var u1=await db.rpc('add_friend',{p_code:c});
    if(u1.error){myFriends=myFriends.filter(function(x){return x!==c});m.textContent=isTooMany(u1)?'حاولت كثيرًا خلال وقت قصير. انتظر قليلًا وحاول مرة أخرى.':'تعذر إتمام الإضافة، يرجى المحاولة مرة أخرى.';return}
    rememberAccount(targetAcc);
    $('i-fe-add').value='';
    var nm=targetAcc.name||targetAcc.user;
    m.className='msg ok';m.textContent='تمت إضافة '+nm+' بنجاح.';
    await loadNames();await loadChatMeta();refreshAllViews();
    setTimeout(function(){
      closeAddFriendModal();m.textContent='';
      toast('تمت إضافة '+nm+' إلى قائمتك','ok',{action:'مراسلة',onAction:function(){openChat(c)}});
    },700);
  }finally{setBusy(btn,false)}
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
  if(!c){m.textContent='اكتب كود الشخص أولًا، أو صوّر المربع بالكاميرا.';return}
  if(!me)return;
  if(c===me.code){m.textContent='هذا كودك أنت! اكتب كود قريبك.';return}
  var openAfter=openChatAfterAdd;openChatAfterAdd=false;
  if(myFriends.indexOf(c)>=0){
    m.className='msg ok';m.textContent='هذا الشخص موجود عندك من قبل.';
    setTimeout(function(){closeAddFriendModal();openChat(c)},700);return;
  }
  setBusy(btn,true,'نضيفه…');
  try{
    var nf=myFriends.concat([c]);
    recentSelfAdds[c]=Date.now();
    myFriends=nf;
    var u1=await db.rpc('add_friend',{p_code:c});
    if(u1.error){myFriends=myFriends.filter(function(x){return x!==c});m.textContent=isTooMany(u1)?'حاولت كثيرًا خلال وقت قصير. انتظر قليلًا وحاول مرة أخرى.':'لم تتم الإضافة، حاول مرة أخرى.';return}
    var added=Array.isArray(u1.data)?u1.data[0]:u1.data;
    if(!added){myFriends=myFriends.filter(function(x){return x!==c});delete recentSelfAdds[c];m.textContent='لم نعثر على أحد بهذا الكود. تأكد من الحروف والأرقام (مثال: FAM-AB12C).';return}
    var r={data:added};
    rememberAccount(r.data);
    $('i-fc').value='';
    var nm=r.data.name||r.data.user;
    m.className='msg ok';m.textContent='تمت إضافة '+nm+' ✓';
    await loadNames();await loadChatMeta();refreshAllViews();
    setTimeout(function(){
      closeAddFriendModal();m.textContent='';
      if(openAfter){openChat(c);toast('أصبحت عند '+nm+' 🎉 ابدأ بالسلام','ok',{ms:4500});return}
      toast('أُضيف '+nm+' عندك 🎉','ok',{action:'دردش',onAction:function(){openChat(c)}});
    },700);
  }finally{setBusy(btn,false)}
}
function refreshFriendModalUI(code){
  if(!code)return;
  var st=formatPresence(code),nm=namesByCode[code]||'صديق';
  var realNm=realNamesByCode[code]||nm;
  var ov=nicknamesByCode[code]||{};
  var av=$('fm-av');av.onerror=function(){av.onerror=null;av.src=letterAvatar(nm,code,false)};av.src=getAvatar(code);
  applyFrameToEl($('fm-av-wrap'),code);
  if(typeof storyDecorate==='function')storyDecorate($('fm-av-wrap'),code);
  $('fm-name').textContent=nm;
  var rnEl=$('fm-real-name');
  if(ov.nickname&&ov.nickname.trim()&&ov.nickname.trim()!==realNm){
    rnEl.textContent='الاسم الأصلي: '+realNm;
    rnEl.classList.remove('hidden');
  }else{
    rnEl.textContent='';
    rnEl.classList.add('hidden');
  }
  var stEl=$('fm-status');stEl.textContent=st.text;stEl.className='f-status'+(st.online?' online':'');
  $('fm-code').textContent='الكود: '+code;
}
function openFriendModal(code){
  selectedProfileCode=code;
  refreshFriendModalUI(code);
  if(typeof loadFriendGameWins==='function')loadFriendGameWins(code);
  if(typeof renderFriendSafety==='function')renderFriendSafety(code);
  showModal('friendModal');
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
    $('chat-title').textContent=namesByCode[code]||'صديق';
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
    var upFile=await compressImage(file,512,0.86);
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
