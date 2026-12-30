/* Our chat — صوت المكالمة (js/callaudio.js)

   How loud the others are, and where their voice comes out. It is the same for a call between two and for a group call, and this phone
   remembers it for the next call.

   Louder: the voice goes through Web Audio, which can make it two or three times as loud, and a limiter keeps it from cracking. While it does,
   the <audio> of that voice stays muted but playing: Chrome gives Web Audio the voice of a call only while an element plays it.
   Where: a browser that lists its speakers and lets a page choose (setSinkId) gets a list. Phones do not: Chrome on Android and Safari choose
   by themselves (the loudspeaker, or earphones and Bluetooth when they are connected), and a web page cannot change that.

   calls.js says whether a voice may be heard now (callAud), and this decides how. */
(function(){
var W=window,KEY='ourchat.callaudio.v1',LEVELS=[1,2,3],st=load(),ctx=null,limit=null,nodes={},outs=null;
function load(){
  try{var o=JSON.parse(localStorage.getItem(KEY)||'{}');return{boost:LEVELS.indexOf(o.boost)>=0?o.boost:1,sink:typeof o.sink==='string'?o.sink:''}}
  catch(e){return{boost:1,sink:''}}
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}}
function AC(){return W.AudioContext||W.webkitAudioContext}
function canPick(){return !!(W.HTMLMediaElement&&HTMLMediaElement.prototype.setSinkId&&navigator.mediaDevices&&navigator.mediaDevices.enumerateDevices)}
function els(){return [].slice.call(document.querySelectorAll('#remoteAudio,#grpVideosGrid audio'))}

function ensureCtx(){
  if(ctx||!AC())return ctx;
  try{
    ctx=new (AC())();
    limit=ctx.createDynamicsCompressor();
    limit.threshold.value=-10;limit.knee.value=6;limit.ratio.value=12;limit.attack.value=0.003;limit.release.value=0.25;
    limit.connect(ctx.destination);
    ctx.onstatechange=function(){applyAll()};
    if(st.sink&&ctx.setSinkId)ctx.setSinkId(st.sink).catch(function(){});
  }catch(e){ctx=null}
  return ctx;
}
/* Louder only where it can be: Web Audio running, and (when a speaker was chosen) able to play on it too */
function boosting(){
  if(st.boost<=1||!ensureCtx())return false;
  if(ctx.state!=='running'){ctx.resume().catch(function(){});return false}
  return !(st.sink&&!ctx.setSinkId);
}
function drop(id){var n=nodes[id];if(!n)return;delete nodes[id];try{n.src.disconnect();n.gain.disconnect()}catch(e){}}
function apply(el){
  if(!el||!el.id)return;
  var on=el._caOn!==false,s=el.srcObject,live=!!(s&&s.getAudioTracks&&s.getAudioTracks().length);
  if(st.sink&&el.setSinkId&&el.sinkId!==st.sink)el.setSinkId(st.sink).catch(function(){});
  if(live&&boosting()){
    var n=nodes[el.id];
    if(!n||n.s!==s){
      drop(el.id);
      try{var src=ctx.createMediaStreamSource(s),gain=ctx.createGain();src.connect(gain);gain.connect(limit);n=nodes[el.id]={s:s,src:src,gain:gain}}
      catch(e){n=null}
    }
    if(n){n.gain.gain.value=on?st.boost:0;el.muted=true;el.play().catch(function(){});return}
  }
  drop(el.id);el.muted=!on;
}
function applyAll(){
  var here={};els().forEach(function(el){here[el.id]=1;apply(el)});
  Object.keys(nodes).forEach(function(id){if(!here[id])drop(id)});
}
/* from calls.js: this voice may be heard now, or not (while only the speaker speaks, or somebody is silenced) */
W.callAudOn=function(el,on){if(!el)return;el._caOn=!!on;apply(el)};
W.callAudTidy=applyAll;

async function outputs(){
  if(!canPick())return [];
  try{
    var l=(await navigator.mediaDevices.enumerateDevices()).filter(function(d){return d.kind==='audiooutput'&&d.deviceId});
    return l.length>1?l:[];
  }catch(e){return []}
}
function outName(d,i){
  if(d.deviceId==='default')return 'كما في الجهاز';
  return d.label||('سماعة '+arDigits(i+1));
}
function rowHTML(k,v,label,on,noi){
  return '<button type="button" class="ca-opt'+(on?' on':'')+'" data-k="'+k+'" data-v="'+esc(String(v))+'" aria-pressed="'+(on?'true':'false')+'">'
    +'<span'+(noi?' class="noi18n" dir="auto"':'')+'>'+esc(label)+'</span></button>';
}
function sheetHTML(){
  var h='<div class="ca-sheet"><div class="ca-h">ارفع صوت الآخرين</div><div class="ca-row">';
  h+=rowHTML('boost',1,'عادي',st.boost===1)+rowHTML('boost',2,'مرتفع',st.boost===2)+rowHTML('boost',3,'مرتفع جدًا',st.boost===3);
  h+='</div><p class="ca-note">'+(AC()?'إن سمع الآخرون صدى أصواتهم، اختر أقل.':'هذا المتصفح لا يرفع الصوت أكثر من صوت الهاتف.')+'</p>';
  h+='<div class="ca-h">يخرج الصوت من</div>';
  if(outs&&outs.length){
    var cur=st.sink||'default';
    h+='<div class="ca-col">'+outs.map(function(d,i){return rowHTML('sink',d.deviceId,outName(d,i),d.deviceId===cur,!!d.label&&d.deviceId!=='default')}).join('')+'</div>';
  }else{
    h+='<p class="ca-note">هاتفك يختار السماعة بنفسه: مكبر الصوت، أو سماعة الأذن أو البلوتوث إذا وصلتها. المتصفح لا يسمح للتطبيق باختيارها.</p>';
  }
  return h+'</div>';
}
function draw(){var b=$('dlgBody');if(b&&b.querySelector('.ca-sheet'))b.innerHTML=sheetHTML()}
function onTap(e){
  var b=e.target&&e.target.closest&&e.target.closest('.ca-opt');if(!b)return;
  if(b.dataset.k==='boost'){
    st.boost=parseInt(b.dataset.v,10)||1;save();
    if(st.boost>1&&ensureCtx()&&ctx.state!=='running')ctx.resume().then(applyAll).catch(function(){});     // this tap lets it start
  }else{
    st.sink=b.dataset.v==='default'?'':b.dataset.v;save();
    if(ctx&&ctx.setSinkId)ctx.setSinkId(st.sink).catch(function(){});
  }
  applyAll();draw();
}
W.openCallAudio=async function(){
  outs=await outputs();
  var p=uiDialog({icon:'volume',title:'صوت المكالمة',html:sheetHTML(),okText:'تم',cancelText:false});
  var b=$('dlgBody');if(b&&!b._ca){b._ca=1;b.addEventListener('click',onTap)}
  await p;
};
/* Where the button is: in the row of a call between two (calls.js), on the small window of any call, and among the tools of a group call.
   The old round button at the top of a call between two is gone: people looked for it in the row. */
function place(){
  var top=document.querySelector('#callOverlay .call-sound');if(top)top.remove();
  var bar=document.querySelector('#floatingCallPip .fcp-bar'),ex=bar&&bar.querySelector('.fcp-btn.expand');
  if(bar&&!$('fcpSoundBtn')){
    var b=document.createElement('button');b.type='button';b.className='fcp-btn';b.id='fcpSoundBtn';
    b.setAttribute('aria-label','صوت المكالمة');b.title='صوت المكالمة';b.innerHTML=ic('volume');
    b.onclick=function(e){e.stopPropagation();W.openCallAudio()};
    bar.insertBefore(b,ex||null);
  }
  var tools=$('grpTools'),map=$('grpMapBtn');
  if(tools&&!$('grpSoundBtn')){
    var t=document.createElement('button');t.type='button';t.className='grp-tool';t.id='grpSoundBtn';
    t.innerHTML='<b>🔊</b><span>الصوت</span>';t.onclick=function(){W.openCallAudio()};
    tools.insertBefore(t,map?map.nextSibling:null);
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',place);else place();
/* a new call starts with what was chosen last time; Web Audio may only start after a tap, so it tries again then */
document.addEventListener('pointerdown',function(){if(ctx&&ctx.state!=='running'&&st.boost>1&&els().some(function(el){return !!el.srcObject}))ctx.resume().then(applyAll).catch(function(){})},true);
})();
