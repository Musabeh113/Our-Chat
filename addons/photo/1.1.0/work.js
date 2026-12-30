/* The arithmetic of the photo editor, in a worker, so that the page stays free. A filter is a few numbers (looks.js), and the same code makes the preview
   and the photo that is sent. Sizes are parts of the photo, so that the two look the same. */
'use strict';
const grey=(d,n)=>{const l=new Float32Array(n);for(let i=0;i<n;i++)l[i]=.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2];return l};
// Running means: as fast for a wide one as for a narrow one
function soft(l,W,H,r){
  const t=new Float32Array(W*H),o=new Float32Array(W*H),c=new Float32Array(W),k=2*r+1,to=(v,n)=>Math.max(0,Math.min(n-1,v));let x,y,s;
  for(y=0;y<H;y++){const a=y*W;s=0;for(x=-r;x<=r;x++)s+=l[a+to(x,W)];for(x=0;x<W;x++){t[a+x]=s/k;s+=l[a+Math.min(W-1,x+r+1)]-l[a+Math.max(0,x-r)]}}
  for(y=-r;y<=r;y++){const a=to(y,H)*W;for(x=0;x<W;x++)c[x]+=t[a+x]}
  for(y=0;y<H;y++){const a=y*W,b=to(y+r+1,H)*W,e=to(y-r,H)*W;for(x=0;x<W;x++){o[a+x]=c[x]/k;c[x]+=t[b+x]-t[e+x]}}
  return o;
}
const blur=(l,W,H,r)=>soft(soft(l,W,H,r),W,H,r);
// How sharply the light changes
function edges(l,W,H,s){
  const o=new Float32Array(W*H);
  for(let y=0;y<H;y++){
    const m=y*W,u=Math.max(0,y-s)*W,v=Math.min(H-1,y+s)*W;
    for(let x=0;x<W;x++){const p=Math.max(0,x-s),q=Math.min(W-1,x+s),a=l[u+p],b=l[u+q],c=l[v+p],d=l[v+q],e=b+2*l[m+q]+d-a-2*l[m+p]-c,f=c+2*l[v+x]+d-a-2*l[u+x]-b;o[m+x]=Math.sqrt(e*e+f*f)}
  }
  return o;
}
// A smooth line through some points (monotone cubic)
function curve(p){
  const n=p.length,d=[],m=[],t=new Uint8ClampedArray(256);
  for(let i=0;i<n-1;i++)d.push((p[i+1][1]-p[i][1])/(p[i+1][0]-p[i][0]));
  for(let i=0;i<n;i++)m.push(i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:2/(1/d[i-1]+1/d[i]));
  for(let i=0,j=0;i<256;i++){while(j<n-2&&i>p[j+1][0])j++;const h=p[j+1][0]-p[j][0],x=Math.max(0,Math.min(1,(i-p[j][0])/h)),y=x*x,z=y*x;t[i]=(2*z-3*y+1)*p[j][1]+(z-2*y+x)*h*m[j]+(3*y-2*z)*p[j+1][1]+(z-y)*h*m[j+1]}
  return t;
}

/* ---------- colours ----------
   sat, con: colour and contrast, 1 is as it was. mix: the three made of each other. r, g, b: a curve for each. dark: the corners. grain */
