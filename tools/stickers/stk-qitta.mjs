/* The pack «القطة الصلصال»: a round cat that looks made of clay, soft and full, with eyes closed in two arcs.
   No line around it: only pastel colours and a soft light from above, so each part looks pressed by hand.
   Its names are in addons/stk-qitta/<version>/pack.json, render.mjs turns the drawings into pictures, sounds.json beside them holds the sounds. */
import {F,at,S,A,TAU,radial,blur,clip,seg,ease,pop,lerp} from './style.mjs';
const K={fur:['#ffe6d6','#ffc9ac','#f0a283'],ear:'#ffb2bf',belly:['#fffaf3','#fff1e2','#f4d9c2'],eye:'#5b3a35',nose:'#ff8fa3',blush:'#ff9fb3',
  heart:['#ffb3c4','#ff7f9d','#e65a7e'],mint:['#e3fbf1','#b9eddb','#86cfb6'],lilac:['#f1e8ff','#d7c4ff','#b49bef'],sun:['#fff6cf','#ffe08a','#f5c04f'],sky:['#eaf6ff','#bfe3ff','#8cc4f0'],
  fish:['#e9f6ff','#a9d8f7','#79b8e6'],bowl:['#fff0f5','#ffc2d4','#f29ab7'],white:'#ffffff'};

// A lump of clay: its colour lighter on top, where the light is, with a soft shine. c: [light, middle, shade]
function lump(d,c,o={}){
  const [g,def]=radial([[0,c[0]],[.55,c[1]],[1,c[2]]],o.cx??.42,o.cy??.28,o.r??.85),[b,bd]=blur(o.soft??5);
  const shine=o.shine===0?'':clip(d,F`<ellipse cx="${o.sx??0}" cy="${o.sy??0}" rx="${o.sr??20}" ry="${(o.sr??20)*.6}" fill="#fff" opacity="${o.so??.55}" filter="url(#${b})"/>`);
  return def+bd+F`<path d="${d}" fill="url(#${g})"/>`+shine;
}
const ball=(x,y,rx,ry,c,o={})=>lump(F`M${x-rx},${y} A${rx},${ry} 0 1 0 ${x+rx},${y} A${rx},${ry} 0 1 0 ${x-rx},${y} Z`,c,Object.assign({sx:x-rx*.3,sy:y-ry*.45,sr:rx*.45},o));
// A clay snake: a thick line, darker at its edges
const snake=(d,w,c='#5b3a35',hi='#8a625b')=>F`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${hi}" stroke-width="${w*.35}" stroke-linecap="round" opacity=".55" transform="translate(-1 -1.6)"/>`;
const heart=(x,y,k,c=K.heart,o={})=>at(x,y,{k,r:o.r||0,op:o.op},lump('M0,20 C-30,2 -26,-22 -10,-22 C-3,-22 0,-16 0,-13 C0,-16 3,-22 10,-22 C26,-22 30,2 0,20 Z',c,{sx:-10,sy:-12,sr:9,soft:3}));
const bead=(x,y,r,c)=>ball(x,y,r,r,c,{soft:2,sr:r*.5});
const gleam=(x,y,r,t,p,c=K.sun)=>{const z=.55+.45*A(S(t,1,p)),d=F`M${x},${y-r*z} Q${x+r*.2*z},${y-r*.2*z} ${x+r*z},${y} Q${x+r*.2*z},${y+r*.2*z} ${x},${y+r*z} Q${x-r*.2*z},${y+r*.2*z} ${x-r*z},${y} Q${x-r*.2*z},${y-r*.2*z} ${x},${y-r*z} Z`;return lump(d,c,{shine:0})};

/* ---------- the cat ----------
   Its middle at x, its bottom on y. sq: squashed (more than 0) or stretched (less than 0), from its bottom. eyes: arcs (the default), closed, open, wink, grumpy, heart.
   mouth: w, open, flat, o. pawL, pawR: where each front paw is. tail: how its tail swings */
