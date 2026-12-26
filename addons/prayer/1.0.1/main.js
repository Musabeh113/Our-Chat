/* The prayer alert: when it is time for the adhan, and for the iqama.
   The times are worked out on this phone (18.2 degrees for Fajr and Isha as in the Emirates, and a few minutes added to match its published
   calendar), so where someone is goes nowhere. It alerts while the app is open or in the background. Its settings are for this phone only. */
const CITIES=[
  ['auh','أبوظبي',24.4539,54.3773],['dxb','دبي',25.2048,55.2708],['shj','الشارقة',25.3463,55.4209],['ajm','عجمان',25.4052,55.5136],
  ['uaq','أم القيوين',25.5647,55.5552],['rak','رأس الخيمة',25.8007,55.9762],['fuj','الفجيرة',25.1288,56.3265],['ain','العين',24.2075,55.7447]
];
// iq: minutes from the adhan to the iqama, until someone sets their own. fix: minutes to match the calendar. Maghrib is when a fast ends, so it
// may come a minute after the calendar but never before it: checked against the months published for Dubai and Abu Dhabi in 2025 and 2026.
const LIST=[
  {id:'fajr',name:'الفجر',iq:25,fix:0},{id:'sunrise',name:'الشروق',iq:0,fix:-3},{id:'dhuhr',name:'الظهر',iq:20,fix:3},
  {id:'asr',name:'العصر',iq:20,fix:1},{id:'maghrib',name:'المغرب',iq:5,fix:3.4},{id:'isha',name:'العشاء',iq:20,fix:0}
];
const EVERY=20000,LATE=3*60000;     // a prayer that came in more than three minutes ago is not alerted any more
const STAY=10*60000;                // how long the strip says that it is time for Maghrib

function prefs(ctx){
  const p=ctx.get({on:false,city:'dxb',adhan:true,iqama:true,left:true}),iq={};
  LIST.forEach(x=>{if(x.iq)iq[x.id]=x.iq});
  p.iq=Object.assign(iq,p.iq);
  return p;
}
// Until v126 this was a part of the app, with notes of its own on the phone: what was set there goes on here.
function takeOver(ctx){
  const old=lsGet('ourchat_prayer'),rang=[];
  if(old&&!ctx.get({}).city)try{ctx.set(JSON.parse(old))}catch(e){}
  lsDel('ourchat_prayer');lsDel('ourchat_addon_prayer');
  Object.keys(localStorage).forEach(k=>{
    const m=/^pr_([a-z]+)_(ad|iq)_(\d+)$/.exec(k);if(!m)return;     // one for every alert there ever was
    if(Date.now()-m[3]*60000<10*60000)rang.push(m[1]+m[2]+m[3]);
    lsDel(k);
  });
  if(rang.length)ctx.set({rang});
}

