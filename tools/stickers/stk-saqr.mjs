/* The pack «الصقر الصغير», in the Chibi way: a small falcon with a big head and a small body, big eyes, a thick dark line and clean colours.
   Its names are in addons/stk-saqr/<version>/pack.json, render.mjs turns the drawings into pictures, sounds.json beside them holds the sounds. */
import {F,at,S,A,TAU,pen,clip,seg,ease,pop} from './style.mjs';
const INK='#2b1a10',P=pen(INK,7);
const K={brown:'#b5753f',brownD:'#8c5328',brownL:'#d69a5e',cream:'#fff3dc',creamD:'#f2dcb4',beak:'#ffc53d',beakD:'#e29a1a',eye:'#241309',ring:'#ffd24a',
  blush:'#ff9a86',tear:'#5cc4f5',tearL:'#d2f0ff',heart:'#ff4d6d',heartD:'#d12f52',pink:'#ff8fb1',sky:'#8fd4f5',gold:'#ffc93c',goldD:'#e09a1e',green:'#35b45a',
  red:'#ef4b57',blue:'#3f83e6',purple:'#a678f0',white:'#ffffff',night:'#2c3e7b',moon:'#ffe27a',mouth:'#7c1f1a',tongue:'#f2766b'};

const heart=(x,y,k,fill=K.heart,w=6)=>at(x,y,{k},P.path('M0,18 C-26,0 -22,-20 -9,-20 C-3,-20 0,-15 0,-12 C0,-15 3,-20 9,-20 C22,-20 26,0 0,18 Z',fill,{w:w/k})+P.line('M-13,-9 Q-12,-14 -8,-14',3.6/k,K.white,' opacity=".9"'));
const spark=(x,y,r,fill=K.gold)=>P.path(F`M${x},${y-r} Q${x+r*.16},${y-r*.16} ${x+r},${y} Q${x+r*.16},${y+r*.16} ${x},${y+r} Q${x-r*.16},${y+r*.16} ${x-r},${y} Q${x-r*.16},${y-r*.16} ${x},${y-r} Z`,fill,{w:4});
const drop=(x,y,k=1,r=0)=>at(x,y,{k,r},P.path('M0,-14 C8,-4 10,1 10,6 A10,10 0 0 1 -10,6 C-10,1 -8,-4 0,-14 Z',K.tear,{w:4.5})+P.line('M-4,6 Q-3,10 1,11',2.8,K.tearL));
const tw=(x,y,r,t,p,c)=>spark(x,y,r*(.55+.45*A(S(t,1,p))),c);

/* ---------- the falcon ----------
   Its middle at x, its feet on y. Its eyes are where the guide of «ملصقاتي» puts them. eyes, beak, wings, cheeks: what it feels.
   wingL, wingR: how far each wing turns, from hanging down (0) to up (180). hold: drawn in its wings */
