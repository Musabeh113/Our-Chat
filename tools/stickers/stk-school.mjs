/* The pack «ملصقات المدرسة»: the pencil and the book, for a class, a lesson or homework. Kind words only: these are seen by children.
   Its names and words are in addons/stk-school/<version>/pack.json, render.mjs turns the drawings into pictures, and sounds.json beside the
   pictures holds the sound of each one (js/chat.js plays it when someone taps the sticker). */
import {C,TAU,F,line,circle,oval,path,at,star,spark,heart,word} from './draw.mjs';
import {K,clipTo,pencil,book,glow} from './kit.mjs';
const S=(t,k=1,p=0)=>Math.sin(TAU*(t*k+p)),A=Math.abs;
const tw=(x,y,r,t,p,c=C.moon)=>spark(x,y,r*(.55+.45*A(S(t,1,p))),c,{w:3.4});

const ahsant=t=>{const b=A(S(t)),z=1+.08*S(t,2);
  return pencil({x:112,y:262-10*b,k:.88,r:-4,face:{eyes:'happy',mouth:'open'},armL:'M-30,-106 Q-50,-96 -52,-76',handL:[-52,-74],armR:'M30,-110 Q58,-128 68,-160',handR:[68,-162]})
    +at(204,86-8*b,{r:10*S(t),k:z},glow(0,0,62,C.moon,.35+.2*b),star(0,0,52,C.moon,{w:6}),line('M-22,-14 Q-18,-26 -6,-30',C.white,6,' opacity=".8"'))
    +tw(272,40,14,t,0)+tw(140,34,10,t,.35)+tw(286,150,11,t,.65)+word('أحسنت',160,316,178,{fill:C.goldL,under:C.goldD,w:14})};

const medal=(r)=>at(0,0,{r},path('M-22,-56 L-8,-10 L8,-10 L22,-56 Z',K.ribbon,{w:4.4})+line('M0,-56 L0,-10',K.gift,5)+circle(0,12,26,C.gold,{w:5})+circle(0,12,18,C.goldD,{s:null})+star(0,12,13,C.goldL,{w:3.2}));
const mumtaz=t=>{const q=A(S(t)),sq=.05*S(t,2);
  return book({x:160,y:244-14*q,k:.86,sq,face:{eyes:'happy',mouth:'big'},armL:'M-58,-100 Q-88,-116 -92,-146',handL:[-92,-148],armR:'M62,-100 Q92,-116 96,-146',handR:[96,-148],front:at(0,-24,{k:.9},medal(10*S(t,1,.25)))})
    +tw(48,70,13,t,0,C.moon)+tw(272,64,14,t,.4,C.moon)+tw(70,170,9,t,.7,K.pink)+tw(258,176,10,t,.2,K.pink)+word('ممتاز',160,316,168,{fill:C.goldL,under:C.goldD,w:14})};

const bulb=(on)=>glow(0,0,58,C.moon,.15+.45*on)+[...Array(8)].map((_,i)=>at(0,0,{r:i*45},line('M0,-44 L0,-58',C.gold,6,F` opacity="${(.2+.8*on).toFixed(2)}"`))).join('')
  +path('M-26,8 C-40,-6 -40,-38 -20,-46 C-8,-52 8,-52 20,-46 C40,-38 40,-6 26,8 L20,18 L-20,18 Z',on>.5?'#fff3a6':'#ffe27a',{w:5})+line('M-8,16 L-10,0 Q0,-8 10,0 L8,16',C.goldD,3.4)
  +F`<rect x="-19" y="18" width="38" height="9" rx="3" fill="${K.metal}" stroke="${C.ink}" stroke-width="4.4"/><rect x="-16" y="27" width="32" height="9" rx="3" fill="${K.metalD}" stroke="${C.ink}" stroke-width="4.4"/>`+line('M-20,-26 Q-18,-38 -6,-40',C.white,5,' opacity=".85"');
