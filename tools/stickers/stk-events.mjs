/* The pack «ملصقات المناسبات»: the gift and the balloon, for an Eid, a birthday, a graduation, a new baby and other happy days.
   Its names and words are in addons/stk-events/<version>/pack.json, render.mjs turns the drawings into pictures, and sounds.json beside
   them holds their sounds. */
import {C,TAU,F,line,circle,oval,path,at,star,spark,heart,word,face} from './draw.mjs';
import {K,clipTo,gift,balloon,book,glow,confetti,burst} from './kit.mjs';
const S=(t,k=1,p=0)=>Math.sin(TAU*(t*k+p)),A=Math.abs;
const tw=(x,y,r,t,p,c=C.moon)=>spark(x,y,r*(.55+.45*A(S(t,1,p))),c,{w:3.4});
const W1={fill:C.cream,under:C.creamD},GOLD={fill:C.goldL,under:C.goldD};
const two=(a,b,wa,wb,o=W1,ob=o)=>word(a,160,252,wa,o)+word(b,160,318,wb,ob);

const lantern=(t)=>at(0,0,{},line('M0,-64 L0,-40',C.ink,4.5),circle(0,-36,6,'none',{w:4.5}),path('M-13,-18 Q0,-38 13,-18 Z',C.goldD,{w:4.4}),path('M-21,-14 L21,-14 L16,30 L-16,30 Z',K.orange,{w:4.6}),
  path('M-13,-10 L13,-10 L9,26 L-9,26 Z',F`rgb(255,${Math.round(225+18*S(t))},${Math.round(120+40*S(t))})`,{s:null}),line('M-7,-14 L-5,30 M7,-14 L5,30',C.ink,3.4),F`<rect x="-25" y="-20" width="50" height="9" rx="4.5" fill="${C.gold}" stroke="${C.ink}" stroke-width="4.4"/><rect x="-21" y="28" width="42" height="9" rx="4.5" fill="${C.gold}" stroke="${C.ink}" stroke-width="4.4"/>`,path('M-8,37 L8,37 L0,50 Z',C.goldD,{w:4}));
const eid=t=>{const sw=10*S(t);
  return path('M112,20 A84,84 0 1 0 190,148 A66,66 0 1 1 112,20 Z',C.moon,{w:5.4})+line('M70,60 Q62,86 74,112','#fff3bd',7)
    +at(254,6,{r:sw},at(0,74,{k:1.1},lantern(t)))+tw(210,40,11,t,0)+tw(40,150,9,t,.4)+tw(160,110,7,t,.7)
    +gift({x:170,y:236,k:.82,face:{eyes:'happy',mouth:'open'},armL:'M-56,-64 Q-84,-70 -86,-96',handL:[-86,-98],armR:'M56,-64 Q80,-58 82,-38',handR:[82,-36]})
    +word('عيد مبارك',160,316,236,GOLD)};

const kulaam=t=>{const b=(x,y,c,d,l,p,f)=>balloon({x:x+6*S(t,1,p),y:y+6*S(t,1,p+.25),k:.82,r:5*S(t,1,p),fill:c,dark:d,light:l,face:f,string:F`M0,0 C-10,24 ${12+4*S(t,1,p)},44 ${-4*S(t,1,p)},${220-y}`});
  return b(84,142,K.pink,'#d9476c','#ffc0cf',.3,null)+b(236,134,K.mug,K.mugD,K.mugL,.6,null)+b(160,120,K.balloon,K.balloonD,K.balloonL,0,{eyes:'happy',mouth:'open'})
    +tw(40,50,11,t,.2)+tw(286,54,12,t,.7)+two('كل عام','وأنتم بخير',150,218)};

