/* «مغيّر الصوت»: a voice note is recorded as always, and then heard in other voices, until one is sent.
   The voices are in fx.js and dsp.js, and the file that goes out is made in mp4.js, all of it on this phone. The natural voice is only in
   memory, and is gone once this window is closed and nobody takes it back. Sending belongs to the app (uploadVoice in js/chat.js), and so does
   the mark that everyone sees on the message. */
import {FX,chain,ready,render,loud} from './fx.js';

const BOX='axvBox',MOST=120;     // seconds. A longer one would take too long on a slow phone
const NAT={id:'nat',e:'🙂',n:'صوتك الطبيعي',c:[]},ALL=[NAT,...FX],BARS=84;
const LOOK={nat:'#1a5fd0,#fff',sinjab:'#f59a23,#2b1500',amlaq:'#5d6b7a,#fff',robot:'#4fc4da,#05232a',game:'#33277f,#fff',hijaz:'#d1236b,#fff',mega:'#ff6a3d,#2b0c00',radio:'#6b4423,#fff',wadi:'#a34f25,#fff',bahr:'#0a6799,#fff',battery:'#ffd21f,#2a2200',aks:'#6d35d6,#fff'};
const HTML=()=>`<style>
.axv .modal-card{padding-top:0;background:linear-gradient(var(--c) 60px,var(--surface) 0)}.axv .modal-card::before{display:none}
.axv-s{position:sticky;top:0;z-index:1;display:flex;flex-direction:column;align-items:center;gap:2px;margin:0 -20px 14px;padding:10px 16px 14px;border-radius:inherit;border-end-start-radius:0;border-end-end-radius:0;background:var(--c);color:var(--on);text-align:center;transition:background .25s,color .25s}
.axv-s h3{margin:0;font-size:calc(24px*var(--fs));line-height:1.25}.axv-s p{margin:0;min-height:1.5em;font-size:calc(14px*var(--fs))}
.axv-s .x-btn{position:absolute;top:10px;inset-inline-end:10px;background:rgba(0,0,0,.16);color:inherit}
.axv-t{position:relative;width:min(46vw,190px,21vh);aspect-ratio:1;padding:0;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer}
.axv-t canvas{position:absolute;inset:0;width:100%;height:100%}.axv-t span{position:absolute;inset:0;display:grid;place-items:center;font-size:min(20vw,80px,9vh);line-height:1}
.axv-s :focus-visible{outline:2px solid var(--on);outline-offset:2px}
.axv-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.axv-g button{scroll-margin:260px 0 96px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:76px;padding:6px 2px;border:0;border-radius:16px;background:var(--surface-2);color:var(--ink);font-size:calc(13px*var(--fs));font-weight:600;line-height:1.25;cursor:pointer;-webkit-tap-highlight-color:transparent}
.axv-g button span{font-size:28px;line-height:1.15}.axv-g [aria-pressed=true]{background:var(--c);color:var(--on)}
@media(max-width:420px){[dir=ltr] .axv-g{gap:6px}[dir=ltr] .axv-g button{padding-inline:0;font-size:calc(12px*var(--fs))}[dir=ltr]:is([data-fs=l],[data-fs=xl]) .axv-g{grid-template-columns:repeat(3,minmax(0,1fr))}}
.axv .ed-foot{margin-top:12px}
@media(max-height:560px){.axv-s{display:grid;grid-template-columns:auto 1fr;column-gap:14px;padding:8px 60px 8px 16px;text-align:start}.axv-t{width:64px;grid-row:1/3}.axv-t span{font-size:30px}.axv-s h3{align-self:end;font-size:calc(18px*var(--fs))}.axv-g{grid-template-columns:repeat(6,minmax(0,1fr))}.axv-g button{min-height:64px;scroll-margin-top:90px}}
</style><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="axvN">
<div class="axv-s"><button type="button" class="m-icon-btn x-btn" data-do="close" aria-label="إغلاق">${ic('close')}</button>
<button type="button" class="axv-t" data-do="play"><canvas></canvas><span aria-hidden="true"></span></button><h3 id="axvN"></h3><p aria-live="polite"></p></div>
<div class="axv-g">${ALL.map(f=>`<button type="button" data-do="${f.id}"><span aria-hidden="true">${f.e}</span>${f===NAT?'طبيعي':f.n}</button>`).join('')}</div>
<div class="ed-foot"><div class="btn-pair"><button type="button" class="m-btn tonal lg" data-do="dice">🎲 فاجئني</button><button type="button" class="m-btn success lg" data-do="send"><span>إرسال</span>${ic('send','svg-ic-sm flip-x')}</button></div></div></div>`;

