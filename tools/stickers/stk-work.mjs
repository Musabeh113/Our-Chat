/* The pack «ملصقات العمل»: the laptop and the mug, for a team, a meeting or a task. Its names and words are in
   addons/stk-work/<version>/pack.json, render.mjs turns the drawings into pictures, and sounds.json beside them holds their sounds. */
import {C,TAU,F,line,circle,oval,path,at,star,spark,heart,word,puff} from './draw.mjs';
import {K,clipTo,laptop,mug,steam,glow,confetti,burst} from './kit.mjs';
const S=(t,k=1,p=0)=>Math.sin(TAU*(t*k+p)),A=Math.abs;
const tw=(x,y,r,t,p,c=C.moon)=>spark(x,y,r*(.55+.45*A(S(t,1,p))),c,{w:3.4});
const W1={fill:C.cream,under:C.creamD};
// A hand with its thumb up, the colour of the one who holds it
const thumb=(x,y,k,r,fill=K.mug,dark=K.mugD)=>at(x,y,{k,r},path('M-17,-5 C-10,-12 -6,-22 -8,-35 C-9,-45 7,-46 10,-34 C11,-26 9,-19 7,-13 L18,-13 C26,-13 26,-3 21,-1 C27,2 25,11 20,12 C23,17 19,23 14,23 C14,29 9,31 4,31 L-9,31 C-14,31 -17,28 -17,24 Z',fill,{w:4.6}),line('M21,-1 L10,-1 M20,12 L10,12 M14,23 L8,23',dark,3.2));

const sabah=t=>{const up=4*S(t),rays=[...Array(10)].map((_,i)=>at(236,70+up,{r:i*36+t*36},path('M-7,-50 L0,-70 L7,-50 Z',K.orange,{w:4}))).join('');
  return rays+circle(236,70+up,40,'#ffc93c',{w:5})+line('M212,58 Q216,44 230,38','#ffe9a0',7)
    +steam(112,92,t,1)+mug({x:112,y:240,k:.9,r:-3+3*S(t),face:{eyes:t%.5<.06?'closed':'happy',mouth:'open'},armL:F`M-44,-90 Q-70,-110 ${-74+3*S(t,2)},-140`,handL:[-74+3*S(t,2),-142],armR:null})
    +word('صباح النشاط',160,316,270,{fill:'#ffd34d',under:'#e8a01f'})};

const phones=line('M-64,-178 Q0,-250 64,-178',C.ink,14)+line('M-64,-178 Q0,-250 64,-178',K.black,6)+[-1,1].map(s=>F`<rect x="${s*76-11}" y="-168" width="22" height="40" rx="9" fill="${K.black}" stroke="${C.ink}" stroke-width="4.6"/>`).join('')+line('M-74,-134 Q-66,-96 -34,-96',C.ink,9)+line('M-74,-134 Q-66,-96 -34,-96',K.black,4)+circle(-32,-96,7,K.black,{w:4});
const ijtima=t=>{const talk=S(t,4)>0,dots=[0,1,2].map(i=>circle(228+i*22,82,6,C.ink,{s:null,a:F` opacity="${(.3+.7*A(S(t,1,-i*.15))).toFixed(2)}"`})).join('');
  return path('M196,48 L310,48 Q318,48 318,56 L318,108 Q318,116 310,116 L232,116 L214,134 L218,116 L196,116 Q188,116 188,108 L188,56 Q188,48 196,48 Z',C.white,{w:5})+dots
    +laptop({x:138,y:270,k:.96,face:{eyes:'open',look:[.6,0],mouth:talk?'open':'smile'},front:phones})+word('في اجتماع',160,316,236,W1)};

const CHECK='M-30,-2 L-9,20 L32,-24';
const injaz=t=>{const q=Math.min(1,t/.25),z=t<.25?.5+.6*q:1+.05*S(t,2);
  return confetti(t,[[30,.1,K.ribbon,0],[70,.6,C.moon,1],[110,.3,K.book,2],[220,.5,K.pink,0],[262,.2,K.green,1],[296,.8,C.moon,2]])
    +laptop({x:120,y:268,k:.9,face:{eyes:'laugh',mouth:'big'},armL:'M-80,-40 Q-110,-60 -112,-96',handL:[-112,-98],armR:'M80,-40 Q110,-60 112,-96',handR:[112,-98]})
    +at(250,112,{k:z},circle(0,0,42,K.green),line(CHECK,C.ink,17)+line(CHECK,C.white,9))+word('تم الإنجاز',160,316,228,W1)};

