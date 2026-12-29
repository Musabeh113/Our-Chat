/* Puts a photo together from its settings. Only those are kept, never copies of the photo. Every place and size in them is a part of the picture, so the
   small one on the screen and the one that is sent are the same. */
import {LOOKS,FRAMES} from './looks.js';

export const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c};
export const pen=(c,read)=>{const x=c.getContext('2d',{willReadFrequently:!!read});x.imageSmoothingQuality='high';return x};
// How much there is of each point, from 0 to 255
export function alpha(x,W,H){const d=new Uint32Array(x.getImageData(0,0,W,H).data.buffer),o=new Uint8ClampedArray(d.length);for(let i=0;i<o.length;i++)o[i]=d[i]>>>24;return o}
export const picture=async src=>{const i=new Image();i.src=src;await i.decode();return i};
const MOST=1600;     // the longer side, as in the app
export const shrink=i=>{const k=Math.min(1,MOST/Math.max(i.naturalWidth,i.naturalHeight)),c=canvas(i.naturalWidth*k,i.naturalHeight*k);pen(c).drawImage(i,0,0,c.width,c.height);return c};
const blob=(c,type,q)=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('blob')),type,q));

/* ---------- which part of the photo, and how it is turned ----------
   turn: by quarters, then flip, then lean in degrees, larger (zoom) so that no corner stays empty. box: what is left of that, [x, y, w, h] in parts */
export const WHOLE={turn:0,flip:false,lean:0,box:[0,0,1,1]};
export const frameOf=(g,p)=>g.turn%2?[p.height,p.width]:[p.width,p.height];
export const turned=g=>({...g,turn:(g.turn+(g.flip?3:1))%4,box:[1-g.box[1]-g.box[3],g.box[0],g.box[3],g.box[2]]});
export const flipped=g=>({...g,flip:!g.flip,lean:-g.lean,box:[1-g.box[0]-g.box[2],g.box[1],g.box[2],g.box[3]]});
export const zoom=(lean,[w,h])=>{const t=Math.abs(lean)*Math.PI/180;return (Math.cos(t)+Math.max(w/h,h/w)*Math.sin(t))*(t?1.003:1)};
// A small photo is made larger, or the words on it would not be clear
export function size(g,p,most){const [w,h]=frameOf(g,p),W=w*g.box[2],H=h*g.box[3],l=Math.max(W,H),k=Math.min(most/l,Math.max(1,900/l));return [Math.max(1,Math.round(W*k)),Math.max(1,Math.round(H*k))]}
// From a point of the photo to a point of the picture, W by H
function matrix(g,p,W,H){
  const f=frameOf(g,p),[w,h]=f,[x,y,a,b]=g.box,s=zoom(g.lean,f);
  return new DOMMatrix().scale(W/(a*w),H/(b*h)).translate(w/2-x*w,h/2-y*h).rotate(g.lean).scale(g.flip?-s:s,s).rotate(g.turn*90).translate(-p.width/2,-p.height/2);
}
export function take(g,p,W,H){const c=canvas(W,H),x=pen(c,true);x.setTransform(matrix(g,p,W,H));x.drawImage(p,0,0);return c}

/* ---------- a cut-out ----------
   {m: how much of each point is in it, all: the same with the parts that were put away, W, H, geo: how the photo lay when it was made} */
export function shape(m,W,H){const c=canvas(W,H),x=pen(c,true),I=x.createImageData(W,H);for(let i=0;i<m.length;i++)I.data[i*4+3]=m[i];x.putImageData(I,0,0);return c}
// The same cut-out when the photo lies in another way
export function moved(cut,g,p,W,H){
  const x=pen(canvas(W,H),true);x.setTransform(matrix(g,p,W,H).multiply(matrix(cut.geo,p,cut.W,cut.H).inverse()));x.drawImage(shape(cut.m,cut.W,cut.H),0,0);return alpha(x,W,H);
}
const SIDE=384,SMALL=320;     // of a sticker, as in «ملصقاتي». The small one is for an iPhone, which can only write PNG
// How thick the edge is, up to 7 percent of a sticker, which keeps its size. b: where the cut-out is
const rimOf=(rim,b)=>{if(!b||!rim)return 0;const e=SIDE*.07*Math.pow(rim/100,1.4);return e*Math.max(b[2]-b[0]+1,b[3]-b[1]+1)/(SIDE-2*e-8)};

