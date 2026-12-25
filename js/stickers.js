/* =========================================================
   ملصقاتي: ملصقات يصنعها كل شخص من صوره، ثابتة أو متحركة
   - الملصق الثابت يُرسم هنا على لوح 512×512: قص وتكبير وتدوير، شكل، حدّ أبيض، كلام، وحركة خفيفة إن أراد.
   - الملصق المتحرك (WebP أو GIF أو APNG) يبقى كما رُفع: إعادة رسمه في المتصفح تُسقط حركته. نتحقق فقط من نوعه وحجمه ومدته.
   - يُرسل في المحادثة رسالة صورة (msg_type 'image') كلامها علامة الملصق، فيُشفَّر ويُرفع كأي صورة (sendOneFile).
   - «ملصقاتي» محفوظة في هذا الجهاز (IndexedDB). الحزمة تُنشر على الخادم برابط (?sp=رمز) لمن يختار ذلك، وهي غير مشفرة.
   الحدود كلها في L، والحدود التي يفرضها الخادم في supabase/migrations/20261225140000_sticker_packs.sql (sticker_limit).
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
    library:120,          // ملصقات في هذا الجهاز
    perPack:30,packs:10   // يطابق sticker_limit في الخادم
  };
  var MOTIONS=[['','بلا حركة'],['bounce','قفز'],['pulse','نبض'],['shake','اهتزاز'],['spin','دوران'],['float','طفو'],['wiggle','تمايل']];
  var MARK='✨ ملصق␟stkp',RE=/^[^␟]{0,40}␟stkp(?:␟([a-z]{3,10}))?$/;
  var BUCKET='sticker-packs',CODE=/^[0-9a-f]{16}$/;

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
  var editing=false,packCheck={};
  async function open(panel){
    // the same box again: a tap inside it must not seem to have been outside the panel (chat.js hides the panel then)
    var box=panel.querySelector('[data-addon="mine"]');
    if(!box){box=document.createElement('div');box.className='stk-panel';box.dataset.addon='mine';box.innerHTML='<div class="stk-acts"></div><div class="stk-list"></div>';panel.appendChild(box)}
    var acts='<div class="stk-acts"><button type="button" class="m-btn sm tonal" onclick="Stickers.make()">'+ic('plus','svg-ic-sm')+'<span>ملصق جديد</span></button>'
      +'<button type="button" class="m-btn sm ghost" onclick="Stickers.packs()">'+ic('share','svg-ic-sm')+'<span>حزمي</span></button>'
      +'<button type="button" class="m-btn sm ghost stk-edit-btn" onclick="Stickers.edit()">'+ic(editing?'check':'edit','svg-ic-sm')+'<span>'+(editing?'تم':'تعديل')+'</span></button></div>';
    var l=[];try{l=await mine()}catch(e){}
    var h='';
    h+=l.length?'<div class="stk-grid">'+l.map(function(r){
      return '<button type="button" class="stk-it'+(editing?' del':'')+'" onclick="Stickers.pick(\'m\','+jsq(r.id)+')" aria-label="'+(editing?'حذف الملصق':'إرسال الملصق')+'"><img src="'+esc(urlOf(r))+'" class="'+mcls(r.motion).trim()+'" alt="" loading="lazy">'+(editing?'<span class="stk-x">'+ic('close','svg-ic-xs')+'</span>':'')+'</button>'}).join('')+'</div>'
      :'<p class="stk-empty">لا ملصقات بعد. اضغط «ملصق جديد» واختر صورة، أو صورة متحركة GIF أو WebP.</p>';
    added().forEach(function(p){
      h+='<div class="stk-sec"><span class="noi18n"'+dirAttr(p.name)+'>'+esc(p.name)+'</span><button type="button" class="dots-btn" onclick="Stickers.packMenu('+jsq(p.code)+')" aria-label="خيارات الحزمة">'+ic('more','svg-ic-xs')+'</button></div>'
        +'<div class="stk-grid">'+p.items.map(function(it,i){
          return '<button type="button" class="stk-it" onclick="Stickers.pick(\'p\','+jsq(p.code)+','+i+')" aria-label="إرسال الملصق"><img src="'+esc(packUrl(p.code,it.f))+'" class="'+mcls(it.m).trim()+'" alt="" loading="lazy"></button>'}).join('')+'</div>';
      checkPack(p);
    });
    box.innerHTML=acts+'<div class="stk-list">'+h+'</div>';
  }
  function reopen(){var p=$('emojiPanel');if(p&&!p.classList.contains('hidden')&&emojiTab==='mine')open(p)}
  function edit(){editing=!editing;reopen()}
  async function pick(where,id,i){
    if(where==='m'){
      var l=await mine(),r=l.find(function(x){return x.id===id});if(!r)return;
      if(editing){
        if(await uiConfirm('حذف الملصق؟','يُحذف من ملصقاتي في هذا الجهاز. ما أرسلته منه يبقى في المحادثات.','احذف',true)){await drop(id);reopen()}
        return;
      }
      hideEmoji();send(r.blob,r.motion);return;
    }
    var p=added().find(function(x){return x.code===id}),it=p&&p.items[i];if(!it)return;
    hideEmoji();
    try{var res=await fetch(packUrl(p.code,it.f));if(!res.ok)throw 0;send(await res.blob(),it.m)}
    catch(e){toast('تعذّر إرسال الملصق. تأكد من الإنترنت وحاول مرة أخرى.','err')}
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

  /* ---------- الحزم: تُنشر برابط ---------- */
  function packUrl(code,f){return db.storage.from(BUCKET).getPublicUrl(code+'/'+f).data.publicUrl}
  function linkOf(code){return location.origin+location.pathname+'?sp='+code}
  function addedKey(){return 'ourchat_stkpacks_'+(me?me.user:'')}
  function added(){try{var l=JSON.parse(lsGet(addedKey())||'[]');return Array.isArray(l)?l.filter(function(p){return p&&CODE.test(p.code)&&Array.isArray(p.items)}):[]}catch(e){return []}}
  function setAdded(l){lsSet(addedKey(),JSON.stringify(l))}
  function addPack(p){var l=added().filter(function(x){return x.code!==p.code});l.unshift({code:p.code,name:String(p.name||'').slice(0,40),items:(p.items||[]).slice(0,L.perPack),at:Date.now()});setAdded(l)}
  function unPack(code){setAdded(added().filter(function(x){return x.code!==code}))}
  // حزمة أُضيفت قبل ست ساعات أو أكثر: هل ما زالت كما هي؟
  function checkPack(p){
    if(packCheck[p.code]||Date.now()-(p.at||0)<6*3600e3||isOffline())return;packCheck[p.code]=1;
    db.rpc('sticker_pack_get',{p_code:p.code}).then(function(r){
      if(r.error)return;
      if(!r.data||(r.data.hidden&&!r.data.mine)){unPack(p.code);toast('أُزيلت حزمة ملصقات لم تعد متاحة','');reopen();return}
      addPack(r.data);
    },function(){});
  }
  function rpcErr(e){
    var m=String(e&&e.message||'');
    if(/too_many_packs/.test(m))return 'وصلت إلى الحد: '+arDigits(String(L.packs))+' حزم لكل شخص. احذف حزمة لتنشئ أخرى.';
    if(/bad_name/.test(m))return 'اكتب اسمًا للحزمة، حتى ٤٠ حرفًا.';
    return 'تعذّر حفظ الحزمة. تأكد من الإنترنت وحاول مرة أخرى.';
  }
  async function packs(){
    hideEmoji();
    if(isOffline()){toast('لا يوجد إنترنت','');return}
    var r;try{r=await db.rpc('sticker_pack_mine')}catch(e){r={error:e}}
    if(r.error){toast('تعذّر فتح حزمك. تأكد من الإنترنت وحاول مرة أخرى.','err');return}
    var l=r.data||[];
    var h='<p class="stk-note">الحزمة تُنشر برابط: كل من يفتح الرابط يرى ملصقاتها ويستطيع إضافتها. لا تضع فيها صورًا خاصة.</p>'
      +(l.length?'<div class="stk-packs">'+l.map(function(p){
        return '<div class="stk-prow"><b class="noi18n"'+dirAttr(p.name)+'>'+esc(p.name)+'</b><small>'+arDigits(String((p.items||[]).length))+' ملصق'+(p.hidden?' · مخفية بسبب البلاغات':'')+'</small>'
          +'<span class="stk-pbtns"><button type="button" class="m-btn sm tonal" onclick="Stickers.share('+jsq(p.code)+')">'+ic('link','svg-ic-sm')+'<span>الرابط</span></button>'
          +'<button type="button" class="m-btn sm ghost" onclick="Stickers.packEdit('+jsq(p.code)+')">'+ic('edit','svg-ic-sm')+'<span>تعديل</span></button>'
          +'<button type="button" class="m-btn sm ghost danger" onclick="Stickers.packDel('+jsq(p.code)+')" aria-label="حذف الحزمة">'+ic('trash','svg-ic-sm')+'</button></span></div>'}).join('')+'</div>'
        :'<p class="stk-empty">ليست لديك حزم بعد.</p>');
    mineCache=l;
    var ok=await uiDialog({title:'حزمي',html:h,okText:l.length>=L.packs?'تمام':'حزمة جديدة',cancelText:l.length>=L.packs?false:'إغلاق',icon:'share'});
    if(ok&&l.length<L.packs)packEdit('');
  }
  var mineCache=[],pe=null;
  async function packEdit(code){
    if(typeof hideModal==='function')hideModal('dialogModal');
    var p=code?mineCache.find(function(x){return x.code===code}):null,lib=[];
    try{lib=await mine()}catch(e){}
    if(!code&&!lib.length){uiAlert('اصنع ملصقات أولًا','الحزمة تُجمع من ملصقاتي. اصنع ملصقًا واحدًا على الأقل.','sparkle');return}
    pe={code:code,keep:(p&&p.items||[]).slice(),add:{}};
    $('stkPackName').value=p?p.name:'';
    $('stkPackTitle').textContent=p?'تعديل الحزمة':'حزمة جديدة';
    $('stkPackNow').innerHTML=pe.keep.map(function(it,i){
      return '<button type="button" class="stk-it on" data-i="'+i+'" onclick="this.classList.toggle(\'on\');Stickers.packCount()" aria-label="إبقاء الملصق أو إزالته"><img src="'+esc(packUrl(code,it.f))+'" alt=""><span class="stk-x">'+ic('check','svg-ic-xs')+'</span></button>'}).join('');
    $('stkPackNowH').classList.toggle('hidden',!pe.keep.length);
    $('stkPackLib').innerHTML=lib.length?lib.map(function(r){
      return '<button type="button" class="stk-it" data-id="'+esc(r.id)+'" onclick="this.classList.toggle(\'on\');Stickers.packCount()" aria-label="اختيار الملصق"><img src="'+esc(urlOf(r))+'" alt=""><span class="stk-x">'+ic('check','svg-ic-xs')+'</span></button>'}).join(''):'<p class="stk-empty">لا ملصقات في هذا الجهاز.</p>';
    $('stkPackSay').textContent='';
    packCount();
    showModal('stkPackModal');
  }
  function packCount(){
    var n=document.querySelectorAll('#stkPackModal .stk-it.on').length,over=n>L.perPack;
    $('stkPackSay').textContent=arDigits(n+' / '+L.perPack)+(over?' · أزل بعضها':'');
    $('stkPackSay').classList.toggle('bad',over);
    $('stkPackSave').disabled=!n||over;
  }
  async function packSave(){
    if(!pe||pe.busy)return;
    var name=$('stkPackName').value.trim(),say=$('stkPackSay'),btn=$('stkPackSave');
    if(!name||name.length>40){say.textContent='اكتب اسمًا للحزمة، حتى ٤٠ حرفًا.';say.classList.add('bad');return}
    var keepIdx=[].map.call(document.querySelectorAll('#stkPackNow .stk-it.on'),function(b){return Number(b.dataset.i)});
    var ids=[].map.call(document.querySelectorAll('#stkPackLib .stk-it.on'),function(b){return b.dataset.id});
    pe.busy=true;btn.disabled=true;say.classList.remove('bad');say.textContent='جارٍ الرفع…';
    try{
      var code=pe.code;
      if(!code){var r=await db.rpc('sticker_pack_new',{p_name:name});if(r.error)throw r.error;code=pe.code=r.data}
      var items=pe.keep.filter(function(_,i){return keepIdx.indexOf(i)>=0}),gone=pe.keep.filter(function(_,i){return keepIdx.indexOf(i)<0});
      var lib=await mine();
      for(var i=0;i<ids.length;i++){
        var rec=lib.find(function(x){return x.id===ids[i]});if(!rec)continue;
        var f=rid()+'.'+extOf(rec.type);
        say.textContent='جارٍ الرفع… '+arDigits(String(i+1))+' من '+arDigits(String(ids.length));
        var up=await db.storage.from(BUCKET).upload(code+'/'+f,rec.blob,{contentType:rec.type,cacheControl:'31536000',upsert:false});
        if(up.error)throw up.error;
        items.push({f:f,a:rec.anim,m:rec.motion||''});
      }
      var sv=await db.rpc('sticker_pack_save',{p_code:code,p_name:name,p_items:items});if(sv.error)throw sv.error;
      if(gone.length)db.storage.from(BUCKET).remove(gone.map(function(it){return code+'/'+it.f})).catch(function(){});
      addPack({code:code,name:name,items:sv.data||items});
      pe=null;hideModal('stkPackModal');
      share(code,true);
    }catch(e){say.textContent=rpcErr(e);say.classList.add('bad')}
    finally{if(pe){pe.busy=false;btn.disabled=false}}
  }
  async function packDel(code){
    if(typeof hideModal==='function')hideModal('dialogModal');
    if(!await uiConfirm('حذف الحزمة؟','يتوقف رابطها، وتختفي عند من أضافها. ما أُرسل منها في المحادثات يبقى.','احذف',true))return;
    var p=mineCache.find(function(x){return x.code===code});
    var r;try{r=await db.rpc('sticker_pack_delete',{p_code:code})}catch(e){r={error:e}}
    if(r.error){toast('تعذّر حذف الحزمة. تأكد من الإنترنت وحاول مرة أخرى.','err');return}
    if(p&&p.items&&p.items.length)db.storage.from(BUCKET).remove(p.items.map(function(it){return code+'/'+it.f})).catch(function(){});
    unPack(code);toast('حُذفت الحزمة','');
  }
  function share(code,fresh){
    if(typeof hideModal==='function')hideModal('dialogModal');
    var link=linkOf(code);
    var h='<p class="stk-note">'+(fresh?'حُفظت الحزمة. ':'')+'كل من يفتح هذا الرابط يرى ملصقاتها ويستطيع إضافتها.</p>'
      +'<input class="stk-link noi18n" dir="ltr" readonly value="'+esc(link)+'" onclick="this.select()">'
      +'<div class="stk-sharebtns"><button type="button" class="m-btn tonal" onclick="Stickers.copy('+jsq(link)+')">'+ic('copy','svg-ic-sm')+'<span>نسخ الرابط</span></button>'
      +(navigator.share?'<button type="button" class="m-btn ghost" onclick="Stickers.shareOut('+jsq(link)+')">'+ic('share','svg-ic-sm')+'<span>مشاركة</span></button>':'')+'</div>';
    uiDialog({title:'رابط الحزمة',html:h,okText:activeChat?'أرسله في المحادثة':'تمام',cancelText:activeChat?'إغلاق':false,icon:'link'}).then(function(ok){
      if(ok&&activeChat)sendTextMessage(link,activeChat);
    });
  }
  function copy(t){try{navigator.clipboard.writeText(t).then(function(){toast('نُسخ الرابط ✓','ok')},function(){toast('انسخ الرابط من المربع','')})}catch(e){toast('انسخ الرابط من المربع','')}}
  function shareOut(t){try{navigator.share({url:t}).catch(function(){})}catch(e){}}
  // من فتح رابط حزمة: يراها، ثم يضيفها أو يبلّغ عنها
  async function openLink(code){
    code=String(code||'').toLowerCase();
    if(!CODE.test(code)){toast('رابط الحزمة غير صحيح','err');return}
    if(!me||isGuestMode){toast('سجّل دخولك أولًا لإضافة الحزمة','');return}
    var r;try{r=await db.rpc('sticker_pack_get',{p_code:code})}catch(e){r={error:e}}
    if(r.error){toast('تعذّر فتح الحزمة. تأكد من الإنترنت وحاول مرة أخرى.','err');return}
    var p=r.data;
    if(!p||(p.hidden&&!p.mine)){uiAlert('الحزمة غير متاحة','حذفها صاحبها، أو أُخفيت بعد بلاغات.','sparkle');return}
    var have=added().some(function(x){return x.code===code});
    var h='<div class="stk-grid stk-preview">'+(p.items||[]).map(function(it){return '<span class="stk-it"><img src="'+esc(packUrl(code,it.f))+'" class="'+mcls(it.m).trim()+'" alt="" loading="lazy"></span>'}).join('')+'</div>'
      +'<p class="stk-note">'+arDigits(String((p.items||[]).length))+' ملصق. تجدها في لوحة الوجوه، تبويب «ملصقاتي».</p>';
    var ans=await named(uiDialog({title:p.name,html:h,okText:have?'تمام':'أضف الحزمة',cancelText:have?false:'إغلاق',altText:p.mine?'':'إبلاغ',icon:'sparkle'}));
    if(ans==='alt'){report(code);return}
    if(ans===true&&!have){addPack(p);toast('أُضيفت الحزمة ✓','ok')}
  }
  // عنوان النافذة اسمٌ كتبه صاحب الحزمة: لا يُترجم
  function named(p){var t=$('dlgTitle');if(t){t.classList.add('noi18n');t.setAttribute('dir',wordsDir(t.textContent)||'auto')}
    return p.finally(function(){if(t){t.classList.remove('noi18n');t.removeAttribute('dir')}})}
  function fromLink(href){
    try{var u=new URL(href,location.href),c=u.searchParams.get('sp');
      if(!c||u.origin!==location.origin||u.pathname!==location.pathname)return false;
      openLink(c);return true}catch(e){return false}
  }
  async function packMenu(code){
    hideEmoji();
    var p=added().find(function(x){return x.code===code});if(!p)return;
    var ans=await named(uiDialog({title:p.name,html:'<p class="stk-note">'+arDigits(String(p.items.length))+' ملصق</p><button type="button" class="m-btn ghost sm stk-rep" onclick="Stickers.report('+jsq(code)+')">إبلاغ عن الحزمة</button>',okText:'مشاركة الرابط',altText:'إزالة الحزمة',cancelText:'إغلاق',icon:'sparkle'}));
    if(ans==='alt'){unPack(code);toast('أُزيلت الحزمة من ملصقاتي','')}
    else if(ans===true)share(code);
  }
  var REASONS=[['rude','كلام أو صور غير لائقة'],['scary','عنف أو تخويف'],['copyright','صور ليست لصاحب الحزمة'],['other','سبب آخر']];
  async function report(code){
    if(typeof hideModal==='function')hideModal('dialogModal');
    var h='<p class="stk-note">لا يعرف صاحب الحزمة من أبلغ. إذا أبلغ عنها '+arDigits('3')+' أشخاص تختفي عن الجميع.</p><div class="stk-reasons">'
      +REASONS.map(function(r,i){return '<label><input type="radio" name="stkWhy" value="'+r[0]+'"'+(i?'':' checked')+'> <span>'+r[1]+'</span></label>'}).join('')+'</div>';
    if(!await uiDialog({title:'إبلاغ عن الحزمة',html:h,okText:'أرسل البلاغ',cancelText:'رجوع',danger:true,icon:'shield'}))return;
    var why=(document.querySelector('input[name="stkWhy"]:checked')||{}).value||'other';
    var r;try{r=await db.rpc('sticker_pack_report',{p_code:code,p_reason:why})}catch(e){r={error:e}}
    if(r.error){toast('تعذّر إرسال البلاغ. تأكد من الإنترنت وحاول مرة أخرى.','err');return}
    if(r.data==='own'){toast('هذه حزمتك','');return}
    if(await uiConfirm('وصل بلاغك، شكرًا لك','هل تريد إزالة الحزمة من ملصقاتي أيضًا؟','أزلها',false,'shield')){unPack(code);reopen()}
  }

  function boot(){if($('stkCv'))setupDrag()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();

  return {L:L,MOTIONS:MOTIONS,parse:parse,textOf:textOf,sniff:sniff,html:html,tap:tap,ctxSave:ctxSave,ctxMake:ctxMake,forward:forward,
    open:open,edit:edit,pick:pick,make:make,close:close,file:file,set:set,save:save,
    packs:packs,packEdit:packEdit,packCount:packCount,packSave:packSave,packDel:packDel,packMenu:packMenu,share:share,copy:copy,shareOut:shareOut,
    openLink:openLink,fromLink:fromLink,report:report};
})();
