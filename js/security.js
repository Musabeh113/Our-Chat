/* ========== الخصوصية والأمان ==========
   1) قفل البرنامج: رمز من ٤ أرقام (وبصمة أو وجه اختياريًا) على هذا الجهاز فقط.
      الرمز لا يُحفظ كما هو: نحفظ بصمته (PBKDF2-SHA256 مع ملح عشوائي).
      القفل يحمي من شخص يمسك هاتفك وهو مفتوح؛ لا يغني عن قفل الهاتف نفسه.
   2) أجهزتك: الأجهزة الداخلة إلى حسابك الآن، مع إخراج أي جهاز آخر. */

var LOCK_KEY='ourchat_applock',LOCK_FAIL_KEY='ourchat_applock_fails',LOCK_ITER=210000,LOCK_LEN=4;
var appLocked=false,_lockMode='unlock',_lockEntry='',_lockFirst='',_lockResolve=null,_lockBusy=false;
var LOCK_AFTER=[[0,'فورًا'],[60,'بعد دقيقة'],[300,'بعد ٥ دقائق'],[3600,'بعد ساعة']];

function _b64e(u8){var s='';for(var i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s)}
function _b64d(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function _rnd(n){var u=new Uint8Array(n);crypto.getRandomValues(u);return u}
function lockCfg(){try{var o=JSON.parse(lsGet(LOCK_KEY)||'null');return o&&o.hash&&o.salt?o:null}catch(e){return null}}
function lockOn(){var c=lockCfg();return !!(c&&(!me||!c.user||c.user===me.user))}
function _lockSave(o){if(o)lsSet(LOCK_KEY,JSON.stringify(o));else lsDel(LOCK_KEY)}
function appLockClear(){lsDel(LOCK_KEY);lsDel(LOCK_FAIL_KEY);lsDel('ourchat_applock_seen');hideAppLock(true)}
async function _pinHash(pin,salt,iter){
  var S=crypto.subtle,k=await S.importKey('raw',new TextEncoder().encode(String(pin)),'PBKDF2',false,['deriveBits']);
  var bits=await S.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:_b64d(salt),iterations:iter||LOCK_ITER},k,256);
  return _b64e(new Uint8Array(bits));
}
async function _pinOk(pin){
  var c=lockCfg();if(!c)return false;
  var h=await _pinHash(pin,c.salt,c.iter);
  if(h.length!==c.hash.length)return false;
  var d=0;for(var i=0;i<h.length;i++)d|=h.charCodeAt(i)^c.hash.charCodeAt(i);
  return d===0;
}
/* بعد ٥ محاولات خاطئة: انتظار ٣٠ ثانية، ويتضاعف مع كل ٥ محاولات خاطئة أخرى */
function _fails(){try{var o=JSON.parse(lsGet(LOCK_FAIL_KEY)||'null');return o&&typeof o.n==='number'?o:{n:0,until:0}}catch(e){return {n:0,until:0}}}
function _waitLeft(){var f=_fails();return Math.max(0,Math.ceil((f.until-Date.now())/1000))}
function _addFail(){var f=_fails();f.n++;if(f.n%5===0)f.until=Date.now()+30000*Math.pow(2,Math.min(6,f.n/5-1));lsSet(LOCK_FAIL_KEY,JSON.stringify(f));return f}

