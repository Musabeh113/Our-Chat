/* The pen and the characters of the stickers: a coffee pot (dalla), a cup (finjan) and a date (tamra). They were drawn for Our chat, here,
   as code: this folder is the proof that the pack is ours. A drawing is a function of the time t, from 0 to 1, that ends where it began.
   words.json: the shapes of the words, made from the font Marhey (Open Font License), so no font is needed to draw. */
import {readFileSync} from 'node:fs';
export const WORDS=JSON.parse(readFileSync(new URL('./words.json',import.meta.url),'utf8'));
export const C={ink:'#42240f',gold:'#f6bb35',goldD:'#dd9423',goldDD:'#b96f17',goldL:'#ffe08a',cream:'#fff7e6',creamD:'#ecd9b8',coffee:'#6d3f1f',coffeeL:'#93592f',red:'#e4483a',redD:'#b92f2a',blush:'#ff8a6a',teal:'#17a398',tealD:'#0e7a74',night:'#2c3e7b',nightD:'#1d2a5c',moon:'#ffe27a',sky:'#8fd4f5',tear:'#62c3f2',tearL:'#c4ebff',date:'#ab632b',dateD:'#874a19',dateDD:'#663209',dateL:'#e6ab63',leaf:'#4aa84f',leafD:'#2f7d38',pink:'#ff6f91',pinkD:'#d9476c',white:'#ffffff',sand:'#f0cf93',sandD:'#d9ae66'};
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

/* ---------- the coffee pot ----------
   A real dallah: a body like a pear, a tall lid with a point, and a big beak that starts at the rim and bends down, like the beak of a falcon.
   (A spout that bends up makes it a lamp.) */
const POT='M-41,-148 C-38,-136 -36,-128 -38,-118 C-42,-97 -78,-88 -80,-48 C-81,-18 -63,-3 -47,-3 L47,-3 C63,-3 81,-18 80,-48 C78,-88 42,-97 38,-118 C36,-128 38,-136 41,-148 Z';
const LID='M-46,-157 C-52,-169 -47,-179 -35,-185 C-21,-191 -12,-197 -8,-211 L8,-211 C12,-197 21,-191 35,-185 C47,-179 52,-169 46,-157 Z';
const BEAK='M-32,-155 C-70,-160 -114,-150 -131,-101 C-132,-96 -128,-94 -125,-98 C-113,-114 -96,-119 -81,-112 C-68,-106 -61,-95 -57,-80 L-28,-92 Z';
// lid: [x, y, turn] away from its place. arm and hand: from its shoulder. tint: how red it is with anger. hat: instead of the lid
export function dalla(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,lid=[0,0,0],legs=1,armL='M-70,-56 Q-94,-48 -94,-30',armR='M70,-56 Q94,-48 94,-30',handL=[-94,-30],handR=[94,-30],front='',behind='',hat='',tint=0,feet=[0,0],bodyFront=''}=o;
  const mix=(a,b)=>{const p=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),x=p(a),y=p(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*tint).toString(16).padStart(2,'0')).join('')},g=mix(C.gold,'#ee4b2b'),gD=mix(C.goldD,'#b92f1d'),gL=mix(C.goldL,'#ffb199'),gDD=mix(C.goldDD,'#8f2015');
  const legsS=legs?oval(-28+feet[0],2,17,9,gD)+oval(28+feet[1],2,17,9,gD):'';
  const beak=path(BEAK,g)+clip(BEAK,path('M-128,-90 C-112,-112 -96,-116 -80,-108 C-66,-101 -60,-90 -56,-76 L-20,-84 L-20,-104 C-44,-104 -66,-128 -92,-128 C-110,-126 -122,-112 -130,-96 Z',gD,{s:null}))+line('M-44,-145 C-72,-149 -100,-141 -114,-119',gL,5)+path(BEAK,'none');
  const handle=tube('M40,-152 C68,-168 106,-148 101,-114 C98,-95 86,-85 72,-79',gD,11)+line('M56,-157 C82,-162 100,-142 96,-117',gL,3.4,' opacity=".8"');
  const open=lid[1]<-3||hat===' ',mouth=open?oval(0,-151,45,9.5,gL)+oval(0,-150.5,36,5.2,C.coffee,{s:null}):F`<rect x="-49" y="-157" width="98" height="12" rx="6" fill="${gL}" stroke="${C.ink}" stroke-width="${W}"/>`;
  const lidS=at(lid[0],lid[1],{r:lid[2]},hat||(path('M-4,-234 C-6,-240 -3,-246 0,-259 C3,-246 6,-240 4,-234 Z',gD,{w:4.4})+circle(0,-231,6,gD,{w:4.4})+circle(0,-217,8.5,gD)+path(LID,g)+clip(LID,path('M12,-214 C16,-196 34,-190 30,-150 L60,-150 L60,-214 Z',gD,{s:null}),line('M-37,-168 Q-36,-176 -26,-180',gL,6))+path(LID,'none')+line('M-37,-179 Q0,-170 37,-179',gDD,3.4)));
  const zig=[-3,-2,-1,0,1,2,3].map(i=>F`<path d="M${i*21-8},-6 L${i*21},-18 L${i*21+8},-6 Z" fill="${gDD}" opacity=".5"/>`).join('');
  const body=path(POT,g)+clip(POT,path('M22,-160 C20,-120 52,-104 60,-60 C64,-34 52,-12 34,2 L100,2 L100,-160 Z',gD,{s:null}),zig,line('M-64,-54 C-63,-72 -52,-84 -42,-92',gL,8))+path(POT,'none');
  const ring=F`<rect x="-42" y="-129" width="84" height="12" rx="6" fill="${gD}" stroke="${C.ink}" stroke-width="${W}"/>`+[-20,0,20].map(i=>circle(i,-123,2.7,C.teal,{s:null})).join('');
  const f=typeof o.face==='string'?o.face:face(Object.assign({y:-60},o.face)),limb=(d,h)=>arm(d,h,g);
  return at(x,y,{r,kx:k*(1+sq*.5),ky:k*(1-sq)},behind,legsS,handle,beak,body,ring,open?mouth+lidS:lidS+mouth,f,bodyFront,limb(armL,handL)+limb(armR,handR),front);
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
/* ---------- the date ----------
   Its hair is the top of the palm that it came from, and it has sandals on. No cap: a cap on this shape looks like something else. */
