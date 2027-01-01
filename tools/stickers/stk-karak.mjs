/* The pack «كوب الكرك», in the Kawaii way: a cup of karak tea with a sweet face, a soft warm line, warm colours, steam that turns to hearts.
   Its names are in addons/stk-karak/<version>/pack.json, render.mjs turns the drawings into pictures, sounds.json beside them holds the sounds. */
import {F,at,S,A,pen,clip,seg,ease,pop} from './style.mjs';
const INK='#7a4430',P=pen(INK,5);
const K={cup:'#fff7ee',cupD:'#f6dcc8',band:'#ff9fb2',bandD:'#f07b96',tea:'#c98a4d',teaL:'#e6b47a',foam:'#f3d2a4',saucer:'#ffd9a8',saucerD:'#f2b97d',
  heart:'#ff6b8b',heartL:'#ffc2cf',blush:'#ff9db0',sun:'#ffcf5a',sunD:'#ffb03a',sky:'#bfe6ff',moon:'#fff0a8',night:'#5b5ea6',mint:'#9be3c8',lilac:'#cdb4ff',gold:'#ffd25e',white:'#ffffff',mouth:'#a2413b',tongue:'#ff8f8f',biscuit:'#e7a75e',biscuitD:'#c9843d'};
const heart=(x,y,k,fill=K.heart,o={})=>at(x,y,{k,r:o.r||0,op:o.op},P.path('M0,18 C-26,0 -22,-20 -9,-20 C-3,-20 0,-15 0,-12 C0,-15 3,-20 9,-20 C22,-20 26,0 0,18 Z',fill,{w:(o.w||4.5)/k})+(o.shine===0?'':P.line('M-13,-9 Q-12,-14 -8,-14',3.4/k,K.white,' opacity=".9"')));
const spark=(x,y,r,fill=K.gold)=>P.path(F`M${x},${y-r} Q${x+r*.16},${y-r*.16} ${x+r},${y} Q${x+r*.16},${y+r*.16} ${x},${y+r} Q${x-r*.16},${y+r*.16} ${x-r},${y} Q${x-r*.16},${y-r*.16} ${x},${y-r} Z`,fill,{w:3.5});
const tw=(x,y,r,t,p,c)=>spark(x,y,r*(.55+.45*A(S(t,1,p))),c);
// Steam that climbs in two soft waves. hearts: it turns into small hearts at the top
const steam=(t,x=160,y=112,hearts=1,k=1)=>[-1,1].map((s,i)=>{const q=(t+i*.5)%1,o=Math.sin(Math.PI*q),yy=y-q*60*k;
  return hearts&&q>.45?heart(x+s*18*k+6*S(q),yy-10,(.32+.25*q)*k,K.heartL,{op:o.toFixed(2),shine:0,w:3.5}):at(0,0,{op:(.95*o).toFixed(2)},P.line(F`M${x+s*18*k},${yy+10} q${8*k},${-9*k} 0,${-18*k} q${-8*k},${-9*k} 0,${-18*k}`,11*k),P.line(F`M${x+s*18*k},${yy+10} q${8*k},${-9*k} 0,${-18*k} q${-8*k},${-9*k} 0,${-18*k}`,5*k,K.white))}).join('');

/* ---------- the cup ----------
   Its middle at x, the bottom of its saucer on y. eyes and mouth: what it feels. armL, armR: small arms from its sides. tea: how full, 0 to 1 */
