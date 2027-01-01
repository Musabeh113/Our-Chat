/* The pack «الجمل المندهش», a meme that goes too far: a small camel whose eyes jump out, whose jaw falls, whose ears fly up.
   A rough cartoon with a bold black line. It sits, as camels do, so its front legs are free to act as hands.
   Its names are in addons/stk-jamal/<version>/pack.json, render.mjs turns the drawings into pictures, sounds.json beside them holds the sounds. */
import {F,at,S,A,TAU,pen,clip,seg,ease,pop} from './style.mjs';
const INK='#141414',P=pen(INK,8);
const K={sand:'#e2b46f',sandD:'#c48d46',sandL:'#f0cf92',muzzle:'#f4d8a6',hair:'#8d5a2b',mouth:'#6e1a1a',tongue:'#ff7f7f',teeth:'#fffbea',white:'#ffffff',
  sweat:'#7fd0ff',sweatL:'#d8f2ff',red:'#ff4a4a',pink:'#ff7aa2',sun:'#ffcf3a',sunD:'#ff9a1f',gold:'#ffd23f',blue:'#3f83e6',pop:'#fff3c4',box:'#ef4b57',glass:'#1c1c22',green:'#35b45a'};
const spark=(x,y,r,fill=K.gold)=>P.path(F`M${x},${y-r} Q${x+r*.16},${y-r*.16} ${x+r},${y} Q${x+r*.16},${y+r*.16} ${x},${y+r} Q${x-r*.16},${y+r*.16} ${x-r},${y} Q${x-r*.16},${y-r*.16} ${x},${y-r} Z`,fill,{w:4.5});
const drop=(x,y,k=1,r=0)=>at(x,y,{k,r},P.path('M0,-15 C8,-4 11,1 11,7 A11,11 0 0 1 -11,7 C-11,1 -8,-4 0,-15 Z',K.sweat,{w:5})+P.line('M-5,7 Q-4,11 1,12',3,K.sweatL));
const heart=(x,y,k,fill=K.red)=>at(x,y,{k},P.path('M0,18 C-26,0 -22,-20 -9,-20 C-3,-20 0,-15 0,-12 C0,-15 3,-20 9,-20 C22,-20 26,0 0,18 Z',fill,{w:6/k})+P.line('M-13,-9 Q-12,-14 -8,-14',3.6/k,K.white));
const lines=(x,y,r0,r1,m,a0,a1,w=6,op=1)=>[...Array(m)].map((_,i)=>{const a=(a0+(a1-a0)*i/(m-1))*Math.PI/180;return P.line(F`M${x+r0*Math.cos(a)},${y+r0*Math.sin(a)} L${x+r1*Math.cos(a)},${y+r1*Math.sin(a)}`,w,INK,F` opacity="${op}"`)}).join('');

/* ---------- the camel ----------
   Its middle at x, the bottom of its body on y. eyes: how it looks. pop: how far its eyes jump out, 0 to 1. jaw: how far its jaw falls, 0 to 1.
   ears: how high they fly, 0 to 1. mouth: drop, grin, flat, smirk, tongue, chew. armL, armR: its front legs, from the shoulder; hoofL, hoofR where they end */
