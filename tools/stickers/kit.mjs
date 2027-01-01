/* The characters of the packs for school, work and the occasions: a pencil and a book, a laptop and a mug, a gift and a balloon.
   They were drawn for Our chat, here, as code, with the pen of draw.mjs. Each one stands on y, its middle on x, like the coffee pot.
   face: as in draw.mjs. armL, armR: from the shoulder. handL, handR: where the hand is, or null. front, behind: drawn over it, or under it. */
import {C,F,W,path,line,circle,oval,at,face,arm,star,spark,heart} from './draw.mjs';
export const K={
  pencil:'#ffc83d',pencilD:'#e39a1d',pencilL:'#ffe38a',wood:'#f3cf94',woodD:'#d7a45e',lead:'#4a4a55',eraser:'#ff8aa6',eraserD:'#e0607f',metal:'#c9d3de',metalD:'#8f9bab',
  book:'#3f83e6',bookD:'#2a5fb5',bookL:'#8fbaf7',page:'#fffaf0',pageD:'#e8dcc4',ribbon:'#ef4b57',
  shell:'#cfd8e6',shellD:'#9eabbe',shellL:'#eef2f8',screen:'#7fe0d6',screenD:'#3fb8ad',key:'#5f6b7d',
  mug:'#28b1a5',mugD:'#18857c',mugL:'#8fe3da',coffee:'#6d3f1f',
  gift:'#ef4b57',giftD:'#bb2f3a',giftL:'#ff8d92',bow:'#ffc83d',bowD:'#dd9423',
  balloon:'#a678f0',balloonD:'#7d4fd0',balloonL:'#d6c2fb',
  green:'#35b45a',greenD:'#23863f',sky:'#8fd4f5',night:'#2c3e7b',nightD:'#1d2a5c',orange:'#ff9d3c',pink:'#ff6f91',black:'#2b2b33',uaeGreen:'#00843d',uaeRed:'#e0222f'
};
let id=0;
export const clipTo=(d,...c)=>{const n='k'+(++id);return `<clipPath id="${n}"><path d="${d}"/></clipPath><g clip-path="url(#${n})">${c.join('')}</g>`};
const feet=(dx,fill,w=17,h=9)=>oval(-dx,2,w,h,fill)+oval(dx,2,w,h,fill);
const limbs=(o,fill,w=9,hr=8.5)=>arm(o.armL,o.handL,fill,w,hr,4.6)+arm(o.armR,o.handR,fill,w,hr,4.6);
const body=(o,...c)=>at(o.x,o.y,{r:o.r||0,kx:(o.k||1)*(1+(o.sq||0)*.5),ky:(o.k||1)*(1-(o.sq||0))},...c);
const def=(o,d)=>Object.assign({x:160,y:292,k:1,r:0,sq:0},d,o);

