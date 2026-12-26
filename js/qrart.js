/* =========================================================
   مربع QR الملوّن: يرسم كودك في بطاقة ملونة فيها صورتك واسمك.
   المكتبة (js/vendor/qrcode.js) تنحمل من نفس الموقع، فما نرسل كودك لأي موقع ثاني.
   ========================================================= */
var QR_PALETTES=[
  {id:'sunset', name:'غروب',  ink:['#6a1fd1','#c2185b','#e8590c'], eye:'#4a148c', dot:'#c2185b', bg:['#fff4ec','#fde4f6'], blob:['#ff9a62','#e05cff','#ffd166']},
  {id:'ocean',  name:'بحر',   ink:['#0b3d91','#0868a8','#00838f'], eye:'#06306e', dot:'#00838f', bg:['#eef8ff','#e2fbf6'], blob:['#5cc8ff','#43e0c0','#8aa8ff']},
  {id:'candy',  name:'حلاوة', ink:['#c2185b','#8e24aa','#3949ab'], eye:'#880e4f', dot:'#3949ab', bg:['#fff0f6','#f1ecff'], blob:['#ff8ac2','#b388ff','#80d8ff']},
  {id:'forest', name:'غابة',  ink:['#1b5e20','#2e7d32','#00695c'], eye:'#0d3b12', dot:'#827717', bg:['#f1fbea','#fffbe6'], blob:['#9be37c','#ffe082','#7ee0c3']},
  {id:'gold',   name:'ذهبي',  ink:['#5d4037','#8d6e00','#4e342e'], eye:'#3e2723', dot:'#b08400', bg:['#fffaf0','#fff3d6'], blob:['#ffd54f','#ffb74d','#ffe9a8']},
  {id:'rainbow',name:'قوس قزح',ink:['#c62828','#d84315','#2e7d32','#1565c0','#6a1b9a'], eye:'#263238', dot:'#6a1b9a', bg:['#fffdf5','#f3f6ff'], blob:['#ff8a80','#ffe57f','#82b1ff']},
  {id:'night',  name:'ليل',   ink:['#1a237e','#4527a0','#283593'], eye:'#0d1442', dot:'#6200ea', bg:['#eef0ff','#f6eeff'], blob:['#8c9eff','#b388ff','#80d8ff']}
];
var QR_SHAPES=[{id:'dots',name:'نقاط'},{id:'smooth',name:'ناعم'},{id:'tiles',name:'مربعات'},{id:'jelly',name:'جيلي'},{id:'sketch',name:'مرسوم باليد'},{id:'pop',name:'بوب آرت'},{id:'photo',name:'صورتي'}];
var qrArtLib=false,qrArtLoading=false,qrArtAvatar=null,qrArtAvatarSrc='',qrArtLast='';

