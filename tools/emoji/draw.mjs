/* The faces of Our chat (ابتسامات دردشتنا). Drawn here, as code, for this app, in the look of its stickers (tools/stickers/draw.mjs):
   the same warm ink around everything, gold faces, pink cheeks. Nothing here is taken from another set of emoji.
   Each one is a square of 64, and has to be read at 20 px: big eyes, thick lines, few details.
   base: the emoji of the phone that stands for it, on a phone or an app that does not have these pictures. */
const n=v=>Math.round(v*100)/100;
const F=(s,...v)=>s.reduce((a,x,i)=>a+x+(i<v.length?(typeof v[i]==='number'?n(v[i]):v[i]):''),'');
export const C={ink:'#42240f',face:'#f8c23a',faceD:'#e49a22',faceL:'#ffe38a',blush:'#ff8a6a',mouth:'#7c1f1a',tongue:'#f2766b',white:'#ffffff',
  tear:'#5fc0f0',tearL:'#c8ecff',red:'#e4483a',redD:'#b92f2a',redL:'#ff8d84',teal:'#17a398',tealD:'#0e7a74',saffron:'#f6bb35',
  coffee:'#6d3f1f',coffeeL:'#93592f',karak:'#c98a4b',karakL:'#e6b27d',cream:'#fff7e6',creamD:'#ecd9b8',glass:'#e9f5fb',
  date:'#9b5525',dateD:'#6e3611',dateL:'#d99356',leaf:'#35b45a',leafD:'#23863f',night:'#2c3e7b',moon:'#ffd84a',fire:'#ff7a2f',fireL:'#ffd23f',
  gold:'#f6bb35',goldD:'#c9861b',goldL:'#ffe08a',sand:'#d9a35f',sandD:'#b07a3b',sandL:'#f0c98e',grey:'#8a94a6',blue:'#3f83e6',purple:'#a678f0',green:'#35b45a'};
const W=3;
export const path=(d,fill,o={})=>F`<path d="${d}" fill="${fill}"${o.s===null?'':F` stroke="${o.s||C.ink}" stroke-width="${o.w||W}"`} stroke-linejoin="round" stroke-linecap="round"${o.a||''}/>`;
export const line=(d,s,w,a='')=>F`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${a}/>`;
export const circle=(x,y,r,fill,o={})=>F`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${o.s===null?'':F` stroke="${o.s||C.ink}" stroke-width="${o.w||W}"`}${o.a||''}/>`;
export const oval=(x,y,rx,ry,fill,o={})=>F`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${o.s===null?'':F` stroke="${o.s||C.ink}" stroke-width="${o.w||W}"`}${o.a||''}/>`;
export const at=(x,y,o,...c)=>{if(typeof o==='string'){c.unshift(o);o={}}const k=o.k==null?1:o.k,kx=o.kx==null?k:o.kx,ky=o.ky==null?k:o.ky;
  return F`<g transform="translate(${x} ${y})${o.r?F` rotate(${o.r})`:''}${kx!==1||ky!==1?F` scale(${kx} ${ky})`:''}">`+c.join('')+'</g>'};
