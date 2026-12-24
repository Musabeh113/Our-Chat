/* Turns the drawings into the pictures of a pack: addons/packs/<pack>/<version>/<name>.webp, and <name>.a.webp, the one that moves.
     npm i --no-save sharp        (only for this. The app itself needs nothing)
     node tools/stickers/make.mjs [name,name]
   A picture that was published never changes: phones that have it would never get the change (tools/addons.js stops it). */
import {mkdirSync,readFileSync,readdirSync,statSync} from 'node:fs';import {createRequire} from 'node:module';
import {reset} from './draw.mjs';import DRAWINGS from './majlis.mjs';
const sharp=createRequire(process.env.SHARP_FROM||import.meta.url)('sharp'),ROOT=new URL('../../',import.meta.url).pathname;
const EDGE=48,LONG=8000;       // room around the drawing while it is measured. How long it moves, in ms: then it stands still

// The white edge goes around the whole drawing, as if it was cut out of paper. fit: makes it fill the square, with nothing cut off
const svg=(inner,fit=[1,0,0],px=640,box='0 0 320 320')=>`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${box}"><defs><filter id="cut" x="${-EDGE}" y="${-EDGE}" width="${320+2*EDGE}" height="${320+2*EDGE}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="3.6" result="d"/><feGaussianBlur in="d" stdDeviation="1.9" result="b"/><feComponentTransfer in="b" result="m"><feFuncA type="linear" slope="7" intercept="-.7"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="m" operator="in" result="w"/><feMerge><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g transform="translate(${fit[1]} ${fit[2]}) scale(${fit[0]})"><g filter="url(#cut)">${inner}</g></g></svg>`;
const draw=(s,t)=>{reset();return s.draw(t)};
const times=s=>[...Array(s.n)].map((_,i)=>i<s.n-1?(s.still+(i+1)/s.n)%1:s.still);       // it ends on the still picture
// How far it reaches in all its pictures together
async function measure(s){
  let b=[1e9,1e9,-1e9,-1e9];const size=320+2*EDGE;
  for(const t of times(s)){
    const {data,info}=await sharp(Buffer.from(svg(draw(s,t),undefined,size,`${-EDGE} ${-EDGE} ${size} ${size}`))).raw().toBuffer({resolveWithObject:true});
    for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*info.channels+info.channels-1]>24)b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)];
  }
  b=b.map(v=>v-EDGE);const w=b[2]-b[0]+1,h=b[3]-b[1]+1,k=Math.min(1.16,314/w,314/h);
  return [k,160-k*(b[0]+w/2),160-k*(b[1]+h/2)];
}
const picture=(s,t,fit)=>sharp(Buffer.from(svg(draw(s,t),fit))).resize(320,320,{kernel:'lanczos3'}).png().toBuffer();

const version=readdirSync(ROOT+'addons/stickers').sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).pop(),pack=JSON.parse(readFileSync(ROOT+'addons/stickers/'+version+'/pack.json')),dir=`${ROOT}addons/packs/${pack.id}/${pack.v}/`;
mkdirSync(dir,{recursive:true});
for(const [name] of pack.list.filter(x=>!process.argv[2]||process.argv[2].split(',').includes(x[0]))){
  const s=DRAWINGS[name],fit=await measure(s),all=[];
  await sharp(await picture(s,s.still,fit)).webp({quality:86,alphaQuality:90,effort:6,smartSubsample:true}).toFile(dir+name+'.webp');
  for(const t of times(s))all.push(await picture(s,t,fit));
  await sharp(all,{join:{animated:true}}).webp({quality:66,alphaQuality:60,effort:6,delay:Array(s.n).fill(s.ms),loop:Math.round(LONG/(s.n*s.ms)),minSize:true,mixed:true}).toFile(dir+name+'.a.webp');
  console.log(name.padEnd(10),['.webp','.a.webp'].map(x=>(statSync(dir+name+x).size/1024).toFixed(1)+' KB').join('  '));
}