/* ---------- words, faces and stickers ----------
   {kind: 'words', 'face' or 'pic', x, y: the middle, size: of the letters, or of the whole sticker, as a part of the shorter side, lean} */
const bright=c=>{const n=parseInt(c.slice(1),16);return (n>>16)*.3+(n>>8&255)*.59+(n&255)*.11>140},family=()=>getComputedStyle(document.body).fontFamily;
// No line is wider than some ten letters, and none is much shorter than the others
function lines(x,t,f){
  const fill=k=>{const out=[];let l='';t.words.trim().split(/\s+/).forEach(w=>{const n=l?l+' '+w:w;if(l&&x.measureText(n).width>k*f){out.push(l);l=w}else l=n});return [...out,l]};
  let a=fill(9.5);for(let k=9;k>3;k-=.5){const b=fill(k);if(b.length>a.length)break;a=b}return a;
}
// How large new words can be
export function fits(t){const x=pen(canvas(1,1));x.font=`700 100px ${family()}`;const l=lines(x,t,100);return Math.max(.05,Math.min(.17,.23/l.length,86/Math.max(...l.map(v=>x.measureText(v).width))))}
function one(t,S,pics){
  const f=Math.max(3,t.size*S),p=pics[t.pic],word=t.kind==='words',font=word?`700 ${f}px ${family()}`:`${f}px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif`;let c,x;
  if(p){const k=f/Math.max(p.width,p.height);c=canvas(p.width*k,p.height*k);pen(c).drawImage(p,0,0,c.width,c.height);return {c,w:c.width,h:c.height}}
  x=pen(canvas(1,1));x.font=font;const l=word?lines(x,t,f):[t.words],m=l.map(v=>x.measureText(v)),most=k=>Math.max(...m.map(v=>v[k])),plate=t.look==='plate',side=f*(!word?.06:plate?.42:.17),more=plate?f*.26:side,tall=f*1.36;
  const up=most('actualBoundingBoxAscent'),w=most('width')+2*side,h=up+most('actualBoundingBoxDescent')+(l.length-1)*tall+2*more,light=word&&bright(t.ink);
  c=canvas(w,h);x=pen(c);x.font=font;x.textAlign='center';x.lineJoin='round';x.direction=/[\u0590-\u08FF]/.test(t.words)?'rtl':'ltr';x.fillStyle=t.ink||'#000';
  if(plate){const r=Math.min(h/2,f*.5);x.beginPath();x.moveTo(r,0);x.arcTo(w,0,w,h,r);x.arcTo(w,h,0,h,r);x.arcTo(0,h,0,0,r);x.arcTo(0,0,w,0,r);x.fill();x.fillStyle=light?'#111':'#fff'}
  if(t.look==='edge'){x.lineWidth=f*.25;x.strokeStyle=light?t.dark:'#fff';l.forEach((v,i)=>x.strokeText(v,w/2,more+up+i*tall))}
  if(t.look==='soft'){x.shadowColor=light?'rgba(0,0,0,.6)':'rgba(255,255,255,.75)';x.shadowBlur=f*.18}
  l.forEach((v,i)=>x.fillText(v,w/2,more+up+i*tall));return {c,w,h};
}
// All around a shape, in one colour
export const around=(x,c,e,n)=>{for(let i=0;i<n;i++)x.drawImage(c,e+Math.cos(i/n*2*Math.PI)*e,e+Math.sin(i/n*2*Math.PI)*e)};
function ring(o,e){
  const q=canvas(o.c.width,o.c.height),y=pen(q),c=canvas(o.w+2*e,o.h+2*e),x=pen(c);y.drawImage(o.c,0,0);y.globalCompositeOperation='source-in';y.fillStyle='#fff';y.fillRect(0,0,q.width,q.height);around(x,q,e,24);x.drawImage(o.c,e,e);return {...o,c};
}

