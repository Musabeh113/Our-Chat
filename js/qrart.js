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
var QR_SHAPES=[{id:'dots',name:'نقاط'},{id:'smooth',name:'ناعم'},{id:'tiles',name:'مربعات'}];
var qrArtLib=false,qrArtLoading=false,qrArtAvatar=null,qrArtAvatarSrc='',qrArtLast='';

function qrArtPrefKey(){return 'ourchat_qrart_'+(me&&me.user||'')}
function qrArtPrefs(){
  var p={};try{p=JSON.parse(lsGet(qrArtPrefKey())||'{}')||{}}catch(e){p={}}
  var pi=QR_PALETTES.findIndex(function(x){return x.id===p.palette});
  var si=QR_SHAPES.findIndex(function(x){return x.id===p.shape});
  return {pal:QR_PALETTES[pi<0?0:pi],shape:QR_SHAPES[si<0?0:si]};
}
function qrArtSave(pal,shape){lsSet(qrArtPrefKey(),JSON.stringify({palette:pal.id,shape:shape.id}))}

function qrArtLoadLib(cb){
  if(window.qrcode){qrArtLib=true;cb&&cb(true);return}
  if(qrArtLoading){setTimeout(function(){qrArtLoadLib(cb)},150);return}
  qrArtLoading=true;
  loadScript(['./js/vendor/qrcode.js'],function(){qrArtLoading=false;qrArtLib=!!window.qrcode;cb&&cb(qrArtLib)},function(){qrArtLoading=false;cb&&cb(false)});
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
  var P=520,px=(W-P)/2,py=130;
  ctx.save();ctx.shadowColor='rgba(40,20,80,.18)';ctx.shadowBlur=36;ctx.shadowOffsetY=12;
  ctx.fillStyle='#fff';ctx.beginPath();qrArtRR(ctx,px,py,P,P,44);ctx.fill();ctx.restore();

  var mat=opts.matrix,n=mat.length,quiet=3,m=P/(n+quiet*2),ox=px+quiet*m,oy=py+quiet*m;
  var ink=qrArtGrad(ctx,ox,oy,ox+n*m,oy+n*m,pal.ink);
  // وسط المربع: مكان الصورة
  var L=Math.max(7,Math.round(n*0.28));if(L%2===0)L++;
  var ccx=ox+n*m/2,ccy=oy+n*m/2,cr=L*m/2;
  function inCenter(r,c){var dx=ox+(c+.5)*m-ccx,dy=oy+(r+.5)*m-ccy;return Math.sqrt(dx*dx+dy*dy)<cr+m*.6}
  function dark(r,c){return r>=0&&c>=0&&r<n&&c<n&&mat[r][c]&&!qrArtIsEye(r,c,n)&&!inCenter(r,c)}

  ctx.fillStyle=ink;ctx.beginPath();
  for(var r=0;r<n;r++)for(var c=0;c<n;c++){
    if(!dark(r,c))continue;
    var x=ox+c*m,y=oy+r*m,cx=x+m/2,cy=y+m/2;
    if(shape==='smooth'){
      var rad=m*.48;
      ctx.moveTo(cx+rad,cy);ctx.arc(cx,cy,rad,0,Math.PI*2);
      if(dark(r,c+1)){ctx.rect(cx,cy-rad,m,rad*2)}
      if(dark(r+1,c)){ctx.rect(cx-rad,cy,rad*2,m)}
    }else if(shape==='tiles'){
      qrArtRR(ctx,x+m*.05,y+m*.05,m*.9,m*.9,m*.28);
    }else{
      var rd=m*.48;ctx.moveTo(cx+rd,cy);ctx.arc(cx,cy,rd,0,Math.PI*2);
    }
  }
  ctx.fill('nonzero');

  // العيون الثلاث
  [[0,0],[0,n-7],[n-7,0]].forEach(function(e,i){
    var x=ox+e[1]*m,y=oy+e[0]*m;
    ctx.beginPath();qrArtRR(ctx,x,y,7*m,7*m,2.3*m);qrArtRR(ctx,x+m,y+m,5*m,5*m,1.6*m);
    ctx.fillStyle=ink;ctx.fill('evenodd');
    ctx.beginPath();qrArtRR(ctx,x+2*m,y+2*m,3*m,3*m,1.1*m);ctx.fillStyle=i===1?pal.dot:pal.eye;ctx.fill();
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
  ctx.fillText(nm,W/2,72);
  ctx.direction='ltr';ctx.font='800 40px ui-monospace,Menlo,Consolas,monospace';
  var code=String(opts.code||''),tw=ctx.measureText(code).width+64,ty=730;
  ctx.beginPath();qrArtRR(ctx,(W-tw)/2,ty-38,tw,76,38);ctx.fillStyle='#ffffffcc';ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle=qrArtGrad(ctx,(W-tw)/2,0,(W+tw)/2,0,pal.ink);ctx.stroke();
  ctx.fillStyle=qrArtGrad(ctx,(W-tw)/2,0,(W+tw)/2,0,pal.ink);ctx.fillText(code,W/2,ty+2);
  ctx.direction='rtl';ctx.font='700 34px system-ui,Tahoma,"Noto Sans Arabic",sans-serif';ctx.fillStyle=pal.eye;
  ctx.fillText('صوّرني وأضفني 👋',W/2,826);
  ctx.font='800 28px system-ui,Tahoma,sans-serif';ctx.direction='ltr';
  ctx.fillStyle=qrArtGrad(ctx,W/2-90,0,W/2+90,0,pal.ink);ctx.fillText('Our chat',W/2,892);
  ctx.restore();
  return canvas;
}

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
  return {text:u,matrix:qrArtMatrix(u),name:nm,code:me?me.code:'',pal:pr.pal,shape:pr.shape,avatar:avatar,letter:(typeof initialOf==='function'?initialOf(nm):nm.charAt(0))};
}
function renderMyQrArt(force){
  var cv=$('myQrCanvas');if(!cv||!me||!me.code)return;
  var pr=qrArtPrefs(),src=(typeof getAvatar==='function')?getAvatar(me.code):'';
  var key=[qrArtUrl(),me.name||me.user||'',pr.pal.id,pr.shape.id,src].join('|');
  var lbl=$('qrStyleLbl');if(lbl)lbl.textContent=pr.pal.name+' · '+pr.shape.name;
  if(!force&&key===qrArtLast)return;
  qrArtLoadLib(function(ok){
    if(!ok){cv.classList.add('hidden');return}
    var real=/^data:image\/svg/i.test(src)?'':src;
    qrArtLoadAvatar(real,function(img){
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
    if(!blob){toast('ما قدرنا نجهز الصورة، جرب مرة ثانية.','err');return}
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
    toast('انحفظت صورة المربع ✓','ok');
  });
}
