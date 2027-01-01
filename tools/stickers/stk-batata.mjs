/* The pack «البطاطا», cute and ugly: a potato drawn by a hand that shakes, two dots for eyes that do not match, a mouth like an O, a flat top
   for sparks to fly from, and a few pale colours, as if from coloured pencils. Its line shakes while it moves, as a drawing by hand does.
   Its names are in addons/stk-batata/<version>/pack.json, render.mjs turns the drawings into pictures, sounds.json beside them holds the sounds. */
import {F,at,S,A,TAU,line,smooth,shake,ring,wline,clip,seg,ease,pop} from './style.mjs';
const INK='#4d3a2f';
const K={skin:'#e6c48b',hatch:'#c99b5c',spot:'#a9763f',blush:'#f2a39b',heart:'#ef7a7a',heartH:'#d95a5a',spark:'#ffd257',spark2:'#ff9f45',blue:'#8ec5e8',green:'#9fd39a',lilac:'#c8b2ea',paper:'#fffdf6',pink:'#f7b6c8'};
const boil=t=>Math.floor(((t%1)+1)%1*6);          // the drawing changes six times a round, like pages of a flip book
// A shape drawn by hand: pale colour, pencil strokes inside, and its line gone over twice
function blob(pts,fill,seed,o={}){
  const d=smooth(shake(pts,o.amp==null?3.2:o.amp,seed)),d2=smooth(shake(pts,o.amp==null?3.6:o.amp*1.1,seed+77));
  const b=pts.reduce((m,[x,y])=>[Math.min(m[0],x),Math.min(m[1],y),Math.max(m[2],x),Math.max(m[3],y)],[1e9,1e9,-1e9,-1e9]);
  let h='';if(o.hatch!==0)for(let x=b[0]-(b[3]-b[1]);x<b[2];x+=o.gap||11)h+=wline([[x,b[3]+4],[x+(b[3]-b[1])*.5,(b[1]+b[3])/2],[x+(b[3]-b[1])+8,b[1]-4]],1.6,seed+x|0,o.hatch||K.hatch,2.2,' opacity=".5"');
  return F`<path d="${d}" fill="${fill}" opacity="${o.op||.92}"/>`+clip(d,h,o.inside||'')+line(d,o.ink||INK,o.w||4)+line(d2,o.ink||INK,(o.w||4)*.45,' opacity=".5"');
}
const dot=(x,y,r,seed)=>F`<path d="${smooth(shake(ring(x,y,r,r*1.08,7),r*.18,seed))}" fill="${INK}"/>`;
const stick=(pts,seed,w=4.2)=>wline(pts,1.5,seed,INK,w)+wline(pts,2.2,seed+9,INK,w*.45,' opacity=".5"');
const heart=(x,y,k,seed,fill=K.heart)=>at(x,y,{k},blob([[0,18],[-14,6],[-22,-8],[-16,-19],[-6,-19],[0,-11],[6,-19],[16,-19],[22,-8],[14,6]],fill,seed,{amp:1.4,hatch:K.heartH,gap:6,w:3.4/k}));
const star=(x,y,r,seed,fill=K.spark)=>blob([...Array(10)].map((_,i)=>{const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.45:r;return [x+q*Math.cos(a),y+q*Math.sin(a)]}),fill,seed,{amp:r*.06,hatch:K.spark2,gap:5,w:3});
const zz=(x,y,k,seed)=>at(x,y,{k},stick([[-10,-10],[10,-10],[-10,10],[10,10]],seed,4.4));

/* ---------- the potato ----------
   Its middle at x, its feet on y. eyes: [left, right] as the size of each dot, or a word. mouth: o, smile, wide, line, drool.
   armL, armR, legL, legR: lines of points, from the body. seed: which way its line shakes (boil(t) gives a new one six times a round) */