const HEAD='M160,52 C214,50 262,86 262,140 C262,196 216,222 160,222 C104,222 58,196 58,140 C58,86 106,50 160,52 Z';
const MASK='M160,150 C150,120 128,104 104,110 C80,118 72,150 80,176 C92,206 124,216 160,216 C196,216 228,206 240,176 C248,150 240,118 216,110 C192,104 170,120 160,150 Z';
const STRIPE='M66,136 C80,140 90,152 92,170 C93,184 88,196 80,200 C72,190 64,170 66,136 Z';
const WING='M0,0 C-20,2 -34,26 -30,54 L-20,48 L-17,62 L-8,52 L-2,62 C10,42 14,14 0,0 Z';
export function falcon(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,eyes='open',beak='closed',wingL=20,wingR=20,blush=1,look=[0,0],tuft=0,front='',behind='',feet=1}=o;
  const eye=(sx)=>{const ex=160+sx*44,ey=142;
    if(eyes==='happy')return P.line(F`M${ex-16},${ey+6} Q${ex},${ey-16} ${ex+16},${ey+6}`,8);
    if(eyes==='closed')return P.line(F`M${ex-16},${ey-2} Q${ex},${ey+12} ${ex+16},${ey-2}`,7);
    if(eyes==='cry')return P.line(sx<0?F`M${ex-14},${ey-12} L${ex+10},${ey} L${ex-14},${ey+12}`:F`M${ex+14},${ey-12} L${ex-10},${ey} L${ex+14},${ey+12}`,7);
    if(eyes==='heart')return heart(ex,ey+2,1.02,K.heart,6);
    if(eyes==='sleepy')return P.line(F`M${ex-16},${ey+2} L${ex+16},${ey+2}`,7)+P.line(F`M${ex-14},${ey+2} Q${ex},${ey+12} ${ex+14},${ey+2}`,4);
    const ball=P.oval(ex,ey,21,25,K.ring,{w:5})+P.oval(ex+look[0]*3,ey+1+look[1]*3,16,20,K.eye,{s:null})+circle2(ex-6+look[0]*3,ey-8+look[1]*3,7.5,K.white)+circle2(ex+6+look[0]*3,ey+8+look[1]*3,3.4,K.white);
    if(eyes==='angry')return ball+P.line(sx<0?F`M${ex-22},${ey-34} L${ex+20},${ey-22}`:F`M${ex+22},${ey-34} L${ex-20},${ey-22}`,8);
    if(eyes==='sad')return ball+P.line(sx<0?F`M${ex-20},${ey-26} L${ex+16},${ey-36}`:F`M${ex+20},${ey-26} L${ex-16},${ey-36}`,6);
    if(eyes==='wink'&&sx>0)return P.line(F`M${ex-16},${ey+6} Q${ex},${ey-16} ${ex+16},${ey+6}`,8);
    return ball};
  const circle2=(cx,cy,rr,fill)=>F`<circle cx="${cx}" cy="${cy}" r="${rr}" fill="${fill}"/>`;
  let bk;
  if(beak==='open'||beak==='wail'){const w=beak==='wail';
    bk=P.path(w?'M142,176 Q160,166 178,176 Q180,204 160,210 Q140,204 142,176 Z':'M146,176 Q160,170 174,176 Q174,196 160,200 Q146,196 146,176 Z',K.mouth,{w:5})
      +clip(w?'M142,176 Q160,166 178,176 Q180,204 160,210 Q140,204 142,176 Z':'M146,176 Q160,170 174,176 Q174,196 160,200 Q146,196 146,176 Z',F`<ellipse cx="160" cy="${w?206:198}" rx="12" ry="8" fill="${K.tongue}"/>`)
      +P.path('M144,162 Q160,150 176,162 Q174,174 160,180 Q146,174 144,162 Z',K.beak,{w:5.5})}
  else if(beak==='smile')bk=P.path('M144,158 Q160,146 176,158 Q177,174 163,188 Q158,193 156,186 Q151,174 144,158 Z',K.beak,{w:5.5})+P.line('M140,184 Q150,192 158,186 M162,186 Q170,192 180,184',4.5);
  else if(beak==='pout')bk=P.path('M146,164 Q160,154 174,164 Q172,176 160,188 Q148,176 146,164 Z',K.beak,{w:5.5})+P.line('M146,198 Q160,190 174,198',4.5);
  else bk=P.path('M144,158 Q160,146 176,158 Q177,174 163,190 Q158,195 156,188 Q151,174 144,158 Z',K.beak,{w:5.5})+P.line('M158,180 Q163,182 166,178',3,K.beakD);
  bk+=P.line('M152,160 Q160,156 168,160',3,K.white,' opacity=".75"');
  const wing=(sx,ang)=>at(160+sx*46,230,{r:-sx*ang,kx:sx,ky:1},P.path(WING,K.brownD)+P.line('M-6,14 Q-14,30 -14,44',3.5,K.brownL,' opacity=".8"'));
  const feetS=feet?[-1,1].map(s=>at(160+s*22,284,{},P.path('M-12,0 L-14,10 M0,0 L0,12 M12,0 L14,10','none',{w:6})+P.path('M-10,-10 L10,-10 L12,2 L-12,2 Z',K.beak,{w:5}))).join(''):'';
  const body=P.path('M104,236 C100,200 126,186 160,186 C194,186 220,200 216,236 C214,270 190,286 160,286 C130,286 106,270 104,236 Z',K.brown)
    +clip('M104,236 C100,200 126,186 160,186 C194,186 220,200 216,236 C214,270 190,286 160,286 C130,286 106,270 104,236 Z',P.oval(160,250,40,44,K.cream,{s:null}),
      [[-14,232],[14,232],[0,248],[-18,258],[18,258],[0,268]].map(([dx,dy])=>P.path(F`M${160+dx-5},${dy} Q${160+dx},${dy+7} ${160+dx+5},${dy}`,'none',{w:3.5,s:K.brownL})).join(''))
    +P.path('M104,236 C100,200 126,186 160,186 C194,186 220,200 216,236 C214,270 190,286 160,286 C130,286 106,270 104,236 Z','none');
  const tail=P.path('M140,276 L130,300 L148,292 L160,304 L172,292 L190,300 L180,276 Z',K.brownD,{w:6});
  const tufts=at(160,56,{r:tuft},P.path('M-4,4 C-8,-14 -2,-26 6,-30 C4,-20 8,-10 8,4 Z',K.brownD,{w:5})+P.path('M2,4 C6,-10 16,-16 24,-14 C16,-8 14,0 14,6 Z',K.brownD,{w:5}));
  const head=P.path(HEAD,K.brown)+clip(HEAD,P.path(MASK,K.cream,{s:null}),P.path(STRIPE,K.brownD,{s:null}),at(320,0,{kx:-1,ky:1},P.path(STRIPE,K.brownD,{s:null})),P.path('M60,150 C58,96 104,62 150,56 C112,70 84,98 80,138 Z',K.brownL,{s:null,a:' opacity=".5"'}),
    P.path('M262,150 C262,200 216,222 160,222 L240,222 L270,150 Z',K.creamD,{s:null,a:' opacity=".5"'}))+P.path(HEAD,'none');
  const cheeks=blush?P.oval(100,178,14,8,K.blush,{s:null,a:F` opacity="${.8*blush}"`})+P.oval(220,178,14,8,K.blush,{s:null,a:F` opacity="${.8*blush}"`}):'';
  return at(x,y,{r,k},at(0,0,{kx:1+sq*.5,ky:1-sq},at(-160,-292,{},behind,tail,feetS,body,wing(-1,wingL),wing(1,wingR),tufts,head,cheeks,eye(-1),eye(1),bk,front)));
}