const gear=(x,y,r,rot,fill)=>at(x,y,{r:rot},[...Array(8)].map((_,i)=>at(0,0,{r:i*45},F`<rect x="-7" y="${-r-11}" width="14" height="16" rx="3" fill="${fill}" stroke="${C.ink}" stroke-width="4.4"/>`)).join('')+circle(0,0,r,fill)+circle(0,0,r*.38,C.white,{w:4.4}));
const amal=t=>{const a=S(t,4),b=S(t,4,.5);
  return gear(196,70,26,t*90,K.metal)+gear(244,104,18,-t*90*26/18+12,C.gold)
    +laptop({x:140,y:270,k:.96,face:{eyes:'open',look:[0,.9],mouth:'flat'},armL:F`M-80,-40 Q-70,-20 ${-40},${-36+6*a}`,handL:[-38,-36+6*a],armR:F`M80,-40 Q70,-20 ${40},${-36+6*b}`,handR:[38,-36+6*b]})
    +line('M276,196 q8,-6 10,-14 M282,214 q10,-1 16,-6',C.ink,5,F` opacity="${(.3+.7*A(a)).toFixed(2)}"`)+word('أعمل عليه',160,316,236,W1)};

const muwafiq=t=>{const q=Math.min(1,t/.3),z=t<.3?.6+.5*q:1+.05*S(t,2);
  return mug({x:130,y:256,k:1.02,r:-4,face:{eyes:'wink',mouth:'open'},armR:null,armL:'M-44,-80 Q-64,-74 -66,-56',handL:[-66,-54],front:''})
    +thumb(252,96,1.4*z,8*S(t,2),K.mug,K.mugD)+tw(272,62,11,t,.2)+tw(204,60,8,t,.6)+word('موافق',160,316,150,W1)};

const GLASS='M-34,-50 L34,-50 Q34,-20 6,0 Q34,20 34,50 L-34,50 Q-34,20 -6,0 Q-34,-20 -34,-50 Z';
const hourglass=(t)=>{const s=t,top=1-s,tp=`M${(-30*top).toFixed(1)},${(-46+40*(1-top)).toFixed(1)} L${(30*top).toFixed(1)},${(-46+40*(1-top)).toFixed(1)} L0,-2 Z`;
  return path(GLASS,'#e8f6fb',{w:4.6})+clipTo(GLASS,top>.02?path(tp,C.sand,{s:null}):'',path(F`M-40,50 L40,50 L40,${(46-30*s).toFixed(1)} Q0,${(34-34*s).toFixed(1)} -40,${(46-30*s).toFixed(1)} Z`,C.sand,{s:null}),line('M0,0 L0,46',C.sandD,3))+path(GLASS,'none',{w:4.6})
    +F`<rect x="-44" y="-62" width="88" height="14" rx="6" fill="${C.coffeeL}" stroke="${C.ink}" stroke-width="4.6"/><rect x="-44" y="48" width="88" height="14" rx="6" fill="${C.coffeeL}" stroke="${C.ink}" stroke-width="4.6"/>`};
const lahza=t=>{const flip=t>.85?(t-.85)/.15*180:0;
  return at(246,104,{r:flip+4*S(t,2),k:1},hourglass(t<.85?t/.85:1))
    +mug({x:104,y:264,k:.98,face:{eyes:'open',look:[.8,-.2],mouth:'small'},armL:'M-44,-80 Q-64,-74 -66,-56',handL:[-66,-54],armR:null,front:''})
    +word('لحظة من فضلك',160,316,286,W1)};

const CUP='M-40,-60 L40,-60 C40,-20 24,-2 8,2 L8,24 L24,36 L-24,36 L-8,24 L-8,2 C-24,-2 -40,-20 -40,-60 Z';
const trophy=(k,sh)=>at(0,0,{k},line('M-38,-50 C-70,-50 -66,-10 -30,-12 M38,-50 C70,-50 66,-10 30,-12',C.ink,14)+line('M-38,-50 C-70,-50 -66,-10 -30,-12 M38,-50 C70,-50 66,-10 30,-12',C.gold,6),
  path(CUP,C.gold),clipTo(CUP,path('M14,-70 L60,-70 L60,50 L6,50 Z',C.goldD,{s:null}),line(F`M${-22+sh*.3},-48 Q${-24+sh*.3},-30 ${-16+sh*.3},-16`,C.goldL,6)),path(CUP,'none'),F`<rect x="-34" y="34" width="68" height="18" rx="5" fill="${C.coffeeL}" stroke="${C.ink}" stroke-width="4.6"/>`,star(0,-30,12,C.goldL,{w:3.4}));
