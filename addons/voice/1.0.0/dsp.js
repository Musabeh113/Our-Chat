/* The voice changer, the part that runs on the audio thread. One channel in, one out, at any sample rate. It takes no memory while it runs. */
const SR=sampleRate;

// It ends by itself a moment after nothing comes in any more
class Block extends AudioWorkletProcessor{
  on(x){if(x)this.left=Math.ceil(SR*.06/128);return x||--this.left>0}
}

/* Pitch. Reads a short memory faster or slower than it is written. When the reading point comes too near, or falls too far behind, it jumps by a
   whole number of voice periods, found by comparing, so the voice does not wobble.
   scale, root: sings on the notes of a scale (auto-tune). It listens at about 8 kHz, and waits 17 ms so that the note and the sound meet. */
class Shift extends Block{
  static get parameterDescriptors(){return[{name:'ratio',defaultValue:1,minValue:.4,maxValue:2.5,automationRate:'k-rate'}]}
  constructor(o){
    super();o=o.processorOptions||{};const ms=x=>Math.round(SR*x/1000);
    this.scale=o.scale;this.root=o.root||146.83;
    this.b=new Float32Array(1<<Math.ceil(Math.log2(SR*.09)));this.m=this.b.length-1;this.w=0;
    this.lo=ms(o.scale?17:6);this.d=this.lo*2;this.old=0;this.fade=0;this.F=ms(6);this.Lmin=ms(2.5);this.Lmax=ms(16.5);this.W=ms(8);
    this.D=Math.max(1,Math.round(SR/8000));this.fs=SR/this.D;this.q=new Float32Array(512);this.qw=0;this.hop=0;this.l1=this.l2=0;this.c=new Float32Array(Math.floor(this.fs/72)+2);
    this.a=1-Math.exp(-2*Math.PI*1100/SR);this.g=1-Math.exp(-1/(SR*.003));this.r=this.t=1;this.note=null;
  }
  at(x){const i=Math.floor(x),f=x-i,b=this.b,m=this.m;return b[i&m]*(1-f)+b[(i+1)&m]*f}
  // How far to jump: the distance at which the sound looks most like itself. dir 1: back, -1: forward
  jump(dir){
    const b=this.b,m=this.m,W=this.W,s=Math.max(1,Math.round(SR/12000)),p=Math.floor(this.w-this.d)-W;let best=-2,L=this.Lmax,e0=1e-9;
    for(let i=0;i<W;i+=s){const x=b[(p+i)&m];e0+=x*x}
    for(let l=this.Lmin;l<=this.Lmax;l+=s){
      let c=0,e=1e-9;for(let i=0;i<W;i+=s){const y=b[(p-dir*l+i)&m];c+=b[(p+i)&m]*y;e+=y*y}
      c/=Math.sqrt(e0*e);if(c>best+.002){best=c;L=l}
    }
    return L;
  }
  // The pitch now, in Hz. 0: no clear one
  pitch(){
    const q=this.q,c=this.c,fs=this.fs,N=320,lo=Math.floor(fs/420),hi=Math.floor(fs/72),W=N-hi,p=this.qw-N;let e0=1e-9,e=0,top=0;
    for(let i=0;i<W;i++){const x=q[(p+i)&511],y=q[(p+lo-1+i)&511];e0+=x*x;e+=y*y}
    if(e0/W<2e-6)return 0;
    for(let l=lo;l<=hi;l++){
      const x=q[(p+l-1)&511],y=q[(p+l+W-1)&511];e+=y*y-x*x;let s=0;
      for(let i=0;i<W;i++)s+=q[(p+i)&511]*q[(p+l+i)&511];
      c[l]=s/Math.sqrt(e0*Math.max(e,1e-9));if(c[l]>top)top=c[l];
    }
    if(top>=.55)for(let l=lo+1;l<hi;l++)if(c[l]>top*.9&&c[l]>=c[l-1]&&c[l]>=c[l+1])return fs/(l+.5*(c[l-1]-c[l+1])/(c[l-1]-2*c[l]+c[l+1]||1));
    return 0;
  }
  // From this pitch to the nearest note. It keeps the note until the voice is clearly nearer to another.
  aim(f){
    const s=12*Math.log2(f/this.root),o=Math.floor(s/12)*12;let best=99,n=0;
    for(const k of this.scale)for(const j of[o+k-12,o+k,o+k+12])if(Math.abs(j-s)<best){best=Math.abs(j-s);n=j}
    if(this.note!==null&&Math.abs(this.note-s)<best+.35)n=this.note;
    this.note=n;return Math.min(2.2,Math.max(.45,Math.pow(2,(n-s)/12)));
  }
  process([inp],[out],{ratio}){
    const x=inp[0],y=out[0];if(!this.on(x))return false;
    for(let i=0;i<y.length;i++){
      const v=x?x[i]:0;this.b[this.w&this.m]=v;let r=ratio[0];
      if(this.scale){
        this.l1+=this.a*(v-this.l1);this.l2+=this.a*(this.l1-this.l2);
        if(this.w%this.D===0){this.q[this.qw]=this.l2;this.qw=(this.qw+1)&511;if(++this.hop===32){this.hop=0;const f=this.pitch();if(f)this.t=this.aim(f);else{this.t=1;this.note=null}}}
        r=this.r+=(this.t-this.r)*this.g;
      }
      let s=this.at(this.w-this.d);
      if(this.fade>0){const h=.5-.5*Math.cos(Math.PI*this.fade--/this.F);s=s*(1-h)+this.at(this.w-this.old)*h;this.old+=1-r}
      this.d+=1-r;
      if(this.fade<=0){
        const dir=r>1&&this.d<this.lo+(r-1)*this.F?1:r<1&&this.d>this.lo+this.Lmax+4?-1:0;
        if(dir){const L=this.jump(dir);this.old=this.d;this.d+=dir*L;this.fade=this.F}
      }
      y[i]=s;this.w++;
    }
    return true;
  }
}

