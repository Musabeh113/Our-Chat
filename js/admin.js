/* =========================================================
   The reports page (v140). Only an admin's phone downloads this file: the server says who that is
   (supabase: my_status, is_admin), and every step here asks the server, which checks it again.
   An admin sees only the words that the person who reported sent with the report. Nothing else of the chat is opened.
   It is not in the files that every phone keeps (sw.js): it comes from the internet when an admin opens the app.
   ========================================================= */
var Admin=(function(){
  var REASON={spam:'رسائل مزعجة أو إعلانات',abuse:'إساءة أو تنمّر',sexual:'محتوى جنسي أو غير لائق',danger:'تهديد أو خطر على أحد',scam:'احتيال أو طلب مال',other:'سبب آخر'};
  var DONE={reviewed:'تمت المراجعة',deleted:'حُذفت الرسالة',banned:'أُوقف نهائيًا',suspended_1:'أُوقف يومًا',suspended_7:'أُوقف أسبوعًا',suspended_30:'أُوقف شهرًا',unbanned:'رُفع الإيقاف'};
  var open=0,rows=[],started=false,told=false,busy=false;

  function tr(s){return typeof xTr==='function'?xTr(s):s}
  function num(n){return typeof arDigits==='function'?arDigits(n):String(n)}
  function when(iso){return typeof xWhen==='function'?xWhen(iso):String(iso||'')}

  /* The button in «حسابي» > «الخيارات», with the number of reports that wait */
  function button(){
    var ax=$('axProfile');if(!ax)return;
    var sec=$('adminSec');
    if(!sec){
      ax.insertAdjacentHTML('beforebegin','<section class="prof-sec" id="adminSec"><div class="sec-h">🚩 <span>البلاغات</span></div>'
        +'<div class="look-hint">تظهر لك وحدك لأنك مشرف Our-Chat.</div>'
        +'<button type="button" class="m-btn tonal full" onclick="Admin.show()">🚩 <span>البلاغات</span> <b class="adm-badge hidden" id="adminBadge"></b></button></section>');
    }
    var b=$('adminBadge');if(b){b.textContent=num(open);b.classList.toggle('hidden',!open)}
  }

  function start(st){
    open=(st&&st.open)||0;
    button();
    if(!started){
      started=true;
      if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('message',function(e){if(e.data&&e.data.type==='OPEN_ADMIN')show()});
      document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')count()});
    }
    if(/[?&]admin=reports/.test(location.search)){
      try{history.replaceState({},document.title,location.pathname)}catch(e){}
      show();
    }else if(open&&!told){
      told=true;
      toast(open===1?tr('وصلك بلاغ جديد'):tr('لديك بلاغات جديدة')+': '+num(open),'',{icon:'info',ms:6000,action:tr('افتح'),onAction:show});
    }
  }

  async function count(){
    var r;try{r=await db.rpc('my_status')}catch(e){return}
    if(r&&!r.error&&r.data&&r.data.admin){open=r.data.open||0;button()}
  }

  function delKind(r){
    if(r&&r.comment_id!=null)return {btn:'احذف التعليق',done:'حُذف التعليق',qT:'حذف التعليق؟',qB:'يُحذف التعليق الذي في البلاغ عند الجميع، ولا يمكن إرجاعه.'};
    if(r&&r.post_id!=null)return {btn:'احذف المنشور',done:'حُذف المنشور',qT:'حذف المنشور؟',qB:'يُحذف المنشور الذي في البلاغ عند الجميع، ولا يمكن إرجاعه.'};
    return {btn:'احذف الرسالة',done:'حُذفت الرسالة',qT:'حذف الرسالة؟',qB:'تُحذف الرسالة التي في البلاغ من المحادثة عند الجميع، ولا يمكن إرجاعها.'};
  }
  /* The photo of a post: its address, as post_report wrote it, alone on a line. Any other link in what people wrote stays words */
  var PIC=new RegExp('^'+(SURL+'/storage/v1/object/public/chat-media/posts/').replace(/[.]/g,'\\.')+'[A-Za-z0-9_-]+\\.(jpg|jpeg|png|webp|gif)$');
  function excerptHTML(r){
    return String(r.excerpt).split('\n').map(function(l){
      return r.post_id!=null&&PIC.test(l)?'<a class="adm-pic" href="'+esc(l)+'" data-src="'+esc(l)+'" target="_blank" rel="noopener noreferrer" onclick="event.preventDefault();openLightbox(this)">'+esc(l)+'</a>':esc(l);
    }).join('\n');
  }
  function srcWords(r){
    if(r.excerpt_src!=='server')return 'هذه الرسائل أرسلها هاتف المُبلِّغ، ولم يتحقق منها الخادم:';
    return r.comment_id!=null?'المنشور والتعليق كما في الخادم:':r.post_id!=null?'المنشور كما في الخادم:':'الرسائل كما في الخادم:';
  }

  function card(r){
    var isNew=r.status==='new',h='',dk=delKind(r);
    var doneLbl=r.action==='deleted'?dk.done:(DONE[r.action]||'تمت المراجعة');
    h+='<div class="adm-card'+(isNew?' new':'')+'" data-id="'+r.id+'">';
    h+='<div class="adm-top"><b>'+esc(tr(REASON[r.reason]||REASON.other))+'</b><span class="adm-chip">'+esc(tr(isNew?'جديد':doneLbl))+'</span></div>';
    h+='<div class="adm-when">'+esc(when(r.at))+'</div>';
    h+='<div class="adm-who"><span>المُبلِّغ:</span> <b class="noi18n">'+esc(r.reporter_name||r.reporter||'')+'</b> <span class="noi18n adm-code">'+esc(r.reporter_code||'')+'</span></div>';
    h+='<div class="adm-who"><span>المُبلَّغ عنه:</span> <b class="noi18n">'+esc(r.target_name||r.target||'')+'</b> <span class="noi18n adm-code">'+esc(r.target_code||'')+'</span>'
      +(r.target_reports>1?' · <span class="adm-many">'+esc(tr('بلاغات عنه'))+': '+num(r.target_reports)+'</span>':'')+'</div>';
    if(r.target_banned)h+='<div class="adm-ban">⛔ <span>'+esc(tr(r.target_ban_until?'موقوف حتى':'موقوف نهائيًا'))+'</span>'+(r.target_ban_until?' <span class="noi18n">'+esc(when(r.target_ban_until))+'</span>':'')+'</div>';
    if(r.note)h+='<div class="adm-note"><span>ماذا كتب المُبلِّغ:</span> <span class="noi18n">'+esc(r.note)+'</span></div>';
    // excerpt_src 'server': the server copied the messages itself. A locked message it can't read is marked, and the reporter's own copy is in claimed.
    if(r.excerpt){
      if(r.excerpt_src)h+='<div class="x-hint">'+esc(tr(srcWords(r)))+'</div>';
      h+='<div class="adm-ex noi18n" dir="auto">'+excerptHTML(r)+'</div>';
      // Photos and a video of an album post: they are in a private store, so they come with links that last an hour
      if(r.post_id!=null&&r.msg_exists&&/\n\[[0-9٠-٩]+ صورة أو فيديو\]/.test(String(r.excerpt)))h+='<div class="adm-alb" data-rep="'+r.id+'"></div>';
    }
    if(r.claimed){
      h+='<div class="x-hint">⚠️ '+esc(tr('نص الرسائل المقفلة كما أرسله هاتف المُبلِّغ. الخادم لا يقرأ الرسائل المقفلة، فقد لا يطابق الأصل:'))+'</div>';
      h+='<div class="adm-ex noi18n" dir="auto">'+esc(r.claimed)+'</div>';
    }
    if(!r.excerpt&&!r.claimed)h+='<div class="x-hint">لا توجد رسائل مع هذا البلاغ.</div>';
    h+='<div class="adm-acts">';
    h+=isNew?'<button type="button" class="m-btn tonal sm" data-a="done">✓ <span>تمت المراجعة</span></button>'
            :'<button type="button" class="m-btn ghost sm" data-a="reopen">↩ <span>أعِده جديدًا</span></button>';
    if(r.msg_exists)h+='<button type="button" class="m-btn ghost sm" data-a="del">🗑 <span>'+esc(tr(dk.btn))+'</span></button>';
    if(r.target&&!r.target_banned)h+='<button type="button" class="m-btn danger sm" data-a="ban">⛔ <span>أوقف الحساب</span></button>';
    if(r.target_banned)h+='<button type="button" class="m-btn ghost sm" data-a="unban">🔓 <span>ارفع الإيقاف</span></button>';
    h+='<button type="button" class="m-btn ghost sm" data-a="drop">✖ <span>حذف البلاغ</span></button>';
    h+='</div>';
    h+='<div class="adm-acts adm-ban-pick hidden"><span class="x-hint">إلى متى؟</span>'
      +'<button type="button" class="m-btn ghost sm" data-a="d1">يوم</button>'
      +'<button type="button" class="m-btn ghost sm" data-a="d7">أسبوع</button>'
      +'<button type="button" class="m-btn ghost sm" data-a="d30">شهر</button>'
      +'<button type="button" class="m-btn danger sm" data-a="forever">نهائيًا</button></div>';
    return h+'</div>';
  }

  function draw(){
    var m=$('adminSheet');if(!m)return;
    var body=m.querySelector('.x-body'),waiting=rows.filter(function(r){return r.status==='new'}).length;
    open=waiting;button();
    body.innerHTML='<p class="x-hint">'+(waiting?esc(tr('بلاغات تنتظر المراجعة'))+': <b>'+num(waiting)+'</b>':esc(tr('لا توجد بلاغات جديدة ✓')))+'</p>'
      +'<p class="x-hint">الموقوف لا يستطيع إرسال الرسائل أو نشر حالة أو إنشاء مجموعة حتى ينتهي الإيقاف.</p>'
      +(rows.length?rows.map(card).join(''):'<p class="x-hint">لم يصل أي بلاغ بعد.</p>');
    fillAlbums();
  }

  async function load(){
    var r;try{r=await db.rpc('admin_reports',{p_limit:100})}catch(e){r={error:e}}
    if(r.error){
      var m=$('adminSheet');if(m)m.querySelector('.x-body').innerHTML='<p class="x-hint">'+esc(tr('لم أستطع جلب البلاغات، حاول مرة أخرى.'))+'</p>';
      return;
    }
    rows=r.data||[];draw();
  }

  /* The photos of each reported album post. Tapping one opens it big; a video opens in a new page */
  var albums={}; // report number: its tiles, made once while the sheet is open
  async function fillAlbums(){
    var m=$('adminSheet');if(!m)return;
    var boxes=[].slice.call(m.querySelectorAll('.adm-alb[data-rep]'));
    for(var i=0;i<boxes.length;i++){
      var box=boxes[i],rid=box.dataset.rep,r,s;
      if(albums[rid]!=null){if(albums[rid])box.innerHTML=albums[rid];else box.remove();continue}
      try{r=await db.rpc('admin_post_media',{p_report:Number(box.dataset.rep)})}catch(e){r={error:e}}
      if(r.error||!Array.isArray(r.data)||!r.data.length){albums[rid]='';box.remove();continue}
      var paths=[];r.data.forEach(function(x){paths.push(x.path);if(x.thumb)paths.push(x.thumb)});
      try{s=await db.storage.from('posts-media').createSignedUrls(paths,3600)}catch(e){s={error:e}}
      if(s.error||!Array.isArray(s.data)){box.remove();continue}
      var url={};s.data.forEach(function(x){if(x&&x.signedUrl&&!x.error)url[x.path]=x.signedUrl});
      box.innerHTML=r.data.map(function(x){
        var big=url[x.path],small=url[x.thumb]||big;if(!big)return '';
        var alt=x.alt?' title="'+esc(x.alt)+'"':'';
        if(x.kind==='video')return '<a class="adm-alb-t vid" href="'+esc(big)+'" target="_blank" rel="noopener noreferrer"'+alt+' aria-label="'+esc(tr('تشغيل الفيديو'))+'">'+(small!==big?'<img src="'+esc(small)+'" alt="">':'')+'<span aria-hidden="true">▶</span></a>';
        return '<button type="button" class="adm-alb-t" data-src="'+esc(big)+'" onclick="openLightbox(this)"'+alt+' aria-label="'+esc(tr('فتح الصورة'))+'"><img src="'+esc(small)+'" alt=""></button>';
      }).join('');
      albums[rid]=box.innerHTML;
    }
  }

  function show(){
    if(!me||(typeof needsNet==='function'&&needsNet()))return;
    albums={};
    var m=xSheet('adminSheet','🚩 البلاغات','<p class="x-hint">جارٍ التحميل…</p>');
    if(!m.dataset.wired){m.dataset.wired='1';m.addEventListener('click',onTap)}
    load();
  }

  async function onTap(e){
    var b=e.target.closest('button[data-a]');if(!b||busy)return;
    var c=b.closest('.adm-card'),id=c&&Number(c.dataset.id),a=b.dataset.a;if(!id)return;
    if(a==='ban'){c.querySelector('.adm-ban-pick').classList.toggle('hidden');return}
    var row=rows.find(function(x){return Number(x.id)===id})||null;
    var call=null,ok=true;
    if(a==='done')call=['admin_report_done',{p_id:id,p_open:false}];
    else if(a==='reopen')call=['admin_report_done',{p_id:id,p_open:true}];
    else if(a==='del'){
      var dk=delKind(row);
      ok=await uiConfirm(dk.qT,dk.qB,'احذف',true);
      call=['admin_delete_reported',{p_id:id}];
    }
    else if(a==='unban')call=['admin_unban',{p_id:id}];
    else if(a==='drop'){
      ok=await uiConfirm('حذف البلاغ؟','يختفي البلاغ من القائمة. الرسالة والإيقاف يبقيان كما هما.','احذف',true);
      call=['admin_report_delete',{p_id:id}];
    }
    else if(a==='forever'){
      ok=await uiConfirm('إيقاف نهائي؟','لن يستطيع صاحب الحساب إرسال الرسائل بعد الآن، حتى ترفع الإيقاف.','أوقفه نهائيًا',true,'info');
      call=['admin_ban',{p_id:id,p_days:null}];
    }
    else if(/^d(1|7|30)$/.test(a))call=['admin_ban',{p_id:id,p_days:Number(a.slice(1))}];
    if(!ok||!call)return;
    busy=true;b.disabled=true;
    var r;try{r=await db.rpc(call[0],call[1])}catch(x){r={error:x}}
    busy=false;b.disabled=false;
    if(r.error){toast(/not_allowed/.test(String(r.error.message||''))?'لا يمكن تنفيذ هذا على هذا الحساب.':'لم أستطع تنفيذ ذلك، حاول مرة أخرى.','err');return}
    toast('تم ✓','ok');
    load();
  }

  return {start:start,show:show,count:count};
})();