function build(ctx){
  const box=ctx.state.box=document.createElement('div');
  box.id=BOX;box.className='modal-backdrop axv';box.innerHTML=HTML();document.body.append(box);
  modalHooks[BOX]=()=>closed(ctx);
  ctx.onEnd(()=>{if(ctx.state.st)ctx.state.st.sent=true;hideModal(BOX);box.remove();delete modalHooks[BOX]});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){hush(ctx);ctx.state.st?.stop?.()}},{signal:ctx.signal});
  box.addEventListener('click',e=>{
    const b=e.target.closest('[data-do]'),st=ctx.state.st;if(!b||!st||st.busy)return;const what=b.dataset.do;
    if(what==='close')hideModal(BOX);else if(what==='send')send(ctx);
    else if(what==='play'){if(st.cur)hush(ctx);else play(ctx,st.fx)}
    else if(what==='dice'){const L=FX.filter(f=>f!==st.fx);play(ctx,L[Math.floor(Math.random()*L.length)])}
    else play(ctx,ALL.find(f=>f.id===what));
  });
  return box;
}

// No phone keeps anyone waiting for ever
const soon=(p,s)=>Promise.race([p,new Promise((_,no)=>setTimeout(no,s*1000,new Error('too slow')))]);
// The sound in a file. Some iPhones cannot open their own recording: then it is put in one piece first. dur: about how long it should be
async function sound(blob,dur=0){
  const open=async f=>soon(new OfflineAudioContext(1,1,24000).decodeAudioData(await f.arrayBuffer()),15);let b;
  try{b=await open(blob);if(b.duration>dur-2)return b}catch(e){}
  try{const w=await open((await import('./mp4.js')).whole(await blob.arrayBuffer()));if(!b||w.duration>b.duration)b=w}catch(e){if(!b)throw e}
  return b;
}

/* ---------- opening and closing ---------- */
async function open(rec,ctx){
  const s=ctx.state;if(s.st)hideModal(BOX);
  if(rec.dur>MOST){
    rec.open=true;     // from here on nothing of it is lost (recToAddon in js/chat.js)
    if(await uiDialog({title:'التسجيل أطول من دقيقتين',text:'المؤثرات للتسجيلات حتى دقيقتين. هل ترسل التسجيل بصوتك الطبيعي؟',okText:'أرسله',cancelText:'احذفه',icon:'mic'}))rec.send(rec.blob,rec.dur,rec.mime);else gone(rec,ctx);
    return;
  }
  const ac=new AudioContext({latencyHint:'interactive'}),st={rec,ac,fx:FX.find(f=>f.id===ctx.get({}).last)||FX[0],bufs:{},files:{},more:{}};
  try{
    ac.resume().catch(()=>{});st.tools=ac.audioWorklet.addModule(new URL('./dsp.js',import.meta.url));st.tools.catch(()=>{});
    const b=await sound(rec.blob,rec.dur),x=new Float32Array(b.length);
    for(let c=0;c<b.numberOfChannels;c++){const y=b.getChannelData(c);for(let i=0;i<x.length;i++)x[i]+=y[i]/b.numberOfChannels}
    st.clip=new AudioBuffer({length:x.length,sampleRate:b.sampleRate});st.clip.copyToChannel(x,0);
  }catch(e){ac.close();throw e}
  st.out=new GainNode(ac,{gain:.95});st.ear=new AnalyserNode(ac,{fftSize:1024});st.out.connect(st.ear).connect(ac.destination);st.bars=shape(st.clip);
  if(!s.box)build(ctx);s.st=st;rec.open=true;showModal(BOX);play(ctx,st.fx);
}
// Closed without sending
function closed(ctx){
  const st=ctx.state.st;if(!st)return;
  hush(ctx);st.stop?.();ctx.state.st=null;setTimeout(()=>st.ac.close(),500);
  if(!st.sent)gone(st.rec,ctx);
}
const gone=(rec,ctx)=>toast('حُذف التسجيل','',{action:'تراجع',onAction:()=>ctx.signal.aborted||open(rec,ctx)});