const FLAT=[[0,0],[255,255]];
function tone(d,W,H,{sat=1,con=1,mix,r=FLAT,g=FLAT,b=FLAT,dark=0,grain=0}){
  const o=(1-con)*127.5,t=(1-sat)*con,h=.2126*t,k=.7152*t,l=.0722*t,z=sat*con;
  let m=[h+z,k,l,o,h,k+z,l,o,h,k,l+z,o];
  if(mix)m=[0,4,8].flatMap(r=>[0,1,2,3].map(q=>mix[r]*m[q]+mix[r+1]*m[4+q]+mix[r+2]*m[8+q]+(q===3?mix[r+3]:0)));
  const [m0,m1,m2,m3,m4,m5,m6,m7,m8,m9,ma,mb]=m,R=curve(r),G=curve(g),B=curve(b),cx=W/2,cy=H/2,far=1/(cx*cx+cy*cy),cell=Math.max(1,Math.max(W,H)/640);
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i+=4){
    const r=d[i],g=d[i+1],b=d[i+2];let p=m0*r+m1*g+m2*b+m3,q=m4*r+m5*g+m6*b+m7,s=m8*r+m9*g+ma*b+mb;
    p=R[p<0?0:p>255?255:p+.5|0];q=G[q<0?0:q>255?255:q+.5|0];s=B[s<0?0:s>255?255:s+.5|0];
    if(dark){const e=((x-cx)*(x-cx)+(y-cy)*(y-cy))*far,f=1-dark*e*e;p*=f;q*=f;s*=f}
    if(grain){let e=Math.imul((x/cell|0)+(y/cell|0)*7919+1,1597334677);e=Math.imul(e^e>>>15,2246822519);e=(((e^e>>>13)>>>0)/4294967296-.5)*2*grain;p+=e;q+=e;s+=e}
    d[i]=p;d[i+1]=q;d[i+2]=s;
  }
}
// «حسّنها»: more light, no tint, and small things stand out, all by what is in the photo
function better(d,W,H){
  const n=W*H,h=[0,1,2].map(()=>new Uint32Array(256));for(let i=0;i<d.length;i++)if((i&3)<3)h[i&3][d[i]]++;
  const end=(h,v,by)=>{for(let s=h[v];s<n*.005&&h[v+by]!==undefined;s+=h[v])v+=by;return v},lo=h.map(h=>end(h,0,1)),hi=h.map(h=>end(h,255,-1));
  // half of the way for each colour by itself: all of it would spoil a sunset
  const L=Math.min(...lo),U=Math.max(...hi),to=[0,1,2].map(c=>{const a=(lo[c]+L)/2,k=255/Math.max(70,(hi[c]+U)/2-a);return v=>v+((v-a)*k-v)*.85});
  let mean=0;[.3,.59,.11].forEach((w,c)=>h[c].forEach((m,v)=>{mean+=w*m*Math.max(0,Math.min(255,to[c](v)))/n}));
  const up=Math.max(0,Math.min(36,(112-mean)*.5)),[r,g,b]=to.map(f=>[[0,f(0)],[118,f(118)+up],[255,f(255)]]);
  tone(d,W,H,{sat:1.12,r,g,b});
  const l=grey(d,n),f=soft(l,W,H,Math.max(1,Math.round(Math.max(W,H)/540)));
  for(let i=0;i<n;i++){const e=Math.max(-26,Math.min(26,(l[i]-f[i])*.55));for(let c=0;c<3;c++)d[i*4+c]+=e}
}

/* ---------- drawn looks ----------
   flat: calm patches, that wide in a photo of 640 (of four corners around each point, the calmest: Kuwahara). step, rich: how few colours, and how
   strong. line: from which edge on, how fast, how dark. glow: only the edges, lit from one colour to another */