const fikra=t=>{const on=t<.2?t/.2:t<.75?1:Math.max(.4,1-(t-.75)/.25),h=3*S(t,2);
  return pencil({x:118,y:272,k:.86,r:6,face:{eyes:'wide',look:[.8,-.8],mouth:'o'},armL:'M-30,-106 Q-54,-96 -50,-72',handL:[-48,-70],armR:'M30,-112 Q56,-116 60,-140',handR:[60,-142]})
    +at(214,70+h,{k:1.06},bulb(on))+word('عندي فكرة',160,316,238,{fill:C.cream,under:C.creamD})};

const sual=t=>{const w=6*S(t,2),q=A(S(t));
  return book({x:136,y:268,k:.84,r:-3,face:{eyes:'open',look:[.6,-.9],mouth:'small'},armL:'M-58,-96 Q-80,-86 -80,-64',handL:[-80,-62],armR:F`M62,-110 Q90,-140 ${100+w},-186`,handR:[100+w,-188]})
    +at(236,98-10*q,{r:10*S(t),k:1.5},word('؟',0,36,40,{fill:'#ffd34d',under:'#e8a01f',w:12}))+tw(276,46,10,t,.3,K.bookL)+tw(200,40,8,t,.7,K.bookL)
    +word('عندي سؤال',160,316,236,{fill:C.cream,under:C.creamD})};

const PAPER='M44,132 L276,132 L276,236 L44,236 Z';
const adhakir=t=>{const x=90+150*((t*2)%1),row=t<.5?0:1,done=q=>line(F`M60,${160+q*30} L${q<row?260:Math.max(60,x)},${160+q*30}`,K.bookD,5);
  return at(0,0,{},path('M30,146 L290,146 L290,242 L30,242 Z',K.bookD),path(PAPER,K.page),line('M60,160 L260,160 M60,190 L260,190 M60,220 L260,220',K.pageD,2.4),done(0),row?done(1):'',path(PAPER,'none'))
    +pencil({x:x+22,y:205+4*S(t,8),k:.62,r:30,face:{eyes:'happy',mouth:'smile'},armL:null,armR:null})+tw(284,52,11,t,.2,C.moon)+tw(40,70,9,t,.6,C.moon)
    +word('أذاكر',160,316,150,{fill:C.cream,under:C.creamD})};

const tick=(x,y,q)=>q<=0?'':at(x,y,{k:q<1?.6+.4*q:1},line('M-12,0 L-3,9 L14,-10',C.ink,11)+line('M-12,0 L-3,9 L14,-10',K.green,5.5));
const wajib=t=>{const P='M134,28 L272,28 L272,222 L134,222 Z',q=i=>Math.min(1,Math.max(0,(t-.08-i*.18)/.1));
  return at(0,0,{r:4},path(P,K.page),[0,1,2].map(i=>line(F`M178,${78+i*52} L252,${78+i*52}`,K.pageD,6)+F`<rect x="144" y="${64+i*52}" width="24" height="24" rx="5" fill="#fff" stroke="${C.ink}" stroke-width="4"/>`+tick(157,76+i*52,q(i))).join(''),path(P,'none'))
    +pencil({x:80,y:262,k:.78,r:-6,face:{eyes:'happy',mouth:'open'},armL:'M-30,-106 Q-52,-96 -52,-74',handL:[-52,-72],armR:'M30,-110 Q52,-122 64,-140',handR:[66,-142]})
    +word('أنهيت الواجب',160,316,262,{fill:C.cream,under:C.creamD})};