const HEAD='M160,46 C196,46 212,72 211,104 C210,134 204,152 212,178 C218,204 198,226 160,226 C122,226 102,204 108,178 C116,152 110,134 109,104 C108,72 124,46 160,46 Z';
export function camel(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,eyes='normal',pop:pp=0,jaw=0,ears=0,mouth='flat',look=[0,0],brow=0,front='',behind='',
    armL='M132,232 Q108,246 104,270',armR='M188,232 Q212,246 216,270',hoofL=[104,272],hoofR=[216,272],glasses=null,over=0}=o;
  const er=22+14*pp,ex=sx=>160+sx*(44+8*pp),ey=104-6*pp;
  const eye=sx=>{const cx=ex(sx);
    if(eyes==='laugh')return P.line(sx<0?F`M${cx-16},${ey-14} L${cx+12},${ey} L${cx-16},${ey+14}`:F`M${cx+16},${ey-14} L${cx-12},${ey} L${cx+16},${ey+14}`,8);
    if(eyes==='closed')return P.line(F`M${cx-16},${ey} Q${cx},${ey+12} ${cx+16},${ey}`,7);
    if(eyes==='heart')return heart(cx,ey+2,1.3+.5*pp);
    const pup=eyes==='shock'?5:eyes==='roll'?9:10,lx=eyes==='roll'?0:look[0]*er*.45,ly=eyes==='roll'?-er*.55:look[1]*er*.45;
    let e=P.circle(cx,ey,er,K.white,{w:7})+F`<circle cx="${cx+lx}" cy="${ey+ly}" r="${pup}" fill="${INK}"/><circle cx="${cx+lx-pup*.35}" cy="${ey+ly-pup*.35}" r="${pup*.3}" fill="#fff"/>`;
    if(eyes==='side')e+=clip(F`M${cx-er},${ey} A${er},${er} 0 0 1 ${cx+er},${ey} Z`,F`<rect x="${cx-er}" y="${ey-er}" width="${er*2}" height="${er+2}" fill="${K.sandD}"/>`)+P.line(F`M${cx-er},${ey} L${cx+er},${ey}`,7);
    if(brow)e+=P.line(F`M${cx-er},${ey-er-10-(sx<0?brow*12:0)} Q${cx},${ey-er-18-(sx<0?brow*14:0)} ${cx+er},${ey-er-10-(sx>0&&brow<0?0:0)}`,8);
    return e};
  const earS=sx=>at(160+sx*46,62,{r:sx*(-30+ -40*ears)},P.path('M0,4 C-10,-6 -12,-24 -4,-34 C6,-24 10,-8 6,4 Z',K.sand,{w:7})+P.path('M0,0 C-5,-8 -6,-18 -3,-24 C2,-16 4,-8 3,0 Z','#f2a6a0',{s:null}));
  const tuft=at(160,50,{},P.path('M-22,4 C-28,-14 -12,-26 -4,-16 C-2,-30 16,-32 18,-18 C30,-24 36,-6 24,4 Z',K.hair,{w:7}));
  const jy=44*jaw;
  let m='';
  const mouthIn=(d,extra='')=>P.path(d,K.mouth,{w:7})+clip(d,F`<ellipse cx="160" cy="${212+jy}" rx="26" ry="${12+6*jaw}" fill="${K.tongue}"/>`,extra);
  if(mouth==='drop')m=mouthIn(F`M124,196 Q160,206 196,196 Q200,${222+jy} 160,${228+jy} Q120,${222+jy} 124,196 Z`,F`<rect x="144" y="194" width="14" height="14" rx="2" fill="${K.teeth}" stroke="${INK}" stroke-width="4"/><rect x="162" y="194" width="14" height="14" rx="2" fill="${K.teeth}" stroke="${INK}" stroke-width="4"/>`);
  else if(mouth==='grin')m=P.path('M118,196 Q160,186 202,196 Q196,226 160,230 Q124,226 118,196 Z',K.teeth,{w:7})+P.line('M122,206 Q160,214 198,206 M140,194 L140,222 M160,192 L160,228 M180,194 L180,222',4.5);
  else if(mouth==='smirk')m=P.line('M132,208 Q160,214 190,198',7);
  else if(mouth==='tongue')m=mouthIn(F`M128,198 Q160,206 192,198 Q192,${218+jy} 160,${222+jy} Q128,${218+jy} 128,198 Z`)+P.path(F`M146,${214+jy} Q160,${212+jy} 174,${214+jy} L172,${240+jy} Q160,${252+jy} 148,${240+jy} Z`,K.tongue,{w:6})+P.line(F`M160,${218+jy} L160,${236+jy}`,3.5,'#d94f5f');
  else if(mouth==='chew')m=P.path(F`M136,204 Q160,${210+6*jaw} 184,204 Q178,${214+10*jaw} 160,${216+10*jaw} Q142,${214+10*jaw} 136,204 Z`,K.mouth,{w:6});
  else m=P.line('M134,210 Q160,204 186,210',7);
  const muzzle=P.path('M112,182 C112,160 132,150 160,150 C188,150 208,160 208,182 C208,206 190,218 160,218 C130,218 112,206 112,182 Z',K.muzzle,{s:null})
    +at(143,170,{r:35},P.oval(0,0,4.5,10,INK,{s:null}))+at(177,170,{r:-35},P.oval(0,0,4.5,10,INK,{s:null}))+P.line('M160,182 L160,196',5);
  const head=P.path(HEAD,K.sand)+clip(HEAD,P.path('M190,40 C226,80 216,160 222,230 L240,230 L240,40 Z',K.sandD,{s:null,a:' opacity=".55"'}),muzzle,P.path('M124,70 Q130,60 142,56',K.sandL,{s:null}))+P.path(HEAD,'none');
  const BODY='M58,292 C52,260 62,236 80,226 C74,190 98,166 124,176 C140,182 146,198 142,214 L180,214 C196,212 214,218 224,230 C252,238 270,262 262,292 Z';
  const body=P.path(BODY,K.sand)+clip(BODY,P.path('M84,196 Q96,178 116,180','none',{w:6,s:K.sandL}),P.path('M200,226 C240,236 262,260 262,300 L280,300 L280,220 Z',K.sandD,{s:null,a:' opacity=".5"'}))+P.path(BODY,'none');
  const neck=P.path('M136,200 L136,246 Q160,256 184,246 L184,200 Z',K.sand);
  const arm=(d,h)=>d?P.line(d,22)+P.line(d,10,K.sand)+at(h[0],h[1],{k:h[2]||1},P.path('M-14,-6 L14,-6 Q16,10 4,11 L0,5 L-4,11 Q-16,10 -14,-6 Z',K.hair,{w:6})):'';
  const lower=jaw>0&&(mouth==='drop'||mouth==='tongue')?P.path(F`M114,190 Q112,${230+jy} 160,${236+jy} Q208,${230+jy} 206,190 Z`,K.muzzle,{w:7}):'';
  return at(x,y,{r,k},at(0,0,{kx:1+sq*.5,ky:1-sq},at(-160,-292,{},behind,body,neck,over?'':arm(armL,hoofL)+arm(armR,hoofR),earS(-1),earS(1),lower,head,tuft,eye(-1),eye(1),m,glasses||'',over?arm(armL,hoofL)+arm(armR,hoofR):'',front)));
}