/* ---------- شاشة القفل ---------- */
function _lockEl(){
  var el=$('appLock');if(el)return el;
  el=document.createElement('div');el.id='appLock';el.className='app-lock hidden';
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','alTitle');
  var keys=['1','2','3','4','5','6','7','8','9','bio','0','del'];
  el.innerHTML='<div class="al-box">'
    +'<div class="al-ic" aria-hidden="true">🔒</div>'
    +'<div class="al-title" id="alTitle"></div>'
    +'<div class="al-sub" id="alSub"></div>'
    +'<div class="al-dots" id="alDots" aria-hidden="true"></div>'
    +'<div class="al-msg" id="alMsg" role="status" aria-live="polite"></div>'
    +'<div class="al-pad">'+keys.map(function(k){
      if(k==='bio')return '<button type="button" class="al-key al-bio" id="alBio" onclick="lockBio()" aria-label="افتح بالبصمة أو الوجه">👆</button>';
      if(k==='del')return '<button type="button" class="al-key al-del" onclick="lockKey(\'del\')" aria-label="امسح رقمًا">⌫</button>';
      return '<button type="button" class="al-key noi18n" onclick="lockKey(\''+k+'\')">'+k+'</button>';
    }).join('')+'</div>'
    +'<div class="al-foot">'
    +'<button type="button" class="al-link" id="alForgot" onclick="lockForgot()">نسيت الرمز؟</button>'
    +'<button type="button" class="al-link hidden" id="alCancel" onclick="lockCancel()">إلغاء</button>'
    +'</div></div>';
  document.body.appendChild(el);
  return el;
}
function _lockRender(){
  var el=_lockEl(),t=$('alTitle'),s=$('alSub'),d=$('alDots');
  var titles={unlock:'أدخل رمز القفل',set1:'اختر رمزًا من ٤ أرقام',set2:'أدخل الرمز مرة أخرى',check:'أدخل رمز القفل الحالي'};
  t.textContent=titles[_lockMode]||'';
  s.textContent=_lockMode==='set1'?'ستحتاجه لفتح البرنامج في هذا الجهاز':(_lockMode==='unlock'?'البرنامج مقفل':'');
  var h='';for(var i=0;i<LOCK_LEN;i++)h+='<span class="al-dot'+(i<_lockEntry.length?' on':'')+'"></span>';
  d.innerHTML=h;
  var c=lockCfg(),bio=$('alBio');
  if(bio)bio.classList.toggle('invisible',!(_lockMode==='unlock'&&c&&c.bio));
  $('alForgot').classList.toggle('hidden',_lockMode!=='unlock');
  $('alCancel').classList.toggle('hidden',_lockMode==='unlock');
  el.classList.toggle('setup',_lockMode!=='unlock');
}
function _lockMsg(txt,bad){var m=$('alMsg');if(!m)return;m.textContent=txt||'';m.classList.toggle('bad',!!bad);
  if(bad){var d=$('alDots');if(d){d.classList.remove('shake');void d.offsetWidth;d.classList.add('shake')}}}
function showAppLock(mode){
  _lockMode=mode||'unlock';_lockEntry='';_lockFirst='';
  var el=_lockEl();_lockRender();_lockMsg('');
  el.classList.remove('hidden');
  if(_lockMode==='unlock'){appLocked=true;document.documentElement.classList.add('app-locked');lsDel('ourchat_applock_seen');
    var w=_waitLeft();if(w)_lockMsg('محاولات خاطئة كثيرة. حاول بعد '+w+' ثانية.',true)}
  try{var b=el.querySelector('.al-key');if(b)b.focus({preventScroll:true})}catch(e){}
}
function hideAppLock(force){
  var el=$('appLock');if(el)el.classList.add('hidden');
  if(force||_lockMode==='unlock'){appLocked=false;document.documentElement.classList.remove('app-locked');if(typeof _lockSeen==='function')_lockSeen()}
  _lockEntry='';_lockFirst='';
}
/* يطلب رمزًا (للضبط أو للتأكد) ويعيد النتيجة: الرمز الجديد، أو true، أو null عند الإلغاء */
function askLockPin(mode){
  return new Promise(function(res){
    if(_lockResolve){var p=_lockResolve;_lockResolve=null;p(null)}
    _lockResolve=res;showAppLock(mode);
  });
}
function _lockDone(v){var r=_lockResolve;_lockResolve=null;hideAppLock();if(r)r(v)}
function lockCancel(){if(_lockMode==='unlock')return;_lockDone(null)}
function lockKey(k){
  if(_lockBusy||!$('appLock')||$('appLock').classList.contains('hidden'))return;
  if(k==='del'){_lockEntry=_lockEntry.slice(0,-1);_lockRender();return}
  if(!/^[0-9]$/.test(k)||_lockEntry.length>=LOCK_LEN)return;
  if((_lockMode==='unlock'||_lockMode==='check')&&_waitLeft()){_lockMsg('محاولات خاطئة كثيرة. حاول بعد '+_waitLeft()+' ثانية.',true);return}
  _lockEntry+=k;_lockRender();
  if(_lockEntry.length===LOCK_LEN)setTimeout(_lockSubmit,120);
}
async function _lockSubmit(){
  var pin=_lockEntry;if(pin.length!==LOCK_LEN)return;
  if(_lockMode==='set1'){_lockFirst=pin;_lockMode='set2';_lockEntry='';_lockRender();_lockMsg('');return}
  if(_lockMode==='set2'){
    if(pin!==_lockFirst){_lockMode='set1';_lockEntry='';_lockFirst='';_lockRender();_lockMsg('الرمزان غير متطابقين. حاول مرة أخرى.',true);return}
    _lockDone(pin);return;
  }
  _lockBusy=true;var ok=false;
  try{ok=await _pinOk(pin)}catch(e){ok=false}
  _lockBusy=false;
  if(ok){lsDel(LOCK_FAIL_KEY);if(_lockMode==='check')_lockDone(true);else hideAppLock(true);return}
  var f=_addFail();_lockEntry='';_lockRender();
  var w=_waitLeft();
  _lockMsg(w?('محاولات خاطئة كثيرة. حاول بعد '+w+' ثانية.'):'الرمز غير صحيح.',true);
}
document.addEventListener('keydown',function(e){
  var el=$('appLock');if(!el||el.classList.contains('hidden'))return;
  if(/^[0-9]$/.test(e.key)){lockKey(e.key);e.preventDefault()}
  else if(e.key==='Backspace'){lockKey('del');e.preventDefault()}
  else if(e.key==='Escape'&&_lockMode!=='unlock'){lockCancel();e.preventDefault()}
},true);
async function lockForgot(){
  var ok=await uiConfirm('نسيت رمز القفل؟','سنخرجك من حسابك في هذا الجهاز ونلغي القفل. ادخل بعدها باسمك وكلمة المرور. محادثاتك تبقى كما هي.','أخرجني',true,'logout');
  if(!ok)return;
  appLockClear();
  if(me&&typeof signOutNow==='function')await signOutNow(false);
}