/* ---------- the stickers ---------- */
// It cries, with two rivers of tears and its beak open (the motion cry)
const yabki=t=>{const sh=2.5*S(t,6),q=(t*2)%1;
  const river=sx=>{const x0=160+sx*44;return P.path(F`M${x0-10},${160} C${x0-14},200 ${x0+sx*40},226 ${x0+sx*70},${250+6*S(t,2)} L${x0+sx*86},${238+6*S(t,2)} C${x0+sx*54},222 ${x0+10},200 ${x0+10},160 Z`,K.tear,{w:5})
    +P.line(F`M${x0-2},${172} C${x0-2},200 ${x0+sx*34},222 ${x0+sx*62},${240+6*S(t,2)}`,3.2,K.tearL,' opacity=".9"')
    +[0,.33,.66].map(p=>{const z=(q+p)%1;return drop(x0+sx*(78+30*z),244+6*S(t,2)+z*40-60*z*(1-z),.8*(1-z*.5),sx*40*z)}).join('')};
  return at(sh,0,{},falcon({eyes:'cry',beak:'wail',wingL:30+10*S(t,3),wingR:30+10*S(t,3,.5),blush:1.3})+river(-1)+river(1))};

// It laughs, rocking, tears of joy flying off
const yadhak=t=>{const q=(t*2)%1,b=A(S(t,2));
  return falcon({y:292-10*b,r:6*S(t,2),sq:.04*S(t,4),eyes:'happy',beak:'wail',wingL:60+30*b,wingR:60+30*b})
    +[-1,1].map(s=>drop(160+s*(74+54*q),150-40*q+90*q*q,.8,s*50*q)).join('')};

// Hello: one wing waves
const marhaba=t=>{const w=30*S(t,2);
  return falcon({eyes:'happy',beak:'smile',wingL:20,wingR:150+w,tuft:4*S(t,2)})+tw(262,70,12,t,0,K.gold)+tw(286,120,8,t,.5,K.gold)};

// Thank you: it bows, a heart in its wings
const shukran=t=>{const b=ease(seg(t,0,.35))*(1-ease(seg(t,.6,.95)));
  return at(160,292,{r:0},at(-160,-292,{},falcon({r:-10*b,x:160-8*b,eyes:'happy',beak:'smile',wingL:95,wingR:95,front:at(160,244,{},heart(0,0,1.15+.08*S(t,3)))})))
    +tw(60,80,10,t,.2,K.pink)+tw(270,64,12,t,.6,K.pink)};

// Love: hearts float up around it
const ahibbuk=t=>{const hs=[[40,0],[282,.33],[52,.66],[270,.9]].map(([x,p])=>{const q=(t+p)%1;return at(x+10*S(q,1),250-190*q,{k:.5+.4*q,op:q<.8?1:1-(q-.8)/.2},heart(0,0,1))}).join('');
  return falcon({eyes:'heart',beak:'smile',wingL:40+6*S(t,2),wingR:40+6*S(t,2,.5),blush:1.4,sq:.02*S(t,2)})+hs};