/* ---------- the stickers ---------- */
// Shocked: the jaw falls, the eyes jump out, the ears fly up, sweat (the motion shock)
const sadma=t=>{const q=pop(seg(t,0,.18)),back=1-ease(seg(t,.8,1)),v=q*back,sh=t>.18&&t<.5?4*S(t,12):0,z=1+.12*v;
  return at(160+sh,292,{k:z},at(-160,-292,{},lines(160,140,130,160,9,-170,-10,6,(.9*v).toFixed(2))
    +camel({eyes:'shock',pop:v,jaw:v,ears:v,mouth:'drop',armL:F`M132,232 Q104,220 ${96},${190-20*v}`,hoofL:[96,188-20*v],armR:F`M188,232 Q216,220 ${224},${190-20*v}`,hoofR:[224,188-20*v]})
    +(v>.5?drop(230,70,.9,20)+drop(92,80,.7,-20):'')))};

// What?! One brow up, a look to the side, a question mark
const maadha=t=>{const z=1+.06*S(t,2);
  return camel({eyes:'side',look:[.8,0],brow:1,mouth:'smirk',r:4*S(t)})
    +at(262,70,{k:z,r:12},P.path('M-12,-10 C-12,-30 16,-34 18,-16 C20,-4 4,0 2,10 L2,16','none',{w:16})+P.path('M-12,-10 C-12,-30 16,-34 18,-16 C20,-4 4,0 2,10 L2,16','none',{w:7,s:K.gold})+P.circle(2,32,6,K.gold,{w:5}))};