const TIER1='M-70,-56 L70,-56 L70,-4 Q70,0 66,0 L-66,0 Q-70,0 -70,-4 Z',TIER2='M-48,-100 L48,-100 L48,-56 L-48,-56 Z';
const icing=(y,w)=>path(F`M${-w-2},${y} L${w+2},${y} L${w+2},${y+10} Q${w-8},${y+24} ${w-18},${y+10} Q${w/2},${y+20} ${w/4},${y+10} Q0,${y+24} ${-w/4},${y+10} Q${-w/2},${y+22} ${-w+18},${y+10} Q${-w+6},${y+22} ${-w-2},${y+10} Z`,'#fff4f7',{w:4.4});
const flame=(x,y,t,p)=>{const k=1+.15*S(t,3,p),r=6*S(t,2,p);return at(x,y,{r,k},path('M0,-22 C8,-12 10,-4 7,2 A8,8 0 0 1 -7,2 C-10,-4 -6,-12 0,-22 Z',K.orange,{w:3.4})+path('M0,-12 C4,-6 5,-2 3,1 A3.5,3.5 0 0 1 -3,1 C-5,-2 -3,-6 0,-12 Z',C.moon,{s:null}))};
const cake=(t,o={})=>at(o.x,o.y,{k:o.k||1},path(TIER1,K.pink),clipTo(TIER1,path('M40,-60 L80,-60 L80,4 L40,4 Z','#d9476c',{s:null}),[-40,0,40].map(x=>circle(x,-18,5,C.moon,{w:3})).join('')),path(TIER1,'none'),icing(-58,70),
  path(TIER2,'#fff4f7'),clipTo(TIER2,path('M28,-104 L60,-104 L60,-52 L28,-52 Z',K.page,{s:null,a:' opacity=".8"'})),path(TIER2,'none'),icing(-102,48),
  [-26,0,26].map((x,i)=>F`<rect x="${x-5}" y="-136" width="10" height="34" rx="3" fill="${['#8fd4f5','#ffe27a','#a678f0'][i]}" stroke="${C.ink}" stroke-width="4"/>`+flame(x,-140,t,i*.3)).join(''),
  face(Object.assign({y:-30,k:.8,gap:26},o.face)));
const milad=t=>{const b=A(S(t));
  return balloon({x:262+5*S(t),y:112,k:.62,r:6*S(t),fill:K.mug,dark:K.mugD,light:K.mugL,face:null,string:'M0,0 C-10,24 12,44 0,110'})+balloon({x:52+5*S(t,1,.5),y:104,k:.58,r:-6*S(t),face:null,string:'M0,0 C10,24 -12,44 0,120'})
    +cake(t,{x:160,y:192-4*b,k:.9,face:{eyes:'happy',mouth:'open'}})+two('عيد ميلاد','سعيد',200,128,W1,GOLD)};

const alf=t=>{const q=Math.min(1,t/.2),pop=t<.2?q:1,open=t<.2?0:Math.min(1,(t-.2)/.15);
  return confetti(t,[[34,.15,K.ribbon,0],[70,.55,C.moon,2],[110,.35,K.book,1],[150,.8,K.pink,0],[196,.05,K.green,2],[240,.45,C.moon,0],[282,.7,K.mug,1]])
    +burst(160,96,t<.2?0:Math.min(1,(t-.2)/.5),C.moon,12,90)
    +gift({x:160,y:244,k:.92,sq:.06*(1-pop),face:{eyes:open?'laugh':'closed',mouth:open?'big':'small'},lid:[0,-40*open,-22*open],armL:'M-56,-64 Q-86,-80 -90,-110',handL:[-90,-112],armR:'M56,-64 Q86,-80 90,-110',handR:[90,-112]})
    +word('ألف مبروك',160,316,238,GOLD)};

const CAPTOP='M0,-22 L60,0 L0,22 L-60,0 Z';
const gradcap=(k,r)=>at(0,0,{k,r},path('M-30,6 L-30,30 Q0,42 30,30 L30,6 Z',K.black,{w:4.6}),path(CAPTOP,K.black,{w:4.6}),line('M-48,-4 L-20,-14',C.white,3,' opacity=".35"'),circle(0,0,5,C.gold,{w:3}),line('M0,0 L46,10 L46,36',C.gold,4)+circle(46,40,5,C.gold,{w:3}));
const scroll=at(0,0,{r:-20},F`<rect x="-34" y="-10" width="68" height="20" rx="10" fill="${K.page}" stroke="${C.ink}" stroke-width="4.4"/>`,line('M-4,-10 L-4,10 M4,-10 L4,10',K.ribbon,4));
const takharruj=t=>{const q=(t+.5)%1,h=4*q*(1-q);
  return at(214,176-150*h,{r:q*360},gradcap(1.05,0))+tw(60,60,11,t,.1)+tw(280,40,10,t,.6)
    +book({x:118,y:262,k:.8,face:{eyes:'happy',mouth:'big'},armL:'M-58,-100 Q-84,-116 -88,-146',handL:[-88,-148],armR:'M62,-100 Q96,-118 112,-150',handR:[112,-152],front:at(-96,-152,{},scroll)})
    +word('مبروك التخرج',160,316,262,GOLD)};