const BODY='M160,78 C224,78 262,124 262,190 C262,252 222,288 160,288 C98,288 58,252 58,190 C58,124 96,78 160,78 Z';
export function cat(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,eyes='arcs',mouth='w',pawL=[122,274],pawR=[198,274],tail=0,blush=1,front='',behind='',hat='',earDrop=0}=o;
  const ear=sx=>at(160+sx*62,108,{r:sx*(18+earDrop)},lump('M-30,14 C-26,-18 -12,-40 0,-44 C12,-40 26,-18 30,14 Z',K.fur,{sx:-6,sy:-20,sr:10,soft:3})+lump('M-17,8 C-14,-12 -6,-26 0,-28 C6,-26 14,-12 17,8 Z',[K.ear,'#ff9fb0','#f58aa0'],{shine:0}));
  const tl=at(236,260,{r:tail},lump('M0,0 C30,-10 46,-40 34,-70 C28,-84 14,-84 12,-70 C22,-48 12,-22 -8,-14 Z',K.fur,{sx:28,sy:-60,sr:8,soft:3}));
  const e=sx=>{const ex=160+sx*44,ey=176;
    if(eyes==='open')return ball(ex,ey,11,13,['#8a625b','#5b3a35','#3f2520'],{shine:0})+F`<circle cx="${ex-3.5}" cy="${ey-4.5}" r="4" fill="#fff"/><circle cx="${ex+4}" cy="${ey+4}" r="1.8" fill="#fff"/>`;
    if(eyes==='closed')return snake(F`M${ex-14},${ey-2} Q${ex},${ey+10} ${ex+14},${ey-2}`,7);
    if(eyes==='grumpy')return snake(F`M${ex-14},${ey+2} L${ex+14},${ey+2}`,7)+snake(sx<0?F`M${ex-14},${ey-14} L${ex+12},${ey-8}`:F`M${ex+14},${ey-14} L${ex-12},${ey-8}`,6);
    if(eyes==='heart')return heart(ex,ey,.75);
    if(eyes==='laugh')return snake(sx<0?F`M${ex-12},${ey-10} L${ex+8},${ey} L${ex-12},${ey+10}`:F`M${ex+12},${ey-10} L${ex-8},${ey} L${ex+12},${ey+10}`,7);
    if(eyes==='wink'&&sx<0)return ball(ex,ey,11,13,['#8a625b','#5b3a35','#3f2520'],{shine:0})+F`<circle cx="${ex-3.5}" cy="${ey-4.5}" r="4" fill="#fff"/>`;
    return snake(F`M${ex-14},${ey+5} Q${ex},${ey-12} ${ex+14},${ey+5}`,7)};
  let m=lump('M-8,0 Q0,-4 8,0 Q6,8 0,9 Q-6,8 -8,0 Z'.replace(/(-?\d+),(-?\d+)/g,(_,a,b)=>(+a+160)+','+(+b+194)),[K.nose,'#ff7a94','#e8607c'],{shine:0});
  if(mouth==='w')m+=snake('M146,208 Q153,216 160,208 Q167,216 174,208',5);
  else if(mouth==='open'){const d='M144,206 Q160,212 176,206 Q174,228 160,228 Q146,228 144,206 Z';m+=lump(d,['#c2545f','#a23e4a','#7d2b36'],{shine:0})+clip(d,ball(160,228,10,7,['#ffb3b8','#ff8f99','#f0707c'],{shine:0}))}
  else if(mouth==='flat')m+=snake('M148,214 Q160,210 172,214',5);
  else if(mouth==='o')m+=ball(160,214,7,8,['#c2545f','#a23e4a','#7d2b36'],{shine:0});
  const dots=[-1,1].map(s=>[0,1,2].map(i=>F`<circle cx="${160+s*(74+i*6)}" cy="${196+i*8-4}" r="2.4" fill="#d98a72" opacity=".6"/>`).join('')).join('');
  const [bb,bbd]=blur(6),cheeks=blush?bbd+F`<ellipse cx="102" cy="204" rx="15" ry="9" fill="${K.blush}" opacity="${.7*blush}" filter="url(#${bb})"/><ellipse cx="218" cy="204" rx="15" ry="9" fill="${K.blush}" opacity="${.7*blush}" filter="url(#${bb})"/>`:'';
  const body=lump(BODY,K.fur,{sx:124,sy:110,sr:44,so:.6,soft:8})+clip(BODY,ball(160,262,62,40,K.belly,{shine:0}));
  const paw=(p)=>p?at(p[0],p[1],{r:p[2]||0},ball(0,0,22,17,K.fur,{sr:9,soft:3})+[-8,0,8].map(i=>F`<path d="M${i},8 L${i},2" stroke="#e39a80" stroke-width="2.6" stroke-linecap="round" opacity=".7"/>`).join('')):'';
  return at(x,y,{r,k},at(0,0,{kx:1+sq*.5,ky:1-sq},at(-160,-292,{},behind,tl,ear(-1),ear(1),body,hat,dots,cheeks,e(-1),e(1),m,paw(pawL),paw(pawR),front)));
}

