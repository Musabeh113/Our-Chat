/* What the five packs in styles share: the falcon (Chibi), the karak cup (Kawaii), the potato (cute-ugly), the camel (a meme) and the clay cat.
   Drawn for Our chat, here, as code, like the rest of this folder. Each pack has its own pen, because the way it is drawn is the point:
   a thick dark line, a soft warm line, a line that shakes like a child's, a black marker line, and no line at all, only light.
   There are no words on these stickers: what they say is in their faces. */
import {F,at,circle,oval,line} from './draw.mjs';
export {F,at,circle,oval,line};
export const TAU=Math.PI*2;
export const S=(t,k=1,p=0)=>Math.sin(TAU*(t*k+p)),A=Math.abs;
export const lerp=(a,b,q)=>a+(b-a)*q,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),seg=(t,a,b)=>clamp((t-a)/(b-a));
export const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,pop=t=>{const c=2.2;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
const n=v=>Math.round(v*100)/100;

// A pen: its ink and how wide its line is
export const pen=(ink,w)=>({
  ink,w,
  path:(d,fill,o={})=>F`<path d="${d}" fill="${fill}"${o.s===null?'':F` stroke="${o.s||ink}" stroke-width="${o.w||w}"`} stroke-linejoin="round" stroke-linecap="round"${o.a||''}/>`,
  circle:(x,y,r,fill,o={})=>circle(x,y,r,fill,Object.assign({s:ink,w},o)),
  oval:(x,y,rx,ry,fill,o={})=>oval(x,y,rx,ry,fill,Object.assign({s:ink,w},o)),
  line:(d,w2,c,a)=>line(d,c||ink,w2||w,a||'')
});

let uid=0;
export const reset2=()=>{uid=0};
export const id=p=>p+(++uid);
export const clip=(d,...c)=>{const k=id('q');return `<clipPath id="${k}"><path d="${d}"/></clipPath><g clip-path="url(#${k})">${c.join('')}</g>`};
// Light: a round one, lighter where it comes from
export const radial=(stops,cx=.5,cy=.3,r=.75,fx,fy)=>{const k=id('g');return [k,F`<radialGradient id="${k}" cx="${cx}" cy="${cy}" r="${r}"${fx!=null?F` fx="${fx}" fy="${fy}"`:''}>`+stops.map(([o,c,a])=>F`<stop offset="${o}" stop-color="${c}"${a!=null?F` stop-opacity="${a}"`:''}/>`).join('')+'</radialGradient>']};
export const blur=(sd)=>{const k=id('b');return [k,F`<filter id="${k}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`]};

/* ---------- a hand that shakes ---------- */
export const rng=seed=>{let a=seed>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
// A smooth line through the points, closed or open (Catmull-Rom)
export function smooth(p,closed=true){
  const m=p.length,g=i=>closed?p[(i+m)%m]:p[Math.max(0,Math.min(m-1,i))];let d=F`M${p[0][0]},${p[0][1]}`;
  for(let i=0;i<(closed?m:m-1);i++){const a=g(i-1),b=g(i),c=g(i+1),e=g(i+2);d+=F` C${b[0]+(c[0]-a[0])/6},${b[1]+(c[1]-a[1])/6} ${c[0]-(e[0]-b[0])/6},${c[1]-(e[1]-b[1])/6} ${c[0]},${c[1]}`}
  return d+(closed?' Z':'');
}
// The points moved a little, the same way for the same seed
export const shake=(p,amp,seed)=>{const r=rng(seed);return p.map(([x,y])=>[x+(r()-.5)*2*amp,y+(r()-.5)*2*amp])};
// An egg, a ball: points around it. top: how flat its top is, 0 to 1
export function ring(cx,cy,rx,ry,m=14,top=0,turn=0){
  return [...Array(m)].map((_,i)=>{const a=turn+i*TAU/m;let x=cx+rx*Math.cos(a),y=cy+ry*Math.sin(a);if(top&&y<cy-ry*(1-top))y=cy-ry*(1-top)+(y-(cy-ry*(1-top)))*.18;return [x,y]});
}
// A line that is drawn twice, a little apart, like a pencil that went over it again
export const sketch=(d1,d2,ink,w)=>line(d1,ink,w)+line(d2,ink,w*.55,' opacity=".55"');
export const wline=(pts,amp,seed,ink,w,a='')=>line(smooth(shake(pts,amp,seed),false),ink,w,a);
