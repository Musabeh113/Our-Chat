/* «ملصقاتي»: stickers that a person makes from their own photos, or keeps from a friend.
   A still one is drawn here: without its background, or in a shape, moved, with an edge around it and words anywhere on it, and it may sway a little. One that
   moves by itself (GIF, WebP, APNG) is sent as it came, because drawing it again would stop it. Sending and showing belong to the app (sendSticker in
   js/chat.js), and taking the background out to the photo editor (addons/photo). The board of a call and the photo editor ask for them too (stickers).
   They are kept on this phone only, locked with a key that cannot be taken out of it, and all of it goes when this add-on is taken away or
   someone signs out (forget in js/addons.js). */
const NAME='ourchat_ax_mystickers',BOX='axsBox';
const SIDE=384,SMALL=320;     // how wide a still one is. An iPhone can only write PNG, which is many times heavier, so it writes a smaller one
const MOST={kept:120,photo:25*1048576,bytes:500*1024,side:1024,ms:10000,frames:300};     // the last four: one that moves by itself
// The motions (STK_MOVES in js/chat.js), in the order of the editor: what a face feels, then how it moves, then what goes around it
const MOVES=[['ردود الفعل',[['laugh','😂 يضحك'],['cry','😭 يبكي'],['hearteyes','😍 عيون قلب'],['mindblown','🤯 انفجر عقلي'],['shock','😱 مصدوم']]],
  ['حركات',[['bounce','قفز'],['pulse','نبض'],['shake','اهتزاز'],['spin','دوران'],['float','طفو'],['wiggle','تمايل'],['jelly','🍮 مطاطي'],['popin','💥 ظهور مفاجئ']]],
  ['تأثيرات',[['sparkle','✨ لمعان'],['hearts','💕 قلوب']]]];
const FACE=['laugh','cry','hearteyes','mindblown'];     // these need the eyes where the guide shows them (STK_EYES in js/chat.js)
// The edge: its colours, and how thick it is, from 0 to 100, which is 7 percent of the sticker. The same in the photo editor
const RIMS=[['#ffffff','أبيض'],['#111111','أسود'],['#ffd400','أصفر'],['#ff8a1f','برتقالي'],['#e8354a','أحمر'],['#f28cc0','وردي'],['#8b5cf6','بنفسجي'],['#1f7ae0','أزرق'],['#17a673','أخضر']];
const RIM=47,thick=v=>.07*Math.pow(v/100,1.4);

/* ---------- a short sound, made here, with no file. Off until the person turns it on, and only ever after a tap of theirs ---------- */
let ac=null;
const SOUND={laugh:'boing',bounce:'boing',jelly:'boing',float:'boing',wiggle:'boing',pulse:'boing',popin:'pop',shock:'pop',mindblown:'pop',shake:'pop',spin:'pop',
  sparkle:'chime',hearts:'chime',hearteyes:'chime',cry:'sad'};
function boop(ctx,move){
  if(!move||!ctx.get({sound:false}).sound)return;
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();
    const t=ac.currentTime,k=SOUND[move]||'pop',o=ac.createOscillator(),g=ac.createGain(),f=o.frequency,len=k==='pop'?.14:k==='chime'?.4:.35;
    o.type=k==='chime'?'triangle':'sine';
    if(k==='pop'){f.setValueAtTime(620,t);f.exponentialRampToValueAtTime(180,t+len)}
    else if(k==='boing'){f.setValueAtTime(260,t);f.exponentialRampToValueAtTime(560,t+.12);f.exponentialRampToValueAtTime(300,t+len)}
    else if(k==='chime'){f.setValueAtTime(880,t);f.setValueAtTime(1320,t+.12)}
    else{f.setValueAtTime(520,t);f.exponentialRampToValueAtTime(300,t+len)}
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.18,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+len);
    o.connect(g).connect(ac.destination);o.start(t);o.stop(t+len+.02);
  }catch(e){}
}

