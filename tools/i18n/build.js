/* Builds js/i18n-en.js (the English for every screen) from the two lists here:
     en.tsv            Arabic text <TAB> English
     en-templates.tsv  Arabic made in code <TAB> English
                       ({n} a number, {s} any words; in the English {1} is the first of them,
                        {1t} means those words are translated too)
   Run after editing a list:   node tools/i18n/build.js
   A new Arabic sentence in the app shows in Arabic in English mode until it gets a line in en.tsv. */
const fs=require('fs'),path=require('path');
const dir=__dirname,root=path.join(dir,'..','..');
const un=s=>s.replace(/\\(t|n|\\)/g,(_,c)=>c==='t'?'\t':c==='n'?'\n':'\\');
function rows(f){return fs.readFileSync(path.join(dir,f),'utf8').split('\n').filter(l=>l.trim()).map(l=>{const k=l.indexOf('\t');return [un(l.slice(0,k)),un(l.slice(k+1))]})}
const SPLIT=/^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u;
const NUM=/[0-9٠-٩۰-۹]+(?:[.,:٫][0-9٠-٩۰-۹]+)*/g;
const HASAR=/[ء-يٱ-ۓ]/;
/* same as i18nBal in js/i18n.js: a bracket opened in the words closes in the words */
function bal(a,c,z){const o=(c.match(/\(/g)||[]).length,cl=(c.match(/\)/g)||[]).length;
  if(o>cl&&z.charAt(0)===')'){c+=')';z=z.slice(1)}else if(cl>o&&a.slice(-1)==='('){c='('+c;a=a.slice(0,-1)}return c}
function key(s){s=String(s).replace(/\s+/g,' ');const m=s.match(SPLIT);return bal(m[1],m[2],m[3]).replace(NUM,'{n}')}
const dict={},bad=[];
for(const [a,e] of rows('en.tsv')){
  const k=key(a),v=key(e);
  if(!k||!HASAR.test(k)||/^[ء-ي]$/.test(k))continue;
  if((k.match(/\{n\}/g)||[]).length!==(v.match(/\{n\}/g)||[]).length){bad.push(a);continue}
  if(HASAR.test(v)||dict[k]!=null)continue;
  dict[k]=v;
}
const tl=[];
for(const [a0,e0] of rows('en-templates.tsv')){
  const a=a0.replace(/\s+/g,' ').trim().replace(/^[·•]\s*/,''),e=e0.replace(/\s+/g,' ').trim().replace(/^[·•]\s*/,'');
  const n=(a.match(/\{[ns]\}/g)||[]).length;
  if([...e.matchAll(/\{(\d)t?\}/g)].some(m=>+m[1]>n)){bad.push(a0);continue}
  tl.push([a,e]);
}
tl.sort((x,y)=>y[0].replace(/\{[ns]\}/g,'').length-x[0].replace(/\{[ns]\}/g,'').length);
fs.writeFileSync(path.join(root,'js','i18n-en.js'),
  '/* English for every screen. Made by tools/i18n/build.js from tools/i18n/*.tsv, so edit those and run it. */\n'
  +'var APP_EN_DICT='+JSON.stringify(dict).replace(/","/g,'",\n"')+';\n'
  +'var APP_EN_TPL='+JSON.stringify(tl).replace(/\],\[/g,'],\n[')+';\n');
console.log('sentences',Object.keys(dict).length,'templates',tl.length,bad.length?('skipped: '+bad.join(' | ')):'');