/* ---------- البصمة أو الوجه (من الهاتف نفسه، لا تخرج من الجهاز) ---------- */
async function bioAvailable(){
  try{return !!(window.PublicKeyCredential&&PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())}catch(e){return false}
}
function _uvFlag(authData){try{var u=new Uint8Array(authData);return u.length>32&&(u[32]&0x04)!==0}catch(e){return false}}
async function lockBio(){
  var c=lockCfg();if(!c||!c.bio||_lockMode!=='unlock')return;
  if(_waitLeft()){_lockMsg('محاولات خاطئة كثيرة. حاول بعد '+_waitLeft()+' ثانية.',true);return}
  try{
    var a=await navigator.credentials.get({publicKey:{challenge:_rnd(32),allowCredentials:[{type:'public-key',id:_b64d(c.bio)}],userVerification:'required',timeout:60000}});
    if(a&&a.response&&_uvFlag(a.response.authenticatorData)&&_b64e(new Uint8Array(a.rawId))===c.bio){lsDel(LOCK_FAIL_KEY);hideAppLock(true);return}
    _lockMsg('لم ينجح التحقق. استخدم الرمز.',true);
  }catch(e){_lockMsg('لم ينجح التحقق. استخدم الرمز.',true)}
}
async function setLockBio(on){
  var c=lockCfg();if(!c){renderSecurity();return}
  if(!on){delete c.bio;_lockSave(c);renderSecurity();toast('أطفأت الفتح بالبصمة.','ok');return}
  _lockPause=true;
  try{
    var uid=_rnd(16);
    var cred=await navigator.credentials.create({publicKey:{challenge:_rnd(32),rp:{name:'Our chat'},
      user:{id:uid,name:(me&&me.user)||'Our chat',displayName:(me&&(me.name||me.user))||'Our chat'},
      pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
      authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'discouraged'},
      timeout:60000,attestation:'none'}});
    if(!cred||!cred.rawId)throw 0;
    c=lockCfg();if(!c)return;
    c.bio=_b64e(new Uint8Array(cred.rawId));_lockSave(c);
    toast('صار بإمكانك فتح البرنامج ببصمتك أو وجهك.','ok');
  }catch(e){toast('لم نستطع تفعيل البصمة في هذا الجهاز.','err')}
  setTimeout(function(){if(document.visibilityState==='visible')_lockPause=false},1500);
  renderSecurity();
}

/* ---------- ضبط القفل من «حسابي» ---------- */
async function setAppLock(on){
  if(!me||isGuestMode){renderSecurity();return}
  if(on){
    var pin=await askLockPin('set1');
    if(!pin){renderSecurity();return}
    var salt=_b64e(_rnd(16)),hash=await _pinHash(pin,salt,LOCK_ITER);
    _lockSave({v:1,user:me.user,salt:salt,iter:LOCK_ITER,hash:hash,after:60});
    lsDel(LOCK_FAIL_KEY);
    toast('شغّلت قفل البرنامج. سيُقفل بعد دقيقة من خروجك منه.','ok');
  }else{
    var ok=await askLockPin('check');
    if(ok!==true){renderSecurity();return}
    _lockSave(null);lsDel(LOCK_FAIL_KEY);
    toast('أطفأت قفل البرنامج.','ok');
  }
  renderSecurity();
}
async function changeLockPin(){
  var ok=await askLockPin('check');if(ok!==true)return;
  var pin=await askLockPin('set1');if(!pin)return;
  var c=lockCfg();if(!c)return;
  c.salt=_b64e(_rnd(16));c.iter=LOCK_ITER;c.hash=await _pinHash(pin,c.salt,LOCK_ITER);_lockSave(c);
  toast('غيّرت رمز القفل.','ok');
}
function setLockAfter(sec){var c=lockCfg();if(!c)return;c.after=sec;_lockSave(c);renderSecurity()}
function lockNow(){if(!lockOn())return;if(typeof toggleMyProfile==='function')toggleMyProfile(false);showAppLock('unlock')}