/* ---------- the times ---------- */
// The hours of a day, in decimals, for a place
function hours(date,lat,lng,tz){
  const D2R=Math.PI/180,R2D=180/Math.PI;
  let y=date.getFullYear(),m=date.getMonth()+1;const d=date.getDate();
  if(m<=2){y--;m+=12}
  const A=Math.floor(y/100),B=2-A+Math.floor(A/4);
  const jd=Math.floor(365.25*(y+4716))+Math.floor(30.6001*(m+1))+d+B-1524.5-lng/(15*24);
  const sun=j=>{
    const D=j-2451545,g=(357.529+0.98560028*D)%360,q=(280.459+0.98564736*D)%360;
    const L=(q+1.915*Math.sin(g*D2R)+0.020*Math.sin(2*g*D2R))%360,e=23.439-0.00000036*D;
    let RA=Math.atan2(Math.cos(e*D2R)*Math.sin(L*D2R),Math.cos(L*D2R))*R2D/15;RA=((RA%24)+24)%24;
    const eqt=q/15-RA;
    return {decl:Math.asin(Math.sin(e*D2R)*Math.sin(L*D2R))*R2D,eqt:eqt-24*Math.round(eqt/24)};
  };
  const noon=t=>{const x=12-sun(jd+t).eqt;return ((x%24)+24)%24};
  const angle=(a,t,before)=>{
    const dc=sun(jd+t).decl,v=(-Math.sin(a*D2R)-Math.sin(dc*D2R)*Math.sin(lat*D2R))/(Math.cos(dc*D2R)*Math.cos(lat*D2R));
    const h=Math.acos(Math.max(-1,Math.min(1,v)))*R2D/15;return noon(t)+(before?-h:h);
  };
  const asr=t=>angle(-Math.atan(1/(1+Math.tan(Math.abs(lat-sun(jd+t).decl)*D2R)))*R2D,t);
  let t={fajr:5,sunrise:6,dhuhr:12,asr:13,maghrib:18,isha:18};
  for(let i=0;i<2;i++){
    const p={};for(const k in t)p[k]=t[k]/24;
    t={fajr:angle(18.2,p.fajr,true),sunrise:angle(0.833,p.sunrise,true),dhuhr:noon(p.dhuhr),asr:asr(p.asr),maghrib:angle(0.833,p.maghrib),isha:angle(18.2,p.isha)};
  }
  LIST.forEach(x=>{t[x.id]+=tz-lng/15+x.fix/60});
  return t;
}
// The same as real moments: the adhan and the iqama
function day(date,p){
  let c=CITIES.find(x=>x[0]===p.city)||CITIES[1],lat=c[2],lng=c[3],tz=4;
  if(p.city==='here'&&typeof p.lat==='number'){lat=p.lat;lng=p.lng;tz=-new Date().getTimezoneOffset()/60}
  const h=hours(date,lat,lng,tz),base=new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime();
  const shift=-new Date(base).getTimezoneOffset()/60-tz;     // from the clock of the place to the clock of the phone
  return LIST.map(x=>{
    const at=base+Math.round((h[x.id]+shift)*60)*60000;
    return {id:x.id,name:x.name,at,iqAt:x.iq?at+(p.iq[x.id]||0)*60000:0};
  });
}
function next(p){
  const now=Date.now(),t=day(new Date(now),p).find(x=>x.id!=='sunrise'&&x.at>now);
  if(t)return t;
  const tm=new Date(now);tm.setDate(tm.getDate()+1);
  return day(tm,p)[0];
}
function clock(ts){
  const d=new Date(ts),H=d.getHours(),M=d.getMinutes(),pm=H>=12;
  return arDigits((H%12||12)+':'+(M<10?'0':'')+M+' '+(UI_LANG==='en'?(pm?'PM':'AM'):UI_LANG==='am'?(pm?'ከሰዓት':'ጥዋት'):(pm?'م':'ص')));
}

/* ---------- the alert ---------- */
function alertFor(x,kind,ctx){
  const title=(kind==='iq'?'حان وقت إقامة صلاة ':'حان وقت أذان ')+x.name;
  tone(659.25,0,0.6,0.16);tone(783.99,0.35,0.6,0.14);tone(987.77,0.7,0.9,0.12);
  if(document.visibilityState==='visible'){ctx.toast('🕌 '+title,'ok',{ms:9000});return}
  if(!('Notification' in window)||Notification.permission!=='granted')return;
  const say=ctx.t(title),opts={body:ctx.t(kind==='iq'?'قوموا إلى الصلاة 🕌':'الإقامة '+clock(x.iqAt)+' 🕌'),tag:'prayer_'+x.id+'_'+kind,icon:'./icons/icon-192.png'};
  navigator.serviceWorker.ready.then(r=>r.showNotification(say,opts)).catch(()=>new Notification(say,opts));
}
function tick(ctx){
  const p=prefs(ctx),now=Date.now();
  if(ctx.signal.aborted)return;
  strip(ctx,p);
  if(!p.on)return;
  day(new Date(now),p).forEach(x=>{
    if(x.id==='sunrise')return;
    [['ad',x.at,p.adhan],['iq',x.iqAt,p.iqama]].forEach(([kind,at,wanted])=>{
      if(!wanted||!at||now<at||now-at>=LATE)return;
      const it=x.id+kind+Math.floor(at/60000),rang=ctx.get({rang:[]}).rang;     // read again: another window may have alerted just now
      if(rang.indexOf(it)<0){ctx.set({rang:rang.slice(-9).concat(it)});alertFor(x,kind,ctx)}
    });
  });
  if(ctx.state.sec)pill(ctx,p);
}