/* ---------- listening ---------- */
// The recording as this voice needs it, with a short silence before it comes round again
function looped(st,f){
  const k=f.pre||(f.back?'back':f.slow?'slow':'nat');
  if(!st.bufs[k]){const b=ready(st.clip,f),n=new AudioBuffer({length:b.length+Math.round(b.sampleRate*.45),sampleRate:b.sampleRate});n.copyToChannel(b.getChannelData(0),0);n.from=b.from||0;st.bufs={nat:st.bufs.nat,[k]:n}}
  return st.bufs[k];
}
const where=(st,p)=>((st.ac.currentTime-p.t)/p.b.duration+p.at)%1;
function begin(st,f,at){
  const a=st.ac,b=looped(st,f),s=new AudioBufferSourceNode(a,{buffer:b,loop:true}),g=new GainNode(a,{gain:0}),t=a.currentTime;let c;
  if(f===NAT){s.connect(g);c={end(){s.disconnect()}}}else{c=chain(a,s,g,f);if(st.more[f.id])c.gain.value=f.g*st.more[f.id]}
  g.connect(st.out);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+.03);s.start(t,at*b.duration);st.bars=b.bars=b.bars||shape(b);
  return{f,s,g,c,b,t,at};
}
function fade(st,p){const t=st.ac.currentTime;p.g.gain.cancelScheduledValues(t);p.g.gain.setValueAtTime(p.g.gain.value,t);p.g.gain.linearRampToValueAtTime(0,t+.03);setTimeout(()=>{p.s.stop();p.c.end()},70);setTimeout(()=>p.g.disconnect(),400)}
// An iPhone on silent plays nothing otherwise. Only while it plays: a call that comes needs the microphone
function session(type){try{navigator.audioSession.type=type}catch(e){}}
function hush(ctx){const st=ctx.state.st;if(!st)return;session('auto');clearTimeout(st.soon);st.job++;const p=st.cur;if(!p)return;st.cur=null;fade(st,p);paint(ctx)}
// Some browsers let no sound out before a tap: then it waits for one. A file can still be made
const awake=st=>soon(st.ac.resume(),2.5);
async function play(ctx,f){
  const st=ctx.state.st,me=st.job=(st.job||0)+1;st.fx=f;session('playback');
  if(!st.ready||st.ac.state!=='running'){
    paint(ctx);
    try{await Promise.all([st.tools,awake(st)]);st.ready=true}catch(e){console.warn('voice',e);if(me===st.job)session('auto');return}
    if(ctx.state.st!==st||me!==st.job)return;
  }
  // The same word goes on in the new voice, unless something comes before the first word. First the sound, and then what is seen
  const old=st.cur,at=!old||f.pre?0:Math.max(0,(where(st,old)*old.b.duration-old.b.from)/(old.b.duration-old.b.from));
  try{st.cur=begin(st,f,at)}catch(e){console.error('voice '+f.id,e);paint(ctx);say(ctx,'لا يعمل هذا المؤثر على هاتفك');return}
  if(old)fade(st,old);paint(ctx);turn(ctx,st);
  // Whoever stays with a voice may well send it, so its file is made meanwhile
  clearTimeout(st.soon);if(f!==NAT)st.soon=setTimeout(()=>file(ctx,st,f).catch(()=>{}),900);
}

