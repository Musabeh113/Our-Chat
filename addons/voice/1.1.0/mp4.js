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
  const rate=buf.sampleRate,out=[],x=buf.getChannelData(0);let asc,bad;
  const enc=new AudioEncoder({error(e){bad=e},output(c,m){
    const b=new Uint8Array(c.byteLength),d=m&&m.decoderConfig&&m.decoderConfig.description;c.copyTo(b);out.push(b);
    if(d)asc=ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):new Uint8Array(d);
  }});
  enc.configure(conf(rate,kbps));
  for(let i=0;i<x.length;i+=rate){const data=x.slice(i,i+rate);enc.encode(new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:data.length,numberOfChannels:1,timestamp:Math.round(i/rate*1e6),data}))}
  await enc.flush();enc.close();if(bad||!asc)throw bad||new Error('aac');
  return mp4(out,asc,rate,kbps);
}
// One track, and everything the player needs at the start
const u32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255],u16=n=>[n>>8&255,n&255],str=s=>[...s].map(c=>c.charCodeAt(0));
const box=(t,...p)=>{const b=p.flat(9);return[...u32(b.length+8),...str(t),...b]},full=(t,...p)=>box(t,0,0,0,0,...p),Z=n=>Array(n).fill(0);
const MX=[0,1,0,0,...Z(12),0,1,0,0,...Z(12),64,0,0,0];
export function mp4(chunks,asc,rate,kbps){
  const per=1024,n=chunks.length,dur=n*per,tag=(t,b)=>[t,b.length,...b],sz=chunks.map(c=>c.byteLength),total=sz.reduce((a,b)=>a+b,0);
  const esds=full('esds',tag(3,[0,1,0,...tag(4,[64,21,0,0,0,...u32(kbps*1000),...u32(kbps*1000),...tag(5,[...asc])]),...tag(6,[2])]));
  const moov=off=>box('moov',
    full('mvhd',u32(0),u32(0),u32(rate),u32(dur),0,1,0,0,1,0,Z(10),MX,Z(24),u32(2)),
    box('trak',box('tkhd',0,0,0,7,u32(0),u32(0),u32(1),u32(0),u32(dur),Z(8),0,0,0,0,1,0,0,0,MX,Z(8)),
      box('mdia',full('mdhd',u32(0),u32(0),u32(rate),u32(dur),85,196,0,0),full('hdlr',Z(4),str('soun'),Z(12),0),
        box('minf',full('smhd',Z(4)),box('dinf',full('dref',u32(1),box('url ',0,0,0,1))),
          box('stbl',full('stsd',u32(1),box('mp4a',Z(6),0,1,Z(8),0,1,0,16,Z(4),u16(rate),0,0,esds)),
            full('stts',u32(1),u32(n),u32(per)),full('stsc',u32(1),u32(1),u32(n),u32(1)),full('stsz',u32(0),u32(n),sz.map(u32)),full('stco',u32(1),u32(off)))))));
  const ftyp=box('ftyp',str('M4A '),u32(0),str('M4A mp42isom')),head=ftyp.length+moov(0).length+8;
  return new Blob([new Uint8Array(ftyp),new Uint8Array(moov(head)),new Uint8Array([...u32(total+8),...str('mdat')]),...chunks],{type:'audio/mp4'});
}