// Laughing out loud: it rocks, big teeth, tears fly
const yadhak=t=>{const q=(t*2)%1,b=A(S(t,2));
  return camel({r:10*S(t,2),y:292-6*b,eyes:'laugh',mouth:'grin',armL:'M132,232 Q112,214 126,196',hoofL:[128,194],armR:'M188,232 Q222,226 236,256',hoofR:[238,258]})
    +[-1,1].map(s=>drop(160+s*(78+50*q),96-30*q+80*q*q,.9,s*50*q)).join('')+lines(160,130,136,156,5,-130,-50,6,'.7')};

// Hot: the sun, sweat pours, tongue out
const har=t=>{const q=(t*2)%1;
  return at(262,58,{r:t*30},[...Array(8)].map((_,i)=>at(0,0,{r:i*45},P.path('M-6,-36 L0,-52 L6,-36 Z',K.sunD,{w:5}))).join(''),P.circle(0,0,28,K.sun,{w:7}))
    +camel({eyes:'closed',mouth:'tongue',jaw:.35+.1*S(t,4),ears:-.3,sq:.02*S(t,2)})
    +[[100,120,0],[220,118,.5],[130,60,.25]].map(([x,y,p])=>{const z=(q+p)%1;return drop(x,y+40*z,.8,0)}).join('')};

// Bored: eyes roll up, a long flat mouth
const malal=t=>{const s=S(t);
  return camel({eyes:'roll',mouth:'flat',r:3*s,armL:'M132,232 Q116,252 122,272',hoofL:[122,274],armR:'M188,232 Q204,252 198,272',hoofR:[198,274]})
    +at(232,72,{op:(.5+.5*A(s)).toFixed(2)},P.path('M-14,0 Q0,-10 14,0','none',{w:6}))};

// No comment: a blank stare, and a tumbleweed rolls past
const sukut=t=>{const x=40+240*t,rot=t*720,tw=i=>F`M${12*Math.cos(i)},${12*Math.sin(i)} Q${30*Math.cos(i+1)},${30*Math.sin(i+1)} ${16*Math.cos(i+2.2)},${16*Math.sin(i+2.2)}`;
  return camel({eyes:'normal',pop:-.1,mouth:'flat',ears:-.2,armL:'M132,232 Q116,252 122,272',hoofL:[122,274],armR:'M188,232 Q204,252 198,272',hoofR:[198,274]})
    +at(x,268-14*A(S(t,3)),{r:rot,op:Math.min(1,4*Math.sin(Math.PI*t)).toFixed(2)},P.circle(0,0,24,'none',{w:5,s:'#a0743a'}),[0,1.3,2.6,3.9,5.2].map(i=>P.path(tw(i),'none',{w:4,s:'#a0743a'})).join(''))};

// Watching: it eats popcorn, eyes wide
const atabi=t=>{const c=(t*4)%1,ch=c<.5?Math.sin(Math.PI*c*2):0,pops=[[-18,-58],[0,-64],[18,-58],[-8,-48],[10,-48]];
  const box=at(160,256,{},pops.map(([px,py])=>P.circle(px,py,11,K.pop,{w:5})).join('')+P.path('M-34,-44 L34,-44 L26,20 L-26,20 Z',K.white,{w:7})+clip('M-34,-44 L34,-44 L26,20 L-26,20 Z',[-24,-8,8,24].map(i=>F`<rect x="${i-4}" y="-50" width="8" height="80" fill="${K.box}"/>`).join('')));
  const kern=at(204,200-60*ch,{},P.circle(0,0,9,K.pop,{w:4.5}));
  return camel({over:1,eyes:'normal',look:[-.2,-.3],pop:.25,mouth:'chew',jaw:ch,front:box,armL:'M132,232 Q116,250 130,262',hoofL:[132,262],armR:F`M188,232 Q222,${228-20*ch} 210,${212-50*ch}`,hoofR:[210,210-50*ch]})+kern};

