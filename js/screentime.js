/* =========================================================
   وقت البرنامج اليومي: حد يختاره الشخص (أو أهله) لوقت استعمال البرنامج في اليوم، ووقت للنوم.
   - يُحسب الوقت والبرنامج ظاهر أمامه فقط (visibilitychange)، لكل حساب، ويبدأ من جديد بعد منتصف الليل.
     وقت المكالمات لا يُحسب، والمكالمات تصل دائمًا: الشاشة تختفي ما دامت مكالمة ترن أو تجري.
   - قبل النهاية بخمس دقائق: تنبيه لطيف مرة واحدة. عند النهاية: شاشة تغطي البرنامج حتى الغد.
     تطبيق الويب لا يستطيع أن يغلق نفسه في الهاتف، لذلك نغطيه بدل أن نغلقه.
   - وقت إضافي مرة واحدة في اليوم (١٠ أو ١٥ دقيقة، أو بلا) يختاره صاحب الإعداد.
   - قفل الأهل: رمز من ٤ أرقام، لا يُحفظ كما هو بل بصمته (PBKDF2 مع ملح، مثل قفل البرنامج).
     معه لا يتغير الحد ولا يُطفأ إلا بالرمز، وبالرمز يعطي الأهل وقتًا أكثر من شاشة النهاية.
   - كل شيء في هذا الجهاز فقط (localStorage)، ولا يصل إلى الخادم شيء.
   لا يُحمَّل هذا الملف إلا لمن فتح الإعداد أو شغّله (openScreenTime في js/core.js).
   ========================================================= */
