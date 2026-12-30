/* «محرر الصور»: a photo goes in, a photo or a sticker comes out. First six results to choose from, then the tools, for who wants more. All of it happens on
   the phone, and sending belongs to the app, or to the board of a call. looks.js: filters, frames, words. draw.js: puts the picture together. work.js: the
   arithmetic. cut.js: the cut-out. ui.js: how it looks. */
import {LOOKS,FRAMES,INKS,SETS,BOARD,MORE,wishes} from './looks.js';
import {canvas,pen,alpha,picture,shrink,room,WHOLE,frameOf,turned,flipped,size,take,fits,zoom} from './draw.js';
import {asker,cut,here,bring,next,WEAK,byHand} from './cut.js';
import {win,button,icon,press} from './ui.js';

const BLANK={geo:WHOLE,better:false,fine:[0,0,0,0],look:'',much:1,frame:'',cut:null,rim:47,shade:false,glow:false,back:null,put:{x:0,y:0,size:1,lean:0},on:[]};
const TOOLS=[['better','sparkle','حسّنها'],['look','look','فلاتر'],['crop','crop','قص'],['words','words','كلام'],['stk','emoji','ملصق'],['frame','frame','إطار'],['back','cut','خلفية']];
const FINE=['سطوع','تباين','تشبع','دفء'],WEIGHT='٢٫٢ م.ب، مرة واحدة',SPOILT='تعذّر تجهيز الصورة. جرّب صورة أخرى.',CLOSED='لا نستطيع فتح هذه الصورة. جرّب صورة أخرى.';
// what: the name of what it does, and which one. show: when it is there (SHOW)
const chip=(what,words,show,cls)=>`<button type="button" class="m-btn sm ghost ${cls||''}" data-do="${what}" ${show?`data-in="${show}"`:''}>${words}</button>`;
const slide=(id,name,min,max)=>`<div class="axp-l" data-in="${id}"><label for="axp-${id}">${name}</label><input type="range" id="axp-${id}" min="${min}" max="${max}"><output dir="ltr"></output></div>`;
const item=(what,name,pic)=>`<button type="button" class="axp-m" data-do="${what}">${pic||'<canvas width="150" height="150"></canvas>'}${name}</button>`;
const face=(what,pic,name)=>item(what,name,`<span>${icon(pic)}</span>`),rail=(l,show)=>`<div class="axp-r" ${show?`data-in="${show}"`:''}>${l.join('')}</div>`;
const PANELS={
  better:()=>rail([chip('better',icon('sparkle','svg-ic-sm')+'تلقائي','','axp-auto'),...FINE.map((n,i)=>chip('fine:'+i,n))])+slide('part','',-100,100),
  look:()=>slide('much','الشدة',0,100)+rail([{id:'',name:'الأصل'},...LOOKS].map(l=>item('look:'+l.id,l.name))),
  crop:()=>rail([button('turn','turn','تدوير'),button('flip','flip','اقلبها'),...[['','حر'],['1','مربعة'],['0.8','٤:٥'],['0.5625','٩:١٦']].map(r=>chip('ratio:'+r[0],r[1]))])+slide('lean','الميل',-20,20),
  words:()=>`<div class="axp-l"><input type="text" id="axpWords" maxlength="80" dir="auto" autocomplete="off" placeholder="اكتب على الصورة" aria-label="كلام على الصورة"><button type="button" class="m-btn sm" data-do="typed" hidden>تم</button></div>`
    +rail([...[['edge','حدّ'],['soft','ظل'],['plate','بطاقة']].map(s=>chip('style:'+s[0],s[1])),...INKS.map(c=>`<button type="button" class="axp-i" data-do="ink:${c[0]}" style="--c:${c[0]}" aria-label="${c[1]}"></button>`)],'held')+rail([],'wishes'),
  stk:()=>`<div class="seg">${[['faces','وجوه'],['majlis','المجلس'],['mine','ملصقاتي']].map(k=>`<button type="button" data-do="kind:${k[0]}">${k[1]}</button>`).join('')}</div>`+rail([],'stk'),
  frame:()=>rail([{id:'',name:'بلا إطار'},...FRAMES].map(f=>item('frame:'+f.id,f.name))),
  back:()=>`<div class="axp-x" data-in="ask"><button type="button" class="m-btn tonal lg" data-do="cut">${icon('cut','svg-ic-sm')}<span>أزل الخلفية</span></button><p class="field-hint" data-in="weight">تنزيل ٢٫٢ م.ب مرة واحدة. صورتك لا تخرج من هاتفك.</p></div>
<div class="axp-x" data-in="load"><p class="field-hint"><span>تنزيل أداة القص:</span> <b></b></p><div class="axp-bar"><i></i></div></div>`
    +rail([face('back:whole','image','الأصل'),face('back:','cut','بلا خلفية'),face('back:photo','plus','صورة'),...WALL_SCENES.map(c=>item('back:'+c.id,c.name,`<img src="${esc(wallSceneUrl(c.id))}" alt="">`)),...INKS.map(c=>item('back:'+c[0],c[1],`<span style="background:${c[0]}"></span>`))],'backs')
    +slide('rim','سماكة الحد',0,100)+rail([chip('hand','عدّل القص','cut'),chip('hand','حدّدها بيدك','uncut'),chip('edge','الحد','cut'),chip('shade','ظل','cut'),chip('glow','توهّج','cut'),chip('stop','إلغاء','load')])
};
const send=(cls,words)=>`<button type="button" class="m-btn lg ${cls}" data-do="send">${icon('send','svg-ic-sm flip-x')}<span>${words}</span></button>`,close=button('close','close','إغلاق');