/* ---------- the file ---------- */
let kinds;     // what this phone can make (mp4.js). One that fails is not tried again
// One at a time. A slow one stops when another voice is wanted
function file(ctx,st,f){
  if(!st.files[f.id]){
    st.stop?.();
    const p=st.files[f.id]=st.line=(st.line||Promise.resolve()).catch(()=>{}).then(()=>make(ctx,st,f));
    p.catch(()=>{delete st.files[f.id]});
  }
  return st.files[f.id];
}
async function make(ctx,st,f){
  if(ctx.state.st!==st)throw new Error('closed');
  const {able,aac,at}=await import('./mp4.js');kinds=kinds||await able();
  const y=await render(st.clip,f);st.more[f.id]=y.more;
  if(st.cur&&st.cur.f===f)st.cur.c.gain.setTargetAtTime(f.g*y.more,st.ac.currentTime,.12);     // what is heard is now as loud as what is sent
  while(kinds.length)try{return await heard({blob:await soon(aac(await at(y,kinds[0][0]),kinds[0][1]),6+y.duration/4),dur:y.duration,mime:'audio/mp4'},y,true)}catch(e){console.error('voice',e);kinds.splice(0,e.message==='too slow'?9:1)}
  await awake(st);return heard(await slowly(ctx,st,y),y);
}
// What goes out is listened to here first: if this phone hears nothing in it, nobody would. must: it has to open, and to be as long as it should be.
// Without that, one that does not open may still be good, unless there is next to nothing in it
async function heard(x,y,must){
  let b;try{b=await sound(x.blob)}catch(e){if(must||x.blob.size<y.duration*500)throw e;return x}
  if(must&&Math.abs(b.duration-y.duration)>.5||loud(b)<loud(y)/5-.001)throw new Error('not the same sound');return x;
}
// An older phone cannot make a file by itself: it is recorded once more, silently, and that takes as long as the recording
function slowly(ctx,st,y){
  return new Promise((ok,no)=>{
    if(ctx.state.st!==st)throw new Error('closed');
    const a=st.ac,t=a.currentTime+.1,m=pickRecMime(),parts=[],d=new MediaStreamAudioDestinationNode(a,{channelCount:1}),s=new AudioBufferSourceNode(a,{buffer:y}),r=new MediaRecorder(d.stream,m?{mimeType:m,audioBitsPerSecond:64000}:{});let bad;
    const left=setInterval(()=>{if(st.busy)say(ctx,'نجهّز الصوت… '+arDigits(Math.max(1,Math.ceil(t+y.duration-a.currentTime))))},300),end=e=>{bad=bad||e;if(r.state!=='inactive')r.stop()};
    st.stop=()=>end(new Error('not wanted'));r.onerror=e=>end(e.error||e);
    r.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    r.onstop=()=>{clearInterval(left);st.stop=null;s.disconnect();if(bad)no(bad);else ok({blob:new Blob(parts,{type:r.mimeType.split(';')[0]}),dur:y.duration,mime:r.mimeType})};
    s.connect(d);s.onended=()=>setTimeout(end,150);r.start();s.start(t);setTimeout(()=>{clearInterval(left);no(new Error('too slow'))},y.duration*1000+8e3);     // some iPhones never say that they stopped
  });
}
async function send(ctx){
  const st=ctx.state.st,b=ctx.state.box.querySelector('[data-do=send]'),f=st.fx;hush(ctx);
  if(f===NAT){st.sent=true;hideModal(BOX);st.rec.send(st.rec.blob,st.rec.dur,st.rec.mime);return}
  st.busy=true;setBusy(b,true,'نجهّز الصوت…');
  try{
    st.ac.resume().catch(()=>{});const x=await file(ctx,st,f);if(ctx.state.st!==st)return;
    ctx.set({last:f.id});st.sent=true;hideModal(BOX);st.rec.send(x.blob,x.dur,x.mime,f.id);
  }catch(e){if(ctx.state.st===st){console.error('voice '+f.id,e);say(ctx,'لم يجهز الصوت. حاول مرة أخرى.')}}
  finally{st.busy=false;setBusy(b,false)}
}