/* ---------- frames ---------- */
// How much of the picture the frame leaves: [x, y, w, h]
const inside=(f,W,H)=>{const [t,s,b]=f.edge.map(v=>v*Math.min(W,H));return [s,t,W-2*s,H-t-b]};
function frame(x,W,H,f){
  const S=Math.min(W,H),[a,b,w,h]=inside(f,W,H);x.fillStyle=f.ink;x.beginPath();x.rect(0,0,W,H);x.rect(a,b,w,h);x.fill('evenodd');
  if(f.line){     // and the eight-point star in the corners
    const [c,at,wide]=f.line,d=at*S;x.strokeStyle=c;for(const [e,k] of [[d,1],[d+wide*S*1.9,.45]]){x.lineWidth=Math.max(1,wide*S*k);x.strokeRect(e,e,W-2*e,H-2*e)}
    for(const u of [d,W-d])for(const v of [d,H-d])for(const [r,i] of [[.034,f.ink],[.024,c],[.01,f.ink]])for(const t of [0,Math.PI/4]){x.save();x.translate(u,v);x.rotate(t);x.fillStyle=i;x.fillRect(-r*S,-r*S,2*r*S,2*r*S);x.restore()}
  }
  if(f.weave)for(const down of [0,1]){     // rows of teeth, and diamonds between them
    const [pale,dark,warm]=f.weave,n=Math.max(4,Math.round(W/(b*.62))),u=W/n,bar=(v,t)=>{x.fillStyle=dark;x.fillRect(0,v*b,W,t*b)};
    const path=(c,l)=>{x.fillStyle=c;x.beginPath();l.forEach(([p,q],i)=>x[i?'lineTo':'moveTo'](p,q*b));x.fill()},teeth=(v,t)=>{for(let i=0;i<n*2;i++){const l=i*u/2;path(pale,[[l,v],[l+u/4,t],[l+u/2,v]])}};
    x.save();if(down){x.translate(0,H);x.scale(1,-1)}
    bar(0,.1);teeth(.1,.23);bar(.255,.03);bar(.76,.03);teeth(.91,.79);bar(.91,.09);
    for(let i=0;i<n;i++)for(const [r,c] of [[.2,dark],[.14,pale],[.08,i%2?warm:f.ink]]){const m=(i+.5)*u,k=r*u*1.55;path(c,[[m,.52-r],[m+k,.52],[m,.52+r],[m-k,.52]])}
    x.restore();
  }
}

