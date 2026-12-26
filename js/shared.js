/* =========================================================
   From the phone's own share menu
   In the gallery, in the files or in another app: «share», then this app. The service worker puts what came in a box on the phone (sw.js),
   the app takes it out and asks who gets it: one chat or more. From there each file goes like one that was chosen inside a chat
   (sendOneFile in chat.js), and words like words that were written there. Without the send button nothing goes to anybody.
   A message that is passed on to other chats asks in the same window (pass).
   Taking it out empties the box. What nobody asked for within a quarter of an hour (it came before anyone signed in) is thrown away.
   ========================================================= */
var Shared=(function(){
  var BOX='ourchat-shared',WAIT=15*60000,MAX=30;
  var cur=null;     // what came, while the question is open: its files, its words, and the small pictures of it
  var to=[];        // the chats that were chosen

  /* ---------- out of the box ---------- */
  // What is written on it, or null if it waited too long.
  async function note(c){var r=await c.match('./__shared/note'),n=r&&await r.json();return n&&Date.now()-n.at<WAIT?n:null}
  async function take(){
    var c=await caches.open(BOX),n=await note(c),files=[],i,b,x;
    if(n)for(i=0;i<n.files.length;i++){
      x=n.files[i];b=await c.match('./__shared/'+i);
      if(b)files.push(new File([await b.blob()],String(x.name||'').split('/').pop()||'file',{type:x.type}));
    }
    await caches.delete(BOX);
    return n&&{files:files,text:n.text};
  }
  // On the sign-in page nobody takes it out. It does not stay there for ever.
  if(window.caches)setTimeout(function(){
    caches.has(BOX).then(function(there){return there&&caches.open(BOX).then(note).then(function(n){return n||caches.delete(BOX)})}).catch(function(){});
  },5000);
  function failed(){toast('لم نستطع استلام الملف. حاول مشاركته مرة أخرى.','err')}
  // The app has just started. said is what the address says (sw.js): '1' something came, '0' it could not be taken in.
  // Without it there may still be something from before the person signed in.
  function look(said){
    if(said==='0')failed();
    else if(window.caches)caches.has(BOX).then(function(there){if(there||said)ask(!said)},function(){if(said)failed()});
    return !!said;
  }
  // The app was open already (askOpenApp in sw.js): it says so and stays as it is, with its call and its half-written words.
  // Not a tab of the browser, which is not what the phone brought to the front, nor the sign-in page: there the app starts.
  function here(line,ok){
    if(!me||isGuestMode||!isStandalone()){line.postMessage(0);return}
    line.onmessage=function(){setTimeout(ok?ask:failed,60)};     // heard in time. If not, the app starts again, and the box is for that one
    var seen=function(){
      if(document.visibilityState!=='visible')return;
      document.removeEventListener('visibilitychange',seen);
      line.postMessage(1);
    };
    document.addEventListener('visibilitychange',seen);seen();
  }

  /* ---------- who gets it? ---------- */
  function chats(){return chatListItems().filter(function(it){return it.type==='group'||it.type==='friend'&&!deletedCodes[it.id]&&!isBlocked(it.id)})}
  // One after the other. A start looks into the box twice: at once, and again when the server's lists are here (startMine in app.js).
  var turn=Promise.resolve();
  function ask(quiet){turn=turn.then(function(){return question(quiet)}).catch(function(e){console.warn('shared',e)})}
  async function question(quiet){
    var s=null,files;
    try{s=await take()}catch(e){}
    if(!me||isGuestMode)return;
    if(!s||!s.files.length&&!s.text){if(!quiet)failed();return}
    files=s.files.filter(function(f){return !tooBig(f)});
    if(files.length<s.files.length)toast('الملف كبير جداً. الحد الأقصى ٥٠ ميجابايت.','err');
    if(!files.length&&!s.text)return;
    if(!chats().length){toast('أضف صديقًا أولًا، ثم شارك الملف معه.','err');return}
    if(files.length>MAX){files=files.slice(0,MAX);toast(arDigits('نرسل أول '+MAX+' ملفًا فقط. شارك الباقي بعدها.'),'',{ms:6000})}
    if(hasLayer('lightbox'))closeLightbox();
    if(hasLayer('story'))closeStoryViewer();
    voClose();
    open({files:files,text:s.text,pics:[]},'إرسال إلى…');
  }
  // A message that is passed on (ctxForward in chat.js) asks the same. give(row,chatId) sends it to one chat.
  function pass(row,give){
    if(chats().length)open({files:[],text:'',pics:[],row:row,give:give},'إعادة التوجيه إلى…');
    else toast('لا توجد محادثات لإعادة التوجيه إليها','');
  }
  function open(c,title){
    drop();cur=c;
    $('sdTitle').textContent=title;
    $('sdFind').value='';
    $('sdWhat').innerHTML=whatHTML();
    draw();
    showModal('sharedModal');
    $('sdList').scrollTop=0;
  }
  function drop(){
    if(cur)cur.pics.forEach(function(u){URL.revokeObjectURL(u)});
    cur=null;to=[];
  }
  modalHooks.sharedModal=drop;

  function sizeWords(b){
    var k=b/1024,m=k/1024,t=m<1?Math.max(1,Math.round(k))+' كيلوبايت':(m<10?Math.round(m*10)/10:Math.round(m))+' ميجابايت';
    return arDigits(UI_LANG==='ar'?t.replace('.','٫'):t);
  }
  function howMany(files){
    var n=files.length,p=files.every(function(f){return fileKind(f)==='image'});
    return n===2?(p?'صورتان':'ملفان'):arDigits(n)+' '+(p?(n<11?'صور':'صورة'):(n<11?'ملفات':'ملفًا'));
  }
  function picHTML(f){
    var k=fileKind(f),u;
    if(k!=='image')return '<span class="sd-pic">'+ic(k==='video'?'video':'file')+'</span>';
    u=URL.createObjectURL(f);cur.pics.push(u);
    return '<span class="sd-pic">'+ic('image')+'<img src="'+u+'" alt="" onerror="this.remove()"></span>';
  }
  function whatHTML(){
    var f=cur.files,n=f.length,h='';
    if(cur.row)return '<p class="sd-words">'+previewOf(Object.assign({},cur.row,{from_user:''}),false,true)+'</p>';
    if(n)h+='<div class="sd-files"><div class="sd-pics">'+f.slice(0,n>4?3:4).map(picHTML).join('')+(n>4?'<span class="sd-pic noi18n">+'+arDigits(n-3)+'</span>':'')+'</div>'
      +'<div class="sd-about">'+(n===1?'<b class="noi18n" dir="auto">'+esc(f[0].name)+'</b>':'<b>'+howMany(f)+'</b>')
      +'<small>'+sizeWords(f.reduce(function(a,x){return a+x.size},0))+'</small></div></div>';
    if(cur.text)h+='<p class="sd-words noi18n" dir="auto">'+esc(cur.text)+'</p>';
    return h;
  }
  function rowHTML(it){
    var f=it.type==='friend',on=to.indexOf(it.chatId)>=0;
    return '<button type="button" class="sd-row'+(on?' on':'')+'" data-chat="'+esc(it.chatId)+'" aria-pressed="'+on+'" onclick="Shared.pick(this)">'
      +'<span class="av-wrap'+(f?'':' sq')+'"><img src="'+esc(f?getAvatar(it.id):groupAvatar(it.g))+'" alt=""'+(f?fallbackAvatarAttr(it.name,it.id,false):'')+'></span>'
      +'<span class="sd-who"><b class="noi18n"'+dirAttr(it.name)+'>'+esc(it.name)+'</b>'+(f?'':'<small>'+arDigits((it.g.members||[]).length)+' أشخاص في المجموعة</small>')+'</span>'
      +'<span class="sd-tick">'+ic('check','svg-ic-sm')+'</span></button>';
  }
  function draw(){
    if(!cur)return;
    var q=$('sdFind').value.trim().toLowerCase(),all=chats();
    $('sdFind').classList.toggle('hidden',all.length<8);
    $('sdList').innerHTML=all.filter(function(it){return !q||String(it.name).toLowerCase().indexOf(q)>=0}).map(rowHTML).join('')||'<div class="list-note">لم نعثر على أحد بهذا الاسم.</div>';
    button();
  }
  function pick(row){
    var id=row.getAttribute('data-chat'),i=to.indexOf(id);
    if(i<0)to.push(id);else to.splice(i,1);
    row.classList.toggle('on',i<0);row.setAttribute('aria-pressed',i<0);
    button();
  }
  function chosen(){return chats().filter(function(it){return to.indexOf(it.chatId)>=0})}
  // Every name is on the button, so a wrong one is seen before it goes.
  function button(){
    var l=chosen();
    $('sdSend').disabled=!l.length;
    $('sdSendTxt').textContent=l.length?'إرسال إلى '+l.map(function(it){return it.name}).join(UI_LANG==='ar'?'، ':', '):'اختر من تُرسل إليه';
  }

  /* ---------- sending ---------- */
  async function send(){
    var s=cur,l=chosen(),ok=true,stop=null,i,k,id;
    if(!s||!l.length)return;
    hideModal('sharedModal');
    if(s.row){
      if(!l.every(function(it){return s.give(s.row,it.chatId)}))return;
      toast(isOffline()?'لا يوجد إنترنت. سنرسل رسالتك عندما يعود.':l.length>1||l[0].chatId===activeChat?'أُعيد التوجيه ✓':'أُعيد التوجيه إلى '+l[0].name+' ✓');
      return;
    }
    // To one person or group: their chat opens, and there it is seen going. Not over a call, a game or another window that is open.
    if(l.length===1&&!i18nBusy()&&!uiLayers.some(function(x){return x!=='chat'})){if(l[0].type==='friend')openChat(l[0].id);else openGroup(l[0].id)}
    else if(isOffline())toast('لا يوجد إنترنت. سنرسل رسالتك عندما يعود.');
    else stop=toast('جاري الإرسال…','',{icon:'send',ms:600000});
    for(i=0;i<l.length;i++){
      id=l[i].chatId;
      for(k=0;k<s.files.length;k++)ok=await sendOneFile(s.files[k],id,null,false)&&ok;
      if(s.text)ok=await sendTextMessage(s.text,id,null,null,false)&&ok;
    }
    if(stop){stop();if(ok)toast('أُرسلت ✓','ok')}
  }
  return {look:look,here:here,pass:pass,draw:draw,pick:pick,send:send,asking:function(){return !!cur}};
})();