/* ---------- what is seen ---------- */
const say=(ctx,words)=>{ctx.state.box.querySelector('.axv-s p').textContent=words};
function paint(ctx){
  const {box,st}=ctx.state,q=x=>box.querySelector(x),[c,on]=LOOK[st.fx.id].split(',');
  box.style.setProperty('--c',c);box.style.setProperty('--on',on);q('.axv-t span').textContent=st.fx.e;q('h3').textContent=st.fx.n;
  q('.axv-t').setAttribute('aria-label',st.cur?'إيقاف':'تشغيل الرسالة الصوتية');say(ctx,st.cur?'اضغط على الصورة للإيقاف':'اضغط على الصورة لتسمع');
  ALL.forEach(f=>q('.axv-g [data-do='+f.id+']').setAttribute('aria-pressed',f===st.fx));q('[aria-pressed=true]').scrollIntoView({block:'nearest'});draw(ctx,0);
}
// The ring: how loud the recording is, all the way round, and how far it is
function shape(b){const x=b.getChannelData(0),w=Math.floor(x.length/BARS),o=[];let m=.02;for(let i=0;i<BARS;i++){let e=0;for(let k=i*w;k<(i+1)*w;k+=4)e=Math.max(e,Math.abs(x[k]));o.push(e);m=Math.max(m,e)}return o.map(v=>v/m)}
function draw(ctx,level){
  const {box,st}=ctx.state,cv=box.querySelector('canvas'),s=cv.clientWidth,d=Math.min(3,devicePixelRatio||1),R=s/2,at=st.cur?where(st,st.cur):0;if(!s)return;
  if(cv.width!==Math.round(s*d))cv.width=cv.height=Math.round(s*d);
  const g=cv.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,s,s);g.lineCap='round';g.lineWidth=Math.max(1.5,s/90);g.strokeStyle=box.style.getPropertyValue('--on');
  for(let i=0;i<BARS;i+=s<100?3:1){const a=2*Math.PI*i/BARS-Math.PI/2,r=R*.8,l=r+R*(.03+.15*(st.bars?st.bars[i]:.1));g.globalAlpha=i/BARS<=at?1:.38;g.beginPath();g.moveTo(R+Math.cos(a)*r,R+Math.sin(a)*r);g.lineTo(R+Math.cos(a)*l,R+Math.sin(a)*l);g.stroke()}
  box.querySelector('.axv-t span').style.transform=level?`scale(${(1-level*.07).toFixed(3)},${(1+level*.24).toFixed(3)})`:'';
}
// The picture speaks with the voice. A slow phone, or one set to less motion, only gets the ring, a few times a second
function turn(ctx,st){
  const calm=document.documentElement.classList.contains('rocket')||matchMedia('(prefers-reduced-motion:reduce)').matches,x=new Float32Array(1024),me=st.turn=(st.turn||0)+1;let last=0;
  const step=now=>{
    if(ctx.state.st!==st||!st.cur||me!==st.turn)return;
    if(inCall||inRoomCall||st.ac.state!=='running'){hush(ctx);return}     // someone called: the window waits under the call, and is quiet
    if(!calm||now-last>150){last=now;let e=0;if(!calm){st.ear.getFloatTimeDomainData(x);for(const v of x)e+=v*v}draw(ctx,calm?0:Math.min(1,Math.sqrt(e/x.length)*4.5))}
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export default{open:(slot,rec,ctx)=>slot==='call'?import('./call.js').then(m=>m.open(ctx)):open(rec,ctx)};
