/* In a call. A voice is chosen from a small sheet, and the microphone goes through the same blocks as a recording does (fx.js). Until one is
   chosen nothing is touched, and the natural voice is back at once when this stops. What goes out, and the mark that the others see, belong
   to the app: fxOf, fxVoice, fxSet and fxCall in js/calls.js. */
import {FX,chain} from './fx.js';

// What needs the whole recording first is not here, and neither is the siren (pre): nobody should think that the police is calling
const ALL=[{id:'',e:'🙂',n:'طبيعي'},...FX.filter(f=>!f.back&&!f.slow)];
let engine,box,turn=0,answer,mine;     // engine: a promise. answer: ends the wait for their phone

export function open(ctx){
  if(box)return shut();
  if(!callConnected&&!inRoomCall)return;     // it ended while this was loading
  const old=Object.keys(fxOf).find(k=>fxOf[k]===null);if(old)return tooOld(roomPeerNames[old]||namesByCode[activeCallPeerCode]||'صديقك');
  if(ctx!==mine){mine=ctx;ctx.onEnd(end)}
  fxCall=fxCall||{end,seen(){answer&&answer(true)}};show();
}
const tooOld=n=>toast(`برنامج ${n} قديم ولا يعرض شارة «صوت معدّل»، فلا يعمل 🎭 الآن وصوتك طبيعي. اطلب إغلاقه وفتحه من جديد.`,'err',{ms:9000});
// The call ended, this was taken away, or someone came in with an app that is too old: their name
function end(name){const on=box||fxMine;turn++;answer&&answer(false);shut();if(fxMine)fxSet('');rest();if(name&&on)tooOld(name)}

/* ---------- the sheet ---------- */
function show(){
  box=document.createElement('div');box.className='grp-tools axc';box.setAttribute('role','group');box.setAttribute('aria-label','غيّر صوتك');
  box.innerHTML=`<style>.axc{max-height:calc(100% - 20px);overflow:auto;grid-template-columns:repeat(3,minmax(0,1fr))}.meet-stage>.axc{bottom:10px}.axc p{grid-column:1/-1;margin:0 6px 4px;text-align:center;font-size:calc(13px*var(--fs));line-height:1.4;color:var(--meet-sub)}.axc .grp-tool{min-width:0;padding:8px 4px;white-space:normal;overflow-wrap:break-word;text-align:center}[dir=ltr] .axc .grp-tool{font-size:calc(12px*var(--fs))}
@media(min-width:460px){.axc{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-height:520px) and (min-width:560px){.axc{max-width:700px;grid-template-columns:repeat(10,minmax(0,1fr))}}</style><p>${inRoomCall?'تظهر شارة «صوت معدّل» لكل من في المكالمة':'تظهر شارة «صوت معدّل» عند الطرف الآخر'}</p>${ALL.map(f=>`<button type="button" class="grp-tool" data-v="${f.id}"><b aria-hidden="true">${f.e}</b><span>${f.n}</span></button>`).join('')}`;
  $(inRoomCall?'grpCallStage':'callAx').closest('.grp-call-stage,.meet-stage').append(box);mark(fxMine);
  box.onclick=e=>{const b=e.target.closest('[data-v]');if(b)pick(ALL.find(f=>f.id===b.dataset.v))};
  document.addEventListener('pointerdown',away,true);
}
const away=e=>{if(!e.target.closest('.axc,#callAx,#grpAx'))shut()};
function shut(){if(box)box.remove();box=null;document.removeEventListener('pointerdown',away,true)}
function mark(v){if(box)box.querySelectorAll('[data-v]').forEach(b=>{b.classList.toggle('is-on',b.dataset.v===v);b.setAttribute('aria-pressed',b.dataset.v===v)})}

/* ---------- the voice ---------- */
async function pick(f){
  const me=++turn;answer&&answer(false);mark(f.id);
  if(!f.id){fxSet('');rest();return}
  try{
    engine=engine||start();const e=await engine;if(me!==turn)return;
    const was=e.now;e.now=voice(e,f);if(was)was.end();
    if(!fxMine&&!inRoomCall&&!await shown(f.id)){if(me===turn)stop('لم يبدأ المؤثر. تأكد من الإنترنت وحاول مرة أخرى.');return}
    if(me===turn)fxSet(f.id,e.track);
  }catch(x){console.error('voice '+f.id,x);if(me===turn)stop('لا يعمل هذا المؤثر على هاتفك')}
}
function stop(why){turn++;fxSet('');mark('');rest();toast(why,'err')}
// In a call of two, their phone has to answer that it shows the mark before they hear the voice. In a group it is said again with every «join»
function shown(v){
  return new Promise(ok=>{
    let left=4;const ask=()=>left--?sendSigTo(activeCallPeerCode,{type:'fx_state',fx:v}):answer(false),t=setInterval(ask,1500);
    answer=yes=>{clearInterval(t);answer=null;ok(yes)};ask();
  });
}
async function start(){
  const ac=new AudioContext({latencyHint:'interactive'});
  try{
    await Promise.all([ac.audioWorklet.addModule(new URL('./dsp.js',import.meta.url)),Promise.race([ac.resume(),new Promise((_,no)=>setTimeout(no,2500,new Error('asleep')))])]);
    const from=ac.createMediaStreamSource(new MediaStream([fxVoice()])),out=new GainNode(ac),to=new MediaStreamAudioDestinationNode(ac,{channelCount:1}),e={ac,from,out,track:to.stream.getAudioTracks()[0],said:meter(ac,from),heard:meter(ac,out)};
    const bad=()=>{if(engine)stop('توقف المؤثر، ورجع صوتك الطبيعي')};let t=-1;
    out.connect(to);ac.bad=bad;e.watch=setInterval(()=>{if(ac.currentTime===t)bad();else if(e.now)e.now.level();t=ac.currentTime},400);return e;
  }catch(x){ac.close();throw x}
}
// How much sound went by just now, counted as in LUFS
function meter(ac,from){
  const h=new BiquadFilterNode(ac,{type:'highshelf',frequency:1500,gain:4}),l=new BiquadFilterNode(ac,{type:'highpass',frequency:38,Q:-6}),a=new AnalyserNode(ac,{fftSize:16384}),x=new Float32Array(16384);from.connect(h).connect(l).connect(a);
  return()=>{a.getFloatTimeDomainData(x);let s=0;for(const v of x)s+=v*v;return s};
}
// A recording is made as loud as the natural voice before it is sent (render in fx.js). Here that is done little by little, from all that was said
// until now
function voice({ac,from,out,said,heard},f){
  const g=new GainNode(ac,{gain:0}),c=chain(ac,from,g,f),go=v=>{const t=ac.currentTime;g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(g.gain.value,t);g.gain.linearRampToValueAtTime(v,t+.04)};
  let I=0,O=0,m=1;g.connect(out);go(1);
  return{
    level(){const i=said(),o=heard();if(i<.16)return;if(!I)I=O=4*i;I+=i;O+=o/m/m;m=Math.min(2,Math.max(.4,Math.sqrt(I/O)));c.gain.setTargetAtTime(f.g*m,ac.currentTime,.3)},
    end(){go(0);setTimeout(()=>{c.end();setTimeout(()=>g.disconnect(),300)},60)}
  };
}
// A moment later, when the microphone itself goes out again
function rest(){const p=engine;engine=null;if(p)p.then(e=>{clearInterval(e.watch);e.ac.bad=null;if(e.now)e.now.end();e.track.stop();setTimeout(()=>e.ac.close(),500)},()=>{})}
