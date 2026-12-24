/* The pen and the characters of the stickers: a coffee pot (dalla), a cup (finjan) and a date (tamra). They were drawn for Our chat, here,
   as code: this folder is the proof that the pack is ours. A drawing is a function of the time t, from 0 to 1, that ends where it began.
   words.json: the shapes of the words, made from the font Marhey (Open Font License), so no font is needed to draw. */
import {readFileSync} from 'node:fs';
export const WORDS=JSON.parse(readFileSync(new URL('./words.json',import.meta.url),'utf8'));
export const C={ink:'#42240f',gold:'#f6bb35',goldD:'#dd9423',goldDD:'#b96f17',goldL:'#ffe08a',cream:'#fff7e6',creamD:'#ecd9b8',coffee:'#6d3f1f',coffeeL:'#93592f',red:'#e4483a',redD:'#b92f2a',blush:'#ff8a6a',teal:'#17a398',tealD:'#0e7a74',night:'#2c3e7b',nightD:'#1d2a5c',moon:'#ffe27a',sky:'#8fd4f5',tear:'#62c3f2',tearL:'#c4ebff',date:'#ab632b',dateD:'#824617',dateL:'#dd9f58',leaf:'#4aa84f',leafD:'#2f7d38',pink:'#ff6f91',pinkD:'#d9476c',white:'#ffffff',sand:'#f0cf93',sandD:'#d9ae66'};
export const TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,seg=(t,a,b)=>clamp((t-a)/(b-a)),back=t=>{const c=1.9;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
const n=v=>(Math.round(v*100)/100);
export const F=(s,...v)=>s.reduce((a,x,i)=>a+x+(i<v.length?(typeof v[i]==='number'?n(v[i]):v[i]):''),'');       // writes numbers short
export const W=5;       // the outline
export const path=(d,fill,o={})=>F`<path d="${d}" fill="${fill}"${o.s===null?'':F` stroke="${o.s||C.ink}" stroke-width="${o.w||W}"`} stroke-linejoin="round" stroke-linecap="round"${o.a||''}/>`;
export const line=(d,s,w,a='')=>F`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${a}/>`;
export const tube=(d,fill,w,o={})=>line(d,o.s||C.ink,w+W*2-(o.thin||0))+line(d,fill,w);       // a handle: a thick line with an outline
export const arm=(d,h,fill,w=11,hr=10.5,b=W)=>d?line(d,C.ink,w+b*2)+(h?`<circle cx="${n(h[0])}" cy="${n(h[1])}" r="${n(hr+b*.75)}" fill="${C.ink}"/>`:'')+line(d,fill,w)+(h?`<circle cx="${n(h[0])}" cy="${n(h[1])}" r="${n(hr-b*.25)}" fill="${fill}"/>`:''):'';
export const circle=(x,y,r,fill,o={})=>F`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${o.s===null?'':F` stroke="${o.s||C.ink}" stroke-width="${o.w||W}"`}${o.a||''}/>`;
export const oval=(x,y,rx,ry,fill,o={})=>F`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${o.s===null?'':F` stroke="${o.s||C.ink}" stroke-width="${o.w||W}"`}${o.a||''}/>`;
export const at=(x,y,o,...c)=>{if(typeof o==='string'){c.unshift(o);o={}}const k=o.k==null?1:o.k,kx=o.kx==null?k:o.kx,ky=o.ky==null?k:o.ky;return F`<g transform="translate(${x} ${y})${o.r?F` rotate(${o.r})`:''}${kx!==1||ky!==1?F` scale(${kx} ${ky})`:''}"${o.op!=null?F` opacity="${o.op}"`:''}>`+c.join('')+'</g>'};
let uid=0;
const clip=(d,...c)=>{const id='c'+(++uid);return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${c.join('')}</g>`};
export const reset=()=>{uid=0};

/* ---------- the face ---------- */
// eyes: open, happy (^ ^), closed, laugh (> <), heart, wide, sad, wink, angry
export function face(o){
  const {x=0,y=0,k=1,gap=27,eyes='open',mouth='smile',look=[0,0],blush=1,ink='#351a0a',t=0}=o;let s='';
  const eye=(sx,kind)=>{const ex=sx*gap;
    if(kind==='happy')return line(F`M${ex-9},3 Q${ex},-11 ${ex+9},3`,ink,6);
    if(kind==='closed')return line(F`M${ex-9},-2 Q${ex},8 ${ex+9},-2`,ink,5.5);
    if(kind==='laugh')return line(sx<0?F`M${ex-8},-8 L${ex+6},0 L${ex-8},8`:F`M${ex+8},-8 L${ex-6},0 L${ex+8},8`,ink,5.5);
    if(kind==='heart')return at(ex,1,{k:.62},heart(0,0,1,C.red,4.5));
    if(kind==='wide')return circle(ex,0,12,C.white,{s:ink,w:4.5})+circle(ex+look[0]*3,look[1]*3,5.2,ink,{s:null})+circle(ex-2+look[0]*3,-2+look[1]*3,1.8,C.white,{s:null});
    const e=oval(ex+look[0]*2.5,look[1]*2.5,8,10,ink,{s:null})+circle(ex-2.6+look[0]*3.5,-3.8+look[1]*3,3.1,C.white,{s:null})+circle(ex+2.6+look[0]*3,3.6+look[1]*2.5,1.5,C.white,{s:null,a:' opacity=".85"'});
    if(kind==='sad')return e+line(F`M${ex-10*1},${sx<0?-15:-20} L${ex+10},${sx<0?-20:-15}`,ink,4.5);
    if(kind==='angry')return e+line(F`M${ex-10},${sx<0?-18:-10} L${ex+10},${sx<0?-10:-18}`,ink,6);
    return e};
  s+=eyes==='wink'?eye(-1,'open')+eye(1,'happy'):eye(-1,eyes)+eye(1,eyes);
  if(blush)s+=oval(-gap-17,12,8.5,5.6,C.blush,{s:null,a:F` opacity="${.75*blush}"`})+oval(gap+17,12,8.5,5.6,C.blush,{s:null,a:F` opacity="${.75*blush}"`});
  const tongue=d=>clip(d,path(d,'#7c1f1a',{s:null}),oval(0,o.my||27,11,8,'#f2766b',{s:null}));
  if(mouth==='smile')s+=line('M-10,10 Q0,20 10,10',ink,5);
  else if(mouth==='small')s+=line('M-6,12 Q0,17 6,12',ink,4.5);
  else if(mouth==='flat')s+=line('M-8,14 L8,14',ink,5);
  else if(mouth==='open'){const d='M-13,8 Q0,12 13,8 Q12,28 0,28 Q-12,28 -13,8 Z';s+=tongue(d)+path(d,'none',{s:ink,w:4.5})}
  else if(mouth==='big'){const d='M-19,6 Q0,12 19,6 Q19,36 0,36 Q-19,36 -19,6 Z';o.my=34;s+=clip(d,path(d,'#7c1f1a',{s:null}),oval(0,35,14,10,'#f2766b',{s:null}),'<path d="M-19,5 Q0,11 19,5 L19,12 Q0,18 -19,12 Z" fill="#fff"/>')+path(d,'none',{s:ink,w:4.5})}
  else if(mouth==='o'){s+=oval(0,18,6.5,8.5,'#7c1f1a',{s:ink,w:4.5})}
  else if(mouth==='sad')s+=line('M-10,20 Q0,9 10,20',ink,5);
  else if(mouth==='cry'){const d='M-12,24 Q0,4 12,24 Q0,18 -12,24 Z';s+=path(d,'#7c1f1a',{s:ink,w:4.5})}
  else if(mouth==='wavy')s+=line('M-13,16 Q-8.5,9 -4.5,15 T4.5,15 T13,14',ink,5);
  else if(mouth==='grr'){const d='M-14,10 Q0,6 14,10 L13,23 Q0,19 -13,23 Z';s+=path(d,C.white,{s:ink,w:4.5})+line('M-5,9 L-5,20 M5,9 L5,20 M-13,16 Q0,12 13,16',ink,3)}
  else if(mouth==='kiss')s+=line('M-3,9 Q6,10 1,14 Q7,17 -2,19',ink,4.5);
  return at(x,y,{k},s);
}
export const heart=(x,y,k,fill=C.red,w=W,shine=1)=>at(x,y,{k},path('M0,18 C-26,0 -22,-20 -9,-20 C-3,-20 0,-15 0,-12 C0,-15 3,-20 9,-20 C22,-20 26,0 0,18 Z',fill,w?{w:w/Math.max(k,.01)*(k<1?k*1.15+.1:1)}:{s:null})+(shine?line('M-13,-9 Q-12,-14 -8,-14',C.white,3.6,' opacity=".85"'):''));
export const star=(x,y,r,fill=C.moon,o={})=>{let d='';for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.48:r;d+=(i?'L':'M')+n(x+q*Math.cos(a))+','+n(y+q*Math.sin(a))}return path(d+'Z',fill,o)};
export const spark=(x,y,r,fill=C.white,o={s:null})=>path(F`M${x},${y-r} Q${x+r*.14},${y-r*.14} ${x+r},${y} Q${x+r*.14},${y+r*.14} ${x},${y+r} Q${x-r*.14},${y+r*.14} ${x-r},${y} Q${x-r*.14},${y-r*.14} ${x},${y-r} Z`,fill,o);
export const drop=(x,y,k=1,r=0,fill=C.tear)=>at(x,y,{k,r},path('M0,-13 C7,-4 9,1 9,5 A9,9 0 0 1 -9,5 C-9,1 -7,-4 0,-13 Z',fill,{w:4})+line('M-4,5 Q-3,9 1,10',C.tearL,2.6));
export const puff=(x,y,r,op=1,fill=C.white)=>at(x,y,{op},circle(-r*.7,r*.15,r*.62,fill,{w:4}),circle(r*.7,r*.15,r*.62,fill,{w:4}),circle(0,-r*.25,r*.8,fill,{w:4}),oval(0,r*.3,r*1.05,r*.5,fill,{s:null}));

/* ---------- words ---------- */
// w wide, its middle at x and its lowest point at y
export function word(t,x,y,w,o={}){
  const q=WORDS[t],bw=q.box[2]-q.box[0],k=o.h?o.h/(q.box[3]-q.box[1]):w/bw,cx=(q.box[0]+q.box[2])/2,sw=(o.w||13)/k,f=o.fill||C.cream;
  return at(x,y-(o.w||13)/2,{r:o.r||0},at(-cx*k,-q.box[3]*k,{k},F`<path d="${q.d}" fill="none" stroke="${o.s||C.ink}" stroke-width="${sw}" stroke-linejoin="round"/>`+(o.under?F`<path d="${q.d}" transform="translate(0 ${3.2/k})" fill="${o.under}"/>`:'')+F`<path d="${q.d}" fill="${f}"/>`));
}

/* ---------- the coffee pot ---------- */
const BODY='M-29,-118 C-33,-101 -78,-94 -78,-50 C-78,-18 -60,-3 -44,-3 L44,-3 C60,-3 78,-18 78,-50 C78,-94 33,-101 29,-118 Z';
const NECK='M-29,-118 C-32,-131 -49,-139 -51,-163 L51,-163 C49,-139 32,-131 29,-118 Z';
const LID='M-49,-168 C-46,-192 -24,-203 -9,-206 L9,-206 C24,-203 46,-192 49,-168 Z';
// lid: [x, y, turn] away from its place. arm and hand: from its shoulder. tint: how red it is with anger. hat: instead of the lid
export function dalla(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,lid=[0,0,0],legs=1,armL='M-68,-62 Q-92,-52 -92,-34',armR='M68,-62 Q92,-52 92,-34',handL=[-92,-34],handR=[92,-34],front='',behind='',hat='',tint=0,spout=0,feet=[0,0],bodyFront=''}=o;
  const mix=(a,b)=>{const p=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),x=p(a),y=p(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*tint).toString(16).padStart(2,'0')).join('')},g=mix(C.gold,'#ee4b2b'),gD=mix(C.goldD,'#b92f1d'),gL=mix(C.goldL,'#ffb199');
  const legsS=legs?oval(-27+feet[0],2,17,9,gD)+oval(27+feet[1],2,17,9,gD):'';
  const spoutS=at(-46,-146,{r:spout},path('M-2,-15 C-20,-13 -42,-22 -57,-47 C-63,-14 -42,17 10,18 Z',g)+line('M-50,-26 C-46,-8 -32,3 -12,6',gD,5));
  const handleS=tube('M46,-153 C84,-164 106,-134 98,-106 C94,-91 86,-82 72,-76',gD,11)+line('M60,-156 C84,-158 98,-136 95,-114',gL,3.4,' opacity=".8"');
  const lidS=at(lid[0],lid[1],{r:lid[2]},hat||(path('M-5,-206 C-8,-216 -4,-222 0,-240 C4,-222 8,-216 5,-206 Z',gD)+circle(0,-211,8,gD)+path(LID,g)+clip(LID,path('M14,-210 C30,-200 36,-184 34,-160 L60,-160 L60,-210 Z',gD,{s:null}),line('M-34,-176 Q-28,-190 -14,-196',gL,6))+path(LID,'none')));
  const neckS=path(NECK,g)+clip(NECK,path('M20,-166 C22,-140 8,-130 12,-116 L60,-116 L60,-166 Z',gD,{s:null}),line('M-38,-156 C-36,-144 -28,-136 -24,-130',gL,6))+path(NECK,'none');
  const rim=F`<rect x="-57" y="-172" width="114" height="13" rx="6.5" fill="${gL}" stroke="${C.ink}" stroke-width="${W}"/>`;
  const zig=[-3,-2,-1,0,1,2,3].map(i=>F`<path d="M${i*21-8},-6 L${i*21},-18 L${i*21+8},-6 Z" fill="${C.goldDD}" opacity=".55"/>`).join('');
  const bodyS=path(BODY,g)+clip(BODY,path('M44,-112 C58,-84 62,-44 34,2 L90,2 L90,-112 Z',gD,{s:null}),zig,line('M-62,-58 C-60,-76 -48,-86 -38,-92',gL,8))+path(BODY,'none');
  const ring=F`<rect x="-38" y="-125" width="76" height="13" rx="6.5" fill="${C.goldD}" stroke="${C.ink}" stroke-width="${W}"/>`+[-18,0,18].map(i=>circle(i,-118.5,2.7,C.teal,{s:null})).join('');
  const f=typeof o.face==='string'?o.face:face(Object.assign({y:-58},o.face));
  const limb=(d,h)=>arm(d,h,g);
  return at(x,y,{r,kx:k*(1+sq*.5),ky:k*(1-sq)},behind,legsS,spoutS,handleS,o.armsBack?limb(armL,handL)+limb(armR,handR):'',lidS,neckS,rim,bodyS,ring,f,bodyFront,o.armsBack?'':limb(armL,handL)+limb(armR,handR),front);
}
/* ---------- the cup ---------- */
const CUP='M-44,-70 L44,-70 C43,-34 34,-6 19,-3 L-19,-3 C-34,-6 -43,-34 -44,-70 Z';
export function finjan(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,armL='M-36,-34 Q-54,-28 -54,-14',armR='M36,-34 Q54,-28 54,-14',handL=[-54,-14],handR=[54,-14],full=1}=o;
  const limb=(d,h)=>arm(d,h,C.cream,8,8,4.5);
  const band=[-3,-2,-1,0,1,2,3].map(i=>F`<path d="M${i*13},-59 l5,5.5 l-5,5.5 l-5,-5.5 Z" fill="${i%2?C.red:C.teal}"/>`).join('');
  return at(x,y,{r,kx:k*(1+sq*.5),ky:k*(1-sq)},o.behind||'',oval(-14,1,11,6.5,C.creamD),oval(14,1,11,6.5,C.creamD),path(CUP,C.cream),clip(CUP,path('M24,-72 C24,-34 18,-10 6,0 L50,0 L50,-72 Z',C.creamD,{s:null}),band),path(CUP,'none'),
    oval(0,-70,44,11,C.cream),full?oval(0,-69,36,7,C.coffee,{s:null})+oval(-8,-70.5,16,2.6,C.coffeeL,{s:null}):oval(0,-69,36,7,C.creamD,{s:null}),
    face(Object.assign({y:-29,k:.72,gap:22},o.face)),limb(armL,handL),limb(armR,handR),o.front||'');
}
/* ---------- the date ---------- */
const DATE='M0,-104 C21,-104 33,-82 33,-54 C33,-24 20,-3 0,-3 C-20,-3 -33,-24 -33,-54 C-33,-82 -21,-104 0,-104 Z';
export function tamra(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,armL='M-31,-40 Q-47,-34 -47,-20',armR='M31,-40 Q47,-34 47,-20',handL=[-47,-20],handR=[47,-20]}=o;
  const limb=(d,h)=>arm(d,h,C.date,8,8,4.5);
  return at(x,y,{r,kx:k*(1+sq*.5),ky:k*(1-sq)},o.behind||'',oval(-12,1,10.5,6.5,C.dateD),oval(12,1,10.5,6.5,C.dateD),path(DATE,C.date),
    clip(DATE,path('M14,-108 C27,-70 22,-26 0,0 L50,0 L50,-108 Z',C.dateD,{s:null}),line('M-21,-66 C-20,-80 -16,-88 -10,-93',C.dateL,7),line('M-23.5,-50 L-23.5,-46',C.dateL,7),line('M9,-97 Q17,-86 18,-74 M-16,-15 Q-7,-10 2,-13 M20,-28 Q17,-20 12,-16',C.dateD,3.2),line('M22,-82 Q26,-70 26,-58','#5f3010',2.6)),path(DATE,'none'),
    path('M-13,-99 Q-15,-108 -7,-108 L-3,-117 L4,-117 L7,-108 Q15,-108 13,-99 Q7,-94 0,-98 Q-7,-94 -13,-99 Z',C.sand,{w:4.2}),
    face(Object.assign({y:-50,k:.7,gap:18,ink:'#250f04'},o.face)),limb(armL,handL),limb(armR,handR),o.front||'');
}