/* ---------- the stickers ---------- */
// Happy: it squashes and springs back like jelly (the motion jelly)
const saeeda=t=>{const q=(t*1.0)%1,sq=.16*Math.exp(-5*q)*Math.cos(TAU*2.2*q);
  return cat({sq,mouth:'w'})+gleam(54,92,12,t,0)+gleam(272,80,14,t,.5)};

// Asleep: curled up, its tail around it, breathing
const naima=t=>{const b=.03*S(t);
  return cat({sq:.16+b,eyes:'closed',mouth:'flat',blush:.8,tail:60,pawL:[132,278],pawR:[188,278],earDrop:10})
    +[0,.5].map(p=>{const q=(t+p)%1;return at(232+24*q,116-50*q,{k:.5+.5*q,op:(Math.sin(Math.PI*q)).toFixed(2)},bead(0,0,9,K.sky),bead(-14,14,5,K.sky))}).join('')};

// Love: it holds a clay heart that beats
const hubb=t=>{const z=1+.1*A(S(t,2));
  return cat({eyes:'arcs',mouth:'w',blush:1.5,pawL:[128,246,-20],pawR:[192,246,20],front:at(160,238,{k:z},heart(0,0,1.5))})
    +[[52,.1],[270,.6]].map(([x,p])=>{const q=(t+p)%1;return heart(x,140-80*q,.5+.3*q,K.heart,{op:(Math.sin(Math.PI*q)).toFixed(2)})}).join('')};

// Hello: a paw waves
const marhaba=t=>{const w=16*S(t,2);
  return cat({eyes:'open',mouth:'open',pawR:[262+6*S(t,2),150,w],tail:10*S(t,2)})+gleam(276,96,10,t,.3)};

// Hungry: it looks at its bowl with a clay fish
const juaana=t=>{const b=A(S(t,2));
  const bowl=at(160,300,{},lump('M-70,-30 L70,-30 C66,0 40,12 0,12 C-40,12 -66,0 -70,-30 Z',K.bowl,{sx:-30,sy:-20,sr:20})+ball(0,-30,70,10,['#fff','#ffe3ec','#f7c3d3'],{shine:0}));
  const fish=at(160,262-10*b,{r:-8+6*S(t,2)},lump('M-34,0 C-20,-20 14,-20 26,0 C14,20 -20,20 -34,0 Z',K.fish,{sx:-10,sy:-8,sr:10,soft:3})+lump('M24,0 L44,-14 L40,0 L44,14 Z',K.fish,{shine:0})+F`<circle cx="-18" cy="-3" r="3.4" fill="#5b3a35"/>`);
  return cat({y:268,eyes:'open',mouth:'o',pawL:[106,240],pawR:[214,240],front:bowl+fish})};

