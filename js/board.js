/* ============================================================
   Our chat — سبورة المكالمة (whiteboard / on-call annotation)
   Phase 1, 1:1 calls. Transparent canvas over the call stage.
   Tools: pen (colors), fading pen (5s), eraser, straight line,
   rectangle, circle, clear. Modes: annotate over the shared
   screen/video, or a blank white board. A background image can be
   loaded (teacher picks a photo, writes on it). Strokes + image sync
   to the peer over the existing 1:1 signaling (sendSigTo type:'draw').
   Depends on globals from calls.js: $, activeCallPeerCode, sendSigTo.
   ============================================================ */
(function(){
  var FADE_LIFE=5000, FADE_START=3500; // ms: full until 3.5s, gone by 5s
  var COLORS=['#ff3b30','#0a84ff','#34c759','#ffd60a','#ffffff','#111111'];
  var IMG_MAX=1400, IMG_Q=0.72, CHUNK=40000;

  var wb={
    active:false, isHost:false, mode:'annotate', tool:'pen',
    color:'#ff3b30', size:4, canDraw:true, allowOthers:true,
    strokes:[], live:{}, cur:null, raf:0, seq:0,
    bgImage:null, imgbuf:null, room:false, full:false
  };
  var wrap=null, bg=null, bgcv=null, bgctx=null, cv=null, ctx=null, bar=null;

  function stage(){ if(wb.room){ return (typeof $==='function'?$('grpVideosGrid'):null)||null; } var ov=$('callOverlay'); return ov?ov.querySelector('.meet-stage'):null; }

  function ensureStyle(){
    if($('wbStyle'))return;
    var s=document.createElement('style'); s.id='wbStyle';
    s.textContent=[
      '.grp-videos-grid{position:relative}',
      '.wb-wrap{position:absolute;inset:0;z-index:30;display:none}',
      '.wb-wrap.full{position:fixed;inset:0;z-index:9999;background:#0b141a}',
      '.wb-wrap.on{display:block}',
      '.wb-bg{position:absolute;inset:0;background:#fff;display:none}',
      '.wb-wrap.blank .wb-bg{display:block}',
      '.wb-bgcv{position:absolute;inset:0;width:100%;height:100%}',
      '.wb-cv{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}',
      '.wb-bar{position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:32;display:flex;flex-wrap:wrap;gap:6px;max-width:94%;justify-content:center;padding:7px 9px;border-radius:14px;background:rgba(20,20,22,.82);backdrop-filter:blur(8px)}',
      '.wb-b{width:34px;height:34px;border:0;border-radius:9px;background:rgba(255,255,255,.12);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
      '.wb-b svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
      '.wb-b.on{background:#0a84ff}',
      '.wb-sw{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.5);cursor:pointer;padding:0}',
      '.wb-sw.on{border-color:#fff;box-shadow:0 0 0 2px #0a84ff}',
      '.wb-sep{width:1px;align-self:stretch;background:rgba(255,255,255,.18);margin:2px 2px}'
    ].join('');
    document.head.appendChild(s);
  }

  var SV={
    pen:'<svg viewBox="0 0 24 24"><path d="M4 20l4-1 10-10-3-3L5 16l-1 4z"/></svg>',
    fade:'<svg viewBox="0 0 24 24"><path d="M4 20l4-1 7-7-3-3-7 7-1 4z"/><path d="M14 6l4 4" opacity=".4"/><path d="M17 4l3 3" opacity=".2"/></svg>',
    line:'<svg viewBox="0 0 24 24"><path d="M4 20L20 4"/></svg>',
    rect:'<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="1"/></svg>',
    circle:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',
    eraser:'<svg viewBox="0 0 24 24"><path d="M6 18h12"/><path d="M8 16l-3-3a2 2 0 010-3l6-6a2 2 0 013 0l4 4a2 2 0 010 3l-6 6z"/></svg>',
    clear:'<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>',
    board:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="1"/><path d="M9 21h6"/></svg>',
    image:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="M4 18l5-5 4 4 3-3 4 4"/></svg>',
    people:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0112 0"/><circle cx="17" cy="9" r="2.3"/><path d="M15 20a5 5 0 016-4" opacity=".7"/></svg>',
    close:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    full:'<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    shrink:'<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'
  };

  function build(){
    var st=stage(); if(!st)return false;
    ensureStyle();
    if(wrap&&wrap.parentNode===st)return true;
    if(wrap&&wrap.parentNode){try{wrap.parentNode.removeChild(wrap)}catch(e){}}
    wrap=document.createElement('div'); wrap.className='wb-wrap';
    bg=document.createElement('div'); bg.className='wb-bg';
    bgcv=document.createElement('canvas'); bgcv.className='wb-bgcv';
    cv=document.createElement('canvas'); cv.className='wb-cv';
    bar=document.createElement('div'); bar.className='wb-bar';
    wrap.appendChild(bg); wrap.appendChild(bgcv); wrap.appendChild(cv); wrap.appendChild(bar);
    st.appendChild(wrap);
    ctx=cv.getContext('2d'); bgctx=bgcv.getContext('2d');
    buildBar();
    bindPointer();
    window.addEventListener('resize',resize);
    return true;
  }

  function mkBtn(cls,title,svg,on){
    var b=document.createElement('button'); b.type='button'; b.className='wb-b'+(cls?' '+cls:'');
    b.title=title; b.setAttribute('aria-label',title); b.innerHTML=svg; b.onclick=on; return b;
  }
  function buildBar(){
    bar.innerHTML='';
    COLORS.forEach(function(c){
      var sw=document.createElement('button'); sw.type='button';
      sw.className='wb-sw'+(c===wb.color?' on':''); sw.style.background=c;
      sw.title='لون'; sw.setAttribute('aria-label','لون');
      sw.onclick=function(){ wb.color=c; if(wb.tool==='eraser')setTool('pen'); buildBar(); };
      bar.appendChild(sw);
    });
    sep();
    bar.appendChild(mkBtn(wb.tool==='pen'?'on':'','قلم',SV.pen,function(){setTool('pen')}));
    bar.appendChild(mkBtn(wb.tool==='fade'?'on':'','قلم يختفي',SV.fade,function(){setTool('fade')}));
    bar.appendChild(mkBtn(wb.tool==='line'?'on':'','خط مستقيم',SV.line,function(){setTool('line')}));
    bar.appendChild(mkBtn(wb.tool==='rect'?'on':'','مربع',SV.rect,function(){setTool('rect')}));
    bar.appendChild(mkBtn(wb.tool==='circle'?'on':'','دائرة',SV.circle,function(){setTool('circle')}));
    bar.appendChild(mkBtn(wb.tool==='eraser'?'on':'','ممحاة',SV.eraser,function(){setTool('eraser')}));
    sep();
    bar.appendChild(mkBtn('','مسح الكل',SV.clear,function(){clearAll(true)}));
    bar.appendChild(mkBtn(wb.mode==='blank'?'on':'','لوحة بيضاء',SV.board,function(){toggleMode()}));
    bar.appendChild(mkBtn(wb.bgImage?'on':'',wb.bgImage?'إزالة الصورة':'إضافة صورة',SV.image,function(){imageBtn()}));
    if(wb.isHost)bar.appendChild(mkBtn(wb.allowOthers?'on':'','السماح للحاضرين بالرسم',SV.people,function(){toggleAllow()}));
    bar.appendChild(mkBtn(wb.full?'on':'',wb.full?'تصغير':'ملء الشاشة',wb.full?SV.shrink:SV.full,function(){toggleFull()}));
    bar.appendChild(mkBtn('','إغلاق السبورة',SV.close,function(){close(false)}));
  }
  function sep(){ var d=document.createElement('div'); d.className='wb-sep'; bar.appendChild(d); }

  function setTool(t){ wb.tool=t; buildBar(); }
  function toggleFull(){ wb.full=!wb.full; if(wrap)wrap.classList.toggle('full',wb.full); buildBar(); resize(); }
  function toggleMode(){ wb.mode=(wb.mode==='blank'?'annotate':'blank'); applyMode(); send({act:'mode',mode:wb.mode}); buildBar(); }
  function applyMode(){ if(wrap)wrap.classList.toggle('blank',wb.mode==='blank'||!!wb.bgImage); }
  function toggleAllow(){ wb.allowOthers=!wb.allowOthers; send({act:'allow',v:wb.allowOthers}); buildBar(); }

  /* ---------- background image ---------- */
  function imageBtn(){ if(wb.bgImage)removeImage(true); else pickImage(); }
  function pickImage(){
    var inp=document.createElement('input'); inp.type='file'; inp.accept='image/*';
    inp.style.display='none';
    inp.onchange=function(){
      var f=inp.files&&inp.files[0]; if(!f)return;
      var rd=new FileReader();
      rd.onload=function(){ downscale(rd.result,function(url){ if(url)setImage(url,true); }); };
      rd.readAsDataURL(f);
      try{inp.remove()}catch(e){}
    };
    document.body.appendChild(inp); inp.click();
  }
  function downscale(dataUrl,cb){
    var im=new Image();
    im.onload=function(){
      var w=im.naturalWidth||im.width, h=im.naturalHeight||im.height;
      if(!w||!h){cb(dataUrl);return;}
      var sc=Math.min(1,IMG_MAX/Math.max(w,h)), nw=Math.round(w*sc), nh=Math.round(h*sc);
      var c=document.createElement('canvas'); c.width=nw; c.height=nh;
      c.getContext('2d').drawImage(im,0,0,nw,nh);
      var out; try{out=c.toDataURL('image/jpeg',IMG_Q);}catch(e){out=dataUrl;}
      cb(out&&out.length<dataUrl.length?out:dataUrl);
    };
    im.onerror=function(){cb(dataUrl);};
    im.src=dataUrl;
  }
  function setImage(url,local){
    var im=new Image();
    im.onload=function(){
      wb.bgImage=im;
      wb.strokes=[]; wb.live={}; wb.cur=null;   // fresh slate for the new image
      applyMode(); drawBg(); render(); buildBar();
      if(local)sendImg(url);
    };
    im.onerror=function(){ if(local)toastSafe('تعذّر تحميل الصورة'); };
    im.src=url;
  }
  function removeImage(local){
    wb.bgImage=null; applyMode(); drawBg(); render(); buildBar();
    if(local)send({act:'imgclear'});
  }
  function drawBg(){
    if(!bgctx||!bgcv)return;
    bgctx.setTransform(1,0,0,1,0,0);
    bgctx.clearRect(0,0,bgcv.width,bgcv.height);
    var im=wb.bgImage; if(!im)return;
    var cw=bgcv.width, ch=bgcv.height, iw=im.naturalWidth||im.width, ih=im.naturalHeight||im.height;
    if(!iw||!ih)return;
    var sc=Math.min(cw/iw,ch/ih), w=iw*sc, h=ih*sc, x=(cw-w)/2, y=(ch-h)/2;
    bgctx.drawImage(im,x,y,w,h);
  }
  function toastSafe(m){ try{ if(typeof toast==='function')toast(m,'err'); }catch(e){} }

  function resize(){
    if(!cv||!wrap||!wrap.classList.contains('on'))return;
    var r=cv.getBoundingClientRect(), d=dpr();
    var W=Math.max(1,Math.round(r.width*d)), H=Math.max(1,Math.round(r.height*d));
    cv.width=W; cv.height=H; bgcv.width=W; bgcv.height=H;
    drawBg(); render();
  }

  function relPt(ev){
    var r=cv.getBoundingClientRect();
    var x=(ev.clientX-r.left)/Math.max(1,r.width);
    var y=(ev.clientY-r.top)/Math.max(1,r.height);
    return [Math.min(1,Math.max(0,x)),Math.min(1,Math.max(0,y))];
  }

  function bindPointer(){
    cv.addEventListener('pointerdown',function(ev){
      if(!wb.canDraw)return;
      ev.preventDefault(); try{cv.setPointerCapture(ev.pointerId)}catch(e){}
      var p=relPt(ev);
      wb.cur={id:myId(),tool:wb.tool,color:wb.color,size:wb.size,pts:[p],born:Date.now()};
      if(wb.tool==='rect'||wb.tool==='circle'||wb.tool==='line'){ wb.cur.p0=p; wb.cur.p1=p; }
      else send({act:'begin',id:wb.cur.id,tool:wb.cur.tool,color:wb.cur.color,size:wb.cur.size,x:p[0],y:p[1]});
      startRaf();
    });
    cv.addEventListener('pointermove',function(ev){
      if(!wb.cur)return; ev.preventDefault();
      var p=relPt(ev);
      if(wb.cur.p0){ wb.cur.p1=p; }
      else { wb.cur.pts.push(p); queuePts(p); }
    });
    var up=function(ev){
      if(!wb.cur)return;
      if(wb.cur.p0){
        var sh={id:wb.cur.id,tool:wb.cur.tool,color:wb.cur.color,size:wb.cur.size,p0:wb.cur.p0,p1:wb.cur.p1};
        wb.strokes.push(sh);
        send({act:'shape',id:sh.id,tool:sh.tool,color:sh.color,size:sh.size,x0:sh.p0[0],y0:sh.p0[1],x1:sh.p1[0],y1:sh.p1[1]});
      } else {
        flushPts();
        wb.strokes.push(wb.cur);
        if(wb.cur.tool==='fade')wb.cur.born=Date.now();
        send({act:'end',id:wb.cur.id});
      }
      wb.cur=null;
    };
    cv.addEventListener('pointerup',up);
    cv.addEventListener('pointercancel',up);
    cv.addEventListener('pointerleave',function(ev){ if(wb.cur&&!wb.cur.p0)up(ev); });
  }

  // batch streamed points for pen/fade/eraser
  var ptBuf=[], ptTimer=0;
  function queuePts(p){ ptBuf.push([p[0],p[1]]); if(!ptTimer)ptTimer=setTimeout(flushPts,60); }
  function flushPts(){
    if(ptTimer){clearTimeout(ptTimer);ptTimer=0;}
    if(wb.cur&&ptBuf.length){ send({act:'pts',id:wb.cur.id,pts:ptBuf}); ptBuf=[]; }
  }

  function myId(){ wb.seq++; return (window.me&&me.code?me.code:'me')+'-'+wb.seq; }

  /* ---------- rendering (strokes only; image is on bgcv) ---------- */
  function startRaf(){ if(!wb.raf)loop(); }
  function loop(){
    wb.raf=0; render();
    var needs=wb.cur|| hasFade();
    if(wrap&&wrap.classList.contains('on')&&needs)wb.raf=requestAnimationFrame(loop);
  }
  function hasFade(){
    for(var i=0;i<wb.strokes.length;i++)if(wb.strokes[i].tool==='fade')return true;
    for(var k in wb.live)if(wb.live[k]&&wb.live[k].tool==='fade')return true;
    return false;
  }
  function strokePath(s,alpha){
    if(!s.pts||s.pts.length===0)return;
    ctx.globalAlpha=alpha==null?1:alpha;
    if(s.tool==='eraser'){ctx.globalCompositeOperation='destination-out';ctx.lineWidth=(s.size||4)*4*dpr();}
    else{ctx.globalCompositeOperation='source-over';ctx.strokeStyle=s.color||'#fff';ctx.lineWidth=(s.size||4)*dpr();}
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();
    var w=cv.width,h=cv.height;
    ctx.moveTo(s.pts[0][0]*w,s.pts[0][1]*h);
    for(var i=1;i<s.pts.length;i++)ctx.lineTo(s.pts[i][0]*w,s.pts[i][1]*h);
    if(s.pts.length===1)ctx.lineTo(s.pts[0][0]*w+0.1,s.pts[0][1]*h+0.1);
    ctx.stroke();
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  }
  function shapePath(s){
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    ctx.strokeStyle=s.color||'#fff';ctx.lineWidth=(s.size||4)*dpr();ctx.lineCap='round';ctx.lineJoin='round';
    var w=cv.width,h=cv.height,x0=s.p0[0]*w,y0=s.p0[1]*h,x1=s.p1[0]*w,y1=s.p1[1]*h;
    ctx.beginPath();
    if(s.tool==='line'){ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);}
    else if(s.tool==='rect'){ctx.rect(Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0));}
    else if(s.tool==='circle'){var cx=(x0+x1)/2,cy=(y0+y1)/2,rx=Math.abs(x1-x0)/2,ry=Math.abs(y1-y0)/2;ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);}
    ctx.stroke();
  }
  function dpr(){ return window.devicePixelRatio||1; }
  function fadeAlpha(s){
    var age=Date.now()-(s.born||Date.now());
    if(age<FADE_START)return 1;
    if(age>=FADE_LIFE)return 0;
    return 1-(age-FADE_START)/(FADE_LIFE-FADE_START);
  }
  function render(){
    if(!ctx)return;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,cv.width,cv.height);
    var kept=[];
    for(var i=0;i<wb.strokes.length;i++){
      var s=wb.strokes[i];
      if(s.tool==='fade'){ var a=fadeAlpha(s); if(a<=0)continue; kept.push(s); strokePath(s,a); }
      else { kept.push(s); if(s.p0)shapePath(s); else strokePath(s,1); }
    }
    wb.strokes=kept;
    for(var k in wb.live){ var ls=wb.live[k]; if(!ls)continue; if(ls.p0)shapePath(ls); else strokePath(ls, ls.tool==='fade'?fadeAlpha(ls):1); }
    if(wb.cur){ if(wb.cur.p0)shapePath(wb.cur); else strokePath(wb.cur,1); }
  }

  /* ---------- sync out ---------- */
  function send(d){
    try{
      if(wb.room){ if(typeof roomCallCh!=='undefined'&&roomCallCh)roomCallCh.send({type:'broadcast',event:'av_sig',payload:Object.assign({wb:1,from:(typeof getRoomSelfId==='function'?getRoomSelfId():'')},d)}); }
      else if(typeof activeCallPeerCode!=='undefined'&&activeCallPeerCode&&typeof sendSigTo==='function'){ sendSigTo(activeCallPeerCode,Object.assign({type:'draw'},d)); }
    }catch(e){}
  }
  function sendImg(url){
    var n=Math.ceil(url.length/CHUNK);
    for(var i=0;i<n;i++)send({act:'img',n:n,i:i,s:url.substr(i*CHUNK,CHUNK)});
  }

  /* ---------- sync in (called from calls.js handleSig) ---------- */
  function onRemote(d){
    if(!d||!d.act)return;
    wb.room=!!d.wb;
    if(d.act==='open'){ if(!wb.active)open(false,d.mode||'annotate'); else if(d.mode){wb.mode=d.mode;applyMode();} return; }
    if(!wb.active&&(d.act==='begin'||d.act==='shape'||d.act==='pts'||d.act==='img')) open(false,wb.mode);
    if(d.act==='mode'){ wb.mode=d.mode||'annotate'; applyMode(); buildBar(); return; }
    if(d.act==='allow'){ wb.canDraw=(d.v!==false); return; }
    if(d.act==='close'){ return; }
    if(d.act==='clear'){ wb.strokes=[]; wb.live={}; render(); return; }
    if(d.act==='imgclear'){ removeImage(false); return; }
    if(d.act==='img'){
      if(!wb.imgbuf||wb.imgbuf.n!==d.n)wb.imgbuf={n:d.n,got:0,parts:new Array(d.n)};
      if(wb.imgbuf.parts[d.i]===undefined){ wb.imgbuf.parts[d.i]=d.s; wb.imgbuf.got++; }
      if(wb.imgbuf.got>=wb.imgbuf.n){ var url=wb.imgbuf.parts.join(''); wb.imgbuf=null; setImage(url,false); }
      return;
    }
    if(d.act==='begin'){ wb.live[d.id]={id:d.id,tool:d.tool,color:d.color,size:d.size,pts:[[d.x,d.y]],born:Date.now()}; startRaf(); render(); return; }
    if(d.act==='pts'){ var s=wb.live[d.id]; if(s&&d.pts){ for(var i=0;i<d.pts.length;i++)s.pts.push(d.pts[i]); render(); } return; }
    if(d.act==='end'){ var e=wb.live[d.id]; if(e){ if(e.tool==='fade')e.born=Date.now(); wb.strokes.push(e); delete wb.live[d.id]; render(); } return; }
    if(d.act==='shape'){ wb.strokes.push({id:d.id,tool:d.tool,color:d.color,size:d.size,p0:[d.x0,d.y0],p1:[d.x1,d.y1]}); render(); return; }
  }

  /* ---------- open / close / clear ---------- */
  function clearAll(local){ wb.strokes=[]; wb.live={}; wb.cur=null; render(); if(local)send({act:'clear'}); }
  function open(asHost,mode){
    if(!build())return;
    wb.active=true; wb.isHost=!!asHost; wb.mode=mode||wb.mode; wb.canDraw=true;
    wrap.classList.add('on'); applyMode(); buildBar();
    resize();
    if(asHost)send({act:'open',mode:wb.mode});
  }
  function close(silent){
    if(!wb.active)return;
    wb.active=false;
    if(wrap){wrap.classList.remove('on');wrap.classList.remove('full');}
    wb.full=false;
    if(wb.raf){cancelAnimationFrame(wb.raf);wb.raf=0;}
    if(!silent&&wb.isHost)send({act:'close'});
    wb.strokes=[]; wb.live={}; wb.cur=null; wb.bgImage=null; wb.imgbuf=null;
    wb.room=false;
    try{ var gb=$('grpBoardBtn'); if(gb)gb.classList.remove('is-on'); }catch(e){}
    if(typeof renderActiveCallControls==='function')renderActiveCallControls();
  }
  function toggle(){
    if(wb.active)close(false);
    else { wb.room=(typeof inRoomCall!=='undefined'&&inRoomCall); open(true,wb.mode); }
    syncRoomBtn();
    if(typeof renderActiveCallControls==='function')renderActiveCallControls();
  }
  function syncRoomBtn(){ try{ var gb=$('grpBoardBtn'); if(gb)gb.classList.toggle('is-on',wb.active); }catch(e){} }

  // expose
  window.wbToggle=toggle;
  window.wbOnRemote=onRemote;
  window.wbIsActive=function(){return wb.active;};
  window.wbClose=function(sil){close(sil!==false);};
})();
