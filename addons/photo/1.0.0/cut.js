/* Taking the background out. The engine is a folder of its own (addons/photo/1), 2.2 MB that come once, when someone asks for them, and are kept with the
   files of this add-on: so it works without internet, and goes when the add-on goes. */
import {canvas,pen,size,take,shape,moved,around as ring} from './draw.js';
import {win,button,icon,press} from './ui.js';

// A worker that is asked for one thing, and answers with a promise
export function asker(url){
  const w=new Worker(url),wait=new Map(),all=e=>{wait.forEach(p=>p[1](e));wait.clear()};let n=0;
  w.onmessage=e=>{const {id,error,r}=e.data,p=wait.get(id);wait.delete(id);if(p)error?p[1](new Error(error)):p[0](r)};w.onerror=e=>all(new Error(e.message||'worker'));
  return {ask:(m,give)=>new Promise((ok,no)=>{wait.set(++n,[ok,no]);w.postMessage({...m,id:n},give||[])}),end(){w.terminate();all(new Error('ended'))}};
}

const HOME=new URL('../1/',import.meta.url).href;
let quick=false;try{quick=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,9,1,7,0,65,0,253,15,26,11]))}catch(e){}     // the same question as in tf-backend-wasm.min.js
const FILES=['worker.js','tf-core.min.js','tf-backend-wasm.min.js','general.json','general.bin','tfjs-backend-wasm'+(quick?'-simd':'')+'.wasm'],BOX='ourchat-addons-v1';
// How large they are together, and the SHA-256 of all their bytes, one after the other. A phone refuses anything else
const [ALL,SUM]=quick?[2860514,'9d52d074218e67ce40596208efe5acfd47b4e3ae3dc2cda14726a10d69f01b10']:[2747043,'e310ca7a78374edc7b9425eb661d64b4e64459eb8a2afd6dec8aff08e925c155'];
// A phone with little memory could close the app in the middle of it: only by hand there
export const WEAK=(navigator.deviceMemory||8)<=2||!self.WebAssembly;
export const here=async()=>{try{const c=await caches.open(BOX);return !WEAK&&(await Promise.all(FILES.map(f=>c.match(HOME+f)))).every(Boolean)}catch(e){return false}};
// tell: how much of it has come, from 0 to 1
export async function bring(tell,signal){
  let n=0;
  const got=await Promise.all(FILES.map(async f=>{
    const r=await fetch(HOME+f,{cache:'no-cache',signal}),parts=[];if(!r.ok)throw new Error('http_'+r.status);
    for(const g=r.body.getReader();;){const {done,value}=await g.read();if(done)break;parts.push(value);tell(Math.min(1,(n+=value.length)/ALL))}
    return [HOME+f,new Blob(parts,{type:r.headers.get('content-type')||''})];
  })),h=new Uint8Array(await crypto.subtle.digest('SHA-256',await new Blob(got.map(g=>g[1])).arrayBuffer())),c=await caches.open(BOX);
  if(Array.from(h,v=>v.toString(16).padStart(2,'0')).join('')!==SUM||signal.aborted)throw new Error('not the right files');
  await Promise.all(got.map(([u,b])=>c.put(u,new Response(b))));
}

// It takes much memory, so it runs only while someone needs it
let running=null,users=0,count=0;
const engine=()=>running=running||(async()=>{
  const w=asker(HOME+'worker.js'),get=async(f,as)=>{const r=await fetch(HOME+f);if(!r.ok)throw new Error('http_'+r.status);return r[as]()};
  try{const [plan,bytes]=await Promise.all([get('general.json','json'),get('general.bin','arrayBuffer'),w.ask({what:'start'})]);await w.ask({what:'load',name:'general',model:{plan,bytes}},[bytes]);return w}
  catch(e){running=null;w.end();throw e}
})();
const need=()=>{users++},rest=()=>{const r=running;if(--users||!r)return;running=null;r.then(w=>w.end(),()=>{})};
export const next=()=>++count;
// box, near: only what is inside a line that a hand drew. It looks at 320 points across, and its answer is brought to 640
export async function cut(photo,geo,box,near){
  const [W,H]=size(geo,photo,640),full=take(geo,photo,W,H),x=pen(canvas(320,320),true),[w,h]=size(geo,photo,1600),z=box?w/W:1,b=box||[0,0,W,H];x.drawImage(box?take(geo,photo,w,h):full,b[0]*z,b[1]*z,b[2]*z,b[3]*z,0,0,320,320);
  need();
  try{const r=await (await engine()).ask({what:'cut',name:'general',rgba:x.getImageData(0,0,320,320).data,full:pen(full,true).getImageData(0,0,W,H).data,W,H,box,near});return {m:r.mask,all:r.mask,W,H,geo,id:next(),part:r.part,found:r.found}}finally{rest()}
}