const FLAG='M0,0 C30,-8 60,8 90,0 C120,-8 150,8 180,0 L180,96 C150,104 120,88 90,96 C60,104 30,88 0,96 Z';
const wave=(t)=>{const sh=(x,y)=>y+6*Math.sin(TAU*(t+x/180));const pts=(y)=>[...Array(10)].map((_,i)=>{const x=i*20;return `${x},${sh(x,y).toFixed(1)}`}).join(' L');
  const band=(y0,y1,c)=>path(`M${pts(y0)} L${[...Array(10)].map((_,i)=>{const x=180-i*20;return `${x},${sh(x,y1).toFixed(1)}`}).join(' L')} Z`,c,{s:null});
  const all=`M${pts(0)} L${[...Array(10)].map((_,i)=>{const x=180-i*20;return `${x},${sh(x,96).toFixed(1)}`}).join(' L')} Z`;
  return band(0,32,K.uaeGreen)+band(32,64,C.white)+band(64,96,K.black)+band(0,96,'none')+path(`M0,${sh(0,0).toFixed(1)} L48,${sh(48,0).toFixed(1)} L48,${sh(48,96).toFixed(1)} L0,${sh(0,96).toFixed(1)} Z`,K.uaeRed,{s:null})+path(all,'none',{w:5})};
const ittihad=t=>{
  return at(104,40,{},line('M0,0 L0,196',C.ink,13)+line('M0,0 L0,196',K.metalD,5)+circle(0,-4,8,C.gold,{w:4}),at(4,6,{k:.9},wave(t)))
    +burst(262,150,(t*1.5)%1,K.uaeGreen,10,34)+burst(40,70,(t*1.5+.5)%1,K.uaeRed,10,30)
    +gift({x:168,y:262,k:.7,face:{eyes:'happy',mouth:'open'},armL:'M-56,-64 Q-80,-84 -92,-92',handL:[-92,-94],armR:'M56,-64 Q80,-58 82,-38',handR:[82,-36]})
    +word('عيد الاتحاد',160,316,226,W1)};

const firework=(x,y,q,c,n=12,r=62)=>q<=0||q>=1?'':(q<.25?line(F`M${x},${y+120*(1-q/.25)} L${x},${y+100*(1-q/.25)+16}`,c,5):[...Array(n)].map((_,i)=>{const a=i*TAU/n,p=(q-.25)/.75,d=r*Math.sqrt(p),o=1-p*p;return line(F`M${(x+d*.55*Math.cos(a)).toFixed(1)},${(y+d*.55*Math.sin(a)).toFixed(1)} L${(x+d*Math.cos(a)).toFixed(1)},${(y+d*Math.sin(a)).toFixed(1)}`,c,6.5,F` opacity="${o.toFixed(2)}"`)}).join(''));
const sana=t=>{
  return firework(86,82,t%1,K.pink)+firework(236,62,(t+.35)%1,K.orange,14,70)+firework(170,130,(t+.7)%1,K.mug,10,48)
    +balloon({x:70,y:226,k:.5,face:{eyes:'happy',mouth:'open'},string:'M0,0 C-6,14 6,26 0,40'})+gift({x:250,y:262,k:.56,face:{eyes:'laugh',mouth:'big'},armL:'M-56,-64 Q-80,-80 -84,-104',handL:[-84,-106],armR:'M56,-64 Q80,-80 84,-104',handR:[84,-106]})
    +tw(160,30,10,t,.5)+word('سنة سعيدة',160,316,240,GOLD)};

