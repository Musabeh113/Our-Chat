/* ===== تنبيه الصلاة: وقت الأذان والإقامة =====
   الأوقات تنحسب في الجوال نفسه (زاوية الفجر والعشاء ١٨٫٢ مثل الإمارات، مع تعديل دقائق بسيط)،
   فما يرتفع موقعك لأي مكان. التنبيه يعمل والتطبيق مفتوح أو في الخلفية. الإعدادات لهذا الجوال فقط. */
var PRAYER_KEY='ourchat_prayer';
var PRAYER_CITIES=[
  {id:'auh',name:'أبوظبي',lat:24.4539,lng:54.3773},
  {id:'dxb',name:'دبي',lat:25.2048,lng:55.2708},
  {id:'shj',name:'الشارقة',lat:25.3463,lng:55.4209},
  {id:'ajm',name:'عجمان',lat:25.4052,lng:55.5136},
  {id:'uaq',name:'أم القيوين',lat:25.5647,lng:55.5552},
  {id:'rak',name:'رأس الخيمة',lat:25.8007,lng:55.9762},
  {id:'fuj',name:'الفجيرة',lat:25.1288,lng:56.3265},
  {id:'ain',name:'العين',lat:24.2075,lng:55.7447}
];
var PRAYER_LIST=[
  {id:'fajr',name:'الفجر',iq:25},
  {id:'sunrise',name:'الشروق',iq:0},
  {id:'dhuhr',name:'الظهر',iq:20},
  {id:'asr',name:'العصر',iq:20},
  {id:'maghrib',name:'المغرب',iq:5},
  {id:'isha',name:'العشاء',iq:20}
];
/* تعديل الدقائق اللي يطابق تقويم الإمارات المنشور */
var PRAYER_ADJ={fajr:0,sunrise:-3,dhuhr:3,asr:1,maghrib:3,isha:0};

function getPrayerPrefs(){
  var p=null;try{p=JSON.parse(lsGet(PRAYER_KEY)||'null')}catch(e){}
  p=p||{};
  if(typeof p.on!=='boolean')p.on=false;
  if(!p.city)p.city='dxb';
  if(typeof p.adhan!=='boolean')p.adhan=true;
  if(typeof p.iqama!=='boolean')p.iqama=true;
  p.iq=p.iq||{};
  PRAYER_LIST.forEach(function(x){if(x.iq&&typeof p.iq[x.id]!=='number')p.iq[x.id]=x.iq});
  return p;
}
function savePrayerPrefs(p){lsSet(PRAYER_KEY,JSON.stringify(p))}
function prayerPlace(p){
  if(p.city==='here'&&typeof p.lat==='number')return {name:'موقعي',lat:p.lat,lng:p.lng,tz:-new Date().getTimezoneOffset()/60};
  var c=PRAYER_CITIES.find(function(x){return x.id===p.city})||PRAYER_CITIES[1];
  return {name:c.name,lat:c.lat,lng:c.lng,tz:4};
}
/* حساب الأوقات بالساعات (عشري) لتاريخ معيّن */
function calcPrayerTimes(date,lat,lng,tz){
  var D2R=Math.PI/180,R2D=180/Math.PI;
  var y=date.getFullYear(),m=date.getMonth()+1,d=date.getDate();
  if(m<=2){y--;m+=12}
  var A=Math.floor(y/100),B=2-A+Math.floor(A/4);
  var jd=Math.floor(365.25*(y+4716))+Math.floor(30.6001*(m+1))+d+B-1524.5-lng/(15*24);
  function sun(j){
    var D=j-2451545,g=(357.529+0.98560028*D)%360,q=(280.459+0.98564736*D)%360;
    var L=(q+1.915*Math.sin(g*D2R)+0.020*Math.sin(2*g*D2R))%360,e=23.439-0.00000036*D;
    var RA=Math.atan2(Math.cos(e*D2R)*Math.sin(L*D2R),Math.cos(L*D2R))*R2D/15;RA=((RA%24)+24)%24;
    var eqt=q/15-RA;eqt=eqt-24*Math.round(eqt/24);
    return {decl:Math.asin(Math.sin(e*D2R)*Math.sin(L*D2R))*R2D,eqt:eqt};
  }
  function noon(t){var x=12-sun(jd+t).eqt;return ((x%24)+24)%24}
  function angleTime(a,t,before){
    var dc=sun(jd+t).decl,n=noon(t);
    var v=(-Math.sin(a*D2R)-Math.sin(dc*D2R)*Math.sin(lat*D2R))/(Math.cos(dc*D2R)*Math.cos(lat*D2R));
    var h=Math.acos(Math.max(-1,Math.min(1,v)))*R2D/15;return n+(before?-h:h);
  }
  function asr(t){var dc=sun(jd+t).decl;return angleTime(-Math.atan(1/(1+Math.tan(Math.abs(lat-dc)*D2R)))*R2D,t)}
  var t={fajr:5,sunrise:6,dhuhr:12,asr:13,maghrib:18,isha:18};
  for(var i=0;i<2;i++){
    var p={};for(var k in t)p[k]=t[k]/24;
    t={fajr:angleTime(18.2,p.fajr,true),sunrise:angleTime(0.833,p.sunrise,true),dhuhr:noon(p.dhuhr),asr:asr(p.asr),maghrib:angleTime(0.833,p.maghrib),isha:angleTime(18.2,p.isha)};
  }
  var out={};for(var k2 in t)out[k2]=t[k2]+tz-lng/15+(PRAYER_ADJ[k2]||0)/60;
  return out;
}
/* أوقات يوم معيّن كتواريخ حقيقية: الأذان والإقامة */
function prayerDay(date,p){
  var pl=prayerPlace(p),h=calcPrayerTimes(date,pl.lat,pl.lng,pl.tz);
  var base=new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime();
  /* الساعات محسوبة بتوقيت المكان؛ نحوّلها لتوقيت الجوال */
  var shift=(-new Date(base).getTimezoneOffset()/60)-pl.tz;
  return PRAYER_LIST.map(function(x){
    var mins=Math.round((h[x.id]+shift)*60);
    var at=base+mins*60000;
    return {id:x.id,name:x.name,at:at,iqAt:x.iq?at+(p.iq[x.id]||0)*60000:0};
  });
}
function prayerFmt(ts){
  var d=new Date(ts),H=d.getHours(),M=d.getMinutes(),pm=H>=12,h12=H%12||12;
  var s=h12+':'+(M<10?'0':'')+M+' '+(UI_LANG==='en'?(pm?'PM':'AM'):UI_LANG==='am'?(pm?'ከሰዓት':'ጥዋት'):(pm?'م':'ص'));
  return typeof arDigits==='function'?arDigits(s):s;
}
/* الصلاة الجاية (بدون الشروق) */
function nextPrayer(p,now){
  now=now||Date.now();
  var today=prayerDay(new Date(now),p).filter(function(x){return x.id!=='sunrise'});
  for(var i=0;i<today.length;i++)if(today[i].at>now)return today[i];
  var tm=new Date(now);tm.setDate(tm.getDate()+1);
  return prayerDay(tm,p)[0];
}