/* ---------- the time left to Maghrib, every day, in the strip that stays at the top of the app (showStrip in js/core.js) ---------- */
// In Ramadan it is the time left to iftar
function ramadan(ts){
  const f=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{month:'numeric'});
  return /^islamic/.test(f.resolvedOptions().calendar)&&parseInt(f.format(ts),10)===9;
}
function strip(ctx,p){
  let s=null;
  for(let i=-1;p.on&&p.left&&!s&&i<3;i++){     // the first Maghrib that is still to come. From yesterday, for a phone far from its city
    const now=Date.now(),d=new Date(now);d.setDate(d.getDate()+i);
    const to=day(d,p)[4].at,r=ramadan(to),c=CITIES.find(x=>x[0]===p.city);
    if(now<to+STAY)s={by:ctx.id,words:r?'🌙 باقي على الإفطار':'🕌 باقي على المغرب',done:r?'🌙 حان وقت الإفطار':'🕌 حان وقت المغرب',to,stay:STAY,where:c?c[1]:'موقعي',at:clock(to)};
  }
  const now=JSON.stringify(s);
  if(now!==ctx.state.strip){ctx.state.strip=now;showStrip(s)}
}

/* ---------- its section in «حسابي» ---------- */
const CSS='.pr-next{display:inline-block;margin:2px 0 8px;padding:6px 12px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-weight:700;font-size:calc(13.5px*var(--fs))}'
  +'.pr-city{width:auto;min-width:140px;margin:0;padding:8px 12px;border-radius:12px}'
  +'.pr-table{display:flex;flex-direction:column;gap:2px;background:var(--surface-2);border-radius:16px;padding:6px 10px;margin:4px 0}'
  +'.pr-row{display:grid;grid-template-columns:minmax(min-content,1fr) auto minmax(4em,5.5em);align-items:center;gap:8px;padding:7px 2px;border-bottom:1px solid var(--line);font-size:calc(14px*var(--fs))}'
  +'.pr-row:last-child{border-bottom:0}.pr-row .pr-name{font-weight:700;min-width:0}.pr-row .pr-times{display:flex;flex-direction:column;align-items:flex-end;gap:1px;white-space:nowrap}'
  +'.pr-row .pr-time{font-weight:700;color:var(--ink);white-space:nowrap}.pr-row .pr-iq{color:var(--sub);font-size:calc(12.5px*var(--fs));white-space:nowrap}.pr-row.sun{opacity:.7}.pr-row.next .pr-name,.pr-row.next .pr-time{color:var(--accent)}'
  +'.pr-iqsel{width:100%;margin:0;min-height:36px;padding:4px 6px;border-radius:10px;font-size:calc(12.5px*var(--fs))}';
const row=(words,name,on,sub)=>'<div class="set-row">'+(sub?'<div><div class="sr-txt">'+words+'</div><div class="sr-sub">'+sub+'</div></div>':'<div class="sr-txt">'+words+'</div>')
  +'<label class="switch" aria-label="'+words.replace('🕌 ','')+'"><input type="checkbox" data-pr="'+name+'"'+(on?' checked':'')+'><span></span></label></div>';
const option=(v,words,on)=>'<option value="'+v+'"'+(on?' selected':'')+'>'+words+'</option>';