/* ---------- the pencil: it stands on two small feet, its point between them ---------- */
const PEN='M-30,-196 L30,-196 L30,-58 L-30,-58 Z',CONE='M-30,-58 L30,-58 L4,-12 Q0,-6 -4,-12 Z';
export function pencil(o={}){
  o=def(o,{armL:'M-30,-112 Q-52,-104 -54,-84',handL:[-54,-82],armR:'M30,-112 Q52,-104 54,-84',handR:[54,-82]});
  const top=F`<path d="M-30,-196 L-30,-214 Q-30,-242 0,-242 Q30,-242 30,-214 L30,-196 Z" fill="${K.eraser}" stroke="${C.ink}" stroke-width="${W}"/>`+line('M-19,-222 Q-17,-234 -6,-236',C.white,5,' opacity=".7"')
    +F`<rect x="-34" y="-204" width="68" height="20" rx="5" fill="${K.metal}" stroke="${C.ink}" stroke-width="${W}"/>`+line('M-26,-194 L26,-194',K.metalD,3);
  const stick=path(PEN,K.pencil)+clipTo(PEN,path('M10,-200 L40,-200 L40,-50 L10,-50 Z',K.pencilD,{s:null}),line('M-18,-186 L-18,-66',K.pencilL,7))+path(PEN,'none');
  const cone=path(CONE,K.wood)+clipTo(CONE,path('M-40,-62 L40,-62 L40,-50 Q30,-44 20,-52 Q10,-44 0,-52 Q-10,-44 -20,-52 Q-30,-44 -40,-50 Z',K.pencilD,{s:null}),path('M-11,-27 L11,-27 L4,-12 Q0,-6 -4,-12 Z',K.lead,{s:null}))+path(CONE,'none');
  return body(o,o.behind||'',feet(22,K.woodD,13,8),cone,stick,top,face(Object.assign({y:-128,k:.8,gap:19},o.face)),limbs(o,K.pencil),o.front||'');
}
/* ---------- the book: it stands up, the back of the book on its right, the pages on its left ---------- */
const COVER='M-58,-188 L54,-188 Q62,-188 62,-180 L62,-12 Q62,-4 54,-4 L-58,-4 Z';
export function book(o={}){
  o=def(o,{armL:'M-58,-96 Q-80,-88 -82,-68',handL:[-82,-66],armR:'M62,-96 Q84,-88 86,-68',handR:[86,-66]});
  const pages=F`<path d="M-58,-186 L-70,-180 L-70,-6 L-58,-4 Z" fill="${K.page}" stroke="${C.ink}" stroke-width="${W}" stroke-linejoin="round"/>`+line('M-64,-168 L-64,-22',K.pageD,3);
  const cover=path(COVER,K.book)+clipTo(COVER,path('M40,-200 L80,-200 L80,10 L40,10 Z',K.bookD,{s:null}),line('M-44,-172 Q-44,-180 -34,-180 L10,-180',K.bookL,6),
    F`<rect x="-36" y="-64" width="60" height="26" rx="6" fill="${K.bookL}" opacity=".55"/>`)+path(COVER,'none')+line('M42,-186 L42,-6',K.bookD,4);
  const mark=o.mark===0?'':line('M14,-190 L14,-206',C.ink,14)+path('M8,-190 L20,-190 L20,-214 L14,-208 L8,-214 Z',K.ribbon,{w:4});
  return body(o,o.behind||'',feet(30,K.bookD),mark,pages,cover,face(Object.assign({y:-118,k:.9,gap:23},o.face)),limbs(o,K.book),o.front||'');
}
/* ---------- the laptop: its face is on the screen ---------- */
const LID='M-72,-176 Q-72,-186 -62,-186 L62,-186 Q72,-186 72,-176 L72,-62 L-72,-62 Z',SCR='M-60,-174 L60,-174 L60,-72 L-60,-72 Z',BASE='M-72,-62 L72,-62 L92,-18 Q94,-8 84,-8 L-84,-8 Q-94,-8 -92,-18 Z';
export function laptop(o={}){
  o=def(o,{armL:'M-80,-40 Q-100,-34 -102,-16',handL:[-102,-14],armR:'M80,-40 Q100,-34 102,-16',handR:[102,-14]});
  const keys=[-2,-1,0,1,2].map(i=>F`<rect x="${i*24-9}" y="-52" width="18" height="8" rx="3" fill="${K.key}"/>`+F`<rect x="${i*28-12}" y="-38" width="22" height="8" rx="3" fill="${K.key}"/>`).join('')+'<rect x="-30" y="-24" width="60" height="7" rx="3" fill="#5f6b7d"/>';
  const scr=o.screen!=null?o.screen:'';
  return body(o,o.behind||'',feet(44,K.shellD,16,8),path(BASE,K.shell),clipTo(BASE,path('M-100,-22 L100,-22 L100,0 L-100,0 Z',K.shellD,{s:null}),keys),path(BASE,'none'),
    path(LID,K.shellD),path(SCR,o.dark?K.nightD:K.screen,{w:4}),clipTo(SCR,path('M20,-180 L70,-180 L70,-60 L-10,-60 Z',o.dark?K.night:K.screenD,{s:null,a:' opacity=".55"'}),scr,
      o.face===null?'':face(Object.assign({y:-124,k:.86,gap:24,ink:'#123a3a'},o.face))),path(SCR,'none',{w:4}),circle(0,-180,2.6,K.key,{s:null}),limbs(o,K.shell),o.front||'');
}
/* ---------- the mug: a handle on its right, and steam when it is hot ---------- */
const MUG='M-46,-140 L46,-140 L42,-16 Q41,-4 28,-4 L-28,-4 Q-41,-4 -42,-16 Z';
export function mug(o={}){
  o=def(o,{armL:'M-44,-80 Q-64,-72 -66,-54',handL:[-66,-52],armR:null,handR:null});
  const handle=line('M44,-116 C84,-120 86,-52 44,-44',C.ink,24)+line('M44,-116 C84,-120 86,-52 44,-44',K.mug,13)+line('M52,-110 C74,-108 76,-80 70,-70',K.mugL,3.4,' opacity=".8"');
  const inner=oval(0,-140,46,11,K.mugD)+oval(0,-139,38,7,o.empty?K.mugD:K.coffee,{s:null});
  return body(o,o.behind||'',feet(22,K.mugD,15,8),handle,path(MUG,K.mug),clipTo(MUG,path('M18,-150 L60,-150 L60,0 L10,0 Z',K.mugD,{s:null}),line('M-32,-122 L-30,-30',K.mugL,7),o.print||''),path(MUG,'none'),inner,
    face(Object.assign({y:-84,k:.84,gap:21},o.face)),limbs(o,K.mug,8,8),o.front||'');
}
export const steam=(x,y,t,k=1)=>[0,.5].map(p=>{const q=(t+p)%1,o=Math.sin(Math.PI*q);return line(F`M${x+(p?14:-10)*k},${y-q*36*k} q${8*k},${-10*k} 0,${-20*k} q${-8*k},${-10*k} 0,${-20*k}`,C.white,6.5*k,F` opacity="${(.9*o).toFixed(2)}"`)}).join('');
/* ---------- the gift: a box with a ribbon, and a bow on its lid ---------- */
const BOX='M-58,-112 L58,-112 L54,-6 Q54,-4 50,-4 L-50,-4 Q-54,-4 -54,-6 Z',LIDG='M-66,-140 L66,-140 Q70,-140 70,-136 L70,-114 Q70,-110 66,-110 L-66,-110 Q-70,-110 -70,-114 L-70,-136 Q-70,-140 -66,-140 Z';
export function gift(o={}){
  o=def(o,{armL:'M-56,-64 Q-78,-58 -80,-38',handL:[-80,-36],armR:'M56,-64 Q78,-58 80,-38',handR:[80,-36]});
  const lid=o.lid||[0,0,0],bow=at(0,-140,{},path('M0,0 C-10,-26 -52,-30 -46,-8 C-42,4 -14,2 0,0 Z',K.bow)+path('M0,0 C10,-26 52,-30 46,-8 C42,4 14,2 0,0 Z',K.bow)+line('M-6,-6 C-16,-16 -30,-18 -36,-12 M6,-6 C16,-16 30,-18 36,-12',K.bowD,3.4)+circle(0,-3,9,K.bowD));
  const top=at(lid[0],lid[1],{r:lid[2]},path(LIDG,K.gift),clipTo(LIDG,F`<rect x="-10" y="-150" width="20" height="50" fill="${K.bow}"/>`,path('M30,-150 L80,-150 L80,-100 L30,-100 Z',K.giftD,{s:null,a:' opacity=".55"'})),path(LIDG,'none'),bow);
  return body(o,o.behind||'',feet(28,K.giftD),path(BOX,K.gift),clipTo(BOX,path('M28,-120 L70,-120 L70,10 L24,10 Z',K.giftD,{s:null}),F`<rect x="-10" y="-120" width="20" height="130" fill="${K.bow}"/>`,F`<rect x="3" y="-120" width="7" height="130" fill="${K.bowD}"/>`,line('M-44,-98 L-44,-50',K.giftL,6)),path(BOX,'none'),
    o.inside||'',top,face(Object.assign({y:-62,k:.82,gap:30},o.face)),limbs(o,K.gift,8.5,8),o.front||'');
}
/* ---------- the balloon: on a string, tied where its hand would be ---------- */
export function balloon(o={}){
  o=def(o,{fill:K.balloon,dark:K.balloonD,light:K.balloonL,string:'M0,0 C-10,24 12,44 0,70'});
  const b=F`M0,-4 C-40,-6 -58,-44 -58,-78 C-58,-116 -32,-140 0,-140 C32,-140 58,-116 58,-78 C58,-44 40,-6 0,-4 Z`;
  return at(o.x,o.y,{r:o.r||0,k:o.k||1},line(o.string,C.ink,3.6),path(b,o.fill),clipTo(b,path('M14,-150 C56,-120 60,-40 14,0 L80,0 L80,-150 Z',o.dark,{s:null,a:' opacity=".7"'}),line('M-38,-96 Q-34,-118 -14,-126',o.light,8)),path(b,'none'),
    path('M-8,6 L8,6 L4,-5 L-4,-5 Z',o.dark,{w:4}),o.face===null?'':face(Object.assign({y:-74,k:.8,gap:20},o.face)));
}
/* ---------- small things ---------- */
export const confetti=(t,list)=>list.map(([x,p,c,s])=>{const q=(t+p)%1,y=-10+q*330,r=q*720+x;return at(x+8*Math.sin(q*12+x),y,{r},s===0?F`<rect x="-6" y="-3.5" width="12" height="7" rx="2" fill="${c}" stroke="${C.ink}" stroke-width="2.4"/>`:s===1?circle(0,0,5,c,{w:2.4}):star(0,0,7,c,{w:2.4}))}).join('');
export const burst=(x,y,q,c,n=10,r=60)=>q<=0||q>=1?'':[...Array(n)].map((_,i)=>{const a=i*Math.PI*2/n,d=r*Math.sqrt(q),o=1-q*q;return circle(x+d*Math.cos(a),y+d*Math.sin(a),5.5*(1-q*.5),c,{w:2.6,a:F` opacity="${o.toFixed(2)}"`})}).join('')+(q<.3?circle(x,y,14*(1-q/.3)+2,C.white,{s:null}):'');
export const glow=(x,y,r,c,op)=>circle(x,y,r,c,{s:null,a:F` opacity="${op.toFixed(2)}"`});
export {star,spark,heart};
