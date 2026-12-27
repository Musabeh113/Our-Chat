/* Our chat — الهدوء والدور (js/group-quiet.js) */
(function(){
var W=window,D=document,qRow,noW,unmT,bound,cntT,cntG,cntAt=0,cntOff,cntV=0,cntBusy,def=[],seenRm;
function curGrp(){return activeIsGroup&&activeGrpId&&W.myGroups&&myGroups.find(function(x){return sameId(x.id,activeGrpId)})||null}
function liveGrp(g){return g&&!isCallCode(g.code)&&me&&W.grpCan?g:null}
function pName(u,fb){return (u&&W.namesByUser&&namesByUser[u])||fb||u||''}
function pAv(u,nm,sd){return u&&W.avatarForUser?avatarForUser(u):(W.letterAvatar?letterAvatar(nm||'؟',sd||u||'p',false):'')}
function el(t,c,h,at){var d=D.createElement(t);if(c)d.className=c;if(h!=null)d.innerHTML=h;if(at)for(var k in at)d.setAttribute(k,at[k]);return d}
function mkB(c,txt,fn){var b=el('button',c,null,{type:'button'});b.textContent=txt;if(fn)b.onclick=fn;return b}
function on(e,ev,fn){e&&e.addEventListener(ev,fn)}
function lang(){return W.UI_LANG||'ar'}
function redraw(){W.roomToolsDraw&&roomToolsDraw()}
function kbOpen(){var v=W.visualViewport,ta=$('i-msg');return !!(v&&W.innerHeight-v.height>120)||!!(ta&&W.isTouch&&isTouch()&&D.activeElement===ta)}
function hookMic(){var m=$('grpMicBtn');if(m&&!m._gq){m._gq=1;on(m,'click',function(){setTimeout(redraw,0)})}}

function css(){
  if($('gqStyle'))return;
  var s=el('style',null,null,{id:'gqStyle'});
  s.textContent='.gq-r,.gq-nw{flex:0 0 auto;background:var(--surface);border-top:1px solid var(--line);z-index:4}.gq-r{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:6px 8px;line-height:1.25}.gq-r.hidden{display:none}.gq-b,.gq-tr,.gq-w,.gq-a{display:flex;align-items:center}.gq-c,.gq-col{display:flex;flex-direction:column}.gq-b,.gq-p{position:relative;cursor:pointer;transition:transform .14s cubic-bezier(.2,.9,.3,1)}.gq-b:active,.gq-p:active{transform:scale(.98)}.gq-b,.gq-col,.gq-w,.gq-mh{text-align:start;min-width:0}.gq-w,.gq-ft,.gq-mh{flex:1 1 150px}.gq-b{gap:8px;min-height:var(--tap);padding:6px 10px;border-radius:14px;border:1px solid var(--line);background:var(--surface-2);color:var(--ink)}.gq-b.on,.gq-c.fl{background:var(--saffron-soft);color:var(--saffron-ink)}.gq-b.on{border-color:color-mix(in srgb,var(--saffron) 40%,transparent)}.gq-ic,.gq-av,.gq-si,.gq-a{flex:none}.gq-ic{display:inline-flex;color:var(--sub)}.gq-b.on .gq-ic,.gq-b.on small{color:var(--saffron-ink)}.gq-col{flex:1;gap:2px}.gq-b b,.gq-n,.gq-p,.gq-ft b{font-weight:700}.gq-b b,.gq-p{font-size:calc(13.5px*var(--fs))}.gq-b small,.gq-m{font-size:calc(12px*var(--fs))}.gq-b b,.gq-b small{overflow-wrap:anywhere}.gq-b small{color:var(--sub)}html[data-shape="barq"] .gq-b{border-radius:var(--q)}#activeChatBox.gq-has-row .jump-btn{bottom:150px}#activeChatBox.gq-has-row.sh-chipped .jump-btn{bottom:198px}#activeChatBox.gq-no-write :is(#chatbar,#replyBar,#editBar,#attachMenu,#recBar,#voBadge){display:none!important}.gq-nw{display:none;align-items:center;justify-content:center;text-align:center;min-height:54px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));color:var(--sub);font-weight:600;line-height:1.4}.gq-nw,.gq-n{font-size:calc(14.5px*var(--fs))}#activeChatBox.gq-no-write .gq-nw{display:flex}#grpJoinCallBtn.gq-live{white-space:nowrap}html[data-shape="majlis"] #grpJoinCallBtn.gq-live{width:auto;min-height:38px;padding:6px 12px;background:var(--ok);color:var(--ok-ink)}html[data-shape="majlis"] #grpJoinCallBtn.gq-live>span:not(.btn-spin){position:static;width:auto;height:auto;overflow:visible;clip:auto}.gq-c{width:100%;background:var(--meet-card);color:inherit;border-radius:16px;padding:10px 12px;gap:8px;line-height:1.3}.gq-tr{flex-wrap:wrap;gap:8px 10px}.gq-tr+.gq-tr{padding-top:8px;border-top:1px solid color-mix(in srgb,currentColor 14%,transparent)}.gq-w{gap:9px;background:none;border:0;padding:0;color:inherit;font:inherit}.gq-w[data-card="1"]{cursor:pointer}.gq-av{width:38px;height:38px;border-radius:50%;object-fit:cover;background:var(--meet-btn)}.gq-n{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.gq-m{font-weight:600;color:var(--meet-sub)}.gq-a{gap:6px;margin-inline-start:auto;flex-wrap:wrap}.gq-p{border:0;border-radius:999px;min-height:40px;padding:7px 14px}.gq-p::after{content:"";position:absolute;inset:-4px 0}.gq-p.pri{background:var(--accent);color:var(--accent-ink)}.gq-p.sec{background:var(--meet-btn);color:inherit;font-weight:600}.gq-c.fl .gq-p.sec{background:color-mix(in srgb,var(--saffron-ink) 14%,transparent);color:var(--saffron-ink)}.gq-p.end{background:var(--meet-off);color:var(--meet-off-ink)}.gq-si{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:var(--meet-pick);color:var(--meet-pick-ink)}.gq-ft b{font-size:calc(15px*var(--fs))}.gq-ft small{font-size:calc(12.5px*var(--fs))}.gq-mh{font-size:calc(14px*var(--fs));font-weight:600}';
  D.head.appendChild(s);
}

function ui(){
  var box=$('activeChatBox'),bar=$('chatbar');if(!box||!bar)return false;
  css();hookMic();
  if(!qRow||qRow.parentNode!==box){qRow=el('div','gq-r hidden',null,{id:'grpQuietRow',role:'region','aria-label':'التحكم بالهدوء'});box.insertBefore(qRow,$('recBar')||bar)}
  if(!noW||noW.parentNode!==box){noW=el('div','gq-nw',null,{id:'grpNoWriteBar',role:'status','aria-live':'polite'});box.appendChild(noW)}
  if(!bound){
    bound=1;var ta=$('i-msg');
    on(ta,'focusin',quiet);on(ta,'focusout',quiet);on(W.visualViewport,'resize',quiet);
    on(D,'visibilitychange',function(){if(D.visibilityState==='visible'){drawUi();if(activeIsGroup&&!inRoomCall&&Date.now()-cntAt>=60000)poll(1)}});
  }
  return true;
}

function setRule(gid,k,v,b){var p={};p[k]=v;return grpDo(gid,'group_rules',{p_rules:p},b)}
function qBtn(k,onS,big,sm,icn,gid,next,prev){
  var b=el('button','gq-b'+(onS?' on':''),'<span class="gq-ic">'+ic(icn,'svg-ic-sm')+'</span><span class="gq-col"><b>'+esc(big)+'</b><small>'+esc(sm)+'</small></span>',{type:'button','data-kind':k,'aria-pressed':onS?'true':'false'});
  b.onclick=async function(){
    if(await setRule(gid,k,next,b)===undefined)return;
    var m=k==='write'?(next==='admins'?'المدراء فقط يكتبون الآن':'الكل يكتب الآن'):(next==='stage'?'المتحدث فقط يتكلم الآن':'الكل يتكلم الآن');
    toast(m,'ok',{action:'تراجع',onAction:function(){setRule(gid,k,prev)}});
  };
  return b;
}
function quiet(){
  if(!ui())return;
  var box=$('activeChatBox'),g=liveGrp(curGrp()),c=g&&grpCan(g,me.user),r=g&&grpRules(g);
  var show=!!(c&&c.manage&&!(r.type==='friends'&&r.write==='all'&&r.speak==='all')&&!kbOpen());
  qRow.classList.toggle('hidden',!show);box.classList.toggle('gq-has-row',show);
  if(!show){if(!g)qRow._k='';return}
  var k=g.id+'|'+r.write+'|'+r.speak+'|'+lang();
  if((qRow._k===k&&qRow.children.length===2)||qRow.querySelector('[data-busy="1"]'))return;
  qRow._k=k;qRow.innerHTML='';
  var w=r.write==='admins',sp=r.speak==='stage';
  qRow.appendChild(qBtn('write',w,w?'الكل يكتب':'هدوء',w?'الآن: المدراء فقط':'الآن: الكل يكتب','chat',g.id,w?'all':'admins',r.write));
  qRow.appendChild(qBtn('speak',sp,sp?'الكل يتكلم':'المتحدث فقط',sp?'الآن: المتحدث فقط':'الآن: الكل يتكلم',sp?'micOff':'mic',g.id,sp?'all':'stage',r.speak));
}

function noWrite(){
  if(!ui())return;
  clearTimeout(unmT);unmT=null;
  var box=$('activeChatBox'),g=liveGrp(curGrp()),c=g&&grpCan(g,me.user);
  if(!c||c.write){box.classList.remove('gq-no-write');noW._k='';return}
  if(W.isRec&&W.finishVoice)finishVoice(false);
  W.hideEmoji&&hideEmoji();W.closeAttachMenu&&closeAttachMenu();
  var ta=$('i-msg');if(ta&&D.activeElement===ta)try{ta.blur()}catch(e){}
  box.classList.add('gq-no-write');
  var l=lang(),txt='المدراء فقط يكتبون الآن',k='adm|'+l;
  if(c.silent===Infinity){txt='أسكتك مدير المجموعة';k='inf|'+l}
  else if(c.silent>0){txt='أسكتك مدير المجموعة حتى '+arDigits(fmtTime(c.silent));k='t|'+c.silent+'|'+l;var w=Math.max(250,c.silent-Date.now()+250);if(w<864e5)unmT=setTimeout(drawUi,w)}
  if(noW._k!==k){noW._k=k;noW.textContent=txt}
}

function setCnt(n){
  var b=$('grpJoinCallBtn'),sp=b&&b.dataset.busy!=='1'&&b.querySelector('span:not(.btn-spin)');if(!sp)return;
  var cnt=n>0?Math.floor(n):0,l=lang();b.classList.toggle('gq-live',cnt>0);
  if(b._gqC===cnt&&b._gqL===l)return;
  b._gqC=cnt;b._gqL=l;sp.textContent=cnt>0?('ادخل · '+arDigits(cnt)):'اتصال';
}
async function poll(force){
  if(cntOff||inRoomCall||D.visibilityState==='hidden')return;
  var g=curGrp();if(!g||isCallCode(g.code)||!W.db||!db.rpc)return;
  var gid=String(g.id);if(!force&&cntBusy&&cntG===gid)return;
  cntBusy=1;cntAt=Date.now();
  var r;try{r=await db.rpc('call_count',{p_gid:gid})}catch(e){r={error:e}}
  cntBusy=0;if(r&&r.error){if(/PGRST202|42883/.test(r.error.code||''))cntOff=1;return}
  var g2=curGrp();if(!g2||!sameId(g2.id,gid)||inRoomCall)return;
  setCnt(cntV=parseInt(r.data,10)||0);
}
function syncCnt(){
  var g=curGrp(),gid=g&&!isCallCode(g.code)&&!inRoomCall?String(g.id):null;
  if(!gid){clearInterval(cntT);cntT=cntG=null;setCnt(cntV=0);return}
  if(cntG!==gid){clearInterval(cntT);cntG=gid;setCnt(cntV=cntAt=0);poll(1);cntT=setInterval(function(){poll(0)},60000)}
  else{setCnt(cntV);if(!cntT)cntT=setInterval(function(){poll(0)},60000)}
}

function orderHands(list){
  var ids=list.map(function(h){return h.id});def=def.filter(function(id){return ids.indexOf(id)>=0});
  return list.filter(function(h){return def.indexOf(h.id)<0}).concat(def.map(function(id){return list.find(function(h){return h.id===id})}).filter(Boolean));
}
function whoBtn(g,u,html){
  var w=el('button','gq-w',html,{type:'button'});
  if(u&&W.grpPersonCard){w.dataset.card='1';w.onclick=function(){W.grpPersonCard(g,u)}}
  return w;
}
function tRow(lead,btns){var r=el('div','gq-tr'),a=el('div','gq-a');r.appendChild(lead);btns.forEach(function(b){a.appendChild(b)});r.appendChild(a);return r}
function mount(box,sig,cls,build){
  if(box._gqS===sig&&box.firstChild)return true;
  box._gqS=sig;box.innerHTML='';var c=el('div',cls);build(c);box.appendChild(c);return true;
}

function setSpk(gid,u,onS,b){return grpDo(gid,'group_speaker',{p_user:u,p_on:onS},b)}
function groupTurn(box,hands){
  if(!box)return false;
  var g=liveGrp(W.roomCallGroup?roomCallGroup():curGrp());
  if(!g||!(Object.keys(g.rules||{}).length||(g.speakers&&g.speakers.length)||Object.keys(g.muted||{}).length)){box._gqS='';return false}
  css();hookMic();
  if(seenRm!==String(g.id)){seenRm=String(g.id);def=[]}
  var list=Array.isArray(hands)?hands:[],c=grpCan(g,me.user),r=grpRules(g),l=lang();

  if(c.manage){
    var sps=r.speak==='stage'&&Array.isArray(g.speakers)?g.speakers.filter(function(u){return grpIn(g.members,u)&&!grpCan(g,u).manage}):[];
    var qh=list.filter(function(h){return !h.mine});
    if(!sps.length&&!qh.length){box._gqS='';return false}
    var fr=qh.length?orderHands(qh)[0]:null,pos=fr?qh.indexOf(fr)+1:0,tot=qh.length;
    var give=!!(fr&&r.speak==='stage'&&fr.user&&grpIn(g.members,fr.user)&&!grpCan(g,fr.user).manage&&!grpIn(sps,fr.user));
    var sig='M|'+g.id+'|'+r.speak+'|'+sps.map(function(u){return u+':'+pName(u)}).join(',')+'|'+(fr?fr.id+':'+fr.user+':'+pName(fr.user,fr.name)+':'+pos+'/'+tot+':'+(give?1:0):'')+'|'+l;
    return mount(box,sig,'gq-c',function(card){
      sps.forEach(function(u){
        var eb=mkB('gq-p end','أنهِ كلمته',function(){setSpk(g.id,u,false,eb)});
        card.appendChild(tRow(whoBtn(g,u,'<span class="gq-si">'+ic('mic','svg-ic-sm')+'</span><span class="gq-col"><span class="gq-n noi18n" dir="auto">'+esc(pName(u))+'</span></span>'),[eb]));
      });
      if(fr){
        var nm=pName(fr.user,fr.name),av=pAv(fr.user,nm,fr.id),fb=W.letterAvatar?letterAvatar(nm||'؟',fr.id,false):'';
        var pri=mkB('gq-p pri',give?'أعطِه الكلمة':'تم',async function(){
          if(give&&await setSpk(g.id,fr.user,true,pri)===undefined)return;
          W.rtLowerHand&&rtLowerHand(fr.id);
        });
        var acts=[pri];
        if(tot>1)acts.push(mkB('gq-p sec','التالي',function(){var i=def.indexOf(fr.id);if(i>=0)def.splice(i,1);def.push(fr.id);redraw()}));
        card.appendChild(tRow(whoBtn(g,fr.user,'<img class="gq-av" src="'+esc(av)+'" alt=""'+(fb?' onerror="this.onerror=null;this.src='+esc(JSON.stringify(fb))+'"':'')+'><span class="gq-col"><span class="gq-n noi18n" dir="auto">'+esc(nm)+'</span><span class="gq-m">✋ '+arDigits(pos)+' من '+arDigits(tot)+'</span></span>'),acts));
      }
    });
  }

  if(r.speak==='stage'&&grpIn(g.speakers,me.user)&&!c.silent){
    var muted=typeof roomMicMuted!=='undefined'?!!roomMicMuted:true;
    return mount(box,'S|'+g.id+'|'+(muted?1:0)+'|'+l,'gq-c fl',function(card){
      card.appendChild(tRow(el('div','gq-col gq-ft','<b>لك الكلمة الآن</b><small>'+(muted?'لا يسمعك أحد حتى تفتح المايك.':'المايك مفتوح')+'</small>'),[mkB('gq-p '+(muted?'pri':'sec'),muted?'افتح المايك':'أغلق المايك',function(){W.toggleRoomMic&&toggleRoomMic();redraw()})]));
    });
  }

  var myIdx=list.findIndex(function(h){return h.mine});
  if(myIdx>=0){
    var ahead=0;for(var k=0;k<myIdx;k++)if(!list[k].user||!grpCan(g,list[k].user).manage)ahead++;
    return mount(box,'H|'+g.id+'|'+ahead+'|'+l,'gq-c',function(card){
      var tx=el('div','gq-mh');tx.textContent=ahead>0?('✋ رفعت يدك. أمامك '+arDigits(ahead)):'✋ رفعت يدك. دورك التالي';
      card.appendChild(tRow(tx,[mkB('gq-p sec','أنزلها',function(){W.rtToggleHand&&rtToggleHand()})]));
    });
  }
  box._gqS='';return false;
}

function drawUi(){if(!inRoomCall){def=[];seenRm=null}quiet();noWrite();syncCnt()}
W.groupTurn=groupTurn;
var prev=W.groupUi;
W.groupUi=function(){try{typeof prev==='function'&&prev.apply(this,arguments)}catch(e){}drawUi()};
})();