function draw(ctx){
  const p=prefs(ctx);let s=ctx.state.sec;
  if(!s){
    s=ctx.state.sec=ctx.section();
    s.innerHTML='<style>'+CSS+'</style>'+row('🕌 تنبيه الصلاة','on',p.on,'ينبهك وقت الأذان ووقت الإقامة')+'<div class="pr-next hidden"></div><div class="pr-box hidden"></div>';
    s.addEventListener('change',e=>change(e.target,ctx));
  }
  s.querySelector('[data-pr="on"]').checked=p.on;
  pill(ctx,p);
  const box=s.querySelector('.pr-box');box.classList.toggle('hidden',!p.on);
  if(!p.on){box.innerHTML='';return}
  const nx=next(p),sameDay=x=>new Date(nx.at).getDate()===new Date(x.at).getDate();
  const rows=day(new Date(),p).map(x=>{
    const now=p.iq[x.id],list=[5,10,15,20,25,30,35,40];
    const sel=x.iqAt?'<select class="pr-iqsel" data-pr="iq" data-for="'+x.id+'" aria-label="الإقامة بعد الأذان بكم دقيقة لصلاة '+x.name+'">'
      +list.map(n=>option(n,arDigits(n)+' د',now===n)).join('')+(list.indexOf(now)<0?option(now,now+' د',true):'')+'</select>':'';
    return '<div class="pr-row'+(nx.id===x.id&&sameDay(x)?' next':'')+(x.id==='sunrise'?' sun':'')+'"><span class="pr-name">'+x.name+'</span><span class="pr-times"><span class="pr-time">'+clock(x.at)+'</span>'
      +(x.iqAt?'<span class="pr-iq">إقامة '+clock(x.iqAt)+'</span>':'')+'</span><span class="pr-iqset">'+sel+'</span></div>';
  }).join('');
  box.innerHTML='<div class="set-row"><div class="sr-txt">المدينة</div><select class="pr-city" data-pr="city" aria-label="المدينة">'
    +CITIES.map(c=>option(c[0],c[1],p.city===c[0])).join('')+option('here','📍 موقعي',p.city==='here')+'</select></div>'
    +row('عدّاد المغرب','left',p.left,'الوقت المتبقي على المغرب، في شريط ثابت أعلى البرنامج')
    +'<div class="pr-table">'+rows+'</div>'
    +'<div class="look-hint" style="margin-top:6px">رقم الإقامة: كم دقيقة بعد الأذان. عدّله حسب مسجدك. الأوقات محسوبة في هاتفك، وقد تختلف دقيقة عن تقويم الأوقاف.</div>'
    +row('تنبيه الأذان','adhan',p.adhan)+row('تنبيه الإقامة','iqama',p.iqama)
    +'<div class="look-hint">يصلك التنبيه والتطبيق مفتوح أو في الخلفية. إذا أغلقته بالكامل، فلن يصل حاليًا.</div>';
}
// The next prayer, in a small pill
function pill(ctx,p){
  const el=ctx.state.sec.querySelector('.pr-next'),n=p.on&&next(p);
  el.classList.toggle('hidden',!n);
  if(n)el.textContent='🕌 '+n.name+' '+clock(n.at);
}
function change(el,ctx){
  const what=el.dataset.pr,p=prefs(ctx);if(!what)return;
  if(what==='city'&&el.value==='here'){here(ctx);return}
  if(what==='city')ctx.set({city:el.value,lat:undefined,lng:undefined});
  else if(what==='iq')ctx.set({iq:Object.assign(p.iq,{[el.dataset.for]:Math.max(0,Math.min(60,parseInt(el.value,10)||0))})});
  else ctx.set({[what]:el.checked});
  draw(ctx);tick(ctx);
  if(what!=='on'||!el.checked)return;
  ctx.toast('🕌 شغّلنا تنبيه الصلاة','ok');
  if('Notification' in window&&Notification.permission==='default')try{Promise.resolve(Notification.requestPermission()).catch(()=>{})}catch(e){}
}
// About one kilometre is near enough
function here(ctx){
  const no=words=>{ctx.toast(words,'err');draw(ctx)};
  if(!navigator.geolocation){no('هاتفك لا يعطي الموقع، اختر مدينتك');return}
  navigator.geolocation.getCurrentPosition(pos=>{
    if(ctx.signal.aborted)return;
    ctx.set({city:'here',lat:Math.round(pos.coords.latitude*100)/100,lng:Math.round(pos.coords.longitude*100)/100});
    draw(ctx);tick(ctx);ctx.toast('أخذنا موقعك التقريبي، ويبقى في هاتفك فقط ✓','ok');
  },()=>{if(!ctx.signal.aborted)no('لم نستطع أخذ موقعك، اختر مدينتك')},{timeout:15000,maximumAge:3600000});
}

export default {
  init:takeOver,
  activate(ctx){
    ctx.onEnd(()=>showStrip());
    ctx.every(EVERY,()=>tick(ctx));
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')tick(ctx)},{signal:ctx.signal});
  },
  on:{login(_,ctx){tick(ctx)},profile(_,ctx){draw(ctx)}},
  // Someone who takes it off and adds it again later finds their city there, but turns it on themselves
  deactivate(ctx,why){if(why==='remove')ctx.set({on:false})}
};
