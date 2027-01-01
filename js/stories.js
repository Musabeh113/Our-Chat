/* ---------- Stories: profile pictures that last forever or 24 hours ----------
   Only mutual friends can see active stories, and owners can see who viewed them.
   The database stamps the owner and enforces the selected lifetime. */
var storiesByCode={},storySeen={},myStoryViews={},storiesLoading=null,storiesSig='',storyCleanupDone=false;
var STORY_MS=6000;

function storyUrl(p){try{return db.storage.from('chat-media').getPublicUrl(p).data.publicUrl}catch(e){return ''}}
function activeStories(code){
  var now=(typeof serverNow==='function')?serverNow():Date.now();
  return (storiesByCode[code]||[]).filter(function(s){return !s.expires_at||new Date(s.expires_at).getTime()>now});
}
function hasStory(code){return activeStories(code).length>0}
function storyAllSeen(code){
  if(me&&code===me.code)return false;
  return activeStories(code).every(function(s){return storySeen[s.id]});
}
function storyRingClass(code){
  if(!code||!hasStory(code))return '';
  return ' has-story'+(storyAllSeen(code)?' seen':'');
}
function storyTapAttr(code){
  if(!code||!hasStory(code))return '';
  return ' onclick="event.stopPropagation();openStories('+jsq(code)+')"';
}
function storyDecorate(el,code,noTap){
  if(!el)return;
  var has=hasStory(code);
  el.classList.toggle('has-story',has);
  el.classList.toggle('seen',has&&storyAllSeen(code));
  if(noTap){refreshMyStoryBtn();return}
  el.style.cursor=has?'pointer':'';
  el.onclick=has?function(e){if(e)e.stopPropagation();openStories(code)}:null;
}

function refreshMyStoryBtn(){
  var b=$('mpStoryBtn');if(!b||!me)return;
  var n=activeStories(me.code).length;
  b.querySelector('span').textContent=n?'شاهد حالتك ('+arDigits(n)+')':'أضف صورة لحالتك';
}
function myStoryAction(){if(!me)return;if(hasStory(me.code))openStories(me.code);else pickStoryPhoto()}

async function loadStories(){
  if(!me||isGuestMode||!db)return;
  if(storiesLoading)return storiesLoading;
  storiesLoading=(async function(){
    var codes=[me.code].concat(myFriends||[]).filter(function(c){return !!c});
    var r=await db.from('stories').select('id,owner_code,media_path,created_at,expires_at,is_permanent').in('owner_code',codes).order('created_at',{ascending:true}).limit(500);
    if(r.error)return;
    var by={},mine=[],expiredMine=[],now=serverNow();
    (r.data||[]).forEach(function(s){
      var alive=!s.expires_at||new Date(s.expires_at).getTime()>now;
      if(s.owner_code===me.code){if(alive)mine.push(s.id);else expiredMine.push(s)}
      if(!alive)return;
      s.url=storyUrl(s.media_path);
      (by[s.owner_code]=by[s.owner_code]||[]).push(s);
    });
    storiesByCode=by;
    var friendIds=[];
    Object.keys(by).forEach(function(c){if(c!==me.code)by[c].forEach(function(s){friendIds.push(s.id)})});
    if(friendIds.length){
      var v=await db.from('story_views').select('story_id').eq('viewer_code',me.code).in('story_id',friendIds);
      if(!v.error)(v.data||[]).forEach(function(x){storySeen[x.story_id]=true});
    }
    myStoryViews={};
    if(mine.length){
      var mv=await db.from('story_views').select('story_id,viewer_code,viewed_at').in('story_id',mine).order('viewed_at',{ascending:false});
      if(!mv.error)(mv.data||[]).forEach(function(x){(myStoryViews[x.story_id]=myStoryViews[x.story_id]||[]).push(x)});
    }
    if(expiredMine.length&&!storyCleanupDone){storyCleanupDone=true;cleanupMyOldStories(expiredMine)}
    var sig=JSON.stringify([Object.keys(by).map(function(c){return c+':'+by[c].map(function(s){return s.id+(storySeen[s.id]?'s':'')}).join(',')}),Object.keys(myStoryViews).map(function(k){return k+':'+myStoryViews[k].length})]);
    if(sig!==storiesSig){
      storiesSig=sig;
      refreshAllViews();
      storyDecorate($('mp-av-wrap'),me.code,true);
      if(typeof selectedProfileCode!=='undefined'&&selectedProfileCode){
        storyDecorate($('fm-av-wrap'),selectedProfileCode);
        if(typeof renderProfileStories==='function')renderProfileStories(selectedProfileCode);
      }
      if(svState&&svState.code===me.code)svRenderFoot();
    }
  })().finally(function(){storiesLoading=null});
  return storiesLoading;
}
async function cleanupMyOldStories(list){
  try{
    var paths=list.map(function(s){return s.media_path});
    await db.storage.from('chat-media').remove(paths);
    await db.from('stories').delete().in('id',list.map(function(s){return s.id}));
  }catch(e){}
}
setInterval(function(){if(me&&!isGuestMode&&document.visibilityState==='visible')loadStories()},120000);

