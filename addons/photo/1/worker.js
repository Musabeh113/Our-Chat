/* Takes the background out of a photo, here on the phone. A model is a list of steps (<name>.json) and its weights (<name>.bin, 16-bit floats);
   TensorFlow.js does the arithmetic. In a worker, so that the page stays free. The page ends the worker when it is done, and the memory goes with it. */
importScripts('tf-core.min.js','tf-backend-wasm.min.js');
let engine,nets={};
const start=()=>engine=engine||(async()=>{const t=performance.now();tf.wasm.setWasmPaths(new URL('./',self.location.href).href);await tf.setBackend('wasm');await tf.ready();return performance.now()-t})();
// 16-bit floats, as the 32-bit ones that the engine wants
function wide(b,at,n){
  const h=new Uint16Array(b,at,n),o=new Float32Array(n),u=new Uint32Array(o.buffer);
  for(let i=0;i<n;i++){const v=h[i],e=v>>10&31,m=v&1023;if(e)u[i]=(v&32768)<<16|(e+112)<<23|m<<13;else o[i]=(v&32768?-1:1)*m*5.960464477539063e-8}
  return o;
}
async function load(name,model){
  const t=performance.now(),{steps,weights}=model.plan;
  nets[name]=Object.assign({},model.plan,{w:weights.map(([s,at])=>tf.tensor(wide(model.bytes,at,s.reduce((a,b)=>a*b,1)),s))});
  return performance.now()-t;
}
function run(net,x){
  const v={[net.first]:x},w=net.w,z=x.shape[1]/net.size;
  for(const [op,to,from,done,...a] of net.steps){
    const i=from.map(k=>v[k]),p=i[0];let y;
    if(op==='conv')y=tf.fused.conv2d({x:p,filter:w[a[0]],bias:w[a[1]],strides:a[2],pad:'same',dilations:a[3],activation:a[4]||'linear'});
    else if(op==='dw')y=tf.fused.depthwiseConv2d({x:p,filter:w[a[0]],bias:w[a[1]],strides:a[2],pad:'same',dilations:a[3],activation:a[4]||'linear'});
    else if(op==='tconv')y=tf.tidy(()=>tf.add(tf.conv2dTranspose(p,w[a[0]],[1,a[2],a[3],a[4]],a[5],'same'),w[a[1]]));
    else if(op==='max')y=tf.maxPool(p,2,2,'same');
    else if(op==='avg')y=tf.avgPool(p,p.shape.slice(1,3),1,'valid');
    else if(op==='up')y=tf.image.resizeBilinear(p,[a[0]*z,a[1]*z],!!a[2],a[3]===undefined||!!a[3]);
    else if(op==='cat')y=tf.concat(i,3);
    else if(op==='add')y=tf.add(p,i[1]);else if(op==='mul')y=tf.mul(p,i[1]);
    else if(op==='sig')y=tf.sigmoid(p);else if(op==='relu')y=tf.relu(p);
    else if(op==='hsw')y=tf.tidy(()=>tf.mul(p,tf.div(tf.relu6(tf.add(p,3)),6)));
    v[to]=y;done.forEach(k=>{v[k].dispose();delete v[k]});
  }
  return v[net.last];
}
/* ---------- from what the model says to a clean edge ---------- */
// Bilinear, from one size to another
function resize(m,w,h,W,H){
  const o=new Float32Array(W*H);
  for(let y=0;y<H;y++){
    const v=Math.max(0,Math.min(h-1,(y+.5)*h/H-.5)),a=v|0,b=Math.min(h-1,a+1),q=v-a;
    for(let x=0;x<W;x++){const u=Math.max(0,Math.min(w-1,(x+.5)*w/W-.5)),c=u|0,d=Math.min(w-1,c+1),p=u-c;o[y*W+x]=(m[a*w+c]*(1-p)+m[a*w+d]*p)*(1-q)+(m[b*w+c]*(1-p)+m[b*w+d]*p)*q}
  }
  return o;
}
// The parts that hang together: which one each point is in, and how large they are
function parts(m,w,h,test,seen,first){
  const q=new Int32Array(w*h),out=[];let n=first;
  for(let s=0;s<m.length;s++)if(!seen[s]&&test(m[s])){
    let a=0,b=0,edge=false;q[b++]=s;seen[s]=++n;
    while(a<b){const i=q[a++],x=i%w,y=i/w|0;if(!x||!y||x===w-1||y===h-1)edge=true;for(const j of [x&&i-1,x<w-1&&i+1,y&&i-w,y<h-1&&i+w])if(j&&!seen[j]&&test(m[j])){seen[j]=n;q[b++]=j}}
    out.push({n,size:b,edge});
  }
  return out;
}
// The small parts go, and small holes are filled
function tidy(m,w,h,on,small,hole){
  const seen=new Int32Array(w*h),all=parts(m,w,h,v=>v>=on,seen,0),most=all.reduce((a,p)=>Math.max(a,p.size),0),off=parts(m,w,h,v=>v<on,seen,all.length),why={};
  all.forEach(p=>{if(p.size<most*small)why[p.n]=0});off.forEach(p=>{if(!p.edge&&p.size<w*h*hole)why[p.n]=1});
  for(let i=0;i<m.length;i++)if(seen[i] in why)m[i]=why[seen[i]];
  return most/(w*h);
}
// What the hand drew around. A thing that is mostly inside the line stays whole, also where the finger cut into it; of a larger thing, only what is inside. Says how much is left
function inside(m,w,h,near){
  const seen=new Int32Array(w*h),all=parts(m,w,h,v=>v>=.3,seen,0),got={};let left=0,room=0;
  for(let i=0;i<m.length;i++){room+=near[i]>127;if(seen[i]&&near[i]>127)got[seen[i]]=(got[seen[i]]||0)+1}
  const how=[0];all.forEach(p=>{const s=(got[p.n]||0)/p.size;how[p.n]=s>=.7?2:s>=.04?1:0});
  for(let i=0;i<m.length;i++){const k=seen[i]?how[seen[i]]:1;if(k===0)m[i]=0;else if(k===1)m[i]*=near[i]/255;if(m[i]>=.3)left++}
  return left/(room||1);
}
// The engine sees nothing there: then the colours decide, those inside the line against those just outside it. And if they are the same, all that is inside
function colours(full,W,H,near,[X,Y,w,h]){
  const N=12,a=new Float32Array(N*N*N),b=new Float32Array(N*N*N),o=new Float32Array(W*H),at=i=>(full[i*4]*N>>8)*N*N+(full[i*4+1]*N>>8)*N+(full[i*4+2]*N>>8);let A=0,B=0,n=0;
  const each=f=>{for(let y=Y;y<Y+h;y++)for(let x=X;x<X+w;x++)f(y*W+x)};
  each(i=>{if(near[i]>127){a[at(i)]++;A++}else{b[at(i)]++;B++}});
  each(i=>{if(near[i]>127){const p=a[at(i)]/A,q=b[at(i)]/(B||1);if(p>q*1.6){o[i]=1;n++}}});
  if(n<A*.12)each(i=>{o[i]=near[i]/255});
  return o;
}
// Moves the edge to where the photo itself has one (a guided filter: He, Sun, Tang 2010)
function guide(p,I,w,h,r,eps){
  const mean=a=>{
    const o=new Float32Array(w*h),t=new Float32Array(w*h);
    for(let y=0;y<h;y++){let s=0,c=0;for(let x=0;x<Math.min(r,w);x++){s+=a[y*w+x];c++}for(let x=0;x<w;x++){if(x+r<w){s+=a[y*w+x+r];c++}if(x-r-1>=0){s-=a[y*w+x-r-1];c--}t[y*w+x]=s/c}}
    for(let x=0;x<w;x++){let s=0,c=0;for(let y=0;y<Math.min(r,h);y++){s+=t[y*w+x];c++}for(let y=0;y<h;y++){if(y+r<h){s+=t[(y+r)*w+x];c++}if(y-r-1>=0){s-=t[(y-r-1)*w+x];c--}o[y*w+x]=s/c}}
    return o;
  },n=w*h,mul=(a,b)=>{const o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=a[i]*b[i];return o};
  const mi=mean(I),mp=mean(p),ip=mean(mul(I,p)),ii=mean(mul(I,I)),a=new Float32Array(n),b=new Float32Array(n);
  for(let i=0;i<n;i++){a[i]=(ip[i]-mi[i]*mp[i])/(ii[i]-mi[i]*mi[i]+eps);b[i]=mp[i]-a[i]*mi[i]}
  const ma=mean(a),mb=mean(b);for(let i=0;i<n;i++)a[i]=ma[i]*I[i]+mb[i];return a;
}
// rgba: the photo, or only what is in box [x,y,w,h], in the size of the model. full: the whole photo, W by H, as large as the answer has to be. near: W by H, 255 inside the line that a hand drew
async function cut(name,rgba,full,W,H,box,near){
  const net=nets[name],n=Math.sqrt(rgba.length/4),b=new Float32Array(n*n*3);let top=1;
  if(net.bymax)for(let i=0;i<rgba.length;i+=4)top=Math.max(top,rgba[i],rgba[i+1],rgba[i+2]);else top=255;
  for(let i=0,j=0;i<rgba.length;i+=4)for(let k=0;k<3;k++,j++)b[j]=(rgba[i+k]/top-net.mean[k])/net.std[k];
  const t=performance.now(),x=tf.tensor4d(b,[1,n,n,3]),y=run(net,x),z=y.shape[1],m=Float32Array.from(await y.data());y.dispose();     // z: the answer can be smaller than the question
  const u=performance.now();
  if(net.stretch){let lo=1,hi=0;for(const v of m){if(v<lo)lo=v;if(v>hi)hi=v}for(let i=0;i<m.length;i++)m[i]=(m[i]-lo)/(hi-lo||1)}
  let part,found=1,p;
  if(near){
    const [X,Y,w,h]=box,c=new Float32Array(z*z);for(let y=0;y<z;y++)for(let x=0;x<z;x++)c[y*z+x]=near[Math.min(H-1,Y+((y+.5)*h/z|0))*W+Math.min(W-1,X+((x+.5)*w/z|0))];
    found=inside(m,z,z,c);part=tidy(m,z,z,.3,.05,.004);
    if(found<.08)p=colours(full,W,H,near,box);
    else{const s=resize(m,z,z,w,h);p=new Float32Array(W*H);for(let y=0;y<h;y++)p.set(s.subarray(y*w,y*w+w),(Y+y)*W+X)}
  }else{part=tidy(m,z,z,.3,.05,.004);p=resize(m,z,z,W,H)}
  const I=new Float32Array(W*H);for(let i=0;i<I.length;i++)I[i]=(full[i*4]*.3+full[i*4+1]*.59+full[i*4+2]*.11)/255;
  const q=guide(p,I,W,H,Math.max(3,Math.round(Math.max(W,H)/80)),4e-4),o=new Uint8ClampedArray(W*H);
  for(let i=0;i<o.length;i++){const v=Math.max(0,Math.min(1,(q[i]-.3)/.4));q[i]=v*v*(3-2*v)}
  tidy(q,W,H,.06,.05,0);for(let i=0;i<o.length;i++)o[i]=q[i]<.06?0:q[i]*255;
  return {mask:o,ms:u-t,edge:performance.now()-u,part,found,left:tf.memory().numTensors-net.w.length};
}
onmessage=async e=>{
  const {id,what,name,model,rgba,full,W,H,box,near}=e.data;
  try{
    const r=what==='start'?await start():what==='load'?await load(name,model):await cut(name,rgba,full,W,H,box,near);
    postMessage({id,r},r&&r.mask?[r.mask.buffer]:[]);
  }catch(x){postMessage({id,error:String(x&&x.message||x)})}
};