function drawn(d,W,H,l){
  const n=W*H,k=Math.max(W,H)/640,s=Math.max(1,Math.round(k)),L=grey(d,n),E=edges(blur(L,W,H,s),W,H,s);
  if(l.glow){
    const [a,b,low,up]=l.glow,g=blur(E,W,H,Math.max(1,Math.round(3*k)));
    for(let i=0;i<n;i++){const t=i%W/W*.6+(i/W|0)/H*.4,e=Math.min(1,Math.max(0,E[i]-8)/100)*.95+Math.min(1,g[i]/95)*.42;for(let c=0;c<3;c++)d[i*4+c]=low[c]+L[i]/255*up[c]+(a[c]*(1-t)+b[c]*t)*e}
    return;
  }
  // Sums from the corner on: the light, its square, three colours. Some rows at a time, or a weak phone runs out of memory
  const R=Math.max(2,Math.round(l.flat*k)),out=new Uint8ClampedArray(n*3),w=W+1,rows=160,[A,B,...S]=[0,1,2,3,4].map(()=>new Uint32Array(w*(Math.min(H,rows+2*R)+1))),[S0,S1,S2]=S;
  for(let top=0;top<H;top+=rows){
    const end=Math.min(H,top+rows),y0=Math.max(0,top-R),y1=Math.min(H,end+R);
    for(let y=y0;y<y1;y++){
      let a=0,b=0,c=0,e=0,f=0,j=y*W*4,p=(y-y0)*w+1,q=p+w;
      for(let x=0;x<W;x++,j+=4,p++,q++){const v=L[y*W+x]+.5|0;S0[q]=S0[p]+(a+=d[j]);S1[q]=S1[p]+(b+=d[j+1]);S2[q]=S2[p]+(c+=d[j+2]);A[q]=A[p]+(e+=v);B[q]=B[p]+(f+=v*v)}
    }
    for(let y=top;y<end;y++)for(let x=0;x<W;x++){
      let best=1e18,q0=0,q1=0,q2=0,q3=0,m=1;
      for(let c=0;c<4;c++){
        const xa=c&1?x:Math.max(0,x-R),xb=c&1?Math.min(W,x+R+1):x+1,ya=(c&2?y:Math.max(0,y-R))-y0,yb=(c&2?Math.min(H,y+R+1):y+1)-y0,z=(xb-xa)*(yb-ya);
        const a=yb*w+xb,b=ya*w+xb,e=yb*w+xa,f=ya*w+xa,u=(A[a]-A[b]-A[e]+A[f]>>>0)/z,v=(B[a]-B[b]-B[e]+B[f]>>>0)/z-u*u;
        if(v<best){best=v;q0=a;q1=b;q2=e;q3=f;m=z}
      }
      const i=(y*W+x)*3;out[i]=(S0[q0]-S0[q1]-S0[q2]+S0[q3]>>>0)/m;out[i+1]=(S1[q0]-S1[q1]-S1[q2]+S1[q3]>>>0)/m;out[i+2]=(S2[q0]-S2[q1]-S2[q2]+S2[q3]>>>0)/m;
    }
  }
  const [from,over,dark]=l.line||[1e9,1,0],step=l.step||1,rich=l.rich||1;
  for(let i=0;i<n;i++){
    const z=.3*out[i*3]+.59*out[i*3+1]+.11*out[i*3+2],j=1-Math.min(1,Math.max(0,(E[i]-from)/over))*dark;
    for(let c=0;c<3;c++)d[i*4+c]=(Math.round((z+(out[i*3+c]-z)*rich)/step)*step*1.05+4)*j;
  }
}

/* ---------- the photo at one size, and how it looks ----------
   Each size stays here, so moving a slider only does what that slider changes */
const kept={};
function base({at,px,W,H,mask}){     // says where the cut-out is: left, top, right, bottom
  const A=new Uint8ClampedArray(px),b=[W,H,-1,-1];kept[at]={A,W,H,mask};if(!mask)return null;
  own(A,mask,W,H);
  for(let i=0;i<mask.length;i++)if(mask[i]>24){const x=i%W,y=i/W|0;if(x<b[0])b[0]=x;if(x>b[2])b[2]=x;if(y<b[1])b[1]=y;b[3]=y}
  return b[2]<0?null:b;
}
function looks({at,better:good,look:l,much,fine}){
  const s=kept[at],{A,W,H,mask}=s;if(good&&!s.good)better(s.good=A.slice(),W,H);
  const from=good?s.good:A,key=good+JSON.stringify(l);
  if(s.key!==key){s.key=key;s.done=from;if(l)(l.flat||l.glow?drawn:tone)(s.done=from.slice(),W,H,l)}
  const o=s.done.slice();
  if(l&&much<1)for(let i=0;i<o.length;i++)o[i]=from[i]+(o[i]-from[i])*much;
  if(fine)tone(o,W,H,fine);
  if(mask)for(let i=0;i<mask.length;i++)o[i*4+3]=mask[i];
  return o;
}
// The edge of a cut-out still has some of the old background. It gets the colour of what is just inside
function own(d,m,W,H){
  const n=W*H,r=Math.max(2,Math.round(Math.max(W,H)/200)),near=f=>{const l=new Float32Array(n);for(let i=0;i<n;i++)if(m[i]>249)l[i]=f(i);return blur(l,W,H,r)},sum=near(()=>1);
  for(let c=0;c<3;c++){const l=near(i=>d[i*4+c]);for(let i=0;i<n;i++)if(m[i]&&m[i]<250&&sum[i]>.02){const a=m[i]/255;d[i*4+c]=d[i*4+c]*a+l[i]/sum[i]*(1-a)}}
}

// From some points to those beside them that pass the test, and on from there. mark(j,i): j was reached, from i
const flood=(w,n)=>{const q=new Int32Array(n);return (from,ok,mark)=>{let b=0,e=0;for(const s of from)q[e++]=s;while(b<e){const i=q[b++],x=i%w;for(const j of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w<n?i+w:-1])if(j>=0&&ok(j)){mark(j,i);q[e++]=j}}return q.subarray(0,e)}};

