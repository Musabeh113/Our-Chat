/* =========================================================
   Phone numbers: my own, confirmed with a code that Google sends, and asking people by theirs. (Who asks me: Door in family.js.)
   This file comes when one of these is opened.
   The server keeps a fingerprint of my number and its last three digits. The numbers I look for are compared there and not kept, and of
   the contacts of the phone it gets those that were chosen in the phone's own list, and no others.
   ========================================================= */
if(!window.Phone)window.Phone=(function(){

  /* ---------- numbers as people write them ---------- */
  var DIAL=('AF93 AX358 AL355 DZ213 AS1684 AD376 AO244 AI1264 AG1268 AR54 AM374 AW297 AU61 AT43 AZ994 BS1242 BH973 BD880 BB1246 BY375 BE32 BZ501 BJ229 BM1441 BT975 '
    +'BO591 BA387 BW267 BR55 VG1284 BN673 BG359 BF226 BI257 KH855 CM237 CA1 CV238 KY1345 CF236 TD235 CL56 CN86 CO57 KM269 CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 '
    +'CY357 CZ420 DK45 DJ253 DM1767 DO1809 EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FK500 FO298 FJ679 FI358 FR33 GF594 PF689 GA241 GM220 GE995 DE49 GH233 GI350 GR30 '
    +'GL299 GD1473 GP590 GU1671 GT502 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 IN91 ID62 IR98 IQ964 IE353 IL972 IT39 JM1876 JP81 JO962 KZ7 KE254 KI686 XK383 KW965 '
    +'KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 YT262 MX52 FM691 MD373 MC377 MN976 '
    +'ME382 MS1664 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NC687 NZ64 NI505 NE227 NG234 NU683 KP850 MK389 MP1670 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 '
    +'PL48 PT351 PR1787 QA974 RE262 RO40 RU7 RW250 SH290 KN1869 LC1758 PM508 VC1784 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SX1721 SK421 SI386 SB677 SO252 '
    +'ZA27 KR82 SS211 ES34 LK94 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TO676 TT1868 TN216 TR90 TM993 TC1649 TV688 UG256 UA380 AE971 GB44 US1 UY598 '
    +'UZ998 VU678 VE58 VN84 WF681 YE967 ZM260 ZW263').split(' ');
  // Where this phone is, by its clock. Only a first guess: people see it, and can choose another
  var ZONE={'Asia/Dubai':'AE','Asia/Muscat':'OM','Asia/Riyadh':'SA','Asia/Kuwait':'KW','Asia/Bahrain':'BH','Asia/Qatar':'QA','Asia/Aden':'YE','Asia/Baghdad':'IQ','Asia/Amman':'JO',
    'Asia/Beirut':'LB','Asia/Damascus':'SY','Asia/Gaza':'PS','Asia/Hebron':'PS','Africa/Cairo':'EG','Africa/Khartoum':'SD','Africa/Tripoli':'LY','Africa/Tunis':'TN','Africa/Algiers':'DZ',
    'Africa/Casablanca':'MA','Africa/Nouakchott':'MR','Africa/Addis_Ababa':'ET','Africa/Asmara':'ER','Africa/Asmera':'ER','Africa/Djibouti':'DJ','Africa/Mogadishu':'SO','Africa/Nairobi':'KE',
    'Asia/Karachi':'PK','Asia/Kolkata':'IN','Asia/Calcutta':'IN','Asia/Dhaka':'BD','Asia/Manila':'PH','Europe/Istanbul':'TR','Asia/Istanbul':'TR','Europe/London':'GB'};
  var LIKE={AE:'050 123 4567',SA:'050 123 4567',ET:'091 123 4567',EG:'0100 123 4567'};
  var ZERO=/^(39|378|225|242|241)$/;     // here the 0 in front stays when the country is written before it

  function dial(cc){for(var i=0;i<DIAL.length;i++)if(DIAL[i].slice(0,2)===cc)return DIAL[i].slice(2);return ''}
  function home(){     // phone_cc: the country of my own number, once it was confirmed
    var z='',l=/-([A-Z]{2})\b/.exec(navigator.language||'');
    try{z=Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){}
    return [lsGet('phone_cc'),ZONE[z],l&&l[1],'AE'].filter(function(c){return c&&dial(c)})[0];
  }
  function cut(n){     // 971501234567 -> 971, 501234567
    for(var i=4;i>0;i--){var d=n.slice(0,i);if(DIAL.some(function(x){return x.slice(2)===d}))return [d,n.slice(i)]}
    return ['',n];
  }
  // 0501234567, 00971 50 123 4567, +971 (0)50-1234567, ٠٥٠١٢٣٤٥٦٧ -> +971501234567. Nothing for what cannot be a number.
  function full(raw,cc){
    var s=normDigits(raw).replace(/[^\d+]/g,''),d=dial(cc||home()),n,c;
    if(s.charAt(0)==='+')n=s.replace(/\D/g,'');
    else if(s.slice(0,2)==='00')n=s.slice(2);
    else if(s.charAt(0)!=='0'&&s.length>10&&s.indexOf(d)===0)n=s;     // with its country, and without the +
    else n=d+(ZERO.test(d)?s:s.replace(/^0+/,''));
    c=cut(n);if(!ZERO.test(c[0]))n=c[0]+c[1].replace(/^0+/,'');
    return /^[1-9]\d{7,14}$/.test(n)&&(c[0]!=='971'||n.length===11||n.length===12)?'+'+n:'';
  }
  function show(n){     // +971 50 123 4567
    var c=cut(n.slice(1)),r=c[1],o=['+'+c[0]];
    ({8:[4,4],9:[2,3,4],10:[3,3,4]}[r.length]||[3,3,3,6]).forEach(function(k){if(r){o.push(r.slice(0,k));r=r.slice(k)}});
    return o.join(' ');
  }
  // The phone knows the names of the countries in every language
  var lands=null;
  function select(id){
    if(!lands){
      var dn=null;try{dn=new Intl.DisplayNames([uiLocale()],{type:'region'})}catch(e){}
      lands=DIAL.map(function(x){var cc=x.slice(0,2);return {cc:cc,nm:dn?dn.of(cc):cc,d:x.slice(2)}}).sort(function(a,b){return a.nm.localeCompare(b.nm,uiLocale())});
    }
    var cc=home();
    return '<select id="'+id+'" class="noi18n">'+lands.map(function(l){
      return '<option value="'+l.cc+'"'+(l.cc===cc?' selected':'')+'>'+esc(l.nm)+' (\u2066+'+l.d+'\u2069)</option>'}).join('')+'</select>';
  }
  // In the page for adding: only under a number that came without its country
  function country(raw){
    var b=$('afCountry'),need=!/^(\+|00)/.test(normDigits(raw).replace(/[^\d+]/g,''));
    if(need&&!b.firstChild){b.innerHTML=select('afCc');$('afCc').setAttribute('aria-label',appWords('البلد'))}
    b.classList.toggle('hidden',!need);
  }

  /* ---------- asking somebody ---------- */
  // sent, none, me, friend, done (they had asked me already), many, err
  async function ask(n){
    var r;try{r=await db.rpc('friend_ask',{p_phone:n})}catch(e){r={error:e}}
    return r.error||!r.data?{state:isTooMany(r)?'many':'err'}:r.data;
  }
  var MANY='أرسلت طلبات كثيرة اليوم. أكمل غدًا.',NOT='لم نستطع الوصول، تأكد من الإنترنت وحاول مرة أخرى.';
  function invite(n){shareMyCode('wa',n.slice(1))}
  async function add(raw){
    var m=$('m-friend'),b=$('btnAddFriend'),n=full(raw,$('afCc')&&$('afCc').value);
    m.className='msg';m.textContent='';
    if(!n){m.textContent='هذا الرقم ناقص. اكتبه كاملًا كما هو محفوظ عندك.';return}
    if(needsNet())return;
    setBusy(b,true,'نرسل الطلب…');
    var r=await ask(n);
    setBusy(b,false);
    if(r.state==='done'){nearFinish(r.person);return}
    if(r.state==='friend'){
      m.className='msg ok';m.textContent='هذا الشخص موجود عندك من قبل.';
      setTimeout(function(){closeAddFriendModal();openChat(r.code)},700);return;
    }
    if(r.state==='sent'){
      $('i-fc').value='';afTyping();
      m.className='msg ok';m.textContent='أُرسل الطلب ✓ عندما يقبله صاحب الرقم ستجده في محادثاتك.';return;
    }
    if(r.state==='none'){
      m.className='msg af-none';m.innerHTML='<span>لا نجد أحدًا بهذا الرقم في دردشتنا.</span><button type="button" class="m-btn outlined sm">ادعُه بواتساب</button>';
      m.querySelector('button').onclick=function(){invite(n)};return;
    }
    m.textContent=r.state==='me'?'هذا رقمك أنت! اكتب رقم الشخص الذي تريد إضافته.':r.state==='many'?MANY:NOT;
  }

  /* ---------- from the contacts of the phone ---------- */
  // The phone shows its own list, and gives us only those who were chosen in it. (Chrome and Samsung on Android.)
  var people=[];
  async function pick(){
    var l;
    try{l=await navigator.contacts.select(['name','tel'],{multiple:true})}
    catch(e){if(!e||e.name!=='InvalidStateError')toast('لم تُفتح جهات الاتصال. اكتب الرقم بنفسك.','err');return}     // InvalidState: it is open already
    if(!l||!l.length||!me||needsNet())return;
    people=l.map(function(c){
      var t=(c.tel||[]).map(function(x){return full(x)}).filter(function(x,i,a){return x&&a.indexOf(x)===i});
      return {nm:String(c.name&&c.name[0]||'').trim()||(t[0]?show(t[0]):''),tels:t,n:t[0],state:'none'};
    }).filter(function(p){return p.n});
    if(!people.length){toast('لا يوجد رقم هاتف عند من اخترت.');return}
    closeAddFriendModal();
    var m=xSheet('phonePick','من جهات اتصالك','<p class="x-hint">نبحث عنهم في دردشتنا…</p>');
    if(!m.dataset.wired){m.dataset.wired='1';m.addEventListener('click',tap)}
    var all=[],bad='';
    people.forEach(function(p){p.tels.forEach(function(t){all.push([t,p])})});
    for(var i=0;i<all.length&&!bad;i+=200){
      var part=all.slice(i,i+200),r;
      try{r=await db.rpc('phone_here',{p_phones:part.map(function(x){return x[0]})})}catch(e){r={error:e}}
      if(r.error){bad=isTooMany(r)?'بحثت عن أرقام كثيرة اليوم. أكمل غدًا.':NOT;break}
      r.data.forEach(function(x){
        var p=part[x.i-1][1],rank=['none','here','asked','friend','me'];
        if(rank.indexOf(x.state)>rank.indexOf(p.state)){p.state=x.state;p.n=part[x.i-1][0];p.code=x.code}
      });
    }
    if(bad)m.querySelector('.x-body').innerHTML='<p class="x-hint">'+bad+'</p>';
    else draw();
  }
  function draw(){
    var m=$('phonePick'),ord={here:0,asked:1,friend:2};if(!m)return;
    people.sort(function(a,b){return (ord[a.state]||0)-(ord[b.state]||0)||a.nm.localeCompare(b.nm,'ar')});
    var part=function(on){return people.map(function(p,i){return p.state==='me'||(p.state!=='none')!==on?'':row(p,i)}).join('')};
    var here=part(true),not=part(false);
    m.querySelector('.x-body').innerHTML=(here?'<h4 class="pc-h">في دردشتنا الآن</h4>'+here:not?'':'<p class="x-hint">هذا رقمك أنت.</p>')
      +(not?'<h4 class="pc-h">'+(here?'ليسوا هنا بعد':'ليسوا في دردشتنا بعد. ادعُهم:')+'</h4>'+not:'');
  }
  function row(p,i){
    var b=function(kind,word){return '<button type="button" class="m-btn sm '+kind+'" data-i="'+i+'" aria-label="'+esc(appWords(word)+' '+p.nm)+'"><span>'+word+'</span></button>'};
    return '<div class="pc-row"><img class="near-av" src="'+esc(p.code?getAvatar(p.code):letterAvatar(p.nm,p.n,false))+'" alt=""><div class="near-txt"><b class="noi18n" dir="auto">'+esc(p.nm)+'</b>'
      +(p.state==='friend'?'<span>صديقك</span>':'')+'</div>'
      +(p.state==='friend'?b('tonal','مراسلة'):p.state==='here'?b('','أضف'):p.state==='asked'?'<span class="pc-done">أُرسل الطلب ✓</span>':b('outlined','دعوة'))+'</div>';
  }
  async function tap(e){
    var b=e.target.closest('[data-i]'),p=b&&people[b.dataset.i];if(!p)return;
    if(p.state==='friend'){hideModal('phonePick');openChat(p.code);return}
    if(p.state==='none'){invite(p.n);return}
    if(needsNet())return;
    setBusy(b,true,'…');
    var r=await ask(p.n);
    if(r.state==='many'||r.state==='err'){setBusy(b,false);toast(r.state==='many'?MANY:NOT,'err');return}
    p.state=r.state==='sent'?'asked':r.state==='done'?'friend':r.state;p.code=r.code||r.person&&r.person.code;
    if(r.state==='done')await nowFriends(r.person);
    draw();
  }

  /* ---------- my own number ---------- */
  var at='',clockT=null,wait=null;     // the page of the sheet, the clock of the next message, and the number that got a code
  var SAY={bad_phone:'هذا الرقم غير صحيح. اكتب رقم هاتف محمول.',soon:'انتظر قليلًا، ثم اطلب رمزًا آخر.',day:'طلبت رموزًا كثيرة اليوم. حاول غدًا.',
    full:'انتهت رموز اليوم. حاول غدًا.',region:'لا نرسل الرموز إلى هذا البلد بعد.',captcha:'لم تتأكد جوجل أنك لست برنامجًا. حاول مرة أخرى.',
    taken:'هذا الرقم محفوظ في حساب آخر.',changes:'غيّرت رقمك كثيرًا اليوم. حاول غدًا.',
    bad_code:'الرمز غير صحيح. انظر إلى الرسالة مرة أخرى.',expired:'انتهى هذا الرمز. اطلب رمزًا آخر.',closed:'هذا غير متاح لحسابك الآن.',network:NOT};
  function say(r){
    var m=$('phMsg');if(!m||!r||r.error==='shut')return;
    m.innerHTML='<span>'+(SAY[r.error]||(Door.nocode?NOT:'لم نستطع إرسال الرمز الآن. حاول بعد قليل.'))+'</span>'+(r.detail?' <small class="noi18n" dir="ltr">'+esc(r.detail)+'</small>':'');
  }
  async function fn(action,more){
    try{var r=await db.functions.invoke('phone',{body:Object.assign({action:action,lang:UI_LANG},more)});return r.error||!r.data?{error:'network'}:r.data}
    catch(e){return {error:'network'}}
  }
  function sheet(page,html){
    at=page;clearInterval(clockT);
    modalHooks.phoneSheet=function(){clearInterval(clockT);if(at==='code'&&wait)keep(Object.assign(wait,{shut:1}))};
    return xSheet('phoneSheet','رقم هاتفي',html);
  }
  function open(page){var m=$('phoneSheet');return at===page&&!!m&&m.classList.contains('on')}
  // It is kept until the window closes: people leave the app to read the message, and the phone may start it again meanwhile.
  // shut: they closed the page themselves, so it does not open by itself then (codeAgain in family.js)
  function keep(w){wait=w;try{if(w)sessionStorage.setItem('ourchat_code',JSON.stringify(w));else sessionStorage.removeItem('ourchat_code')}catch(e){}}
  function kept(){
    var w=wait;if(!w)try{w=JSON.parse(sessionStorage.getItem('ourchat_code')||'null')}catch(e){}
    return w&&w.u===me.user&&Date.now()-w.t<600000?w:null;
  }

  function mine(){
    if(!me||needsNet())return;
    wait=Door.nocode?null:kept();
    if(wait)codePage();else if(Door.tail)havePage();else numberPage();
  }
  function numberPage(){
    sheet('number','<p class="x-hint">يجدك من عنده رقمك، ويصلك طلبه لتقبل أو ترفض. ولا يظهر رقمك لأحد.</p>'
      +'<form id="phForm"><label for="phCc">البلد</label>'+select('phCc')
      +'<label for="phNo">رقمك</label><input id="phNo" class="ph-in" type="tel" dir="ltr" autocomplete="tel-national" placeholder="'+(LIKE[home()]||'')+'">'
      +(Door.nocode?'<div class="field-hint">في وقت التجربة يُحفظ رقمك بلا رمز تأكيد.</div>':'<div class="field-hint">تصلك رسالة من جوجل فيها رمز من ٦ أرقام.</div>')
      +'<div class="msg" id="phMsg" role="alert"></div>'
      +'<button type="submit" class="m-btn lg full" id="phGo"><span>'+(Door.nocode?'احفظ رقمي':'أرسل لي الرمز')+'</span></button></form>'
      +(Door.tail?'<button type="button" class="m-btn ghost full" id="phBack">رجوع</button>':'')+'<div id="phHuman"></div>');
    $('phCc').addEventListener('change',function(){$('phNo').placeholder=LIKE[this.value]||''});
    $('phForm').onsubmit=function(e){
      e.preventDefault();
      var n=full($('phNo').value,$('phCc').value);
      if(!n||/^\+971/.test(n)&&!/^\+9715\d{8}$/.test(n)){say({error:'bad_phone'});return}
      (Door.nocode?claim:send)(n,$('phGo'),$('phCc').value);
    };
    if(!isTouch())setTimeout(function(){var i=$('phNo');if(i)i.focus()},120);
    if(Door.tail)$('phBack').onclick=havePage;
  }
  /* While the numbers are tried out by known people, a number is kept without its code (supabase: phone_claim). It is marked as not
     confirmed, and it never takes a number that another account has */
  async function claim(n,b,cc){
    if(needsNet())return;
    $('phMsg').textContent='';
    setBusy(b,true,'نحفظ…');
    var page=at,r;
    try{r=await db.rpc('phone_claim',{p_phone:n})}catch(e){r={error:e}}
    r=r.error||!r.data?{error:'network'}:r.data.tail?{tail:r.data.tail}:{error:r.data.why==='day'?'changes':r.data.why};
    if(!r.tail){if(open(page)){setBusy(b,false);say(r)}return}
    if(cc&&n.indexOf('+'+dial(cc))===0)lsSet('phone_cc',cc);
    Door.tail=r.tail;Door.findable=true;Door.checked=false;
    await askDoor();
    toast('حُفظ رقمك ✓','ok');
    if(open(page))havePage();
  }
  async function send(n,b,cc){
    if(needsNet())return;
    $('phMsg').textContent='';
    setBusy(b,true,'نرسل الرمز…');
    var page=at,r=await fn('captcha');
    if(r.ok)r=await human(r).then(function(t){return fn('send',{phone:n,token:t,strict:!!r.strict})},function(e){return e});
    if(r.ok)keep({n:n,cc:cc,t:Date.now(),u:me.user});
    if(!open(page))return;     // they closed it meanwhile. When it opens again it asks for the code
    setBusy(b,false);
    if(r.ok)codePage();else say(r);
  }
  /* Google wants to see that somebody is there before it sends anything. Its file comes only now. Mostly it asks nothing, and sometimes
     it shows pictures to choose from. */
  function human(c){
    return new Promise(function(ok,no){
      var slow=setTimeout(function(){no({error:'network'})},25000),t=null,seen=false,gone=0;
      var end=function(f,x){clearInterval(t);clearTimeout(slow);f(x)};
      var go=function(){
        clearTimeout(slow);
        if(c.strict){
          grecaptcha.enterprise.ready(function(){grecaptcha.enterprise.execute(c.key,{action:'sendVerificationCode'}).then(ok,function(){no({error:'captcha'})})});
          return;
        }
        var box=$('phHuman'),d=document.createElement('div');if(!box){no({error:'shut'});return}
        box.innerHTML='';box.appendChild(d);
        try{
          grecaptcha.execute(grecaptcha.render(d,{sitekey:c.key,size:'invisible',badge:'inline',callback:function(x){end(ok,x)},'error-callback':function(){end(no,{error:'network'})}}));
        }catch(e){end(no,{error:'captcha'});return}
        // It does not say when somebody closes the pictures without choosing: they are just not there any more
        t=setInterval(function(){
          var f=document.querySelector('iframe[src*="/bframe"]'),on=!!f&&getComputedStyle(f).visibility!=='hidden';
          if(on){seen=true;gone=0}else if(seen&&++gone>3||!$('phHuman'))end(no,{error:'shut'});
        },500);
      };
      if(window.grecaptcha&&(c.strict?grecaptcha.enterprise&&grecaptcha.enterprise.execute:grecaptcha.render)){go();return}
      window.phoneHuman=go;
      loadScript(['https://www.google.com/recaptcha/'+(c.strict?'enterprise.js?render='+encodeURIComponent(c.key):'api.js?render=explicit')+'&hl='+UI_LANG+'&onload=phoneHuman'],
        null,function(){end(no,{error:'network'})});
    });
  }
  function codePage(){
    keep(Object.assign(wait,{shut:0}));
    sheet('code','<p class="x-hint">أرسلنا رمزًا من ٦ أرقام إلى هذا الرقم:</p><div class="ph-no noi18n" dir="ltr">'+esc(show(wait.n))+'</div>'
      +'<form id="phForm"><label for="phCode">الرمز</label><input id="phCode" class="ph-in ph-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" placeholder="••••••">'
      +'<div class="msg" id="phMsg" role="alert"></div><button type="submit" class="m-btn lg full" id="phGo"><span>أكّد رقمي</span></button></form>'
      +'<button type="button" class="m-btn tonal full" id="phAgain"></button><button type="button" class="m-btn ghost full" id="phOther">غيّر الرقم</button><div id="phHuman"></div>');
    var i=$('phCode');
    i.oninput=function(){var v=normDigits(i.value).replace(/\D/g,'').slice(0,6);if(v!==i.value)i.value=v;if(v.length===6)check()};
    $('phForm').onsubmit=function(e){e.preventDefault();check()};
    $('phAgain').onclick=function(){send(wait.n,this,wait.cc)};
    $('phOther').onclick=function(){keep(null);numberPage()};
    clock();clockT=setInterval(clock,1000);
    try{i.focus({preventScroll:true})}catch(e){}
  }
  function clock(){     // the server does not send two within 45 seconds
    var b=$('phAgain'),s=wait?Math.ceil((wait.t+46000-Date.now())/1000):0;if(!b||b.dataset.busy==='1')return;
    b.disabled=s>0;b.textContent=appWords(s>0?'أرسل رمزًا آخر بعد '+arDigits(s):'أرسل رمزًا آخر');
  }
  async function check(){
    var i=$('phCode'),b=$('phGo');if(b.dataset.busy==='1'||needsNet())return;
    if(!/^\d{6}$/.test(i.value)){say({error:'bad_code'});return}
    $('phMsg').textContent='';
    setBusy(b,true,'نتأكد…');
    var r=await fn('check',{code:i.value});
    if(!r.ok){
      if(!open('code'))return;
      setBusy(b,false);i.value='';say(r.error==='google'||r.error==='server'?{error:'network'}:r);
      try{i.focus({preventScroll:true})}catch(e){}
      return;
    }
    if(wait.cc&&wait.n.indexOf('+'+dial(wait.cc))===0)lsSet('phone_cc',wait.cc);
    keep(null);
    Door.tail=r.tail;Door.findable=true;
    await askDoor();     // whoever changes the number may have switched off that they are found
    toast('تم تأكيد رقمك ✓','ok');
    if(open('code'))havePage();
  }
  function havePage(){
    sheet('have','<div class="ph-have"><div><b class="ph-no noi18n" dir="ltr">••• ••• •'+esc(Door.tail)+'</b><span>لا يظهر رقمك لأحد</span></div>'+(Door.checked===false?'<span class="ph-ok no"><span>غير مؤكد</span></span>':'<span class="ph-ok">'+ic('checkCircle','svg-ic-sm')+'<span>مؤكد</span></span>')+'</div>'
      +'<div class="set-row ph-on"><div><div class="sr-txt">يجدني من عنده رقمي</div><div class="sr-sub">يصلك طلبه، وأنت تقبل أو ترفض</div></div>'
      +'<label class="switch" aria-label="يجدني من عنده رقمي"><input type="checkbox" id="phOn"'+(Door.findable?' checked':'')+'><span></span></label></div>'
      +'<button type="button" class="m-btn tonal full" id="phChange">تغيير الرقم</button><button type="button" class="m-btn ghost full err" id="phDrop">احذف رقمي</button>');
    $('phOn').onchange=async function(){
      var on=this.checked,r;if(needsNet()){this.checked=!on;return}
      this.disabled=true;
      try{r=await db.rpc('phone_findable',{p_on:on})}catch(e){r={error:e}}
      this.disabled=false;
      if(r.error){this.checked=!on;toast(NOT,'err');return}
      Door.findable=on;toast(on?'يجدك الآن من عنده رقمك ✓':'لن يجدك أحد برقمك ✓','ok');
    };
    $('phChange').onclick=numberPage;
    $('phDrop').onclick=async function(){
      if(!await uiConfirm('حذف رقمك؟','لن يجدك أحد به. وأصحابك يبقون عندك كما هم.','احذفه',true))return;
      var r;try{r=await db.rpc('phone_forget')}catch(e){r={error:e}}
      if(r.error){toast(NOT,'err');return}
      Door.tail='';drawDoor();hideModal('phoneSheet');toast('حُذف رقمك ✓','ok');
    };
  }

  return {add:add,pick:pick,mine:mine,country:country,full:full,show:show,busy:function(){return open('code')}};
})();