const CUP='M88,132 L232,132 C231,196 214,256 160,258 C106,256 89,196 88,132 Z';
export function cup(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,eyes='open',mouth='w',blush=1,look=[0,0],tea=1,armL='M92,180 Q70,188 72,208',armR=null,handL=[72,210],handR=null,saucer=1,front='',behind='',hat=''}=o;
  const e=(sx)=>{const ex=160+sx*32,ey=186;
    if(eyes==='heart')return heart(ex,ey,.9,K.heart,{w:4.5});
    if(eyes==='happy')return P.line(F`M${ex-11},${ey+4} Q${ex},${ey-9} ${ex+11},${ey+4}`,5.5);
    if(eyes==='closed')return P.line(F`M${ex-11},${ey-2} Q${ex},${ey+8} ${ex+11},${ey-2}`,5);
    if(eyes==='tired')return P.line(F`M${ex-11},${ey+2} L${ex+11},${ey+2}`,5)+P.line(F`M${ex-9},${ey+2} Q${ex},${ey+9} ${ex+9},${ey+2}`,3);
    if(eyes==='wink'&&sx>0)return P.line(F`M${ex-11},${ey+4} Q${ex},${ey-9} ${ex+11},${ey+4}`,5.5);
    const big=eyes==='shiny';
    return P.oval(ex+look[0]*2,ey+look[1]*2,big?12:9.5,big?14:11.5,'#4a2416',{s:null})+F`<circle cx="${ex-3.5+look[0]*2}" cy="${ey-5+look[1]*2}" r="${big?5.2:4}" fill="#fff"/><circle cx="${ex+4+look[0]*2}" cy="${ey+4+look[1]*2}" r="${big?2.6:1.8}" fill="#fff"/>`
      +(big?F`<path d="M${ex-10},${ey+9} Q${ex},${ey+15} ${ex+10},${ey+9}" fill="none" stroke="#bfe6ff" stroke-width="3" stroke-linecap="round"/>`:'');};
  let m='';
  if(mouth==='w')m=P.line('M148,204 Q154,212 160,204 Q166,212 172,204',4.2);
  else if(mouth==='smile')m=P.line('M150,204 Q160,214 170,204',4.5);
  else if(mouth==='open')m=P.path('M148,202 Q160,206 172,202 Q171,220 160,220 Q149,220 148,202 Z',K.mouth,{w:4})+clip('M148,202 Q160,206 172,202 Q171,220 160,220 Q149,220 148,202 Z',F`<ellipse cx="160" cy="220" rx="8" ry="6" fill="${K.tongue}"/>`);
  else if(mouth==='o')m=P.oval(160,210,6,7.5,K.mouth,{w:4});
  else if(mouth==='pout')m=P.line('M150,212 Q155,206 160,210 Q165,206 170,212',4.2);
  else if(mouth==='sleep')m=P.line('M154,208 Q160,212 166,208',3.8);
  const cheeks=blush?P.oval(116,204,11,7,K.blush,{s:null,a:F` opacity="${.85*blush}"`})+P.oval(204,204,11,7,K.blush,{s:null,a:F` opacity="${.85*blush}"`}):'';
  const handle=P.path('M226,150 C262,146 266,206 222,212 L220,196 C246,192 244,162 228,166 Z',K.cup,{w:5});
  const hearts=[[112,160],[208,160],[160,240]].map(([hx,hy])=>heart(hx,hy,.28,K.band,{w:3,shine:0})).join('');
  const body=P.path(CUP,K.cup)+clip(CUP,P.path('M196,120 C206,180 196,236 166,262 L240,262 L240,120 Z',K.cupD,{s:null}),F`<rect x="80" y="144" width="160" height="12" fill="${K.band}"/>`,hearts)+P.path(CUP,'none');
  const level=132+(1-tea)*26,rim=P.oval(160,132,72,15,K.cup)+(tea>0?clip('M92,132 A68,12 0 0 0 228,132 A68,12 0 0 0 92,132 Z',P.oval(160,level+1,66,11,K.tea,{s:null})+P.oval(150,level-1,34,5,K.foam,{s:null,a:' opacity=".9"'})):P.oval(160,134,64,10,K.cupD,{s:null}));
  const arm=(d,h)=>d?P.line(d,15)+P.line(d,6,K.cup)+(h?P.circle(h[0],h[1],7,K.cup,{w:4.5}):''):'';
  const sauc=saucer?P.oval(160,262,96,18,K.saucer)+P.oval(160,258,60,9,K.saucerD,{s:null,a:' opacity=".6"'}):'';
  return at(x,y,{r,k},at(0,0,{kx:1+sq*.5,ky:1-sq},at(-160,-280,{},behind,sauc,handle,body,rim,hat,cheeks,e(-1),e(1),m,arm(armL,handL),arm(armR,handR),front)));
}

/* ---------- the stickers ---------- */
// In love: heart eyes that beat, steam made of hearts (the motion hearteyes)
const hubb=t=>{const b=1+.1*A(S(t,2));
  return steam(t,160,110,1,1.2)+at(160,186,{k:b},at(-160,-186,{},cup({eyes:'heart',mouth:'open',blush:1.4,armL:'M92,180 Q72,176 70,158',handL:[70,156],armR:'M228,184 Q246,176 248,160',handR:[248,158]})))
    +tw(54,96,10,t,0,K.heartL)+tw(270,84,12,t,.5,K.heartL)};

// Good morning: the sun comes up behind it
const sabah=t=>{const up=6*S(t);
  return at(240,84+up,{r:t*30},[...Array(8)].map((_,i)=>at(0,0,{r:i*45},P.path('M-6,-44 L0,-60 L6,-44 Z',K.sunD,{w:3.5}))).join(''),P.circle(0,0,34,K.sun))
    +steam(t,140,110,0)+cup({x:140,eyes:'happy',mouth:'open',armL:'M92,180 Q66,166 62,140',handL:[62,136]})};

// Thank you: it closes its eyes, small hearts around it
const shukran=t=>{const b=ease(seg(t,0,.35))*(1-ease(seg(t,.6,.95)));
  return at(160,292,{r:-8*b},at(-160,-292,{},cup({eyes:'closed',mouth:'w',blush:1.5,armL:'M92,180 Q100,200 124,204',handL:[128,204],armR:'M228,180 Q220,200 196,204',handR:[192,204]})))
    +[[50,.1],[272,.5],[70,.75]].map(([x,p])=>{const q=(t+p)%1;return heart(x,140-70*q,.4+.3*q,K.heartL,{op:(Math.sin(Math.PI*q)).toFixed(2)})}).join('')};