const hawil=t=>{const q=(t*2)%1,e=1-Math.min(1,t/.6),p=A(S(t,2)),ex=70+26*S(t,3);
  const mess=F`<path d="M36,176 q14,-30 28,0 t28,0 t28,0" fill="none" stroke="${K.ribbon}" stroke-width="6" stroke-linecap="round" opacity="${e.toFixed(2)}"/>`;
  return path('M24,140 L142,140 L142,214 L24,214 Z',K.page)+mess+path('M24,140 L142,140 L142,214 L24,214 Z','none')
    +at(ex,162,{r:-14},F`<rect x="-22" y="-14" width="44" height="28" rx="8" fill="${K.eraser}" stroke="${C.ink}" stroke-width="4.6"/><rect x="-22" y="-14" width="14" height="28" rx="6" fill="${K.eraserD}"/>`)
    +(e<.98?[0,1,2].map(i=>circle(ex-14+i*12,196+8*((q+i*.3)%1),3.4,K.eraserD,{s:null})).join(''):'')
    +pencil({x:226,y:268,k:.84,r:3,face:{eyes:'happy',mouth:'open'},armL:'M-30,-106 Q-50,-96 -52,-76',handL:[-52,-74],armR:F`M30,-110 Q60,-118 ${62+4*p},-150`,handR:[62+4*p,-154]})
    +at(176,60,{r:t*360},path('M-24,0 A24,24 0 1 1 0,24',"none",{w:11,s:C.ink})+path('M-24,0 A24,24 0 1 1 0,24','none',{w:5,s:K.green})+path('M-8,14 L4,24 L-8,34 Z',K.green,{w:3.6}))
    +word('حاول مرة أخرى',160,316,292,{fill:C.cream,under:C.creamD})};

const apple=(x,y,k)=>at(x,y,{k},path('M0,-22 C-12,-34 -40,-28 -40,-2 C-40,22 -22,36 -10,34 C-4,33 -2,30 0,30 C2,30 4,33 10,34 C22,36 40,22 40,-2 C40,-28 12,-34 0,-22 Z',K.gift)+line('M-24,-10 Q-24,-20 -14,-24',K.giftL,5)+line('M0,-22 Q2,-34 8,-40',C.ink,5)+path('M4,-32 C12,-46 30,-42 30,-38 C24,-30 12,-28 4,-32 Z',C.leaf,{w:3.6}));
const hearts=t=>[[60,0,.7],[262,.33,.6],[236,.66,.5]].map(([x,p,k])=>{const q=(t+p)%1;return heart(x+6*S(q),170-q*130,k*(.7+.3*Math.sin(Math.PI*q)),K.pink,4.5)}).join('');
const shukranM=t=>{const b=A(S(t));
  return hearts(t)+book({x:160,y:280-8*b,k:.84,face:{eyes:'happy',mouth:'open'},armL:'M-58,-100 Q-92,-130 -34,-200',handL:[-28,-202],armR:'M62,-100 Q96,-130 38,-200',handR:[32,-202],front:apple(2,-214,1.1+.06*S(t,2))})
    +word('شكرًا معلمي',160,316,250,{fill:C.cream,under:C.creamD})};
const flower=(x,y,k,r,c)=>at(x,y,{k,r},[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-11,8.5,10.5,c,{w:4}))).join('')+[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-10,6,8,c,{s:null}))).join('')+circle(0,0,6.5,C.moon,{w:3.4}));
const shukranF=t=>{const b=S(t);
  const bunch=at(0,0,{r:6*b},line('M0,0 L-6,-52 M0,0 L10,-46 M0,0 L2,-60',C.leafD,5),flower(-6,-56,.9,12*b,K.pink),flower(12,-48,.8,-12*b,C.moon),flower(2,-70,.9,8*b,K.ribbon));
  return hearts(t)+pencil({x:140,y:272-6*A(b),k:.86,face:{eyes:'happy',mouth:'open'},armL:F`M-30,-110 Q-58,-124 ${-64+4*b},-150`,handL:[-64+4*b,-152],armR:'M30,-100 Q56,-96 62,-106',handR:[64,-108],front:at(66,-104,{k:1.1},bunch)})
    +word('شكرًا معلمتي',160,316,262,{fill:C.cream,under:C.creamD})};