// Thank you: it bows, paws together
const shukran=t=>{const b=ease(seg(t,0,.35))*(1-ease(seg(t,.6,.95)));
  return cat({sq:.06*b,r:-6*b,eyes:'closed',mouth:'w',blush:1.4,pawL:[146,246,-30],pawR:[174,246,30]})
    +[[56,.2],[266,.7]].map(([x,p])=>{const q=(t+p)%1;return heart(x,130-60*q,.45,K.heart,{op:(Math.sin(Math.PI*q)).toFixed(2)})}).join('')};

// Laughing: it rolls a little, paws on its tummy
const tadhak=t=>{const b=A(S(t,3)),q=(t*2)%1;
  return cat({r:8*S(t,2),sq:.05*S(t,6),eyes:'laugh',mouth:'open',blush:1.4,pawL:[132,250],pawR:[188,250]})
    +[-1,1].map(s=>at(160+s*(74+40*q),160+50*q*q,{op:(1-q).toFixed(2)},lump('M0,-10 C6,-2 8,2 8,5 A8,8 0 0 1 -8,5 C-8,2 -6,-2 0,-10 Z',K.sky,{shine:0}))).join('')};

// Grumpy: its cheeks puff, a small grey cloud over it
const zaalana=t=>{const p=A(S(t,2));
  return at(160,70,{k:.95+.05*p},ball(-22,0,22,16,['#f4f4f8','#d9dbe4','#b9bcc9']),ball(12,-8,28,20,['#f4f4f8','#d9dbe4','#b9bcc9']),ball(36,4,18,14,['#f4f4f8','#d9dbe4','#b9bcc9']))
    +[0,.33,.66].map(o=>{const q=(t+o)%1;return at(150+o*30,96+40*q,{op:(1-q).toFixed(2)},lump('M0,-8 C5,-2 6,1 6,4 A6,6 0 0 1 -6,4 C-6,1 -5,-2 0,-8 Z',K.sky,{shine:0}))}).join('')
    +cat({sq:-.02*p,eyes:'grumpy',mouth:'flat',blush:1.6+.4*p,earDrop:-14})};

// A hug: its paws open wide
const hudn=t=>{const w=ease(A(S(t)));
  return cat({sq:.03*S(t,2),eyes:'arcs',mouth:'open',blush:1.3,pawL:[62-14*w,196-24*w,-30],pawR:[258+14*w,196-24*w,30]})
    +[[40,.1],[282,.55]].map(([x,p])=>{const q=(t+p)%1;return heart(x,150-70*q,.45+.2*q,K.heart,{op:(Math.sin(Math.PI*q)).toFixed(2)})}).join('')};

// Congratulations: a party hat, clay confetti
const mabrook=t=>{const j=A(S(t,2)),bits=[[46,.1,K.heart],[96,.6,K.mint],[136,.3,K.sun],[200,.5,K.lilac],[246,.2,K.sky],[284,.8,K.heart]].map(([x,p,c])=>{const q=(t+p)%1;return bead(x+8*S(q,2),-6+q*290,7,c)}).join('');
  const hat=at(206,90,{r:22},lump('M-26,10 L0,-52 L26,10 Z',K.lilac,{sx:-6,sy:-18,sr:10,soft:3}),ball(0,-54,9,9,K.sun,{soft:2}),ball(0,10,28,7,K.sun,{shine:0}));
  return bits+cat({y:292-14*j,sq:-.04*j,eyes:'arcs',mouth:'open',blush:1.3,hat,pawL:[56,170,-40],pawR:[264,170,40]})};

export default {
  saeeda:{draw:saeeda,still:.9,n:16,ms:90}, naima:{draw:naima,still:.25,n:12,ms:150}, hubb:{draw:hubb,still:.25,n:12,ms:110}, marhaba:{draw:marhaba,still:.25,n:12,ms:100},
  juaana:{draw:juaana,still:.25,n:12,ms:120}, shukran:{draw:shukran,still:.5,n:14,ms:100}, tadhak:{draw:tadhak,still:.15,n:12,ms:80}, zaalana:{draw:zaalana,still:.25,n:12,ms:120},
  hudn:{draw:hudn,still:.25,n:14,ms:100}, mabrook:{draw:mabrook,still:.25,n:12,ms:90}
};