/* ===== التنبيه ===== */
var prayerTimer=null;
function prayerFiredKey(id,kind,at){return 'pr_'+id+'_'+kind+'_'+Math.floor(at/60000)}
function prayerAlert(x,kind){
  var title=kind==='iq'?('حان وقت إقامة صلاة '+x.name):('حان وقت أذان '+x.name);
  var body=kind==='iq'?'قوموا إلى الصلاة 🕌':('الإقامة '+prayerFmt(x.iqAt)+' 🕌');
  try{tone(659.25,0,0.6,0.16);tone(783.99,0.35,0.6,0.14);tone(987.77,0.7,0.9,0.12)}catch(e){}
  if(document.visibilityState==='visible'){
    toast('🕌 '+title,'ok',{ms:9000});
  }else{
    try{
      if('Notification' in window&&Notification.permission==='granted'){
        title=appWords(title);
        var opts={body:appWords(body),tag:'prayer_'+x.id+'_'+kind,icon:'./icons/icon-192.png'};
        if(navigator.serviceWorker&&navigator.serviceWorker.ready){
          navigator.serviceWorker.ready.then(function(r){r.showNotification(title,opts)}).catch(function(){new Notification(title,opts)});
        }else new Notification(title,opts);
      }
    }catch(e){}
  }
}
function prayerTick(){
  var p=getPrayerPrefs();if(!p.on)return;
  var now=Date.now(),list=prayerDay(new Date(now),p);
  list.forEach(function(x){
    if(x.id==='sunrise')return;
    [['ad',x.at,p.adhan],['iq',x.iqAt,p.iqama]].forEach(function(e){
      if(!e[2]||!e[1])return;
      /* نرن بس لو الوقت دخل قبل أقل من ٣ دقايق، عشان ما يرن لصلاة فاتت */
      if(now>=e[1]&&now-e[1]<3*60000){
        var k=prayerFiredKey(x.id,e[0],e[1]);
        if(!lsGet(k)){lsSet(k,'1');prayerAlert(x,e[0])}
      }
    });
  });
  updatePrayerPill();
}
/* تنبيه الصلاة إضافة اختيارية: ما تبان في «حسابي» إلا لمن يضيفها من المتجر */
var PRAYER_ADDON_KEY='ourchat_addon_prayer';
function prayerAddonOn(){
  if(lsGet(PRAYER_ADDON_KEY)==='1')return true;
  /* اللي شغّله قبل لا يصير إضافة، نخليه عنده */
  if(getPrayerPrefs().on){lsSet(PRAYER_ADDON_KEY,'1');return true}
  return false;
}
function addPrayerAddon(){
  lsSet(PRAYER_ADDON_KEY,'1');
  renderPrayerSection();
  if(typeof renderStoreAddons==='function')renderStoreAddons();
  toast('🕌 أُضيف تنبيه الصلاة. تجده في «حسابي»','ok',{action:'افتح',onAction:openPrayerInProfile});
}
async function removePrayerAddon(){
  var ok=(typeof uiConfirm==='function')?await uiConfirm('هل تريد إزالة تنبيه الصلاة؟','يختفي من «حسابي» ويتوقف التنبيه. يمكنك إعادته من المتجر متى شئت.','أزله',true,'close'):true;
  if(!ok)return;
  var p=getPrayerPrefs();p.on=false;savePrayerPrefs(p);
  lsDel(PRAYER_ADDON_KEY);
  startPrayerWatch();renderPrayerSection();
  if(typeof renderStoreAddons==='function')renderStoreAddons();
  toast('أزلنا تنبيه الصلاة','ok');
}
function openPrayerInProfile(){
  if(typeof hideModal==='function')hideModal('starsThemeModal');
  if(typeof toggleMyProfile==='function')toggleMyProfile(true,'settings');
  setTimeout(function(){var s=$('prayerSec');if(s&&s.scrollIntoView)s.scrollIntoView({behavior:'smooth',block:'start'})},250);
}
function startPrayerWatch(){
  if(prayerTimer){clearInterval(prayerTimer);prayerTimer=null}
  var p=getPrayerPrefs();
  updatePrayerPill();
  if(!p.on||!prayerAddonOn())return;
  prayerTimer=setInterval(prayerTick,20000);
  prayerTick();
}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')prayerTick()});

