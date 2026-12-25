/* =========================================================
   ملصقاتي: ملصقات يصنعها كل شخص من صوره، ثابتة أو متحركة
   - الملصق الثابت يُرسم هنا على لوح 512×512: قص وتكبير وتدوير، شكل، حدّ أبيض، كلام، وحركة خفيفة إن أراد.
   - الملصق المتحرك (WebP أو GIF أو APNG) يبقى كما رُفع: إعادة رسمه في المتصفح تُسقط حركته. نتحقق فقط من نوعه وحجمه ومدته.
   - يُرسل في المحادثة رسالة صورة (msg_type 'image') كلامها علامة الملصق، فيُشفَّر ويُرفع كأي صورة (sendOneFile).
   - «ملصقاتي» محفوظة في هذا الجهاز (IndexedDB)، ولا شيء منها في قاعدة البيانات.
   الحدود كلها في L.
   لإزالتها: احذف هذا الملف وسطره في index.html، ونافذة stkModal في index.html، وقسم «ملصقاتي» في css/app.css.
   ما في chat.js وapp.js يسأل window.Stickers أولًا، وما أُرسل يبقى صورًا عادية.
   ========================================================= */
var Stickers=(function(){
  var L={
    animBytes:500*1024,   // ملصق متحرك: أقصى حجم للملف
    animSide:1024,        // وأقصى طول لضلعه بالبكسل
    animSecs:10,          // وأقصى مدة لدورة حركته
    animFrames:300,       // وأقصى عدد للقطات
    inBytes:25*1024*1024, // أي صورة تُختار لملصق ثابت
    side:512,pad:16,ring:8, // الملصق الثابت: 512×512، هامش 16، حدّ أبيض 8
    stillBytes:300*1024,  // الملصق الثابت بعد الحفظ
    library:120           // ملصقات في هذا الجهاز
  };
  var MOTIONS=[['','بلا حركة'],['bounce','قفز'],['pulse','نبض'],['shake','اهتزاز'],['spin','دوران'],['float','طفو'],['wiggle','تمايل']];
  var MARK='✨ ملصق␟stkp',RE=/^[^␟]{0,40}␟stkp(?:␟([a-z]{3,10}))?$/;

  /* ---------- علامة الملصق في كلام الرسالة ---------- */
  function okMotion(m){return MOTIONS.some(function(x){return x[0]===m})?m:''}
  function parse(text){var m=RE.exec(String(text==null?'':text));return m?{motion:okMotion(m[1]||'')}:null}
  function textOf(motion){motion=okMotion(motion);return MARK+(motion?'␟'+motion:'')}
  function mcls(m){m=okMotion(m);return m?' stk-m-'+m:''}

  /* ---------- ما في الملف: نوعه، وهل يتحرك، وكم يدوم ---------- */
  function str(b,o,n){var s='';for(var i=0;i<n&&o+i<b.length;i++)s+=String.fromCharCode(b[o+i]);return s}
  function be32(b,o){return b[o]*16777216+(b[o+1]<<16)+(b[o+2]<<8)+b[o+3]}
  function le16(b,o){return b[o]|(b[o+1]<<8)}
  function le24(b,o){return b[o]|(b[o+1]<<8)|(b[o+2]<<16)}
  function le32(b,o){return (b[o]|(b[o+1]<<8)|(b[o+2]<<16))+b[o+3]*16777216}
  function sniff(buf){
    var b=new Uint8Array(buf),n=b.length,o,w=0,h=0,frames=0,ms=0,anim=false;
    if(n<16)return null;
    if(b[0]===0x89&&str(b,1,3)==='PNG'){
      o=8;
      while(o+12<=n){
        var len=be32(b,o),ty=str(b,o+4,4),d=o+8;if(d+len>n)break;
        if(ty==='IHDR'){w=be32(b,d);h=be32(b,d+4)}
        else if(ty==='acTL')anim=true;
        else if(ty==='fcTL'&&len>=26){frames++;var num=(b[d+20]<<8)|b[d+21],den=((b[d+22]<<8)|b[d+23])||100;ms+=num*1000/den}
        else if(ty==='IEND')break;
        o=d+len+4;
      }
      return {kind:anim?'apng':'png',type:'image/png',anim:anim&&frames>1,w:w,h:h,frames:anim?frames:1,ms:Math.round(ms)};
    }
    if(str(b,0,4)==='GIF8'){
      w=le16(b,6);h=le16(b,8);var fl=b[10],delay=0;o=13;
      if(fl&0x80)o+=3*(1<<((fl&7)+1));
      while(o<n){
        var c=b[o];
        if(c===0x21){var lab=b[o+1];o+=2;if(lab===0xF9&&b[o]>=4)delay=le16(b,o+2);while(o<n&&b[o]!==0)o+=b[o]+1;o++}
        else if(c===0x2C){frames++;ms+=(delay<2?10:delay)*10;delay=0;var lf=b[o+9];o+=10;if(lf&0x80)o+=3*(1<<((lf&7)+1));o++;while(o<n&&b[o]!==0)o+=b[o]+1;o++}
        else break;
      }
      return {kind:'gif',type:'image/gif',anim:frames>1,w:w,h:h,frames:frames,ms:ms};
    }
    if(str(b,0,4)==='RIFF'&&str(b,8,4)==='WEBP'){
      o=12;
      while(o+8<=n){
        var t2=str(b,o,4),l2=le32(b,o+4),d2=o+8;
        if(t2==='VP8X'){anim=!!(b[d2]&2);w=le24(b,d2+4)+1;h=le24(b,d2+7)+1}
        else if(t2==='ANMF'){frames++;ms+=le24(b,d2+12)}
        o=d2+l2+(l2&1);
      }
      return {kind:'webp',type:'image/webp',anim:anim&&frames>1,w:w,h:h,frames:anim?frames:1,ms:ms};
    }
    if(b[0]===0xFF&&b[1]===0xD8)return {kind:'jpeg',type:'image/jpeg',anim:false};
    return {kind:'other',type:'',anim:false};
  }
  function loadImg(blob){
    return new Promise(function(ok,no){
      var u=URL.createObjectURL(blob),im=new Image(),t=setTimeout(function(){no(new Error('slow'))},15000);
      im.onload=function(){clearTimeout(t);ok(im)};im.onerror=function(){clearTimeout(t);URL.revokeObjectURL(u);no(new Error('bad'))};
      im.decoding='async';im.src=u;
    });
  }
  function kb(n){return arDigits(String(Math.max(1,Math.round(n/1024))))}
  function secs(ms){return arDigits(String(Math.round(ms/100)/10))}

  /* ---------- «ملصقاتي» في هذا الجهاز ---------- */
  var dbp=null,urls={};
  function idb(){
    if(dbp)return dbp;
    dbp=new Promise(function(ok,no){
      var r;try{r=indexedDB.open('ourchat-stickers',1)}catch(e){no(e);return}
      r.onupgradeneeded=function(){r.result.createObjectStore('mine',{keyPath:'id'}).createIndex('user','user')};
      r.onsuccess=function(){ok(r.result)};r.onerror=function(){no(r.error)};
    });
    dbp.catch(function(){dbp=null});
    return dbp;
  }
  function store(mode,fn){
    return idb().then(function(d){return new Promise(function(ok,no){
      var t=d.transaction('mine',mode),q=fn(t.objectStore('mine'));
      t.oncomplete=function(){ok(q&&q.result)};t.onerror=t.onabort=function(){no(t.error)};
    })});
  }
  function mine(){
    if(!me)return Promise.resolve([]);
    return store('readonly',function(s){return s.index('user').getAll(me.user)}).then(function(l){return (l||[]).sort(function(a,b){return b.at-a.at})});
  }
  function urlOf(rec){return urls[rec.id]||(urls[rec.id]=URL.createObjectURL(rec.blob))}
  function rid(){var a=new Uint8Array(10);crypto.getRandomValues(a);return Array.prototype.map.call(a,function(x){return ('0'+x.toString(16)).slice(-2)}).join('')}
  async function keep(blob,info,motion){
    if(!me)return null;
    var l=await mine();
    if(l.length>=L.library){uiAlert('امتلأت ملصقاتي','يتسع هذا الجهاز لـ'+arDigits(String(L.library))+' ملصقًا. احذف بعضها من «تعديل» ثم حاول مرة أخرى.','sparkle');return null}
    var rec={id:rid(),user:me.user,blob:blob,type:blob.type||info.type,anim:!!info.anim,motion:info.anim?'':okMotion(motion),at:Date.now()};
    await store('readwrite',function(s){return s.put(rec)});
    return rec;
  }
  function drop(id){
    if(urls[id]){URL.revokeObjectURL(urls[id]);delete urls[id]}
    return store('readwrite',function(s){return s.delete(id)});
  }

  /* ---------- إرسال ملصق ---------- */
  function extOf(type){return type==='image/gif'?'gif':(type==='image/png'?'png':'webp')}
  function send(blob,motion,chatId){
    chatId=chatId||activeChat;if(!chatId||!blob)return;
    var f=new File([blob],'sticker.'+extOf(blob.type),{type:blob.type||'image/webp'});
    var rep=chatId===activeChat&&typeof takeReply==='function'?takeReply(chatId):null;
    return sendOneFile(f,chatId,rep,false,textOf(motion));
  }
  // الملف الذي في رسالة: من هذا الجهاز إن فُتح هنا، وإلا من الخادم
  async function rowBlob(row){
    var u=row._mk?await E2E.mediaUrl(row):safeUrl(row.attachment_url).split('#')[0];
    if(!u)throw new Error('no_url');
    var r=await fetch(u);if(!r.ok)throw new Error('http');
    return r.blob();
  }
  function forward(row,chatId){
    var s=parse(row.text);
    rowBlob(row).then(function(b){send(b,s&&s.motion,chatId)},function(){toast('تعذّر إرسال الملصق. تأكد من الإنترنت وحاول مرة أخرى.','err')});
  }

  /* ---------- الملصق في المحادثة ---------- */
  function html(x,url,enc,s){
    var wait=!url&&enc;
    return '<button type="button" class="img-open stk-open" onclick="Stickers.tap(this)" data-src="'+esc(url||'')+'"'+(wait?' data-e2m="'+esc(x.id)+'"':'')+' aria-label="ملصق">'
      +'<img class="stk-img'+mcls(s.motion)+'"'+(url?' src="'+esc(url)+'"':'')+' alt="ملصق" width="160" height="160" decoding="async"></button>';
  }
  function rowOf(el){var w=el&&el.closest('.mwrap');return w&&msgRows[w.dataset.id]}
  function tap(btn){
    var row=rowOf(btn),src=btn.getAttribute('data-src');
    if(!row||!src)return;
    var s=parse(row.text)||{motion:''};
    uiDialog({title:'ملصق',html:'<div class="stk-big"><img class="'+mcls(s.motion).trim()+'" src="'+esc(src)+'" alt=""></div>',okText:'أضف إلى ملصقاتي',cancelText:'إغلاق',icon:'sparkle'}).then(function(ok){if(ok)saveRow(row)});
  }
  async function saveRow(row){
    try{
      var b=await rowBlob(row),info=sniff(await b.arrayBuffer())||{anim:false,type:b.type},s=parse(row.text);
      if(!/^image\/(webp|png|gif)$/.test(info.type||b.type)){toast('لا يمكن حفظ هذا الملف ملصقًا','err');return}
      if(info.type&&b.type!==info.type)b=new Blob([b],{type:info.type});
      if(await keep(b,info,s&&s.motion))toast('أُضيف إلى ملصقاتي ✓','ok');
    }catch(e){toast('تعذّر حفظ الملصق. تأكد من الإنترنت وحاول مرة أخرى.','err')}
  }
  function ctxSave(){$('ctxMenu').classList.add('hidden');var r=ctxMsg&&msgRows[ctxMsg.dataset.id];ctxMsg=null;if(r)saveRow(r)}
  // صورة عادية في المحادثة: يُصنع منها ملصق
  function ctxMake(){
    $('ctxMenu').classList.add('hidden');var r=ctxMsg&&msgRows[ctxMsg.dataset.id];ctxMsg=null;if(!r)return;
    rowBlob(r).then(function(b){make(b)},function(){toast('تعذّر فتح الصورة. تأكد من الإنترنت وحاول مرة أخرى.','err')});
  }

  /* ---------- اللوحة: تبويب «ملصقاتي» بجانب الوجوه ---------- */
  var editing=false;
  async function open(panel){
    // the same box again: a tap inside it must not seem to have been outside the panel (chat.js hides the panel then)
    var box=panel.querySelector('[data-addon="mine"]');
    if(!box){box=document.createElement('div');box.className='stk-panel';box.dataset.addon='mine';box.innerHTML='<div class="stk-acts"></div><div class="stk-list"></div>';panel.appendChild(box)}
    var acts='<div class="stk-acts"><button type="button" class="m-btn sm tonal" onclick="Stickers.make()">'+ic('plus','svg-ic-sm')+'<span>ملصق جديد</span></button>'
      +'<button type="button" class="m-btn sm ghost stk-edit-btn" onclick="Stickers.edit()">'+ic(editing?'check':'edit','svg-ic-sm')+'<span>'+(editing?'تم':'تعديل')+'</span></button></div>';
    var l=[];try{l=await mine()}catch(e){}
    var h='';
    h+=l.length?'<div class="stk-grid">'+l.map(function(r){
      return '<button type="button" class="stk-it'+(editing?' del':'')+'" onclick="Stickers.pick(\'m\','+jsq(r.id)+')" aria-label="'+(editing?'حذف الملصق':'إرسال الملصق')+'"><img src="'+esc(urlOf(r))+'" class="'+mcls(r.motion).trim()+'" alt="" loading="lazy">'+(editing?'<span class="stk-x">'+ic('close','svg-ic-xs')+'</span>':'')+'</button>'}).join('')+'</div>'
      :'<p class="stk-empty">لا ملصقات بعد. اضغط «ملصق جديد» واختر صورة، أو صورة متحركة GIF أو WebP.</p>';
    box.innerHTML=acts+'<div class="stk-list">'+h+'</div>';
  }
  function reopen(){var p=$('emojiPanel');if(p&&!p.classList.contains('hidden')&&emojiTab==='mine')open(p)}
  function edit(){editing=!editing;reopen()}
  async function pick(where,id){
    var l=await mine(),r=l.find(function(x){return x.id===id});if(!r)return;
    if(editing){
      if(await uiConfirm('حذف الملصق؟','يُحذف من ملصقاتي في هذا الجهاز. ما أرسلته منه يبقى في المحادثات.','احذف',true)){await drop(id);reopen()}
      return;
    }
    hideEmoji();send(r.blob,r.motion);
  }

  /* ---------- صنع ملصق ---------- */
  var st=null;
  function make(blob){
    if(!me||isGuestMode){toast('سجّل دخولك أولًا لصنع ملصق','');return}
    hideEmoji();st=null;
    $('stkPickBox').classList.remove('hidden');$('stkEditBox').classList.add('hidden');
    $('stkSendBtn').classList.toggle('hidden',!activeChat);
    $('stkHint').textContent='الثابت يُحفظ بحجم ٥١٢×٥١٢. المتحرك يبقى كما هو: حتى '+kb(L.animBytes)+' ك.ب، و'+arDigits(String(L.animSecs))+' ثوانٍ، و'+arDigits(String(L.animSide))+' بكسل.';
    showModal('stkModal');
    if(blob)take(blob);
  }
  function close(){hideModal('stkModal');if(st&&st.url)URL.revokeObjectURL(st.url);st=null}
  function file(input){var f=input.files&&input.files[0];input.value='';if(f)take(f)}
  async function take(blob){
    var info;
    try{info=sniff(await blob.slice(0,Math.min(blob.size,4*1024*1024)).arrayBuffer())}catch(e){info=null}
    if(!info){toast('هذا ليس ملف صورة','err');return}
    if(info.anim){
      // كل الملف مطلوب لعدّ اللقطات والمدة، والحد صغير أصلًا
      if(blob.size>L.animBytes){uiAlert('الملصق المتحرك كبير','حجمه '+kb(blob.size)+' ك.ب، والحد '+kb(L.animBytes)+' ك.ب. صغّره في برنامج آخر ثم حاول مرة أخرى.','sparkle');return}
      info=sniff(await blob.arrayBuffer());
      if(info.w>L.animSide||info.h>L.animSide){uiAlert('الملصق المتحرك كبير','أبعاده '+arDigits(info.w+'×'+info.h)+'، والحد '+arDigits(String(L.animSide))+' بكسل.','sparkle');return}
      if(info.ms>L.animSecs*1000||info.frames>L.animFrames){uiAlert('الحركة طويلة','مدتها '+secs(info.ms)+' ثانية، والحد '+arDigits(String(L.animSecs))+' ثوانٍ.','sparkle');return}
    }else if(blob.size>L.inBytes){uiAlert('الصورة كبيرة','اختر صورة أصغر من ٢٥ ميجابايت.','image');return}
    var img;
    try{img=await loadImg(blob)}catch(e){uiAlert('لا نستطيع فتح هذه الصورة','جرّب صورة بصيغة PNG أو JPG أو WebP أو GIF.','image');return}
    st={blob:blob,info:info,img:img,url:img.src,rot:0,zoom:1,dx:0,dy:0,shape:info.anim?'':(info.kind==='jpeg'?'round':'none'),ring:true,text:'',tpos:'bottom',tcol:'w',motion:''};
    $('stkPickBox').classList.add('hidden');$('stkEditBox').classList.remove('hidden');
    $('stkStill').classList.toggle('hidden',info.anim);$('stkMoveRow').classList.toggle('hidden',info.anim);
    $('stkAnim').src=info.anim?st.url:'';
    $('stkInfo').textContent=info.anim?('متحرك: '+secs(info.ms)+' ثانية، '+arDigits(String(info.frames))+' لقطة، '+kb(blob.size)+' ك.ب'):'اسحب الصورة لتحريكها، واستخدم الشريط لتكبيرها.';
    $('stkZoom').value='1';$('stkText').value='';
    segs();
    if(!info.anim)draw($('stkCv'));
  }
  // الأزرار المختارة في كل صف
  function segs(){
    if(!st)return;
    document.querySelectorAll('#stkModal [data-k]').forEach(function(b){var on=String(st[b.dataset.k])===b.dataset.v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
    $('stkCv').className='stk-cv'+(st.info.anim?' hidden':mcls(st.motion));
    $('stkAnim').className='stk-cv'+(st.info.anim?'':' hidden');
  }
  function set(k,v){
    if(!st)return;
    if(k==='ring')v=v==='true';
    if(k==='rot'){st.rot=(st.rot+90)%360}else st[k]=v;
    if(k==='zoom')st.zoom=Math.max(.3,Math.min(4,Number(v)||1));
    if(k==='text')st.text=String(v).slice(0,30);
    segs();if(!st.info.anim)draw($('stkCv'));
  }
  function shapePath(x,s,P){
    var box=L.side-2*P;x.beginPath();
    if(s==='circle')x.arc(L.side/2,L.side/2,box/2,0,Math.PI*2);
    else{var r=s==='round'?box*.18:0,a=P,b=P+box;x.moveTo(a+r,a);x.arcTo(b,a,b,b,r);x.arcTo(b,b,a,b,r);x.arcTo(a,b,a,a,r);x.arcTo(a,a,b,a,r);x.closePath()}
  }
  function draw(cv){
    if(!st||!cv)return;
    var S=L.side,P=L.pad+(st.ring?L.ring:0),box=S-2*P,c=cv.getContext('2d');
    var a=document.createElement('canvas');a.width=a.height=S;var x=a.getContext('2d');
    x.save();shapePath(x,st.shape,P);x.clip();
    var im=st.img,iw=im.naturalWidth,ih=im.naturalHeight,turned=st.rot%180!==0,bw=turned?ih:iw,bh=turned?iw:ih;
    var base=st.shape==='none'?Math.min(box/bw,box/bh):Math.max(box/bw,box/bh),sc=base*st.zoom;
    x.translate(S/2+st.dx,S/2+st.dy);x.rotate(st.rot*Math.PI/180);x.drawImage(im,-iw*sc/2,-ih*sc/2,iw*sc,ih*sc);
    x.restore();
    if(st.text){
      var fs=72;x.textAlign='center';x.lineJoin='round';x.direction='rtl';
      do{x.font='800 '+fs+'px system-ui,"Segoe UI",Tahoma,sans-serif';fs-=4}while(fs>28&&x.measureText(st.text).width>box-24);
      var y=st.tpos==='top'?P+fs+18:S-P-24,dark=st.tcol==='k',yel=st.tcol==='y';
      x.lineWidth=12;x.strokeStyle=dark?'#fff':'#111';x.strokeText(st.text,S/2,y);
      x.fillStyle=dark?'#111':(yel?'#ffd400':'#fff');x.fillText(st.text,S/2,y);
    }
    c.clearRect(0,0,S,S);
    if(st.ring){
      // الحد الأبيض: الصورة نفسها مكررة حولها ثم تُلوَّن بالأبيض
      var o=document.createElement('canvas');o.width=o.height=S;var y2=o.getContext('2d');
      for(var i=0;i<16;i++){var an=i*Math.PI/8;y2.drawImage(a,Math.cos(an)*L.ring,Math.sin(an)*L.ring)}
      y2.globalCompositeOperation='source-in';y2.fillStyle='#fff';y2.fillRect(0,0,S,S);
      c.drawImage(o,0,0);
    }
    c.drawImage(a,0,0);
  }
  // سحب الصورة بإصبع، وتكبيرها بإصبعين
  function setupDrag(){
    var cv=$('stkCv'),pts={},last=null,dist=0;
    function k(){return L.side/(cv.getBoundingClientRect().width||L.side)}
    cv.addEventListener('pointerdown',function(e){if(!st)return;cv.setPointerCapture(e.pointerId);pts[e.pointerId]=[e.clientX,e.clientY];last=null;dist=0});
    cv.addEventListener('pointermove',function(e){
      if(!st||!pts[e.pointerId])return;
      var prev=pts[e.pointerId];pts[e.pointerId]=[e.clientX,e.clientY];
      var ids=Object.keys(pts);
      if(ids.length>=2){
        var a=pts[ids[0]],b=pts[ids[1]],d=Math.hypot(a[0]-b[0],a[1]-b[1]);
        if(dist)set('zoom',st.zoom*d/dist);dist=d;$('stkZoom').value=String(st.zoom);return;
      }
      st.dx+=(e.clientX-prev[0])*k();st.dy+=(e.clientY-prev[1])*k();draw(cv);
    });
    ['pointerup','pointercancel'].forEach(function(t){cv.addEventListener(t,function(e){delete pts[e.pointerId];dist=0})});
  }
  function toBlob(cv,type,q){return new Promise(function(ok){cv.toBlob(ok,type,q)})}
  async function still(){
    var cv=document.createElement('canvas');cv.width=cv.height=L.side;draw(cv);
    var b=await toBlob(cv,'image/webp',.9);
    if(!b||b.type!=='image/webp')b=await toBlob(cv,'image/png');     // آيفون لا يحفظ WebP من المتصفح
    else if(b.size>L.stillBytes)b=await toBlob(cv,'image/webp',.7);
    if(b&&b.size>L.stillBytes){var c2=document.createElement('canvas');c2.width=c2.height=384;c2.getContext('2d').drawImage(cv,0,0,384,384);b=await toBlob(c2,b.type==='image/webp'?'image/webp':'image/png',.8)}
    return b;
  }
  async function save(andSend){
    if(!st||st.busy)return;st.busy=true;
    try{
      var b=st.info.anim?st.blob:await still(),info=st.info.anim?st.info:{anim:false,type:b&&b.type};
      if(!b)throw new Error('no_blob');
      var rec=await keep(b,info,st.motion);if(!rec)return;
      close();
      if(andSend&&activeChat)send(rec.blob,rec.motion);else toast('حُفظ في ملصقاتي ✓','ok');
    }catch(e){toast('تعذّر حفظ الملصق في هذا الجهاز','err')}
    finally{if(st)st.busy=false}
  }

  function boot(){if($('stkCv'))setupDrag()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();

  return {L:L,MOTIONS:MOTIONS,parse:parse,textOf:textOf,sniff:sniff,html:html,tap:tap,ctxSave:ctxSave,ctxMake:ctxMake,forward:forward,
    open:open,edit:edit,pick:pick,make:make,close:close,file:file,set:set,save:save};
})();