export function potato(o={}){
  const {x=160,y=292,k=1,r=0,sq=0,seed=1,eyes=[8,5.5],mouth='o',look=[0,0],blush=1,front='',behind='',
    armL=[[88,176],[64,190],[56,214]],armR=[[230,176],[254,190],[262,214]],legL=[[136,262],[130,282],[120,288]],legR=[[184,262],[190,282],[202,288]]}=o;
  const body=blob(shake(ring(160,176,80,94,11,.34,.1),5,3),K.skin,seed*13+1,{amp:2.6,inside:[[120,130,6],[206,120,5],[188,234,6],[112,226,4]].map(([sx,sy,sr],i)=>F`<path d="${smooth(shake(ring(sx,sy,sr,sr*.7,6),1,seed+i))}" fill="${K.spot}" opacity=".55"/>`).join('')});
  let ey='';
  if(Array.isArray(eyes))ey=dot(130+look[0]*3,150+look[1]*3,eyes[0],seed+3)+dot(188+look[0]*3,156+look[1]*3,eyes[1],seed+4)+F`<circle cx="${127+look[0]*3}" cy="${147+look[1]*3}" r="${eyes[0]*.28}" fill="#fff"/>`;
  else if(eyes==='spin')ey=[[130,150],[188,156]].map(([ex,ey2],i)=>stick([...Array(9)].map((_,j)=>{const a=j*.9+i+seed*.4,q=2+j*1.5;return [ex+q*Math.cos(a),ey2+q*Math.sin(a)]}),seed+i,3.4)).join('');
  else if(eyes==='closed')ey=stick([[118,152],[130,158],[142,152]],seed+3)+stick([[178,158],[188,162],[198,158]],seed+4);
  else if(eyes==='happy')ey=stick([[118,156],[130,146],[142,156]],seed+3)+stick([[178,160],[188,152],[198,160]],seed+4);
  else if(eyes==='half')ey=stick([[118,152],[142,152]],seed+3)+dot(130,157,4.5,seed+5)+stick([[178,156],[198,156]],seed+4)+dot(188,160,3.5,seed+6);
  let m='';
  if(mouth==='o')m=F`<path d="${smooth(shake(ring(158,196,9,11,8),1.4,seed+8))}" fill="#8a3b33" stroke="${INK}" stroke-width="3.6"/>`;
  else if(mouth==='big')m=F`<path d="${smooth(shake(ring(158,200,15,19,9),1.8,seed+8))}" fill="#8a3b33" stroke="${INK}" stroke-width="3.8"/>`;
  else if(mouth==='smile')m=stick([[144,192],[158,202],[174,190]],seed+8);
  else if(mouth==='wide')m=F`<path d="${smooth(shake([[138,188],[158,192],[180,186],[172,206],[158,212],[144,206]],1.4,seed+8))}" fill="#8a3b33" stroke="${INK}" stroke-width="3.6"/>`;
  else if(mouth==='line')m=stick([[146,198],[172,196]],seed+8);
  else if(mouth==='drool')m=stick([[144,192],[158,200],[174,190]],seed+8)+F`<path d="${smooth(shake([[170,196],[176,206],[172,216],[166,206]],1,seed+9))}" fill="${K.blue}" stroke="${INK}" stroke-width="2.6"/>`;
  const cheeks=blush?F`<ellipse cx="110" cy="178" rx="11" ry="6" fill="${K.blush}" opacity="${.7*blush}"/><ellipse cx="206" cy="182" rx="9" ry="5" fill="${K.blush}" opacity="${.7*blush}"/>`:'';
  const arms=[armL,armR].map((l,i)=>l?stick(l,seed*7+i*31):'').join(''),limbs=[legL,legR].map((l,i)=>l?stick(l,seed*7+i*31+62):'').join('')+[legL,legR].map((l,i)=>l?F`<ellipse cx="${l[l.length-1][0]+(i?6:-6)}" cy="${l[l.length-1][1]}" rx="10" ry="5" fill="${INK}"/>`:'').join('');
  return at(x,y,{r,k},at(0,0,{kx:1+sq*.5,ky:1-sq},at(-160,-292,{},behind,limbs,body,arms,cheeks,ey,m,front)));
}

/* ---------- the stickers ---------- */
// Mind blown: it shakes, its eyes grow, then sparks fly from its flat top (the motion mindblown)
const infijar=t=>{const sd=boil(t),shk=t<.55?8*seg(t,0,.55)*S(t,10):0,q=seg(t,.58,1),e=t<.55?8+5*seg(t,0,.55):13;
  const sparks=q>0?[...Array(8)].map((_,i)=>{const a=(-160+i*20)*Math.PI/180,d=30+140*ease(q);return at(160+d*Math.cos(a),100+d*Math.sin(a),{op:(1-q*q).toFixed(2),r:q*200},i%2?star(0,0,14,sd+i):stick([[-9,0],[9,0]],sd+i,5)+stick([[0,-9],[0,9]],sd+i+1,5))}).join(''):'';
  const cloud=q>0&&q<.5?blob(ring(160,90,50*(.5+q),22*(.5+q),9),K.paper,sd+40,{hatch:0,amp:5}):'';
  return cloud+sparks+potato({x:160+shk,y:292-(q>0&&q<.3?14*Math.sin(Math.PI*q/.3):0),seed:sd,eyes:[e,e*.72],mouth:t<.55?'o':'big',armL:[[88,176],[60,150],[64,120]],armR:[[230,176],[258,150],[252,120]]})};