/* شارة صغيرة فيها الصلاة الجاية */
function updatePrayerPill(){
  var el=$('prayerNext');if(!el)return;
  var p=getPrayerPrefs();
  if(!p.on){el.classList.add('hidden');return}
  var n=nextPrayer(p);
  el.textContent='🕌 '+n.name+' '+prayerFmt(n.at);
  el.classList.remove('hidden');
}

/* ===== الإعدادات في «حسابي» ===== */
function setPrayerOn(on){
  var p=getPrayerPrefs();p.on=!!on;savePrayerPrefs(p);
  renderPrayerSection();startPrayerWatch();
  if(on){
    toast('🕌 شغّلنا تنبيه الصلاة','ok');
    try{if('Notification' in window&&Notification.permission==='default')Notification.requestPermission().catch(function(){})}catch(e){}
  }
}
function setPrayerCity(v){
  var p=getPrayerPrefs();
  if(v==='here'){
    if(!navigator.geolocation){toast('هاتفك لا يعطي الموقع، اختر مدينتك','err');renderPrayerSection();return}
    navigator.geolocation.getCurrentPosition(function(pos){
      var q=getPrayerPrefs();q.city='here';q.lat=Math.round(pos.coords.latitude*100)/100;q.lng=Math.round(pos.coords.longitude*100)/100;
      savePrayerPrefs(q);renderPrayerSection();startPrayerWatch();toast('أخذنا موقعك التقريبي، ويبقى في هاتفك فقط ✓','ok');
    },function(){toast('لم نستطع أخذ موقعك، اختر مدينتك','err');renderPrayerSection()},{timeout:15000,maximumAge:3600000});
    return;
  }
  p.city=v;delete p.lat;delete p.lng;savePrayerPrefs(p);renderPrayerSection();startPrayerWatch();
}
function setPrayerKind(kind,on){var p=getPrayerPrefs();p[kind]=!!on;savePrayerPrefs(p);renderPrayerSection()}
function setPrayerIq(id,v){var p=getPrayerPrefs();p.iq[id]=Math.max(0,Math.min(60,parseInt(v,10)||0));savePrayerPrefs(p);renderPrayerSection()}
function renderPrayerSection(){
  var sec=$('prayerSec');if(sec)sec.classList.toggle('hidden',!prayerAddonOn());
  var box=$('prayerBox');if(!box)return;
  var p=getPrayerPrefs();
  var tg=$('prayerToggle');if(tg)tg.checked=p.on;
  if(!p.on){box.innerHTML='';box.classList.add('hidden');return}
  box.classList.remove('hidden');
  var opts=PRAYER_CITIES.map(function(c){return '<option value="'+c.id+'"'+(p.city===c.id?' selected':'')+'>'+esc(c.name)+'</option>'}).join('')
    +'<option value="here"'+(p.city==='here'?' selected':'')+'>📍 موقعي</option>';
  var list=prayerDay(new Date(),p),nx=nextPrayer(p);
  var rows=list.map(function(x){
    var iqSel='';
    if(x.iqAt){
      var o='';[5,10,15,20,25,30,35,40].forEach(function(n){o+='<option value="'+n+'"'+(p.iq[x.id]===n?' selected':'')+'>'+(typeof arDigits==='function'?arDigits(n):n)+' د</option>'});
      if([5,10,15,20,25,30,35,40].indexOf(p.iq[x.id])<0)o+='<option value="'+p.iq[x.id]+'" selected>'+p.iq[x.id]+' د</option>';
      iqSel='<select class="pr-iqsel" aria-label="الإقامة بعد الأذان بكم دقيقة لصلاة '+esc(x.name)+'" onchange="setPrayerIq('+jsq(x.id)+',this.value)">'+o+'</select>';
    }
    return '<div class="pr-row'+(nx&&nx.id===x.id&&new Date(nx.at).getDate()===new Date(x.at).getDate()?' next':'')+(x.id==='sunrise'?' sun':'')+'">'
      +'<span class="pr-name">'+esc(x.name)+'</span>'
      +'<span class="pr-time">'+prayerFmt(x.at)+'</span>'
      +'<span class="pr-iq">'+(x.iqAt?('إقامة '+prayerFmt(x.iqAt)):'')+'</span>'
      +'<span class="pr-iqset">'+iqSel+'</span></div>';
  }).join('');
  box.innerHTML='<div class="set-row"><div class="sr-txt">المدينة</div><select class="pr-city" aria-label="المدينة" onchange="setPrayerCity(this.value)">'+opts+'</select></div>'
    +'<div class="pr-table">'+rows+'</div>'
    +'<div class="look-hint" style="margin-top:6px">رقم الإقامة: كم دقيقة بعد الأذان. عدّله حسب مسجدك. الأوقات محسوبة في هاتفك، وقد تختلف دقيقة عن تقويم الأوقاف.</div>'
    +'<div class="set-row"><div class="sr-txt">تنبيه الأذان</div><label class="switch" aria-label="تنبيه الأذان"><input type="checkbox"'+(p.adhan?' checked':'')+' onchange="setPrayerKind(\'adhan\',this.checked)"><span></span></label></div>'
    +'<div class="set-row"><div class="sr-txt">تنبيه الإقامة</div><label class="switch" aria-label="تنبيه الإقامة"><input type="checkbox"'+(p.iqama?' checked':'')+' onchange="setPrayerKind(\'iqama\',this.checked)"><span></span></label></div>'
    +'<div class="look-hint">يصلك التنبيه والتطبيق مفتوح أو في الخلفية. إذا أغلقته بالكامل، فلن يصل حاليًا.</div>';
}
/* بطاقة الإضافة في المتجر */
function renderStoreAddons(){
  var on=prayerAddonOn();
  var html='<div class="shop-perk-card" style="cursor:default">'
    +'<div style="display:flex;align-items:center;gap:10px;min-width:0">'
    +'<span style="font-size:calc(24px*var(--fs));flex:0 0 auto">🕌</span>'
    +'<div style="min-width:0"><div style="font-weight:700;font-size:calc(15.5px*var(--fs))">تنبيه الصلاة</div><div style="font-size:calc(13px*var(--fs));color:var(--sub);margin-top:2px">أوقات الأذان والإقامة لمدن الإمارات، ويظهر في «حسابي»</div></div>'
    +'</div>'
    +(on?'<span style="display:flex;gap:6px;flex:0 0 auto"><button type="button" class="m-btn tonal sm" onclick="openPrayerInProfile()">افتح</button><button type="button" class="m-btn ghost sm" onclick="removePrayerAddon()">أزل</button></span>'
        :'<button type="button" class="m-btn sm" style="flex:0 0 auto" onclick="addPrayerAddon()">أضف (مجاني)</button>')
    +'</div>';
  ['storeAddonsList','storeFeaturesList'].forEach(function(id){var box=$(id);if(box)box.innerHTML=html;});
}
startPrayerWatch();