const work=()=>asker(new URL('./work.js',import.meta.url).href),hands=ctx=>ctx.state.hand=ctx.state.hand||byHand(ctx);
function editor(ctx){
  const pics={};let s=null,names=0;     // s: the photo that is open. pics: other pictures on it, by a number
  const six=win(ctx,'axpSix',`<div class="axp-h">${close}<h3 id="axpSixT"></h3><button type="button" class="m-btn tonal sm" data-do="more" data-in="six">${icon('replay','svg-ic-sm')}<span>غيرها</span></button></div>
<div class="axp-e" data-in="none"><button type="button" class="m-btn lg" data-do="file">${icon('image','svg-ic-sm')}<span>اختر صورة</span></button></div>
<div class="axp-g" data-in="six">${[0,1,2,3,4,5].map(i=>`<button type="button" class="axp-t" data-do="tile:${i}"></button>`).join('')}</div>
<div class="axp-go" data-in="six">${send('','أرسلها')}<button type="button" class="m-btn tonal lg" data-do="edit">${icon('tune','svg-ic-sm')}<span>عدّل</span></button></div><input type="file" accept="image/*" hidden>`,()=>closed(),{
    close:()=>six.hide(),file:()=>file.click(),more(){s.set++;lay()},edit(){const p=s.tiles[s.pick];if(made(s.pick))edit(p)},send(v,b){const p=s.tiles[s.pick];if(made(s.pick))finish(p.e,b)},
    // a tap chooses, and one more opens it. The place of a sticker that cannot be made yet brings what it needs
    async tile(i,b){
      const p=s.tiles&&s.tiles[i];if(!p||!p.get&&!made(i))return;if(!p.get){i==s.pick?edit(p):choose(i);return}
      const me=s,t=b.querySelector('small'),ok=await fetchIt(v=>{t.textContent=percent(v)});if(s!==me)return;t.textContent=WEIGHT;if(ok){lay();choose(i)}
    }});
  const ed=win(ctx,'axpEdit',`<div class="axp-h">${close}<h3 id="axpEditT">عدّل الصورة</h3>${button('undo','undo','تراجع')}${button('redo','undo','أعد ما تراجعت عنه','axp-re')}</div>
<div class="axp-s"><div class="axp-f"><canvas role="img" aria-label="صورة"></canvas><div class="axp-k" hidden><b></b><b></b><b></b><b></b></div></div><button type="button" class="axp-q" data-do="drop" aria-label="احذف">${icon('close','svg-ic-sm')}</button><button type="button" class="axp-q" data-grab aria-label="اسحبه لتكبّره وتميله">${icon('grab','svg-ic-sm')}</button><div class="btn-spin axp-wait" hidden></div>${send('axp-send','أرسل')}</div>
<div class="axp-o">${TOOLS.map(k=>`<div data-panel="${k[0]}">${PANELS[k[0]]()}</div>`).join('')}</div>
<div class="axp-b">${TOOLS.map(k=>`<button type="button" data-do="tool:${k[0]}"><span>${icon(k[1])}</span>${k[2]}</button>`).join('')}</div>`,()=>left(),{
    close:()=>ed.hide(),send:(v,b)=>finish(s.e,b),undo:()=>step(s.past,s.next),redo:()=>step(s.next,s.past),tool(v){typed.blur();tool(v)},better:()=>set({better:!s.e.better}),fine(v){s.part=+v;sync()},look(v){set({look:v,much:1});if(v&&!ctx.get({}).seen){ctx.set({seen:1});toast('اضغط مطوّلًا على الصورة لترى الأصل','',{ms:4500})}},frame(v){set({frame:v});stay();redo()},
    turn(){s.ratio='';set({geo:turned(s.e.geo)})},flip:()=>set({geo:flipped(s.e.geo)}),typed:()=>typed.blur(),drop(){drop();redo()},style(v){thing({look:v});stay();redo()},ink(v){thing({ink:v});redo()},say(v,b){put(write(b.textContent))},kind(v){s.kind=v;s.held=-1;redo();faces()},
    ratio(v){s.ratio=v;if(v){const [W,H]=frameOf(s.e.geo,s.photo),r=v*H/W,a=Math.min(1,r),h=Math.min(1,1/r);change({geo:{...s.e.geo,box:[(1-a)/2,(1-h)/2,a,h]}});fit()}sync()},
    cut(){const c=s.cut;if(c&&JSON.stringify(c.geo)===JSON.stringify(s.e.geo))set({cut:c});else if(WEAK)handIt();else cutIt()},hand:()=>handIt(),back:v=>back(v),shade:()=>set({shade:!s.e.shade}),glow:()=>set({glow:!s.e.glow}),edge(){s.edge=!s.edge;sync()},stop(){if(s.stop)s.stop.abort()}});
  const ask=(m,give)=>s?s.work.ask(m,give):Promise.reject(new Error('ended')),hand=hands(ctx),file=six.q('[type=file]'),tiles=six.all('.axp-t'),stage=ed.q('.axp-s'),box=ed.q('.axp-f'),cv=box.querySelector('canvas'),k=ed.q('.axp-k'),typed=ed.q('#axpWords');
  const oops=(e,words)=>{console.error('photo',e);toast(words,'err')},percent=v=>arDigits(Math.round(v*100))+'٪',arabic=UI_LANG==='ar';

  /* ---------- the photo ---------- */
  // A picture that someone chose, not larger than what is sent
  async function open(f){
    if(f.size>25*1048576){toast('الصورة كبيرة. اختر صورة أصغر من ٢٥ ميجابايت.','err');return}
    const url=URL.createObjectURL(f);try{return shrink(await picture(url))}catch(e){console.warn('photo',e);toast(CLOSED,'err')}finally{URL.revokeObjectURL(url)}
  }
  async function begin(f){
    const me=s;view(true);tiles.forEach(b=>{b.className='axp-t';b.innerHTML='<div class="btn-spin"></div>'});
    const c=await open(f),ready=await here();if(s!==me)return;if(!c){six.hide();return}
    const x=pen(c),cut=/png|webp|gif/.test(f.type)?bare(c):null;x.globalCompositeOperation='destination-over';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    // a dark colour of the photo itself, for the edge of the words
    const p=pen(canvas(1,1),true);p.drawImage(c,0,0,1,1);const d=p.getImageData(0,0,1,1).data,m=78/Math.max(40,...d.slice(0,3));
    Object.assign(s,{photo:c,room:room(c,ask,pics),cut,ready:!!cut||ready,dark:'#'+[0,1,2].map(i=>Math.round(d[i]*m).toString(16).padStart(2,'0')).join('')});lay();
  }
  // A photo that comes without its background, from the gallery of the phone, is a cut-out already
  function bare(c){
    const [W,H]=size(WHOLE,c,640),x=pen(canvas(W,H),true);x.drawImage(c,0,0,W,H);const m=alpha(x,W,H),many=f=>m.reduce((a,v)=>a+f(v),0)/m.length;
    return many(v=>v<20)>.02&&many(v=>v>200)>.01?{m,all:m,W,H,geo:WHOLE,id:next()}:null;
  }
  const wish=n=>{const l=wishes(new Date(),arabic);return ctx.t(l[Math.min(n,l.length-1)])};
  const write=(words,more)=>({kind:'words',words,x:.5,y:.13,lean:0,ink:'#ffffff',dark:s.dark,look:'edge',auto:true,size:fits({words}),...more});

  /* ---------- six results ---------- */
  const view=on=>{
    const b=s.board;six.all('[data-in]').forEach(x=>{x.hidden=(x.dataset.in==='six')!==on});six.q('h3').textContent=!on?'محرر الصور':b?'أيّ واحدة تضع؟':'أيّ واحدة ترسل؟';
    six.q('[data-do=send] span').textContent=b?'ضعها على السبورة':'أرسلها';ed.q('.axp-send span').textContent=b?'ضعها':'أرسل';
  };
  const settings=p=>({...BLANK,better:!!p.better,look:p.look||'',frame:p.frame||'',cut:p.cut?s.cut:null,rim:p.rim||47,glow:!!p.glow,back:p.back?{scene:p.back}:null,on:p.wish===undefined?[]:[write(wish(p.wish),p.cut&&{y:.93})]});
  const choose=i=>{s.pick=i;press(tiles,b=>b===tiles[i])},made=i=>s.photo&&!tiles[i].querySelector('.btn-spin');
  function lay(){
    s.tiles=(s.board&&!s.set?BOARD:SETS[s.set%SETS.length]).map(p=>({...(!p.cut||s.ready&&!s.none?p:p.offer&&!WEAK&&!s.none?{get:true}:p.or)}));if(s.mine)s.tiles[0]={name:'تعديلك',e:s.mine};
    s.tiles.forEach((p,i)=>{
      const b=tiles[i];b.className='axp-t';b.setAttribute('aria-label',p.get?'أزل الخلفية':p.name||wish(p.wish));
      b.innerHTML=p.get?`<div class="axp-w">${icon('cut')}<span>أزل الخلفية</span><small>${WEIGHT}</small></div>`:`<div class="btn-spin"></div>${p.name?`<span class="axp-n">${p.name}</span>`:''}<i>${icon('check','svg-ic-sm')}</i>`;
    });
    choose(0);fill();
  }
  // Those that need the cut-out come last
  async function fill(){
    const me=s,turn=++s.turn,on=()=>s===me&&me.turn===turn,late=[];
    const one=async i=>{
      const p=me.tiles[i],e=p.e=p.e||settings(p),alone=e.cut&&!e.back,c=await(alone?me.room.sticker(e,320,'tile'):me.room.whole(e,420,'tile')),b=tiles[i],spin=b.querySelector('.btn-spin');
      if(on()&&spin){spin.replaceWith(c);b.className='axp-t'+(alone?' all stk':e.frame||e.on.length&&c.width>c.height*.9?' all':e.on.length?' top':'')}     // all: the whole of it, not only what fits
    };
    try{
      for(let i=0;i<6&&on();i++)if(me.tiles[i].cut&&!me.cut)late.push(i);else if(!me.tiles[i].get)await one(i);
      if(!late.length||!on())return;
      const c=await cut(me.photo,WHOLE).catch(e=>{console.error('photo',e)});if(c&&c.part>.004)me.cut=c;else me.none=true;if(!on())return;
      if(me.none){for(const i of late){const p=me.tiles[i]={...me.tiles[i].or};tiles[i].querySelector('.axp-n').textContent=p.name}}
      for(const i of late)if(on())await one(i);
    }catch(e){if(on())oops(e,SPOILT)}
  }
  // The engine comes once. tell: how much of it is here
  async function fetchIt(tell){
    const me=s;if(s.stop){s.stop.abort();return}const a=s.stop=new AbortController();tell(0);
    try{await bring(v=>{if(me.stop===a)tell(v)},a.signal);return s===me&&(s.ready=true)}catch(e){if(!a.signal.aborted)oops(e,'تعذّر التنزيل. تأكد من الإنترنت وحاول مرة أخرى.');a.abort()}finally{me.stop=null}
  }
  file.onchange=()=>{const f=file.files[0],o=s&&s.other;file.value='';if(!f||!s)return;s.other=null;(o||begin)(f)};
  file.addEventListener('cancel',()=>{if(s&&!s.photo)six.hide()});
  // By mistake, with something made: it can come back for a moment
  function closed(){
    const d=s;s=null;if(!d)return;if(d.stop)d.stop.abort();ed.hide();
    const over=()=>{d.work.end();if(d.photo)d.photo.width=0;(d.own||[]).forEach(u=>URL.revokeObjectURL(u));if(!s)for(const n in pics)delete pics[n];d.end(d.out||null)};if(d.out||!d.mine){over();return}
    const later=setTimeout(over,8000);toast(d.board?'أُغلق المحرر':'أُغلق المحرر قبل الإرسال','',{action:'تراجع',ms:7000,onAction(){if(s)return;clearTimeout(later);s=d;six.show();lay()}});
  }
  async function finish(e,b){
    const me=s;if(s.sending)return;s.sending=true;setBusy(b,true);
    try{me.out=await s.room.result(e);if(s===me)six.hide()}catch(x){if(s===me)oops(x,SPOILT)}finally{me.sending=false;setBusy(b,false)}
  }

  /* ---------- the tools ----------
     past, next: the settings before and after these, to go back to. held: which of the things on the photo. l: what is on the screen now (draw.js) */
  const now=()=>s.e.on[s.held]||{},crop=()=>s.tool==='crop',seen=()=>crop()?{...s.e,geo:{...s.e.geo,box:[0,0,1,1]},cut:null,back:null,frame:'',on:[]}:s.e;
  function edit(p){
    const {e}=p,said=p.wish!==undefined;
    Object.assign(s,{e,first:e,past:[],next:[],tool:said?'words':e.cut?'back':'look',held:said?0:-1,l:null,edge:false,part:0,ratio:'',kind:'faces'});typed.value='';cv.width=cv.height=1;ed.show();tool(s.tool);
    if(!s.small){s.small=true;small()}
  }
  // Back to the six. What was changed is one of them now
  function left(){if(!s||s.out)return;s.l=null;typed.blur();if(s.e!==s.first){s.mine=s.e;lay()}}
  // As large as there is room for
  function fit(){
    if(!s||!s.l)return;const {W,H}=s.l,z=Math.min(stage.clientWidth/W,stage.clientHeight/H),[x,y,a,b]=s.e.geo.box;box.style.width=W*z+'px';box.style.height=H*z+'px';
    k.style.cssText=`left:${x*100}%;top:${y*100}%;width:${a*100}%;height:${b*100}%`;draw();
  }
  function draw(){
    if(!s||!s.l)return;const {W,H}=s.l,o=now(),x=pen(cv),on=o.kind&&!crop(),z=box.clientWidth/W;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
    x.clearRect(0,0,W,H);s.room.paint(x,seen(),s.l,on?s.held:-1);
    // the two buttons of the thing that is held, at its corners, but never off the screen
    const h=on&&s.room.half(s.e,s.l,s.held),c=Math.cos(o.lean),n=Math.sin(o.lean),seenAt=(v,room)=>Math.max(20,Math.min(room-20,v))+'px';
    ed.all('.axp-q').forEach((b,i)=>{
      b.hidden=!h;if(!h)return;const m=i?1:-1,u=m*Math.max(h[0],30/z),v=m*Math.max(h[1],14/z);
      b.style.left=seenAt(box.offsetLeft+(o.x*W+u*c-v*n)*z,stage.clientWidth);b.style.top=seenAt(box.offsetTop+(o.y*H+u*n+v*c)*z,stage.clientHeight);
    });
  }
  // quick: a slider is moving, so a small one is enough for now. One at a time, and then the newest
  async function paint(quick){
    const me=s;s.want=quick?540:Math.max(540,Math.min(1080,Math.max(stage.clientWidth,stage.clientHeight)*(window.devicePixelRatio||1)));if(s.painting)return;s.painting=true;
    try{while(me.want){const e=seen(),most=me.want;me.want=0;const l=await me.room.layers(e,most,most>540?'sharp':'quick');if(s!==me||!ed.on())return;me.l=l;box.classList.toggle('clear',!!(e.cut&&!e.back));cv.style.transform='';fit()}}
    catch(e){if(s===me)oops(e,SPOILT)}finally{me.painting=false}
  }
  // more: the same step goes on, such as a slider that is still moving
  function change(part,more){if(!more){s.past.push(s.e);if(s.past.length>40)s.past.shift();s.next=[]}s.e={...s.e,...part}}
  const set=part=>{change(part);paint();sync()},redo=()=>{draw();sync()};
  const thing=(part,more)=>change({on:s.e.on.map((o,i)=>i===s.held?{...o,...part}:o)},more),put=(o,more)=>{change({on:[...s.e.on,o]},more);s.held=s.e.on.length-1;stay();redo()},drop=more=>{change({on:s.e.on.filter((o,i)=>i!==s.held)},more);s.held=-1};
  // Words stay on the photo and inside its frame, until someone puts them where he wants
  function stay(){
    if(!s.l||s.e.cut&&!s.e.back)return;const {W,H}=s.l,[a,,b]=(FRAMES.find(f=>f.id===s.e.frame)||{edge:[0,0,0]}).edge.map(v=>v*Math.min(W,H)/H+.015);
    change({on:s.e.on.map((o,i)=>{const h=s.room.half(s.e,s.l,i)[1]/H;return o.auto?{...o,y:Math.max(h+a,Math.min(1-h-b,o.y))}:o})},true);
  }
  const step=(a,b)=>{b.push(s.e);s.e=a.pop();s.held=-1;paint();sync()};
  // The sliders: what they say, and what they change
  const VALUES={part:[()=>s.e.fine[s.part],v=>({fine:s.e.fine.map((o,i)=>i===s.part?v:o)})],much:[()=>s.e.much*100,v=>({much:v/100})],lean:[()=>s.e.geo.lean,v=>({geo:{...s.e.geo,lean:v}})],rim:[()=>s.e.rim,v=>({rim:v})]};
  // The buttons that are pressed now, and what is there at all
  const PRESSED={tool:v=>s.tool===v,better:()=>s.e.better,fine:v=>s.part===+v,look:v=>s.e.look===v,ratio:v=>s.ratio===v,frame:v=>s.e.frame===v,edge:()=>s.edge,shade:()=>s.e.shade,glow:()=>s.e.glow,kind:v=>s.kind===v,style:v=>now().look===v,ink:v=>now().ink===v,
    back:v=>v==='whole'?!s.e.cut:!!s.e.cut&&(s.e.back?s.e.back.ink||s.e.back.scene||'photo':'')===v};
  const words=()=>now().kind==='words',SHOW={held:words,wishes:()=>!words(),ask:()=>!s.e.cut&&!s.stop,weight:()=>!s.ready&&!WEAK,load:()=>!!s.stop,cut:()=>!!s.e.cut,uncut:()=>!s.e.cut&&!s.stop&&!WEAK,backs:()=>!!s.e.cut&&!s.edge,rim:()=>!!s.e.cut&&s.edge};
  function sync(){
    const p=ed.q(`[data-panel=${s.tool}]`);ed.all('[data-panel]').forEach(x=>{x.hidden=x!==p});ed.q('[data-do=undo]').disabled=!s.past.length;ed.q('[data-do=redo]').disabled=!s.next.length;
    ed.all('[data-do]').forEach(b=>{const [n,v]=b.dataset.do.split(':');if(PRESSED[n])b.setAttribute('aria-pressed',PRESSED[n](v))});
    p.querySelectorAll('[data-in]').forEach(x=>{const f=SHOW[x.dataset.in];if(f)x.hidden=!f()});
    p.querySelectorAll('[type=range]').forEach(r=>{r.value=VALUES[r.id.slice(4)][0]();number(r)});
    ed.q('[data-in=part] label').textContent=FINE[s.part];ed.q('[data-in=much]').style.visibility=s.e.look?'':'hidden';
    if(document.activeElement!==typed)typed.value=words()?now().words:'';
    k.hidden=!crop();box.classList.toggle('trim',crop());
  }
  const number=r=>{r.nextElementSibling.textContent=arDigits(Math.round(r.value))};
  function tool(n){
    s.tool=n;if(n!=='words'&&n!=='stk')s.held=-1;
    if(n==='words')ed.q('[data-in=wishes]').innerHTML=[...new Set([...wishes(new Date(),arabic),...MORE])].slice(0,9).map(v=>chip('say',v)).join('');if(n==='stk')faces();
    sync();paint(true);paint();
  }
  // The small pictures in the options, from this photo
  async function small(){
    const me=s,{width:w,height:h}=s.photo,a=Math.min(w,h),geo={...WHOLE,box:[(1-a/w)/2,(1-a/h)*.3,a/w,a/h]};
    try{for(const b of ed.all('.axp-m canvas')){const [n,v]=b.parentNode.dataset.do.split(':'),c=await me.room.whole({...BLANK,geo,[n]:v},150,'small');if(s!==me)return;pen(b).drawImage(c,0,0,150,150)}}catch(e){if(s===me)console.error('photo',e)}
  }

  /* ---------- faces, the stickers of the majlis, and one's own ---------- */
  async function faces(){
    const me=s,kind=s.kind,r=ed.q('[data-in=stk]'),l=[],t=ctx.t,own=Addons.items('stickers')[0];ed.q('[data-do="kind:mine"]').hidden=!own;
    const one=(name,html,add)=>{const b=document.createElement('button');b.type='button';b.className='axp-y noi18n';b.setAttribute('aria-label',name);b.innerHTML=html;b.onclick=add;l.push(b)};
    const pic=(name,src)=>one(name,`<img src="${esc(src)}" alt="" loading="lazy">`,async()=>{try{pics[++names]=await picture(src);if(s===me)put({kind:'pic',pic:names,x:.5,y:.7,size:.36,lean:0})}catch(e){oops(e,'تعذّر فتح الملصق')}});
    try{
      if(kind==='faces')EMOJIS.forEach(f=>one(f,f,()=>put({kind:'face',words:f,x:.5,y:.7,size:.24,lean:0})));
      else if(kind==='mine')for(const u of s.own=s.own||await Promise.all((await Addons.open(own.addon,'stickers')).slice(0,40).map(async x=>URL.createObjectURL(await x.pic()))))pic(t('ملصق'),u);
      else{const up=new URL('../../',import.meta.url).href,m=(await Addons.catalog()).find(m=>m.id==='stickers'),p=await (await fetch(`${up}stickers/${m.version}/pack.json`)).json();p.list.forEach(x=>pic(t(x[1]),`${up}packs/${p.id}/${p.v}/${x[0]}.webp`))}
    }catch(e){console.warn('photo',e)}
    if(s!==me||s.kind!==kind)return;r.replaceChildren(...l);if(!l.length)r.innerHTML=`<p class="field-hint">${kind==='mine'?'لا ملصقات بعد.':'تعذّر فتح الملصقات. تأكد من الإنترنت وحاول مرة أخرى.'}</p>`;
  }

  /* ---------- the background ---------- */
  async function cutIt(){
    const me=s,g=s.e.geo;if(s.cutting||s.stop)return;
    if(!await here()){const p=ed.q('[data-in=load]'),coming=fetchIt(v=>{p.querySelector('b').textContent=percent(v);p.querySelector('i').style.width=v*100+'%'});sync();const ok=await coming;if(s!==me||!ed.on())return;sync();if(!ok)return}
    const wait=on=>{me.cutting=on;ed.q('.axp-wait').hidden=!on};wait(true);
    try{const c=await cut(s.photo,g);if(s!==me)return;if(c.part<.004)toast('لم نجد شيئًا واضحًا في الصورة. حدّده بيدك.');else{s.cut=c;set({cut:c})}}
    catch(e){if(s===me)oops(e,'لم يعمل القص على هذا الهاتف. جرّب الفرشاة.')}finally{wait(false)}
  }
  async function handIt(){
    const me=s,e=s.e;
    try{const l=await s.room.layers({...e,cut:null},900,'hand'),c=s===me&&await hand(ask,s.photo,e.geo,l.pic,e.cut);if(s===me&&c)if(c.m.some(v=>v>127)){s.cut=c;set({cut:c})}else set({cut:null,back:null})}catch(x){if(s===me)oops(x,SPOILT)}
  }
  function back(v){
    if(v!=='photo'){set(v==='whole'?{cut:null,back:null}:{back:!v?null:v[0]==='#'?{ink:v}:{scene:v}});return}
    const me=s;s.other=async f=>{const c=await open(f);if(c&&s===me){pics[++names]=c;set({back:{pic:names}})}};file.click();
  }

  /* ---------- sliders and words ---------- */
  ed.m.addEventListener('input',e=>{
    const r=e.target,n=r.id.slice(4);if(!s)return;
    if(r!==typed){
      change(VALUES[n][1](+r.value),s.sliding);s.sliding=true;number(r);
      if(n!=='lean'){paint(true);return}
      // turned as it is, and drawn anew when the finger lets go
      if(s.l){const a=s.l.lean,f=frameOf(s.e.geo,s.photo);cv.style.transform=`rotate(${r.value-a}deg) scale(${zoom(+r.value,f)/zoom(a,f)})`}
      return;
    }
    const w=typed.value.trim(),o=now();if(!w&&!words())return;
    if(!words())put(write(w),s.typing);else if(w){thing({words:w,...(o.auto?{size:fits({words:w})}:{})},s.typing);stay()}else drop(s.typing);
    s.typing=true;draw();
  });
  ed.m.addEventListener('change',e=>{if(s&&e.target!==typed){s.sliding=false;paint(true);paint();sync()}});
  const typing=on=>{ed.m.classList.toggle('typing',on);ed.q('[data-do=typed]').hidden=!on;if(s){s.typing=false;if(!on&&ed.on())sync()}};
  typed.addEventListener('focus',()=>typing(true));typed.addEventListener('blur',()=>typing(false));typed.addEventListener('keydown',e=>{if(e.key==='Enter')typed.blur()});

  /* ---------- the finger on the photo ----------
     One moves what is under it: words, a sticker, or the cut-out. Two make it larger and turn it. Held still on the photo: how it was before */
  const at=new Map(),turn=a=>{a=Math.atan2(Math.sin(a),Math.cos(a));return Math.abs(a)<.06?0:a},lim=(v,a,b)=>Math.max(a,Math.min(b,v));let g=null;
  const two=()=>{const [a,b]=[...at.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1,a:Math.atan2(b.y-a.y,b.x-a.x)}};
  stage.addEventListener('pointerdown',e=>{
    const grab=e.target.closest('[data-grab]');if(!s||!s.l||e.button||e.target.closest('button')&&!grab)return;
    if(document.activeElement===typed&&!grab){typed.blur();return}
    try{stage.setPointerCapture(e.pointerId)}catch(x){}at.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(g){if(at.size===2&&!g.two){clearTimeout(g.wait);g.two=two()}return}
    const r=box.getBoundingClientRect(),u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;g={r,x:e.clientX,y:e.clientY};
    if(crop()){const [x,y,a,b]=g.box=s.e.geo.box,m=30/r.width,n=30/r.height;g.l=Math.abs(u-x)<m;g.R=!g.l&&Math.abs(u-x-a)<m;g.t=Math.abs(v-y)<n;g.b=!g.t&&Math.abs(v-y-b)<n;return}
    const o=now();if(grab){const x=r.left+o.x*r.width,y=r.top+o.y*r.height;g.grab={x,y,size:o.size,d:Math.hypot(g.x-x,g.y-y)||1,a:o.lean-Math.atan2(g.y-y,g.x-x)};return}
    const i=s.room.hit(s.e,s.l,u,v,12*s.l.W/r.width);g.same=i>=0&&i===s.held;g.on=i>=0;
    if(g.on&&!g.same){s.held=i;s.tool=words()?'words':'stk';if(s.tool==='stk')faces();redo()}
    if(!g.on)g.wait=setTimeout(()=>{if(!s||!s.l)return;g.old=true;const x=pen(cv);x.clearRect(0,0,cv.width,cv.height);x.drawImage(take(s.e.geo,s.photo,cv.width,cv.height),0,0)},260);
  });
  stage.addEventListener('pointermove',e=>{
    const was=at.get(e.pointerId);if(!g||!was||!s||!s.l||g.old)return;const {r}=g,X=e.clientX,Y=e.clientY;at.set(e.pointerId,{x:X,y:Y});
    if(!g.moved){if(!g.two&&Math.hypot(X-g.x,Y-g.y)<6)return;g.moved=true;clearTimeout(g.wait);stage.classList.add('held')}
    const more=g.more;g.more=true;
    if(crop()){if(at.size<2)trim((X-g.x)/r.width,(Y-g.y)/r.height,more);return}
    if(g.grab){const q=g.grab;thing({size:lim(q.size*Math.hypot(X-q.x,Y-q.y)/q.d,.03,1.2),lean:turn(q.a+Math.atan2(Y-q.y,X-q.x)),auto:false},more);draw();return}
    // a thing, or the cut-out, whose place is how far it is from where it was
    const on=g.on||g.two&&s.held>=0,o=on?now():s.e.cut?s.e.put:null,mid=on?.5:0;if(!o)return;let p;
    if(g.two){if(at.size<2)return;const n=two(),q=g.two,b=q.o=q.o||o;p={x:b.x+(n.x-q.x)/r.width,y:b.y+(n.y-q.y)/r.height,size:lim(b.size*n.d/q.d,on?.03:.2,on?1.2:4),lean:turn(b.lean+n.a-q.a),auto:false}}
    else{const q=g.from=g.from||{x:o.x-(g.x-r.left)/r.width,y:o.y-(g.y-r.top)/r.height},x=q.x+(X-r.left)/r.width;p={x:Math.abs(x-mid)<.02?mid:x,y:q.y+(Y-r.top)/r.height}}
    p.x=lim(p.x,mid-.5,mid+.5);p.y=lim(p.y,mid-.5,mid+.5);if(on)thing(p,more);else change({put:{...o,...p}},more);draw();
  });
  for(const n of ['pointerup','pointercancel'])stage.addEventListener(n,e=>{
    if(!at.delete(e.pointerId)||!g||at.size)return;clearTimeout(g.wait);stage.classList.remove('held');const d=g;g=null;if(!s)return;
    if(d.moved||d.old||crop()||d.grab)redo();else if(d.same){if(words())typed.focus()}else if(!d.on&&s.held>=0){s.held=-1;redo()}
  });
  stage.addEventListener('contextmenu',e=>e.preventDefault());
  // The part that stays, moved by its middle, a side or a corner
  function trim(du,dv,more){
    let [x,y,w,h]=g.box,a=x,b=y,c=x+w,d=y+h;const [W,H]=frameOf(s.e.geo,s.photo),r=s.ratio*H/W,low=.1;     // r: how wide for each height
    if(!g.l&&!g.R&&!g.t&&!g.b){a=lim(x+du,0,1-w);b=lim(y+dv,0,1-h);c=a+w;d=b+h}
    else{
      if(g.l)a=lim(a+du,0,c-low);if(g.R)c=lim(c+du,a+low,1);if(g.t)b=lim(b+dv,0,d-low);if(g.b)d=lim(d+dv,b+low,1);
      if(r){     // p, q: what stays in its place
        const p=g.l?c:g.R?a:x+w/2,q=g.t?d:g.b?b:y+h/2,n=Math.max(low,low*r,Math.min(g.l||g.R?c-a:(d-b)*r,g.l?p:g.R?1-p:2*Math.min(p,1-p),(g.t?q:g.b?1-q:2*Math.min(q,1-q))*r));
        a=g.l?p-n:g.R?p:p-n/2;c=a+n;b=g.t?q-n/r:g.b?q:q-n/r/2;d=b+n/r;
      }
    }
    change({geo:{...s.e.geo,box:[a,b,c-a,d-b]}},more);fit();
  }
  new ResizeObserver(()=>{if(ed.on())fit()}).observe(stage);
  ctx.onEnd(()=>{const d=s;s=null;if(d){d.work.end();d.end(null)}});     // the add-on was taken away while it was open

  return (f,board)=>new Promise(end=>{
    if(s){end(null);return}s={end,board,set:0,turn:0,pick:0,work:work()};view(false);six.show();
    if(f)begin(f);else file.click();
  });
}