const flower=(x,y,k,r,c)=>at(x,y,{k,r},[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-11,8.5,10.5,c,{w:4}))).join('')+[0,72,144,216,288].map(a=>at(0,0,{r:a},oval(0,-10,6,8,c,{s:null}))).join('')+circle(0,0,6.5,C.moon,{w:3.4}));
const HB='M0,18 C-26,0 -22,-20 -9,-20 C-3,-20 0,-15 0,-12 C0,-15 3,-20 9,-20 C22,-20 26,0 0,18 Z';
const salama=t=>{const b=S(t);
  const bunch=at(0,0,{r:6*b},line('M0,0 L-10,-46 M0,0 L10,-44 M0,0 L2,-58',C.leafD,5),flower(-12,-48,.9,12*b,K.pink),flower(14,-46,.85,-12*b,C.moon),flower(2,-64,.95,8*b,K.ribbon),path('M-16,-8 L16,-8 L6,14 L-6,14 Z',K.book,{w:4}));
  return at(246+5*S(t),100+5*S(t,1,.3),{r:6*S(t)},line('M0,20 C-8,44 10,60 -4,110',C.ink,3.6),at(0,0,{k:2.4},path(HB,K.pink,{w:2.2})),line('M-30,-22 Q-26,-34 -14,-38',C.white,6,' opacity=".75"'))
    +gift({x:140,y:206,k:.74,face:{eyes:'happy',mouth:'open'},armL:'M-56,-64 Q-80,-70 -84,-90',handL:[-84,-92],armR:'M56,-64 Q84,-70 88,-94',handR:[88,-96],front:at(-84,-96,{k:1.1},bunch)})
    +two('الحمد لله','على السلامة',184,244)};

const rattle=(r)=>at(0,0,{r},line('M0,0 L0,70',C.ink,16)+line('M0,0 L0,70','#8fd4f5',8),circle(0,78,12,'none',{w:12,s:C.ink}),circle(0,78,12,'none',{w:6,s:K.pink}),
  circle(0,-26,34,'#fff4f7'),path('M-34,-26 A34,34 0 0 1 34,-26 Z','#8fd4f5',{s:null}),circle(0,-26,34,'none'),[-16,0,16].map(x=>circle(x,-30,5,C.moon,{w:3})).join(''),line('M-20,-44 Q-16,-52 -6,-54',C.white,5));
const mawlud=t=>{const sh=18*S(t,3);
  return tw(54,50,11,t,0,K.pink)+tw(276,70,12,t,.5,'#8fd4f5')+tw(70,170,8,t,.3,C.moon)
    +heart(262,170-8*A(S(t)),.7,K.pink)+heart(58,120-8*A(S(t,1,.5)),.5,'#8fd4f5')
    +at(160,118,{k:1.25},rattle(sh))+line('M100,70 q-10,6 -12,16 M218,70 q10,6 12,16',C.ink,5,F` opacity="${(.3+.7*A(S(t,3))).toFixed(2)}"`)
    +word('مبروك المولود',160,316,270,{fill:'#c9ecff',under:'#7fb8d8'})};

const ENV='M-70,-96 L70,-96 L70,-4 L-70,-4 Z';
const dawa=t=>{const q=Math.min(1,t/.4),up=60*(t<.4?q:1)+4*S(t,2)*(t>.4),open=Math.min(1,t/.15);
  const card=at(0,-60-up,{},F`<rect x="-52" y="-40" width="104" height="72" rx="8" fill="${K.page}" stroke="${C.ink}" stroke-width="4.6"/>`,heart(0,-8,1.05,K.ribbon,4.4),line('M-34,24 L34,24',K.pageD,4));
  const flap=open<.5?path(F`M-70,-96 L0,${(-44+100*open).toFixed(1)} L70,-96 Z`,'#ffd9a8'):path(F`M-70,-96 L0,${(-96-80*(open-.5)).toFixed(1)} L70,-96 Z`,'#ffd9a8');
  return tw(48,60,11,t,.2)+tw(272,48,12,t,.7)+at(160,194,{k:.86},open>=.5?flap:'',path(ENV,'#ffd9a8'),card,path('M-70,-96 L0,-40 L70,-96 L70,-4 L-70,-4 Z','#ffe9c9'),path('M-70,-4 L-10,-50 M70,-4 L10,-50','none',{w:4}),open<.5?flap:'',
      face({y:-30,k:.8,gap:24,eyes:'happy',mouth:'open'}))
    +two('شكرًا','على الدعوة',96,206)};

export default {
  eid:{draw:eid,still:.25,n:14,ms:120}, kulaam:{draw:kulaam,still:.1,n:14,ms:120}, milad:{draw:milad,still:.2,n:12,ms:110}, alf:{draw:alf,still:.6,n:12,ms:115},
  takharruj:{draw:takharruj,still:.5,n:14,ms:90}, ittihad:{draw:ittihad,still:.2,n:14,ms:100}, sana:{draw:sana,still:.5,n:16,ms:100}, salama:{draw:salama,still:.2,n:14,ms:120},
  mawlud:{draw:mawlud,still:.1,n:12,ms:90}, dawa:{draw:dawa,still:.7,n:14,ms:110}
};
