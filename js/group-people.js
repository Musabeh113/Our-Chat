/* Screen 3: members window, person card sheet, and group rules sheet. */
(function(){
var K=['type','join','write','speak','tools'],P={friends:'members all all all',class:'ask all stage admins',lecture:'ask admins stage admins',meeting:'ask all all all'};
var RQ=[
  ['type','النوع','friends:أصحاب|class:فصل|lecture:محاضرة|meeting:اجتماع'],
  ['join','من يدخل؟','members:الأعضاء يضيفون|ask:بموافقة مدير|closed:مغلقة'],
  ['write','من يكتب؟','all:الكل|admins:المدراء فقط'],
  ['speak','من يتكلم في المكالمة؟','all:الكل|stage:المتحدث فقط'],
  ['tools','من يرسم ويستعمل أدوات المكالمة؟','all:الكل|admins:المدراء ومن يسمحون له']
];
var SAY={join:{members:'الأعضاء يضيفون',ask:'بموافقة مدير',closed:'مغلقة'},write:{all:'الكل يكتب',admins:'المدراء فقط يكتبون'},speak:{all:'الكل يتكلم',stage:'المتحدث فقط'},tools:{all:'الأدوات للكل',admins:'الأدوات للمدراء'}};
var T={};RQ[0][2].split('|').forEach(function(x){var a=x.split(':');T[a[0]]=a[1]});
var memGid=null,pSt=null,rGid=null,muteT=0,rBusy=0;

function ensureStyle(){
  if($('gpStyle'))return;
  var s=ce('style','gpStyle');
  s.textContent='.gpU,.gpM,.gpSl{font-size:calc(13px*var(--fs));color:var(--sub)}.gpU{margin:-6px 0 12px}.gpT{cursor:pointer}.gpT:hover,.gpT:active{background:var(--surface-2)}.gpW,.gpPb .m-btn,.gpSr .m-btn,.gpG button{min-height:var(--tap)}.gpI,.gpPb,.gpSb,.gpQ{display:flex;flex-direction:column}.gpI{flex:1;min-width:0;gap:2px}.gpN,.gpPn{font-weight:600;font-size:calc(15px*var(--fs));line-height:1.35;overflow-wrap:anywhere}.gpPn{margin:0;font-size:calc(18px*var(--fs));font-weight:700}.gpM,.gpSr{display:flex;flex-wrap:wrap}.gpM{align-items:center;gap:4px 6px}.gpR,.gpH,.gpS,.gpSl,.gpSt{font-weight:600}.gpR{color:var(--accent)}.gpH{color:var(--ok)}.gpS,.gpSb{color:var(--saffron-ink);background:var(--saffron-soft)}.gpS{padding:1px 7px;border-radius:999px}.gpC{flex:none;color:var(--sub);display:inline-flex;opacity:.7}.gpC svg{transform:rotate(90deg)}[dir=ltr] .gpC svg{transform:rotate(-90deg)}#grpMembersModal.gp-first .modal-card{display:flex;flex-direction:column}#grpMembersModal.gp-first .modal-card>*{flex:none}#grpMembersModal.gp-first .gm-add{order:1}#grpMembersModal.gp-first :is(#btnLeaveOrDelGrp,#btnDelGrpAll){order:2}#gpRb{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;margin:0 0 12px;padding:9px 14px;border:0;border-radius:16px;background:var(--surface-2);color:var(--ink);font:inherit;text-align:start}#gpRb.hidden{display:none}#gpRb>.svg-ic{color:var(--accent);flex:none}#gpRb b{font-size:calc(15px*var(--fs));font-weight:700}#gpRb .gpM{gap:0 5px}#gpRb .gpM>:not(:last-child)::after{content:" ·"}.gpD{text-align:start}.gpPh{display:flex;align-items:center;gap:12px;margin-bottom:14px}.gpA img{width:48px;height:48px;border-radius:50%;object-fit:cover}.gpPb{gap:10px}.gpPb .m-btn{margin:0}.gpSr{gap:8px}.gpSr .m-btn{flex:1;min-width:86px;padding:8px 10px}.gpSb{gap:8px;border-radius:16px;padding:10px 12px}.gpSt{font-size:calc(13.5px*var(--fs))}.m-btn.gpAd{color:var(--ink)}.gpQ{gap:6px;margin-bottom:14px}.gpQ:last-child{margin-bottom:2px}.gpQl{font-size:calc(14px*var(--fs));font-weight:700}.gpG{flex-wrap:wrap;border-radius:16px}.gpG button{flex:1 1 auto;border-radius:12px;padding:8px 10px;line-height:1.3}';
  document.head.appendChild(s);
}
function ce(t,id,c){var e=document.createElement(t);if(id)e.id=id;if(c)e.className=c;return e}
function cl(e,s){return e.target.closest(s)}
function grp(id){var k=id!=null?id:activeGrpId;return (myGroups||[]).find(function(x){return sameId(x.id,k)})||null}
function myU(){return me?me.user:''}
function nmOf(u,g){return u===myU()?'أنت':guestSays(u,g)||namesByUser[u]||u}     // the word guest stands beside it (meta)
function inCall(g){return !!(g&&inRoomCall&&sameId(activeCallRoomId,g.id))}
function drop(a,u){return Array.isArray(a)?a.filter(function(x){return x!==u}):a}
function tog(e,on){if(e)e.classList.toggle('hidden',!on)}
function isOn(id){var e=$(id);return !!(e&&e.classList.contains('on'))}
function ib(i,t){return ic(i,'svg-ic-sm')+'<span>'+t+'</span>'}
function bt(c,a,b){return '<button type="button" class="'+c+'" '+a+'>'+b+'</button>'}
function pbt(c,a,ex,b){return bt('m-btn '+c,'data-a="'+a+'"'+ex,b)}
function dv(c,b){return '<div class="'+c+'">'+b+'</div>'}
function sp(c,t){return '<span'+(c?' class="'+c+'"':'')+'>'+t+'</span>'}
function xBtn(){return bt('m-icon-btn x-btn','data-x="1" aria-label="إغلاق"',ic('close'))}
function av(u,nm,fc,x){return '<span'+(x||'')+' class="member-av-wrap'+(x?' gpA':'')+frameClass(fc)+'"><img src="'+esc(avatarForUser(u))+'" alt=""'+fallbackAvatarAttr(nm,fc||u,0)+'>'+frameOverlayHTML(fc)+'</span>'}
function whoHere(g){
  if(!inCall(g))return {};
  var h=roomUsersHere();h[myU()]=true;return h;
}
function cntStr(n){return n===1?'عضو واحد':n===2?'عضوان':arDigits(n)+(n>=3&&n<=10?' أعضاء':' عضوًا')}
function silTxt(t){
  if(!t)return '';if(t===Infinity)return 'مُسكَت بلا وقت';
  var d=new Date(t),s=fmtTime(t),day=d.toDateString()!==new Date().toDateString()&&window.fmtDayShort?fmtDayShort(d):'';
  return 'مُسكَت حتى '+arDigits(day?day+' '+s:s);
}
function perms(g,u){
  var mine=myU();if(!g||!u||!mine||isGuestMode||isCallCode(g.code)||!grpIn(g.members,u))return null;
  var c=grpCan(g,mine),may=grpMay(g,mine,u),r=grpRules(g),adm=grpAdmin(g,u),spk=!!(c.manage&&r.speak==='stage'&&!adm&&u!==mine),tl=!!(c.manage&&!adm&&u!==mine);
  return (spk||tl||may.silence||may.promote||may.remove)?{c:c,may:may,r:r,spk:spk,adm:adm,tl:tl}:null;
}
function meta(g,u,r,here,sil,mem,onT){
  var ms=[],adm=grpAdmin(g,u),t;
  if(u===g.owner)ms.push(sp('gpR','المالك'));else if(adm)ms.push(sp('gpR','مدير'));else if(isGuestName(u))ms.push(sp('','ضيف'));else if(mem)ms.push(sp('','عضو'));
  if(r.speak==='stage'&&!adm&&grpIn(g.speakers,u))ms.push(sp('gpR','له الكلمة'));
  if(!adm&&grpIn(g.tools_ok,u))ms.push(sp('gpR','يرسم ويستعمل الأدوات'));
  if(here[u])ms.push(sp('gpH','في المكالمة'));
  if(sil&&(t=grpSilentUntil(g,u))){if(onT)onT(t);ms.push(sp('gpS',esc(silTxt(t))))}
  return ms.join(' · ');
}
function armExp(t){clearTimeout(muteT);muteT=0;if(t&&t<Infinity)muteT=setTimeout(syncOpen,Math.max(300,Math.min(t-Date.now()+300,2147483647)))}
function mkSheet(id,lbl,head,bId,onTap,onX){
  var m=$(id);if(m)return m;ensureStyle();
  m=ce('div',id,'modal-backdrop top');
  m.innerHTML='<div class="modal-card gpD" role="dialog" aria-modal="true" aria-labelledby="'+lbl+'">'+head+dv(bId+'" id="'+bId,'')+'</div>';
  m.onclick=function(e){if(e.target===m||cl(e,'[data-x]'))hideModal(id);else onTap(e)};
  document.body.appendChild(m);modalHooks[id]=onX;return m;
}
function clr(g,u,all){
  g.speakers=drop(g.speakers,u);
  if(all>1)g.admins=drop(g.admins,u);
  if(all&&g.muted)delete g.muted[u];
}

/* 1. Members window */
function enhanceMembers(g){
  if(!g||isCallCode(g.code)){tog($('gpU'),0);tog($('gpRb'),0);tog($('gpWb'),0);return}
  ensureStyle();memGid=g.id;
  var m=$('grpMembersModal'),c=grpCan(g,myU()),r=grpRules(g),inC=inCall(g),here=whoHere(g),mems=g.members||[];
  var sub=$('gpU')||m.querySelector('.modal-hdr').insertAdjacentElement('afterend',ce('div','gpU','gpU'));
  tog(sub,1);
  m.classList.toggle('gp-first',r.type!=='friends');     // whoever manages a class is here for its members, and adds friends seldom
  var cnt=cntStr(mems.length);
  sub.textContent=(!g.is_temp||(g.rules&&g.rules.type))?(T[r.type]||'أصحاب')+' · '+cnt:cnt;

  var rb=$('gpRb');
  if(!rb){rb=sub.insertAdjacentElement('afterend',ce('button','gpRb'));rb.type='button';rb.onclick=function(){if(memGid!=null)openRules(memGid)}}
  rb.innerHTML=ic('shield')+'<span class="gpI"><b>قواعد المجموعة</b><span class="gpM">'+['join','write','speak','tools'].map(function(k){return sp('',SAY[k][r[k]])}).join('')+'</span></span><span class="gpC" aria-hidden="true">'+ic('arrowDown','svg-ic-sm')+'</span>';
  tog(rb,c.manage&&!isGuestMode);
  if(typeof welcomeRow==='function')welcomeRow(g,rb,c.manage&&!isGuestMode);     // a welcome for whoever comes in (js/extras.js)

  var tb=$('gm-temp-link-box'),sLink=!!(g.code&&!isGuestMode&&(c.manage||r.join==='members'));
  tog(tb,sLink);
  if(sLink){var ls=tb.querySelector('.lb-sub');if(ls){ls.dataset.o=ls.dataset.o||ls.textContent;ls.textContent=r.join==='closed'?'المجموعة مغلقة الآن.':ls.dataset.o}}
  tog(m.querySelector('.gm-add'),c.add&&!isGuestMode);
  tog($('gm-ring-all'),inC&&c.ring&&mems.filter(function(u){return !here[u]&&!isGuestName(u)&&codeByUser[u]}).length>=2);

  var rk=function(u){return u===g.owner?0:grpAdmin(g,u)?1:2},soon=Infinity,cur=$('gm-current-members');
  cur.innerHTML=mems.slice().sort(function(a,b){return (rk(a)-rk(b))||(inC?(here[a]?1:0)-(here[b]?1:0):0)}).map(function(u){
    var self=u===myU(),nm=nmOf(u,g),fc=self?(me?me.code:''):(codeByUser[u]||'');
    var mh=meta(g,u,r,here,c.manage||self,0,function(t){if(t<soon)soon=t});
    var ring=((inC||r.type==='friends')&&c.ring&&!here[u]&&!self&&!isGuestName(u)&&fc)?dv('fr-acts',bt('m-btn success sm gpB','data-c="'+esc(fc)+'"',ib('bell','رنّ'))):'';
    var tap=!!perms(g,u);
    return '<div class="member-row gpW'+(tap?' gpT" role="button" tabindex="0" data-u="'+esc(u)+'"':'"')+'>'+av(u,nm,fc)
      +dv('gpI',dv('gpN',self?sp('app-word','أنت'):'<span class="noi18n" dir="auto">'+esc(nm)+'</span>')+(mh?dv('gpM',mh):''))
      +ring+(tap?'<span class="gpC" aria-hidden="true">'+ic('arrowDown','svg-ic-sm')+'</span>':'')+'</div>';
  }).join('');
  function openRow(e){var row=cl(e,'.gpT');if(row)openPerson(g.id,row.dataset.u)}
  cur.onclick=function(e){var b=cl(e,'.gpB');if(b){e.stopPropagation();ringMemberInGroup(g.id,b.dataset.c,b)}else openRow(e)};
  cur.onkeydown=function(e){if((e.key==='Enter'||e.key===' ')&&!cl(e,'button')){e.preventDefault();openRow(e)}};
  armExp(soon);

}

/* 2. Person card sheet */
function openPerson(gOrId,u){
  var g=(gOrId&&typeof gOrId==='object')?gOrId:grp(gOrId),p=perms(g,u);if(!p)return false;
  mkSheet('gpP','gpPn',dv('gpPh','<span id="gpA"></span>'+dv('gpI','<h3 id="gpPn" class="gpPn"></h3><div id="gpPs" class="gpM"></div>')+xBtn()),'gpPb',function(e){var b=cl(e,'[data-a]');if(b)onAct(b)},function(){pSt=null});
  pSt={gid:g.id,u:u};
  var nm=nmOf(u,g),fc=codeByUser[u]||'',t=grpSilentUntil(g,u),isSpk=grpIn(g.speakers,u),h='';
  $('gpA').outerHTML=av(u,nm,fc,' id="gpA"');$('gpPn').innerHTML='<span class="noi18n" dir="auto">'+esc(nm)+'</span>';$('gpPs').innerHTML=meta(g,u,p.r,whoHere(g),0,1);
  if(t&&t<Infinity)armExp(t);
  if(p.spk)h+=isSpk?pbt('tonal full','spk',' data-on="0"',ib('micOff','أنهِ كلمته')):pbt('full','spk',' data-on="1"',ib('mic','أعطِه الكلمة'));
  if(p.tl)h+=grpIn(g.tools_ok,u)?pbt('tonal full','tl',' data-on="0"',ib('lock','أوقف رسمه وأدواته')):pbt('tonal full','tl',' data-on="1"',ib('board','اسمح له بالرسم والأدوات'));
  if(p.may.silence){
    h+=t?dv('gpSb',dv('gpSt',esc(silTxt(t)))+pbt('tonal full','mut',' data-m="0"',ib('mic','ارفع الإسكات')))
      :dv('gpSl','إسكات (لا يكتب ولا يتكلم)')+dv('gpSr',pbt('tonal sm','mut',' data-m="10"',arDigits('10 دقائق'))+pbt('tonal sm','mut',' data-m="60"','ساعة واحدة')+pbt('tonal sm','mut',' data-m=""','بلا وقت'));
  }
  if(p.may.promote)h+=pbt('ghost full gpAd','adm',' data-on="'+(p.adm?'0':'1')+'"',ib('shield',p.adm?'أزل الإدارة عنه':'اجعله مديرًا'));
  if(p.may.remove)h+=pbt('danger-soft full','rem','',sp('','إخراج من المجموعة'));
  $('gpPb').innerHTML=h;showModal('gpP');return true;
}
async function onAct(btn){
  if(!pSt)return;var g=grp(pSt.gid),u=pSt.u,o=btn.dataset,a=o.a;if(!g||!u)return;
  var d=g.id,nm=nmOf(u,g);
  if(a==='spk'){
    var on=o.on==='1';if(!(await grpDo(d,'group_speaker',{p_user:u,p_on:on},btn)))return;
    if(on){if(g.muted&&u in g.muted){delete g.muted[u];groupChanged()}if(window.rtHands&&window.rtLowerHand)try{rtHands().forEach(function(x){if(x.user===u)rtLowerHand(x.id)})}catch(e){}}
  }else if(a==='tl'){
    var tOn=o.on==='1';if(!(await grpDo(d,'group_tools',{p_user:u,p_on:tOn},btn)))return;
    toast(tOn?'يستطيع '+nm+' الرسم واستعمال الأدوات الآن':'أُوقف رسم '+nm+' وأدواته','ok');
  }else if(a==='mut'){
    var m=o.m===''?null:+o.m;if(!(await grpDo(d,'group_mute',{p_user:u,p_minutes:m},btn)))return;
    if(m!==0&&grpIn(g.speakers,u)){clr(g,u,0);groupChanged()}
    toast(m===0?'رُفع الإسكات عن '+nm:'أُسكِت '+nm,'ok');
  }else if(a==='adm'){
    var mk=o.on==='1';
    if(mk&&!(await uiConfirm('اجعل '+nm+' مديرًا؟','يستطيع أن يقبل ويُسكت ويُخرج. وأنت وحدك تعيّن المدراء.','اجعله مديرًا',0,'shield')))return;
    if(!(await grpDo(d,'group_admin',{p_user:u,p_on:mk},btn)))return;
    clr(g,u,mk?1:0);groupChanged();toast(mk?'أصبح '+nm+' مديرًا':'أُزيلت الإدارة عن '+nm,'ok');
  }else if(a==='rem'){
    if(!(await uiConfirm('إخراج '+nm+' من المجموعة؟','سيُخرج '+nm+' من مجموعة "'+g.name+'".','إخراج من المجموعة',1,'trash')))return;
    if(!(await grpDo(d,'group_remove',{p_user:u},btn)))return;
    clr(g,u,2);kickSig(g,u);hideModal('gpP');groupChanged();toast('أُخرج '+nm+' من المجموعة','ok');
  }
}
function kickSig(g,u){
  if(!g.code)return;
  var p={type:'broadcast',event:'av_sig',payload:{type:'kick_peer',targetUser:u}};
  if(inCall(g)&&window.roomCallCh){try{roomCallCh.send(p)}catch(e){}return}
  try{var ch=db.channel('room_av_'+g.code,{config:{broadcast:{self:0}}});ch.subscribe(function(st){if(st==='SUBSCRIBED'){ch.send(p);setTimeout(function(){db.removeChannel(ch)},600)}})}catch(e){}
}

/* 3. Group rules sheet */
function openRules(gid){
  var g=grp(gid);if(!g||isCallCode(g.code)||isGuestMode||!grpCan(g,myU()).manage)return false;
  mkSheet('gpR','gpRt',dv('modal-hdr','<h3 id="gpRt">قواعد المجموعة</h3>'+xBtn()),'gpB',function(e){var b=cl(e,'[data-k]');if(b)onRule(b)},function(){rGid=null;rBusy=0});
  rGid=g.id;var r=grpRules(g);
  $('gpB').innerHTML=RQ.map(function(q){
    return dv('gpQ',dv('gpQl',q[1])+'<div class="seg gpG" role="group">'+q[2].split('|').map(function(s){var o=s.split(':'),on=r[q[0]]===o[0];return bt(on?'on':'','aria-pressed="'+on+'" data-k="'+q[0]+'" data-v="'+o[0]+'"',o[1])}).join('')+'</div>');
  }).join('');
  showModal('gpR');return true;
}
async function onRule(btn){
  if(rBusy||rGid==null)return;var g=grp(rGid);if(!g||!grpCan(g,myU()).manage)return;
  var o=btn.dataset,k=o.k,v=o.v,cur=grpRules(g),diff={};
  if(k==='type'){if(!P[v])return;var vs=[v].concat(P[v].split(' '));K.forEach(function(f,i){if(cur[f]!==vs[i])diff[f]=vs[i]})}
  else{if(cur[k]===v)return;diff[k]=v}
  if(!Object.keys(diff).length)return;
  rBusy=1;var res;try{res=await grpDo(g.id,'group_rules',{p_rules:diff},btn)}finally{rBusy=0}
  if(res&&grpRules(g).speak!=='stage'&&g.speakers&&g.speakers.length){g.speakers=[];groupChanged()}
}

/* Hooks & live sync */
function syncOpen(){
  var g,M='grpMembersModal';
  if(isOn(M)&&memGid!=null){g=grp(memGid);if(!g||!grpIn(g.members,myU()))hideModal(M);else if(!isCallCode(g.code))openGrpMembersModal(memGid)}
  if(isOn('gpP')&&pSt){g=grp(pSt.gid);if(!g||!perms(g,pSt.u))hideModal('gpP');else openPerson(g,pSt.u)}
  if(isOn('gpR')&&rGid!=null){g=grp(rGid);if(!g||!grpCan(g,myU()).manage)hideModal('gpR');else openRules(rGid)}
}
var prevMem=modalHooks.grpMembersModal;
modalHooks.grpMembersModal=function(){memGid=null;clearTimeout(muteT);muteT=0;if(prevMem)prevMem()};
window.grpMembersAfter=enhanceMembers;
window.grpPersonCard=openPerson;
window.groupPerson=function(u){var g=(window.roomCallGroup?roomCallGroup():0)||grp(activeCallRoomId||activeGrpId);return (!g||isCallCode(g.code))?false:openPerson(g,u)};
var prevUi=window.groupUi;
window.groupUi=function(){try{prevUi&&prevUi.apply(this,arguments)}catch(e){}syncOpen()};
})();