// Why? It tilts its head, a question mark wobbles over it
const limadha=t=>{const sd=boil(t),tilt=8*S(t);
  return at(250,74,{r:10*S(t,1,.2),k:1},stick([[-16,-14],[-10,-30],[6,-34],[16,-22],[10,-8],[0,0],[0,14]],sd+50,7))+F`<circle cx="250" cy="106" r="6" fill="${INK}"/>`
    +potato({r:tilt,seed:sd,eyes:[7,7],look:[.6,-.6],mouth:'line',armR:[[230,176],[248,168],[238,150]],armL:[[88,176],[70,196],[70,218]]})};

// Lazy: it sinks into a cushion, the remote in its hand
const kaslan=t=>{const sd=boil(t),sw=4*S(t);
  return blob([[30,262],[80,236],[240,236],[292,258],[282,294],[40,294]],K.lilac,sd+60,{hatch:'#a98ad6',gap:9})
    +potato({y:280,sq:.1,r:sw,seed:sd,eyes:'half',mouth:'line',blush:.6,legL:[[130,262],[100,270],[80,266]],legR:[[190,262],[220,270],[240,266]],armL:[[88,186],[70,210],[66,236]],armR:[[230,186],[250,206],[266,214]],
      front:at(272,214,{r:-20+6*S(t)},blob([[-8,-22],[8,-22],[8,22],[-8,22]],'#8f8f9a',sd+61,{hatch:0,amp:1})+F`<circle cx="0" cy="-12" r="3.6" fill="#ef7a7a"/><circle cx="0" cy="0" r="3" fill="#fff"/><circle cx="0" cy="10" r="3" fill="#fff"/>`)})
    +[0,.5].map(p=>{const q=(t+p)%1;return zz(60+20*q,130-50*q,.5+.4*q,sd+p*10)}).join('')};

// Hungry: it dreams of a sandwich, its tummy rumbles
const juaan=t=>{const sd=boil(t),r=A(S(t,4));
  return blob(ring(250,76,44,34,10),K.paper,sd+70,{hatch:0})+F`<circle cx="208" cy="124" r="7" fill="${K.paper}" stroke="${INK}" stroke-width="3"/><circle cx="196" cy="140" r="4" fill="${K.paper}" stroke="${INK}" stroke-width="3"/>`
    +at(250,76,{k:.8+.05*S(t,2)},blob([[-30,6],[0,-14],[30,6]],'#f3d9a0',sd+71,{hatch:'#d9b36a',gap:6})+blob([[-32,10],[32,10],[30,18],[-30,18]],K.green,sd+72,{hatch:0,amp:1.5})+blob([[-30,20],[30,20],[28,30],[-28,30]],'#f3d9a0',sd+73,{hatch:'#d9b36a',gap:6,amp:1.5}))
    +potato({seed:sd,eyes:[7,5],look:[.8,-.8],mouth:'drool',armL:[[88,176],[104,206],[136,222]],armR:[[230,176],[214,206],[184,222]]})
    +[0,1].map(i=>stick([[96-i*16,236],[86-i*16,232+4*r],[76-i*16,238]],sd+i+80,3.4)).join('')};

// Hello: a stick arm waves
const marhaba=t=>{const sd=boil(t),w=22*S(t,2),a=(-60+w)*Math.PI/180;
  return potato({seed:sd,eyes:[8,6],mouth:'smile',armR:[[230,176],[252,150],[252+32*Math.cos(a),150+32*Math.sin(a)]]})+stick([[276,90],[286,80]],sd+90,4)+stick([[282,110],[296,106]],sd+91,4)};

