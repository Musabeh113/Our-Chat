/* Our chat — screen 2: the door (join requests + manager queue) */
(()=>{
const D=document,sI=setInterval,cI=clearInterval,NO='لم يُقبل طلبك الآن.',CL='المجموعة مغلقة الآن. اطلب من مديرها أن يفتح الباب.',M='grpDoorModal',B0='grpDoorBar',WS='guestWaitScreen';
let asks={},seen={},knk={},lastT=0,lastP=0,boot=0,iv=0,usr='',ogid=null,kt=0,ask={on:0};

function style(){
  if($('gdStyle'))return;
  const s=mk('style','gdStyle');
  s.textContent='.gdb,.gdbl,.gdr,.gda,.gdf,.gdar{display:flex;align-items:center;gap:8px}.gdb{flex:none;width:100%;min-height:var(--tap);padding:8px 14px;border:0;border-bottom:1px solid var(--line);background:var(--accent-softer);color:var(--accent);font-family:inherit;font-size:calc(14.5px*var(--fs));font-weight:700;line-height:1.35;text-align:start}.gdbl,.gdin,.gdar input{flex:1;min-width:0}.gdin{flex-basis:calc(130px*var(--fs))}#grpDoorModal .modal-card{display:flex;flex-direction:column;max-height:90dvh;overflow:hidden}#grpDoorModal .modal-hdr,.gdall,.gdf,.gdav,.gda{flex:none}.gdall{margin:2px 0 10px}.gdls{flex:1;min-height:0;overflow-y:auto;padding-inline-end:6px;margin-inline-end:-6px}.gdr{flex-wrap:wrap;padding:10px 2px;border-bottom:1px solid var(--line)}.gda{margin-inline-start:auto}.gdr:last-child{border:0}.gdav{width:42px;height:42px;border-radius:50%;object-fit:cover;background:var(--surface-2)}.gdin,.gdask{text-align:start}.gdn,.gds,.gdbl span{overflow-wrap:anywhere}.gdn{font-size:calc(15px*var(--fs));font-weight:700;line-height:1.35;color:var(--ink)}.gds{font-size:calc(13px*var(--fs));color:var(--sub);margin-top:2px}.gdok,.gdf .m-btn,.gdar .m-btn{min-height:var(--tap)}.gdok{padding:8px 14px}.gdno{background:var(--err-soft);color:var(--err)}.gdf{justify-content:center;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:10px;margin-top:8px}.gdnm{display:block;color:var(--ink);overflow-wrap:anywhere}.gdnm+span:not(:empty){display:block;margin-top:6px}.gdask{width:100%;max-width:340px;margin-top:4px}.gdask label{margin:0 0 6px;font-size:calc(14px*var(--fs))}.gdar{align-items:stretch}.gdar input{margin:0}.gdask .msg{margin-top:6px}.gdask .m-btn.full{margin-top:10px}';
  D.head.appendChild(s);
}
const now=()=>Date.now(),V=(id,on)=>$(id)&&$(id).classList.toggle('hidden',!on),T=(id,v)=>{if($(id))$(id).textContent=v},Q=(e,s)=>e.querySelector(s),has=(id,c)=>!!($(id)&&$(id).classList.contains(c));
const B=(c,h,a='')=>`<button type="button" class="${c}"${a?' '+a:''}>${h}</button>`,rpc=async(f,a)=>{try{return await db.rpc(f,a)}catch(e){return{error:e}}},askRpc=(c,w)=>rpc('group_ask',{p_code:c,p_words:w||null});
const U=t=>`<span class="noi18n" dir="auto">${esc(t)}</span>`;     // what somebody wrote, or their name
const mk=(t,id,c)=>{const e=D.createElement(t);e.id=id;if(c)e.className=c;return e},gOf=id=>myGroups.find(x=>sameId(x.id,id))||null,lOf=id=>asks[''+id]||[];
const rst=()=>{asks={};seen={};knk={};lastT=boot=0},mgr=g=>!!(g&&me&&!isGuestMode&&!isCallCode(g.code)&&grpCan(g,me.user).manage),anyMgr=()=>!!(me&&!isGuestMode&&myGroups.some(mgr));
const inMod=id=>has(M,'on')&&sameId(ogid,id),inChat=id=>!!(activeIsGroup&&sameId(activeGrpId,id)&&!inRoomCall&&!has('activeChatBox','hidden')&&!(innerWidth<=900&&!has('app','in-chat')));
const reload=()=>loadGroups().then(loadNames).then(()=>{refreshAllViews();updateActiveChatStatus()},()=>{});
/* bt: the button. 1: a new account. 2: sign in, or go back. Otherwise its word. g: the group, whose name is shown */
const setGW=(sp,ti,su,bt,g)=>{
  V('gwSpinner',sp);T('gwTitle',ti);T('gwSub',su);
  if(g)$('gwSub').innerHTML=`<b class="gdnm noi18n" dir="auto">${esc(g.name||'')}</b><span>${esc(su)}</span>`;
  V('gwIn',bt===2);$('gwIn').classList.remove('ghost');
  bt===1?showGuestSignupBtn():(V('gwBtn',!!bt),bt&&T('gwBtn',bt===2?'رجوع':bt));
};
function ago(iso){
  const t=Date.parse(iso),s=t?Math.max(0,(now()-t)/1000|0):0;
  if(t&&s>=60)for(const x of [[86400,'يوم','يومين','أيام','يومًا'],[3600,'ساعة','ساعتين','ساعات','ساعة'],[60,'دقيقة','دقيقتين','دقائق','دقيقة']])
    if(s>=x[0]){const n=s/x[0]|0;return 'قبل '+(n<3?x[n]:arDigits(n)+' '+x[n<=10?3:4])}
  return 'قبل قليل';
}
function maybeToast(){
  if(!me||isGuestMode)return;let pick=null;
  for(const id in asks){
    const l=asks[id],g=l.length?gOf(id):null;if(!mgr(g))continue;
    if(inChat(id)||inMod(id)||(inRoomCall&&sameId(activeCallRoomId,id))){l.forEach(a=>{seen[a.id]=1});continue}
    if(!pick&&l.some(a=>!seen[a.id]))pick={g,n:l.length};
  }
  if(!pick||now()-lastT<60000)return;
  lastT=now();for(const id in asks)asks[id].forEach(a=>{seen[a.id]=1});
  const open=()=>openDoor(pick.g.id);
  toast(`${arDigits(pick.n)} ${pick.n===1?'يطلب':'يطلبون'} دخول ${pick.g.name}`,'',{icon:'personAdd',action:'عرض',onAction:open,onClick:open});
}
async function poll(id){
  if(!db||(id==null?!anyMgr():!mgr(gOf(id))))return;
  if(id==null)lastP=now();
  const r=await rpc('group_asks',{p_gid:id==null?null:''+id});if(!r||r.error)return;
  const nx={};if(id!=null){for(const k in asks)if(!sameId(k,id))nx[k]=asks[k];nx[''+id]=[]}
  (r.data||[]).forEach(x=>{(nx[''+x.group_id]=nx[''+x.group_id]||[]).push(x)});
  asks=nx;rBar();if(ogid&&inMod(ogid))rMod();maybeToast();if(inRoomCall)roomToolsDraw();
}

function rBar(){
  let b=$(B0);const g=activeIsGroup&&activeGrpId&&!isGuestMode?gOf(activeGrpId):null,l=mgr(g)?lOf(g.id):[];
  if(!l.length)return V(B0,0);
  if(!b){
    const box=$('activeChatBox');if(!box)return;style();
    b=mk('button',B0,'gdb hidden');b.type='button';b.onclick=()=>activeGrpId&&openDoor(activeGrpId);
    const h=Q(box,'.chat-hdr');box.insertBefore(b,h?h.nextSibling:null);
  }
  const n=l.length;
  b.innerHTML=`<span class="gdbl">${ic('personAdd','svg-ic-sm')}<span>${esc(`${arDigits(n)} ${n===1?'يطلب':'يطلبون'} الدخول`)}</span></span><svg class="svg-ic-sm flip-x" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.back||''}"/></svg>`;
  if(has(B0,'hidden'))keepAtEnd(()=>V(B0,1));
}

function rMod(){
  const g=gOf(ogid);if(!mgr(g))return hideModal(M);
  const l=lOf(g.id),n=l.length;l.forEach(a=>{seen[a.id]=1});
  T('gdT',n?`عند الباب (${arDigits(n)})`:'عند الباب');V('gdOk',n>=2);if(n>=2)T('gdOk',`اقبل الكل (${arDigits(n)})`);
  $('gdL').innerHTML=n?l.map(a=>{
    const acc=!!a.who,w=a.words&&String(a.words).trim(),nm=acc?(a.name||namesByUser[a.who]||a.who):w||'ضيف بلا حساب',c=acc&&codeByUser[a.who];
    const av=c?getAvatar(c):letterAvatar(nm,acc?a.who:'gd_'+a.id,0);
    return `<div class="gdr"><img class="gdav" src="${esc(av)}" alt=""${fallbackAvatarAttr(nm,acc?a.who:'gd_'+a.id,0)}><div class="gdin"><div class="gdn">${acc||w?U(nm):esc(nm)}</div><div class="gds">${!w?esc(ago(a.at)):acc?U(`«${w}»`):`<span>ضيف بلا حساب</span> · <span>${esc(ago(a.at))}</span>`}</div></div><div class="gda">${B('m-btn success sm gdok','اقبل',`data-id="${a.id}"`)}${B('m-icon-btn gdno',ic('close','svg-ic-sm'),`data-id="${a.id}" aria-label="رفض"`)}</div></div>`;
  }).join(''):'<div class="empty-state"><p>لا أحد عند الباب الآن.</p></div>';
  const cl=grpRules(g).join==='closed';
  $('gdF').innerHTML=B(`m-btn ${cl?'tonal':'ghost'} sm`,`${ic(cl?'key':'lock','svg-ic-sm')}<span>${cl?'افتح الباب':'أغلق الباب'}</span>`,'id="gdTg"')+(n>=2?B('m-btn danger-soft sm','ارفض الكل','id="gdNo"'):'');
  $('gdTg').onclick=async function(){if(await grpDo(g.id,'group_rules',{p_rules:{join:cl?'ask':'closed'}},this)!==undefined){toast(cl?'فُتح الباب ✓':'أُغلق الباب ✓','ok');if(inMod(g.id))rMod()}};
  if($('gdNo'))$('gdNo').onclick=function(){ans(null,0,this)};
}

async function ans(ids,ok,btn){
  const g=gOf(ogid),l=g?lOf(g.id):[],all=!ids;if(!mgr(g)||!l.length)return;
  if(all&&!ok&&!(await uiConfirm('ارفض الكل؟',`سيُرفض ${arDigits(l.length)} طلبات دخول لهذه المجموعة.`,'ارفض الكل',1)))return;
  const list=ids||l.map(a=>a.id),sibs=!all?btn.closest('.gdr').querySelectorAll('button'):[];
  sibs.forEach(x=>{if(x!==btn)x.disabled=1});
  if(await grpDo(g.id,'group_answer',{p_ids:list,p_ok:!!ok},btn)===undefined)return sibs.forEach(x=>{x.disabled=0});
  asks[''+g.id]=lOf(g.id).filter(a=>!list.includes(a.id));rBar();if(inMod(g.id))rMod();if(inRoomCall)roomToolsDraw();
  const ch=tempRoomChannels[g.code];if(ch)ch.send({type:'broadcast',event:'door',payload:{}});      // those who wait look at once
  if(ok){toast(all?'تم قبول الكل ✓':'تم القبول ✓','ok');if(all)hideModal(M);reload()}else if(all)toast('تم رفض جميع الطلبات','ok');
}

function openDoor(id){
  const g=gOf(id);if(!mgr(g))return;
  if(!$(M)){
    style();const m=mk('div',M,'modal-backdrop');m.onclick=e=>{if(e.target===m)hideModal(M)};
    m.innerHTML=`<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="gdT"><div class="modal-hdr"><h3 id="gdT">عند الباب</h3>${B('m-icon-btn x-btn',ic('close'),'aria-label="إغلاق"')}</div>${B('m-btn success full gdall hidden','','id="gdOk"')}<div class="gdls" id="gdL"></div><div class="gdf" id="gdF"></div></div>`;
    Q(m,'.x-btn').onclick=()=>hideModal(M);Q(m,'#gdOk').onclick=function(){ans(null,1,this)};
    Q(m,'#gdL').onclick=e=>{const b=e.target.closest&&e.target.closest('button[data-id]');if(b)ans([+b.dataset.id],b.classList.contains('gdok'),b)};
    D.body.appendChild(m);modalHooks[M]=()=>{ogid=null};
  }
  ogid=g.id;rMod();showModal(M);poll(g.id);
}

/* Requester side */
const GONE='حُذفت المجموعة أو انتهى وقتها';
const rmCh=()=>{if(ask.ch){try{db.removeChannel(ask.ch)}catch(e){}ask.ch=null}};
const clrT=()=>{cI(ask.poll);cI(ask.knk);ask.poll=ask.knk=0;rmCh()};
const hideB=()=>{V('gwIn',0);const b=$('gdBox');if(b){b.classList.add('hidden');b.innerHTML=''}};
const stopAsk=keep=>{clrT();ask={on:0};hideB();if(!keep){memberKnocking=false;$(WS).classList.remove('on');V('gwBtn',0)}};
const endAsk=(t,s,gst)=>{clrT();ask.on=0;hideB();setGW(0,t,s||'',gst?1:'رجوع')};
const noDoor=(t,g,gst)=>{clrT();ask.on=0;hideB();setGW(0,t,gst?'إن كنت من أعضائها، ادخل بحسابك.':'',gst?2:'رجوع',g)};     // a new account opens nothing here

function setForm(g,gst,lbl,ph,btTxt,req){
  let b=$('gdBox');if(!b&&$(WS)){style();b=mk('form','gdBox','gdask hidden');$(WS).insertBefore(b,$('gwIn'))}
  if(!b)return;
  const inp=`<input id="gdIn" maxlength="${req?30:80}"${req?' autocomplete="name"':''} placeholder="${ph}">`;
  const bt=`<button type="submit" class="m-btn ${req?'lg full':'tonal sm'}" id="gdBt">${btTxt}</button>`;
  b.innerHTML=`<label for="gdIn">${lbl}</label>${req?`${inp}<div class="msg" id="gdM"></div>${bt}`:`<div class="gdar">${inp}${bt}</div><div class="msg" id="gdM"></div>`}`;
  V('gdBox',1);
  b.onsubmit=async e=>{
    e.preventDefault();const el=$('gdIn'),v=el.value.trim().slice(0,80),btEl=$('gdBt'),m=$('gdM');
    m.className='msg';m.textContent='';if(req&&!v){m.textContent='اكتب اسمك أولًا.';return el.focus()}
    setBusy(btEl,1,'');const r=await askRpc(g.code,v);setBusy(btEl,0);
    if(!ask.on)return;if(r.error){m.textContent=grpWhy(r.error);return}
    ask.w=v;if(!req&&r.data==='waiting'){m.className='msg ok';m.textContent='تم الحفظ ✓'}else onAsk(r.data,g,gst,req);
  };
}

async function enterNow(g,gst,forced){
  if(!gst){stopAsk();toast('دخلت المجموعة ✓','ok');await loadGroups();await loadNames();refreshAllViews();return openGroup(g.id)}
  clrT();ask.on=0;hideB();if(guestEntered)return;
  let nm=forced;if(!nm){const jr=await rpc('join_group_by_code',{p_code:g.code});nm=jr&&!jr.error&&jr.data&&jr.data[0]&&jr.data[0].name}
  if(!nm)return endAsk(grpWhy(''),'',1);
  guestEntered=true;guestAssignedName=nm;lsSet('gst_sess_'+g.code,JSON.stringify({id:guestSessionId,name:nm}));
  enterAsGuest((await refetchGroupAsGuest(g.id))||g,nm);
}

function startKnock(g,gst){
  rmCh();const mid=gst?guestSessionId:'usr_'+me.user,ch=db.channel('temp_room_'+g.code,{config:{broadcast:{self:false}}});ask.ch=ch;
  ch.on('broadcast',{event:'knock_reply'},p=>{const d=p.payload||{};if(d.guestId===mid&&ask.on)d.approved?enterNow(g,gst,gst?d.guestName||'Guest 1':null):noDoor(NO,g,gst)})
    .on('broadcast',{event:'door'},()=>{clearTimeout(ask.soon);ask.soon=setTimeout(pollAsk,300+Math.random()*700)})     // a manager answered
    .on('broadcast',{event:'room_closed'},()=>{if(ask.on)gst?(clrT(),ask.on=0,handleTempGroupClosedForAll()):(stopAsk(),uiAlert('المجموعة انتهت','صاحب المجموعة أنهاها.','timer'))})
    .subscribe(st=>{
      if(st!=='SUBSCRIBED')return;
      const pl=Object.assign({guestId:mid,groupId:g.id,groupCode:g.code,v:2},gst?{authId:guestAuthId}:{memberUser:me.user,memberName:me.name||me.user});
      const send=()=>!ask.on||ask.ch!==ch?(cI(ask.knk),ask.knk=0):ch.send({type:'broadcast',event:'knock',payload:pl});
      send();ask.knk=sI(send,30000);      // a class of 25 may stand here, and each hears the others knock: seldom is enough
    });
}

async function pollAsk(){
  if(!ask.on||!ask.g||ask.busy||D.hidden)return;
  ask.busy=1;const r=await askRpc(ask.g.code,ask.w);if(ask.on&&r&&!r.error)onAsk(r.data,ask.g,ask.gst,0);ask.busy=0;
}

function onAsk(st,g,gst,first){
  if(st==='in')return enterNow(g,gst);
  if(st==='no'||st==='closed')return noDoor(st==='no'?NO:CL,g,gst);
  if(st==='none')return gst?endAsk(GONE,'لا تستطيع الدخول لأن صاحب المجموعة أنهاها.',1):(stopAsk(),uiAlert('الرابط منتهي',GONE+'.','timer'));
  if(st!=='waiting'||!first)return;
  setGW(1,'وصل طلبك ✓','ستدخل عندما يوافق أحد المدراء. '+(gst?'ابقَ في هذه الصفحة.':'تستطيع أن تغلق البرنامج، وستجد المجموعة هنا بعد القبول.'),gst?0:'رجوع',g);
  gst?hideB():setForm(g,0,'عرّف بنفسك (يراه المدراء فقط)','اختياري','إرسال',0);
  if(!ask.poll)ask.poll=sI(pollAsk,5000);if(!ask.ch)startKnock(g,gst);
}

async function startAsk(g,gst){
  stopAsk(1);style();ask={on:1,gst,g,w:'',poll:0,ch:null,knk:0,busy:0,soon:0};$(WS).classList.add('on');
  if(gst){
    if(grpRules(g).join==='closed')return noDoor(CL,g,1);
    setGW(0,'طلب الدخول','',0,g);
    setForm(g,1,'اسمك (يراه كل من في المجموعة)','اكتب اسمك','اطلب الدخول',1);
    $('gwIn').classList.add('ghost');return V('gwIn',1);
  }
  memberKnocking=true;setGW(1,'نطلب لك الدخول…','','إلغاء');
  const r=await askRpc(g.code,null);if(ask.on)(r.error?endAsk(grpWhy(r.error),'',0):onAsk(r.data,g,0,1));
}

function syncUi(){
  if(!me||isGuestMode){rst();usr='';cI(iv);iv=0;V(B0,0);if(ogid&&inMod(ogid))hideModal(M);return}
  if(me.user!==usr){rst();usr=me.user}
  if(!iv)iv=sI(()=>{if(!D.hidden&&me&&!isGuestMode)poll(null)},60000);
  if(anyMgr()&&(!boot||(inChat(activeGrpId)&&now()-lastP>15000))){boot=1;poll(null)}
  rBar();if(ogid&&inMod(ogid))rMod();
}

D.addEventListener('visibilitychange',()=>{if(!D.hidden){if(ask.on&&ask.poll)pollAsk();if(anyMgr()&&now()-lastP>=3000)poll(null)}});
const prevUi=window.groupUi;
Object.assign(window,{
  groupUi(){try{if(prevUi)prevUi.apply(this,arguments)}catch(e){}syncUi()},
  groupDoorAskMember:g=>startAsk(g,0),groupDoorAskGuest:g=>startAsk(g,1),
  groupDoorStopAsk:()=>stopAsk(0),groupDoorOpen:openDoor,groupDoorRefresh:()=>poll(null),
  groupDoorWaiting:gid=>lOf(gid).length,
  groupDoorOnKnock:(gid,id2)=>{if(!mgr(gOf(gid)))return;const k=gid+':'+(id2||''),t=now();if(!knk[k]||t-knk[k]>=60000){knk[k]=t;clearTimeout(kt);kt=setTimeout(poll,500)}}
});
})();