/* Vocoder: the voice opens and closes narrow bands of another sound. notes: a robot. noise: a whisper.
   One band at a time over the whole block, with everything in local variables: twice as fast on the iPhone's engine as going sample by sample. */
class Voc extends Block{
  constructor(o){
    super();o=o.processorOptions||{};this.noise=o.noise;this.notes=o.notes||[110];this.ph=this.notes.map(()=>0);this.sd=1;this.b=[];
    const N=o.bands||18,f0=130,f1=Math.min(7600,SR*.42),up=Math.pow(f1/f0,1/(N-1)),q=1.05/(up-1);
    for(let i=0;i<N;i++){const f=f0*Math.pow(up,i),w=2*Math.PI*f/SR,al=Math.sin(w)/(2*q),a0=1+al;this.b.push({b:al/a0,a1:2*Math.cos(w)/a0,a2:(al-1)/a0,s:f>3800,z:new Float64Array(13)})}
    this.at=1-Math.exp(-1/(SR*.004));this.rl=1-Math.exp(-1/(SR*.018));this.car=new Float32Array(128);this.ns=new Float32Array(128);
  }
  process([inp],[out]){
    const x=inp[0],y=out[0],n=y.length,{at,rl,car,ns}=this;if(!this.on(x))return false;if(!x)return true;
    for(let i=0;i<n;i++){this.sd=(Math.imul(this.sd,1103515245)+12345)&0x7fffffff;ns[i]=this.sd/0x3fffffff-1;car[i]=this.noise?ns[i]:0}
    if(!this.noise)for(let k=0;k<this.ph.length;k++){let p=this.ph[k];const d=this.notes[k]/SR;for(let i=0;i<n;i++){p+=d;if(p>=1)p-=1;car[i]+=2*p-1}this.ph[k]=p}
    for(const{b,a1,a2,s,z}of this.b){
      // the voice, then the other sound, each twice through the band
      let v1=z[0],v2=z[1],y1=z[2],y2=z[3],p1=z[4],p2=z[5],u1=z[6],u2=z[7],q1=z[8],q2=z[9],r1=z[10],r2=z[11],e=z[12];const c=s?ns:car,g=(s?1.6:1)*(this.noise?26:20);
      for(let i=0;i<n;i++){
        const v=x[i],u=c[i],y0=b*(v-v2)+a1*y1+a2*y2,p0=b*(y0-y2)+a1*p1+a2*p2,q0=b*(u-u2)+a1*q1+a2*q2,r0=b*(q0-q2)+a1*r1+a2*r2,a=p0<0?-p0:p0;
        v2=v1;v1=v;y2=y1;y1=y0;p2=p1;p1=p0;u2=u1;u1=u;q2=q1;q1=q0;r2=r1;r1=r0;e+=(a>e?at:rl)*(a-e);y[i]+=r0*e*g;
      }
      z[0]=v1;z[1]=v2;z[2]=y1;z[3]=y2;z[4]=p1;z[5]=p2;z[6]=u1;z[7]=u2;z[8]=q1;z[9]=q2;z[10]=r1;z[11]=r2;z[12]=e<1e-9?0:e;
    }
    return true;
  }
}

/* An old game console: few steps, few samples */
class Crush extends Block{
  constructor(o){super();o=o.processorOptions||{};this.k=Math.pow(2,o.bits||5)/2;this.s=(o.rate||6000)/SR;this.p=1;this.h=0}
  process([inp],[out]){
    const x=inp[0],y=out[0];if(!this.on(x))return false;
    for(let i=0;i<y.length;i++){this.p+=this.s;if(this.p>=1){this.p-=1;this.h=Math.round((x?x[i]:0)*this.k)/this.k}y[i]=this.h}
    return true;
  }
}
registerProcessor('shift',Shift);registerProcessor('voc',Voc);registerProcessor('crush',Crush);