/* ---------- the edge of a sticker: white, up to e from the shape ---------- */
function rim({a,W,H,e}){
  const n=W*H,shape=new Uint8Array(n),go=flood(W,n),no=1e9,f=new Float32Array(n).fill(no),o=new Uint8ClampedArray(n*4);
  // without specks: each would get an edge of its own
  for(let s=0;s<n;s++)if(!shape[s]&&a[s]>127){shape[s]=1;const l=go([s],j=>!shape[j]&&a[j]>127,j=>{shape[j]=1});if(l.length>=Math.max(12,n*.0005))for(const i of l)f[i]=0}
  // how far each point is from it, squared (Felzenszwalb and Huttenlocher 2012)
  const m=Math.max(W,H),g=new Float32Array(m),v=new Int16Array(m),z=new Float32Array(m+1),pass=(at,step,n)=>{
    for(let q=0;q<n;q++)g[q]=f[at+q*step];let k=0;v[0]=0;z[0]=-no;z[1]=no;
    for(let q=1;q<n;q++){let s;for(;;){const r=v[k];s=(g[q]+q*q-g[r]-r*r)/(2*(q-r));if(s>z[k]||!k)break;k--}k++;v[k]=q;z[k]=s;z[k+1]=no}
    k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const r=v[k];f[at+q*step]=(q-r)*(q-r)+g[r]}
  };
  for(let x=0;x<W;x++)pass(x,W,H);for(let y=0;y<H;y++)pass(y*W,1,W);
  for(let i=0;i<n;i++)if(f[i]<(e+1)*(e+1)){o[i*4]=o[i*4+1]=o[i*4+2]=255;o[i*4+3]=255*(e+.5-Math.sqrt(f[i]))}
  return o;
}

/* ---------- by hand ----------
   mask: the cut-out. all: the same, with the parts that were put away. P: the photo, W by H */
