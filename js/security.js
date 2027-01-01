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
  if(!appLocked)Reads.again();
  if(!appLocked&&me&&window.Shapes)Shapes.onReady();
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
/* ---------- آخر ظهور ----------
   من يخفيه لا يراه أحد، ولا يرى هو آخر ظهور غيره. الخادم لا يعطي الآخرين وقته أصلًا (seen_hide_set). */
function renderSeen(){
  var lock=$('lockSec');if(!lock)return;
  var s=$('seenSec'),guest=!me||isGuestMode;
  if(!s){
    lock.insertAdjacentHTML('beforebegin','<section class="prof-sec" id="seenSec"><div class="sec-h">👁 آخر ظهور</div>'
      +'<div class="set-row"><div><div class="sr-txt">أخفِ آخر ظهوري</div><div class="sr-sub">لا يرى أحد متى كنت هنا، ولا أنك متصل الآن. وأنت أيضًا لا ترى ذلك عند غيرك.</div></div>'
      +'<label class="switch" aria-label="أخفِ آخر ظهوري"><input type="checkbox" id="seenHide" onchange="setSeenHide(this.checked)"><span></span></label></div></section>');
    s=$('seenSec');
  }
  s.classList.toggle('hidden',guest);
  var t=$('seenHide');if(t)t.checked=!!(me&&me.hide_seen);
}
async function setSeenHide(on){
  var t=$('seenHide');
  if(!me||isGuestMode||needsNet()){if(t)t.checked=!!(me&&me.hide_seen);return}
  if(t)t.disabled=true;
  var r;try{r=await db.rpc('seen_hide_set',{p_hide:!!on})}catch(e){r={error:e}}
  if(t)t.disabled=false;
  if(r.error||!me){if(t)t.checked=!!(me&&me.hide_seen);toast('لم أستطع الحفظ، حاول مرة أخرى','err');return}
  me.hide_seen=!!r.data;
  recomputeOnline();refreshAllViews();updateActiveChatStatus();
  toast(me.hide_seen?'آخر ظهورك مخفي الآن ✓':'آخر ظهورك ظاهر الآن ✓','ok');
}
async function renderSecurity(){
  renderSeen();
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
  renderSecurity();renderTfa();loadMyDevices();
  if(typeof renderE2ESettings==='function')renderE2ESettings();
  if(typeof renderBlockedList==='function')renderBlockedList();
}

/* ---------- التحقق بخطوتين: كلمة مرور إضافية ----------
   تُطلب عند الدخول من جهاز جديد. لا نرسل كلمة المرور نفسها: نرسل بصمتها (PBKDF2 في الجهاز)،
   والخادم يحفظ bcrypt لتلك البصمة. قبل إدخالها لا يرى الجهاز الجديد أي بيانات من حسابك. */