/* يُقفل عند الرجوع للبرنامج بعد المدة المختارة. «فورًا» يُقفل لحظة الخروج حتى لا تظهر الرسائل في قائمة التطبيقات المفتوحة */
/* اختيار صورة أو ملف، أو نافذة البصمة، يُخرجك من البرنامج لحظة في بعض الهواتف: لا نقفل بسببه */
var _lockPause=false,LOCK_SEEN_KEY='ourchat_applock_seen';
/* آخر لحظة كان فيها البرنامج مفتوحًا وغير مقفل. نحفظها في الجهاز لأن الهاتف قد يغلق
   البرنامج في الخلفية، فيبدأ من جديد عند الرجوع إليه: نحسب المدة من هذه اللحظة لا من بداية التشغيل */
function _lockSeen(){if(!appLocked&&lockCfg())lsSet(LOCK_SEEN_KEY,String(Date.now()))}
function _lockAway(){var t=+lsGet(LOCK_SEEN_KEY)||0;return t?Date.now()-t:Infinity}
function _lockDue(c){c=c||lockCfg();if(!c)return false;if(!c.after)return true;return _lockAway()>=c.after*1000}
document.addEventListener('click',function(e){var t=e.target;if(t&&t.matches&&t.matches('input[type=file]'))_lockPause=true},true);
document.addEventListener('visibilitychange',function(){
  if(!lockOn()||_lockResolve)return;
  var c=lockCfg();
  if(_lockPause){if(document.visibilityState==='visible'){_lockPause=false;_lockSeen()}return}
  if(document.visibilityState==='hidden'){
    _lockSeen();
    if(!appLocked&&c&&!c.after)showAppLock('unlock');
  }else if(!appLocked&&_lockDue(c)){
    showAppLock('unlock');
  }else _lockSeen();
});
window.addEventListener('pagehide',function(){if(!_lockPause)_lockSeen()});
/* ونحدّثها كل ١٥ ثانية ما دام البرنامج ظاهرًا، فلو أُغلق فجأة لا يُحسب وقت الاستخدام غيابًا */
setInterval(function(){if(document.visibilityState==='visible'&&!_lockPause)_lockSeen()},15000);
/* عند فتح البرنامج: نقفل قبل أن تظهر أي رسالة، إلا إن رجعت قبل انتهاء المدة المختارة */
(function(){var c=lockCfg();if(c&&_lockDue(c))showAppLock('unlock');else if(c)_lockSeen()})();