/* ---------- what is kept on this phone ---------- */
let base=null;     // the open store, and its key
const ask=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const done=t=>new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error)});
function store(){
  return base=base||(async()=>{
    const r=indexedDB.open(NAME,1),who=me.user;
    r.onupgradeneeded=()=>{['meta','list','pics'].forEach(n=>r.result.createObjectStore(n))};
    const d=await ask(r),there=async t=>{const m=t.objectStore('meta'),x=await Promise.all([ask(m.get('who')),ask(m.get('key'))]);return x[0]===who?x[1]:null};
    d.onversionchange=()=>{d.close();base=null};d.onclose=()=>{base=null};
    let k=await there(d.transaction('meta'));
    if(!k){     // new here, or it is someone else's: that goes
      const made=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']),t=d.transaction(['meta','list','pics'],'readwrite');
      k=await there(t);     // unless another window was quicker
      if(!k){k=made;['list','pics'].forEach(n=>t.objectStore(n).clear());t.objectStore('meta').put(who,'who');t.objectStore('meta').put(made,'key')}
      await done(t);
    }
    return {d,k};
  })().catch(e=>{base=null;throw e});
}
const lockOf=(id,iv)=>({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)});
// The same picture that moves in the same way is the same sticker, however often it is added
async function idOf(pic,move){
  const h=new Uint8Array(await crypto.subtle.digest('SHA-256',await pic.arrayBuffer()));
  return Array.from(h.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('')+(move&&'-'+move);
}
async function has(pic,move){const id=await idOf(pic,move),{d}=await store();return await ask(d.transaction('list').objectStore('list').getKey(id))!==undefined}
// 'new', 'old' when it is there already, or 'full'
async function keep(pic,move){
  const id=await idOf(pic,move),{d,k}=await store(),iv=crypto.getRandomValues(new Uint8Array(12));
  const b=await crypto.subtle.encrypt(lockOf(id,iv),k,await pic.arrayBuffer());
  const t=d.transaction(['list','pics'],'readwrite'),l=t.objectStore('list');
  if(await ask(l.getKey(id))!==undefined)return 'old';
  if(await ask(l.count())>=MOST.kept)return 'full';
  l.put({id,at:Date.now(),type:pic.type,move},id);t.objectStore('pics').put({iv,b},id);
  await done(t);
  if(navigator.storage&&navigator.storage.persist&&matchMedia('(display-mode:standalone)').matches)navigator.storage.persist().catch(()=>{});     // so the phone does not clear them by itself
  return 'new';
}
async function all(){const {d}=await store();return (await ask(d.transaction('list').objectStore('list').getAll())).sort((a,b)=>b.at-a.at)}
async function picture(x){
  const {d,k}=await store(),p=await ask(d.transaction('pics').objectStore('pics').get(x.id));
  return new Blob([await crypto.subtle.decrypt(lockOf(x.id,p.iv),k,p.b)],{type:x.type});
}
// Takes one out, and hands back what puts it in again
async function drop(id){
  const {d}=await store(),change=()=>{const t=d.transaction(['list','pics'],'readwrite');return [t,t.objectStore('list'),t.objectStore('pics')]};
  const [t,l,p]=change(),was=[await ask(l.get(id)),await ask(p.get(id))];
  l.delete(id);p.delete(id);await done(t);
  return ()=>{const [t,l,p]=change();l.put(was[0],id);p.put(was[1],id);return done(t)};
}

/* ---------- what is in a file: does it move, for how long, and how large is it ---------- */
function look(b){
  const n=b.length,s=(o,l)=>String.fromCharCode(...b.subarray(o,o+l)),v=new DataView(b.buffer,b.byteOffset,n);
  let w=0,h=0,frames=0,ms=0,o,type='';
  try{
    if(s(1,3)==='PNG'){
      type='image/png';w=v.getUint32(16);h=v.getUint32(20);
      for(o=8;o+12<=n;o+=v.getUint32(o)+12)if(s(o+4,4)==='fcTL'){frames++;ms+=v.getUint16(o+28)*1000/(v.getUint16(o+30)||100)}
    }else if(s(0,4)==='GIF8'){
      const table=f=>f&128?3<<(f&7)+1:0,skip=()=>{while(b[o])o+=b[o]+1;o++};let wait=0;
      type='image/gif';w=v.getUint16(6,true);h=v.getUint16(8,true);o=13+table(b[10]);
      while(o<n){
        if(b[o]===0x21){if(b[o+1]===0xF9)wait=v.getUint16(o+4,true);o+=2;skip()}
        else if(b[o]===0x2C){frames++;ms+=(wait<2?10:wait)*10;o+=10+table(b[o+9])+1;skip()}
        else break;
      }
    }else if(s(0,4)==='RIFF'&&s(8,4)==='WEBP'){
      type='image/webp';
      for(o=12;o+8<=n;){
        const l=v.getUint32(o+4,true),k=s(o,4),at=q=>v.getUint32(o+8+q,true)&0xFFFFFF;
        if(k==='VP8X'){w=at(4)+1;h=at(7)+1}else if(k==='ANMF'){frames++;ms+=at(12)}
        o+=8+l+(l&1);
      }
    }
  }catch(e){}     // cut short: what was read so far
  return {type,moves:frames>1,fits:n<=MOST.bytes&&w<=MOST.side&&h<=MOST.side&&ms<=MOST.ms&&frames<=MOST.frames};
}

/* ---------- drawing a still one ---------- */
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
// The photo, not larger than it needs to be, and without the empty edges of a cut-out. clear: some of it is see-through. bare: it came without its background
function trim(img){
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,k=Math.min(1,1024/Math.max(w,h)),c=canvas(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)));
  const x=c.getContext('2d',{willReadFrequently:true}),W=c.width,H=c.height;x.imageSmoothingQuality='high';x.drawImage(img,0,0,W,H);
  const d=x.getImageData(0,0,W,H).data;let l=W,t=H,r=-1,b=-1,clear=false,none=0;
  for(let y=0,i=3;y<H;y++)for(let q=0;q<W;q++,i+=4){
    if(d[i]<250)clear=true;
    if(d[i]>8){if(q<l)l=q;if(q>r)r=q;if(y<t)t=y;b=y}else none++;
  }
  if(r<0)throw new Error('empty');
  const o=canvas(r-l+1,b-t+1);o.getContext('2d').drawImage(c,-l,-t);
  return {pic:o,clear,bare:none>W*H*.02};
}
const filled=st=>st.shape==='round'||st.shape==='circle';     // the photo has to fill these
function draw(c,st,frame){     // frame: a line around the words, while they are being placed
  const S=c.width,edge=S*thick(st.rim),pad=S*.015+edge,box=S-2*pad,p=pic(0),out=c.getContext('2d'),photo=st.shape==='cut'?st.cut:st.pic;
  function pic(i){const a=st.spare[i]&&st.spare[i].width===S?st.spare[i]:st.spare[i]=canvas(S,S),x=a.getContext('2d');x.clearRect(0,0,S,S);return x}
  // the photo, in its shape
  const r=st.shape==='round'?box*.18:st.shape==='circle'?box/2:0,a=pad,b=S-pad,w=photo.width,h=photo.height,side=st.turn%2;
  const full=filled(st);if(full)st.zoom=Math.max(1,st.zoom);
  const k=Math[full?'max':'min'](box/(side?h:w),box/(side?w:h))*st.zoom;
  if(full){const far=(v,l)=>Math.max(-(l*k-box)/2/S,Math.min((l*k-box)/2/S,v));st.x=far(st.x,side?h:w);st.y=far(st.y,side?w:h)}     // no gap between the photo and its shape
  p.save();p.beginPath();p.moveTo(a+r,a);p.arcTo(b,a,b,b,r);p.arcTo(b,b,a,b,r);p.arcTo(a,b,a,a,r);p.arcTo(a,a,b,a,r);p.closePath();p.clip();
  p.translate(S/2+st.x*S,S/2+st.y*S);p.rotate(st.turn*Math.PI/2);p.scale(k,k);p.imageSmoothingQuality='high';p.drawImage(photo,-w/2,-h/2);p.restore();
  // the words: as large as there is room for, times «size», around the point «at»
  st.on=null;
  if(st.words){
    let f=S*.15,m;const set=()=>{p.font=`800 ${f}px ${st.font}`;m=p.measureText(st.words)};
    p.save();p.textAlign='center';p.lineJoin='round';p.direction=/[\u0590-\u08FF]/.test(st.words)?'rtl':'ltr';
    do{f*=.95;set()}while(m.width>box*.92&&f>S*.05);
    if(st.size!==1){f*=st.size;set()}
    const line=f*.17,up=m.actualBoundingBoxAscent,down=m.actualBoundingBoxDescent,W=m.width+2*line,H=up+down+2*line,cos=Math.abs(Math.cos(st.lean)),sin=Math.abs(Math.sin(st.lean));
    // they stop at the edge of the sticker, however they lean. Long ones may go a little over it, or they could not be moved at all
    const keep=(v,half)=>(half=Math.min(half,box*.3),Math.max(pad+half,Math.min(S-pad-half,v*S))),x=keep(st.at[0],(W*cos+H*sin)/2),y=keep(st.at[1],(W*sin+H*cos)/2);
    st.at=[x/S,y/S];st.on=[W/S/2,H/S/2];
    p.translate(x,y);p.rotate(st.lean);
    p.lineWidth=line*2;p.strokeStyle=st.ink==='#111'?'#fff':'#111';p.fillStyle=st.ink;p.strokeText(st.words,0,(up-down)/2);p.fillText(st.words,0,(up-down)/2);p.restore();
  }
  out.clearRect(0,0,S,S);
  // The same, wider on every side, in one colour. In rounds, each only as wide as what is there can fill, or a thin thing, such as hair, would get a hollow edge
  if(edge>.4){
    let q=p,e=edge;const far=[];for(;e>2;e*=.36)far.unshift(e*.64);far.unshift(e);
    far.forEach((r,k)=>{const from=q.canvas,n=8*Math.min(3,k+1);q=pic(1+k%2);q.globalCompositeOperation='source-over';q.drawImage(from,0,0);for(let i=0;i<n;i++)q.drawImage(from,Math.cos(i/n*2*Math.PI)*r,Math.sin(i/n*2*Math.PI)*r)});
    q.globalCompositeOperation='source-in';q.fillStyle=st.ring;q.fillRect(0,0,S,S);out.drawImage(q.canvas,0,0);
  }
  for(let i=edge>.4?3:1;i--;)out.drawImage(p.canvas,0,0);     // three times, or the edge shows through where a cut-out is not sure of itself
  if(frame&&st.on){
    const [w,h]=st.on.map(v=>v*S);out.save();out.translate(st.at[0]*S,st.at[1]*S);out.rotate(st.lean);out.lineWidth=S*.009;out.strokeStyle='rgba(0,0,0,.6)';out.strokeRect(-w,-h,2*w,2*h);
    out.setLineDash([S*.03,S*.022]);out.strokeStyle='#fff';out.strokeRect(-w,-h,2*w,2*h);out.restore();
  }
}
async function save(paint){
  const write=(S,type,q)=>new Promise((ok,no)=>{const c=canvas(S,S);paint(c);c.toBlob(b=>b?ok(b):no(new Error('blob')),type,q)});
  const b=await write(SIDE,'image/webp',.88);
  return b.type==='image/webp'?b:write(SMALL,'image/png');
}
const still=st=>save(c=>draw(c,st));
// For a place where nothing moves, such as the board of a call: the first picture of it
async function stand(pic){
  const img=new Image(),url=img.src=URL.createObjectURL(pic);
  try{
    await img.decode();const w=img.naturalWidth,h=img.naturalHeight;
    return await save(c=>{const S=c.width,k=S/Math.max(w,h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(img,(S-w*k)/2,(S-h*k)/2,w*k,h*k)});
  }finally{URL.revokeObjectURL(url)}
}

/* ---------- without its background ----------
   The photo editor does it, with its engine or with a finger. It is free, so it is added when someone first asks for this, and the words under the button say
   what will come. st.tool: what it gives us for this photo. st.cut: the photo without the rest */
const knows=m=>!!m&&!/^1\.[01]\./.test(m.version);     // those could not do it over a call
const editor=photo=>Addons.start('photo').then(a=>a.open('cut',photo,a.ctx));
// What has to come first: the editor (add), and the engine (weigh)
async function needs(){
  const on=Addons.state().on.photo,p=knows(on)&&await editor().catch(()=>{});
  return {add:!on,weigh:p?!p.weak&&!await p.here():(navigator.deviceMemory||8)>2};     // a phone with little memory does it by hand
}
// The whole photo, not larger than the app sends it, on white
function whole(img){
  const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=canvas(Math.max(1,Math.round(img.naturalWidth*k)),Math.max(1,Math.round(img.naturalHeight*k))),x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(img,0,0,c.width,c.height);return c;
}
// hand: with a finger, from the start
async function cutOut(ctx,hand){
  const s=ctx.state,st=s.st,stop=new AbortController(),here=()=>s.st===st,on=()=>here()&&!stop.signal.aborted,oops=(e,words)=>{console.error('sticker',e);if(on())toast(words,'err')};
  const tell=v=>{     // how much of the engine has come
    if(!on())return;if(!st.load){st.load=true;show(ctx)}
    const b=s.box.querySelector('[data-in=load]');b.querySelector('b').textContent=arDigits(Math.round(v*100))+'٪';b.querySelector('i').style.width=v*100+'%';
  };
  if(st.wait)return;st.wait=stop;show(ctx);
  try{
    try{
      const was=Addons.state().on.photo;
      if(!knows(was)){tell(0);const m=(await Addons.catalog()).find(m=>m.id==='photo');await Addons.install(m);st.need.add=false;if(!was&&here())toast(m.say.added,'ok')}
      const t=st.tool=st.tool||await editor(whole(st.img));if(!here())t.end();if(!on())return;
      hand=hand||t.weak;if(!hand){if(!await t.here()){tell(0);await t.bring(tell,stop.signal)}st.need.weigh=false}
    }catch(e){oops(e,'تعذّر التنزيل. تأكد من الإنترنت وحاول مرة أخرى.');stop.abort()}
    st.load=false;if(!on())return;show(ctx);
    let pic;if(!hand)try{pic=await st.tool.auto();if(!pic&&on())toast('لم نجد شيئًا واضحًا في الصورة. حدّده بيدك.')}catch(e){oops(e,'لم يعمل القص على هذا الهاتف. جرّب الفرشاة.')}
    if(!pic&&on())pic=await st.tool.hand();     // it opens over this window
    if(!pic||!on())return;
    try{st.cut=trim(pic).pic}catch(e){st.cut=null}     // or all of it was taken away
    st.shape=st.cut?'cut':'round';st.zoom=1;st.x=st.y=0;
  }catch(e){oops(e,'تعذّر تجهيز الصورة. جرّب صورة أخرى.')}finally{st.wait=null;st.load=false;if(here())show(ctx)}
}
// Closed, or another photo in its place
function leave(st){if(!st)return;URL.revokeObjectURL(st.url);if(st.wait)st.wait.abort();if(st.tool)st.tool.end()}

/* ---------- the window where one is made ---------- */
const btn=(what,words,cls,show)=>`<button type="button" class="m-btn ${cls}" data-do="${what}" ${show?`data-in="${show}"`:''}>${words}</button>`;
const row=l=>`<div class="axs-row">${l.map(x=>btn(x[0],x[1],'sm ghost')).join('')}</div>`;
const SND_ON='<svg class="svg-ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
const SND_OFF='<svg class="svg-ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0021 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>';
const CUT='<svg class="svg-ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2a4 4 0 1 0 1.7 7.6L10 12l-2.3 2.4a4 4 0 1 0 1.9 1.9L12 14l7 7h3v-1L9.6 7.7A4 4 0 0 0 6 2zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm0 12a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM19 3l-6 6 2 2 7-7V3z"/></svg>';
const inks=(what,l)=>l.map(x=>`<button type="button" class="axs-ink" data-do="${what}:${x[0]}" style="--c:${x[0]}" aria-label="${x[1]}"></button>`).join('');
const HTML=()=>`<style>
.axs .modal-hdr{margin-bottom:6px}
.axs [hidden]{display:none!important}
.axs-top{position:sticky;top:-20px;z-index:1;margin:0 -20px;padding:0 0 6px;background:var(--surface)}
.axs-stage{position:relative;box-sizing:border-box;width:min(68vw,34vh,280px);width:min(68vw,34dvh,280px);aspect-ratio:1;margin:auto;padding:10px;border-radius:18px;overflow:hidden;background:repeating-conic-gradient(rgba(127,127,127,.3) 0 25%,rgba(127,127,127,.14) 0 50%) 0 0/24px 24px}
.axs-stage>*{width:100%;height:100%;object-fit:contain;display:block}
.axs-stage canvas{touch-action:none;cursor:grab}
.axs-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:10px}
.axs-row label{margin:0;font-size:calc(14px*var(--fs));font-weight:600;color:var(--sub)}
.axs-row input[type=range]{flex:1;min-width:90px;margin:0;accent-color:var(--accent)}
.axs-row .m-btn.sm{padding-inline:12px}
.axs [aria-pressed=true]:not(.axs-ink){background:var(--accent);color:var(--accent-ink)}
.axs .seg{margin-top:8px}.axs .seg button{flex:1;padding-inline:4px}
.axs .seg [aria-pressed=true]{background:var(--surface);color:var(--accent);box-shadow:var(--shadow-1)}
.axs-set{min-height:calc(122px*var(--fs));padding-bottom:8px}.axs-set .field-hint{margin:8px 2px 0}
.axs-set input:not([type=range]){margin:10px 0 0}
.axs-ink{padding:4px;border:0;border-radius:50%;background:none;cursor:pointer}.axs-ink::before{content:'';display:block;width:36px;height:36px;border-radius:50%;background:var(--c);border:2px solid rgba(127,127,127,.55)}
.axs-ink[aria-pressed=true]{box-shadow:inset 0 0 0 3px var(--accent)}.axs .axs-inks{margin:4px -4px 0}
.axs-cut{display:flex;gap:8px;margin-top:10px}.axs-cut .m-btn{flex:1 1 0;min-width:0;padding-inline:12px}[data-fs=xl] .axs-cut svg{display:none}.axs-cut+.field-hint{margin:6px 2px 0}
.axs-load{display:flex;align-items:center;gap:10px;margin-top:10px;min-height:48px;font-size:calc(14px*var(--fs));color:var(--sub)}.axs-load>div{flex:1}
.axs-bar{height:10px;margin-top:6px;border-radius:9px;background:var(--surface-2);overflow:hidden}.axs-bar i{display:block;height:100%;background:var(--accent)}
.axs-wait{position:absolute;inset:0;margin:auto;color:#fff;filter:drop-shadow(0 0 4px #000)}.axs-stage>.axs-wait{width:44px;height:44px}
.axs .ed-foot{margin-top:10px}
.axs-eyes{position:absolute;inset:10px;pointer-events:none;z-index:3}.axs-eyes i{position:absolute;width:15%;aspect-ratio:1;margin:-7.5% 0 0 -7.5%;border:2px dashed var(--accent);border-radius:50%}
.axs-rail{display:flex;gap:6px;overflow-x:auto;padding:4px 0 8px;margin-top:8px;scroll-snap-type:x proximity}
.axs-rail span{flex:none;align-self:center;font-size:calc(13px*var(--fs));color:var(--sub);padding-inline:4px}
.axs-rail .m-btn{flex:none;min-height:44px;scroll-snap-align:start}
@media(max-height:680px){.axs .modal-card{padding-top:12px}.axs-top{top:-12px;padding-bottom:4px}.axs-stage{width:min(48vw,21vh,156px);width:min(48vw,21dvh,156px);padding:6px}.axs-row{margin-top:6px}.axs .seg{margin-top:6px}.axs-set{min-height:0;padding-bottom:6px}.axs-set input:not([type=range]){margin:6px 0 0;padding:10px 12px}.axs-set .field-hint{margin:6px 2px 0;line-height:1.35}.axs-rail{margin-top:6px;padding:2px 0 6px}.axs .ed-foot{margin-top:6px}}
</style><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="axsT">
<div class="modal-hdr"><h3 id="axsT">ملصق جديد</h3><button type="button" class="m-icon-btn x-btn" data-do="close" aria-label="إغلاق">${ic('close')}</button></div>
<div data-in="pick"><p class="dlg-body"></p>
${btn('pick','اختر صورة','lg full')}${btn('paste','الصق صورة نسختها','tonal lg full')}
<p class="field-hint">بعد اختيار الصورة، تستطيع أن تزيل خلفيتها بضغطة.</p>
<p class="field-hint">استخدم صورًا تملكها أو صنعتها، ولا تضع صور أشخاص دون إذنهم.</p></div>
<div data-in="edit"><div class="axs-top"><div class="axs-stage"><canvas width="${SIDE}" height="${SIDE}" role="img" aria-label="ملصق"></canvas><img alt=""><div class="btn-spin axs-wait" hidden></div><div class="axs-eyes" hidden><i style="left:37%;top:42%"></i><i style="left:63%;top:42%"></i></div></div></div>
<p class="field-hint" data-in="moves" style="text-align:center">صورة متحركة، وتبقى كما هي.</p>
<div data-in="still"><div class="axs-row"><label for="axsZoom" id="axsSize"></label><input type="range" id="axsZoom" min=".3" max="4" step=".01"><button type="button" class="m-btn sm ghost" id="axsTurn" data-do="turn:"></button></div>
<div class="seg">${[['shape','الشكل'],['edge','الحد'],['words','الكلام'],['move','الحركة']].map(x=>`<button type="button" data-do="tab:${x[0]}">${x[1]}</button>`).join('')}</div>
<div class="axs-set"><div data-in="shape"><div data-in="whole"><div class="axs-cut">${btn('cut:',CUT+'<span>أزل الخلفية</span>','tonal lg')}</div><p class="field-hint"><span data-in="add">نضيف لك «محرر الصور» المجاني ليزيلها.</span> <span data-in="weigh">تنزيل ٢٫٢ م.ب مرة واحدة. صورتك لا تخرج من هاتفك.</span></p></div>
<div class="axs-load" data-in="load"><div><span>تنزيل أداة القص:</span> <b></b><div class="axs-bar"><i></i></div></div>${btn('stop:','إلغاء','sm ghost')}</div>
<div class="axs-cut" data-in="cut">${btn('shape:cut',CUT+'<span>بدون خلفية</span>','tonal')}${btn('hand:',ic('edit','svg-ic-sm')+'<span>عدّل القص</span>','tonal','mend')}</div>${row([['shape:none','كما هي'],['shape:round','مربع ناعم'],['shape:circle','دائرة']])}</div>
<div data-in="edge"><div class="axs-row axs-inks">${btn('ring:','بلا حد','sm ghost')}${inks('ring',RIMS)}</div></div>
<div data-in="words"><input id="axsWords" maxlength="30" dir="auto" placeholder="مثال: صباح الخير" aria-label="كلام على الملصق" autocomplete="off"><div class="axs-row axs-inks">${inks('ink',[['#fff','أبيض'],['#111','أسود'],['#ffd400','أصفر']])}${btn('place:.02','أعلى','sm ghost')}${btn('place:.98','أسفل','sm ghost')}</div><p class="field-hint">اسحب الكلام بإصبعك إلى أي مكان، وبإصبعين تكبّره وتميله.</p></div>
<div data-in="move"><div class="axs-rail">${btn('move:','بلا حركة','sm ghost')}${MOVES.map(g=>'<span>'+g[0]+'</span>'+g[1].map(x=>btn('move:'+x[0],x[1],'sm ghost')).join('')).join('')}</div>
<div class="axs-row">${btn('dice:','🎲 فاجئني','sm tonal')}${btn('sound:',`<i data-snd>${SND_OFF}</i><span>الصوت</span>`,'sm ghost')}</div><p class="field-hint" data-in="eyes">ضع العينين في الدائرتين: اسحب الصورة بإصبعك.</p></div></div></div>
<div class="ed-foot"><div class="btn-pair">${btn('send','احفظ وأرسل','lg')}${btn('keep','احفظ فقط','tonal lg')}</div></div></div>
<input type="file" accept="image/*" hidden></div>`;

function build(ctx){
  const s=ctx.state,box=s.box=document.createElement('div'),file=()=>box.querySelector('[type=file]'),cv=()=>box.querySelector('canvas');
  box.id=BOX;box.className='modal-backdrop axs';box.innerHTML=HTML();document.body.append(box);
  modalHooks[BOX]=()=>{const st=s.st;s.st=null;leave(st);stkStop(cv())};
  ctx.onEnd(()=>{hideModal(BOX);box.remove();delete modalHooks[BOX]});
  if(!(navigator.clipboard&&navigator.clipboard.read))box.querySelector('[data-do=paste]').hidden=true;
  file().onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)take(f,ctx)};
  box.addEventListener('paste',e=>{const f=[...e.clipboardData.files].find(f=>/^image\//.test(f.type));if(f){e.preventDefault();take(f,ctx)}});
  box.addEventListener('input',e=>{const st=s.st;if(!st)return;if(e.target.id==='axsZoom'){st[slider(st)[0]]=+e.target.value;if(st.tab==='edge')marks(ctx)}else if(e.target.id==='axsWords')st.words=e.target.value.trim();else return;later()});
  box.addEventListener('click',e=>{
    const b=e.target.closest('[data-do]'),st=s.st;if(e.target===box){hideModal(BOX);return}if(!b)return;
    const [what,v]=b.dataset.do.split(':');
    if(what==='close')hideModal(BOX);else if(what==='pick')file().click();else if(what==='paste')paste(ctx);
    else if(!st)return;
    else if(what==='send'||what==='keep')finish(ctx,what==='send');
    else if(what==='cut'||what==='hand')cutOut(ctx,what==='hand');else if(what==='stop'){if(st.wait)st.wait.abort()}
    else{
      if(what==='turn'){if(st.tab==='words')st.lean=st.lean?st.lean<0?.21:0:-.21;else st.turn++}     // the photo by a quarter, the words a little to each side
      else if(what==='ring'){if(v){st.ring=v;st.rim=st.rim||st.was}else if(st.rim){st.was=st.rim;st.rim=0}}
      else if(what==='shape'){if((v==='cut')!==(st.shape==='cut')){st.zoom=1;st.x=st.y=0}st.shape=v}else if(what==='place')st.at=[.5,+v];
      else if(what==='sound')ctx.set({sound:!ctx.get({sound:false}).sound});
      else if(what==='dice'){const all=MOVES.flatMap(g=>g[1].map(x=>x[0])).filter(m=>m!==st.move);st.move=all[Math.floor(Math.random()*all.length)];b.closest('[data-in]').querySelector('[data-do="move:'+st.move+'"]').scrollIntoView({block:'nearest',inline:'center'})}
      else st[what]=v;
      if(what==='move'||what==='dice'||what==='sound')boop(ctx,st.move);
      show(ctx);
    }
  });
  // One finger moves what is under it, the words or the photo, and two make it larger. While words are being written, they are what moves.
  const at=new Map(),stage=box.querySelector('.axs-stage'),part=v=>Math.max(-.6,Math.min(.6,v));let words=false,pull=null,wide=0,way=0,due=0;
  const later=()=>{if(!due)due=requestAnimationFrame(()=>{due=0;if(s.st&&s.st.pic)draw(cv(),s.st,s.st.tab==='words')})};
  const onWords=e=>{
    const st=s.st,r=stage.getBoundingClientRect(),k=r.width-20,x=(e.clientX-r.left-10)/k-st.at[0],y=(e.clientY-r.top-10)/k-st.at[1],c=Math.cos(st.lean),n=Math.sin(st.lean),near=12/k;
    return Math.abs(x*c+y*n)<st.on[0]+near&&Math.abs(y*c-x*n)<st.on[1]+near;
  };
  cv().addEventListener('pointerdown',e=>{
    const st=s.st;if(!st)return;cv().setPointerCapture(e.pointerId);
    if(!at.size)words=!!st.on&&(st.tab==='words'||onWords(e));
    pull=words?[...st.at]:[st.x,st.y];     // where the finger has pulled it. It may stop earlier: at an edge, or in the middle
    at.set(e.pointerId,[e.clientX,e.clientY]);wide=0;
  });
  cv().addEventListener('pointermove',e=>{
    const was=at.get(e.pointerId),st=s.st;if(!was||!st)return;
    at.set(e.pointerId,[e.clientX,e.clientY]);const [a,b]=[...at.values()],k=stage.clientWidth-20;
    if(b){
      const d=Math.hypot(a[0]-b[0],a[1]-b[1]),to=Math.atan2(b[1]-a[1],b[0]-a[0]);
      if(wide&&words){st.size=Math.max(.4,Math.min(2.5,st.size*d/wide));st.lean=Math.atan2(Math.sin(st.lean+to-way),Math.cos(st.lean+to-way))}
      else if(wide)st.zoom=Math.max(.3,Math.min(4,st.zoom*d/wide));
      wide=d;way=to;pull=words?[...st.at]:[st.x,st.y];slide(s);
    }else{
      const x=(e.clientX-was[0])/k,y=(e.clientY-was[1])/k;
      pull=[pull[0]+x,pull[1]+y];
      if(words)st.at=[Math.abs(pull[0]-.5)<.04?.5:pull[0],pull[1]];else{st.x=part(pull[0]);st.y=part(pull[1])}
    }
    later();
  });
  cv().addEventListener('touchmove',e=>e.preventDefault(),{passive:false});     // or Chrome takes a quick pull for a scroll, and the next tap only stops it
  ['pointerup','pointercancel'].forEach(t=>cv().addEventListener(t,e=>{at.delete(e.pointerId);wide=0;if(s.st)pull=words?[...s.st.at]:[s.st.x,s.st.y];if(words&&s.st&&Math.abs(s.st.lean)<.09){s.st.lean=0;later()}}));
  return box;
}
// What the slider is for, from where to where: the words while they are being written, the edge in its place, and otherwise the photo
const slider=st=>st.tab==='words'?['size',.4,2.5,.01]:st.tab==='edge'?['rim',0,100,1]:['zoom',filled(st)?1:.3,4,.01];
function slide(s){const z=s.box.querySelector('#axsZoom'),[k,min,max,step]=slider(s.st);z.min=min;z.max=max;z.step=step;z.value=s.st[k]}
// The buttons that are pressed now
function marks(ctx){
  const {box,st}=ctx.state,sound=!!ctx.get({sound:false}).sound;
  box.querySelectorAll('[data-do]').forEach(b=>{const [k,v]=b.dataset.do.split(':');if(v!==undefined&&!/^(turn|place|dice|cut|hand|stop)$/.test(k))b.setAttribute('aria-pressed',k==='ring'?(v?st.rim>0&&st.ring===v:!st.rim):k==='sound'?sound:st[k]===v)});
}
// What the window shows now
function show(ctx){
  const {box,st,give}=ctx.state,cv=box.querySelector('canvas'),part=k=>box.querySelector(k),shown={pick:!st,edit:!!st,moves:!!st&&!!st.file,still:!!st&&!st.file,...(st&&{whole:!st.cut&&!st.load&&!st.bare,load:!!st.load,cut:!!st.cut,mend:st.shape==='cut',...st.need})};
  box.querySelectorAll('[data-in]').forEach(x=>{const k=x.dataset.in;x.hidden=k in shown?!shown[k]:!st||st.tab!==k});
  part('.dlg-body').textContent=give?'اختر صورة من هاتفك.':'اختر صورة من هاتفك. وإن كانت متحركة (GIF أو WebP) بقيت حركتها.';
  stkStop(cv);if(!st)return;
  cv.hidden=!!st.file;part('.axs-stage img').hidden=!st.file;
  part('[data-do=send]').hidden=!st.chat&&!give;part('[data-do=send]').textContent=give?'احفظه وضعه على السبورة':'احفظ وأرسل';
  part('[data-do=keep]').hidden=part('[data-do="tab:move"]').hidden=!!give;part('[data-in=moves]').textContent=give?'صورة متحركة، وتبقى ثابتة على السبورة.':'صورة متحركة، وتبقى كما هي.';
  marks(ctx);['send','keep','cut:','hand:'].forEach(k=>{box.querySelector(`[data-do="${k}"]`).disabled=!!st.wait});box.querySelector('.axs-wait').hidden=!st.wait||st.load;
  const sndIc=box.querySelector('[data-snd]');if(sndIc)sndIc.innerHTML=ctx.get({sound:false}).sound?SND_ON:SND_OFF;
  const eyes=!st.file&&st.tab==='move'&&FACE.includes(st.move);box.querySelector('.axs-eyes').hidden=!eyes;box.querySelector('[data-in=eyes]').hidden=!eyes;
  if(st.file)return;
  const w=st.tab==='words',turn=box.querySelector('#axsTurn');box.querySelector('#axsSize').textContent=w?'حجم الكلام':st.tab==='edge'?'سماكة الحد':'التكبير';turn.textContent=w?'إمالة':'تدوير';turn.hidden=st.tab==='edge';slide(ctx.state);
  draw(cv,st,w);if(!w)stkMove(cv,st.move,Infinity);     // it stands still while words are being placed. It stops when the window closes (modalHooks)
}
// give: it is for the board of a call, and goes there
function make(ctx,give){const s=ctx.state;hideEmoji();if(!s.box)build(ctx);s.give=give;s.st=null;show(ctx);rise(s)}
const rise=s=>{s.box.classList.toggle('top',wbIsActive());showModal(BOX)};     // over the call too
async function take(blob,ctx){
  const s=ctx.state;if(!s.box)build(ctx);
  if(blob.size>MOST.photo){toast('الصورة كبيرة. اختر صورة أصغر من ٢٥ ميجابايت.','err');return}
  const url=URL.createObjectURL(blob),st={url,tab:'shape',shape:'round',ring:RIMS[0][0],rim:RIM,was:RIM,turn:0,zoom:1,x:0,y:0,words:'',at:[.5,.98],size:1,lean:0,ink:'#fff',move:'',chat:activeChat,spare:[],font:getComputedStyle(document.body).fontFamily};
  try{
    const info=look(new Uint8Array(await blob.arrayBuffer())),img=new Image();
    await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url});
    if(info.moves&&(info.fits||!await uiConfirm('الصورة المتحركة كبيرة','الحد ٥٠٠ ك.ب و١٠ ثوانٍ و١٠٢٤ بكسل. هل تريد أن تصنع منها ملصقًا ثابتًا؟','نعم، ثابت',false,'sparkle'))){
      if(!info.fits){URL.revokeObjectURL(url);return}
      st.file=new Blob([blob],{type:info.type});s.box.querySelector('.axs-stage img').src=url;
    }else{const t=trim(img);st.pic=t.pic;st.img=img;if(t.clear)st.shape='none';if(!(st.bare=t.bare))st.need=await needs()}
  }catch(e){URL.revokeObjectURL(url);console.warn('sticker',e);toast('لا نستطيع فتح هذه الصورة. جرّب صورة أخرى.','err');return}
  leave(s.st);
  s.st=st;s.box.querySelector('#axsWords').value='';
  show(ctx);rise(s);
}
async function paste(ctx){
  try{for(const x of await navigator.clipboard.read()){const t=x.types.find(t=>/^image\//.test(t));if(t){await take(await x.getType(t),ctx);return}}}catch(e){console.warn('sticker',e)}
  toast('لم نجد صورة منسوخة. انسخ الصورة أولًا، ثم اضغط «الصق» واسمح بذلك.','err');
}
const full=()=>uiAlert('امتلأت ملصقاتي','تتسع لـ١٢٠ ملصقًا. احذف بعضها من «تعديل» ثم حاول مرة أخرى.','sparkle');
const said={new:'حُفظ في ملصقاتي ✓',old:'هذا الملصق في ملصقاتك ✓'};
async function finish(ctx,send){
  const {st,give}=ctx.state;if(st.busy||st.wait)return;st.busy=true;
  try{
    const pic=st.file||await still(st),move=st.file?'':st.move,how=await keep(pic,move).catch(e=>{console.error('sticker',e)});
    if(ctx.state.st!==st)return;     // closed meanwhile
    if(how==='full'&&!send){full();return}
    const out=give&&st.file?await stand(pic):pic;
    hideModal(BOX);const went=send&&(give?give(out):(ctx.send(pic,move,st.chat),true));     // the board may be closed by now
    if(how==='full')full();else if(!how)toast('تعذّر حفظ الملصق في هذا الهاتف','err');else if(!went)toast(said[how],'ok');
  }finally{st.busy=false}
}

/* ---------- the panel, in the place of the faces ---------- */
const CSS=':host{display:block;font-family:var(--font)}:host([hidden]){display:none}button{border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}'
  +'button:focus-visible{outline:2px solid var(--accent)}svg{width:18px;height:18px;fill:currentColor;display:block}'
  +'.a{display:flex;gap:6px;margin:6px 0}.a button{display:flex;align-items:center;gap:6px;min-height:36px;padding:7px 14px;border-radius:999px;font:600 calc(14px*var(--fs))/1.4 var(--font);color:var(--sub)}.a .n{background:var(--accent-soft);color:var(--accent)}'
  +'.g{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.g button{position:relative;border-radius:16px;padding:4px;aspect-ratio:1;transition:transform .12s}.g button:hover{background:var(--surface-2)}.g button:active{transform:scale(.9)}'
  +'.g img,.g canvas{width:100%;height:100%;object-fit:contain;display:block}.g span{position:absolute;top:0;inset-inline-end:0;padding:4px;border-radius:50%;background:var(--err);color:var(--err-ink)}.g svg{width:14px;height:14px}'
  +'p{margin:14px 6px;text-align:center;line-height:1.6;color:var(--sub);font-size:calc(14px*var(--fs))}';
async function panel(parent,ctx){
  const s=ctx.state;s.edit=false;
  if(!s.root||!s.root.host.isConnected){s.root=ctx.mount(parent,CSS);s.root.append(s.body=document.createElement('div'))}
  await fill(ctx);
}
async function fill(ctx){
  const s=ctx.state,t=ctx.t,list=await all().catch(e=>{console.error('sticker',e);return []}),body=document.createElement('div'),urls=s.urls=s.urls||new Map();
  if(!list.length)s.edit=false;
  body.innerHTML=`<div class="a"><button type="button" class="n">${ic('plus')}${t('ملصق جديد')}</button>${list.length?`<button type="button" class="e">${ic(s.edit?'check':'edit')}${t(s.edit?'تم':'تعديل')}</button>`:''}</div>`
    +(list.length?'<div class="g"></div>':`<p>${t('لا ملصقات بعد. اضغط «ملصق جديد» لتصنع ملصقًا من صورك.')}</p><p>${t('تبقى ملصقاتك على هذا الهاتف وحده.')}</p>`);
  body.querySelector('.n').onclick=()=>make(ctx);
  if(list.length)body.querySelector('.e').onclick=()=>{s.edit=!s.edit;fill(ctx)};
  if(s.see)s.see.disconnect();
  const see=s.see=new IntersectionObserver(l=>l.forEach(async x=>{     // each one is opened when it comes into sight
    if(!x.isIntersecting)return;see.unobserve(x.target);const one=x.target.one;
    try{if(!urls.has(one.id))urls.set(one.id,URL.createObjectURL(await picture(one)));const img=x.target.querySelector('img');img.src=urls.get(one.id)}     // still: only the one pressed moves
    catch(e){console.error('sticker',e)}
  }));
  list.forEach(one=>{
    const b=document.createElement('button');b.type='button';b.one=one;b.setAttribute('aria-label',t(s.edit?'حذف الملصق':'إرسال الملصق'));
    b.innerHTML='<img alt="">'+(s.edit?`<span>${ic('close')}</span>`:'');
    if(!s.edit&&one.move)b.onpointerdown=()=>{const img=b.querySelector('img');if(img.src)stkMove(img,one.move,1)};
    b.onclick=async()=>{
      if(!s.edit){
        const to=activeChat;if(s.busy)return;s.busy=true;     // one tap, one sticker
        try{boop(ctx,one.move);ctx.send(await picture(one),one.move,to)}catch(e){console.error('sticker',e);toast('تعذّر فتح الملصق','err')}finally{s.busy=false}
        return;
      }
      const back=await drop(one.id);await fill(ctx);
      toast('حُذف الملصق','',{icon:'trash',action:'تراجع',onAction:()=>back().then(()=>fill(ctx)).catch(e=>console.error('sticker',e))});
    };
    body.querySelector('.g').append(b);see.observe(b);
  });
  s.body.replaceWith(body);s.body=body;
}

/* ---------- from a message ---------- */
async function add(pic,move){
  if(!/^image\/(webp|png|gif)$/.test(pic.type)||pic.size>MOST.bytes){toast('لا يمكن حفظ هذا الملف ملصقًا','err');return}
  const how=await keep(pic,move).catch(e=>{console.error('sticker',e)});
  if(how==='full')full();else if(how)toast(said[how],'ok');else toast('تعذّر حفظ الملصق في هذا الهاتف','err');
}
async function fromMessage(slot,row,ctx){
  const mark=STK.exec(row.text||''),move=mark&&mark[1]||'';let pic;
  try{pic=await picOf(row)}catch(e){toast('تعذّر فتح الصورة. تأكد من الإنترنت وحاول مرة أخرى.','err');return}
  if(!mark){ctx.state.give=null;await take(pic,ctx);return}
  if(slot!=='tap'){await add(pic,move);return}
  // a tap: large, and with the button that keeps it
  const mine=await has(pic,move).catch(()=>false),url=URL.createObjectURL(pic);
  const answer=uiDialog({title:'ملصق',icon:'sparkle',okText:mine?'تمام':'أضف إلى ملصقاتي',cancelText:mine?false:'إغلاق',
    html:`<span class="stk-open" style="display:block;margin:auto;width:min(60vw,240px);height:min(60vw,240px)"><img src="${url}" alt="" style="display:block;width:100%;height:100%;object-fit:contain"></span>${mine?'<p style="margin:10px 0 0;text-align:center">هذا الملصق في ملصقاتك</p>':''}`});
  // it moves for a round when it opens, and again with each tap. It stops when the window closes
  const img=$('dlgBody').querySelector('.stk-open img');
  if(img&&STK_MOVES[move]){const go=()=>{stkMove(img,move,Math.ceil(5000/((STK_MOVES[move]||{}).ms||2500)));boop(ctx,move)};if(img.complete)go();else img.onload=go;img.onclick=go}
  const yes=await answer;if(img)stkStop(img);setTimeout(()=>URL.revokeObjectURL(url),1000);
  if(yes&&!mine)await add(pic,move);
}

export default {
  // stickers: the list of mine, for a place that shows them. With a function, the window that makes one, and what is made goes to it
  open(slot,what,ctx){
    if(slot==='stickers')return what?make(ctx,what):all().then(l=>l.map(x=>({id:x.id,pic:()=>picture(x),still:async()=>stand(await picture(x))})));
    return slot==='emoji'?panel(what,ctx):fromMessage(slot,what,ctx);
  },
  async deactivate(ctx){
    const s=ctx.state;if(s.see)s.see.disconnect();if(s.urls)s.urls.forEach(u=>URL.revokeObjectURL(u));
    if(ac){ac.close().catch(()=>{});ac=null}
    const b=base;base=null;if(b)(await b).d.close();
  }
};