let P,W,H;
const hand=m=>{P=new Uint8ClampedArray(m.px);W=m.W;H=m.H;return 1};
// The things that stand apart in a cut-out. Small ones that are close together are one, like the letters of a word. at(i): the nearest
function things(m){
  const k=Math.max(1,Math.max(W,H)/240),w=Math.ceil(W/k),h=Math.ceil(H/k),n=w*h,go=flood(w,n),on=new Uint8Array(n),wide=new Uint8Array(n),own=new Uint8Array(n),r=7;
  for(let i=0;i<n;i++)on[i]=m[Math.min(H-1,((i/w|0)+.5)*k|0)*W+Math.min(W-1,(i%w+.5)*k|0)]>127;
  const label=a=>{const id=new Int32Array(n),size=[0];for(let s=0;s<n;s++)if(a[s]&&!id[s]){const c=id[s]=size.length;size.push(go([s],j=>a[j]&&!id[j],j=>{id[j]=c}).length)}return {id,size}};
  const a=label(on),all=a.size.reduce((x,y)=>x+y),most=Math.max(...a.size),big=a.size.map(s=>s===most||s>=all*.25);
  for(let i=0;i<n;i++)if(on[i]&&!big[a.id[i]]){const x=i%w,y=i/w|0;for(let v=Math.max(0,y-r);v<=Math.min(h-1,y+r);v++)wide.fill(1,v*w+Math.max(0,x-r),v*w+Math.min(w-1,x+r)+1)}
  const b=label(wide),sum={},no={},from=[];let c=0;
  for(let i=0;i<n;i++)if(on[i]&&!big[a.id[i]])sum[b.id[i]]=(sum[b.id[i]]||0)+1;
  for(let i=0;i<n;i++)if(on[i]){const B=big[a.id[i]],key=B?-a.id[i]:b.id[i];if(B||sum[key]>=all*.05){own[i]=no[key]=no[key]||++c;from.push(i)}}
  go(from,j=>!own[j],(j,i)=>{own[j]=own[i]});
  return {n:c,at:i=>own[Math.min(h-1,(i/W|0)/k|0)*w+Math.min(w-1,i%W/k|0)]};
}
// How much of each thing there is
const amount=(o,m)=>{const l=[];for(let i=0;i<m.length;i++)if(m[i]>127){const k=o.at(i);l[k]=(l[k]||0)+1}return l};
// A touch: that thing goes, or comes back
function touch({mask,all,at:[x,y]}){
  const o=things(all);if(o.n<2)return {say:'one'};
  const L=o.at((y|0)*W+(x|0)),m=mask.slice(),now=amount(o,mask),out=(now[L]||0)>(amount(o,all)[L]||0)*.5;if(out&&!now.some((v,k)=>v&&k!==L))return {say:'one'};
  for(let i=0;i<m.length;i++)if(o.at(i)===L)m[i]=out?0:all[i];
  return {mask:m,all,n:o.n,say:out?'gone':''};
}
// The same with the eraser, but not for the largest one
function lift(mask,all,[x,y],r){
  const o=things(all),size=amount(o,mask);let L=0,near=r*r;if(o.n<2)return;
  for(let i=0;i<mask.length;i++)if(mask[i]>127){const d=(i%W-x)**2+((i/W|0)-y)**2;if(d<near){near=d;L=o.at(i)}}
  if(L&&!size.every(v=>v<=size[L]))return {mask:mask.map((v,i)=>o.at(i)===L?0:v),all,n:o.n,say:'gone'};
}
// After the brush: no crumbs where something was erased, no pinholes where something was added
function clean(m,all,on,[X,Y,w,h],before,was){
  const n=W*H,seen=new Uint8Array(n),go=flood(W,n),small=Math.max(60,m.reduce((a,v)=>a+(v>127),0)*.012),is=on?i=>m[i]<=127:i=>m[i]>24;
  for(let y=Y;y<Y+h;y++)for(let x=X;x<X+w;x++){
    const s=y*W+x;if(seen[s]||!is(s))continue;seen[s]=1;const l=go([s],j=>!seen[j]&&is(j),j=>{seen[j]=1});
    if(l.length<small&&!(on&&l.some(i=>i%W%(W-1)===0||i<W||i>=n-W)))for(const i of l)m[i]=all[i]=on?255:0;
  }
  const o=things(was);if(on||o.n<2)return;     // what is left of a thing that is mostly gone
  const had=amount(o,before),left=amount(o,m),top=Math.max(...had.filter(Boolean));for(let i=0;i<n;i++){const k=o.at(i);if(had[k]<top&&left[k]<had[k]*.4)m[i]=all[i]=0}
}
// Where a round pen goes along a path, r on each side
function pen(p,r,X,Y,w,h){
  const o=new Uint8Array(w*h),dot=(a,b)=>{for(let y=Math.max(0,Math.ceil(b-r));y<=Math.min(h-1,b+r);y++){const s=Math.sqrt(r*r-(y-b)*(y-b)),l=Math.max(0,Math.ceil(a-s)),e=Math.min(w-1,Math.floor(a+s));if(e>=l)o.fill(1,y*w+l,y*w+e+1)}};
  p.forEach((q,i)=>{const a=p[Math.max(0,i-1)],n=Math.max(1,Math.ceil(Math.hypot(q[0]-a[0],q[1]-a[1])/Math.max(1,r/3)));for(let k=1;k<=n;k++)dot(a[0]+(q[0]-a[0])*k/n-X-.5,a[1]+(q[1]-a[1])*k/n-Y-.5)});
  return o;
}
// What a closed line goes around, four looks at each row
function within(p){
  const o=new Float32Array(W*H);
  for(let q=.125;q<H;q+=.25){
    const x=[];let turn=0;p.forEach((a,i)=>{const b=p[(i+1)%p.length];if(a[1]<=q!==b[1]<=q)x.push([a[0]+(b[0]-a[0])*(q-a[1])/(b[1]-a[1]),a[1]<b[1]?1:-1])});x.sort((a,b)=>a[0]-b[0]);
    for(let i=0;i<x.length-1;i++){turn+=x[i][1];if(turn){const a=Math.max(0,x[i][0]),b=Math.min(W,x[i+1][0]);for(let c=a|0;c<b;c++)o[(q|0)*W+c]+=(Math.min(b,c+1)-Math.max(a,c))/4}}
  }
  return o;
}
/* A line that closes, moved to the clearest edge near it: the photo is read across the line, as far as the finger is wide, and of all ways round the best is
   taken (dynamic programming) */
