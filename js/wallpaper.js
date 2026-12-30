/* =========================================================
   خلفية المحادثة: رسمات جاهزة، أو صورتك أنت (تبقى في هاتفك فقط)
   ========================================================= */
var WALL_KEY='ourchat_wall',WALL_IMG_KEY='ourchat_wall_img',WALL_DIM_KEY='ourchat_wall_dim';

function _wRand(seed){var s=seed||1;return function(){s=(s*16807)%2147483647;return s/2147483647}}
function _wSvg(body,defs){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1600" preserveAspectRatio="xMidYMid slice"><defs>'+(defs||'')+'</defs>'+body+'</svg>';
}
function _wGrad(id,stops,vert){
  return '<linearGradient id="'+id+'" x1="0" y1="0" x2="'+(vert===false?1:0)+'" y2="'+(vert===false?0:1)+'">'+stops.map(function(s,i){return '<stop offset="'+(i/(stops.length-1))+'" stop-color="'+s+'"/>'}).join('')+'</linearGradient>';
}
function _wStars(n,seed,color,maxR,yMax){
  var r=_wRand(seed),out='';
  for(var i=0;i<n;i++){out+='<circle cx="'+(r()*900).toFixed(1)+'" cy="'+(r()*(yMax||1600)).toFixed(1)+'" r="'+(0.6+r()*(maxR||2)).toFixed(2)+'" fill="'+color+'" opacity="'+(0.35+r()*0.6).toFixed(2)+'"/>'}
  return out;
}
var WALL_SCENES=[
  {id:'dunes',name:'كثبان الغروب',dark:false,svg:function(){
    return _wSvg(
      '<rect width="900" height="1600" fill="url(#sk)"/>'+
      '<circle cx="610" cy="760" r="150" fill="url(#sun)"/>'+
      '<path d="M0 980 Q220 860 430 950 T900 900 V1600 H0Z" fill="#f0a06a"/>'+
      '<path d="M0 1120 Q260 990 520 1100 T900 1060 V1600 H0Z" fill="#e0804f"/>'+
      '<path d="M0 1290 Q300 1170 600 1280 T900 1250 V1600 H0Z" fill="#c9653d"/>'+
      '<path d="M0 1450 Q350 1340 700 1440 T900 1420 V1600 H0Z" fill="#a84e30"/>'+
      '<g fill="none" stroke="#5b2a3a" stroke-width="5" stroke-linecap="round" opacity=".55"><path d="M210 420 q18 -16 36 0 q18 -16 36 0"/><path d="M300 360 q13 -11 26 0 q13 -11 26 0"/><path d="M160 500 q10 -9 20 0 q10 -9 20 0"/></g>',
      _wGrad('sk',['#5b3a8c','#c2549b','#ff8a6b','#ffc98a'])+'<radialGradient id="sun"><stop offset="0" stop-color="#fff3c4"/><stop offset=".6" stop-color="#ffd27a"/><stop offset="1" stop-color="#ffb25a" stop-opacity="0"/></radialGradient>');
  }},
  {id:'stars',name:'سماء الليل',dark:true,svg:function(){
    return _wSvg(
      '<rect width="900" height="1600" fill="url(#ng)"/>'+_wStars(220,7,'#ffffff',2.2,1250)+
      '<path d="M640 300 a110 110 0 1 0 90 190 a90 90 0 1 1 -90 -190z" fill="#ffe9a8"/>'+
      '<path d="M0 1300 L160 1150 L300 1260 L470 1080 L640 1250 L780 1140 L900 1220 V1600 H0Z" fill="#1d1a46"/>'+
      '<path d="M0 1400 L200 1290 L380 1390 L560 1270 L760 1380 L900 1330 V1600 H0Z" fill="#141233"/>',
      _wGrad('ng',['#0b0a2a','#1d1d5c','#3b2f78']));
  }},
  {id:'waves',name:'أمواج',dark:false,svg:function(){
    var w='';var cols=['#7fd3f0','#4fb6e3','#2b93cf','#1a6fb0','#11508a'];
    cols.forEach(function(c,i){var y=820+i*150;w+='<path d="M0 '+y+' Q112 '+(y-50)+' 225 '+y+' T450 '+y+' T675 '+y+' T900 '+y+' V1600 H0Z" fill="'+c+'"/>'});
    return _wSvg('<rect width="900" height="1600" fill="url(#wb)"/><circle cx="230" cy="380" r="90" fill="#fff6c9" opacity=".9"/>'+
      '<g fill="#ffffff" opacity=".8"><ellipse cx="620" cy="300" rx="110" ry="34"/><ellipse cx="680" cy="280" rx="70" ry="40"/><ellipse cx="300" cy="560" rx="90" ry="26"/></g>'+w+
      '<g fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"><path d="M120 1000 q30 -14 60 0"/><path d="M560 1160 q30 -14 60 0"/><path d="M320 1320 q30 -14 60 0"/></g>',
      _wGrad('wb',['#bfe9ff','#e8f8ff']));
  }},
  {id:'sakura',name:'زهر',dark:false,svg:function(){
    var r=_wRand(11),fl='';
    function flower(x,y,s,c){var p='';for(var k=0;k<5;k++){var a=k*72;p+='<ellipse cx="'+x+'" cy="'+(y-s*.55)+'" rx="'+(s*.38)+'" ry="'+(s*.55)+'" fill="'+c+'" transform="rotate('+a+' '+x+' '+y+')"/>'}return p+'<circle cx="'+x+'" cy="'+y+'" r="'+(s*.18)+'" fill="#ffd56b"/>'}
    [[620,260,46],[700,400,38],[520,420,34],[760,560,42],[430,300,30],[820,300,32],[600,600,30]].forEach(function(f){fl+=flower(f[0],f[1],f[2],r()>.5?'#ffb7cf':'#ff9fbf')});
    for(var i=0;i<26;i++){var x=r()*900,y=500+r()*1100;fl+='<ellipse cx="'+x.toFixed(0)+'" cy="'+y.toFixed(0)+'" rx="9" ry="6" fill="#ffb7cf" opacity=".7" transform="rotate('+(r()*180).toFixed(0)+' '+x.toFixed(0)+' '+y.toFixed(0)+')"/>'}
    return _wSvg('<rect width="900" height="1600" fill="url(#pk)"/>'+
      '<path d="M900 120 C760 200 640 260 520 420 M700 230 C690 320 720 420 760 560 M600 300 C560 280 470 280 430 300 M640 280 C640 400 610 500 600 600" fill="none" stroke="#6b3b3b" stroke-width="16" stroke-linecap="round"/>'+fl,
      _wGrad('pk',['#ffe3ee','#fff7fa','#ffeef5']));
  }},
  {id:'city',name:'مدينة الليل',dark:true,svg:function(){
    var r=_wRand(5),b='',win='';
    var xs=[[0,140,520],[130,110,620],[230,90,760],[310,60,980],[360,130,700],[480,40,1180],[510,120,820],[620,100,640],[710,120,760],[820,90,580]];
    xs.forEach(function(t){var x=t[0],w=t[1],h=t[2],y=1600-h;b+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="#1b1840"/>';
      for(var yy=y+30;yy<1560;yy+=44)for(var xx=x+14;xx<x+w-14;xx+=28)if(r()>.55)win+='<rect x="'+xx+'" y="'+yy+'" width="12" height="18" rx="2" fill="'+(r()>.5?'#ffd66b':'#8fd3ff')+'" opacity=".8"/>'});
    b+='<path d="M500 420 L505 260 L510 420Z" fill="#1b1840"/>';
    return _wSvg('<rect width="900" height="1600" fill="url(#cg)"/>'+_wStars(90,3,'#ffffff',1.6,700)+'<circle cx="200" cy="300" r="60" fill="#ffe9b0" opacity=".9"/>'+b+win,
      _wGrad('cg',['#1a1446','#4b2a7a','#c2549b','#ff9a6b']));
  }},
  {id:'space',name:'فضاء',dark:true,svg:function(){
    return _wSvg('<rect width="900" height="1600" fill="url(#spg)"/>'+_wStars(260,9,'#ffffff',2.2)+
      '<circle cx="660" cy="420" r="150" fill="url(#pl1)"/><ellipse cx="660" cy="420" rx="250" ry="48" fill="none" stroke="#ffd59a" stroke-width="14" opacity=".75" transform="rotate(-18 660 420)"/>'+
      '<circle cx="220" cy="1150" r="90" fill="url(#pl2)"/><circle cx="420" cy="760" r="30" fill="#7fe0c8"/>'+
      '<path d="M120 300 l10 -30 l10 30 l30 10 l-30 10 l-10 30 l-10 -30 l-30 -10z" fill="#fff" opacity=".85"/>',
      _wGrad('spg',['#0b0620','#2a1050','#4a1a6b','#0d0a2e'])+
      '<radialGradient id="pl1" cx=".35" cy=".35"><stop offset="0" stop-color="#ffb3c7"/><stop offset="1" stop-color="#8e3fd1"/></radialGradient>'+
      '<radialGradient id="pl2" cx=".35" cy=".35"><stop offset="0" stop-color="#9be7ff"/><stop offset="1" stop-color="#2459c9"/></radialGradient>');
  }},
  {id:'blobs',name:'ألوان',dark:false,svg:function(){
    var c=[['#ff9a62',180,260,360],['#e05cff',700,520,380],['#5cc8ff',220,980,400],['#43e0c0',720,1300,360],['#ffd166',480,780,300]],d='',g='';
    c.forEach(function(b,i){d+='<radialGradient id="b'+i+'"><stop offset="0" stop-color="'+b[0]+'" stop-opacity=".85"/><stop offset="1" stop-color="'+b[0]+'" stop-opacity="0"/></radialGradient>';g+='<circle cx="'+b[1]+'" cy="'+b[2]+'" r="'+b[3]+'" fill="url(#b'+i+')"/>'});
    return _wSvg('<rect width="900" height="1600" fill="#fff8f3"/>'+g,d);
  }},
  {id:'chat',name:'فقاعات شات',dark:false,svg:function(){
    var r=_wRand(21),s='',cols=['#ff7eb6','#5cc8ff','#ffd166','#8ee07a','#b388ff'];
    for(var i=0;i<34;i++){
      var x=(i%5)*190+40+r()*60,y=Math.floor(i/5)*230+40+r()*80,c=cols[Math.floor(r()*cols.length)],t=Math.floor(r()*4),rot=(r()*30-15).toFixed(0);
      var g='<g transform="translate('+x.toFixed(0)+' '+y.toFixed(0)+') rotate('+rot+')" opacity=".55">';
      if(t===0)g+='<rect width="96" height="62" rx="22" fill="'+c+'"/><path d="M22 60 l-6 22 l26 -22z" fill="'+c+'"/><g fill="#fff"><circle cx="30" cy="31" r="6"/><circle cx="48" cy="31" r="6"/><circle cx="66" cy="31" r="6"/></g>';
      else if(t===1)g+='<path d="M48 78 C-10 40 10 0 48 22 C86 0 106 40 48 78z" fill="'+c+'"/>';
      else if(t===2)g+='<rect width="90" height="62" rx="10" fill="'+c+'"/><path d="M4 6 L45 38 L86 6" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>';
      else g+='<circle cx="40" cy="40" r="38" fill="'+c+'"/><circle cx="28" cy="34" r="5" fill="#fff"/><circle cx="52" cy="34" r="5" fill="#fff"/><path d="M24 50 q16 14 32 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
      s+=g+'</g>';
    }
    return _wSvg('<rect width="900" height="1600" fill="#e9f6ee"/>'+s);
  }}
];
function wallSceneUrl(id){
  var sc=WALL_SCENES.find(function(x){return x.id===id});if(!sc)return '';
  if(!sc._url)sc._url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(sc.svg());
  return sc._url;
}
function getWall(){try{return localStorage.getItem(WALL_KEY)||''}catch(e){return ''}}
function getWallDim(){var v=parseInt((function(){try{return localStorage.getItem(WALL_DIM_KEY)}catch(e){return null}})(),10);return isNaN(v)?(getWall()==='photo'?20:0):Math.max(0,Math.min(70,v))}
function applyWallpaper(){
  var d=document.documentElement,id=getWall(),url='';
  if(id==='photo'){try{url=localStorage.getItem(WALL_IMG_KEY)||''}catch(e){}}
  else if(id)url=wallSceneUrl(id);
  if(!url){d.classList.remove('has-wall');d.style.removeProperty('--chat-wall');d.style.removeProperty('--chat-wall-dim');return}
  d.style.setProperty('--chat-wall','url("'+url.replace(/"/g,'%22')+'")');
  d.style.setProperty('--chat-wall-dim','rgba(0,0,0,'+(getWallDim()/100)+')');
  d.classList.add('has-wall');
}
function setWall(id){
  try{if(id)localStorage.setItem(WALL_KEY,id);else localStorage.removeItem(WALL_KEY)}catch(e){}
  applyWallpaper();renderWallSection();
}
function setWallDim(v){try{localStorage.setItem(WALL_DIM_KEY,String(v))}catch(e){}applyWallpaper();var l=$('wallDimVal');if(l)l.textContent=(typeof arDigits==='function'?arDigits(v):v)+'٪'}
function clearWallpaper(){try{[WALL_KEY,WALL_IMG_KEY,WALL_DIM_KEY].forEach(function(k){localStorage.removeItem(k)})}catch(e){}applyWallpaper()}
function pickWallPhoto(){var i=$('wallFile');if(i){i.value='';i.click()}}
function onWallFile(input){
  var f=input.files&&input.files[0];if(!f)return;
  if(!/^image\//.test(f.type)){toast('اختر صورة','err');return}
  var rd=new FileReader();
  rd.onload=function(){
    var img=new Image();
    img.onload=function(){
      var max=1280,sc=Math.min(1,max/Math.max(img.width,img.height)),w=Math.round(img.width*sc),h=Math.round(img.height*sc);
      var cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').drawImage(img,0,0,w,h);
      var q=.82,url=cv.toDataURL('image/jpeg',q);
      while(url.length>1400000&&q>.4){q-=.12;url=cv.toDataURL('image/jpeg',q)}
      try{localStorage.setItem(WALL_IMG_KEY,url);localStorage.setItem(WALL_KEY,'photo')}
      catch(e){toast('الصورة كبيرة على ذاكرة الهاتف، جرّب صورة أخرى','err');return}
      applyWallpaper();renderWallSection();toast('أصبحت صورتك خلفية المحادثة ✓','ok');
    };
    img.onerror=function(){toast('لم نستطع فتح الصورة','err')};
    img.src=rd.result;
  };
  rd.readAsDataURL(f);
}
function renderWallSection(){
  var row=$('wallRow');if(!row)return;
  var cur=getWall(),ph='';try{ph=localStorage.getItem(WALL_IMG_KEY)||''}catch(e){}
  var cards=[{id:'',name:'نقشة الثيم'}].concat(WALL_SCENES.map(function(s){return {id:s.id,name:s.name}}));
  var h=cards.map(function(c){
    var bg=c.id?'background-image:url(&quot;'+wallSceneUrl(c.id)+'&quot;)':'';
    return '<button type="button" class="wall-card'+(cur===c.id?' on':'')+'" onclick="setWall('+jsq(c.id)+')" aria-pressed="'+(cur===c.id)+'" aria-label="'+esc(c.name)+'"><span class="wall-prev'+(c.id?'':' wall-theme')+'" style="'+bg+'"></span><span class="wl-name">'+esc(c.name)+'</span></button>';
  }).join('');
  h+='<button type="button" class="wall-card'+(cur==='photo'?' on':'')+'" onclick="'+(ph&&cur!=='photo'?'setWall(\'photo\')':'pickWallPhoto()')+'" aria-pressed="'+(cur==='photo')+'" aria-label="صورتك"><span class="wall-prev wall-photo" style="'+(ph?'background-image:url(&quot;'+ph+'&quot;)':'')+'">'+(ph?'':'📷')+'</span><span class="wl-name">'+(ph?'صورتك':'ضع صورتك')+'</span></button>';
  row.innerHTML=h;
  var dimRow=$('wallDimRow');if(dimRow)dimRow.classList.toggle('hidden',!cur);
  var dimIn=$('wallDim');if(dimIn)dimIn.value=getWallDim();
  var l=$('wallDimVal');if(l)l.textContent=(typeof arDigits==='function'?arDigits(getWallDim()):getWallDim())+'٪';
  var ch=$('wallChangePhoto');if(ch)ch.classList.toggle('hidden',!(ph&&cur==='photo'));
}
applyWallpaper();
