/* Like make.mjs, for the packs that came after «ملصقات المجلس», with what a computer without sharp has:
     @napi-rs/canvas draws the pictures (npm i --no-save @napi-rs/canvas, if it is not there), and Pillow (python3) makes the WebP files.
     node tools/stickers/render.mjs <add-on> [name,name]      the pictures of its pack, in addons/packs/<pack>/<version>/
     node tools/stickers/render.mjs <add-on> --sheet file.png   only a sheet of all its still pictures, to look at them
   The drawings of a pack are in tools/stickers/<pack>.mjs. A picture that was published never changes (tools/addons.js stops it). */
import {mkdirSync,readFileSync,readdirSync,statSync,writeFileSync,rmSync,mkdtempSync} from 'node:fs';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';import {tmpdir} from 'node:os';
import {reset} from './draw.mjs';
const req=createRequire(process.env.CANVAS_FROM||import.meta.url),{createCanvas,Image}=req('@napi-rs/canvas'),ROOT=new URL('../../',import.meta.url).pathname;
const EDGE=48,LONG=8000,PX=640;
const svg=(inner,fit=[1,0,0],px=PX,box='0 0 320 320')=>`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${box}"><defs><filter id="cut" x="${-EDGE}" y="${-EDGE}" width="${320+2*EDGE}" height="${320+2*EDGE}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="3.6" result="d"/><feGaussianBlur in="d" stdDeviation="1.9" result="b"/><feComponentTransfer in="b" result="m"><feFuncA type="linear" slope="7" intercept="-.7"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="m" operator="in" result="w"/><feMerge><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g transform="translate(${fit[1]} ${fit[2]}) scale(${fit[0]})"><g filter="url(#cut)">${inner}</g></g></svg>`;
const draw=(s,t)=>{reset();return s.draw(t)};
const times=s=>[...Array(s.n)].map((_,i)=>i<s.n-1?(s.still+(i+1)/s.n)%1:s.still);
function raster(text,px){const im=new Image();im.src=Buffer.from(text);const c=createCanvas(px,px),x=c.getContext('2d');x.drawImage(im,0,0,px,px);return c}
function measure(s){
  let b=[1e9,1e9,-1e9,-1e9];const size=320+2*EDGE;
  for(const t of times(s)){
    const c=raster(svg(draw(s,t),undefined,size,`${-EDGE} ${-EDGE} ${size} ${size}`),size),d=c.getContext('2d').getImageData(0,0,size,size).data;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(d[(y*size+x)*4+3]>24)b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)];
  }
  b=b.map(v=>v-EDGE);const w=b[2]-b[0]+1,h=b[3]-b[1]+1,k=Math.min(1.16,314/w,314/h);
  return [k,160-k*(b[0]+w/2),160-k*(b[1]+h/2)];
}
const png=(s,t,fit)=>raster(svg(draw(s,t),fit),PX).toBuffer('image/png');

const id=process.argv[2],arg=process.argv[3]||'';
const version=readdirSync(ROOT+'addons/'+id).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).pop(),pack=JSON.parse(readFileSync(ROOT+'addons/'+id+'/'+version+'/pack.json'));
const DRAWINGS=(await import('./'+pack.id+'.mjs')).default,tmp=mkdtempSync(tmpdir()+'/stk-');
if(arg==='--sheet'){
  const list=pack.list.map(x=>{const s=DRAWINGS[x[0]],f=tmp+'/'+x[0]+'.png';writeFileSync(f,png(s,s.still,measure(s)));return f});
  execFileSync('python3',['-I',new URL('./webp.py',import.meta.url).pathname,'sheet',process.argv[4],...list],{stdio:'inherit'});
}else{
  const dir=`${ROOT}addons/packs/${pack.id}/${pack.v}/`;mkdirSync(dir,{recursive:true});
  for(const [name,,moves] of pack.list.filter(x=>!arg||arg.split(',').includes(x[0]))){
    const s=DRAWINGS[name],fit=measure(s),still=tmp+'/'+name+'.png';writeFileSync(still,png(s,s.still,fit));
    const frames=moves?times(s).map((t,i)=>{const f=tmp+'/'+name+'-'+i+'.png';writeFileSync(f,png(s,t,fit));return f}):[];
    execFileSync('python3',['-I',new URL('./webp.py',import.meta.url).pathname,'pack',dir+name,String(s.ms),String(Math.round(LONG/(s.n*s.ms))),still,...frames],{stdio:'inherit'});
    console.log(name.padEnd(10),['.webp'].concat(moves?['.a.webp']:[]).map(x=>(statSync(dir+name+x).size/1024).toFixed(1)+' KB').join('  '));
  }
}
rmSync(tmp,{recursive:true,force:true});