/* ---------- all of it ---------- */
const cover=(x,p,W,H,low)=>{const w=p.naturalWidth||p.width,h=p.naturalHeight||p.height,k=Math.max(W/w,H/h);x.drawImage(p,(W-w*k)/2,(H-h*k)*low,w*k,h*k)};
const SCENE={space:.2,stars:.25,dunes:.62,waves:.55,city:.7,sakura:.4};     // which height of it is seen in a wide photo
// The four sliders, from -100 to 100, as the numbers of a filter: light, contrast, colour, warmth
function fine([light,con,sat,warm]){
  const l=light*.55,w=warm*.2,c=v=>[[0,Math.max(0,l*.12)],[128,128+v],[255,255+Math.min(0,l*.35)]];
  return light||con||sat||warm?{sat:1+sat/100*(sat>0?.8:1),con:1+con/100*(con>0?.55:.45),r:c(l+w),g:c(l),b:c(l-w)}:null;
}
// photo: a canvas. ask: work.js, a promise of an answer. pics: other pictures that the settings name
export function room(photo,ask,pics){
  const last={},made=new Map(),scenes={},alone=e=>e.cut&&!e.back;     // alone: without any background, so it is a sticker
  // Each step is kept until something it is made from changes. at: the size it is for
  const step=(at,name,key,make)=>{const s=last[at]=last[at]||{},k=JSON.stringify(key);if(!s[name]||s[name].k!==k){const v=make();s[name]={k,v};v.catch(()=>{delete s[name]})}return s[name].v};
  // On the same canvas as before when it is as large: an iPhone is slow to give the memory of an old one back, and then has none left
  const image=(at,as,px,W,H)=>{const s=last[at];let c=s[as];if(!c||c.width!==W||c.height!==H)c=s[as]=canvas(W,H);c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px),W,H),0,0);return c};
  // The photo in this size, with its filter and without its background
  async function layers(e,most,at){
    const g=e.geo,[W,H]=size(g,photo,most),{cut,back:b}=e,key=[W,H,g,cut&&cut.id];
    const box=await step(at,'base',key,async()=>{const px=pen(take(g,photo,W,H),true).getImageData(0,0,W,H).data.buffer;if(cut)await new Promise(r=>setTimeout(r));const mask=cut&&moved(cut,g,photo,W,H);return ask({what:'base',at,px,W,H,mask},mask?[px,mask.buffer]:[px])});
    const pic=await step(at,'pic',[key,e.better,e.look,e.much,e.fine],async()=>image(at,'c',await ask({what:'looks',at,better:e.better,look:LOOKS.find(l=>l.id===e.look),much:e.much,fine:fine(e.fine)}),W,H));
    const rim=cut?rimOf(e.rim,box):0,edge=rim<.4?null:await step(at,'edge',[key,rim],async()=>{
      // at half the size, and a little over the side of the picture
      const k=Math.min(1,800/Math.max(W,H)),p=Math.ceil(rim*k)+2,c=canvas(W*k+2*p,H*k+2*p),{width:w,height:h}=c,x=pen(c,true);x.drawImage(pic,p,p,W*k,H*k);
      const a=alpha(x,w,h);return {c:image(at,'e',await ask({what:'rim',a,W:w,H:h,e:rim*k},[a.buffer]),w,h),at:-p/k,w:w/k,h:h/k};
    });
    const back=!b||b.ink?null:b.pic?pics[b.pic]:await (scenes[b.scene]=scenes[b.scene]||picture('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(WALL_SCENES.find(s=>s.id===b.scene).svg().replace('<svg ','<svg width="900" height="1600" '))));
    return {W,H,pic,edge,rim,box,back,lean:g.lean};
  }
  // A thing on the photo, kept while only its place changes
  function thing(t,e,l){
    const S=Math.min(l.W,l.H),rim=alone(e)?l.rim:0,k=JSON.stringify([t.words,t.pic,t.ink,t.look,Math.round(t.size*S*4),Math.round(rim*4)]);let o=made.get(k);
    if(!o){o=one(t,S,pics);if(rim>.4)o=ring(o,rim);if(made.size>80)made.delete(made.keys().next().value);made.set(k,o)}return o;
  }
  // held: the thing that has a line around it
  function paint(x,e,l,held){
    const {W,H}=l,S=Math.min(W,H),f=!alone(e)&&FRAMES.find(f=>f.id===e.frame);x.save();
    if(f){const [a,b,w,h]=inside(f,W,H),k=Math.max(w/W,h/H);x.beginPath();x.rect(a,b,w,h);x.clip();x.translate(a+w/2-W/2*k,b+h/2-H/2*k);x.scale(k,k)}
    if(e.back&&e.back.ink){x.fillStyle=e.back.ink;x.fillRect(0,0,W,H)}else if(l.back)cover(x,l.back,W,H,SCENE[e.back.scene]||.5);
    if(e.cut){
      const p=e.put,n=l.edge,all=(c,blur,y)=>{x.shadowColor=c;x.shadowBlur=S*blur;x.shadowOffsetY=S*y;n?x.drawImage(n.c,n.at,n.at,n.w,n.h):x.drawImage(l.pic,0,0);x.shadowColor='transparent'};
      x.translate(W/2+p.x*W,H/2+p.y*H);x.rotate(p.lean);x.scale(p.size,p.size);x.translate(-W/2,-H/2);
      if(e.shade)all('rgba(0,0,0,.5)',.05,.022);if(e.glow)for(const v of [.09,.05,.025])all('#ffcf4d',v,0);if(n)all('transparent',0,0);
    }
    x.drawImage(l.pic,0,0);x.restore();if(f)frame(x,W,H,f);
    e.on.forEach((t,i)=>{
      const o=thing(t,e,l);x.save();x.translate(t.x*W,t.y*H);x.rotate(t.lean);x.drawImage(o.c,-o.c.width/2,-o.c.height/2);
      if(i===held){const w=o.w/2+S*.012,h=o.h/2+S*.012;x.lineWidth=S*.008;for(const c of ['rgba(0,0,0,.6)','#fff']){x.strokeStyle=c;x.strokeRect(-w,-h,2*w,2*h);x.setLineDash([S*.026,S*.02])}}
      x.restore();
    });
  }
  const half=(e,l,i)=>{const o=thing(e.on[i],e,l);return [o.w/2,o.h/2]};
  // Which thing is at this point. near: how far beside it still counts
  function hit(e,l,u,v,near){
    for(let i=e.on.length;i--;){const t=e.on[i],[w,h]=half(e,l,i),x=(u-t.x)*l.W,y=(v-t.y)*l.H,c=Math.cos(t.lean),s=Math.sin(t.lean);if(Math.abs(x*c+y*s)<w+near&&Math.abs(y*c-x*s)<h+near)return i}
    return -1;
  }
  async function whole(e,most,at){const l=await layers(e,most,at),c=canvas(l.W,l.H);paint(pen(c),e,l,-1);return c}
  // A sticker: only what is there, as large as its square has room for
  async function sticker(e,S,at){
    let l=await layers(e,540,at);const {W,H,box:q,rim}=l,p=e.put,X=[],Y=[];if(!q)throw new Error('empty');
    const add=(x,y,w,h,lean)=>{const c=Math.abs(Math.cos(lean)),s=Math.abs(Math.sin(lean));X.push(x-w*c-h*s,x+w*c+h*s);Y.push(y-w*s-h*c,y+w*s+h*c)};
    const dx=((q[0]+q[2]+1)/2-W/2)*p.size,dy=((q[1]+q[3]+1)/2-H/2)*p.size,c=Math.cos(p.lean),s=Math.sin(p.lean),grow=v=>(v+1+2*rim)/2*p.size;
    add(W/2+p.x*W+dx*c-dy*s,H/2+p.y*H+dx*s+dy*c,grow(q[2]-q[0]),grow(q[3]-q[1]),p.lean);e.on.forEach((t,i)=>{const [w,h]=half(e,l,i);add(t.x*W,t.y*H,w+rim,h+rim,t.lean)});
    const a=Math.min(...X),b=Math.min(...Y),w=Math.max(...X)-a,h=Math.max(...Y)-b,k=(S-(e.glow||e.shade?S*.1:8))/Math.max(w,h),o=canvas(S,S),x=pen(o);
    l=await layers(e,Math.min(MOST,Math.max(W,H)*k),at);x.translate(S/2-(a+w/2)*k,S/2-(b+h/2)*k);x.scale(k*W/l.W,k*W/l.W);paint(x,e,l,-1);return o;
  }
  // What is sent. {file, sticker}
  async function result(e){
    if(!alone(e))return {file:new File([await blob(await whole(e,MOST,'last'),'image/jpeg',.86)],'photo.jpg',{type:'image/jpeg'})};
    let b=await blob(await sticker(e,SIDE,'last'),'image/webp',.88);if(b.type!=='image/webp')b=await blob(await sticker(e,SMALL,'last'),'image/png');return {file:b,sticker:true};
  }
  return {layers,paint,hit,half,whole,sticker,result};
}
