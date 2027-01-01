/* Makes js/appemoji.js: the drawings of draw.mjs, small, with the code of runtime.js.   node tools/emoji/build.mjs */
import {readFileSync,writeFileSync} from 'node:fs';
import {LIST,svg} from './draw.mjs';
const ROOT=new URL('../../',import.meta.url).pathname;
const keys=new Set();
for(const e of LIST){if(keys.has(e.key))throw new Error('two drawings for '+e.key);keys.add(e.key)}
// For a data: address in CSS: no size (the box gives it), ' in place of ", and only what has to be is written in %.
const small=s=>s.replace(/ width="64" height="64"/,'').replace(/"/g,"'").replace(/>\s+</g,'><').replace(/[%#<>{}]/g,c=>encodeURIComponent(c));
const pics=LIST.map(e=>[e.id,e.key,[e.ar,e.en,e.am],small(svg(e)),e.group]);
const out=readFileSync(new URL('./runtime.js',import.meta.url),'utf8').replace('__PICS__',()=>JSON.stringify(pics));
writeFileSync(ROOT+'js/appemoji.js',out);
console.log('js/appemoji.js',(out.length/1024).toFixed(1)+' KB,',LIST.length,'drawings');
