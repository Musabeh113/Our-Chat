/* The voices. A voice is a line of blocks, and a block is one or a few of the browser's own audio nodes, which cost almost nothing.
   The same chain plays while someone listens, makes the file that is sent, and works in a call. A new voice is a new line here.
   g: brings it to the loudness of the natural voice. tail: seconds of echo after the last word.
   pre: a sound before the first word (PRE). back, slow: need the whole recording first, so they are not for calls. */
export const FX=[
  {id:'sinjab',e:'🐿️',n:'سنجاب',g:0.79,c:[['shift',1.65],['hp',170]]},
  {id:'amlaq',e:'🗿',n:'عملاق',g:0.81,tail:.4,c:[['shift',.66],['bass',5],['room',.5,.4]]},
  {id:'robot',e:'🤖',n:'روبوت',g:0.36,c:[['voc',{notes:[98,147]}],['comb',.006,.45]]},
  {id:'game',e:'🎮',n:'لعبة قديمة',g:0.55,c:[['shift',1.18],['drive',2],['crush',{bits:4,rate:5600}],['lp',4200]]},
  {id:'hijaz',e:'🎤',n:'مغنّي',g:0.8,tail:.9,c:[['tune',{scale:[0,1,4,5,7,8,10],root:146.83}],['chorus',.35],['room',1.1,.45]]},
  {id:'mega',e:'📢',n:'ميغافون',g:.28,pre:'siren',tail:.3,c:[['hp',550],['drive',7],['lp',3000],['echo',.085,.2,.3]]},
  {id:'radio',e:'📻',n:'راديو قديم',g:.5,pre:'tuning',tail:.2,c:[['hp',430],['lp',2600],['drive',2.5],['vib',.6,.0014],['trem',.4,.3],['hiss',.035],['hp',350],['lp',3000]]},
  {id:'wadi',e:'🏔️',n:'صدى الوادي',g:0.73,tail:1.6,c:[['echo',.36,.5,.55],['room',1.8,.5]]},
  {id:'bahr',e:'🌊',n:'تحت الماء',g:1.2,c:[['lp',620],['vib',.8,.004],['trem',2.3,.25],['bass',3]]},
  {id:'battery',e:'🪫',n:'بطارية فاضية',g:0.9,slow:.45,c:[]},
  {id:'aks',e:'⏪',n:'بالعكس',g:0.88,back:1,c:[]}
];