// Sleepy: it nods, with z z z
const naasan=t=>{const nod=6*Math.max(0,S(t)),zs=[0,.33,.66].map(p=>{const q=(t+p)%1;return at(262+20*q,150-80*q,{k:.45+.45*q,op:q<.7?1:1-(q-.7)/.3,r:-10},P.path('M-12,-12 L12,-12 L-12,12 L12,12','none',{w:11})+P.path('M-12,-12 L12,-12 L-12,12 L12,12','none',{w:5,s:K.white}))}).join('');
  return falcon({r:nod,eyes:'sleepy',beak:'closed',wingL:10,wingR:10,blush:.8})+zs};

// Angry: red, steam out of its head, it stamps
const ghadban=t=>{const q=(t*2)%1,st=A(S(t,2)),puff=s=>{const z=(q+(s>0?.5:0))%1;return at(160+s*(96+20*z),70-30*z,{k:.6+.6*z,op:1-z},P.circle(0,0,14,K.white,{w:5})+P.circle(s*14,6,10,K.white,{w:5}))};
  return puff(-1)+puff(1)+falcon({y:292-6*st,eyes:'angry',beak:'pout',wingL:100,wingR:100,blush:0,sq:.03*st})
    +at(248,72,{k:1+.2*st},P.path('M-14,-6 Q-4,-4 -6,-14 M6,-14 Q4,-4 14,-6 M14,6 Q4,4 6,14 M-6,14 Q-4,4 -14,6','none',{w:6,s:K.red}))};

// OK: a wing with a thumb is not a falcon's, so it gives a wink and a shining tick
const tamam=t=>{const z=pop(seg(t,0,.3));
  return falcon({x:140,eyes:'wink',beak:'smile',wingL:20,wingR:110+8*S(t,2)})
    +at(252,100,{k:.2+.8*z,r:-10+6*S(t,2)},P.circle(0,0,34,K.green),P.line('M-16,0 L-4,13 L17,-12',16),P.line('M-16,0 L-4,13 L17,-12',8,K.white))+tw(282,52,9,t,.3,K.gold)};

// Congratulations: confetti and a party horn
const mabrook=t=>{const bits=[[40,.1,K.red,0],[80,.6,K.gold,1],[120,.3,K.blue,0],[210,.5,K.green,1],[250,.2,K.pink,0],[290,.8,K.purple,1]].map(([x,p,c,s])=>{const q=(t+p)%1;return at(x+8*S(q,2),-10+q*300,{r:q*540+x},s?P.circle(0,0,7,c,{w:3}):F`<rect x="-8" y="-4" width="16" height="8" rx="2" fill="${c}" stroke="${INK}" stroke-width="3"/>`)}).join('');
  const horn=at(212,178,{r:-30},P.path('M0,-8 L56,-22 L56,22 L0,8 Z',K.gold,{w:5})+P.line('M14,-10 L14,10 M30,-14 L30,14 M44,-18 L44,18',4,K.red));
  return bits+falcon({eyes:'happy',beak:'open',wingL:150+10*S(t,4),wingR:100,blush:1.3,y:292-6*A(S(t,2))})+horn};

// On my way: it flies, fast, lines behind it
const tariq=t=>{const b=8*S(t,2);
  return [0,1,2].map(i=>P.line(F`M${20+i*8},${120+i*40} L${70+i*4},${120+i*40}`,6,INK,F` opacity="${(.35+.2*A(S(t,2,i*.2))).toFixed(2)}"`)).join('')
    +at(0,b,{},falcon({x:176,r:12,eyes:'open',look:[1,0],beak:'smile',wingL:120+40*S(t,4),wingR:120+40*S(t,4),feet:0}))};

export default {
  yabki:{draw:yabki,still:.2,n:11,ms:110}, yadhak:{draw:yadhak,still:.25,n:12,ms:80}, marhaba:{draw:marhaba,still:.25,n:12,ms:100}, shukran:{draw:shukran,still:.5,n:11,ms:120},
  ahibbuk:{draw:ahibbuk,still:.2,n:11,ms:130}, naasan:{draw:naasan,still:.25,n:14,ms:130}, ghadban:{draw:ghadban,still:.25,n:12,ms:90}, tamam:{draw:tamam,still:.5,n:12,ms:100},
  mabrook:{draw:mabrook,still:.3,n:14,ms:100}, tariq:{draw:tariq,still:.25,n:12,ms:80}
};