/* ---------- by hand ----------
   A line around what is wanted, a touch on a part of it, a brush that adds and one that erases, and two fingers to come nearer. The arithmetic is in
   work.js, so the next line can be drawn while the one before it is still being worked out */
const TOOLS=[['pick','حدّد'],['add','أضف'],['del','امسح']];
const TIPS={pick:'ارسم بإصبعك دائرة حول ما تريد، فيُقص وحده.',add:'مرّر إصبعك على ما نقص، أو ارسم حوله خطًا مغلقًا فيعود كله.',del:'مرّر إصبعك على ما زاد، أو ارسم حوله خطًا مغلقًا فيختفي كله.',
  parts:'اضغط على جزء لا تريده فيختفي، أو ارسم بإصبعك دائرة حول ما تريد.',one:'هذا الملصق جزء واحد. ارسم دائرة حول ما تريد منه.',gone:'اختفى الجزء كله. اضغط «تراجع» ليعود.',
  colours:'لم يتعرّف البرنامج على شيء هنا، فأخذ ما داخل الدائرة.',none:'ارسم خطًا مغلقًا حول ما تريد، فيؤخذ كله.'};
const area=p=>Math.abs(p.reduce((s,q,i)=>{const n=p[(i+1)%p.length];return s+q[0]*n[1]-n[0]*q[1]},0))/2;
// Does the line come back to where it began, around something larger than the finger?
const shut=(p,r)=>{const a=p[0],b=p[p.length-1],l=p.reduce((s,q,i)=>i?s+Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]):0,0);return l>7*r&&area(p)>5*r*r&&Math.hypot(b[0]-a[0],b[1]-a[1])<Math.max(1.8*r,.14*l)};
const trace=(x,p)=>{x.beginPath();x.lineCap=x.lineJoin='round';p.forEach(q=>x.lineTo(q[0],q[1]))},line=(x,p,d,c)=>{trace(x,p);if(p.length===1)x.lineTo(p[0][0]+.1,p[0][1]);x.lineWidth=d;x.strokeStyle=c;x.stroke()};

