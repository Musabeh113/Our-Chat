/* ============================================================
   Our chat — سبورة المكالمة (whiteboard)
   A full-size page inside the call, in one-to-one and group calls:
     top     back to the call, who you are with, mic, camera, end
     then    what you draw on (white page, a photo, the video) and who may draw
     middle  the page itself, with the other person in a small window
     bottom  the marker shelf and the tools, each one with its name. With the sticker tool, stickers stand on the shelf
   Going back to the call never wipes the page: the drawing stays until the
   call ends. Everyone sees the same page shape, so a mark lands on the same
   spot on a phone and on a computer.
   Strokes, stickers and photos travel over the existing signalling: sendSigTo
   type:'draw' (1:1) or the room channel tagged {wb:1} (group).
   Styles are in css/app.css under «السبورة».
   Uses globals from core.js and calls.js.
   ============================================================ */
(function(){
  var FADE_LIFE=5000, FADE_START=3500;          // ms: whole until 3.5s, gone by 5s
  var IMG_MAX=1400, IMG_Q=0.72, CHUNK=40000, ROOM_PIECE=7000;     // ROOM_PIECE: small enough for the lines between phones (roomSend), like a stroke
  var STK_MOST=40, STK_LOW=0.08, STK_TOP=1.4;   // stickers: how many a page takes, and how small and how large one can be
  var PIC_MOST=400000, PICS_MOST=2.4e7;         // the letters of a sticker's picture, and of all of them in one call
  var SIZES=[[3,'رفيع'],[5.5,'وسط'],[11,'عريض']];
  /* White is no use on a white page, and orange or purple get lost on a video */
  var INK={
    page:[['أسود','#111111'],['أحمر','#e5322d'],['أزرق','#1a6fe8'],['أخضر','#1f9d4c'],['برتقالي','#f08c00'],['بنفسجي','#8e44d6']],
    video:[['أحمر','#ff3b30'],['أصفر','#ffd60a'],['أخضر','#34c759'],['أزرق','#0a84ff'],['أبيض','#ffffff'],['أسود','#111111']]
  };
  var SHAPES=[['line','خط'],['rect','مربّع'],['circle','دائرة']];
  var SID=Math.random().toString(36).slice(2,8);

  var wb;
  function fresh(){
    return {
      active:false,       // the board is on my screen
      session:false,      // the board was opened in this call
      isHost:false, host:'', hostName:'', room:false,
      news:false,         // something was drawn while I was away from the board
      mode:'blank',       // 'blank' (white page) | 'image' | 'annotate' (over the video)
      src:'',             // whose video we draw on
      ar:0,               // shape of the white page, width / height
      tool:'pen', shape:'line', ink:{page:'أسود',video:'أحمر'}, size:SIZES[1][0],
      canDraw:true, allowOthers:true,
      sheets:{blank:[],image:[],annotate:[]}, fades:[], live:{}, trash:{}, undo:[],
      cur:null, pid:null, raf:0, seq:0, bgImage:null, imgUrl:'', imgbuf:null,
      late:null,          // catching up after joining late, see catchUp()
      hold:'',            // the sticker in hand
      pics:{}, sum:0, bits:{}, keys:{}, asked:{}, given:{}    // the pictures of stickers, by their key (see below)
    };
  }
  wb=fresh();

  var wrap=null, area=null, page=null, vid=null, bgcv=null, bgctx=null, stks=null, cv=null, ctx=null, pip=null, pipV=null;
  var base=document.createElement('canvas'), bctx=base.getContext('2d'), dirty=true;
  var ui={seg:{},ink:[],size:[],tool:{},shape:{}}, tick=0, sayT=0, myScreen=null, lastLock=0;

  /* ---------- small helpers ---------- */
  function g(n){ return typeof window[n]!=='undefined'?window[n]:undefined; }
  function el(tag,cls,to){ var e=document.createElement(tag); if(cls)e.className=cls; if(to)to.appendChild(e); return e; }
  function btn(cls,html,label,fn,to){ var b=el('button',cls,to); b.type='button'; b.innerHTML=html; if(label)lbl(b,label); b.onclick=fn; return b; }
  /* Only touch the page when the words really change, so a translated label is not put back into Arabic every second */
  function txt(e,t){ if(e&&e._t!==t){ e._t=t; e.textContent=t; } }
  function lbl(e,t){ if(e&&e._l!==t){ e._l=t; e.setAttribute('aria-label',t); } }
  function on(e,v){ if(e)e.classList.toggle('on',!!v); }
  function dpr(){ var d=window.devicePixelRatio||1; return Math.min(d,document.documentElement.classList.contains('rocket')?1.5:3); }
  function clampAr(a){ return Math.min(1.5,Math.max(0.6,a)); }
  function round4(n){ return Math.round(n*1e4)/1e4; }
  function newId(){ wb.seq++; return SID+'-'+wb.seq; }
  function safe(id){ return String(id).replace(/[^a-zA-Z0-9_-]/g,'_'); }
  function blankPage(){ return wb.mode==='blank'; }
  /* the marker in hand is remembered apart for the page and for the video */
  function inkKind(){ return wb.mode==='annotate'?'video':'page'; }
  function inks(){ return INK[inkKind()]; }
  function color(){ var l=inks(), k=wb.ink[inkKind()]; for(var i=0;i<l.length;i++)if(l[i][0]===k)return l[i][1]; return l[0][1]; }

  var S='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">', E='</svg>';
  var SV={
    pen:S+'<path d="M4 20l1-4.4L16.6 4a2 2 0 012.8 0l.6.6a2 2 0 010 2.8L8.4 19z"/><path d="M14.4 6.2l3.4 3.4"/>'+E,
    fade:S+'<path d="M8.5 15.5l.8-3.5 7.8-7.8a1.8 1.8 0 012.5 0l.2.2a1.8 1.8 0 010 2.5L12 14.7z"/><path d="M3 20.5h3.5"/><path d="M10 20.5h2.6" opacity=".6"/><path d="M16.2 20.5h1.4" opacity=".32"/>'+E,
    shapes:S+'<rect x="3.5" y="11" width="9.5" height="9.5" rx="1.6"/><circle cx="15.3" cy="8.7" r="5.4"/>'+E,
    stk:S+'<path d="M20.5 12.5V6A2.5 2.5 0 0018 3.5H6A2.5 2.5 0 003.5 6v12A2.5 2.5 0 006 20.5h6.5z"/><path d="M20.5 12.5h-5a3 3 0 00-3 3v5"/><path d="M8.4 8.6v.5M14 8.6v.5M7.8 12.4c.8 1.1 1.8 1.7 3 1.7"/>'+E,
    grab:S+'<path d="M5.5 5.5l13 13M18.5 12v6.5H12M5.5 12V5.5H12"/>'+E,
    line:S+'<path d="M5 19L19 5"/>'+E,
    rect:S+'<rect x="4" y="5.5" width="16" height="13" rx="1.6"/>'+E,
    circle:S+'<circle cx="12" cy="12" r="8"/>'+E,
    eraser:S+'<path d="M9.2 19.5h-1l-4-4a2 2 0 010-2.8l8.6-8.6a2 2 0 012.8 0l4.4 4.4a2 2 0 010 2.8l-8.2 8.2z"/><path d="M8.4 8.5l7.2 7.2"/><path d="M9 19.5h11"/>'+E,
    undo:S+'<path d="M8.5 4.5L4 9l4.5 4.5"/><path d="M4.4 9h9.8a5.2 5.2 0 010 10.4H9.5"/>'+E,
    clear:S+'<path d="M4 7h16"/><path d="M9 7V4.4h6V7"/><path d="M6 7l.9 13h10.2L18 7"/><path d="M10.2 11v5M13.8 11v5"/>'+E,
    blank:S+'<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M9 16.5L7.4 20.5M15 16.5l1.6 4"/>'+E,
    image:S+'<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.6" cy="9.6" r="1.5"/><path d="M3.8 17.6l5-4.6 3.6 3.2 3.2-3 4.6 4.2"/>'+E,
    video:S+'<rect x="2.5" y="6" width="12.5" height="12" rx="2.2"/><path d="M15 10.4l6-3.2v9.6l-6-3.2"/>'+E,
    people:S+'<circle cx="9" cy="8" r="3"/><path d="M3 19.5a6 6 0 0112 0"/><path d="M16 5.4a2.7 2.7 0 010 5.2"/><path d="M17.4 14a5.4 5.4 0 013.6 5.2"/>'+E,
    lock:S+'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'+E
  };
  function squiggle(w){ return '<svg viewBox="0 0 28 28" aria-hidden="true" focusable="false"><path d="M5 17c2.6-7 5.4-7 7.4-2.4S17.6 19 23 10.5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="'+w+'"/></svg>'; }
  function marker(){ return '<svg viewBox="0 0 26 58" aria-hidden="true" focusable="false"><path class="mk-ink" d="M10 14V7.4c0-1.7 1.2-3.2 3-3.9 1.8.7 3 2.2 3 3.9V14z"/><path class="mk-neck" d="M8.6 14h8.8L20 22H6z"/><rect class="mk-ink mk-body" x="4" y="22" width="18" height="44" rx="2.6"/><rect class="mk-shine" x="7" y="26" width="2.6" height="40" rx="1.3"/></svg>'; }

  /* ---------- the call around the board ---------- */
  function stage(){ return wb.room?$('grpCallStage'):$('callOverlay'); }
  /* In a group call the managers draw, and whom they let (roomDrawOk in calls.js); between two, as the one who opened it says */
  function mayDraw(){ if(wb.isHost)return true; if(wb.room&&typeof roomDrawOk==='function'&&g('me'))return roomDrawOk(me.user); return wb.canDraw; }
  /* The page or a photo, and wiping it all: in a group the phones of the others take these from a manager only (roomLeadOnly in calls.js) */
  function mayLead(){ return mayDraw()&&(!wb.room||typeof grpLead!=='function'||!g('me')||grpLead(roomCallGroup(),me.user)); }
  function stageShown(){
    var st=stage(); if(!st)return false;
    if(!wb.room)return st.classList.contains('on')&&!st.classList.contains('minimized');
    return !st.classList.contains('hidden')&&st.getClientRects().length>0;
  }
  function selfId(){ return wb.room?(typeof getRoomSelfId==='function'?getRoomSelfId():''):(g('me')?me.code:''); }
  function theirName(d){
    if(d.wb)return roomShown((g('roomPeerNames')&&roomPeerNames[d.from])||'مشارك');
    return (g('namesByCode')&&namesByCode[d.fromCode])||d.fromName||appWords('صديق');
  }
  function callTitle(){
    if(!wb.room){
      var c=activeCallPeerCode;
      return {t:namesByCode[c]||appWords('صديق'),own:!!(typeof hasRealName==='function'&&hasRealName(c))};
    }
    var gr=(g('myGroups')||[]).find(function(x){return sameId(x.id,activeCallRoomId)});
    return (gr&&!isCallCode(gr.code))?{t:gr.name||'مجموعة',own:!!gr.name}:{t:'مكالمة بالرابط',own:false};
  }
  function callState(){ var e=$(wb.room?'stageCount':'callStatus'), t=e?e.textContent:''; return fxLine()+(wb.room?t.replace(/^[^:]*:\s*/,''):t); }
  function myStream(){
    if(wb.room)return (roomLocalStream&&roomCamOn&&roomLocalStream.getVideoTracks().length)?roomLocalStream:null;
    if(screenSharing&&screenTrack){ if(!myScreen||myScreen.getVideoTracks()[0]!==screenTrack)myScreen=new MediaStream([screenTrack]); return myScreen; }
    return (localStream&&localStream.getVideoTracks().length&&!camOff)?localStream:null;
  }
  function peersWithVideo(){
    return Object.keys(g('roomPcs')||{}).filter(function(id){ var v=$('grp-vid-'+safe(id)); return !!(v&&v.srcObject&&v.classList.contains('on')); });
  }
  function streamOf(id){
    if(!id)return null;
    if(id===selfId())return myStream();
    var v=$(wb.room?'grp-vid-'+safe(id):'remoteVideo');
    return (v&&v.srcObject&&v.classList.contains('on'))?v.srcObject:null;
  }
  /* Whose picture to draw on: a shared screen first, then whoever is filming something
     with the back camera, then the person I see. Both sides then show that same picture. */
  function bestSrc(){
    var mine=myStream();
    if(wb.room){
      var l=peersWithVideo(), pin=l.filter(function(id){return g('pinnedPeerId')==='grp-tile-'+safe(id)})[0];
      return pin||l[0]||(mine?selfId():'');
    }
    if(screenSharing)return selfId();
    var rv=$('remoteVideo'), theirs=streamOf(activeCallPeerCode);
    if(theirs&&rv.classList.contains('screen'))return activeCallPeerCode;
    if(mine&&currentFacingMode==='environment')return selfId();
    return theirs?activeCallPeerCode:(mine?selfId():'');
  }
  function screenShared(){ var rv=$('remoteVideo'); return !wb.room&&(!!g('screenSharing')||!!(rv&&rv.classList.contains('screen')&&rv.classList.contains('on'))); }

  /* ---------- building the board (once) ---------- */
  function build(){
    var st=stage(); if(!st)return false;
    if(!wrap)make();
    if(wrap.parentNode!==st)st.appendChild(wrap);
    return true;
  }
  function make(){
    wrap=el('section','wb-wrap'); lbl(wrap,'السبورة');

    var top=el('div','wb-top',wrap);
    btn('wb-back',ic('back')+'<span>رجوع</span>','رجوع للمكالمة',function(){back()},top);
    var who=el('div','wb-who',top); ui.name=el('b','',who); ui.time=el('small','',who);
    ui.more=btn('wb-c',ic('grid'),'الأدوات',function(){ if(typeof toggleGrpTools==='function')toggleGrpTools(); },top);
    ui.mic=btn('wb-c','','',function(){ if(wb.room)toggleRoomMic(); else toggleMic(); sync(); },top);
    ui.cam=btn('wb-c','','',function(){ Promise.resolve(wb.room?toggleRoomCam():toggleCam()).then(sync,sync); },top);
    btn('wb-c end',SVG_HANGUP,'إنهاء المكالمة',function(){ if(wb.room)leaveRoomCall(); else endCall(); },top);

    var head=el('div','wb-head',wrap), seg=ui.segBox=el('div','wb-seg',head);
    seg.setAttribute('role','radiogroup'); lbl(seg,'ارسم على');
    [['blank','لوحة',SV.blank],['image','صورة',SV.image],['annotate','فوق الفيديو',SV.video]].forEach(function(o){
      var b=btn('wb-sg',o[2]+'<span></span>','',function(){choose(o[0])},seg);
      b.setAttribute('role','radio'); b._s=b.lastChild; txt(b._s,o[1]); ui.seg[o[0]]=b;
    });
    ui.who=btn('wb-allow','','',function(){ if(wb.isHost)toggleAllow(); },head);

    area=el('div','wb-area',wrap);
    page=el('div','wb-page',area);
    vid=el('video','wb-vid',page); pip=el('div','wb-pip',area); pipV=el('video','',pip);
    [vid,pipV].forEach(function(v){ v.muted=true; v.autoplay=true; v.playsInline=true; v.setAttribute('playsinline',''); v.setAttribute('muted',''); });
    vid.addEventListener('loadedmetadata',layout); vid.addEventListener('resize',layout);
    bgcv=el('canvas','wb-bgcv',page); stks=el('div','wb-stks',page); cv=el('canvas','wb-cv',page);
    bgctx=bgcv.getContext('2d'); ctx=cv.getContext('2d');
    ui.note=el('div','wb-note',page);
    ui.hint=el('div','wb-hint',page); ui.h1=el('b','',ui.hint); ui.h2=el('span','',ui.hint);
    ui.hold=el('div','wb-hold',page); ui.drop=btn('wb-knob',ic('close'),'حذف الملصق',dropHeld,page); ui.grab=btn('wb-knob',SV.grab,'اسحبه لتكبّره وتميله',null,page);
    ui.hold.hidden=ui.drop.hidden=ui.grab.hidden=true; ui.grab.tabIndex=-1;
    ui.say=el('div','wb-say',area); ui.say.setAttribute('role','status');
    /* drag it out of the way, or tap to make it small (a tap on a phone also arrives as a mouse click, so count it once) */
    var tapAt=0; if(typeof makeElementDraggable==='function')makeElementDraggable(pip,function(){ if(Date.now()-tapAt<600)return; tapAt=Date.now(); pipSize(); });

    var dock=el('div','wb-dock',wrap);
    var shelf=ui.shelf=el('div','wb-shelf',dock), row=el('div','wb-inks',shelf);
    row.setAttribute('role','radiogroup'); lbl(row,'اللون');
    for(var i=0;i<6;i++)(function(n){
      var b=btn('wb-ink',marker(),'',function(){ wb.ink[inkKind()]=inks()[n][0]; if(wb.tool==='eraser')wb.tool='pen'; closePop(); sync(); },row);
      b.setAttribute('role','radio'); ui.ink.push(b);
    })(i);
    var sz=el('div','wb-sizes',shelf); sz.setAttribute('role','radiogroup'); lbl(sz,'سُمك الخط');
    SIZES.forEach(function(s,n){
      var b=btn('wb-size',squiggle([2,3.8,6.6][n]),s[1],function(){ wb.size=s[0]; sync(); },sz);
      b.setAttribute('role','radio'); ui.size.push(b);
    });

    ui.rail=el('div','wb-rail',dock); ui.rail.setAttribute('role','group'); lbl(ui.rail,'ملصقات');
    var tools=el('div','wb-tools',dock);
    function tool(k,svg,name,fn){ var b=btn('wb-tool',svg+'<span></span>','',fn,tools); b._s=b.lastChild; txt(b._s,name); ui.tool[k]=b; return b; }
    tool('pen',SV.pen,'قلم',function(){setTool('pen')});
    tool('fade',SV.fade,'قلم يختفي',function(){ setTool('fade'); say('خطك يختفي بعد '+arDigits(5)+' ثوانٍ'); });
    tool('shapes',SV.shapes,'أشكال',function(){ togglePop(); });
    tool('stk',SV.stk,'ملصق',function(){setTool('stk')});
    tool('eraser',SV.eraser,'ممحاة',function(){setTool('eraser')});
    el('i','wb-sep',tools);
    tool('undo',SV.undo,'تراجع',undo);
    tool('clear',SV.clear,'مسح الكل',clearAll);
    ui.pop=el('div','wb-pop',tools); ui.pop.setAttribute('role','menu');
    SHAPES.forEach(function(s){
      var b=btn('wb-tool',SV[s[0]]+'<span></span>','',function(){ wb.shape=s[0]; setTool(s[0]); },ui.pop);
      txt(b.lastChild,s[1]); b.setAttribute('role','menuitem'); ui.shape[s[0]]=b;
    });

    bindPointer();
    window.addEventListener('resize',onResize);
    if(window.ResizeObserver)new ResizeObserver(onResize).observe(area);
    document.addEventListener('keydown',function(e){
      if(wb.active&&(e.ctrlKey||e.metaKey)&&!e.shiftKey&&(e.key==='z'||e.key==='Z')&&!/^(INPUT|TEXTAREA)$/.test((e.target||{}).tagName||'')){ e.preventDefault(); undo(); }
    });
  }

  /* The small window grows and shrinks from the corner it sits in, so it never leaves the page */
  function pipSize(){
    var x=pip.offsetLeft, y=pip.offsetTop, w=pip.offsetWidth, h=pip.offsetHeight, W=area.clientWidth, H=area.clientHeight;
    if(y+h/2>H/2){ pip.style.top='auto'; pip.style.bottom=Math.max(0,H-y-h)+'px'; }
    if(x+w/2>W/2){ pip.style.left='auto'; pip.style.right=Math.max(0,W-x-w)+'px'; }
    pip.classList.toggle('mini');
  }

  /* ---------- what the buttons show ---------- */
  function sync(){
    if(!wrap||!wb.active)return;
    settle('',20000);
    var t=callTitle(); ui.name.classList.toggle('noi18n',t.own); ui.name.dir=t.own?wordsDir(t.t):''; txt(ui.name,t.t); txt(ui.time,callState());
    var mOff=wb.room?roomMicMuted:micMuted, shut=wb.room&&roomMicShut(), cOff=wb.room?!roomCamOn:camOff;
    state(ui.mic,shut?'shut':mOff,shut?ic('lock'):mOff?SVG_MIC_OFF:SVG_MIC,shut?MIC_SHUT:mOff?'شغّل المايك':'كتم المايك',!shut);
    state(ui.cam,cOff,cOff?SVG_CAM_OFF:SVG_CAM,cOff?'شغّل الكاميرا':'أغلق الكاميرا',false);
    ui.more.hidden=!wb.room;

    var free=mayDraw(), m=wb.mode;
    ui.segBox.hidden=!mayLead();                                 // when only the other person draws, the row just says so
    ui.seg.annotate.hidden=!(m==='annotate'||bestSrc());
    for(var k in ui.seg){ on(ui.seg[k],m===k); ui.seg[k].setAttribute('aria-checked',m===k?'true':'false'); }
    ui.who.hidden=wb.isHost?false:free;
    ui.who.disabled=!wb.isHost;
    ui.who.classList.toggle('only',wb.isHost?!wb.allowOthers:true);
    var w=(wb.isHost?(wb.allowOthers?'الكل يرسم':'أرسم وحدي'):'الرسم بيد '+wb.hostName+' الآن');
    if(ui.who._w!==w){ ui.who._w=w; ui.who.innerHTML=(wb.isHost&&wb.allowOthers?SV.people:SV.lock)+'<span></span>'; ui.who.lastChild.textContent=w; }
    if(wb.isHost)ui.who.setAttribute('aria-pressed',wb.allowOthers?'true':'false'); else ui.who.removeAttribute('aria-pressed');

    wrap.classList.toggle('locked',!free);
    var l=inks(), cur=color();
    ui.ink.forEach(function(b,i){ var c=l[i]; b.style.setProperty('--ink-c',c[1]); lbl(b,c[0]); on(b,c[1]===cur); b.setAttribute('aria-checked',c[1]===cur?'true':'false'); b.disabled=!free; });
    ui.size.forEach(function(b,i){ var v=wb.size===SIZES[i][0]; on(b,v); b.setAttribute('aria-checked',v?'true':'false'); b.disabled=!free; });
    var sh=SHAPES.filter(function(s){return s[0]===wb.shape})[0], shOn=wb.tool===wb.shape, sb=ui.tool.shapes, want=shOn?wb.shape:'shapes';
    if(sb._i!==want){ sb._i=want; sb.replaceChild(document.createRange().createContextualFragment(SV[want]),sb.firstChild); }
    txt(sb._s,shOn?sh[1]:'أشكال'); on(sb,shOn); sb.setAttribute('aria-haspopup','menu'); sb.setAttribute('aria-expanded',ui.pop.classList.contains('on')?'true':'false');
    ['pen','fade','stk','eraser'].forEach(function(x){ on(ui.tool[x],wb.tool===x); ui.tool[x].setAttribute('aria-pressed',wb.tool===x?'true':'false'); });
    SHAPES.forEach(function(s){ on(ui.shape[s[0]],wb.tool===s[0]); });
    ['pen','fade','shapes','stk','eraser'].forEach(function(x){ ui.tool[x].disabled=!free; });
    ui.rail.hidden=wb.tool!=='stk'; ui.shelf.hidden=!ui.rail.hidden;
    for(var c=ui.rail.firstChild;c;c=c.nextSibling)c.disabled=!free;
    ui.tool.undo.disabled=!free||!lastUndo();
    ui.tool.clear.hidden=!mayLead(); ui.tool.clear.disabled=!free||!sheet().length;

    video(); hint();
  }
  function state(b,off,svg,label,warn){ if(b._o!==off){ b._o=off; b.innerHTML=svg; } b.classList.toggle('off',!!(off&&warn)); lbl(b,label); b.setAttribute('aria-pressed',off?'true':'false'); }
  function play(v,s){ if(v.srcObject!==s){ v.srcObject=s||null; if(s){ var p=v.play(); if(p&&p.catch)p.catch(function(){}); } } }
  function video(){
    var onVid=wb.mode==='annotate', main=onVid?streamOf(wb.src):null;
    wrap.classList.toggle('over-video',onVid);
    play(vid,main); vid.hidden=!main;
    txt(ui.note,onVid&&!main?'الكاميرا مغلقة':'');
    /* the other person stays in sight in a small window, unless they already fill the page */
    var other=wb.room?(peersWithVideo().filter(function(id){return !(onVid&&id===wb.src)})[0]||''):activeCallPeerCode;
    var s=(onVid&&other===wb.src)?null:streamOf(other);
    play(pipV,s); on(pip,!!s);
  }
  function hint(){
    if(!wb.active)return;
    var show=wb.mode==='blank'&&!sheet().length&&!wb.cur&&!wb.fades.length&&!Object.keys(wb.live).length;
    on(ui.hint,show); if(!show)return;
    var free=mayDraw(), stk=free&&wb.tool==='stk';
    txt(ui.h1,stk?'اختر ملصقًا':free?(isTouch()?'ارسم هنا بإصبعك':'ارسم هنا'):'السبورة جاهزة');
    txt(ui.h2,stk?'يظهر هنا، ثم تسحبه إلى مكانه':!free?'الرسم بيد '+wb.hostName+' الآن':(wb.room?'ما ترسمه يظهر عند الجميع مباشرة':'ما ترسمه يظهر عند '+callTitle().t+' مباشرة'));
  }
  function say(t){
    if(!wb.active){ return; }
    ui.say.textContent=t; ui.say._t=t; ui.say.classList.add('on'); clearTimeout(sayT);
    sayT=setTimeout(function(){ ui.say.classList.remove('on'); },3400);
  }
  function togglePop(){ on(ui.pop,!ui.pop.classList.contains('on')); sync(); }
  function closePop(){ if(ui.pop)ui.pop.classList.remove('on'); }
  function setTool(t){ wb.tool=t; closePop(); if(t==='stk')fillRail(); else letGo(); sync(); }
  function toggleAllow(){
    wb.allowOthers=!wb.allowOthers; send({act:'allow',v:wb.allowOthers});
    say(wb.allowOthers?'يمكن للجميع الرسم الآن':'أنت فقط ترسم الآن'); sync();
  }
  /* The board button in the call: lit while the board is open, a dot when something new was drawn there */
  function callButtons(){
    try{
      var gb=$('grpBoardBtn'); if(gb){ gb.classList.toggle('is-on',wb.active&&wb.room); gb.classList.toggle('news',wb.room&&wb.news&&!wb.active); }
      if(inCall&&callConnected&&typeof renderActiveCallControls==='function')renderActiveCallControls();
    }catch(e){}
  }

  /* ---------- what we draw on ---------- */
  function choose(m){
    if(!mayLead())return;
    closePop();
    if(m==='image'&&(wb.mode==='image'||!wb.bgImage)){ pickImage(); return; }
    if(m===wb.mode)return;
    if(m==='annotate')wb.src=bestSrc();
    setMode(m); send(modeMsg());
    if(m==='annotate')say('ارسم فوق الفيديو، والرسم يظهر عند الجميع');
  }
  function modeMsg(){ return {act:'mode',mode:wb.mode,ar:wb.ar,src:wb.src}; }
  function setMode(m){
    endStroke(true); letGo(); wb.mode=m; wb.fades=[]; dirty=true;
    if(wb.active){ sync(); layout(); }
  }
  function takeMode(d){
    if(d.ar>0)wb.ar=clampAr(+d.ar);
    if(d.src)wb.src=String(d.src); else if(d.mode==='annotate')wb.src=bestSrc();
    if(!d.mode)return;
    var m=d.mode==='image'?(wb.bgImage?'image':'blank'):(d.mode==='annotate'?'annotate':'blank');
    if(m!==wb.mode)setMode(m); else if(wb.active){ sync(); layout(); }     // same page: do not cut a line someone is drawing
  }
  function pickImage(){
    var inp=document.createElement('input'); inp.type='file'; inp.accept='image/*'; inp.style.display='none';
    inp.onchange=function(){
      var f=inp.files&&inp.files[0], w=wb, ed=Addons.items('photo')[0]; try{inp.remove()}catch(e){}
      if(!f)return;
      /* Whoever has the photo editor changes it first. Nobody sees it before that. */
      if(ed)Addons.open(ed.addon,'photo',f).then(function(r){
        if(w!==wb||r===null||!mayLead())return;                 // closed without choosing one
        if(r&&r.sticker)bring(r.file); else readImage(r?r.file:f);
      });
      else readImage(f);
    };
    document.body.appendChild(inp); inp.click();
  }
  function readImage(f){
    var rd=new FileReader();
    rd.onload=function(){ downscale(rd.result,function(url){ setImage(url,true); }); };
    rd.onerror=imgFail;
    rd.readAsDataURL(f);
  }
  function imgFail(){ say('تعذّر تحميل الصورة'); }
  function downscale(dataUrl,cb){
    var im=new Image();
    im.onload=function(){
      var w=im.naturalWidth||im.width, h=im.naturalHeight||im.height;
      if(!w||!h){cb(dataUrl);return;}
      var sc=Math.min(1,IMG_MAX/Math.max(w,h)), nw=Math.round(w*sc), nh=Math.round(h*sc);
      var c=document.createElement('canvas'), x=c.getContext('2d'); c.width=nw; c.height=nh;
      x.fillStyle='#fff'; x.fillRect(0,0,nw,nh); x.drawImage(im,0,0,nw,nh);
      var out; try{out=c.toDataURL('image/jpeg',IMG_Q);}catch(e){out=dataUrl;}
      cb(out&&out.length<dataUrl.length?out:dataUrl);
    };
    im.onerror=function(){cb(dataUrl);};
    im.src=dataUrl;
  }
  function setImage(url,mine,late){
    if(!/^data:image\//.test(url)){ if(mine)imgFail(); return; }       // only a photo sent through the call, never an outside address
    var im=new Image();
    im.onload=function(){
      if(late){ if(wb.late&&!wb.late.photo&&url!==wb.imgUrl){ wb.bgImage=im; wb.imgUrl=url; dirty=true; if(wb.late.mode==='image')setMode('image'); } return; }
      endStroke(true); if(wb.late){ wb.late.photo=true; wb.late.mode=''; }
      wb.bgImage=im; wb.imgUrl=url; wb.sheets.image=[];        // a new photo starts clean; the white page keeps its drawing
      wb.undo=wb.undo.filter(function(u){return u.m!=='image'});
      for(var k in wb.live)if(wb.live[k].m==='image')delete wb.live[k];
      setMode('image');
      if(mine){ sendImg(url); say('اكتب على الصورة. ولتغييرها اضغط «صورة» مرة أخرى.'); }
    };
    im.onerror=function(){ if(mine)imgFail(); };
    im.src=url;
  }

  /* ---------- the page: same shape for everyone, as big as the screen allows ---------- */
  function pageAr(W,H){
    if(wb.mode==='image'&&wb.bgImage)return (wb.bgImage.naturalWidth||1)/(wb.bgImage.naturalHeight||1);
    if(wb.mode==='annotate')return vid.videoWidth&&vid.videoHeight?vid.videoWidth/vid.videoHeight:W/H;
    return wb.ar||W/H;
  }
  function layout(){
    if(!wb.active)return;
    var W=area.clientWidth, H=area.clientHeight; if(!W||!H)return;
    var ar=pageAr(W,H), w=W, h=W/ar; if(h>H){ h=H; w=H*ar; }
    w=Math.round(w); h=Math.round(h);
    page.style.width=w+'px'; page.style.height=h+'px';
    var d=dpr(), pw=Math.max(1,Math.round(w*d)), ph=Math.max(1,Math.round(h*d));
    if(cv.width!==pw||cv.height!==ph){ cv.width=pw; cv.height=ph; bgcv.width=pw; bgcv.height=ph; dirty=true; }
    bgctx.setTransform(1,0,0,1,0,0); bgctx.clearRect(0,0,pw,ph);
    if(wb.mode==='image'&&wb.bgImage)bgctx.drawImage(wb.bgImage,0,0,pw,ph);
    moved=true; render();
  }
  var lastW=0, lastH=0, arT=0;
  function onResize(){
    if(!wb.active)return;
    var W=area.clientWidth, H=area.clientHeight; if(W===lastW&&H===lastH)return;
    lastW=W; lastH=H; pip.style.left=pip.style.top=''; pip.style.right=pip.style.bottom='';
    /* turning the phone before anything is drawn: take the new shape, for everyone */
    if(wb.isHost&&!wb.sheets.blank.length&&!wb.cur&&W&&H){
      wb.ar=clampAr(W/H); clearTimeout(arT); arT=setTimeout(function(){ if(wb.active&&wb.isHost&&blankPage()&&!sheet().length)send(modeMsg()); },250);
    }
    layout();
  }

  /* ---------- drawing ---------- */
  function sheet(){ return wb.sheets[wb.mode]; }
  function relPt(ev){
    var r=cv.getBoundingClientRect();
    return [round4(Math.min(1,Math.max(0,(ev.clientX-r.left)/Math.max(1,r.width)))),round4(Math.min(1,Math.max(0,(ev.clientY-r.top)/Math.max(1,r.height))))];
  }
  function isShape(t){ return t==='rect'||t==='circle'||t==='line'; }
  function bindPointer(){
    cv.addEventListener('pointerdown',function(ev){
      if(ev.button>0||wb.cur)return;                           // one finger draws; a resting hand is ignored
      ev.preventDefault(); var popped=ui.pop.classList.contains('on'); closePop(); if(popped)sync();
      if(!mayDraw()){ if(Date.now()-lastLock>3000){ lastLock=Date.now(); say('الرسم بيد '+wb.hostName+' الآن'); } return; }
      try{cv.setPointerCapture(ev.pointerId)}catch(e){}
      if(wb.tool==='stk'){ handDown(ev); return; }
      var p=relPt(ev), c={id:newId(),m:wb.mode,tool:wb.tool,color:color(),size:wb.size,born:Date.now()};
      if(isShape(c.tool)){ c.p0=p; c.p1=p; } else { c.pts=[p]; send({act:'begin',id:c.id,m:c.m,tool:c.tool,color:c.color,size:c.size,x:p[0],y:p[1],ar:wb.ar}); }
      wb.cur=c; wb.pid=ev.pointerId; hint(); kick();
      if(c.tool==='eraser'&&!wb.rubbed&&under(ev.clientX,ev.clientY)){ wb.rubbed=true; say('لحذف الملصق اختر «ملصق»، ثم اضغط عليه.'); }
    });
    cv.addEventListener('pointermove',function(ev){
      var c=wb.cur; if(!c||ev.pointerId!==wb.pid)return; ev.preventDefault();
      if(c.p0){ c.p1=relPt(ev); kick(); return; }
      var l=(ev.getCoalescedEvents&&ev.getCoalescedEvents())||[]; if(!l.length)l=[ev];
      l.forEach(function(e){
        var p=relPt(e), q=c.pts[c.pts.length-1];
        if(Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])<0.0025)return;
        c.pts.push(p); queuePt(p);
      });
      kick();
    });
    function up(ev){ if(wb.cur&&ev.pointerId===wb.pid)endStroke(); }
    cv.addEventListener('pointerup',up);
    cv.addEventListener('pointercancel',up);
    cv.addEventListener('lostpointercapture',up);
    ui.grab.addEventListener('pointerdown',function(ev){
      if(ev.button>0||!mayDraw())return;
      ev.preventDefault(); try{ui.grab.setPointerCapture(ev.pointerId)}catch(e){} handDown(ev,true);
    });
    [cv,ui.grab].forEach(function(e){
      e.addEventListener('pointermove',handMove);
      ['pointerup','pointercancel','lostpointercapture'].forEach(function(t){ e.addEventListener(t,handUp); });
    });
  }
  function endStroke(quiet){
    if(hand)handEnd();
    var c=wb.cur; if(!c)return;
    flushPts(); wb.cur=null; wb.pid=null;
    if(c.p0){
      if(Math.abs(c.p1[0]-c.p0[0])+Math.abs(c.p1[1]-c.p0[1])<0.012){ kick(); if(!quiet)sync(); return; }
      send({act:'shape',id:c.id,m:c.m,tool:c.tool,color:c.color,size:c.size,x0:c.p0[0],y0:c.p0[1],x1:c.p1[0],y1:c.p1[1],ar:wb.ar});
    }else send({act:'end',id:c.id});
    commit(c);
    if(c.tool!=='fade')undoable({k:'stroke',id:c.id,m:c.m});
    if(!quiet)sync();
  }
  function undoable(u){ wb.undo.push(u); if(wb.undo.length>300)wb.undo.shift(); }
  function commit(s){
    if(s.tool==='fade'){ s.born=Date.now(); if(s.m===wb.mode)wb.fades.push(s); kick(); return; }
    (wb.sheets[s.m]||wb.sheets.blank).push(s);
    if(s.m===wb.mode){ if(wb.active&&!dirty)paint(bctx,s,1); else dirty=true; }
    kick();
  }
  /* points leave in small batches */
  var ptBuf=[], ptTimer=0;
  function queuePt(p){ ptBuf.push(p); if(!ptTimer)ptTimer=setTimeout(flushPts,60); }
  function flushPts(){
    if(ptTimer){clearTimeout(ptTimer);ptTimer=0;}
    if(wb.cur&&ptBuf.length)send({act:'pts',id:wb.cur.id,pts:ptBuf});
    ptBuf=[];
  }

  /* ---------- undo and clear (both can be taken back) ---------- */
  function has(m,id){ return (wb.sheets[m]||[]).some(function(s){return s.id===id}); }
  function lastUndo(){
    for(var i=wb.undo.length-1;i>=0;i--){ var u=wb.undo[i]; if(u.m!==wb.mode)continue; if(u.k==='clear'?wb.trash[u.id]:has(u.m,u.id)!==(u.k==='gone'))return u; }
    return null;
  }
  function undo(){
    if(!mayDraw())return;
    closePop(); endStroke(true);
    var u=lastUndo(); if(!u){ sync(); return; }
    wb.undo.splice(wb.undo.indexOf(u),1);
    if(u.k==='clear'){ unclear(u.id); send({act:'unclear',id:u.id}); }
    else if(u.at){ var s=put(u.m,u.at); if(s)tell('stk',s); }       // a sticker that was moved or taken away: back to where it was
    else { drop(u.id); send({act:'undo',id:u.id}); }
    sync();
  }
  function drop(id){
    for(var m in wb.sheets)wb.sheets[m]=wb.sheets[m].filter(function(s){return s.id!==id});
    delete wb.live[id]; dirty=true; kick();
  }
  function clearAll(){
    if(!mayLead())return;
    closePop(); endStroke(true); if(!sheet().length)return;
    var id=newId(); wipe(wb.mode,id); wb.undo.push({k:'clear',id:id,m:wb.mode});
    send({act:'clear',id:id,m:wb.mode});
    say('مُسحت السبورة. اضغط «تراجع» لإرجاعها.'); sync();
  }
  function wipe(m,id){
    if(!wb.sheets[m])m=wb.mode;
    settle(m,1500); if(wb.late)wb.late.at[m]=-1;
    if(id)wb.trash[id]={m:m,list:wb.sheets[m]};
    var ks=Object.keys(wb.trash); if(ks.length>12)delete wb.trash[ks[0]];
    wb.sheets[m]=[]; if(m===wb.mode)wb.fades=[]; dirty=true; kick();
  }
  /* a line whose owner lost the connection half-way counts as finished, so it can be erased like any other */
  function settle(m,quiet){
    for(var k in wb.live){ var s=wb.live[k]; if((!m||s.m===m)&&Date.now()-s.at>quiet){ delete wb.live[k]; commit(s); } }
  }
  function unclear(id){
    var t=wb.trash[id]; if(!t)return;
    wb.sheets[t.m]=t.list.concat(wb.sheets[t.m]); delete wb.trash[id]; dirty=true; kick();
  }

  /* ---------- painting: finished strokes sit on a ready picture, only the moving ones are drawn each time ---------- */
  function kick(){ if(wb.active&&!wb.raf)wb.raf=requestAnimationFrame(function(){ wb.raf=0; if(!wb.active)return; render(); if(wb.fades.length)kick(); }); }
  function fadeAlpha(s){
    var age=Date.now()-s.born;
    return age<FADE_START?1:(age>=FADE_LIFE?0:1-(age-FADE_START)/(FADE_LIFE-FADE_START));
  }
  function render(){
    if(!ctx||!wb.active)return;
    if(dirty||moved)stickers();
    if(dirty){
      base.width=cv.width; base.height=cv.height; dirty=false;
      sheet().forEach(function(s){ paint(bctx,s,1); });
    }
    ctx.setTransform(1,0,0,1,0,0); ctx.globalAlpha=1; ctx.globalCompositeOperation='source-over';
    ctx.clearRect(0,0,cv.width,cv.height); ctx.drawImage(base,0,0);
    for(var k in wb.live)if(wb.live[k].m===wb.mode)paint(ctx,wb.live[k],1);
    if(wb.fades.length){
      wb.fades=wb.fades.filter(function(s){ var a=fadeAlpha(s); if(a>0)paint(ctx,s,a); return a>0; });
      if(!wb.fades.length)hint();
    }
    if(wb.cur)paint(ctx,wb.cur,1);
  }
  function paint(c,s,a){
    if(isStk(s))return;                                          // it has a layer of its own
    var w=cv.width, h=cv.height, k=Math.sqrt(w*h)/424;           // line thickness follows the page, so it looks the same on every screen
    c.globalAlpha=a; c.lineCap='round'; c.lineJoin='round';
    c.strokeStyle=s.color||'#111'; c.lineWidth=(s.size||4)*k;
    if(s.tool==='eraser'){ c.globalCompositeOperation='destination-out'; c.lineWidth=Math.max(16,(s.size||4)*4)*k; }
    else c.globalCompositeOperation='source-over';
    c.beginPath();
    if(s.p0){
      var x0=s.p0[0]*w, y0=s.p0[1]*h, x1=s.p1[0]*w, y1=s.p1[1]*h;
      if(s.tool==='line'){ c.moveTo(x0,y0); c.lineTo(x1,y1); }
      else if(s.tool==='rect')c.rect(Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0));
      else c.ellipse((x0+x1)/2,(y0+y1)/2,Math.abs(x1-x0)/2,Math.abs(y1-y0)/2,0,0,Math.PI*2);
    }else{
      var p=s.pts||[], n=p.length; if(!n)return;
      c.moveTo(p[0][0]*w,p[0][1]*h);
      if(n===1)c.lineTo(p[0][0]*w+0.1,p[0][1]*h+0.1);
      for(var i=1;i<n-1;i++)c.quadraticCurveTo(p[i][0]*w,p[i][1]*h,(p[i][0]+p[i+1][0])/2*w,(p[i][1]+p[i+1][1])/2*h);
      if(n>1)c.lineTo(p[n-1][0]*w,p[n-1][1]*h);
    }
    c.stroke();
    c.globalCompositeOperation='source-over'; c.globalAlpha=1;
  }

  /* ---------- stickers ----------
     They lie between the page and the lines: people write over them, and the eraser leaves them where they are. One is a thing on its page as a line is:
     {id, m, tool:'stk', k: its picture, x, y: its middle, w: its side as a part of the square root of the page, r: how it leans}.
     k is the name of a picture that every phone can open (majlis@1/hala), or the key of one that someone sent through this call (wb.pics). */
  var PACK=/^([a-z0-9-]{2,24})@(\d{1,4})\/([a-z0-9-]{1,32})$/, KEY=/^[a-z0-9]{1,8}-\d{1,6}$/, PIC=/^data:image\/(webp|png|jpeg);base64,[\w+\/=]+$/;
  var nodes=Object.create(null), moved=true, hand=null, mvT=0;
  function isStk(s){ return s.tool==='stk'; }
  function stkList(){ return sheet().filter(isStk); }
  function held(){ return stkList().filter(function(s){return s.id===wb.hold})[0]; }
  function spotOf(s){ return {x:s.x,y:s.y,w:s.w,r:s.r}; }
  function within(v,a,b){ return Math.max(a,Math.min(b,+v||0)); }
  function srcOf(k){ var p=PACK.exec(k); return p?'./addons/packs/'+p[1]+'/'+p[2]+'/'+p[3]+'.webp':wb.pics[k]||''; }
  /* From another phone: the numbers stay within the page, and the picture is never an address from outside */
  function stkOf(d){
    var k=String(d.k); if(!PACK.test(k)&&!KEY.test(k))return null;
    return {id:String(d.id),tool:'stk',k:k,x:within(d.x,0,1),y:within(d.y,0,1),w:within(d.w,STK_LOW,STK_TOP),r:within(d.r,-4,4)};
  }
  /* A new one, or where one lies now. What was touched last is on top. */
  function put(m,s){
    var l=wb.sheets[m], i=l.findIndex(function(o){return o.id===s.id});
    if(i<0?l.filter(isStk).length>=STK_MOST:!isStk(l[i]))return null;
    if(i>=0){ s=Object.assign(l[i],spotOf(s)); l.splice(i,1); if(wb.late&&i<wb.late.at[m])wb.late.at[m]--; }
    s.m=m; s.t=Date.now(); l.push(s); stir(); return s;
  }
  function stir(){ moved=true; kick(); }
  function tell(a,s){ send({act:a,id:s.id,m:s.m,k:s.k,x:round4(s.x),y:round4(s.y),w:round4(s.w),r:round4(s.r),ar:wb.ar}); }
  function lie(s,u){ return 'left:'+s.x*100+'%;top:'+s.y*100+'%;width:'+s.w*u+'px;transform:translate(-50%,-50%) rotate('+s.r+'rad)'; }
  function stickers(){
    var W=page.clientWidth, H=page.clientHeight, u=Math.sqrt(W*H), was=nodes, n=0; nodes=Object.create(null); moved=false;
    stkList().forEach(function(s){
      var e=nodes[s.id]=was[s.id]||el('img','wb-stk'), src=srcOf(s.k); delete was[s.id];
      if(e._src!==src){
        e._src=src; e.alt=''; if(src)e.src=src;
        e.onerror=function(){ e.removeAttribute('src'); e._src=''; if((e._n=(e._n||0)+1)<9)setTimeout(stir,4000); };      // no internet for a moment
      }
      e.style.cssText=lie(s,u); e.classList.toggle('mine',!!hand&&hand.s===s);
      if(stks.children[n]!==e)stks.insertBefore(e,stks.children[n]||null); n++;
    });
    for(var k in was)was[k].remove();
    /* The one in hand: a line around it, a button that takes it away, and one to make it larger and turn it. The two stay on the page. */
    var h=held(), d, c, i; if(!h)wb.hold='';
    ui.hold.hidden=ui.drop.hidden=ui.grab.hidden=!h; if(!h)return;
    ui.hold.style.cssText=lie(h,u); d=Math.max(h.w*u/2,30); c=Math.cos(h.r); i=Math.sin(h.r);
    [[ui.drop,-d],[ui.grab,d]].forEach(function(o){ o[0].style.left=within(h.x*W+o[1]*(c-i),20,W-20)+'px'; o[0].style.top=within(h.y*H+o[1]*(c+i),20,H-20)+'px'; });
  }
  function letGo(){ if(wb.hold){ wb.hold=''; stir(); } }
  function dropHeld(){
    var s=held(); if(!s||!mayDraw())return;
    drop(s.id); undoable({k:'gone',id:s.id,m:s.m,at:s}); send({act:'undo',id:s.id}); sync();
  }

  /* One finger moves the sticker under it. Two, anywhere on the page, make the one in hand larger and turn it, and so does one finger on its corner.
     at: where the fingers are, from: where they were when one last came or went, o: how the sticker lay then, was: before all of it */
  function fingers(){ return Object.keys(hand.at).map(function(k){return hand.at[k]}); }
  function apart(a,b){ return Math.hypot(a[0]-b[0],a[1]-b[1]); }
  function under(x,y){
    var b=cv.getBoundingClientRect(), u=Math.sqrt(b.width*b.height);
    return stkList().reverse().filter(function(s){
      var dx=x-b.left-s.x*b.width, dy=y-b.top-s.y*b.height, c=Math.cos(s.r), i=Math.sin(s.r), half=Math.max(s.w*u/2,22);
      return Math.abs(dx*c+dy*i)<half&&Math.abs(dy*c-dx*i)<half;
    })[0];
  }
  function handDown(ev,corner){
    var n=hand?fingers().length:0; if(n>1||n&&(corner||hand.corner))return;
    if(!hand){
      var s=corner?held():under(ev.clientX,ev.clientY); hand={at:{},s:s,was:s&&spotOf(s),corner:corner};
      if(s){ hand.up=stkList().pop()!==s; put(s.m,s); wb.hold=s.id; }
    }else if(!hand.s&&held()){ hand.s=held(); hand.was=spotOf(hand.s); }
    hand.at[ev.pointerId]=[ev.clientX,ev.clientY]; settleHand();
  }
  function settleHand(){ hand.from=fingers(); hand.o=hand.s&&spotOf(hand.s); stir(); }
  function handMove(ev){
    if(!hand||!hand.at[ev.pointerId])return;
    ev.preventDefault(); hand.at[ev.pointerId]=[ev.clientX,ev.clientY];
    var s=hand.s, o=hand.o, a=hand.from, b=fingers(), one=b.length<2, way=apart(a[0],b[0]);
    if(!s){ if(one&&way>24&&!hand.said){ hand.said=1; say('اضغط «قلم» لترسم'); } return; }
    if(!hand.moved&&one&&way<5||!has(s.m,s.id))return;           // it only shook, or someone took it away meanwhile
    hand.moved=true;
    var r=cv.getBoundingClientRect(), n={}, turn=function(l){return Math.atan2(l[1][1]-l[0][1],l[1][0]-l[0][0])};
    if(hand.corner){ var mid=[r.left+o.x*r.width,r.top+o.y*r.height]; a=[mid,a[0]]; b=[mid,b[0]]; }
    else{ var go=function(i){ return (b[0][i]-a[0][i]+(one?0:b[1][i]-a[1][i]))/(one?1:2); }; n.x=within(o.x+go(0)/r.width,0,1); n.y=within(o.y+go(1)/r.height,0,1); }
    if(b.length>1){
      n.w=within(o.w*apart(b[0],b[1])/Math.max(1,apart(a[0],a[1])),STK_LOW,STK_TOP);
      n.r=o.r+turn(b)-turn(a); n.r=Math.atan2(Math.sin(n.r),Math.cos(n.r)); if(Math.abs(n.r)<0.06)n.r=0;      // nearly straight is straight
    }
    Object.assign(s,n); stir();
    if(!mvT)mvT=setTimeout(function(){ mvT=0; if(hand&&hand.s)tell('mv',hand.s); },110);
  }
  function handUp(ev){
    if(!hand||!hand.at[ev.pointerId])return;
    delete hand.at[ev.pointerId]; if(fingers().length){ settleHand(); return; }
    if(!hand.s&&!hand.said)letGo();                              // a tap beside it
    handEnd(); sync();
  }
  function handEnd(){
    var h=hand, s=h.s; hand=null; clearTimeout(mvT); mvT=0; stir();
    if(!s||!has(s.m,s.id)||!h.moved&&!h.up)return;
    if(h.moved)undoable({k:'move',id:s.id,m:s.m,at:Object.assign({id:s.id},h.was)});
    tell('stk',s);
  }

  /* A sticker that was chosen comes to the middle of the page, in hand */
  function stick(k){
    var n=stkList().length, d=[0,1,-1,2,-2][n%5]*0.07; if(!mayDraw())return;
    if(n>=STK_MOST){ say('امتلأت الصفحة بالملصقات. احذف بعضها أولًا.'); return; }
    if(wb.tool!=='stk')setTool('stk');
    var s=put(wb.mode,{id:newId(),tool:'stk',k:k,x:0.5+d,y:0.42+d,w:0.32,r:0}); wb.hold=s.id;
    undoable({k:'stroke',id:s.id,m:s.m}); tell('stk',s); sync();
    if(!wb.told){ wb.told=true; say('اسحبه إلى مكانه. ومن زاويته تكبّره وتميله.'); }
  }
  /* A picture that only this phone has. It is sent once, and from then on the others know it by its key. id: which one of mine it is */
  function bring(pic,id){
    var w=wb, r=new FileReader(); if(!mayDraw())return;
    r.onloadend=function(){
      var k=newId(); if(w!==wb)return;
      if(!keepPic(k,r.result)){ say('تعذّر فتح الملصق'); return; }
      if(id)wb.keys[id]=k; pieces('pic',k,r.result).forEach(function(o){send(o)}); stick(k);
    };
    r.readAsDataURL(pic);
  }
  function keepPic(k,u){
    if(!PIC.test(u)||u.length>PIC_MOST||wb.sum+u.length>PICS_MOST)return false;
    wb.pics[k]=u; wb.sum+=u.length; return true;
  }
  function takePic(d,from){
    var k=String(d.k), q=wb.asked[k], b=wb.bits[k];
    if(!KEY.test(k)||wb.pics[k]||!(d.n>0&&d.n<=PIC_MOST/CHUNK)||!(d.i>=0&&d.i<d.n)||typeof d.b!=='string'||d.b.length>CHUNK)return;
    if(d.to&&!(q&&q.to===from))return;                           // an answer to what I did not ask
    if(!b||b.n!==d.n){ if(Object.keys(wb.bits).length>30)wb.bits={}; b=wb.bits[k]={n:d.n,got:0,l:[]}; }
    if(b.l[d.i]===undefined){ b.l[d.i]=d.b; b.got++; }
    if(b.got<b.n)return;
    delete wb.bits[k]; if(keepPic(k,b.l.join('')))stir();
  }
  /* A picture that did not come: I joined after it was sent, or the connection broke. I ask for it, first whoever told me of the sticker, then the others. */
  function want(k,from,now){
    if(srcOf(k)||wb.asked[k])return;
    var w=wb, q=wb.asked[k]={to:from}, n=0;
    setTimeout(function ask(){
      if(w!==wb||wb.pics[k])return;
      var l=wb.room?Object.keys(roomSeen):[]; if(n&&l.length)q.to=l[(l.indexOf(q.to)+1)%l.length];
      send(wb.room?{act:'want',k:k,to:q.to}:{act:'want',k:k}); if(++n<6)setTimeout(ask,5000);
    },now?80*Object.keys(wb.asked).length:2500);
  }
  var giving=[], giveT=0;
  function give(k,to){
    var who=to+' '+k; if(!KEY.test(k)||!wb.pics[k]||(wb.given[who]=(wb.given[who]||0)+1)>4)return;
    giving=giving.concat(pieces('pic',k,wb.pics[k],to?{to:to}:null)); pour();
  }
  function pour(){ if(!giveT&&giving.length)giveT=setTimeout(function(){ giveT=0; if(wb.session&&giving.length)send(giving.shift()); pour(); },90); }

  /* The shelf of stickers: a new one, mine (the add-on «ملصقاتي»), and those of the app, which everybody has */
  var railN=0, thumbs=[], see=null, packP=null;
  function mine(){
    var a=Addons.items('stickers')[0]; if(!a)return Promise.resolve([]);
    return Addons.open(a.addon,'stickers').then(function(l){return l||[]});
  }
  function pack(){
    if(!packP)(packP=Addons.catalog().then(function(l){
      var m=l.filter(function(m){return m.id==='stickers'&&!m.gone})[0];
      return m?fetch('./addons/stickers/'+m.version+'/pack.json').then(function(r){return r.json()}):{list:[]};
    }).then(function(p){return p.list.map(function(x){return {k:p.id+'@'+p.v+'/'+x[0],name:x[1]}})})).catch(function(){packP=null});
    return packP.catch(function(e){console.warn('board',e);return []});
  }
  function fillRail(){
    var w=wb, n=++railN;
    if(!ui.rail.firstChild)lineUp([],[]);
    Promise.all([mine(),pack()]).then(function(l){ if(w===wb&&n===railN)lineUp(l[0],l[1]); });
  }
  function lineUp(own,app){
    emptyRail();
    if(!g('isGuestMode')){ var b=btn('wb-one wb-new',ic('plus')+'<span></span>','ملصق جديد',newStk,ui.rail); txt(b.lastChild,'جديد'); }
    function one(name,fn){ return btn('wb-one','<img alt="" draggable="false">',name,fn,ui.rail); }
    see=new IntersectionObserver(function(l){ l.forEach(function(x){        // mine are opened when they come into sight
      var b=x.target; if(!x.isIntersecting)return; see.unobserve(b);
      b.one.pic().then(function(p){ var u=URL.createObjectURL(p); thumbs.push(u); b.firstChild.src=u; }).catch(function(e){console.error('board',e)});
    }); },{root:ui.rail,rootMargin:'0px 200px'});
    own.forEach(function(x){
      var b=one('ملصق',function(){
        if(wb.keys[x.id])stick(wb.keys[x.id]); else x.still().then(function(p){bring(p,x.id)}).catch(function(e){ console.error('board',e); say('تعذّر فتح الملصق'); });
      });
      b.one=x; see.observe(b);
    });
    app.forEach(function(x){ one(x.name,function(){stick(x.k)}).firstChild.src=srcOf(x.k); });
    if(wb.active)sync();
  }
  function emptyRail(){ if(see)see.disconnect(); thumbs.forEach(function(u){URL.revokeObjectURL(u)}); thumbs=[]; ui.rail.replaceChildren(); ui.rail.scrollLeft=0; }
  /* «ملصقاتي» makes it. Whoever does not have it is asked first, and it comes from the store. */
  function newStk(){
    var w=wb, had=Addons.state().on.mystickers;
    function go(){
      var a=Addons.items('stickers')[0];
      if(a&&w===wb&&wb.active)Addons.open(a.addon,'stickers',function(p){ var ok=w===wb&&wb.active&&mayDraw(); if(ok){ bring(p); fillRail(); } return ok; });
    }
    if(Addons.items('stickers').length){ go(); return; }
    (had?Promise.resolve(true):uiConfirm('أضف «ملصقاتي»؟','تصنع بها ملصقًا من صورك وتزيل خلفيتها. وهي مجانية.','أضفها',false,'sparkle')).then(function(ok){
      return ok&&Addons.catalog().then(function(l){
        var m=l.filter(function(m){return m.id==='mystickers'})[0];
        return Addons.install(m).then(function(){ if(!had)toast(m.say.added,'ok'); go(); });
      });
    }).catch(function(e){ console.error('board',e); toast('تعذّر التنزيل. تأكد من الإنترنت وحاول مرة أخرى.','err'); });
  }

  /* ---------- sync out ---------- */
  function send(d){
    try{
      if(wb.room)roomSend(Object.assign({wb:1},d));
      else if(activeCallPeerCode)sendSigTo(activeCallPeerCode,Object.assign({type:'draw'},d));
    }catch(e){}
  }
  /* A picture goes in pieces. In a group call s is the number of the message (roomSend, roomTake), so there the piece is b.
     The photo of a group call goes in small pieces, one after another: then it takes the road of the drawing, from phone to phone, and not all at once
     through the server, which let it reach some of those in the call and not others */
  function pieces(act,k,url,more){
    var c=act==='img'&&wb.room?ROOM_PIECE:CHUNK, n=Math.ceil(url.length/c), l=[];
    for(var i=0;i<n;i++){ var o=Object.assign({act:act,k:k,n:n,i:i},more); o[act==='pic'||wb.room?'b':'s']=url.substr(i*c,c); l.push(o); }
    return l;
  }
  function sendImg(url){
    var l=pieces('img',newId(),url), w=wb;
    if(!wb.room){ l.forEach(function(o){send(o)}); return; }
    (function next(){ if(w!==wb||!wb.session||wb.imgUrl!==url||!l.length)return; send(l.shift()); setTimeout(next,90); })();
  }

  /* Someone joined the group call after the board was opened, or came back after a broken connection: send them,
     and only them, the board as it is now. The one who opened it does this; if they have left, one of those still here does.
     again: they missed some of what was drawn, and have the photo. */
  function welcome(pid,again){
    if(!wb.session||!wb.room)return;
    if(!wb.isHost){
      var here=Object.keys(roomSeen).filter(function(k){return k!==pid});
      if(here.indexOf(wb.host)>=0||here.some(function(k){return k<selfId()}))return;
    }
    var q=[], sent={}, PAGES=['blank','image','annotate'];
    function strokes(){
      PAGES.forEach(function(m){
        var list=[], len=0;
        function flush(){ if(list.length)q.push({act:'strokes',m:m,list:list}); list=[]; len=0; }
        wb.sheets[m].forEach(function(s){
          if(sent[s.id])return; sent[s.id]=1;
          var c={id:s.id,tool:s.tool,color:s.color,size:s.size}; if(isStk(s))Object.assign(c,{k:s.k},spotOf(s)); else if(s.p0){ c.p0=s.p0; c.p1=s.p1; } else c.pts=s.pts;
          list.push(c); len+=80+(s.pts?s.pts.length*16:0); if(len>30000)flush();
        });
        flush();
      });
    }
    function go(){ var n=q.length; q.forEach(function(o,i){ setTimeout(function(){ if(wb.session&&roomSeen[pid])send(Object.assign({to:pid},o)); },i*90); }); q=[]; return n*90; }
    q.push({act:'state',host:wb.host,hostName:wb.isHost?((g('me')&&(me.name||me.user))||'مشارك'):wb.hostName,mode:wb.mode,ar:wb.ar,src:wb.src,
      allow:wb.isHost?wb.allowOthers:wb.canDraw,open:wb.active});
    if(wb.imgUrl&&!again)q=q.concat(pieces('img',newId(),wb.imgUrl,{late:1}));
    strokes();
    /* a moment later: the lines that were half drawn just then, and the list of what is really on the board */
    setTimeout(function(){
      if(!wb.session||!roomSeen[pid])return;
      var ids={}; strokes(); PAGES.forEach(function(m){ ids[m]=wb.sheets[m].map(function(s){return s.id}); });
      q.push({act:'all',ids:ids}); go();
    },go()+4000);
  }
  /* The other side of it. What was drawn before I came goes under what is being drawn now (late.at counts it; -1 = that page was cleared meanwhile),
     and what is no longer on the board goes away (late.seen: everything I have that is not from this very moment). A sticker that I have lies where they say,
     unless it was touched since (late.t). */
  function catchUp(d){
    var L=wb.late, a=d.act, m=d.m;
    if(a==='state'){
      if(wb.session&&wb.isHost)return;
      if(!wb.session&&d.host===selfId()){ start(selfId(),''); wb.allowOthers=d.allow!==false; }     // it was mine: I left the call and came back
      else if(!wb.session)start(d.host||d.from,roomShown(String(d.hostName||''))||theirName(d));
      L=wb.late={mode:d.mode||'',at:{},seen:{},photo:false,t:Date.now()}; for(m in wb.sheets)wb.sheets[m].forEach(function(s){L.seen[s.id]=1});
      if(typeof d.allow==='boolean'&&!wb.isHost)wb.canDraw=d.allow;
      takeMode(d);
      if(d.open)arrive(); else if(!wb.active){ wb.news=true; callButtons(); }
      sync();
    }else if(!L)return;
    else if(a==='strokes'){
      if(!wb.sheets[m]||!Array.isArray(d.list)||L.at[m]<0)return;
      var have={}, at=L.at[m]||0, add=[]; wb.sheets[m].forEach(function(s){have[s.id]=s});
      d.list.forEach(function(s){
        if(!s||!s.id)return; var h=have[s.id]; L.seen[s.id]=1;
        if(isStk(s)){ if(!(s=stkOf(s)))return; want(s.k,d.wb?d.from:d.fromCode,true); if(h&&isStk(h)&&h.t<L.t){ Object.assign(h,spotOf(s)); moved=true; } s.t=0; }
        else if(!(s.p0&&s.p1||Array.isArray(s.pts)))return;
        if(!h){ s.m=m; add.push(s); }
      });
      wb.sheets[m]=wb.sheets[m].slice(0,at).concat(add,wb.sheets[m].slice(at)); L.at[m]=at+add.length; dirty=true; kick(); sync();
    }else if(a==='all'){
      var mine={}; wb.undo.forEach(function(u){mine[u.id]=1});
      for(m in wb.sheets){
        /* in the sender's order too: a rubbed-out line must stay under the rubber */
        var byId={}, on={}; wb.sheets[m].forEach(function(s){byId[s.id]=s});
        var list=((d.ids&&d.ids[m])||[]).filter(function(id){ if(on[id]||!byId[id])return false; on[id]=1; return true; }).map(function(id){return byId[id]});
        wb.sheets[m]=list.concat(wb.sheets[m].filter(function(s){return !on[s.id]&&(!L.seen[s.id]||mine[s.id])}));
      }
      wb.late=null; dirty=true; kick(); sync();
    }
  }

  /* The one who opened the board left the call. If they had kept the drawing to themselves, the others would be stuck: let them draw. */
  function peerLeft(pid){
    if(!wb.session||wb.isHost||pid!==wb.host||wb.canDraw)return;
    wb.canDraw=true; say('يمكنك الرسم الآن'); sync();
  }

  /* ---------- sync in (called from calls.js) ---------- */
  function onRemote(d){
    if(!d||!d.act)return;
    if(!wb.session)wb.room=!!d.wb;
    var a=d.act, from=d.wb?d.from:d.fromCode, news=a==='begin'||a==='shape'||a==='stk'||(a==='img'&&!d.late);
    if(a==='state'||a==='strokes'||a==='all'){ catchUp(d); return; }
    if(a==='img'&&d.late&&!wb.session)return;
    if(a==='open'){
      var first=!wb.session;
      if(first)start(from,theirName(d));
      if(first||from===wb.host){ if(typeof d.allow==='boolean')wb.canDraw=d.allow; takeMode(d); }
      else if(wb.isHost){ send(modeMsg()); send({act:'allow',v:wb.allowOthers}); }   // they came late and did not know where we are
      arrive(); return;
    }
    /* joined after the board was opened: the first stroke brings it up */
    if(!wb.session){
      if(!news&&a!=='pts')return;
      start(from,theirName(d)); takeMode({mode:d.m||'blank',ar:d.ar}); arrive();
    }else if(!wb.active&&news&&!wb.news){ wb.news=true; callButtons(); }
    switch(a){
      case 'mode': if(wb.late)wb.late.mode=d.mode||''; takeMode(d); break;
      case 'imgclear': setMode('blank'); break;
      case 'allow':
        if(wb.isHost)break;
        var was=wb.canDraw; wb.canDraw=d.v!==false; if(!wb.canDraw){ endStroke(true); closePop(); letGo(); }
        if(!wb.hostName)wb.hostName=theirName(d);
        if(was!==wb.canDraw)say(wb.canDraw?'يمكنك الرسم الآن':'الرسم بيد '+wb.hostName+' الآن');
        break;
      case 'clear': wipe(d.m||wb.mode,d.id); say('مُسحت السبورة'); break;
      case 'unclear': unclear(d.id); break;
      case 'undo': drop(d.id); break;
      case 'img':
        if(!(d.n>0&&d.n<=400))return;
        var slot=d.late?'lateImg':'imgbuf', b=wb[slot]; if(!b||b.k!==d.k||b.n!==d.n){ b=wb[slot]={k:d.k,n:d.n,got:0,parts:new Array(d.n)}; if(d.n>2&&!d.late)say('جارٍ استلام صورة…'); }
        if(b.parts[d.i]===undefined){ b.parts[d.i]=d.b===undefined?d.s:d.b; b.got++; }
        if(b.got>=b.n){ wb[slot]=null; setImage(b.parts.join(''),false,!!d.late); }
        return;
      case 'begin': wb.live[d.id]={id:d.id,m:wb.sheets[d.m]?d.m:wb.mode,tool:d.tool,color:d.color,size:d.size,pts:[[d.x,d.y]],at:Date.now()}; kick(); hint(); return;
      case 'pts': var s=wb.live[d.id]; if(s&&d.pts){ for(var i=0;i<d.pts.length;i++)s.pts.push(d.pts[i]); s.at=Date.now(); kick(); } return;
      case 'end': var e=wb.live[d.id]; if(e){ delete wb.live[d.id]; commit(e); } break;
      case 'shape': commit({id:d.id,m:wb.sheets[d.m]?d.m:wb.mode,tool:d.tool,color:d.color,size:d.size,p0:[d.x0,d.y0],p1:[d.x1,d.y1]}); break;
      case 'stk': case 'mv':
        var st=stkOf(d); if(!st||hand&&hand.s&&hand.s.id===st.id)return;       // what is in my hand goes where I say
        if(a==='mv'){ if(has(d.m,st.id))put(d.m,st); return; }
        put(wb.sheets[d.m]?d.m:wb.mode,st); want(st.k,from); break;
      case 'pic': takePic(d,from); return;
      case 'want': give(String(d.k),wb.room?from:''); return;
      default: return;
    }
    sync();
  }

  /* ---------- open, back, end of the call ---------- */
  function start(hostId,hostName){
    wb.session=true; wb.host=hostId; wb.hostName=hostName||''; wb.isHost=!hostName;
    wb.ink=wb.isHost?{page:'أسود',video:'أحمر'}:{page:'أزرق',video:'أصفر'};   // two people, two colours, so you can tell who wrote what
  }
  /* Someone opened the board: show it, or tell me if I am in a chat or a game during the call */
  function arrive(){
    if(wb.active)return;
    if(stageShown()){ show(); return; }
    wb.news=true; callButtons();
    if(typeof toast==='function')toast('فُتحت السبورة في المكالمة','',{icon:'board',action:'افتحها',onAction:function(){
      if(typeof expandFloatingCall==='function')expandFloatingCall();
      setTimeout(function(){ if(wb.session&&stageShown())show(); },80);
    }});
  }
  function show(){
    if(wb.active||!build())return;
    if(typeof groupMapClose==='function')groupMapClose();
    wb.active=true; wb.news=false; lastW=lastH=0;
    if(wb.room)stage().classList.add('wb-full');
    wrap.classList.add('on'); pip.classList.remove('mini');
    if(typeof roomToolsPlace==='function')roomToolsPlace();
    if(typeof pushLayer==='function')pushLayer('board');
    dirty=true; if(wb.tool==='stk')fillRail(); sync();
    if(wb.isHost&&!wb.sheets.blank.length&&area.clientWidth&&area.clientHeight)wb.ar=clampAr(area.clientWidth/area.clientHeight);
    lastW=area.clientWidth; lastH=area.clientHeight; layout();
    clearInterval(tick); tick=setInterval(sync,1000);
    callButtons();
  }
  function back(fromPop){
    if(!wb.active)return;
    endStroke(true); letGo(); closePop(); clearInterval(tick); tick=0; clearTimeout(sayT); ui.say.classList.remove('on');
    wb.active=false; if(wb.raf){cancelAnimationFrame(wb.raf);wb.raf=0;}
    wrap.classList.remove('on'); vid.srcObject=null; pipV.srcObject=null;
    var gs=$('grpCallStage'); if(gs)gs.classList.remove('wb-full');
    if(typeof roomToolsPlace==='function')roomToolsPlace();
    if(!fromPop&&typeof dropLayer==='function')dropLayer('board');
    callButtons();
  }
  function toggle(){
    if(wb.active){ back(); return; }
    if(!wb.session){
      /* in a group call, only a manager opens it: the board is not the first person's who taps */
      if(g('inRoomCall')&&typeof grpLead==='function'&&typeof roomCallGroup==='function'&&!grpLead(roomCallGroup(),g('me')&&me.user)){
        if(typeof toast==='function')toast('المدير يفتح السبورة. ستظهر عندك عندما يفتحها.','',{icon:'board'});
        return;
      }
      wb.room=!!g('inRoomCall'); start(selfId(),'');
      if(screenShared()){ wb.src=bestSrc(); wb.mode='annotate'; }
    }
    show();
    if(wb.active)send({act:'open',mode:wb.mode,ar:wb.ar,src:wb.src,allow:wb.isHost?wb.allowOthers:undefined});
  }
  function reset(){
    var was=wb.active; back(); wb=fresh(); dirty=true; myScreen=null; ptBuf=[]; giving=[];
    if(wrap){ emptyRail(); stks.replaceChildren(); nodes=Object.create(null); }
    if(was||wrap)callButtons();
  }

  // expose
  window.wbToggle=toggle;
  window.wbOnRemote=onRemote;
  window.wbIsActive=function(){return wb.active;};
  window.wbLetsOthers=function(){return !!wb.session&&(wb.isHost?wb.allowOthers:wb.canDraw);};
  window.wbOpen=function(){return wb.session;};
  window.wbHasNews=function(){return wb.news&&!wb.active;};
  window.wbSync=sync;
  window.wbBack=function(){back(true);};
  window.wbWelcome=welcome;
  window.wbPeerLeft=peerLeft;
  window.wbClose=reset;
})();