function qrArtPrefKey(){return 'ourchat_qrart_'+(me&&me.user||'')}
function qrArtPrefs(){
  var p={};try{p=JSON.parse(lsGet(qrArtPrefKey())||'{}')||{}}catch(e){p={}}
  var pi=QR_PALETTES.findIndex(function(x){return x.id===p.palette});
  var si=QR_SHAPES.findIndex(function(x){return x.id===p.shape});
  var fr=QR_FRAMES.indexOf(p.frame)>=0?p.frame:(p.hand?'hand':'card');
  return {pal:QR_PALETTES[pi<0?0:pi],shape:QR_SHAPES[si<0?0:si],frame:fr};
}
function qrArtSave(pal,shape,frame){
  if(frame===undefined)frame=qrArtPrefs().frame;
  lsSet(qrArtPrefKey(),JSON.stringify({palette:pal.id,shape:shape.id,frame:frame}));
}
/* إطار المربع: بطاقة، كف ملونة مرسومة، أو رسمة الكف الفنية */
var QR_ARTS={
  art:  {src:'./img/qr-hand-art.jpg',  name:'الكف الفنية', P:320,px:202,py:383,nameY:876,codeY:924,ink:null,halo:'#fff'},
  night:{src:'./img/qr-hand-night.jpg',name:'كف الليل',    P:300,px:218,py:412,nameY:878,codeY:926,ink:'#fff',halo:'#0d1430'}
};
var QR_FRAMES=['card','hand','art','night'],QR_FRAME_NAMES={card:'',hand:'في الكف',art:QR_ARTS.art.name,night:QR_ARTS.night.name};
var qrArtArtImgs={},qrArtArtFail={};
function qrArtLoadArt(id,cb){
  if(qrArtArtImgs[id]){cb(qrArtArtImgs[id]);return}
  var img=new Image();
  img.onload=function(){qrArtArtImgs[id]=img;cb(img)};
  img.onerror=function(){qrArtArtFail[id]=true;cb(null)};
  img.src=QR_ARTS[id].src;
}
/* كف يد يمنى تلوّح، والمربع في وسطها */
function qrArtHand(ctx,pal){
  // يد يمنى كما يشوفها صاحبها: الإبهام على اليمين
  ctx.save();ctx.translate(720,0);ctx.scale(-1,1);
  var g=qrArtGrad(ctx,60,20,640,820,pal.ink);
  function hand(){
    ctx.beginPath();
    qrArtRR(ctx,135,235,450,570,110);
    [[192,62],[302,24],[412,54],[518,122]].forEach(function(f){qrArtRR(ctx,f[0]-49,f[1],98,380,49)});
    ctx.fill();
    ctx.beginPath();ctx.moveTo(175,650);ctx.lineTo(62,430);ctx.stroke();
  }
  ctx.save();
  ctx.lineCap='round';ctx.lineWidth=112;
  ctx.shadowColor='rgba(40,20,80,.22)';ctx.shadowBlur=34;ctx.shadowOffsetY=14;
  ctx.fillStyle=g;ctx.strokeStyle=g;hand();
  ctx.restore();
  // لمعة خفيفة على طرف الأصابع
  ctx.save();ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=9;ctx.lineCap='round';
  [[192,62],[302,24],[412,54],[518,122]].forEach(function(f){ctx.beginPath();ctx.arc(f[0],f[1]+49,32,Math.PI*1.15,Math.PI*1.5);ctx.stroke()});
  ctx.beginPath();ctx.arc(62,430,40,Math.PI*.95,Math.PI*1.3);ctx.stroke();
  ctx.restore();
  // خطوط التلويح
  ctx.save();ctx.lineCap='round';ctx.lineWidth=11;
  [[640,150,60,0],[650,150,100,1],[90,150,60,2],[80,150,100,0]].forEach(function(a,i){
    ctx.strokeStyle=pal.ink[a[3]%pal.ink.length];ctx.beginPath();
    if(i<2)ctx.arc(a[0]-a[2],a[1],a[2],-Math.PI*.38,-Math.PI*.02);
    else ctx.arc(a[0]+a[2],a[1],a[2],Math.PI*1.02,Math.PI*1.38);
    ctx.stroke();
  });
  ctx.restore();
  ctx.restore();
}