// Love: it holds out a heart drawn by hand
const ahibbuk=t=>{const sd=boil(t),b=1+.1*A(S(t,2));
  return potato({seed:sd,eyes:'happy',mouth:'smile',blush:1.6,armL:[[88,176],[106,214],[138,232]],armR:[[230,176],[214,214],[182,232]],front:at(160,232,{k:b},heart(0,0,1.3,sd+100))})
    +[[60,.1],[262,.55]].map(([x,p])=>{const q=(t+p)%1;return at(x,120-60*q,{op:(Math.sin(Math.PI*q)).toFixed(2)},heart(0,0,.5,sd+101+x))}).join('')};

// Dizzy: spirals for eyes, a scribble over its head
const daykh=t=>{const sd=boil(t),rr=[...Array(14)].map((_,j)=>{const a=j*.8+t*TAU,q=38+6*S(j/14,2);return [160+q*Math.cos(a),78+q*.38*Math.sin(a)]});
  return stick(rr,sd+110,4)+[0,1,2].map(i=>{const a=t*TAU+i*TAU/3;return at(160+46*Math.cos(a),78+17*Math.sin(a),{},star(0,0,10,sd+120+i))}).join('')
    +potato({r:6*S(t),seed:sd,eyes:'spin',mouth:'wide'})};

// Asleep: a bubble from its nose grows and pops
const naasan=t=>{const sd=boil(t),q=t%1,b=q<.8?6+18*ease(q/.8):0;
  return potato({seed:sd,eyes:'closed',mouth:'line',blush:.8,sq:.02*S(t),armL:[[88,176],[70,196],[70,218]],armR:[[230,176],[250,196],[250,218]]})
    +(b?F`<circle cx="176" cy="${178+b*.3}" r="${b.toFixed(1)}" fill="${K.blue}" opacity=".55" stroke="${INK}" stroke-width="3"/><path d="M${170},${170} q4,-4 8,-2" stroke="#fff" stroke-width="3" fill="none"/>`:stick([[160,170],[150,160]],sd+130,3)+stick([[192,170],[202,160]],sd+131,3))
    +[0,.5].map(p=>{const z=(t+p)%1;return zz(246+20*z,120-50*z,.45+.4*z,sd+140+p*10)}).join('')};

// Dancing: its legs and arms swap, notes fly
const yarqus=t=>{const sd=boil(t),s=S(t,2),notes=[0,.5].map(p=>{const q=(t+p)%1;return at(60+200*(p?1:0)+10*S(q),130-70*q,{op:(Math.sin(Math.PI*q)).toFixed(2)},stick([[0,0],[0,-26],[14,-30]],sd+150+p*9,4.2)+F`<ellipse cx="-5" cy="2" rx="8" ry="6" fill="${INK}"/>`)}).join('');
  return notes+potato({r:10*s,seed:sd,eyes:'happy',mouth:'wide',armL:[[88,176],[62,160-20*s],[50,130-30*s]],armR:[[230,176],[258,160+20*s],[270,130+30*s]],legL:[[136,262],[126,276+6*s],[112,286]],legR:[[184,262],[196,276-6*s],[208,286]]})};

// Laughing: it shakes, tears of joy
const yadhak=t=>{const sd=boil(t),b=A(S(t,3)),q=(t*2)%1;
  return potato({y:292-8*b,sq:.05*S(t,6),seed:sd,eyes:'happy',mouth:'big',armL:[[88,176],[104,206],[128,216]],armR:[[230,176],[214,206],[192,216]]})
    +[-1,1].map(s=>at(160+s*(70+40*q),150+50*q*q,{op:(1-q).toFixed(2)},F`<path d="${smooth(shake([[0,-10],[7,2],[0,8],[-7,2]],1,sd+s))}" fill="${K.blue}" stroke="${INK}" stroke-width="3"/>`)).join('')};

export default {
  infijar:{draw:infijar,still:.8,n:18,ms:110}, limadha:{draw:limadha,still:.1,n:12,ms:120}, kaslan:{draw:kaslan,still:.25,n:12,ms:140}, juaan:{draw:juaan,still:.25,n:12,ms:120},
  marhaba:{draw:marhaba,still:.25,n:12,ms:100}, ahibbuk:{draw:ahibbuk,still:.25,n:12,ms:110}, daykh:{draw:daykh,still:.1,n:12,ms:100}, naasan:{draw:naasan,still:.6,n:14,ms:130},
  yarqus:{draw:yarqus,still:.25,n:12,ms:110}, yadhak:{draw:yadhak,still:.15,n:12,ms:80}
};