const rai=t=>{const b=A(S(t));
  return glow(160,86,70,C.moon,.25+.2*b)+at(160,92-8*b,{r:5*S(t)},trophy(1,24*S(t)))
    +laptop({x:160,y:272,k:.8,face:{eyes:'heart',mouth:'big'},armL:'M-80,-40 Q-110,-70 -60,-140',handL:[-52,-144],armR:'M80,-40 Q110,-70 60,-140',handR:[52,-144]})
    +tw(54,60,13,t,0)+tw(272,58,12,t,.5)+tw(40,160,9,t,.3)+tw(286,170,9,t,.8)+word('عمل رائع',160,316,220,{fill:C.goldL,under:C.goldD})};

const fariq=t=>{const q=(t*2)%1,hit=q<.5?Math.sin(Math.PI*q*2):0,lx=-6*hit;
  return burst(170,100,q<.5?0:(q-.5)*2,C.moon,10,56)+(hit<.6?spark(172,92,22*(1-hit),C.moon,{w:3.6}):'')
    +laptop({x:92,y:270,k:.74,face:{eyes:'happy',mouth:'open'},armR:F`M80,-40 Q118,-90 ${105+lx},-214`,handR:[105+lx,-216]})
    +mug({x:236,y:264,k:.92,face:{eyes:'happy',mouth:'open'},armL:F`M-44,-80 Q-80,-100 ${-72-lx},-165`,handL:[-72-lx,-167],armR:null})
    +word('فريق واحد',160,316,234,W1)};

const PLANE='M0,0 L-52,-14 L-36,4 Z M-36,4 L-52,-14 L-40,18 Z';
const milaf=t=>{const q=t,x=120+q*150,y=150-110*q+30*Math.sin(TAU*q),r=-20-30*q;
  const trail=[...Array(6)].map((_,i)=>{const p=Math.max(0,q-i*.05),tx=120+p*150,ty=150-110*p+30*Math.sin(TAU*p);return circle(tx,ty,3.2,C.ink,{s:null,a:F` opacity="${(.6-.1*i).toFixed(2)}"`})}).join('');
  return laptop({x:116,y:272,k:.86,face:{eyes:'happy',mouth:'open'},armR:'M80,-40 Q116,-60 122,-100',handR:[122,-102]})
    +(q>.02?trail+at(x,y,{r,k:1.1},path('M0,0 L-56,-16 L-38,4 Z','#ffffff',{w:4.4})+path('M-38,4 L-56,-16 L-44,22 Z','#dbe4f0',{w:4.4})):'')
    +word('أرسلت الملف',160,316,258,W1)};

const istiraha=t=>{const b=S(t);
  const hs=[0,.5].map(p=>{const q=(t+p)%1;return heart(120+(p?16:-12)+6*S(q),110-q*80,.42+.2*q,K.pink,4.5)}).join('');
  return hs+mug({x:150,y:240,k:1,r:4*b,sq:.02*b,face:{eyes:'closed',mouth:'smile',blush:1.2},armL:'M-44,-80 Q-74,-70 -70,-40',handL:[-70,-38],armR:null})
    +at(254,160,{},circle(0,0,32,C.white),line(F`M0,0 L0,-20 M0,0 L${(14*Math.cos(TAU*t-Math.PI/2)).toFixed(1)},${(14*Math.sin(TAU*t-Math.PI/2)).toFixed(1)}`,C.ink,5),circle(0,0,4,C.ink,{s:null}))
    +word('استراحة قصيرة',160,316,286,W1)};

export default {
  sabah:{draw:sabah,still:.25,n:11,ms:130}, ijtima:{draw:ijtima,still:.1,n:12,ms:110}, injaz:{draw:injaz,still:.5,n:11,ms:120}, amal:{draw:amal,still:.2,n:12,ms:90},
  muwafiq:{draw:muwafiq,still:.6,n:14,ms:100}, lahza:{draw:lahza,still:.5,n:16,ms:120}, rai:{draw:rai,still:.25,n:14,ms:110}, fariq:{draw:fariq,still:.25,n:12,ms:100},
  milaf:{draw:milaf,still:.55,n:16,ms:90}, istiraha:{draw:istiraha,still:.3,n:14,ms:130}
};