function qrArtLoadLib(cb){
  if(window.qrcode){qrArtLib=true;cb&&cb(true);return}
  if(qrArtLoading){setTimeout(function(){qrArtLoadLib(cb)},150);return}
  qrArtLoading=true;
  loadScript([fileUrl('js/vendor/qrcode.js')],function(){qrArtLoading=false;qrArtLib=!!window.qrcode;cb&&cb(qrArtLib)},function(){qrArtLoading=false;cb&&cb(false)});
}
function qrArtMatrix(text){
  var q=window.qrcode(0,'H');q.addData(text);q.make();
  var n=q.getModuleCount(),m=[];
  for(var r=0;r<n;r++){var row=[];for(var c=0;c<n;c++)row.push(q.isDark(r,c));m.push(row)}
  return m;
}
function qrArtRR(ctx,x,y,w,h,r){
  r=Math.min(r,w/2,h/2);
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function qrArtGrad(ctx,x0,y0,x1,y1,stops){
  var g=ctx.createLinearGradient(x0,y0,x1,y1);
  stops.forEach(function(s,i){g.addColorStop(stops.length===1?0:i/(stops.length-1),s)});
  return g;
}
function qrArtSparkle(ctx,x,y,s,color){
  ctx.save();ctx.translate(x,y);ctx.fillStyle=color;ctx.beginPath();
  ctx.moveTo(0,-s);ctx.quadraticCurveTo(s*.18,-s*.18,s,0);ctx.quadraticCurveTo(s*.18,s*.18,0,s);
  ctx.quadraticCurveTo(-s*.18,s*.18,-s,0);ctx.quadraticCurveTo(-s*.18,-s*.18,0,-s);ctx.fill();ctx.restore();
}
function qrArtIsEye(r,c,n){return (r<7&&c<7)||(r<7&&c>=n-7)||(r>=n-7&&c<7)}
// مربعات المحاذاة الصغيرة: نرسمها كاملة عشان الكاميرا تلقاها مهما كان الشكل
var QR_ALIGN=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
function qrArtAligns(n){
  var pos=QR_ALIGN[(n-17)/4-1]||[],out=[];
  pos.forEach(function(r){pos.forEach(function(c){if(!qrArtIsEye(r,c,n)&&!qrArtIsEye(r-2,c-2,n)&&!qrArtIsEye(r+2,c+2,n)&&!qrArtIsEye(r-2,c+2,n)&&!qrArtIsEye(r+2,c-2,n))out.push([r,c])})});
  return out;
}

/* opts: {text,name,code,pal,shape,avatar(img|null),letter} → draws on canvas (720×960) */
function qrArtDraw(canvas,opts){
  var W=720,H=960;canvas.width=W;canvas.height=H;
  var ctx=canvas.getContext('2d'),pal=opts.pal,shape=opts.shape.id;
  ctx.clearRect(0,0,W,H);
  // البطاقة والخلفية
  ctx.save();ctx.beginPath();qrArtRR(ctx,0,0,W,H,56);ctx.clip();
  ctx.fillStyle=qrArtGrad(ctx,0,0,W,H,pal.bg);ctx.fillRect(0,0,W,H);
  [[90,110,260,0],[650,520,300,1],[140,900,280,2]].forEach(function(b){
    var g=ctx.createRadialGradient(b[0],b[1],0,b[0],b[1],b[2]);
    g.addColorStop(0,pal.blob[b[3]]+'aa');g.addColorStop(1,pal.blob[b[3]]+'00');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  });
  [[64,170,14,0],[660,120,20,1],[640,700,12,2],[70,620,10,1],[610,900,16,0],[360,40,9,2]].forEach(function(s){
    qrArtSparkle(ctx,s[0],s[1],s[2],pal.ink[s[3]%pal.ink.length]+'cc');
  });
  ctx.restore();

  // اللوحة البيضاء
  var frame=opts.frame||(opts.hand?'hand':'card');
  var art=QR_ARTS[frame]||null;
  if(art&&!opts.artImg){frame='hand';art=null}
  var handMode=frame==='hand',artMode=!!art;
  if(handMode)qrArtHand(ctx,pal);
  if(artMode){try{ctx.drawImage(opts.artImg,0,0,W,H)}catch(e){}}
  var P=artMode?art.P:handMode?420:520,px=artMode?art.px:(W-P)/2,py=artMode?art.py:handMode?292:130;
  ctx.save();ctx.shadowColor=handMode?'rgba(0,0,0,0)':'rgba(40,20,80,.25)';ctx.shadowBlur=artMode?24:36;ctx.shadowOffsetY=artMode?8:12;
  ctx.fillStyle='#fff';ctx.beginPath();qrArtRR(ctx,px,py,P,P,artMode?30:44);ctx.fill();ctx.restore();
  if(artMode){ctx.save();ctx.lineWidth=6;ctx.strokeStyle='#d8b183';ctx.beginPath();qrArtRR(ctx,px+3,py+3,P-6,P-6,28);ctx.stroke();ctx.restore()}

  var mat=opts.matrix,n=mat.length,quiet=3,m=P/(n+quiet*2),ox=px+quiet*m,oy=py+quiet*m;
  var ink=qrArtGrad(ctx,ox,oy,ox+n*m,oy+n*m,pal.ink);
  // وسط المربع: مكان الصورة
  var L=Math.max(7,Math.round(n*0.28));if(L%2===0)L++;
  var ccx=ox+n*m/2,ccy=oy+n*m/2,cr=L*m/2;
  function inCenter(r,c){var dx=ox+(c+.5)*m-ccx,dy=oy+(r+.5)*m-ccy;return Math.sqrt(dx*dx+dy*dy)<cr+m*.6}
  var aligns=qrArtAligns(n);
  function inAlign(r,c){for(var i=0;i<aligns.length;i++){if(Math.abs(r-aligns[i][0])<=2&&Math.abs(c-aligns[i][1])<=2)return true}return false}
  function dark(r,c){return r>=0&&c>=0&&r<n&&c<n&&mat[r][c]&&!qrArtIsEye(r,c,n)&&!inCenter(r,c)&&!inAlign(r,c)}

  function hr(r,c,k){var v=Math.sin(r*12.9898+c*78.233+k*37.719)*43758.5453;return v-Math.floor(v)}
  if(shape==='photo'){
    // صورتك خلفية المربع كله، وفوقها نقاط صغيرة غامقة وبيضاء
    ctx.save();ctx.beginPath();qrArtRR(ctx,px,py,P,P,44);ctx.clip();
    if(opts.avatar){
      var aw=opts.avatar.naturalWidth||opts.avatar.width,ah=opts.avatar.naturalHeight||opts.avatar.height,as=Math.max(P/aw,P/ah);
      try{ctx.drawImage(opts.avatar,px+P/2-aw*as/2,py+P/2-ah*as/2,aw*as,ah*as)}catch(e){}
    }else{
      ctx.fillStyle=qrArtGrad(ctx,px,py,px+P,py+P,pal.blob);ctx.fillRect(px,py,P,P);
      [[.2,.25,0],[.8,.3,1],[.5,.8,2]].forEach(function(b){var g=ctx.createRadialGradient(px+P*b[0],py+P*b[1],0,px+P*b[0],py+P*b[1],P*.45);g.addColorStop(0,pal.ink[b[2]%pal.ink.length]+'99');g.addColorStop(1,pal.ink[b[2]%pal.ink.length]+'00');ctx.fillStyle=g;ctx.fillRect(px,py,P,P)});
    }
    ctx.fillStyle='rgba(255,255,255,.38)';ctx.fillRect(px,py,P,P);
    ctx.restore();
    var dk=[],lt=[];
    for(var r=0;r<n;r++)for(var c=0;c<n;c++){
      if(qrArtIsEye(r,c,n)||inCenter(r,c)||inAlign(r,c))continue;
      (mat[r][c]?dk:lt).push([r,c]);
    }
    var sz=m*.6;
    ctx.beginPath();lt.forEach(function(q){qrArtRR(ctx,ox+(q[1]+.5)*m-sz/2,oy+(q[0]+.5)*m-sz/2,sz,sz,sz*.3)});ctx.fillStyle='rgba(255,255,255,.96)';ctx.fill();
    ctx.beginPath();dk.forEach(function(q){qrArtRR(ctx,ox+(q[1]+.5)*m-sz/2,oy+(q[0]+.5)*m-sz/2,sz,sz,sz*.3)});ctx.fillStyle=pal.eye;ctx.fill();
    // حلقة بيضاء ورا العيون عشان تبان
    [[0,0],[0,n-7],[n-7,0]].forEach(function(e){ctx.beginPath();qrArtRR(ctx,ox+(e[1]-.5)*m,oy+(e[0]-.5)*m,8*m,8*m,2.6*m);ctx.fillStyle='rgba(255,255,255,.96)';ctx.fill()});
  }else if(shape==='pop'){
    // دوائر ومثلثات وأنصاص دوائر بألوان مختلفة
    var buckets=pal.ink.map(function(){return []});
    for(var r=0;r<n;r++)for(var c=0;c<n;c++){if(dark(r,c))buckets[Math.floor(hr(r,c,1)*buckets.length)%buckets.length].push([r,c])}
    buckets.forEach(function(list,bi){
      ctx.beginPath();
      list.forEach(function(q){
        var r=q[0],c=q[1],x=ox+c*m,y=oy+r*m,cx=x+m/2,cy=y+m/2,t=Math.floor(hr(r,c,2)*5),rot=Math.floor(hr(r,c,3)*4);
        ctx.rect(cx-m*.3,cy-m*.3,m*.6,m*.6);
        if(t===0){ctx.moveTo(cx+m*.54,cy);ctx.arc(cx,cy,m*.54,0,Math.PI*2)}
        else if(t===1){ctx.rect(x+m*.04,y+m*.04,m*.92,m*.92)}
        else if(t===2){var pts=[[.5,0],[1,1],[0,1]];ctx.save();ctx.translate(cx,cy);ctx.rotate(rot*Math.PI/2);ctx.moveTo((pts[0][0]-.5)*m*1.2,(pts[0][1]-.5)*m*1.2);for(var k=1;k<3;k++)ctx.lineTo((pts[k][0]-.5)*m*1.2,(pts[k][1]-.5)*m*1.2);ctx.closePath();ctx.restore()}
        else if(t===3){var a0=rot*Math.PI/2;ctx.moveTo(cx+Math.cos(a0)*m*.6,cy+Math.sin(a0)*m*.6);ctx.arc(cx,cy,m*.6,a0,a0+Math.PI*1.5);ctx.lineTo(cx,cy);ctx.closePath()}
        else{ctx.rect(cx-m*.2,y,m*.4,m);ctx.rect(x,cy-m*.2,m,m*.4)}
      });
      ctx.save();
      // الأشكال اللي تحتاج تدوير انرسمت بإحداثيات مدوّرة، فنعبيها كلها مرة وحدة
      ctx.fillStyle=pal.ink[bi];ctx.fill('nonzero');ctx.restore();
    });
  }else if(shape==='sketch'){
    // مربع معبّى وحوله خط مرسوم باليد
    var inner=[],outer=[];
    for(var r=0;r<n;r++)for(var c=0;c<n;c++){if(dark(r,c)){inner.push([r,c])}}
    ctx.fillStyle=ink;ctx.beginPath();
    inner.forEach(function(q){var cx=ox+(q[1]+.5)*m,cy=oy+(q[0]+.5)*m,s2=m*.72;qrArtRR(ctx,cx-s2/2,cy-s2/2,s2,s2,s2*.3)});
    ctx.fill();
    ctx.strokeStyle=ink;ctx.lineWidth=m*.15;ctx.lineJoin='round';
    inner.forEach(function(q){
      var r=q[0],c=q[1],cx=ox+(c+.5)*m,cy=oy+(r+.5)*m,s2=m*(.86+hr(r,c,4)*.06),j=(hr(r,c,5)-.5)*.14;
      ctx.save();ctx.translate(cx+(hr(r,c,6)-.5)*m*.06,cy+(hr(r,c,7)-.5)*m*.06);ctx.rotate(j);
      ctx.beginPath();qrArtRR(ctx,-s2/2,-s2/2,s2,s2,s2*.3);ctx.stroke();ctx.restore();
    });
  }else{
    ctx.fillStyle=ink;ctx.beginPath();
    for(var r=0;r<n;r++)for(var c=0;c<n;c++){
      if(!dark(r,c))continue;
      var x=ox+c*m,y=oy+r*m,cx=x+m/2,cy=y+m/2;
      if(shape==='smooth'||shape==='jelly'){
        var rad=shape==='jelly'?m*.5:m*.48;
        ctx.moveTo(cx+rad,cy);ctx.arc(cx,cy,rad,0,Math.PI*2);
        if(dark(r,c+1)){ctx.rect(cx,cy-rad,m,rad*2)}
        if(dark(r+1,c)){ctx.rect(cx-rad,cy,rad*2,m)}
        if(shape==='jelly'&&dark(r,c+1)&&dark(r+1,c)&&dark(r+1,c+1))ctx.rect(cx,cy,m,m);
      }else if(shape==='tiles'){
        qrArtRR(ctx,x+m*.05,y+m*.05,m*.9,m*.9,m*.28);
      }else{
        var rd=m*.48;ctx.moveTo(cx+rd,cy);ctx.arc(cx,cy,rd,0,Math.PI*2);
      }
    }
    ctx.fill('nonzero');
    if(shape==='jelly'){
      // لمعة صغيرة على طرف كل قطعة
      ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=m*.1;ctx.lineCap='round';ctx.beginPath();
      for(var r=0;r<n;r++)for(var c=0;c<n;c++){
        if(!dark(r,c)||dark(r-1,c)||dark(r,c-1))continue;
        var cx=ox+(c+.5)*m,cy=oy+(r+.5)*m;
        ctx.moveTo(cx-m*.3,cy-m*.05);ctx.arc(cx,cy,m*.3,Math.PI*1.05,Math.PI*1.45);
      }
      ctx.stroke();
    }
  }

  // العيون الثلاث
  [[0,0],[0,n-7],[n-7,0]].forEach(function(e,i){
    var x=ox+e[1]*m,y=oy+e[0]*m;
    ctx.beginPath();qrArtRR(ctx,x,y,7*m,7*m,2.3*m);qrArtRR(ctx,x+m,y+m,5*m,5*m,1.6*m);
    ctx.fillStyle=ink;ctx.fill('evenodd');
    ctx.beginPath();qrArtRR(ctx,x+2*m,y+2*m,3*m,3*m,1.1*m);ctx.fillStyle=i===1?pal.dot:pal.eye;ctx.fill();
  });

  // مربعات المحاذاة
  aligns.forEach(function(a){
    var x=ox+(a[1]-2)*m,y=oy+(a[0]-2)*m;
    ctx.beginPath();qrArtRR(ctx,x-m*.15,y-m*.15,5.3*m,5.3*m,1.6*m);ctx.fillStyle='#fff';ctx.fill();
    ctx.beginPath();qrArtRR(ctx,x,y,5*m,5*m,1.5*m);qrArtRR(ctx,x+m,y+m,3*m,3*m,.9*m);ctx.fillStyle=ink;ctx.fill('evenodd');
    ctx.beginPath();ctx.arc(x+2.5*m,y+2.5*m,m*.55,0,Math.PI*2);ctx.fillStyle=pal.eye;ctx.fill();
  });

  // الصورة في الوسط
  ctx.save();ctx.beginPath();ctx.arc(ccx,ccy,cr,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
  ctx.lineWidth=m*.55;ctx.strokeStyle=ink;ctx.beginPath();ctx.arc(ccx,ccy,cr-m*.45,0,Math.PI*2);ctx.stroke();
  var ar=cr-m*.95;
  ctx.beginPath();ctx.arc(ccx,ccy,ar,0,Math.PI*2);ctx.clip();
  if(opts.avatar){
    var iw=opts.avatar.naturalWidth||opts.avatar.width,ih=opts.avatar.naturalHeight||opts.avatar.height,sc=Math.max(2*ar/iw,2*ar/ih);
    try{ctx.drawImage(opts.avatar,ccx-iw*sc/2,ccy-ih*sc/2,iw*sc,ih*sc)}catch(e){opts.avatar=null}
  }
  if(!opts.avatar){
    ctx.fillStyle=qrArtGrad(ctx,ccx-ar,ccy-ar,ccx+ar,ccy+ar,pal.ink);ctx.fillRect(ccx-ar,ccy-ar,ar*2,ar*2);
    ctx.fillStyle='#fff';ctx.font='800 '+Math.round(ar*1.05)+'px system-ui,Tahoma,"Noto Sans Arabic",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(opts.letter||'👋',ccx,ccy+ar*.06);
  }
  ctx.restore();

  // الاسم والكود
  ctx.save();ctx.direction='rtl';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=pal.eye;ctx.font='800 46px system-ui,Tahoma,"Noto Sans Arabic",sans-serif';
  var nm=String(opts.name||'').slice(0,22);
  if(handMode){ctx.font='800 40px system-ui,Tahoma,"Noto Sans Arabic",sans-serif';ctx.fillText(nm,W/2,846)}
  else if(artMode){ctx.font='800 34px system-ui,Tahoma,"Noto Sans Arabic",sans-serif';ctx.lineJoin='round';ctx.lineWidth=10;ctx.strokeStyle=art.halo;ctx.strokeText(nm,W/2,art.nameY);ctx.fillStyle=art.ink||pal.eye;ctx.fillText(nm,W/2,art.nameY)}
  else ctx.fillText(nm,W/2,72);
  ctx.direction='ltr';ctx.font='800 '+(artMode?30:handMode?34:40)+'px ui-monospace,Menlo,Consolas,monospace';
  var code=String(opts.code||''),tw=ctx.measureText(code).width+64,ty=artMode?art.codeY:handMode?908:730,th=artMode?54:handMode?62:76;
  ctx.beginPath();qrArtRR(ctx,(W-tw)/2,ty-th/2,tw,th,th/2);ctx.fillStyle='#ffffffcc';ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle=qrArtGrad(ctx,(W-tw)/2,0,(W+tw)/2,0,pal.ink);ctx.stroke();
  ctx.fillStyle=qrArtGrad(ctx,(W-tw)/2,0,(W+tw)/2,0,pal.ink);ctx.fillText(code,W/2,ty+2);
  ctx.direction='rtl';ctx.font='700 34px system-ui,Tahoma,"Noto Sans Arabic",sans-serif';ctx.fillStyle=pal.eye;
  if(handMode){
    ctx.font='800 26px system-ui,Tahoma,sans-serif';ctx.direction='ltr';ctx.fillStyle='#fff';ctx.fillText('Our chat',W/2,758);
  }else if(artMode){
  }else{
    if(UI_LANG!=='ar')ctx.direction='ltr';
    ctx.fillText(qrArtSay(),W/2,826);
    ctx.font='800 28px system-ui,Tahoma,sans-serif';ctx.direction='ltr';
    ctx.fillStyle=qrArtGrad(ctx,W/2-90,0,W/2+90,0,pal.ink);ctx.fillText('Our chat',W/2,892);
  }
  ctx.restore();
  return canvas;
}

function qrArtSay(){return appWords('صوّرني وأضفني 👋')}
function qrArtLoadAvatar(src,cb){
  if(!src){cb(null);return}
  if(src===qrArtAvatarSrc&&qrArtAvatar){cb(qrArtAvatar);return}
  var img=new Image();
  if(/^https?:/i.test(src))img.crossOrigin='anonymous';
  img.onload=function(){qrArtAvatar=img;qrArtAvatarSrc=src;cb(img)};
  img.onerror=function(){cb(null)};
  img.src=src;
}
/* رابط قصير للمربع: نقاط أكبر وأسهل في التصوير */
function qrArtUrl(){return location.origin+location.pathname+'?add='+encodeURIComponent(me?me.code:'')}
function qrArtOpts(avatar){
  var pr=qrArtPrefs(),nm=me?(me.name||me.user||''):'',u=qrArtUrl();
  return {text:u,matrix:qrArtMatrix(u),name:nm,code:me?me.code:'',pal:pr.pal,shape:pr.shape,frame:pr.frame,artImg:qrArtArtImgs[pr.frame]||null,avatar:avatar,letter:(typeof initialOf==='function'?initialOf(nm):nm.charAt(0))};
}
function renderMyQrArt(force){
  var cv=$('myQrCanvas');if(!cv||!me||!me.code)return;
  var pr=qrArtPrefs(),src=(typeof getAvatar==='function')?getAvatar(me.code):'';
  var key=[qrArtUrl(),me.name||me.user||'',pr.pal.id,pr.shape.id,pr.frame,src,qrArtSay()].join('|');
  var lbl=$('qrStyleLbl');if(lbl)lbl.textContent=pr.pal.name+' · '+pr.shape.name+(QR_FRAME_NAMES[pr.frame]?' · '+QR_FRAME_NAMES[pr.frame]:'');
  var hb=$('qrHandBtn');if(hb)hb.classList.toggle('on',pr.frame!=='card');
  if(!force&&key===qrArtLast)return;
  qrArtLoadLib(function(ok){
    if(!ok){cv.classList.add('hidden');return}
    var real=/^data:image\/svg/i.test(src)?'':src;
    qrArtLoadAvatar(real,function(img){
      if(QR_ARTS[pr.frame]&&!qrArtArtImgs[pr.frame]&&!qrArtArtFail[pr.frame]){qrArtLoadArt(pr.frame,function(){renderMyQrArt(true)});return}
      try{qrArtDraw(cv,qrArtOpts(img));cv.classList.remove('hidden');qrArtLast=key}
      catch(e){cv.classList.add('hidden')}
    });
  });
}
function qrArtNextPalette(){
  var pr=qrArtPrefs(),i=QR_PALETTES.indexOf(pr.pal);
  var next=QR_PALETTES[(i+1)%QR_PALETTES.length];qrArtSave(next,pr.shape);renderMyQrArt(true);
  var cv=$('myQrCanvas');if(cv){cv.classList.remove('qr-pop');void cv.offsetWidth;cv.classList.add('qr-pop')}
}
function qrArtNextShape(){
  var pr=qrArtPrefs(),i=QR_SHAPES.indexOf(pr.shape);
  qrArtSave(pr.pal,QR_SHAPES[(i+1)%QR_SHAPES.length]);renderMyQrArt(true);
  var cv=$('myQrCanvas');if(cv){cv.classList.remove('qr-pop');void cv.offsetWidth;cv.classList.add('qr-pop')}
}
function qrArtToggleHand(){
  var pr=qrArtPrefs();qrArtSave(pr.pal,pr.shape,QR_FRAMES[(QR_FRAMES.indexOf(pr.frame)+1)%QR_FRAMES.length]);renderMyQrArt(true);
  var cv=$('myQrCanvas');if(cv){cv.classList.remove('qr-pop');void cv.offsetWidth;cv.classList.add('qr-pop')}
}
function qrArtBlob(cb){
  var cv=$('myQrCanvas');if(!cv){cb(null);return}
  function out(c){try{c.toBlob(function(b){cb(b)},'image/png')}catch(e){cb(null,e)}}
  try{cv.getContext('2d').getImageData(0,0,1,1);out(cv)}
  catch(e){ // صورة من موقع ثاني منعت الحفظ: نرسم بدونها
    var c2=document.createElement('canvas');qrArtDraw(c2,qrArtOpts(null));out(c2);
  }
}
function saveMyQrImage(){
  if(!me)return;
  qrArtBlob(async function(blob){
    if(!blob){toast('لم نستطع تجهيز الصورة، حاول مرة أخرى.','err');return}
    var fname='Our-chat-'+me.code+'.png';
    try{
      var file=new File([blob],fname,{type:'image/png'});
      if(navigator.canShare&&navigator.canShare({files:[file]})){
        await navigator.share({files:[file],title:'Our chat',text:'صوّر المربع وأضفني في Our chat 👋'});
        return;
      }
    }catch(e){if(e&&e.name==='AbortError')return}
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fname;
    document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);
    toast('حُفظت صورة المربع ✓','ok');
  });
}