const DATE='M0,-106 C23,-106 37,-84 37,-55 C37,-23 23,-4 0,-4 C-23,-4 -37,-23 -37,-55 C-37,-84 -23,-106 0,-106 Z';
const FROND='M-4,4 C-2,-24 26,-44 58,-20 C62,-16 63,-9 61,-5 L52,-12 L50,0 L40,-13 L36,0 L27,-12 L21,2 L14,-6 L6,5 Z';
export const frond=(r,k,sx,back)=>at(0,0,{r,kx:k*sx,ky:k},path(FROND,back?C.leafD:C.leaf,{w:4.4})+(back?'':line('M4,-6 C14,-24 34,-28 52,-17',C.leafD,2.8)));
const sandal=sx=>at(sx*15,0,{kx:sx,ky:1},line('M-2,-8 L0,2',C.ink,13)+line('M-2,-8 L0,2',C.dateD,5)+path('M-8,9 C-9,1 -4,-3 2,-3 C11,-3 17,2 17,9 Z',C.sand,{w:4.4})+line('M3,-2 L7,8',C.redD,4));
// droop: the branches hang, when it is sad. sway: they move with the wind
export function tamra(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,armL='M-35,-42 Q-52,-36 -52,-21',armR='M35,-42 Q52,-36 52,-21',handL=[-52,-21],handR=[52,-21],sway=0,droop=0,legs=1}=o,limb=(d,h)=>arm(d,h,C.date,8,8,4.5);
  const hair=o.hat==null?at(0,-101,{r:sway},frond(-30+droop*1.6,.7,1,1),frond(30-droop*1.6,.7,-1,1),frond(8+droop,.8,1),frond(-8-droop,.8,-1)):o.hat;
  return at(x,y,{r,kx:k*(1+sq*.5),ky:k*(1-sq)},o.behind||'',legs?sandal(-1)+sandal(1):'',path(DATE,C.date),
    clip(DATE,path('M15,-110 C31,-74 26,-27 2,0 L60,0 L60,-110 Z',C.dateD,{s:null}),line('M-24,-68 C-23,-82 -19,-90 -12,-95',C.dateL,7),line('M-27,-52 L-27,-48',C.dateL,7),line('M9,-101 Q17,-90 18,-76 M-18,-17 Q-8,-11 2,-14 M23,-30 Q19,-21 13,-17 M25,-84 Q29,-72 29,-58',C.dateDD,3)),path(DATE,'none'),hair,
    face(Object.assign({y:-54,k:.76,gap:19.5,ink:'#250f04'},o.face)),limb(armL,handL),limb(armR,handR),o.front||'');
}