/* For «ملصقاتي»: only what is wanted of a photo, a canvas. auto: the engine finds it, hand: a finger shows it. Each gives the photo without the rest, or
   nothing */
function only(photo,ctx){
  const {ask,end}=work(),r=room(photo,ask);let c=null;
  const give=async n=>n&&(await r.layers({...BLANK,rim:0,cut:c=n},1200,'last')).pic;
  return {end,async auto(){const n=await cut(photo,WHOLE);return n.part>.004&&give(n)},hand:async()=>give(await hands(ctx)(ask,photo,WHOLE,take(WHOLE,photo,...size(WHOLE,photo,900)),c))};
}

export default {
  // A photo from the phone, from a message, or for a place that asks for one (photo), which gets it back, or nothing
  async open(slot,row,ctx){
    if(slot==='cut')return {weak:WEAK,here,bring,...(row&&only(row,ctx))};
    const to=activeChat,board=slot==='photo';let f=board?row:null;
    if(!board&&!mayWriteHere()){toast('المدراء فقط يكتبون الآن.','err');return}
    if(slot==='msg:menu')try{f=await picOf(row)}catch(e){toast('تعذّر فتح الصورة. تأكد من الإنترنت وحاول مرة أخرى.','err');return}
    const r=await (ctx.state.edit=ctx.state.edit||editor(ctx))(f,board);if(board)return r;
    if(r)if(r.sticker)ctx.send(r.file,'',to);else sendOneFile(r.file,to,takeReply(to));
  }
};