function snap(path,r){
  // the same line in even steps, and smoother than a finger draws
  const q=[...path,path[0]],even=[];let rest=0;for(let i=1;i<q.length;i++){const a=q[i-1],b=q[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);let t=rest;for(;t<d;t+=2)even.push([a[0]+(b[0]-a[0])*t/d,a[1]+(b[1]-a[1])*t/d]);rest=t-d}
  const N=even.length,at=i=>((i%N)+N)%N,p=even.map((_,i)=>{let x=0,y=0,g=0;for(let k=-6;k<=6;k++){const w=Math.exp(-k*k/14),e=even[at(i+k)];x+=e[0]*w;y+=e[1]*w;g+=w}return [x/g,y/g]});
  const turn=Math.sign(p.reduce((a,e,i)=>{const n=p[at(i+1)];return a+e[0]*n[1]-n[0]*e[1]},0))||1,out=p.map((_,i)=>{const a=p[at(i-5)],b=p[at(i+5)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[1]-a[1])/d*turn,(a[0]-b[0])/d*turn]});
  // how clear an edge is at each step across, and whether it is a dark line
  const K=Math.max(2,Math.round(r)),M=2*K+1,cost=new Float32Array(N*M),ink=new Uint8Array(N*M),v=new Float32Array((M+4)*4);
  for(let i=0;i<N;i++){
    for(let k=0;k<M+4;k++){const d=k-2-K,x=Math.max(0,Math.min(W-1.001,p[i][0]+out[i][0]*d)),y=Math.max(0,Math.min(H-1.001,p[i][1]+out[i][1]*d)),X=x|0,Y=y|0,a=x-X,b=y-Y,o=(Y*W+X)*4;for(let c=0;c<3;c++)v[k*4+c]=(P[o+c]*(1-a)+P[o+4+c]*a)*(1-b)+(P[o+W*4+c]*(1-a)+P[o+W*4+4+c]*a)*b;v[k*4+3]=v[k*4]*.3+v[k*4+1]*.59+v[k*4+2]*.11}
    for(let k=0;k<M;k++){const u=(k+2)*4,step=(Math.abs(v[u+4]-v[u-4])+Math.abs(v[u+5]-v[u-3])+Math.abs(v[u+6]-v[u-2]))/3,dip=Math.min(v[u-5],v[u+11])-v[u+3];if(dip>14&&dip>=step*.6)ink[i*M+k]=1;cost[i*M+k]=1-Math.min(1,Math.max(step,dip*1.2)/70)+.22*Math.abs(k-K)/K}
  }
  // twice round, so that the end meets the beginning
  const T=2*N,from=new Int8Array(T*M),way=[];let a=cost.slice(0,M),b=new Float32Array(M),k=0;
  for(let i=1;i<T;i++){const c=(i%N)*M;for(let k=0;k<M;k++){let m=1e9,w=0;for(let d=-2;d<=2;d++){const z=a[k+d]+Math.abs(d)*.12;if(z<m){m=z;w=d}}b[k]=m+cost[c+k];from[i*M+k]=w}[a,b]=[b,a]}
  for(let i=1;i<M;i++)if(a[i]<a[k])k=i;for(let i=T-1;i>0;i--){if(i<T-(N>>1)&&i>=T-(N>>1)-N)way[i%N]=k;k+=from[i*M+k]}
  return p.map((e,i)=>{const w=way[i]===undefined?K:way[i],d=w-K+(ink[i*M+w]?1.2:0);return [e[0]+out[i][0]*d,e[1]+out[i][1]*d]});
}
/* The brush. Under the middle of the finger everything counts, and from there to its rim only what looks more like the middle than like the other side, and
   not beyond a clear edge. shut: the line closes, and takes all that is inside */