// Late! It runs, its legs a blur
const mutaakhir=t=>{const b=A(S(t,4)),legs=[0,1,2,3].map(i=>{const a=t*TAU*2+i*TAU/4;return P.line(F`M${150+i*8},262 L${150+i*8+28*Math.cos(a)},${282+12*Math.sin(a)}`,8)}).join('');
  return P.circle(160,280,34,'none',{w:4,a:' stroke-dasharray="10 14" opacity=".6"'})+legs
    +camel({r:-8,y:282-8*b,eyes:'shock',pop:.4,mouth:'drop',jaw:.3,ears:-.6,armL:F`M132,232 Q100,${236+14*S(t,4)} 84,${220+14*S(t,4)}`,hoofL:[82,218+14*S(t,4)],armR:F`M188,232 Q220,${236-14*S(t,4)} 238,${220-14*S(t,4)}`,hoofR:[240,218-14*S(t,4)]})
    +[0,1,2].map(i=>P.line(F`M${12+i*6},${130+i*36} L${56},${130+i*36}`,6,INK,F` opacity="${(.3+.3*A(S(t,2,i*.2))).toFixed(2)}"`)).join('')+drop(236,78,.8,30)};

// Cool: the glasses come down from the sky, a small smile
const rayiq=t=>{const d=ease(seg(t,0,.45)),gy=-60*(1-d);
  const gl=at(160,104+gy,{op:Math.min(1,.2+d*2).toFixed(2)},P.path('M-74,-14 L-8,-14 L-12,10 Q-14,22 -30,22 L-58,22 Q-74,22 -76,8 Z',K.glass,{w:6})+P.path('M74,-14 L8,-14 L12,10 Q14,22 30,22 L58,22 Q74,22 76,8 Z',K.glass,{w:6})+P.line('M-8,-10 L8,-10',8)
    +P.line('M-64,-6 L-50,8 M-52,-8 L-40,4',4,'#ffffff',' opacity=".8"')+P.line('M20,-6 L34,8 M32,-8 L44,4',4,'#ffffff',' opacity=".8"'));
  return camel({eyes:d>.9?'closed':'normal',mouth:'smirk',glasses:gl,armR:'M188,232 Q224,226 232,200',hoofR:[232,198]})+(d>.9?spark(246,66,14*(.6+.4*A(S(t,2)))):'')};

// In love: the hearts jump out of its eyes
const yahla=t=>{const v=A(S(t,2)),hs=[[70,.1],[252,.6]].map(([x,p])=>{const q=(t+p)%1;return at(x,170-110*q,{op:(Math.sin(Math.PI*q)).toFixed(2)},heart(0,0,.6+.3*q,K.pink))}).join('');
  return hs+camel({eyes:'heart',pop:v,mouth:'drop',jaw:.3+.2*v,ears:.3*v,sq:.02*S(t,2),armL:'M132,232 Q100,226 92,196',hoofL:[92,194],armR:'M188,232 Q220,226 228,196',hoofR:[228,194]})};

export default {
  sadma:{draw:sadma,still:.45,n:16,ms:90}, maadha:{draw:maadha,still:.25,n:10,ms:120}, yadhak:{draw:yadhak,still:.25,n:12,ms:80}, har:{draw:har,still:.25,n:12,ms:120},
  malal:{draw:malal,still:.25,n:10,ms:150}, sukut:{draw:sukut,still:.8,n:16,ms:90}, atabi:{draw:atabi,still:.1,n:16,ms:90}, mutaakhir:{draw:mutaakhir,still:.1,n:12,ms:70},
  rayiq:{draw:rayiq,still:.7,n:14,ms:90}, yahla:{draw:yahla,still:.25,n:12,ms:100}
};