/* The row of stories on top of the chat list */
function renderStoriesBar(){
  if(!me||isGuestMode)return '';
  if(!(myFriends||[]).length&&!hasStory(me.code))return '';
  /* الحالات بالأخضر، وبعدها المتصلين الحين */
  var mineHas=hasStory(me.code);
  var html='<div class="stories-bar" role="list" aria-label="الحالات">';
  html+='<div class="st-item" role="listitem"><button type="button" class="st-btn" onclick="'+(mineHas?'openStories('+jsq(me.code)+')':'pickStoryPhoto()')+'" aria-label="'+(mineHas?'شاهد حالتك':'أضف حالة')+'">'
    +'<span class="av-wrap st-av'+storyRingClass(me.code)+'"><img src="'+esc(getAvatar(me.code))+'" alt=""'+fallbackAvatarAttr(me.name||me.user,me.code,false)+'></span>'
    +'<span class="st-name app-word">حالتك</span></button>'
    +'<button type="button" class="st-plus" onclick="pickStoryPhoto()" aria-label="أضف حالة جديدة">'+ic('plus','svg-ic-sm')+'</button></div>';
  var codes=(myFriends||[]).filter(hasStory);
  codes.sort(function(a,b){
    var sa=storyAllSeen(a)?1:0,sb=storyAllSeen(b)?1:0;
    if(sa!==sb)return sa-sb;
    var la=activeStories(a),lb=activeStories(b);
    return new Date(lb[lb.length-1].created_at)-new Date(la[la.length-1].created_at);
  });
  codes.forEach(function(c){
    var nm=namesByCode[c]||'صديق';
    html+='<div class="st-item" role="listitem"><button type="button" class="st-btn" onclick="openStories('+jsq(c)+',true)" aria-label="حالة '+esc(nm)+'">'
      +'<span class="av-wrap st-av'+storyRingClass(c)+'"><img src="'+esc(getAvatar(c))+'" alt=""'+fallbackAvatarAttr(nm,c,false)+'></span>'
      +'<span class="st-name"'+dirAttr(nm)+'>'+esc(nm)+'</span></button></div>';
  });
  /* أصحابك المتصلين الحين (بدون حالة): نقطة خضرا، والضغط يفتح المحادثة */
  var onl=(myFriends||[]).filter(function(c){return !hasStory(c)&&typeof onlineCodes!=='undefined'&&onlineCodes[c]&&!(typeof isBlocked==='function'&&isBlocked(c))}).slice(0,15);
  onl.forEach(function(c){
    var nm=namesByCode[c]||'صديق';
    html+='<div class="st-item st-online" role="listitem"><button type="button" class="st-btn" onclick="openChat('+jsq(c)+')" aria-label="'+esc(nm)+' متصل الآن">'
      +'<span class="av-wrap st-av"><img src="'+esc(getAvatar(c))+'" alt=""'+fallbackAvatarAttr(nm,c,false)+'><span class="av-dot"></span></span>'
      +'<span class="st-name"'+dirAttr(nm)+'>'+esc(nm)+'</span></button></div>';
  });
  if(!codes.length&&!onl.length)html+='<div class="st-hint">أضف صورة لحالتك واختر مدة بقائها؛ ولا يراها إلا أصحابك</div>';
  return html+'</div>';
}
function storyQueue(){
  return (myFriends||[]).filter(hasStory).sort(function(a,b){
    var sa=storyAllSeen(a)?1:0,sb=storyAllSeen(b)?1:0;
    if(sa!==sb)return sa-sb;
    var la=activeStories(a),lb=activeStories(b);
    return new Date(lb[lb.length-1].created_at)-new Date(la[la.length-1].created_at);
  });
}