const CLOVER='M0,0 C-6,-16 -28,-22 -30,-6 C-31,4 -16,6 0,0 Z';
const tawfiq=t=>{const sh=(t*1.0)%1,sx=300-sh*300,sy=20+sh*80;
  const clover=at(0,0,{r:20*S(t)},line('M0,0 Q6,26 0,44',C.leafD,6),[0,90,180,270].map(a=>at(0,0,{r:a+45},path(CLOVER,C.leaf,{w:4})+line('M-4,-2 Q-14,-8 -22,-6',C.leafD,2.6))).join(''));
  return (sh<.8?line(F`M${sx},${sy} l${40},${-12}`,C.moon,5,F` opacity="${(1-sh).toFixed(2)}"`)+star(sx,sy,12,C.moon,{w:3.4}):'')
    +book({x:160,y:262,k:.84,face:{eyes:'heart',mouth:'big'},armL:'M-58,-100 Q-84,-116 -40,-150',handL:[-34,-152],armR:'M62,-100 Q88,-116 44,-150',handR:[38,-152],front:at(2,-178,{k:1.2},clover)})
    +tw(54,86,12,t,0)+tw(272,120,10,t,.5)+word('بالتوفيق',160,316,206,{fill:C.goldL,under:C.goldD})};

const PENT=(r,x=0,y=0,k=1)=>{let d='';for(let i=0;i<5;i++){const a=-Math.PI/2+i*TAU/5;d+=(i?'L':'M')+(x+r*k*Math.cos(a)).toFixed(1)+','+(y+r*k*Math.sin(a)).toFixed(1)}return d+'Z'};
const BALL='M-26,0 A26,26 0 1 1 26,0 A26,26 0 1 1 -26,0 Z';
const ball=(x,y,k,r,sq)=>at(x,y,{r,kx:k*(1+sq),ky:k*(1-sq)},path(BALL,C.white),clipTo(BALL,path(PENT(9),K.black,{s:null}),[0,1,2,3,4].map(i=>{const a=-Math.PI/2+i*TAU/5;return line(F`M${9*Math.cos(a)},${9*Math.sin(a)} L${20*Math.cos(a)},${20*Math.sin(a)}`,K.black,2.6)+path(PENT(9,27*Math.cos(a),27*Math.sin(a)),K.black,{s:null})}).join(''),line('M-16,-12 Q-12,-18 -6,-20',C.white,3)),path(BALL,'none'));
const istiraha=t=>{const q=(t*2)%1,hgt=4*q*(1-q),y=206-110*hgt,sq=q<.08||q>.92?.18:0,j=A(S(t));
  return oval(230,220,26*(1-.4*hgt),6,'#00000022',{s:null})+ball(230,y,1.1,t*720,sq)
    +pencil({x:112,y:268-22*j,k:.84,r:-6+6*S(t),face:{eyes:'laugh',mouth:'big'},armL:'M-30,-106 Q-56,-120 -60,-150',handL:[-60,-152],armR:'M30,-106 Q56,-120 60,-150',handR:[60,-152]})
    +word('وقت الاستراحة',160,316,286,{fill:C.cream,under:C.creamD})};

export default {
  ahsant:{draw:ahsant,still:.25,n:14,ms:100}, mumtaz:{draw:mumtaz,still:.25,n:14,ms:100}, fikra:{draw:fikra,still:.5,n:14,ms:110}, sual:{draw:sual,still:.25,n:14,ms:100},
  adhakir:{draw:adhakir,still:.45,n:16,ms:110}, wajib:{draw:wajib,still:.95,n:14,ms:120}, hawil:{draw:hawil,still:.9,n:16,ms:100},
  'shukran-m':{draw:shukranM,still:.2,n:14,ms:110}, 'shukran-f':{draw:shukranF,still:.2,n:14,ms:110}, tawfiq:{draw:tawfiq,still:.9,n:14,ms:110}, istiraha:{draw:istiraha,still:.5,n:12,ms:90}
};