const dice=r=>(Math.imul(r,1103515245)+12345)&0x7fffffff;     // the same noise every time
// Every block gives [where the sound goes in, where it comes out]. K collects what has to be stopped at the end.
const one=n=>[n,n],work=(a,name,o)=>{const n=new AudioWorkletNode(a,name,{outputChannelCount:[1],channelCount:1,channelCountMode:'explicit',processorOptions:o});n.onprocessorerror=()=>a.bad?.();return one(n)};
const band=(a,type,frequency,gain=0)=>one(new BiquadFilterNode(a,{type,frequency,gain}));
function wave(a,K,frequency,depth,param){const o=new OscillatorNode(a,{frequency}),g=new GainNode(a,{gain:depth});o.connect(g).connect(param);o.start();K.push(o)}
// Side by side: [[how loud, block, block...], ...]
function side(a,K,L){
  const i=new GainNode(a),o=new GainNode(a);
  for(const[gain,...c]of L){let p=i;for(const s of c){const[x,y]=typeof s[0]==='string'?B[s[0]](a,K,...s.slice(1)):s;p.connect(x);p=y}const v=new GainNode(a,{gain});p.connect(v).connect(o)}
  return[i,o];
}
const B={
  shift(a,K,r){const n=work(a,'shift');n[0].parameters.get('ratio').value=r;return n},
  tune:(a,K,o)=>work(a,'shift',o),voc:(a,K,o)=>work(a,'voc',o),crush:(a,K,o)=>work(a,'crush',o),
  hp:(a,K,f)=>band(a,'highpass',f),lp:(a,K,f)=>band(a,'lowpass',f),bass:(a,K,g)=>band(a,'lowshelf',220,g),
  drive(a,K,k){const c=new Float32Array(513);for(let i=0;i<513;i++)c[i]=Math.tanh((i/256-1)*k)/Math.tanh(k)*.8;return one(new WaveShaperNode(a,{curve:c,oversample:'2x'}))},
  trem(a,K,f,d){const n=new GainNode(a,{gain:1-d/2});wave(a,K,f,d/2,n.gain);return one(n)},
  vib(a,K,f,d){const n=new DelayNode(a,{maxDelayTime:.05,delayTime:d+.002});wave(a,K,f,d,n.delayTime);return one(n)},
  chorus:(a,K,w)=>side(a,K,[[1],[w,['vib',1.1,.003]],[w,['vib',.7,.0045]]]),
  comb:(a,K,t,w)=>side(a,K,[[1],[w,one(new DelayNode(a,{delayTime:t}))]]),
  echo(a,K,t,again,w){
    const d=new DelayNode(a,{maxDelayTime:1,delayTime:t}),l=new BiquadFilterNode(a,{type:'lowpass',frequency:2600}),f=new GainNode(a,{gain:again});
    d.connect(l).connect(f).connect(d);return side(a,K,[[1],[w,[d,l]]]);
  },
  // A room made of fading noise, so there is no sound file to download
  room(a,K,s,w){
    const n=Math.round(a.sampleRate*s),b=new AudioBuffer({length:n,sampleRate:a.sampleRate}),x=b.getChannelData(0);let r=7,l=0;
    for(let i=0;i<n;i++){r=dice(r);const k=i/n;l+=(.75-.6*k)*(r/0x3fffffff-1-l);x[i]=l*Math.pow(1-k,2.6)}
    const c=new ConvolverNode(a,{buffer:b});K.push({stop:()=>setTimeout(()=>{c.buffer=null},150)});     // up to 17 MB, given back at once
    return side(a,K,[[1],[w,one(c)]]);
  },
  // What an old radio adds: hiss, and a crackle now and then
  hiss(a,K,w){
    const b=new AudioBuffer({length:a.sampleRate*2,sampleRate:a.sampleRate}),x=b.getChannelData(0);let r=11,pop=0;
    for(let i=0;i<x.length;i++){r=dice(r);if(r%6151===0)pop=9;pop*=.94;x[i]=(r/0x3fffffff-1)*(1+pop)}
    const s=new AudioBufferSourceNode(a,{buffer:b,loop:true}),g=new GainNode(a,{gain:w}),i=new GainNode(a),o=new GainNode(a);i.connect(o);s.connect(g).connect(o);s.start();K.push(s);return[i,o];
  }
};
// Puts a voice between two nodes. The limiter keeps it from cracking. end() stops all of it, in two steps: the blocks of dsp.js have to hear
// that the sound ended, or the browser holds on to them for ever.
export function chain(a,from,to,fx){
  const K=[],[i,o]=side(a,K,[[1,...fx.c]]),g=new GainNode(a,{gain:fx.g}),l=new DynamicsCompressorNode(a,{threshold:-6,knee:4,ratio:14,attack:.002,release:.12}),v=new GainNode(a,{gain:.85});
  from.connect(i);o.connect(g).connect(l).connect(v).connect(to);
  return{gain:g.gain,end(){from.disconnect(i);K.forEach(o=>o.stop());setTimeout(()=>v.disconnect(),150)}};
}
// What comes before the first word. It is made here too, and goes through the same chain as the voice.
const PRE={
  // A police car: three times up and down
  siren(r){const T=1.35,y=new Float32Array(Math.round(r*T));let p=0;for(let i=0;i<y.length;i++){const t=i/r;p+=2*Math.PI*(1010-430*Math.cos(2*Math.PI*t/.42))/r;y[i]=(Math.sin(p)+.5*Math.sin(2*p)+.3*Math.sin(3*p))*.55*Math.min(1,t*40,(T-t)*8)}return y},
  // Looking for the station: a whistle that slides, and noise that clears
  tuning(r){const T=.6,y=new Float32Array(Math.round(r*T));let p=0,d=5;for(let i=0;i<y.length;i++){const t=i/r,k=t/T;d=dice(d);p+=2*Math.PI*(700+1500*Math.pow(1-k,2)+260*Math.sin(17*t))/r;y[i]=(.76*Math.sin(p)*Math.sin(Math.PI*k)+(1-k)*(d/0x3fffffff-1))*1.2*Math.min(1,t*50)}return y}
};
// Before the chain: the recording turned around, slowing down like a toy whose battery ends, or with something ahead of it.
// from: the second at which the voice begins
export function ready(buf,fx){
  if(!fx.back&&!fx.slow&&!fx.pre)return buf;
  const x=buf.getChannelData(0),n=x.length,r=buf.sampleRate;let y,from=0;
  if(fx.back)y=Float32Array.from(x).reverse();
  else if(fx.pre){
    const q=PRE[fx.pre](r),k=own(buf);y=new Float32Array(q.length+n);for(let i=0;i<q.length;i++)y[i]=q[i]*k;y.set(x,q.length);from=q.length/r;
  }else{
    const h=Math.floor(n*.4),m=Math.floor((n-h)*2/(1+fx.slow));let v=1,p=0;y=new Float32Array(h+m);
    for(let i=0;i<y.length&&p<n-1;i++){const k=p|0,f=p-k;y[i]=x[k]*(1-f)+x[k+1]*f;if(i>h)v-=(1-fx.slow)/m;p+=v}
  }
  const b=new AudioBuffer({length:y.length,sampleRate:r});b.copyToChannel(y,0);b.from=from;return b;
}
// How loud a recording sounds, silence left out: the way LUFS is counted (ITU-R BS.1770)
export function loud(buf,from=0){
  const x=buf.getChannelData(0),r=buf.sampleRate,n=Math.round(r*.4),B=[],K=(f,q,db)=>{const w=Math.tan(Math.PI*f/r),h=Math.pow(10,db/20),b=Math.pow(h,.4996668),a=1+w/q+w*w;return db?[(h+b*w/q+w*w)/a,2*(w*w-h)/a,(h-b*w/q+w*w)/a,2*(w*w-1)/a,(1-w/q+w*w)/a]:[1/a,-2/a,1/a,2*(w*w-1)/a,(1-w/q+w*w)/a]};
  const[a0,a1,a2,a3,a4]=K(1681.974,.7071752,3.999844),[b0,b1,b2,b3,b4]=K(38.13547,.5003270,0);let u1=0,u2=0,v1=0,v2=0,e=0,c=0;
  for(let i=Math.round(from*r);i<x.length;i++){const u=a0*x[i]+u1;u1=a1*x[i]-a3*u+u2;u2=a2*x[i]-a4*u;const v=b0*u+v1;v1=b1*u-b3*v+v2;v2=b2*u-b4*v;e+=v*v;if(++c===n||i===x.length-1){if(c>n/2)B.push(e/c);e=c=0}}
  const mean=L=>L.length?L.reduce((a,b)=>a+b)/L.length:0,m=mean(B.filter(v=>v>1e-7));return Math.sqrt(mean(B.filter(v=>v>1e-7&&v>m*.1)));
}
const own=b=>b.own=b.own||loud(b)||.05;     // the natural one, counted once
// The whole recording at once, for sending, exactly as loud as the natural one. more: what is still missing or too much, for listening.
// Chrome never lets go of a rendering that loaded dsp.js, several MB each time. So it has a small page of its own, and goes with it.
export async function render(buf,fx){
  const b=ready(buf,fx),r=b.sampleRate,page=fx.c.some(x=>/^(shift|tune|voc|crush)$/.test(x[0]))&&document.body.appendChild(document.createElement('iframe'));let y;
  try{
    if(page)page.hidden=true;
    const a=new(page?page.contentWindow:window).OfflineAudioContext(1,b.length+Math.round(r*(fx.tail||0)),r),s=new AudioBufferSourceNode(a,{buffer:b});
    if(page)await a.audioWorklet.addModule(new URL('./dsp.js',import.meta.url));
    chain(a,s,a.destination,fx);s.start();y=await a.startRendering();
  }finally{if(page)page.remove()}
  const x=y.getChannelData(0);let top=1e-6;for(let i=0;i<x.length;i++){const v=Math.abs(x[i]);if(v>top)top=v}
  y.more=Math.min(4,own(buf)/(loud(y,b.from)||own(buf)));const k=Math.min(y.more,.88/top);for(let i=0;i<x.length;i++)x[i]*=k;return y;
}