/* ---------- أجهزتك ---------- */
function deviceLabel(ua){
  ua=String(ua||'');
  var en=typeof getAppLang==='function'&&getAppLang()!=='ar';
  var os=/iPhone/.test(ua)?(en?'iPhone':'آيفون'):/iPad/.test(ua)?(en?'iPad':'آيباد'):/Android/.test(ua)?(en?'Android':'أندرويد'):/Windows/.test(ua)?(en?'Windows':'ويندوز'):/Mac OS X|Macintosh/.test(ua)?(en?'Mac':'ماك'):/CrOS/.test(ua)?'Chromebook':/Linux/.test(ua)?(en?'Linux':'لينكس'):'';
  var br=/Edg\//.test(ua)?'Edge':/SamsungBrowser/.test(ua)?'Samsung Internet':/OPR\/|Opera/.test(ua)?'Opera':/Firefox|FxiOS/.test(ua)?'Firefox':/CriOS|Chrome\//.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'';
  var ic=/iPhone|Android.*Mobile/.test(ua)?'📱':/iPad|Android/.test(ua)?'📲':'💻';
  return {ic:ic,name:(os||(en?'Device':'جهاز'))+(br?' · '+br:'')};
}
function _ago(iso){
  var t=new Date(iso).getTime();if(!isFinite(t))return '';
  var s=Math.max(0,(Date.now()-t)/1000);
  if(s<120)return 'نشط الآن';
  if(s<3600)return 'آخر نشاط قبل '+Math.round(s/60)+' دقيقة';
  if(s<86400)return 'آخر نشاط قبل '+Math.round(s/3600)+' ساعة';
  return 'آخر نشاط '+new Date(t).toLocaleDateString(typeof getAppLang==='function'&&getAppLang()==='en'?'en-GB':'ar-AE');
}
var _devGen=0;
async function loadMyDevices(){
  var box=$('devList');if(!box||!me||isGuestMode)return;
  var g=++_devGen;
  box.innerHTML='<div class="look-hint">جاري جلب أجهزتك…</div>';
  var r;try{r=await db.rpc('my_sessions')}catch(e){r={error:e}}
  if(g!==_devGen)return;
  if(!r||r.error||!Array.isArray(r.data)){box.innerHTML='<div class="look-hint">تعذر جلب قائمة أجهزتك الآن.</div>';return}
  var list=r.data.slice().sort(function(a,b){return (b.is_current?1:0)-(a.is_current?1:0)});
  box.innerHTML=list.map(function(s){
    var d=deviceLabel(s.user_agent);
    return '<div class="set-row dev-row"><div class="dev-ic" aria-hidden="true">'+d.ic+'</div>'
      +'<div style="flex:1;min-width:0"><div class="sr-txt"><span class="noi18n">'+esc(d.name)+'</span>'+(s.is_current?' <span class="dev-this">هذا الجهاز</span>':'')+'</div>'
      +'<div class="sr-sub">'+esc(s.is_current?'نشط الآن':_ago(s.last_seen))+'</div></div>'
      +(s.is_current?'':'<button type="button" class="m-btn danger-soft sm" onclick="endDevice('+jsq(String(s.id))+',this)">أخرجه</button>')+'</div>';
  }).join('')||'<div class="look-hint">لا توجد أجهزة.</div>';
  var others=list.filter(function(s){return !s.is_current}).length;
  var ob=$('devOthersBtn');if(ob)ob.classList.toggle('hidden',!others);
}
async function endDevice(id,btn){
  var ok=await uiConfirm('تخرج هذا الجهاز من حسابك؟','لن يستطيع الدخول مرة أخرى إلا بكلمة المرور. قد يبقى مفتوحًا حتى ساعة واحدة على الأكثر.','أخرجه',true,'logout');
  if(!ok)return;
  if(btn)btn.disabled=true;
  var r;try{r=await db.rpc('end_my_session',{p_id:id})}catch(e){r={error:e}}
  if(btn)btn.disabled=false;
  if(!r||r.error){toast('تعذر إخراج الجهاز. حاول مرة أخرى.','err');return}
  toast('أخرجت الجهاز من حسابك.','ok');
  loadMyDevices();
}
async function endOtherDevices(btn){
  var ok=await uiConfirm('تخرج كل الأجهزة الأخرى؟','يبقى هذا الجهاز فقط داخلًا إلى حسابك. الأجهزة الأخرى تحتاج كلمة المرور لتدخل مرة أخرى، وقد تبقى مفتوحة حتى ساعة واحدة على الأكثر.','أخرجها',true,'logout');
  if(!ok)return;
  if(btn)btn.disabled=true;
  var r;try{r=await db.auth.signOut({scope:'others'})}catch(e){r={error:e}}
  if(btn)btn.disabled=false;
  if(r&&r.error){toast('تعذر إخراج الأجهزة الأخرى. حاول مرة أخرى.','err');return}
  toast('أخرجت كل الأجهزة الأخرى.','ok');
  loadMyDevices();
}

/* ---------- قسم «الأمان» في «حسابي» ---------- */
async function renderSecurity(){
  var sec=$('lockSec');if(!sec)return;
  var guest=!me||isGuestMode;
  sec.classList.toggle('hidden',guest);
  var ds=$('devSec');if(ds)ds.classList.toggle('hidden',guest);
  if(guest)return;
  var c=lockOn()?lockCfg():null,t=$('lockToggle');
  if(t)t.checked=!!c;
  var opts=$('lockOpts');if(opts)opts.classList.toggle('hidden',!c);
  var seg=$('lockAfterSeg');
  if(seg&&c){
    seg.innerHTML=LOCK_AFTER.map(function(a){return '<button type="button" class="'+(c.after===a[0]?'on':'')+'" onclick="setLockAfter('+a[0]+')">'+esc(a[1])+'</button>'}).join('');
  }
  var br=$('lockBioRow'),bt=$('lockBioToggle');
  if(br){var av=c?await bioAvailable():false;br.classList.toggle('hidden',!av);if(bt)bt.checked=!!(c&&c.bio)}
}
function openSecurityTab(){
  renderSecurity();loadMyDevices();
  if(typeof renderE2ESettings==='function')renderE2ESettings();
  if(typeof renderBlockedList==='function')renderBlockedList();
}