export function byHand(ctx,ask){
  let j=null,tool='pick',path=null,pin=null,busy=false,due=0,queue=[],T={z:1,x:0,y:0};     // T: where the photo is on the screen, and how large
  const w=win(ctx,'axpHand',`<div class="axp-h">${button('back','undo','تراجع')}<h3 id="axpHandT">عدّل القص</h3><button type="button" class="m-btn" data-do="done">تم</button></div>
<div class="axp-s"><canvas role="img" aria-label="صورة"></canvas><canvas class="axp-lens" width="224" height="224" hidden></canvas><div class="btn-spin axp-wait" hidden></div><button type="button" class="m-btn sm tonal axp-all" data-do="all" hidden>الصورة كاملة</button></div>
<p class="axp-tip" role="status"></p><div class="axp-l"><label for="axpFat">حجم الفرشاة</label><input type="range" id="axpFat" min="6" max="44" value="18"></div>
<div class="axp-b">${TOOLS.map(t=>`<button type="button" data-do="tool:${t[0]}"><span>${icon(t[0])}</span>${t[1]}</button>`).join('')}</div>`,()=>finish(),{done:()=>w.hide(),all:()=>fit(),tool(v){tool=v;tools()},back(){if(!busy&&j.past.length){[j.m,j.all,j.n]=j.past.pop();board();say()}}});
  const stage=w.q('.axp-s'),cv=stage.querySelector('canvas'),lens=w.q('.axp-lens'),x=cv.getContext('2d'),at=new Map();
  const fat=()=>w.q('#axpFat').value/T.z,say=t=>{w.q('.axp-tip').textContent=TIPS[t||(tool==='pick'&&j.n>1?'parts':tool==='add'&&!j.some?'none':tool)]},wait=on=>{busy=on;w.q('.axp-wait').hidden=!on};
  const clear=(x,c,color)=>{x.globalCompositeOperation='source-over';x.fillStyle=color;x.fillRect(0,0,c.width,c.height)};

  // The photo, darker, with the cut-out lifted off it
  function board(){
    const {pic,W,H,m}=j,b=j.board,y=pen(b),c=canvas(pic.width,pic.height),q=pen(c),e=Math.max(b.width,b.height)*.006;j.some=m.some(v=>v>127);
    y.drawImage(pic,0,0);clear(y,b,`rgba(11,34,71,${j.some?.72:.3})`);clear(q,c,'#fff');q.globalCompositeOperation='destination-in';q.drawImage(shape(m,W,H),0,0,c.width,c.height);
    y.save();y.translate(-e,-e);ring(y,c,e,16);y.restore();q.globalCompositeOperation='source-in';q.drawImage(pic,0,0);y.drawImage(c,0,0);w.q('[data-do=back]').disabled=!j.past.length;draw();
  }
  function draw(){
    if(!j)return;const d=Math.min(2,window.devicePixelRatio||1),W=Math.round(stage.clientWidth*d),H=Math.round(stage.clientHeight*d),u=1/T.z,p=path;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
    x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);x.setTransform(d*T.z,0,0,d*T.z,d*T.x,d*T.y);x.drawImage(j.board,0,0,j.W,j.H);
    for(const s of p&&tool!=='pick'?[...queue,{path:p,r:fat(),on:tool==='add',shut:shut(p,fat())}]:queue){const c=s.on?'rgba(80,210,130,':'rgba(240,70,70,';if(s.shut){trace(x,s.path);x.fillStyle=c+'.35)';x.fill()}line(x,s.path,2*s.r,c+'.6)')}
    if(p&&tool==='pick'){line(x,p,8*u,'rgba(11,34,71,.6)');line(x,p,4*u,'#f0bd52');if(p.length>9){x.setLineDash([u,9*u]);line(x,[p[p.length-1],p[0]],4*u,'#f0bd52');x.setLineDash([])}}
  }
  // A finger hides what it draws on: the same spot, larger, in the corner that is free
  function look(e){
    if(e.pointerType==='mouse'||!path)return;const y=lens.getContext('2d'),S=lens.width,b=stage.getBoundingClientRect(),d=cv.width/b.width,n=46*d,left=e.clientX>b.left+b.width/2;
    lens.style.cssText=left?'left:8px':'right:8px';lens.hidden=false;y.clearRect(0,0,S,S);y.drawImage(cv,(e.clientX-b.left)*d-n/2,(e.clientY-b.top)*d-n/2,n,n,0,0,S,S);
    if(tool!=='pick'){y.strokeStyle='#fff';y.lineWidth=4;y.beginPath();y.arc(S/2,S/2,Math.min(S/2-4,fat()*T.z/46*S),0,7);y.stroke()}
  }
  // The whole photo, or nearer (z), but never lost beside the screen
  function fit(z){
    if(!j)return;const W=stage.clientWidth,H=stage.clientHeight,all=Math.min(W/j.W,H/j.H),put=(v,room,size)=>size<=room?(room-size)/2:Math.max(room-size,Math.min(0,v));
    T.z=Math.max(all,Math.min(all*8,z||0));T.x=put(T.x,W,j.W*T.z);T.y=put(T.y,H,j.H*T.z);w.q('.axp-all').hidden=T.z<all*1.05;draw();
  }
  function set(r){j.past.push([j.m,j.all,j.n]);if(j.past.length>30)j.past.shift();j.changed=true;j.m=r.mask;j.all=r.all||r.mask;j.n=r.n;board();say(r.say)}
  async function pump(){
    const me=j;if(j.busy)return;j.busy=true;
    while(j===me&&queue.length){let r;try{r=await ask({what:'brush',mask:j.m,all:j.all,...queue[0]})}catch(e){console.error('photo',e)}if(j!==me)return;queue.shift();if(r&&r.mask)set(r);else draw()}
    me.busy=false;
  }
  // A line around something: the engine looks at that part of the photo again, from near
  async function around(p){
    const {W,H}=j,me=j,end=k=>{const l=p.map(q=>q[k]);return [Math.min(...l),Math.max(...l)]},[a,b]=end(0),[c,d]=end(1),long=Math.max(b-a,d-c);if(area(p)<W*H*.004){path=null;draw();return}
    // with some room around it, and not too narrow, because the engine sees a square
    let w=b-a+.28*long+12,h=d-c+.28*long+12;w=Math.round(Math.min(W,Math.max(w,h*.6)));h=Math.round(Math.min(H,Math.max(h,w*.6)));
    const mid=(v,size,room)=>Math.round(Math.max(0,Math.min(room-size,(v-size)/2))),y=pen(canvas(W,H),true);trace(y,p);y.closePath();y.fill();y.lineWidth=.06*long;y.stroke();wait(true);
    try{const r=await cut(j.photo,j.geo,[mid(a+b,w,W),mid(c+d,h,H),w,h],Uint8Array.from(y.getImageData(0,0,W,H).data.filter((v,i)=>(i&3)===3))),n=await ask({what:'parts',all:r.m});if(j===me)set({mask:r.m,n,say:r.found<.08?'colours':''})}
    catch(e){console.error('photo',e);if(j===me)toast('لم يعمل القص على هذا الهاتف. جرّب الفرشاة.','err')}finally{path=null;wait(false);draw()}
  }
  async function touch(p){const r=await ask({what:'touch',mask:j.m,all:j.all,at:p}).catch(()=>{});if(j&&r)r.mask?set(r):say(r.say)}

  const spot=e=>{const b=stage.getBoundingClientRect(),on=(v,n)=>Math.max(0,Math.min(n-1,v/T.z));return [on(e.clientX-b.left-T.x,j.W),on(e.clientY-b.top-T.y,j.H)]};
  const grip=()=>{const [a,b]=[...at.values()],r=stage.getBoundingClientRect();return {x:(a[0]+b[0])/2-r.left,y:(a[1]+b[1])/2-r.top,d:Math.hypot(a[0]-b[0],a[1]-b[1])||1}};
  stage.addEventListener('pointerdown',e=>{
    if(!j||busy||e.button||e.target.closest('button'))return;e.preventDefault();try{stage.setPointerCapture(e.pointerId)}catch(x){}at.set(e.pointerId,[e.clientX,e.clientY]);
    if(at.size===2){path=null;lens.hidden=true;pin=grip();draw()}else if(at.size===1){pin=null;path=[spot(e)];draw();look(e)}
  });
  stage.addEventListener('pointermove',e=>{
    if(!j||!at.has(e.pointerId))return;at.set(e.pointerId,[e.clientX,e.clientY]);
    if(pin){if(at.size===2){const g=grip(),z=T.z,k=Math.max(1/8,g.d/pin.d);T.x=g.x-(pin.x-T.x)*k;T.y=g.y-(pin.y-T.y)*k;pin=g;fit(z*k)}return}
    if(!path||busy)return;const l=e.getCoalescedEvents?e.getCoalescedEvents():[];for(const v of l.length?l:[e]){const p=spot(v),q=path[path.length-1];if(Math.hypot(p[0]-q[0],p[1]-q[1])*T.z>2)path.push(p)}
    if(!due)due=requestAnimationFrame(()=>{due=0;draw();look(e)});
  });
  for(const t of ['pointerup','pointercancel'])stage.addEventListener(t,e=>{
    if(!at.delete(e.pointerId)||!j)return;lens.hidden=true;if(pin||!path||busy)return;
    const p=path,tap=p.every(q=>Math.hypot(q[0]-p[0][0],q[1]-p[0][1])*T.z<9);if(tool==='pick'&&!tap&&t==='pointerup'){around(p);return}path=null;
    if(t==='pointerup')if(tool==='pick')touch(p[0]);else{queue.push({path:p,r:fat(),on:tool==='add',tap,shut:shut(p,fat())});pump()}draw();
  });
  for(const t of ['touchstart','touchmove'])stage.addEventListener(t,e=>{if(!e.target.closest('button'))e.preventDefault()},{passive:false});     // or the browser takes it for a scroll
  const tools=()=>{press(w.all('.axp-b button'),b=>b.dataset.do==='tool:'+tool);w.q('.axp-l').style.visibility=tool==='pick'?'hidden':'';say()};
  new ResizeObserver(()=>{if(w.on())fit()}).observe(stage);
  // By «تم» or by the back button of the phone: what was done stays, and the editor can go back on it
  function finish(){const d=j;if(!d)return;j=path=null;queue=[];at.clear();wait(false);rest();d.end(d.changed?{m:d.m,all:d.all,W:d.W,H:d.H,geo:d.geo,id:next()}:null)}

  // pic: how the photo looks now. old: the cut-out so far. Gives the new one, or nothing if it did not change
  return async(photo,geo,pic,old)=>{
    const [W,H]=size(geo,photo,640),same=old&&JSON.stringify(old.geo)===JSON.stringify(geo),m=!old?new Uint8ClampedArray(W*H):same?old.m:moved(old,geo,photo,W,H),all=same?old.all:m,px=pen(take(geo,photo,W,H),true).getImageData(0,0,W,H).data.buffer;
    await ask({what:'hand',px,W,H},[px]);const n=await ask({what:'parts',all}),can=await here();w.q('.axp-b button').hidden=!can;tool=can&&old?'pick':'add';
    return new Promise(end=>{j={photo,geo,pic,W,H,m,all,n,past:[],end,board:canvas(pic.width,pic.height)};need();w.show();board();tools();fit()});
  };
}