/* Posting */
async function pickStoryPhoto(){
  if(!me||isGuestMode)return;
  var lifetime=await uiDialog({
    title:'كم تبقى الصورة؟',
    text:'اختر مدة ظهور الصورة في حالتك.',
    okText:'للأبد',
    altText:'لمدة 24 ساعة',
    altDanger:false,
    cancelText:'إلغاء',
    icon:'image'
  });
  if(lifetime===false)return;
  var isPermanent=lifetime===true;
  var inp=$('storyInput');
  if(!inp){
    inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.id='storyInput';inp.className='hidden';
    document.body.appendChild(inp);
  }
  inp.onchange=function(){var f=inp.files&&inp.files[0];inp.value='';if(f)postStory(f,isPermanent)};
  inp.click();
}
var storyPosting=false;
async function postStory(file,isPermanent){
  if(!me||!file||storyPosting)return;
  if(!/^image\//.test(file.type||'')&&!/\.(png|jpe?g|gif|webp|heic|heif)$/i.test(file.name||'')){toast('يجب أن تكون الحالة صورة.','err');return}
  storyPosting=true;
  var hideT=toast('جاري نشر حالتك...','',{ms:30000});
  try{
    file=await readFileNow(file,true);
    if(!file){hideT();unreadableToast();return}
    if(file.size>25*1024*1024){hideT();toast('الصورة كبيرة جداً.','err');return}
    var upFile=await compressImage(file,1080,0.85,false,true);
    if(!upFile){hideT();toast('لا نستطيع فتح هذه الصورة. جرّب صورة أخرى.','err');return}
    var t=String(upFile.type||'').toLowerCase();
    var ext=t==='image/jpeg'?'jpg':t==='image/png'?'png':t==='image/webp'?'webp':t==='image/gif'?'gif':'jpg';
    var path='stories/'+me.code+'_'+Date.now()+'_'+Math.random().toString(36).slice(2,8)+'.'+ext;
    var up=await db.storage.from('chat-media').upload(path,upFile,{cacheControl:'86400',upsert:false,contentType:upFile.type||'image/jpeg'});
    if(up.error)throw up.error;
    var ins=await db.from('stories').insert({media_path:path,is_permanent:!!isPermanent}).select('id').single();
    if(ins.error){
      try{await db.storage.from('chat-media').remove([path])}catch(e){}
      throw ins.error;
    }
    hideT();
    toast(isPermanent?'نُشرت صورتك ✓ تبقى حتى تحذفها':'نُشرت حالتك ✓ يراها أصحابك ٢٤ ساعة','ok');
    await loadStories();
  }catch(e){
    hideT();
    var m=String((e&&e.message)||'');
    toast(m.indexOf('too_many_stories')>=0?'وصلت الحد: ٣٠ حالة في نفس الوقت.':'لم تُنشر الحالة، حاول مرة أخرى.','err');
  }finally{storyPosting=false}
}

/* Viewer */
var svState=null;
function svEl(){
  var v=$('storyViewer');if(v)return v;
  v=document.createElement('div');v.id='storyViewer';v.className='story-viewer';
  v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','الحالة');
  v.innerHTML='<div class="sv-bars" id="svBars"></div>'
    +'<div class="sv-hdr"><img id="svAv" class="sv-av" alt=""><div class="sv-who"><b id="svName"></b><span id="svTime"></span></div>'
    +'<button type="button" class="m-icon-btn sv-x" onclick="closeStoryViewer()" aria-label="إغلاق">'+ic('close')+'</button></div>'
    +'<div class="sv-stage" id="svStage"><img id="svImg" alt=""><div id="svMsg" class="sv-msg hidden"></div></div>'
    +'<div class="sv-foot" id="svFoot"></div>'
    +'<div class="sv-viewers hidden" id="svViewers"></div>';
  document.body.appendChild(v);
  var st=v.querySelector('#svStage'),downAt=0,holdT=null,held=false;
  st.addEventListener('pointerdown',function(){downAt=Date.now();held=false;holdT=setTimeout(function(){held=true;svPause(true)},250)});
  st.addEventListener('pointerup',function(e){
    clearTimeout(holdT);
    if(held){held=false;svPause(false);return}
    /* the third on the side where the page begins goes back */
    var r=st.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;
    svStep((document.documentElement.dir==='rtl'?x>.65:x<.35)?-1:1);
  });
  st.addEventListener('pointercancel',function(){clearTimeout(holdT);if(held){held=false;svPause(false)}});
  st.addEventListener('contextmenu',function(e){e.preventDefault()});
  v.querySelector('#svImg').addEventListener('load',function(){if(svState){svState.loaded=true;svState.startedAt=Date.now()-svState.elapsed}});
  v.querySelector('#svImg').addEventListener('error',function(){
    if(!svState)return;
    $('svMsg').textContent='لم نستطع فتح الصورة';$('svMsg').classList.remove('hidden');
    svState.loaded=true;svState.startedAt=Date.now()-svState.elapsed;
  });
  return v;
}
function openStories(code,fromBar,startStoryId){
  if(!me||!code)return;
  var list=activeStories(code);
  if(!list.length){if(code===me.code)pickStoryPhoto();return}
  var idx=0;
  if(startStoryId!=null){
    for(var j=0;j<list.length;j++){if(sameId(list[j].id,startStoryId)){idx=j;break}}
  }else if(code!==me.code){for(var i=0;i<list.length;i++){if(!storySeen[list[i].id]){idx=i;break}}}
  var v=svEl();
  var wasOpen=!!svState;
  svState={code:code,list:list,idx:idx,elapsed:0,startedAt:0,loaded:false,paused:false,queue:fromBar?storyQueue():null,timer:null};
  if(!wasOpen){v.classList.add('on');pushLayer('story')}
  $('svViewers').classList.add('hidden');
  var nm=code===me.code?'حالتك':(namesByCode[code]||'صديق');
  var av=$('svAv');av.onerror=function(){av.onerror=null;av.src=letterAvatar(nm,code,false)};av.src=getAvatar(code);
  setWords($('svName'),nm);
  svShow();
  if(!svState.timer)svState.timer=setInterval(svTick,50);
}
function svAgo(iso){
  var m=Math.max(0,Math.floor((serverNow()-new Date(iso).getTime())/60000));
  if(m<1)return 'الآن';
  function n(x,one,two,few,many){return x===1?one:x===2?two:arDigits(x)+' '+(x<=10?few:many)}
  if(m<60)return 'قبل '+n(m,'دقيقة','دقيقتين','دقائق','دقيقة');
  if(m<1440)return 'قبل '+n(Math.floor(m/60),'ساعة','ساعتين','ساعات','ساعة');
  return 'قبل '+n(Math.floor(m/1440),'يوم','يومين','أيام','يومًا');     // a photo that stays
}
function svShow(){
  var s=svState;if(!s)return;
  var it=s.list[s.idx];
  s.elapsed=0;s.loaded=false;s.startedAt=0;
  $('svMsg').classList.add('hidden');
  var img=$('svImg');img.removeAttribute('src');img.src=it.url;
  if(img.complete&&img.naturalWidth){s.loaded=true;s.startedAt=Date.now()}
  $('svTime').textContent='مدة الحالة: '+(it.is_permanent?'للأبد':'24 ساعة')+' · '+svAgo(it.created_at);
  $('svBars').innerHTML=s.list.map(function(x,i){return '<span class="sv-bar"><i style="width:'+(i<s.idx?100:0)+'%"></i></span>'}).join('');
  svRenderFoot();
  if(s.code!==me.code&&!storySeen[it.id]){
    storySeen[it.id]=true;
    try{db.rpc('mark_story_seen',{p_id:it.id}).then(function(){},function(){})}catch(e){}
    renderChatSidebar();
    if(selectedProfileCode===s.code){storyDecorate($('fm-av-wrap'),s.code);renderProfileStories(s.code)}
  }
}
function svRenderFoot(){
  var s=svState;if(!s)return;
  var f=$('svFoot'),it=s.list[s.idx];
  if(s.code===me.code){
    var n=(myStoryViews[it.id]||[]).length;
    f.innerHTML='<button type="button" class="sv-chip" onclick="svToggleViewers()">'+ic('eye','svg-ic-sm')+'<span>'+(n?'شاهدها '+arDigits(n):'لم يشاهدها أحد حتى الآن')+'</span></button>'
      +'<button type="button" class="sv-chip" onclick="pickStoryPhoto()">'+ic('plus','svg-ic-sm')+'<span>حالة أخرى</span></button>'
      +'<button type="button" class="sv-chip danger" onclick="svDelete()" aria-label="احذف هذه الحالة">'+ic('trash','svg-ic-sm')+'</button>';
  }else{
    f.innerHTML='<button type="button" class="sv-chip" onclick="svReply()">'+ic('chat','svg-ic-sm')+'<span>رد برسالة</span></button>';
  }
}
function svToggleViewers(){
  var s=svState;if(!s)return;
  var box=$('svViewers');
  if(!box.classList.contains('hidden')){box.classList.add('hidden');svPause(false);return}
  var list=myStoryViews[s.list[s.idx].id]||[];
  box.innerHTML='<div class="sv-vh"><b>'+(list.length?'شاهدها '+arDigits(list.length):'لم يشاهدها أحد حتى الآن')+'</b>'
    +'<button type="button" class="m-icon-btn" onclick="svToggleViewers()" aria-label="إغلاق">'+ic('close','svg-ic-sm')+'</button></div>'
    +(list.length?list.map(function(x){
      var nm=namesByCode[x.viewer_code]||'صديق';
      return '<div class="sv-vrow"><img src="'+esc(getAvatar(x.viewer_code))+'" alt=""'+fallbackAvatarAttr(nm,x.viewer_code,false)+'><span class="sv-vn">'+esc(nm)+'</span><span class="sv-vt">'+esc(svAgo(x.viewed_at))+'</span></div>';
    }).join(''):'<div class="list-note">عندما يشاهدها أحد من أصحابك سيظهر اسمه هنا.</div>');
  box.classList.remove('hidden');
  svPause(true);
}
function svReply(){
  var s=svState,c=s&&s.code;if(!c)return;
  var it=s.list[s.idx],url=it&&it.url;
  closeStoryViewer();
  setTimeout(async function(){
    try{await openChat(c)}catch(e){}
    if(url&&typeof setStoryReply==='function')setStoryReply(c,url);
  },60);
}
async function svDelete(){
  var s=svState;if(!s)return;
  var it=s.list[s.idx];
  svPause(true);
  var ok=await uiConfirm('هل تحذف هذه الحالة؟','ستختفي عند أصحابك الآن.','احذفها',true,'trash');
  if(!ok||!svState){svPause(false);return}
  var d=await db.from('stories').delete().eq('id',it.id);
  if(d.error){toast('لم تُحذف، حاول مرة أخرى.','err');svPause(false);return}
  try{await db.storage.from('chat-media').remove([it.media_path])}catch(e){}
  storiesByCode[me.code]=(storiesByCode[me.code]||[]).filter(function(x){return x.id!==it.id});
  delete myStoryViews[it.id];
  toast('حُذفت الحالة ✓','ok');
  s.list.splice(s.idx,1);
  if(!s.list.length){closeStoryViewer();refreshAllViews();return}
  if(s.idx>=s.list.length)s.idx=s.list.length-1;
  s.paused=false;svShow();refreshAllViews();
}
function svPause(on){
  var s=svState;if(!s)return;
  if(on&&!s.paused){s.paused=true;if(s.loaded)s.elapsed=Date.now()-s.startedAt}
  else if(!on&&s.paused){s.paused=false;s.startedAt=Date.now()-s.elapsed}
  $('storyViewer').classList.toggle('paused',s.paused);
}
function svTick(){
  var s=svState;if(!s)return;
  if(s.paused||!s.loaded||document.visibilityState!=='visible'||$('storyViewer').classList.contains('under-call')){if(s.loaded&&!s.paused)s.startedAt=Date.now()-s.elapsed;return}
  s.elapsed=Date.now()-s.startedAt;
  var bar=$('svBars').children[s.idx];
  if(bar)bar.firstChild.style.width=Math.min(100,s.elapsed/STORY_MS*100)+'%';
  if(s.elapsed>=STORY_MS)svStep(1);
}
function svStep(d){
  var s=svState;if(!s)return;
  $('svViewers').classList.add('hidden');s.paused=false;$('storyViewer').classList.remove('paused');
  var n=s.idx+d;
  if(n<0){s.idx=0;svShow();return}
  if(n<s.list.length){s.idx=n;svShow();return}
  if(s.queue){
    var q=s.queue,i=q.indexOf(s.code),next=null;
    for(var k=i+1;k<q.length;k++){if(hasStory(q[k])){next=q[k];break}}
    if(next){var keep=q;clearInterval(s.timer);s.timer=null;openStories(next,true);if(svState)svState.queue=keep;return}
  }
  closeStoryViewer();
}
function closeStoryViewer(fromPop){
  var v=$('storyViewer');
  if(svState&&svState.timer)clearInterval(svState.timer);
  svState=null;
  if(!v||!v.classList.contains('on'))return;
  v.classList.remove('on','paused');
  $('svImg').removeAttribute('src');
  if(!fromPop)dropLayer('story');
}