// Shall we have karak? Two cups say cheers, and a spark where they touch
const nashrab=t=>{const q=(t*2)%1,hit=q<.5?Math.sin(Math.PI*q*2):0;
  return (hit>.6?spark(160,70,24*hit,K.gold):'')
    +cup({x:108,k:.72,r:12*hit,eyes:'happy',mouth:'open',armR:'M228,180 Q248,160 244,130',handR:[244,126],armL:null,handL:null})
    +at(212,0,{},cup({x:0,k:.72,r:-12*hit,eyes:'wink',mouth:'w',armL:'M92,180 Q72,160 76,130',handL:[76,126],armR:null,handR:null}))};

// A warm hug: it holds a heart close
const hudn=t=>{const b=1+.06*S(t,2);
  return steam(t,160,110,1)+cup({eyes:'closed',mouth:'w',blush:1.6,sq:.02*S(t,2),front:at(160,228,{k:b},heart(0,0,1.1)),armL:'M92,180 Q104,214 134,226',handL:[138,226],armR:'M228,180 Q216,214 186,226',handR:[182,226]})};

// I need karak: the cup is empty, it droops
const faragh=t=>{const sway=4*S(t);
  return cup({r:sway,eyes:'tired',mouth:'o',tea:0,blush:.5,armL:'M92,184 Q80,204 82,226',handL:[82,228]})
    +at(222,92,{r:-10+8*S(t)},P.path('M0,-16 C8,-4 10,1 10,6 A10,10 0 0 1 -10,6 C-10,1 -8,-4 0,-16 Z','#bfe6ff',{w:4}))};

// Please / sad: big shining eyes, a small pout
const zaalan=t=>{const w=1.5*S(t,4);
  return at(w,0,{},cup({eyes:'shiny',mouth:'pout',blush:1.3,look:[0,-.4],armL:'M92,180 Q100,202 128,210',handL:[132,210],armR:'M228,180 Q220,202 192,210',handR:[188,210]}))};

// Wink
const ghamza=t=>{const z=pop(seg(t,0,.3));
  return steam(t,160,110,0)+cup({eyes:'wink',mouth:'smile',blush:1.2,armR:'M228,180 Q250,172 252,150',handR:[252,146],r:4*S(t,2)})+at(264,112,{k:.3+.7*z},heart(0,0,.8))};

// Good night: a cap on the steam, the moon and stars
const layl=t=>{const b=1+.04*S(t);
  return at(64,72,{r:6*S(t)},P.path('M12,-30 C-14,-28 -26,4 -8,22 C8,36 34,28 38,12 C22,18 4,8 2,-8 C0,-20 6,-28 12,-30 Z',K.moon))
    +[[250,60,10,0],[282,108,8,.4],[220,40,7,.7]].map(([x,y,r,p])=>tw(x,y,r,t,p,K.moon)).join('')
    +cup({eyes:'closed',mouth:'sleep',blush:1,k:b,hat:P.path('M112,124 C120,70 190,62 214,96 C226,112 228,124 230,132 Z',K.lilac,{w:5})+P.circle(236,132,11,K.white,{w:4.5})})
    +[0,.5].map(p=>{const q=(t+p)%1;return at(210+16*q,110-50*q,{k:.4+.4*q,op:(Math.sin(Math.PI*q)).toFixed(2)},P.path('M-10,-10 L10,-10 L-10,10 L10,10','none',{w:5}))}).join('')};

// Congratulations: it jumps, confetti falls
const mabrook=t=>{const j=A(S(t,2)),bits=[[40,.1,K.heart,0],[86,.6,K.gold,1],[128,.3,K.mint,0],[200,.5,K.lilac,1],[246,.2,K.band,0],[286,.8,K.sun,1]].map(([x,p,c,s])=>{const q=(t+p)%1;return at(x+8*S(q,2),-10+q*300,{r:q*540+x},s?P.circle(0,0,7,c,{w:3}):F`<rect x="-8" y="-4" width="16" height="8" rx="3" fill="${c}" stroke="${INK}" stroke-width="3"/>`)}).join('');
  return bits+cup({y:292-16*j,sq:-.03*j,eyes:'happy',mouth:'open',blush:1.4,armL:'M92,180 Q68,160 66,130',handL:[66,126],armR:'M228,180 Q252,160 254,130',handR:[254,126]})};

export default {
  hubb:{draw:hubb,still:.25,n:14,ms:100}, sabah:{draw:sabah,still:.25,n:12,ms:120}, shukran:{draw:shukran,still:.5,n:14,ms:100}, nashrab:{draw:nashrab,still:.25,n:12,ms:90},
  hudn:{draw:hudn,still:.25,n:12,ms:120}, faragh:{draw:faragh,still:.25,n:12,ms:130}, zaalan:{draw:zaalan,still:.1,n:10,ms:100}, ghamza:{draw:ghamza,still:.5,n:12,ms:100},
  layl:{draw:layl,still:.2,n:11,ms:170}, mabrook:{draw:mabrook,still:.25,n:12,ms:90}
};