var ScreenTime=(function(){
  var CFG='ourchat_screentime',USE='ourchat_screentime_use',FAIL='ourchat_screentime_fails';
  var LIMITS=[0,30,60,120,180],MORE=[0,10,15],ITER=210000;
  var last=0,timer=0,lockEl=null,shown='',editOk=false,pinEl=null,pinRes=null,pinMode='',pinEntry='',pinFirst='',pinBusy=false,started=false;

  /* ---------- ما يُحفظ ---------- */
  function who(){return (typeof me!=='undefined'&&me&&!isGuestMode&&me.user)?me.user:''}
  function readAll(k){try{var o=JSON.parse(lsGet(k)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}}
  function writeAll(k,o){var n=0;for(var x in o)n++;if(n)lsSet(k,JSON.stringify(o));else lsDel(k)}
  function cfg(){var u=who();if(!u)return null;var c=readAll(CFG)[u];return c&&typeof c==='object'?c:null}
  function saveCfg(c){var u=who();if(!u)return;var a=readAll(CFG);if(c)a[u]=c;else delete a[u];writeAll(CFG,a);paintRow()}
  function blank(){return {limit:0,more:15,bed:{on:false,from:'22:00',to:'06:00'},pin:null}}
  function isOn(c){c=c||cfg();return !!(c&&(c.limit>0||(c.bed&&c.bed.on)))}
  function today(){var d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
  function use(){
    var u=who(),a=readAll(USE),x=u&&a[u];
    if(!x||x.day!==today())x={day:today(),sec:0,more:0,add:0,warned:0,open:0};
    return x;
  }
  function saveUse(x){var u=who();if(!u)return;var a=readAll(USE);a[u]=x;writeAll(USE,a)}
  function allowed(c,x){return c.limit*60+(x.add||0)}

  /* ---------- وقت النوم ---------- */
  function mins(s){var m=/^(\d{1,2}):(\d{2})$/.exec(s||'');return m?(+m[1])*60+(+m[2]):-1}
  function inBed(c){
    if(!c||!c.bed||!c.bed.on)return false;
    var f=mins(c.bed.from),t=mins(c.bed.to);if(f<0||t<0||f===t)return false;
    var d=new Date(),m=d.getHours()*60+d.getMinutes();
    return f<t?(m>=f&&m<t):(m>=f||m<t);
  }
  function clock(s){var m=mins(s),d=new Date();d.setHours(Math.floor(m/60),m%60,0,0);return fmtTime(d.toISOString())}

  /* ---------- العدّ ---------- */
  function calling(){
    var o=$('callOverlay');
    return !!((typeof inCall!=='undefined'&&inCall)||(typeof inRoomCall!=='undefined'&&inRoomCall)||(o&&o.classList.contains('on')));
  }
  function why(c,x){
    if(!c)return '';
    if(inBed(c)&&!(x.open&&x.open>Date.now()))return 'bed';
    if(c.limit>0&&x.sec>=allowed(c,x)&&!(x.open&&x.open>Date.now()))return 'day';
    return '';
  }
  function tick(){
    var now=Date.now(),gap=last?Math.min(now-last,20000):0;last=now;
    var c=cfg();
    if(!isOn(c)){hideLock();return}
    var x=use();
    if(shown==='adjust'||shown==='gift')return;   // نافذة الإعداد أو اختيار الوقت مفتوحة: لا عدّ ولا شاشة
    if(document.visibilityState==='visible'&&!calling()&&!shown&&!(typeof appLocked!=='undefined'&&appLocked))x.sec+=gap/1000;
    if(c.limit>0&&!x.warned&&c.limit>=10&&x.sec>=allowed(c,x)-300&&x.sec<allowed(c,x)&&!inBed(c)){
      x.warned=1;toast('بقيت ٥ دقائق من وقتك اليوم. أكمل ما بدأته على مهل.','',{icon:'clock'});
    }
    saveUse(x);
    var w=why(c,x);
    if(w&&!calling())showLock(w,c,x);else hideLock();
  }
  function start(){
    if(started)return;started=true;
    last=Date.now();
    timer=setInterval(tick,5000);
    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState==='visible'){last=Date.now();tick()}else{tick();last=0}
    });
    // مكالمة ترن: تختفي الشاشة فورًا ليظهر زر الرد
    var o=$('callOverlay');
    if(o&&window.MutationObserver)new MutationObserver(function(){tick()}).observe(o,{attributes:true,attributeFilter:['class']});
    tick();
  }

  /* ---------- الشكل ---------- */
  function css(){
    if($('stCss'))return;
    var s=document.createElement('style');s.id='stCss';
    s.textContent=''
      // تحت نافذة المكالمة (400) لتصل المكالمات، وفوق كل ما سواها في البرنامج
      +'.st-lock{position:fixed;inset:0;z-index:398;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:calc(24px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom));overflow-y:auto}'
      +'.st-lock.hidden{display:none}'
      +'.st-box{width:100%;max-width:360px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px}'
      +'.st-box .star-mark{width:64px;height:64px;margin-bottom:6px}'
      +'.st-h{font-size:calc(20px*var(--fs));font-weight:700;color:var(--ink);margin:0}'
      +'.st-p{font-size:calc(16px*var(--fs));color:var(--sub);margin:0;line-height:1.6}'
      +'.st-when{font-size:calc(14px*var(--fs));color:var(--saffron-ink);background:var(--saffron-soft);border-radius:999px;padding:6px 14px;margin:4px 0 8px}'
      +'.st-acts{display:flex;flex-direction:column;gap:10px;width:100%;margin-top:6px}'
      +'.st-note{font-size:calc(13px*var(--fs));color:var(--sub);margin-top:6px;line-height:1.6}'
      +'.st-pick{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:100%}'
      +'.st-use{display:flex;flex-direction:column;gap:6px;background:var(--surface-2);border-radius:16px;padding:12px 14px;margin:2px 0 10px}'
      +'.st-use b{font-size:calc(16px*var(--fs));color:var(--ink);font-weight:700}'
      +'.st-use small{font-size:calc(13px*var(--fs));color:var(--sub)}'
      +'.st-bar{height:8px;border-radius:999px;background:var(--surface);overflow:hidden}'
      +'.st-bar i{display:block;height:100%;border-radius:999px;background:var(--accent);inline-size:0}'
      +'.st-bar.full i{background:var(--saffron)}'
      +'#stModal .seg{flex-wrap:wrap}'
      +'#stModal .set-row.wraps>.seg{flex:1 1 100%}'
      +'.st-times{display:flex;gap:10px;flex-wrap:wrap;padding:0 0 8px}'
      +'.st-times label{display:flex;flex-direction:column;gap:4px;flex:1 1 120px;font-size:calc(13px*var(--fs));color:var(--sub)}'
      +'.st-times input{margin:0;min-height:var(--tap,44px);padding:8px 12px;border-radius:12px}'
      +'.st-ro{opacity:.55;pointer-events:none}'
      +'.st-gate{display:flex;flex-direction:column;gap:8px;background:var(--accent-soft);color:var(--ink);border-radius:16px;padding:12px 14px;margin-bottom:10px}'
      +'.st-gate p{margin:0;font-size:calc(14px*var(--fs));line-height:1.6}'
      +'.st-pin{z-index:700}';
    document.head.appendChild(s);
  }
  function star(){return '<div class="star-mark" aria-hidden="true"><i></i><i></i><b><span></span><span></span><span></span></b></div>'}
  /* مدة بكلمات عادية، في عنصر وحده حتى تُترجم كما هي */
  function mn(m){return arDigits(m)+' '+(m>=3&&m<=10?'دقائق':'دقيقة')}
  function dur(sec){
    var m=Math.floor(sec/60),h=Math.floor(m/60),r=m%60,t;
    if(!h)t=mn(m);
    else t=(h===1?'ساعة واحدة':h===2?'ساعتان':arDigits(h)+' ساعات')+(r?' و'+mn(r):'');
    return '<span class="st-d">'+t+'</span>';
  }

  /* ---------- شاشة النهاية ---------- */
  function lockBox(){
    if(lockEl)return lockEl;
    css();
    lockEl=document.createElement('div');lockEl.id='stLock';lockEl.className='st-lock hidden';
    lockEl.setAttribute('role','dialog');lockEl.setAttribute('aria-modal','true');lockEl.setAttribute('aria-labelledby','stLockH');
    document.body.appendChild(lockEl);
    return lockEl;
  }
  function showLock(w,c,x){
    var el=lockBox(),key=w+'|'+(x.more||0)+'|'+(c.more||0)+'|'+(c.pin?1:0);
    if(shown===key&&!el.classList.contains('hidden'))return;
    var first=!shown;shown=key;
    var h,p,when;
    if(w==='bed'){
      h='وقت النوم';
      p='البرنامج يرتاح الآن وأنت كذلك. رسائلك تنتظرك في الصباح.';
      when='يعود البرنامج الساعة <span class="noi18n">'+esc(clock(c.bed.to))+'</span>';
    }else{
      h='انتهى وقتك اليوم';
      p='أحسنت، نلتقي غدًا. رسائلك تنتظرك.';
      when='يعود البرنامج بعد منتصف الليل';
    }
    var b='';
    if(w==='day'&&c.more>0&&!x.more)b+='<button type="button" class="m-btn lg full" onclick="ScreenTime.more()"><span>'+label2('setMore',c.more)+' أخرى</span></button>';
    if(c.pin)b+='<button type="button" class="m-btn tonal lg full" onclick="ScreenTime.parent()"><span>🔑</span><span>أعطِ وقتًا برمز الأهل</span></button>';
    else b+='<button type="button" class="m-btn ghost lg full" onclick="ScreenTime.adjust()"><span>غيّر الحد أو أطفئه</span></button>';
    el.innerHTML='<div class="st-box">'+star()
      +'<h2 class="st-h" id="stLockH">'+h+'</h2>'
      +'<p class="st-p">'+p+'</p>'
      +'<div class="st-when">'+when+'</div>'
      +'<div class="st-acts">'+b+'</div>'
      +'<div class="st-note">المكالمات تصلك كالعادة، وتصلك تنبيهات الرسائل.</div>'
      +'</div>';
    el.classList.remove('hidden');
    document.documentElement.classList.add('st-locked');
    if(first){
      // ما يعمل تحت الشاشة يسكت: فيديو أو صوت أو صورة مكبّرة
      [].forEach.call(document.querySelectorAll('video,audio'),function(v){try{if(!v.closest('#callOverlay,#grpCallStage'))v.pause()}catch(e){}});
      [].forEach.call(document.querySelectorAll('.modal-backdrop.on'),function(m){if(m.id&&parseInt(getComputedStyle(m).zIndex,10)>398)hideModal(m.id)});
      if(document.activeElement&&document.activeElement.blur)try{document.activeElement.blur()}catch(e){}
      try{var f=el.querySelector('button');if(f)f.focus({preventScroll:true})}catch(e){}
    }
  }
  function hideLock(){
    if(!shown)return;shown='';
    if(lockEl)lockEl.classList.add('hidden');
    document.documentElement.classList.remove('st-locked');
  }
  function more(){
    var c=cfg(),x=use();if(!c||x.more||!(c.more>0))return;
    x.more=1;x.add=(x.add||0)+c.more*60;x.sec=Math.min(x.sec,allowed(c,x)-c.more*60);saveUse(x);
    hideLock();tick();
    toast('لديك '+label2('setMore',c.more)+' أخرى. استمتع بها.','ok');
  }
  async function parentGive(){
    var ok=await askPin('check');if(ok!==true)return;
    var c=cfg(),x=use(),w=why(c,x);
    hideLock();
    var pick=await chooseGift(w);
    if(!pick){tick();return}
    x=use();
    if(pick==='rest'){var d=new Date();d.setHours(24,0,0,0);x.open=d.getTime()}
    else{var s=pick*60;if(w==='bed')x.open=Date.now()+s*1000;else{x.add=(x.add||0)+s;x.sec=Math.min(x.sec,allowed(c,x)-s)}}
    saveUse(x);tick();
    toast(pick==='rest'?'البرنامج مفتوح لبقية اليوم.':(pick===60?'أضفت ساعة واحدة.':'أضفت '+mn(pick)+'.'),'ok');
  }
  function chooseGift(w){
    return new Promise(function(res){
      var el=lockBox();shown='gift';
      el.innerHTML='<div class="st-box">'+star()
        +'<h2 class="st-h" id="stLockH">كم تعطي من الوقت؟</h2>'
        +'<p class="st-p">'+(w==='bed'?'لوقت النوم الليلة فقط.':'لهذا اليوم فقط، ثم يعود الحد كما هو.')+'</p>'
        +'<div class="st-acts">'
        +'<button type="button" class="m-btn lg full" data-g="15"><span>١٥ دقيقة</span></button>'
        +'<button type="button" class="m-btn tonal lg full" data-g="60"><span>ساعة</span></button>'
        +'<button type="button" class="m-btn tonal lg full" data-g="rest"><span>لبقية اليوم</span></button>'
        +'<button type="button" class="m-btn ghost lg full" data-g=""><span>إلغاء</span></button>'
        +'</div></div>';
      el.classList.remove('hidden');
      [].forEach.call(el.querySelectorAll('[data-g]'),function(b){b.onclick=function(){var g=b.getAttribute('data-g');shown='';res(g==='rest'?'rest':(g?+g:null))}});
      try{el.querySelector('button').focus({preventScroll:true})}catch(e){}
    });
  }
  function adjust(){
    var c=cfg();if(c&&c.pin)return;
    hideLock();shown='adjust';   // لا تعود الشاشة ما دامت نافذة الإعداد مفتوحة
    open();
  }

  /* ---------- رمز الأهل ---------- */
  function fails(){try{var o=JSON.parse(lsGet(FAIL)||'null');return o&&typeof o.n==='number'?o:{n:0,until:0}}catch(e){return {n:0,until:0}}}
  function waitLeft(){return Math.max(0,Math.ceil((fails().until-Date.now())/1000))}
  function addFail(){var f=fails();f.n++;if(f.n%5===0)f.until=Date.now()+30000*Math.pow(2,Math.min(6,f.n/5-1));lsSet(FAIL,JSON.stringify(f))}
  async function hash(pin,salt,iter){
    if(typeof _pinHash==='function')return _pinHash(pin,salt,iter);
    var S=crypto.subtle,k=await S.importKey('raw',new TextEncoder().encode(String(pin)),'PBKDF2',false,['deriveBits']);
    var raw=atob(salt),u=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)u[i]=raw.charCodeAt(i);
    var bits=new Uint8Array(await S.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:u,iterations:iter},k,256)),s='';
    for(var j=0;j<bits.length;j++)s+=String.fromCharCode(bits[j]);return btoa(s);
  }
  function newSalt(){var u=new Uint8Array(16),s='';crypto.getRandomValues(u);for(var i=0;i<16;i++)s+=String.fromCharCode(u[i]);return btoa(s)}
  async function pinOk(pin){
    var c=cfg();if(!c||!c.pin)return false;
    var h=await hash(pin,c.pin.salt,c.pin.iter||ITER);
    if(h.length!==c.pin.hash.length)return false;
    var d=0;for(var i=0;i<h.length;i++)d|=h.charCodeAt(i)^c.pin.hash.charCodeAt(i);
    return d===0;
  }
  function pinBox(){
    if(pinEl)return pinEl;
    css();
    pinEl=document.createElement('div');pinEl.id='stPin';pinEl.className='app-lock st-pin hidden';
    pinEl.setAttribute('role','dialog');pinEl.setAttribute('aria-modal','true');pinEl.setAttribute('aria-labelledby','stPinH');
    var keys=['1','2','3','4','5','6','7','8','9','','0','del'];
    pinEl.innerHTML='<div class="al-box">'
      +'<div class="al-ic" aria-hidden="true">🔑</div>'
      +'<div class="al-title" id="stPinH"></div>'
      +'<div class="al-sub" id="stPinSub"></div>'
      +'<div class="al-dots" id="stPinDots" aria-hidden="true"></div>'
      +'<div class="al-msg" id="stPinMsg" role="status" aria-live="polite"></div>'
      +'<div class="al-pad">'+keys.map(function(k){
        if(!k)return '<span class="al-key invisible" aria-hidden="true"></span>';
        if(k==='del')return '<button type="button" class="al-key al-del" data-k="del" aria-label="امسح رقمًا">⌫</button>';
        return '<button type="button" class="al-key noi18n" data-k="'+k+'">'+k+'</button>';
      }).join('')+'</div>'
      +'<div class="al-foot">'
      +'<button type="button" class="al-link hidden" id="stPinForgot">نسيت الرمز؟</button>'
      +'<button type="button" class="al-link" id="stPinCancel">إلغاء</button>'
      +'</div></div>';
    document.body.appendChild(pinEl);
    [].forEach.call(pinEl.querySelectorAll('[data-k]'),function(b){b.onclick=function(){pinKey(b.getAttribute('data-k'))}});
    $('stPinCancel').onclick=function(){pinDone(null)};
    $('stPinForgot').onclick=forgot;
    document.addEventListener('keydown',function(e){
      if(!pinEl||pinEl.classList.contains('hidden'))return;
      if(/^[0-9]$/.test(e.key)){pinKey(e.key);e.preventDefault()}
      else if(e.key==='Backspace'){pinKey('del');e.preventDefault()}
      else if(e.key==='Escape'){pinDone(null);e.preventDefault()}
    },true);
    return pinEl;
  }
  function pinPaint(){
    var t={check:'أدخل رمز الأهل',set1:'اختر رمزًا للأهل من ٤ أرقام',set2:'أدخل الرمز مرة أخرى'};
    $('stPinH').textContent=t[pinMode]||'';
    $('stPinSub').textContent=pinMode==='set1'?'لا يتغير حد الوقت بعده إلا بهذا الرمز':'';
    var h='';for(var i=0;i<4;i++)h+='<span class="al-dot'+(i<pinEntry.length?' on':'')+'"></span>';
    $('stPinDots').innerHTML=h;
    $('stPinForgot').classList.toggle('hidden',pinMode!=='check');
  }
  function pinMsg(t,bad){var m=$('stPinMsg');m.textContent=t||'';m.classList.toggle('bad',!!bad);
    if(bad){var d=$('stPinDots');d.classList.remove('shake');void d.offsetWidth;d.classList.add('shake')}}
  function askPin(mode){
    return new Promise(function(res){
      if(pinRes){var p=pinRes;pinRes=null;p(null)}
      pinRes=res;pinMode=mode;pinEntry='';pinFirst='';
      var el=pinBox();pinPaint();pinMsg('');
      el.classList.remove('hidden');
      var w=waitLeft();if(mode==='check'&&w)pinMsg('محاولات خاطئة كثيرة. حاول بعد '+arDigits(w)+' ثانية.',true);
      try{el.querySelector('.al-key').focus({preventScroll:true})}catch(e){}
    });
  }
  function pinDone(v){var r=pinRes;pinRes=null;pinEntry='';pinFirst='';if(pinEl)pinEl.classList.add('hidden');if(r)r(v)}
  function pinKey(k){
    if(pinBusy||!pinEl||pinEl.classList.contains('hidden'))return;
    if(k==='del'){pinEntry=pinEntry.slice(0,-1);pinPaint();return}
    if(!/^[0-9]$/.test(k)||pinEntry.length>=4)return;
    if(pinMode==='check'&&waitLeft()){pinMsg('محاولات خاطئة كثيرة. حاول بعد '+arDigits(waitLeft())+' ثانية.',true);return}
    pinEntry+=k;pinPaint();
    if(pinEntry.length===4)setTimeout(pinSubmit,120);
  }
  async function pinSubmit(){
    var pin=pinEntry;if(pin.length!==4)return;
    if(pinMode==='set1'){pinFirst=pin;pinMode='set2';pinEntry='';pinPaint();pinMsg('');return}
    if(pinMode==='set2'){
      if(pin!==pinFirst){pinMode='set1';pinEntry='';pinFirst='';pinPaint();pinMsg('الرمزان غير متطابقين. حاول مرة أخرى.',true);return}
      pinDone(pin);return;
    }
    pinBusy=true;var ok=false;
    try{ok=await pinOk(pin)}catch(e){ok=false}
    pinBusy=false;
    if(ok){lsDel(FAIL);pinDone(true);return}
    addFail();pinEntry='';pinPaint();
    var w=waitLeft();pinMsg(w?'محاولات خاطئة كثيرة. حاول بعد '+arDigits(w)+' ثانية.':'الرمز غير صحيح.',true);
  }
  /* من نسي رمز الأهل: نخرجه من حسابه في هذا الجهاز ونمسح حد الوقت فيه. الدخول بعدها يحتاج كلمة مرور الحساب */
  async function forgot(){
    pinDone(null);
    var ok=await uiConfirm('نسيت رمز الأهل؟','سنمسح حد الوقت وقفل الأهل من هذا الجهاز، ونخرجك من حسابك فيه. ادخل بعدها باسمك وكلمة المرور، وضع حدًّا جديدًا إن أردت.','امسحه وأخرجني',true);
    if(!ok)return;
    saveCfg(null);var a=readAll(USE);delete a[who()];writeAll(USE,a);lsDel(FAIL);
    hideLock();hideModal('stModal');
    if(typeof signOutNow==='function')await signOutNow(false);
  }

  /* ---------- نافذة الإعداد ---------- */
  function modal(){
    var m=$('stModal');if(m)return m;
    css();
    m=document.createElement('div');m.id='stModal';m.className='modal-backdrop';
    m.onclick=function(e){if(e.target===m)hideModal('stModal')};
    m.innerHTML='<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="stModalH">'
      +'<div class="modal-hdr"><h3 id="stModalH">⏳ وقت البرنامج</h3><button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'stModal\')" aria-label="إغلاق">'+ic('close')+'</button></div>'
      +'<div id="stBody"></div></div>';
    document.body.appendChild(m);
    modalHooks.stModal=function(){editOk=false;if(shown==='adjust')shown='';tick()};
    return m;
  }
  function seg(list,cur,fn,label){
    return '<div class="seg" role="group" aria-label="'+label+'">'+list.map(function(v){
      return '<button type="button" class="'+(v===cur?'on':'')+'" aria-pressed="'+(v===cur)+'" onclick="ScreenTime.'+fn+'('+v+')">'+label2(fn,v)+'</button>';
    }).join('')+'</div>';
  }
  function label2(fn,v){
    if(fn==='setLimit')return v===0?'بدون حد':v<60?mn(v):v===60?'ساعة واحدة':v===120?'ساعتان':arDigits(v/60)+' ساعات';
    return v===0?'بلا':mn(v);
  }
  function paint(){
    var box=$('stBody');if(!box)return;
    var c=cfg()||blank(),x=use(),locked=!!c.pin&&!editOk,h='';
    if(locked)h+='<div class="st-gate"><p>الأهل وضعوا رمزًا لهذا الإعداد. لا يتغير إلا بالرمز.</p>'
      +'<button type="button" class="m-btn sm" onclick="ScreenTime.unlock()"><span>🔑</span><span>افتح برمز الأهل</span></button></div>';
    var left=c.limit>0?Math.max(0,allowed(c,x)-x.sec):0,pct=c.limit>0?Math.min(100,Math.round(x.sec*100/Math.max(1,allowed(c,x)))):0;
    h+='<div class="st-use"><b><span>استخدمت البرنامج اليوم:</span> '+dur(x.sec)+'</b>'
      +(c.limit>0?'<div class="st-bar'+(pct>=100?' full':'')+'"><i style="inline-size:'+pct+'%"></i></div><small>'+(left>0?'<span>بقي لك:</span> '+dur(left):'انتهى وقت اليوم')+'</small>':'<small>يُحسب والبرنامج ظاهر أمامك فقط</small>')
      +'</div>';
    h+='<div class="'+(locked?'st-ro':'')+'"'+(locked?' aria-disabled="true"':'')+'>';
    h+='<div class="set-row wraps"><div><div class="sr-txt">الحد اليومي</div><div class="sr-sub">قبل نهايته بخمس دقائق يصلك تنبيه</div></div>'+seg(LIMITS,c.limit,'setLimit','الحد اليومي')+'</div>';
    if(c.limit>0)h+='<div class="set-row wraps"><div><div class="sr-txt">وقت إضافي</div><div class="sr-sub">مرة واحدة في اليوم عند النهاية</div></div>'+seg(MORE,c.more,'setMore','وقت إضافي')+'</div>';
    h+='<div class="set-row"><div><div class="sr-txt">وقت النوم</div><div class="sr-sub">يرتاح البرنامج في هذه الساعات كل يوم</div></div>'
      +'<label class="switch" aria-label="وقت النوم"><input type="checkbox" '+(c.bed&&c.bed.on?'checked ':'')+'onchange="ScreenTime.setBed(this.checked)"><span></span></label></div>';
    if(c.bed&&c.bed.on)h+='<div class="st-times"><label>من<input type="time" value="'+esc(c.bed.from)+'" onchange="ScreenTime.setBedTime(\'from\',this.value)"></label>'
      +'<label>إلى<input type="time" value="'+esc(c.bed.to)+'" onchange="ScreenTime.setBedTime(\'to\',this.value)"></label></div>';
    h+='<div class="set-row"><div><div class="sr-txt">قفل الأهل</div><div class="sr-sub">رمز من ٤ أرقام. بدونه لا يتغير الحد ولا يُطفأ</div></div>'
      +'<label class="switch" aria-label="قفل الأهل"><input type="checkbox" '+(c.pin?'checked ':'')+'onchange="ScreenTime.setPin(this.checked)"><span></span></label></div>';
    if(c.pin&&editOk)h+='<button type="button" class="m-btn tonal sm" onclick="ScreenTime.changePin()"><span>🔢</span><span>غيّر رمز الأهل</span></button>';
    h+='</div>';
    h+='<div class="look-hint">يبدأ العدّ من جديد بعد منتصف الليل، ووقت المكالمات لا يُحسب. الإعداد لهذا الجهاز وهذا الحساب فقط.</div>'
      +'<div class="look-hint">البرنامج لا يستطيع أن يغلق نفسه في الهاتف، فتغطيه شاشة لطيفة حتى الغد، وتبقى المكالمات تصلك. لقيود أقوى استعمل أدوات الأهل في الهاتف نفسه.</div>';
    box.innerHTML=h;
  }
  function open(){
    if(!who()){toast('ادخل إلى حسابك أولًا.','err');return}
    modal();paint();showModal('stModal');
  }
  async function guard(){
    var c=cfg();if(!c||!c.pin||editOk)return true;
    var ok=await askPin('check');if(ok===true){editOk=true;return true}
    paint();return false;
  }
  function change(fn){return async function(v,w){if(!(await guard()))return;var c=cfg()||blank();fn(c,v,w);saveCfg(c);paint();tick()}}
  var setLimit=change(function(c,v){c.limit=LIMITS.indexOf(v)>=0?v:0;if(c.limit>0&&!cfg())c.more=15});
  var setMore=change(function(c,v){c.more=MORE.indexOf(v)>=0?v:0});
  var setBed=change(function(c,on){c.bed=c.bed||{from:'22:00',to:'06:00'};c.bed.on=!!on});
  var setBedTime=change(function(c,k,v){if(mins(v)<0)return;c.bed=c.bed||{on:true,from:'22:00',to:'06:00'};c.bed[k]=v});
  async function setPin(on){
    var c=cfg()||blank();
    if(on){
      var pin=await askPin('set1');if(!pin){paint();return}
      c=cfg()||blank();
      var salt=newSalt();c.pin={salt:salt,iter:ITER,hash:await hash(pin,salt,ITER)};
      saveCfg(c);editOk=true;lsDel(FAIL);
      toast('وضعت قفل الأهل. لا يتغير حد الوقت بعده إلا بالرمز.','ok');
    }else{
      if(!(await guard()))return;
      c=cfg();if(c){c.pin=null;saveCfg(c)}
      toast('أزلت قفل الأهل.','ok');
    }
    paint();
  }
  async function changePin(){
    if(!(await guard()))return;
    var pin=await askPin('set1');if(!pin)return;
    var c=cfg();if(!c||!c.pin)return;
    var salt=newSalt();c.pin={salt:salt,iter:ITER,hash:await hash(pin,salt,ITER)};saveCfg(c);
    toast('غيّرت رمز الأهل.','ok');
  }
  async function unlock(){if(await guard())paint()}

  /* السطر في «الخيارات» */
  function paintRow(){
    var s=$('stSub');if(!s)return;
    var c=cfg();
    if(!isOn(c)){s.textContent='حد يومي، ووقت للنوم، وقفل للأهل';return}
    var x=use(),p=[];
    if(c.limit>0)p.push('<span>الحد:</span> <span>'+label2('setLimit',c.limit)+'</span>');
    if(c.bed&&c.bed.on)p.push('<span>وقت النوم</span>');
    p.push('<span>اليوم:</span> '+dur(x.sec));
    s.innerHTML=p.join(' · ');
  }
  setInterval(function(){if($('stModal')&&$('stModal').classList.contains('on'))paint();paintRow()},30000);

  // يعمل كل ٥ ثوانٍ ولا يعدّ إلا لحساب شغّل الحد (الملف لا يُحمَّل لغيره)
  start();
  (function boot(){if(typeof me!=='undefined'&&me){paintRow();return}setTimeout(boot,1500)})();

  return {open:open,start:start,more:more,parent:parentGive,adjust:adjust,unlock:unlock,
    setLimit:setLimit,setMore:setMore,setBed:setBed,setBedTime:setBedTime,setPin:setPin,changePin:changePin,
    _tick:tick};
})();
