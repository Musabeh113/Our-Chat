/* The file that is sent: AAC sound in MP4, which every phone plays. The phone's own encoder does the work, much faster than playing it. */
const conf=(sampleRate,kbps)=>({codec:'mp4a.40.2',sampleRate,numberOfChannels:1,bitrate:kbps*1000});
// What this phone can make: [samples a second, kbps]. Many phones only take 48000, and some computers only 96. Nothing: an older phone, so
// MediaRecorder while it plays
export async function able(){
  const l=[];for(const q of[[24000,48],[48000,64],[48000,96]])try{if((await AudioEncoder.isConfigSupported(conf(...q))).supported)l.push(q)}catch(e){}
  return l;
}
// The same recording, with as many samples a second as that needs
export async function at(b,rate){
  if(b.sampleRate===rate)return b;
  const a=new OfflineAudioContext(1,Math.ceil(b.duration*rate),rate),s=new AudioBufferSourceNode(a,{buffer:b});s.connect(a.destination);s.start();return a.startRendering();
}
export async function aac(buf,kbps){
  const rate=buf.sampleRate,out=[],x=buf.getChannelData(0);let bad;
  const enc=new AudioEncoder({error(e){bad=e},output(c){const b=new Uint8Array(c.byteLength);c.copyTo(b);out.push(b)}});
  enc.configure(conf(rate,kbps));
  for(let i=0;i<x.length;i+=rate){const data=x.slice(i,i+rate);enc.encode(new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:data.length,numberOfChannels:1,timestamp:Math.round(i/rate*1e6),data}))}
  await enc.flush();enc.close();if(bad||!out.length)throw bad||new Error('aac');
  // What the file says of its sound: AAC-LC, so many samples a second, one channel. The phone gives this too (decoderConfig), but Safari's is longer
  // than it should be, and nothing can play a file that says that (WebKit bug 302253)
  return mp4(out,rate===24000?[19,8]:[17,136],rate,kbps);
}
// One track, and everything the player needs at the start
const u32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255],u16=n=>[n>>8&255,n&255],str=s=>[...s].map(c=>c.charCodeAt(0));
const box=(t,...p)=>{const b=p.flat(9);return[...u32(b.length+8),...str(t),...b]},full=(t,...p)=>box(t,0,0,0,0,...p),Z=n=>Array(n).fill(0);
const MX=[0,1,0,0,...Z(12),0,1,0,0,...Z(12),64,0,0,0];
export function mp4(chunks,asc,rate,kbps,ch=1){
  const per=1024,n=chunks.length,dur=n*per,tag=(t,b)=>[t,b.length,...b],sz=chunks.map(c=>c.byteLength),total=sz.reduce((a,b)=>a+b,0);
  const esds=full('esds',tag(3,[0,1,0,...tag(4,[64,21,0,0,0,...u32(kbps*1000),...u32(kbps*1000),...tag(5,[...asc])]),...tag(6,[2])]));
  const moov=off=>box('moov',
    full('mvhd',u32(0),u32(0),u32(rate),u32(dur),0,1,0,0,1,0,Z(10),MX,Z(24),u32(2)),
    box('trak',box('tkhd',0,0,0,7,u32(0),u32(0),u32(1),u32(0),u32(dur),Z(8),0,0,0,0,1,0,0,0,MX,Z(8)),
      box('mdia',full('mdhd',u32(0),u32(0),u32(rate),u32(dur),85,196,0,0),full('hdlr',Z(4),str('soun'),Z(12),0),
        box('minf',full('smhd',Z(4)),box('dinf',full('dref',u32(1),box('url ',0,0,0,1))),
          box('stbl',full('stsd',u32(1),box('mp4a',Z(6),0,1,Z(8),0,ch,0,16,Z(4),u16(rate),0,0,esds)),
            full('stts',u32(1),u32(n),u32(per)),full('stsc',u32(1),u32(1),u32(n),u32(1)),full('stsz',u32(0),u32(n),sz.map(u32)),full('stco',u32(1),u32(off)))))));
  const ftyp=box('ftyp',str('M4A '),u32(0),str('M4A mp42isom')),head=ftyp.length+moov(0).length+8;
  return new Blob([new Uint8Array(ftyp),new Uint8Array(moov(head)),new Uint8Array([...u32(total+8),...str('mdat')]),...chunks],{type:'audio/mp4'});
}
// The other way round: a recording comes out of the phone in pieces (moof, mdat), and Safari on some iPhones cannot open its own. The same sound in
// one piece
export function whole(buf){
  const b=new Uint8Array(buf),v=new DataView(buf),F=[],kids=(o,e,f)=>{while(o+8<=e){const n=Math.max(8,v.getUint32(o)||e-o);f(String.fromCharCode(...b.subarray(o+4,o+8)),o+8,Math.min(e,o+n),o);o+=n}};
  const find=(t,i)=>{t=str(t);while(i<b.length&&t.some((c,k)=>b[i+k]!==c))i++;return i},m=find('mp4a',0);let p=find('esds',m)+8,n;
  const size=()=>{let n=0,c;p++;do{c=b[p++];n=n<<7|c&127}while(c&128);return n};size();p+=3;size();p+=13;n=size();const asc=b.slice(p,p+n);     // 3, 4, 5, and then what the sound is
  kids(0,b.length,(t,o,e,at)=>{if(t==='moof')kids(o,e,(t,o,e)=>{if(t==='traf'){let from=at,each=0;kids(o,e,(t,o)=>{
    const f=v.getUint32(o),w=k=>(f&k?4:0);
    if(t==='tfhd'){if(f&1)from=v.getUint32(o+12);each=v.getUint32(o+8+w(1)*2+w(2)+w(8))}
    if(t==='trun'){let q=o+12+w(4),at=from+v.getInt32(o+8);for(let k=v.getUint32(o+4);k--;){q+=w(256);const s=f&512?v.getUint32(q):each;q+=w(512)+w(1024)+w(2048);if(at+s<=b.length)F.push(b.subarray(at,at+s));at+=s}}
  })}})});
  if(!F.length)throw new Error('no sound in it');
  return mp4(F,asc,v.getUint16(m+28),64,v.getUint16(m+20));
}