var TFA_ITER=150000,TFA_MIN=6,_tfaState=null,_tfaUid='',_tfaWait=null;
async function _tfaPre(pass,uid){
  var S=crypto.subtle,p=String(typeof normDigits==='function'?normDigits(pass):pass);
  var k=await S.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']);
  var bits=await S.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode('ourchat-tfa|'+uid),iterations:TFA_ITER},k,256);
  return _b64e(new Uint8Array(bits));
}
async function _tfaMyUid(){
  if(_tfaUid)return _tfaUid;
  try{var s=(await db.auth.getSession()).data.session;if(s&&s.user)_tfaUid=s.user.id}catch(e){}
  return _tfaUid;
}
/* null = تعذر السؤال (الشبكة)؛ {missing:true} = الخادم لا يعرف هذه الميزة بعد */
async function tfaStatus(){
  try{
    var r=await db.rpc('tfa_status');
    if(r.error){var c=String(r.error.code||'');return (c==='PGRST202'||c==='42883')?{missing:true,on:false,ok:true}:null}
    _tfaState=r.data||{on:false,ok:true};return _tfaState;
  }catch(e){return null}
}
function _tfaDate(iso){
  var d=new Date(iso);if(!isFinite(d.getTime()))return '';
  try{return d.toLocaleString(typeof uiLocale==='function'?uiLocale():'ar-AE',{weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit'})}catch(e){return d.toLocaleString()}
}
function _tfaWaitTxt(sec){
  sec=Math.max(1,sec|0);
  if(sec<120)return 'حاولت كثيرًا. حاول بعد '+sec+' ثانية.';
  if(sec<7200)return 'حاولت كثيرًا. حاول بعد '+Math.ceil(sec/60)+' دقيقة.';
  return 'حاولت كثيرًا. حاول بعد '+Math.ceil(sec/3600)+' ساعة.';
}

/* عند الدخول: إن كان الحساب محميًا ولم تُدخل كلمة المرور في هذا الجهاز، نطلبها قبل أي شيء */
async function tfaGate(sess){
  _tfaUid=sess&&sess.user?sess.user.id:'';
  var st=await tfaStatus();
  if(!me&&Offline.opened()||Offline.on())return 'stop';     // it took too long, and the app is open without internet meanwhile
  if(!st){noAnswer();return 'stop'}
  if(!st.on)return 'ok';
  if(st.ok){tfaWarn(st);return 'ok'}
  Offline.wipe();     // until it is entered here, this phone may not open the account without internet either
  return new Promise(function(res){_tfaWait=res;showTfaPage(st)});
}
function showTfaPage(st){
  if(typeof hideSplash==='function')hideSplash();
  $('auth').style.display='';$('app').classList.remove('on');
  pg('tfa');
  var h=$('tfaHint');if(h){h.textContent=st&&st.hint?'التلميح: '+st.hint:'';h.classList.toggle('hidden',!(st&&st.hint))}
  var m=$('m-tfa');if(m){m.className='msg';m.textContent=st&&st.wait?_tfaWaitTxt(st.wait):''}
  _tfaResetLine(st);
}
function _tfaResetLine(st){
  var el=$('tfaResetInfo');if(!el)return;
  var at=st&&st.reset_at;
  if(!at){el.classList.add('hidden');el.textContent='';return}
  var due=new Date(at).getTime()<=Date.now();
  el.textContent=due?'انتهت مدة الانتظار. تستطيع الآن إلغاء كلمة المرور الإضافية والدخول.':'طلبت إلغاء كلمة المرور الإضافية، وتُلغى في '+_tfaDate(at)+'.';
  el.classList.remove('hidden');
}
async function tfaSubmit(btn){
  var inp=$('i-tfa'),m=$('m-tfa'),v=inp?inp.value:'';
  m.className='msg';m.textContent='';
  if(!v){m.textContent='اكتب كلمة المرور الإضافية.';if(inp)inp.focus();return}
  setBusy(btn,true,'لحظة…');
  try{
    var pre=await _tfaPre(v,await _tfaMyUid());
    var r=await db.rpc('tfa_verify',{p_pass:pre});
    if(r.error){m.textContent='تعذر الاتصال بالإنترنت. تأكد من الشبكة وحاول مرة أخرى.';return}
    var d=r.data||{};
    if(d.ok){if(inp)inp.value='';var w=_tfaWait;_tfaWait=null;if(w)w('ok');return}
    if(d.err==='wait'){m.textContent=_tfaWaitTxt(d.wait);return}
    if(d.err==='no_session'){tfaLeave();return}
    m.textContent='كلمة المرور الإضافية خاطئة.'+(d.left&&d.left<5?' بقيت '+d.left+' محاولات قبل الانتظار.':'');
    if(inp){inp.value='';inp.focus()}
  }catch(e){m.textContent='حدث خطأ غير متوقع. حاول مرة أخرى.'}
  finally{setBusy(btn,false)}
}
async function tfaLeave(){
  var w=_tfaWait;_tfaWait=null;_tfaUid='';
  if(me&&typeof signOutNow==='function'){try{await signOutNow(false,true)}catch(e){}}
  else{try{await db.auth.signOut({scope:'local'})}catch(e){}if(typeof showAuth==='function')showAuth()}
  if(w)w('stop');
}
async function tfaForgot(){
  var st=await tfaStatus()||_tfaState||{};
  if(st.reset_at&&new Date(st.reset_at).getTime()<=Date.now()){
    var go=await uiConfirm('أتلغي كلمة المرور الإضافية؟','انتهت مدة الانتظار. سنلغي التحقق بخطوتين وتدخل إلى حسابك، ثم تستطيع تفعيله من جديد من «🔐 الأمان».','ألغها وادخل',false,'key');
    if(!go)return;
    var f=await db.rpc('tfa_reset_finish');
    if(f.error||!f.data||!f.data.ok){toast('لم نستطع إلغاءها الآن. حاول بعد قليل.','err');return}
    toast('أُلغيت كلمة المرور الإضافية.','ok');
    var w=_tfaWait;_tfaWait=null;if(w)w('ok');return;
  }
  if(st.reset_at){
    await uiAlert('طلبك قائم','تُلغى كلمة المرور الإضافية في '+_tfaDate(st.reset_at)+'. ارجع بعد هذا الوقت واضغط «نسيت كلمة المرور الإضافية؟» مرة أخرى.','clock');return;
  }
  var ok=await uiConfirm('نسيت كلمة المرور الإضافية؟','لا نستطيع استرجاعها لك. نستطيع إلغاءها بعد ٧ أيام من الآن، وستصل رسالة إلى أجهزتك الأخرى الداخلة إلى حسابك ليوقف الطلب من لم يطلبه. إن تذكرتها قبل ذلك فادخل بها كالعادة.','اطلب إلغاءها',false,'key');
  if(!ok)return;
  var r=await db.rpc('tfa_reset_request');
  if(r.error||!r.data||!r.data.ok){toast('لم نستطع تسجيل الطلب الآن. حاول بعد قليل.','err');return}
  if(_tfaState)_tfaState.reset_at=r.data.reset_at;
  _tfaResetLine({reset_at:r.data.reset_at});
  uiAlert('سجّلنا طلبك','تُلغى كلمة المرور الإضافية في '+_tfaDate(r.data.reset_at)+'.','clock');
}
/* جهاز أدخل كلمة المرور: إن طلب أحدهم إلغاءها نخبرك فورًا */
function tfaWarn(st){if(st.on&&st.ok&&st.reset_at&&lsGet('ourchat_tfa_warned')!==String(st.reset_at))setTimeout(function(){tfaCheckReset(st)},2500)}
async function tfaCheckReset(known){
  var st=known||await tfaStatus();
  if(!st||!st.on||!st.ok||!st.reset_at)return;
  var dlg=uiDialog({title:'طلب إلغاء التحقق بخطوتين',danger:true,icon:'key',
    text:'طلب أحدهم إلغاء كلمة المرور الإضافية لحسابك، وستُلغى في '+_tfaDate(st.reset_at)+'. إن لم تكن أنت فأوقف الطلب الآن وغيّر كلمة مرور حسابك.',
    okText:'أوقف الطلب',cancelText:'أنا طلبته'});
  lsSet('ourchat_tfa_warned',String(st.reset_at));
  if(await dlg)tfaCancelReset();
}
async function tfaCancelReset(){
  var r=await db.rpc('tfa_reset_cancel');
  if(r.error||!r.data||!r.data.ok){toast('لم نستطع إيقاف الطلب الآن. حاول بعد قليل.','err');return}
  toast('أوقفنا طلب الإلغاء ✓','ok');renderTfa();
}

/* في «🔐 الأمان» */
async function renderTfa(){
  var sec=$('tfaSec');if(!sec)return;
  var guest=!me||isGuestMode;
  if(guest){sec.classList.add('hidden');return}
  var st=await tfaStatus();
  if(!st){sec.classList.add('hidden');return}
  sec.classList.remove('hidden');
  $('tfaStatusTxt').textContent=st.on
    ?'مفعّل. يطلب البرنامج كلمة المرور الإضافية عند الدخول إلى حسابك من جهاز جديد.'
    :'أضف كلمة مرور ثانية تعرفها أنت فقط. يطلبها البرنامج عند الدخول من جهاز جديد، فلا يدخل أحد إلى حسابك حتى لو عرف كلمة مرورك.';
  var w=$('tfaResetWarn');
  if(w){
    if(st.on&&st.reset_at){w.textContent='طلب أحدهم إلغاء كلمة المرور الإضافية، وستُلغى في '+_tfaDate(st.reset_at)+'. إن لم تكن أنت فأوقف الطلب.';w.classList.remove('hidden')}
    else{w.textContent='';w.classList.add('hidden')}
  }
  var a=$('tfaActs');if(!a)return;
  a.innerHTML=st.on
    ?(st.reset_at?'<button type="button" class="m-btn sm" onclick="tfaCancelReset()"><span>✋</span><span>أوقف طلب الإلغاء</span></button>':'')
      +'<button type="button" class="m-btn tonal sm" onclick="tfaChange()"><span>🔑</span><span>غيّر كلمة المرور الإضافية</span></button>'
      +'<button type="button" class="m-btn danger-soft sm" onclick="tfaDisable()"><span>⏻</span><span>أوقفه</span></button>'
    :'<button type="button" class="m-btn sm" onclick="tfaEnable()"><span>🔑</span><span>فعّل التحقق بخطوتين</span></button>';
}
function _tfaForm(withOld){
  return (withOld?'<label for="tfaOld">كلمة المرور الإضافية الحالية</label><input id="tfaOld" type="password" autocomplete="current-password" dir="auto">':'')
    +'<label for="tfaP1">كلمة المرور الإضافية ('+TFA_MIN+' حروف أو أكثر)</label><input id="tfaP1" type="password" autocomplete="new-password" dir="auto">'
    +'<label for="tfaP2">اكتبها مرة أخرى</label><input id="tfaP2" type="password" autocomplete="new-password" dir="auto">'
    +'<label for="tfaHintIn">تلميح يذكّرك بها (اختياري)</label><input id="tfaHintIn" type="text" maxlength="40" autocomplete="off" dir="auto">';
}
function _tfaVals(){
  var o={old:($('tfaOld')||{}).value||'',a:($('tfaP1')||{}).value||'',b:($('tfaP2')||{}).value||'',hint:(($('tfaHintIn')||{}).value||'').trim()};
  ['tfaOld','tfaP1','tfaP2','tfaHintIn'].forEach(function(id){if($(id))$(id).value=''});
  return o;
}
function _tfaCheckNew(v){
  if(v.a.length<TFA_MIN){toast('كلمة المرور الإضافية لازم تكون '+TFA_MIN+' حروف أو أكثر.','err');return false}
  if(v.a!==v.b){toast('الكلمتان غير متطابقتين.','err');return false}
  var nd=function(x){return String(typeof normDigits==='function'?normDigits(x):x).toLowerCase().replace(/\s+/g,'')};
  if(v.hint&&nd(v.hint).indexOf(nd(v.a))>=0){toast('لا تكتب كلمة المرور نفسها في التلميح.','err');return false}
  return true;
}
function _tfaErr(d){
  if(d&&d.err==='wait')return _tfaWaitTxt(d.wait);
  if(d&&d.err==='wrong')return 'كلمة المرور الإضافية الحالية خاطئة.';
  if(d&&d.err==='guest')return 'التحقق بخطوتين للحسابات المسجلة فقط.';
  return 'لم نستطع حفظها الآن. حاول بعد قليل.';
}
async function tfaEnable(){
  var ok=await uiDialog({title:'فعّل التحقق بخطوتين',icon:'key',
    html:'<p style="margin:0 0 8px">اختر كلمة مرور ثانية غير كلمة مرور حسابك. احفظها جيدًا: إن نسيتها فلن تدخل من جهاز جديد إلا بعد انتظار ٧ أيام.</p>'+_tfaForm(false),
    okText:'فعّله',cancelText:'إلغاء'});
  var v=_tfaVals();if(!ok)return;
  if(!_tfaCheckNew(v))return tfaEnable();
  toast('لحظة…');
  try{
    var uid=await _tfaMyUid(),r=await db.rpc('tfa_set',{p_new:await _tfaPre(v.a,uid),p_hint:v.hint,p_old:null});
    if(r.error||!r.data||!r.data.ok){toast(_tfaErr(r.data),'err');return}
    toast('فُعّل التحقق بخطوتين ✓','ok');
    uiAlert('فُعّل التحقق بخطوتين','من الآن يطلب البرنامج كلمة المرور الإضافية عند الدخول إلى حسابك من أي جهاز آخر، ومنها أجهزتك الأخرى الداخلة الآن، مرة واحدة لكل جهاز.','key');
  }catch(e){toast('لم نستطع حفظها الآن. حاول بعد قليل.','err')}
  renderTfa();
}
async function tfaChange(){
  var ok=await uiDialog({title:'غيّر كلمة المرور الإضافية',icon:'key',html:_tfaForm(true),okText:'غيّرها',cancelText:'إلغاء'});
  var v=_tfaVals();if(!ok)return;
  if(!v.old){toast('اكتب كلمة المرور الإضافية الحالية.','err');return tfaChange()}
  if(!_tfaCheckNew(v))return tfaChange();
  toast('لحظة…');
  try{
    var uid=await _tfaMyUid();
    var r=await db.rpc('tfa_set',{p_new:await _tfaPre(v.a,uid),p_hint:v.hint,p_old:await _tfaPre(v.old,uid)});
    if(r.error||!r.data||!r.data.ok){toast(_tfaErr(r.data),'err');return}
    toast('غيّرت كلمة المرور الإضافية ✓','ok');
  }catch(e){toast('لم نستطع حفظها الآن. حاول بعد قليل.','err')}
  renderTfa();
}
async function tfaDisable(){
  var ok=await uiDialog({title:'أتوقف التحقق بخطوتين؟',icon:'key',danger:true,
    html:'<p style="margin:0 0 8px">بعد إيقافه يكفي اسمك وكلمة مرور حسابك للدخول من أي جهاز.</p><label for="tfaOld">كلمة المرور الإضافية الحالية</label><input id="tfaOld" type="password" autocomplete="current-password" dir="auto">',
    okText:'أوقفه',cancelText:'رجوع'});
  var v=_tfaVals();if(!ok)return;
  if(!v.old){toast('اكتب كلمة المرور الإضافية الحالية.','err');return tfaDisable()}
  try{
    var r=await db.rpc('tfa_off',{p_old:await _tfaPre(v.old,await _tfaMyUid())});
    if(r.error||!r.data||!r.data.ok){toast(_tfaErr(r.data),'err');return}
    toast('أُوقف التحقق بخطوتين.','ok');
  }catch(e){toast('لم نستطع إيقافه الآن. حاول بعد قليل.','err')}
  renderTfa();
}

/* البرنامج المفتوح يسأل كل دقيقة، وعند الرجوع إليه:
   - إن فُعّل التحقق بخطوتين من جهاز آخر نطلب كلمة المرور الإضافية هنا فورًا
   - إن طلب أحدهم إلغاءها ننبّهك مرة واحدة لكل طلب */
var _tfaPollBusy=false,_tfaPollLast=0;
async function tfaPoll(force){
  if(_tfaPollBusy||_tfaWait||!me||isGuestMode||typeof db==='undefined'||!db)return;
  if(!force&&Date.now()-_tfaPollLast<55000)return;
  if(document.visibilityState==='hidden')return;
  _tfaPollBusy=true;_tfaPollLast=Date.now();
  try{
    var st=await tfaStatus();
    if(!st||!st.on)return;
    if(!st.ok){
      var s=(await db.auth.getSession()).data.session;if(!s)return;
      var g=await tfaGate(s);
      if(g==='ok')location.reload();
      return;
    }
    if(st.reset_at&&lsGet('ourchat_tfa_warned')!==String(st.reset_at))tfaCheckReset(st);
  }finally{_tfaPollBusy=false}
}
setInterval(function(){tfaPoll(false)},60000);
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')tfaPoll(false)});