function brush({mask,all,path,r,on,tap,shut}){
  const gone=tap&&!on&&lift(mask,all,path[0],r);if(gone)return gone;
  const m=mask.slice(),was=all.slice(),done=box=>{clean(m,was,on,box,mask,all);return {mask:m,all:was,n:things(was).n}},put=(j,v)=>{for(const a of [m,was])a[j]=on?Math.max(a[j],v):Math.min(a[j],255-v)};
  if(shut){within(snap(path,r)).forEach((v,i)=>{if(v)put(i,v*255)});return done([0,0,W,H])}
  const R=r*1.8+3,lim=(c,n)=>{const l=path.map(q=>q[c]),a=Math.max(0,Math.min(...l)-R|0);return [a,Math.min(n,Math.max(...l)+R|0)-a]},[X,w]=lim(0,W),[Y,h]=lim(1,H),n=w*h,J=i=>(Y+(i/w|0))*W+X+i%w;
  const core=pen(path,Math.max(1,r*.4),X,Y,w,h),full=pen(path,r,X,Y,w,h),wide=pen(path,r*1.7,X,Y,w,h),mine=[],other=[];
  for(let i=0;i<n;i++)if(core[i])mine.push(J(i));else if(wide[i]&&!full[i]&&(m[J(i)]>127)!==on)other.push(J(i));
  if(!mine.length)return {};
  const heap=l=>{     // five colours that stand for many points, and how much there is of each
    const n=Math.min(500,l.length),s=[];for(let i=0;i<n;i++){const j=l[i*l.length/n|0]*4;s.push([P[j],P[j+1],P[j+2]])}
    s.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]);let c=[.04,.27,.5,.73,.96].map(v=>[...s[v*(n-1)|0],0]);
    for(let t=0;t<6;t++){const a=c.map(()=>[0,0,0,0]);for(const v of s){let b=0,d=1e9;c.forEach((u,i)=>{const e=(v[0]-u[0])**2+(v[1]-u[1])**2+(v[2]-u[2])**2;if(e<d){d=e;b=i}});for(let i=0;i<3;i++)a[b][i]+=v[i];a[b][3]++}c=a.map((v,i)=>v[3]?[v[0]/v[3],v[1]/v[3],v[2]/v[3],v[3]/n]:[...c[i].slice(0,3),0])}
    return c;
  },much=(c,j)=>{let d=0;for(const u of c)d+=u[3]*Math.exp(-((P[j*4]-u[0])**2+(P[j*4+1]-u[1])**2+(P[j*4+2]-u[2])**2)/968);return d};
  const A=heap(mine),B=other.length>40?heap(other):null,like=i=>!B||much(A,J(i))>=much(B,J(i))*.45;
  // a clear edge is much more than what is usual in the middle
  const L=new Uint8Array(n),E=new Uint8Array(n),usual=new Uint32Array(256),t=new Uint8Array(n),out=new Uint8Array(n),go=flood(w,n);for(let i=0;i<n;i++){const j=J(i)*4;L[i]=P[j]*.3+P[j+1]*.59+P[j+2]*.11}
  const around=(i,d,f)=>{const x=i%w,y=i/w|0;for(let v=Math.max(0,y-d);v<=Math.min(h-1,y+d);v++)for(let u=Math.max(0,x-d);u<=Math.min(w-1,x+d);u++)f(v*w+u)};
  for(let i=0;i<n;i++)if(full[i]){let a=255,b=0;around(i,1,j=>{const l=L[j];if(l<a)a=l;if(l>b)b=l});E[i]=b-a;if(core[i])usual[E[i]]++}
  let c=0,most=0;while(c<mine.length*.8)c+=usual[most++];const clear=most>55?256:Math.max(28,most*2.2),from=[],rest=[];     // a middle full of edges, such as letters: they say nothing
  for(let i=0;i<n;i++)if(core[i]){t[i]=2;from.push(i)}else if(!full[i]){out[i]=1;rest.push(i)}else if(like(i))t[i]=E[i]<clear?1:3;
  go(from,j=>t[j]===1,j=>{t[j]=2});
  // up to the edge itself, and no holes
  for(let k=0;k<2;k++){const l=[];t.forEach((v,i)=>{if(v===3)around(i,1,j=>{if(t[j]===2&&(j%w===i%w||Math.abs(j-i)===1))l.push(i)})});for(const i of l)t[i]=2}
  go(rest,j=>!out[j]&&t[j]!==2,j=>{out[j]=1});
  for(let i=0;i<n;i++){let s=0,c=0;around(i,2,j=>{s+=1-out[j];c++});const v=Math.min(1,(s/c-.25)*2)*255;if(v>0)put(J(i),v)}     // a soft edge
  return done([X,Y,w,h]);
}

const DO={base,looks,rim,hand,touch,brush,parts:m=>things(m.all).n};
onmessage=e=>{
  const {id,what}=e.data;
  try{const r=DO[what](e.data);postMessage({id,r},r&&r.buffer?[r.buffer]:[])}catch(x){postMessage({id,error:String(x&&x.message||x)})}
};