let uid=0;export const reset=()=>{uid=0};
const clip=(d,...c)=>{const id='e'+(++uid);return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${c.join('')}</g>`};
const circ=(x,y,r)=>F`M${x-r},${y} A${r},${r} 0 1 0 ${x+r},${y} A${r},${r} 0 1 0 ${x-r},${y} Z`;

/* ---------- the head ---------- */
const HEAD=circ(32,33,27);
function head(inner,o={}){
  const fill=o.fill||C.face,shade=o.shade||C.faceD;
  return path(HEAD,shade,{s:null})+clip(HEAD,circle(29.6,30.4,25.6,fill,{s:null}),o.under||'')
    +oval(20,17,6,3.4,C.faceL,{s:null,a:' transform="rotate(-35 20 17)" opacity=".85"'})+(o.cheeks===0?'':oval(15,39,4.6,3,C.blush,{s:null,a:' opacity=".75"'})+oval(49,39,4.6,3,C.blush,{s:null,a:' opacity=".75"'}))
    +path(HEAD,'none')+inner;
}
// The shade: the head in a darker gold, and over it a lighter circle moved up and left, so a crescent stays on the lower right.
/* eyes, at y, gap from the middle */
const E={
  dot:(y=28,g=9.5)=>[-1,1].map(s=>oval(32+s*g,y,3.3,4.3,C.ink,{s:null})+circle(32+s*g-1.2,y-1.7,1.2,C.white,{s:null})).join(''),
  happy:(y=29,g=9.5)=>[-1,1].map(s=>line(F`M${32+s*g-4.5},${y+1.5} Q${32+s*g},${y-5} ${32+s*g+4.5},${y+1.5}`,C.ink,3.2)).join(''),
  closed:(y=28,g=9.5)=>[-1,1].map(s=>line(F`M${32+s*g-4.5},${y-1} Q${32+s*g},${y+4} ${32+s*g+4.5},${y-1}`,C.ink,3)).join(''),
  laugh:(y=28,g=10)=>line(F`M${32-g-4},${y-4} L${32-g+3},${y} L${32-g-4},${y+4}`,C.ink,3.2)+line(F`M${32+g+4},${y-4} L${32+g-3},${y} L${32+g+4},${y+4}`,C.ink,3.2),
  heart:(y=28,g=10)=>[-1,1].map(s=>heartP(32+s*g,y,.42,C.red,2.2)).join(''),
  wide:(y=27,g=10)=>[-1,1].map(s=>circle(32+s*g,y,5.6,C.white,{w:2.4})+circle(32+s*g,y+.6,2.6,C.ink,{s:null})).join(''),
  wink:(y=28,g=9.5)=>oval(32-g,y,3.3,4.3,C.ink,{s:null})+circle(32-g-1.2,y-1.7,1.2,C.white,{s:null})+line(F`M${32+g-4.5},${y+1.5} Q${32+g},${y-5} ${32+g+4.5},${y+1.5}`,C.ink,3.2),
  plead:(y=28,g=10)=>[-1,1].map(s=>circle(32+s*g,y,6,C.ink,{s:null})+circle(32+s*g-1.8,y-2,2.4,C.white,{s:null})+circle(32+s*g+2,y+2.2,1.1,C.white,{s:null})).join('')
    +line(F`M${32-g-5},${y-9} Q${32-g+1},${y-12} ${32-g+5},${y-8}`,C.ink,2.4)+line(F`M${32+g+5},${y-9} Q${32+g-1},${y-12} ${32+g-5},${y-8}`,C.ink,2.4),
  flat:(y=28,g=9.5)=>[-1,1].map(s=>line(F`M${32+s*g-4},${y} L${32+s*g+4},${y}`,C.ink,3.2)).join(''),
  side:(y=28,g=9.5)=>[-1,1].map(s=>oval(32+s*g,y,4.6,3.6,C.white,{w:2.2})+circle(32+s*g+2.2,y,2,C.ink,{s:null})).join(''),
};
const brows={
  sad:(y=20,g=9.5)=>line(F`M${32-g-4},${y+1} L${32-g+4},${y-2}`,C.ink,2.6)+line(F`M${32+g+4},${y+1} L${32+g-4},${y-2}`,C.ink,2.6),
  angry:(y=20,g=9.5)=>line(F`M${32-g-5},${y-3} L${32-g+4},${y+2}`,C.ink,3.4)+line(F`M${32+g+5},${y-3} L${32+g-4},${y+2}`,C.ink,3.4),
  up:(y=19,g=9.5)=>line(F`M${32-g-4},${y} Q${32-g},${y-3} ${32-g+4},${y}`,C.ink,2.6)+line(F`M${32+g-4},${y} Q${32+g},${y-3} ${32+g+4},${y}`,C.ink,2.6),
  think:(y=19,g=9.5)=>line(F`M${32-g-4},${y+1} L${32-g+4},${y+1}`,C.ink,2.6)+line(F`M${32+g-4},${y+1} Q${32+g},${y-4} ${32+g+5},${y-1}`,C.ink,2.6),
};
/* mouths */
const M={
  smile:()=>line('M23,40 Q32,48 41,40',C.ink,3.2),
  small:()=>line('M27,42 Q32,46 37,42',C.ink,3),
  grin:()=>{const d='M19,37 Q32,40 45,37 Q44,52 32,52 Q20,52 19,37 Z';return clip(d,path(d,C.mouth,{s:null}),oval(32,52,8,5,C.tongue,{s:null}),path('M18,36 Q32,39.5 46,36 L46,41 Q32,44.5 18,41 Z',C.white,{s:null}))+path(d,'none',{w:2.6})},
  big:()=>{const d='M16,34 Q32,38 48,34 Q48,55 32,55 Q16,55 16,34 Z';return clip(d,path(d,C.mouth,{s:null}),oval(32,55,10,6,C.tongue,{s:null}),path('M15,33 Q32,37.5 49,33 L49,39 Q32,43.5 15,39 Z',C.white,{s:null}))+path(d,'none',{w:2.6})},
  o:()=>oval(32,43,4.6,5.8,C.mouth,{w:2.6}),
  wow:()=>oval(32,44,6.6,8,C.mouth,{w:2.6})+oval(32,48,4,2.6,C.tongue,{s:null}),
  sad:()=>line('M24,46 Q32,39 40,46',C.ink,3.2),
  flat:()=>line('M24,43 L40,43',C.ink,3.2),
  wavy:()=>line('M22,44 Q25,40 28,44 T34,44 T40,44 T43,43',C.ink,2.8),
  smirk:()=>line('M25,44 Q34,45 41,38',C.ink,3.2),
  tongue:()=>line('M22,40 Q32,47 42,40',C.ink,3.2)+path('M27,43.5 L37,43.5 L37,49 Q37,54 32,54 Q27,54 27,49 Z',C.tongue,{w:2.4})+line('M32,45 L32,50',C.mouth,1.6,' opacity=".6"'),
  kiss:()=>line('M31,38 Q37,39 33,42.5 Q38,45 32,48',C.ink,2.8),
  cry:()=>{const d='M21,49 Q32,34 43,49 Q32,45 21,49 Z';return path(d,C.mouth,{w:2.6})},
  grr:()=>{const d='M21,40 Q32,37 43,40 L42,49 Q32,46 22,49 Z';return path(d,C.white,{w:2.6})+line('M27,39 L27,47.5 M32,38.5 L32,47 M37,39 L37,47.5 M22,44.5 Q32,41.5 42,44.5',C.ink,1.6)},
  shh:()=>line('M27,44 L37,44',C.ink,3),
};
export const heartP=(x,y,k,fill=C.red,w=W,shine=1)=>at(x,y,{k},path('M0,18 C-26,0 -22,-20 -9,-20 C-3,-20 0,-15 0,-12 C0,-15 3,-20 9,-20 C22,-20 26,0 0,18 Z',fill,w?{w:w/k}:{s:null})+(shine?line('M-13,-9 Q-12,-14 -8,-14',C.white,3/k*.9,' opacity=".85"'):''));
export const drop=(x,y,k=1,r=0)=>at(x,y,{k,r},path('M0,-7 C4,-2 5,1 5,3 A5,5 0 0 1 -5,3 C-5,1 -4,-2 0,-7 Z',C.tear,{w:1.8})+line('M-2,3 Q-1.6,5 .6,5.4',C.tearL,1.4));
export const star=(x,y,r,fill=C.gold,o={})=>{let d='';for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.5:r;d+=(i?'L':'M')+n(x+q*Math.cos(a))+','+n(y+q*Math.sin(a))}return path(d+'Z',fill,o)};
const spark=(x,y,r,fill=C.white)=>path(F`M${x},${y-r} Q${x+r*.15},${y-r*.15} ${x+r},${y} Q${x+r*.15},${y+r*.15} ${x},${y+r} Q${x-r*.15},${y+r*.15} ${x-r},${y} Q${x-r*.15},${y-r*.15} ${x},${y-r} Z`,fill,{w:1.6});

/* ---------- hands: tubes of gold with one outline around all of them ----------
   part: ['t', d, width] a finger or an arm along the path d, ['p', d] a palm, ['c', x, y, r] a fist. First all the ink, then all the gold, so they are one. */
function limb(parts,o={}){
  const fill=o.fill||C.face;let ink='',gold='';
  for(const q of parts){
    if(q[0]==='t'){ink+=line(q[1],C.ink,q[2]+5.2);gold+=line(q[1],fill,q[2])}
    else if(q[0]==='p'){ink+=path(q[1],C.ink,{w:5.2});gold+=path(q[1],fill,{s:null})}
    else{ink+=circle(q[1],q[2],q[3]+2.6,C.ink,{s:null});gold+=circle(q[1],q[2],q[3],fill,{s:null})}
  }
  return ink+gold+(o.then||'');
}
const sleeve=(d,fill=C.teal,w=9)=>line(d,C.ink,w+5.2)+line(d,fill,w);
// An open hand, the wrist at 0,0, the fingers up, the thumb on the right. flip: the thumb on the left. palm: the inside, a little lighter
function hand(x,y,r=0,o={}){
  const P='M-9,-2 Q-10.5,-14 -9,-16 L9,-16 Q10.5,-14 9,-2 Q8,3 0,3 Q-8,3 -9,-2 Z';
  const body=limb([['p',P],['t','M-7,-15 L-8.2,-24',5.2],['t','M-2.4,-16 L-2.8,-29',5.4],['t','M2.4,-16 L2.8,-30',5.4],['t','M7,-15 L8.4,-26',5.4],['t','M8,-4 Q13,-7 16,-13',5.4]],{fill:o.palm?C.faceL:C.face,
    then:line('M-4.8,-22 L-4.8,-15 M0,-26 L0,-15 M4.8,-24 L4.8,-15',C.faceD,1.5)+(o.palm?line('M-5,-6 Q0,-3 5,-8',C.faceD,1.4):'')});
  return at(x,y,{r,kx:(o.k||1)*(o.flip?-1:1),ky:o.k||1},body,o.cuff===0?'':sleeve('M-8,7 L8,7',o.cuff||C.teal,8));
}
const motion=(x,y,r)=>at(x,y,{r},line('M0,-6 Q-4,0 0,6',C.ink,2.2),line('M-5,-9 Q-11,0 -5,9',C.ink,2.2));

/* ---------- the list ----------
   id, base (the phone's emoji), its name in Arabic, English and Amharic, its group, the drawing */
const faces=[
  ['smile','🙂','ابتسامة','Smile','ፈገግታ',()=>head(E.dot()+M.smile())],
  ['grin','😀','ضحكة','Grin','ሳቅ',()=>head(E.dot(27)+M.grin())],
  ['joy','😂','ضحك حتى البكاء','Tears of joy','በሳቅ ማልቀስ',()=>head(E.laugh(26)+M.big()+drop(9,33,1.05,25)+drop(55,33,1.05,-25),{cheeks:0})],
  ['beam','😄','فرحة','Beaming','ደስታ',()=>head(E.happy(27)+M.grin())],
  ['blush','😊','خجل لطيف','Shy smile','ፍርሃት ያለው ፈገግታ',()=>head(E.happy()+M.smile()+oval(15,38,6,3.8,C.blush,{s:null})+oval(49,38,6,3.8,C.blush,{s:null}))],
  ['love','😍','عيون القلب','Heart eyes','የልብ ዓይኖች',()=>head(E.heart(27)+M.grin())],
  ['kiss','😘','قبلة','Kiss','መሳም',()=>head(E.wink()+M.kiss()+heartP(50,48,.3,C.red,2))],
  ['wink','😉','غمزة','Wink','ጥቅሻ',()=>head(E.wink()+M.smile())],
  ['cool','😎','رايق','Cool','ዘና',()=>head(path('M12,23 L52,23 L50.5,30 Q49,36 41.5,36 Q35,36 33.5,29 L30.5,29 Q29,36 22.5,36 Q15,36 13.5,30 Z',C.ink,{w:2})+line('M17,26 L22,26',C.white,1.8,' opacity=".7"')+line('M37.5,26 L42.5,26',C.white,1.8,' opacity=".7"')+M.smile(),{cheeks:0})],
  ['party','🥳','احتفال','Party','ድግስ',()=>head(E.happy()+M.grin())+path('M38,10 L52,-2 L56,16 Z',C.purple,{w:2.4,a:' transform="rotate(0)"'})+circle(52,-2,3,C.gold,{w:2})+line('M41,8.5 L53,8',C.gold,2)+spark(8,14,4,C.gold)+spark(10,52,3,C.teal)],
  ['think','🤔','أفكّر','Thinking','እያሰብኩ',()=>head(brows.think()+E.dot(29)+M.smirk())+limb([['c',25,56,6.5],['t','M28,52 Q33,48 37,45',4.6]],{then:line('M21,55 L29,57',C.faceD,1.4)})],
  ['wow','😮','دهشة','Wow','ዋው',()=>head(brows.up()+E.wide(28)+M.wow(),{cheeks:0})],
  ['sad','😢','حزين','Sad','ማዘን',()=>head(brows.sad()+E.dot(29)+M.sad()+drop(19,39,1.2),{cheeks:0})],
  ['sob','😭','بكاء','Crying','ለቅሶ',()=>head(E.closed(26)+M.cry()+path('M14,29 Q12,44 16,58 L22,58 Q18,44 20,29 Z',C.tear,{w:1.8})+path('M50,29 Q52,44 48,58 L42,58 Q46,44 44,29 Z',C.tear,{w:1.8}),{cheeks:0})],
  ['angry','😡','غاضب','Angry','ተናዶ',()=>head(brows.angry()+E.dot(29)+M.grr(),{fill:'#f47a3a',shade:'#d4512a',cheeks:0})],
  ['sleep','😴','نعسان','Sleepy','እንቅልፍ',()=>head(E.closed(29)+M.o())+line('M44,6 L52,6 L44,14 L52,14',C.night,2.6)+line('M53,0 L58,0 L53,5 L58,5',C.night,2)],
  ['halo','😇','ملاك','Angel','መልአክ',()=>oval(32,8,17,5,'none',{s:C.gold,w:3.6})+oval(32,8,17,5,'none',{w:1.2})+head(E.happy()+M.smile())],
  ['sweat','😅','ضحكة محرجة','Nervous laugh','የሚያፍር ሳቅ',()=>head(E.happy(27)+M.grin())+drop(51,17,1.4,12)],
  ['neutral','😐','بلا تعليق','No comment','አስተያየት የለም',()=>head(E.dot()+M.flat(),{cheeks:0})],
  ['plead','🥺','أرجوك','Please','እባክህ',()=>head(E.plead(28)+M.wavy())],
  ['hug','🤗','عناق','Hug','እቅፍ',()=>head(E.happy(26)+line('M24,38 Q32,44 40,38',C.ink,3))+hand(9,57,58,{cuff:0,k:.72,flip:1})+hand(55,57,-58,{cuff:0,k:.72})],
  ['smirk','😏','ابتسامة خبيثة','Smirk','የተንኮል ፈገግታ',()=>head(line('M18,27 L28,28',C.ink,3.2)+line('M36,28 L46,27',C.ink,3.2)+M.smirk(),{cheeks:0})],
  ['scream','😱','خوف','Scared','ፍርሃት',()=>head(E.wide(25)+oval(32,45,5.5,9,C.mouth,{w:2.6}),{fill:'#cfe3f2',shade:'#9cbfdc',cheeks:0})+hand(8,56,22,{cuff:0,k:.72,flip:1})+hand(56,56,-22,{cuff:0,k:.72})],
  ['tongue','😛','مزاح','Joking','ቀልድ',()=>head(E.wink()+M.tongue())],
  ['shh','🤫','سر','Secret','ሚስጥር',()=>head(brows.up(21)+E.dot(28)+M.shh())+limb([['c',32,59,6.5],['t','M33,55 L33,39',4.6]],{then:line('M28,57 L37,57',C.faceD,1.4)})],
];
const hands=[
  ['up','👍','أحسنت','Thumbs up','አሪፍ',()=>thumb(0)],
  ['down','👎','لا يعجبني','Thumbs down','አልወደድኩትም',()=>at(64,64,{r:180},thumb(0))],
  ['clap','👏','تصفيق','Clap','ጭብጨባ',()=>hand(24,54,28,{k:1.15,flip:1})+hand(40,54,-28,{k:1.15})+motion(12,14,-35)+at(52,14,{kx:-1},motion(0,0,-35))],
  ['pray','🙏','رجاء وشكر','Thank you','አመሰግናለሁ',()=>pray()],
  ['dua','🤲','دعاء','Prayer','ጸሎት',()=>hand(20,54,-14,{k:1.1,flip:1,palm:1})+hand(44,54,14,{k:1.1,palm:1})],
  ['wave','👋','مرحبا','Hi','ሰላም',()=>hand(30,56,-16,{k:1.35})+at(51,17,{r:20},line('M0,-7 Q5,0 0,7',C.ink,2.4),line('M5,-11 Q13,0 5,11',C.ink,2.4))],
  ['shake','🤝','اتفقنا','Deal','ስምምነት',()=>handshake()],
  ['strong','💪','قوي','Strong','ጠንካራ',()=>sleeve('M6,52 L12,52',C.teal,14)+limb([['t','M12,50 L30,50',13],['t','M30,50 Q40,46 43,20',11],['c',44,15,9.5],['p','M12,48 Q12,28 27,29 Q38,31 35,48 Z']],{then:line('M38,11 L48,11 M37,16 L48,17',C.faceD,1.6)+line('M16,40 Q22,36 28,39',C.faceL,2.4)})],
  ['peace','✌️','سلام','Peace','ሰላም',()=>at(32,56,{},limb([['p','M-10,-2 Q-11,-16 -9,-18 L9,-18 Q11,-16 10,-2 Q9,4 0,4 Q-9,4 -10,-2 Z'],['t','M-4,-17 L-10,-38',5.6],['t','M4,-17 L10,-39',5.6],['t','M9,-6 Q4,-10 -3,-9',5]],{then:line('M-9,-12 Q-2,-14 5,-13',C.faceD,1.5)}),sleeve('M-8,8 L8,8'))],
];
function thumb(){
  return sleeve('M12,36 L12,52',C.teal,9)+limb([['p','M18,30 Q18,26 22,26 L44,26 Q50,26 50,32 L50,50 Q50,56 44,56 L22,56 Q18,56 18,52 Z'],['t','M26,28 Q27,18 30,9',8]],
    {then:line('M31,34 L48,34 M31,41 L48,41 M31,48 L47,48',C.faceD,1.8)+line('M24,12 L26,20',C.faceL,2)});
}
function pray(){
  const L='M32,10 Q24,18 21,32 Q19,44 22,52 L32,54 Z',R='M32,10 Q40,18 43,32 Q45,44 42,52 L32,54 Z';
  return sleeve('M24,57 L32,57',C.cream,8)+sleeve('M32,57 L40,57',C.cream,8)+limb([['p',L],['p',R]],{then:line('M32,12 L32,53',C.ink,2)+line('M25,44 Q26,38 29,34 M39,44 Q38,38 35,34 M27,24 L31,20 M37,24 L33,20 M25,30 L30,26 M39,30 L34,26',C.faceD,1.8)})
    +spark(12,16,4.2,C.gold)+spark(53,13,3.4,C.gold)+spark(55,36,2.6,C.gold);
}
function handshake(){
  return sleeve('M4,46 L12,42',C.teal,11)+sleeve('M60,46 L52,42',C.saffron,11)
    +limb([['t','M12,42 L24,36',11],['t','M52,42 L40,36',11],['p','M20,30 Q32,22 44,30 L46,40 Q32,48 18,40 Z']],{then:line('M26,30 Q28,38 26,43 M31,29 Q33,38 31,45 M36,30 Q38,38 36,44',C.faceD,1.8)})
    +limb([['t','M24,30 Q30,25 38,27',5.2]]);
}

const things=[
  ['heart','❤️','قلب','Heart','ልብ',()=>heartP(32,34,1.3,C.red,W)],
  ['broken','💔','قلب مكسور','Broken heart','የተሰበረ ልብ',()=>at(-3,0,{},clip('M0,0 L34,0 L29,18 L36,30 L28,42 L34,64 L0,64 Z',heartP(32,34,1.3,C.red,W,1)))+at(4,3,{r:8},clip('M34,0 L64,0 L64,64 L34,64 L28,42 L36,30 L29,18 Z',heartP(32,34,1.3,C.red,W,0)))],
  ['fire','🔥','نار','Fire','እሳት',()=>path('M32,60 Q12,60 12,42 Q12,30 22,20 Q22,30 28,32 Q24,16 36,4 Q36,18 46,26 Q54,34 52,44 Q50,60 32,60 Z',C.fire,{w:2.6})+path('M32,58 Q22,58 22,48 Q22,40 29,34 Q29,42 34,43 Q34,36 39,32 Q44,40 43,48 Q42,58 32,58 Z',C.fireL,{s:null})],
  ['hundred','💯','١٠٠','100','መቶ',()=>line('M13,16 Q15,26 14,40',C.red,5.5)+at(28,32,{r:45},path('M-5,-5 L5,-5 L5,5 L-5,5 Z',C.red,{s:null}))+at(45,32,{r:45},path('M-5,-5 L5,-5 L5,5 L-5,5 Z',C.red,{s:null}))+line('M8,48 Q32,44 56,48',C.red,4.2)+line('M12,55 Q32,51 52,55',C.red,4.2)],
  ['star','⭐','نجمة','Star','ኮከብ',()=>star(32,34,27,C.gold,{w:2.8})+path('M22,22 L26,28',C.goldL,{w:2.4,s:C.goldL})],
  ['tada','🎉','مبروك','Congrats','እንኳን ደስ አለህ',()=>path('M8,58 L22,20 L46,44 Z',C.saffron,{w:2.6})+line('M13,45 L31,52 M17,34 L38,43',C.red,2.6)+line('M26,16 Q30,8 38,10 M44,22 Q52,16 58,22 M40,6 L44,2',C.teal,2.6)+circle(52,10,2.8,C.purple,{w:1.6})+circle(56,34,2.6,C.red,{w:1.6})+spark(34,28,4,C.gold)],
  ['check','✅','تمام','Done','ተጠናቀቀ',()=>path('M12,6 L52,6 Q58,6 58,12 L58,52 Q58,58 52,58 L12,58 Q6,58 6,52 L6,12 Q6,6 12,6 Z',C.green,{w:2.6})+line('M17,33 L28,44 L48,20',C.white,6)],
  ['rose','🌹','وردة','Rose','ጽጌረዳ',()=>line('M32,32 Q30,48 34,62',C.leafD,3.4)+path('M33,48 Q42,40 50,44 Q44,52 33,50 Z',C.leaf,{w:2.2})+path('M32,6 Q44,6 46,18 Q47,30 32,32 Q17,30 18,18 Q20,6 32,6 Z',C.red,{w:2.6})+line('M26,16 Q32,11 38,17 Q36,25 29,23',C.redD,2.2)],
];
const local=[
  ['karak','☕','كرك','Karak','ካራክ',()=>steam(32,10)+path('M16,18 L48,18 L44,56 Q44,60 40,60 L24,60 Q20,60 20,56 Z',C.glass,{w:2.6})+clip('M16,18 L48,18 L44,56 Q44,60 40,60 L24,60 Q20,60 20,56 Z',path('M10,26 L54,26 L54,64 L10,64 Z',C.karak,{s:null}),oval(32,26,22,2.6,C.karakL,{s:null}),line('M22,32 L24,54',C.white,2.4,' opacity=".55"'))+path('M16,18 L48,18 L44,56 Q44,60 40,60 L24,60 Q20,60 20,56 Z','none',{w:2.6})+line('M17,24 L47,24',C.ink,1.6,' opacity=".5"')],
  ['dalla','☕','دلّة','Coffee pot','የቡና ጀበና',()=>dalla()],
  ['finjan','☕','فنجان قهوة','Arabic coffee','የዐረብ ቡና',()=>steam(32,20,.8)+path('M14,32 L50,32 Q49,52 38,54 L26,54 Q15,52 14,32 Z',C.cream,{w:2.6})+clip('M14,32 L50,32 Q49,52 38,54 L26,54 Q15,52 14,32 Z',path('M36,30 L54,30 L54,58 L34,58 Z',C.creamD,{s:null}),line('M16,40 L48,40',C.teal,2.6))+path('M14,32 L50,32 Q49,52 38,54 L26,54 Q15,52 14,32 Z','none',{w:2.6})+oval(32,32,18,3.4,C.coffeeL,{w:2.2})+oval(32,58,20,3,C.creamD,{w:2.2})],
  ['tamra','🌴','تمرة','Date','ተምር',()=>at(32,35,{r:-28},path('M0,-24 Q15,-24 15,0 Q15,24 0,24 Q-15,24 -15,0 Q-15,-24 0,-24 Z',C.date,{w:2.6}),path('M-10,-10 Q-6,-20 2,-20',C.dateL,{w:3,s:C.dateL}),line('M5,-4 Q8,6 4,14',C.dateD,2),path('M-4,-24 L4,-24 L3,-29 L-3,-29 Z',C.leafD,{w:2}))],
  ['saqr','🦅','صقر','Falcon','ጭልፊት',()=>falcon()],
  ['jamal','🐪','جمل','Camel','ግመል',()=>camel()],
  ['hilal','🌙','هلال','Crescent','ጨረቃ',()=>path('M40,6 A27,27 0 1 0 58,44 A21,21 0 1 1 40,6 Z',C.moon,{w:2.8})+star(48,20,7,C.gold,{w:2})+spark(14,12,3.4,C.gold)],
  ['fanous','🏮','فانوس','Lantern','ፋኖስ',()=>lantern()],
  ['bakhoor','🪔','مبخرة','Incense burner','ዕጣን ማጨሻ',()=>mabkhara()],
  ['nakhla','🌴','نخلة','Palm tree','የዘንባባ ዛፍ',()=>palm()],
];
function steam(x,y,k=1){return at(x,y,{k},line('M-6,0 Q-10,-5 -6,-10 Q-2,-15 -6,-20',C.grey,2.4,' opacity=".75"'),line('M6,2 Q2,-3 6,-8 Q10,-13 6,-18',C.grey,2.4,' opacity=".75"'))}
function dalla(){
  const body='M24,26 Q24,32 18,38 Q10,46 12,54 Q14,60 22,60 L42,60 Q50,60 52,54 Q54,46 46,38 Q40,32 40,26 Z';
  const lid='M22,26 Q20,20 26,18 Q30,16 31,8 L33,8 Q34,16 38,18 Q44,20 42,26 Z';
  const beak='M24,24 Q12,20 4,32 Q3,35 6,34 Q12,28 17,33 L22,36 Z';
  return line('M40,24 Q56,22 52,40 Q50,46 46,46',C.ink,6.2)+line('M40,24 Q56,22 52,40 Q50,46 46,46',C.goldD,3)+path(beak,C.gold,{w:2.4})
    +path(body,C.gold,{s:null})+clip(body,path('M36,20 L60,20 L60,64 L34,64 Z',C.goldD,{s:null,a:' opacity=".75"'}),line('M17,48 Q18,42 23,38',C.goldL,2.6))+path(body,'none',{w:2.6})
    +path(lid,C.gold,{w:2.4})+oval(32,26,11,2.8,C.goldL,{w:2.2})+circle(32,7,2.4,C.gold,{w:2})+line('M14,50 L50,50',C.goldD,1.8)};
function falcon(){
  const h='M14,58 Q8,40 14,26 Q20,10 36,8 Q50,8 54,20 Q56,28 52,34 L50,58 Z';
  return path(h,'#a67446',{s:null})+clip(h,path('M10,36 Q24,44 34,34 Q40,48 56,46 L56,64 L8,64 Z',C.cream,{s:null}),path('M42,12 Q58,16 54,34 L48,30 Q50,20 42,12 Z','#7d522b',{s:null}),line('M20,48 L22,52 M28,50 L30,54 M36,48 L38,52 M24,56 L26,60',C.sandD,1.8))
    +path(h,'none',{w:2.6})+path('M46,24 Q60,24 60,34 Q60,42 52,44 Q54,36 48,34 Z',C.gold,{w:2.4})+path('M52,44 Q56,42 57,38',C.ink,{w:1.6,s:C.ink})
    +circle(38,22,5.4,C.white,{w:2.2})+circle(39,22,3,C.ink,{s:null})+circle(38,20.8,1,C.white,{s:null})+line('M30,17 Q38,14 45,18',C.ink,2.2)};
function camel(){
  const b='M8,40 Q8,30 18,30 Q22,18 30,18 Q36,18 38,28 L42,28 L46,14 Q47,8 54,8 Q60,8 60,14 Q60,18 56,18 L54,34 Q54,44 46,44 L44,58 L39,58 L38,46 L20,46 L19,58 L14,58 L13,45 Q8,44 8,40 Z';
  return path(b,C.sand,{s:null})+clip(b,path('M8,42 Q30,48 56,40 L56,64 L8,64 Z',C.sandD,{s:null,a:' opacity=".7"'}),oval(26,24,4,2.4,C.sandL,{s:null}))+path(b,'none',{w:2.6})
    +circle(54,12,1.8,C.ink,{s:null})+line('M57,16 Q59,17 60,16',C.ink,1.6)+path('M16,30 Q24,34 34,30 L36,36 Q24,40 14,36 Z',C.red,{w:2})+line('M18,33 L32,33',C.gold,1.6)};
function lantern(){
  return line('M32,2 L32,8',C.ink,2.4)+oval(32,6,4,2.4,'none',{w:2})+path('M22,12 L42,12 L38,8 L26,8 Z',C.goldD,{w:2.4})
    +path('M20,14 L44,14 Q48,34 44,50 L20,50 Q16,34 20,14 Z',C.gold,{w:2.6})+path('M25,18 L39,18 Q42,32 39,46 L25,46 Q22,32 25,18 Z','#ffe9a0',{w:2})
    +path('M32,26 Q37,32 32,40 Q27,32 32,26 Z',C.fire,{w:1.6})+line('M32,18 L32,46 M23,32 L41,32',C.goldD,1.2,' opacity=".6"')+path('M18,50 L46,50 L42,58 L22,58 Z',C.goldD,{w:2.4})};
function mabkhara(){
  return at(32,0,{},line('M-4,20 Q-10,14 -4,8 Q2,2 -4,-4',C.grey,2.4,' opacity=".75"'),line('M5,18 Q0,12 5,6 Q10,0 5,-6',C.grey,2.4,' opacity=".6"'))
    +path('M16,24 L48,24 L44,36 L20,36 Z',C.red,{w:2.6})+line('M22,28 L42,28',C.gold,1.8)+oval(32,24,16,3.4,C.dateD,{w:2.2})+circle(28,23,2.4,C.fire,{s:null})+circle(35,23,2,C.fireL,{s:null})
    +path('M24,36 L40,36 L36,46 L28,46 Z',C.gold,{w:2.4})+path('M18,46 L46,46 L46,54 Q46,58 42,58 L22,58 Q18,58 18,54 Z',C.red,{w:2.6})+line('M22,51 L42,51',C.gold,1.8)};
function palm(){
  const leaf=(r,k=1)=>at(32,20,{r,k},path('M0,0 Q14,-8 28,2 Q22,2 18,8 Q14,4 10,6 Q6,2 0,0 Z',C.leaf,{w:2.2}));
  return path('M28,20 Q26,40 24,60 L36,60 Q34,40 34,20 Z',C.date,{w:2.6})+line('M27,30 L34,31 M26,40 L34,41 M25,50 L35,51',C.dateD,1.6)
    +leaf(-160)+leaf(-20)+leaf(-120,.9)+leaf(-60,.9)+leaf(-90,.7)+circle(27,26,2.6,C.dateD,{w:1.4})+circle(33,27,2.6,C.date,{w:1.4})+circle(30,29,2.6,C.dateD,{w:1.4})};

/* Three have no face of their own in the phone and share one with another: an unseen mark after the face tells them apart (U+E0100 + the number).
   A number, once given, is never given to another drawing: messages that were sent keep it. */
export const MARKS={karak:1,dalla:2,tamra:3};
export const GROUPS=[['faces','وجوه','Faces','ፊቶች',faces],['hands','أيدٍ','Hands','እጆች',hands],['things','رموز','Symbols','ምልክቶች',things],['ours','من بيئتنا','From home','ከአካባቢያችን',local]];
export const LIST=GROUPS.flatMap(g=>g[4].map(x=>({id:x[0],base:x[1],key:x[1]+(MARKS[x[0]]?String.fromCodePoint(0xE0100+MARKS[x[0]]):''),ar:x[2],en:x[3],am:x[4],group:g[0],draw:x[5]})));
export function svg(e,px=64){reset();return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 64 64">${e.draw()}</svg>`}
