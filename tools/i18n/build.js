/* Builds js/i18n-en.js (English) and js/i18n-am.js (Amharic) from the lists here:
     en.tsv            Arabic text <TAB> English
     en-templates.tsv  Arabic made in code <TAB> English
     am.tsv, am-templates.tsv   the same, Arabic <TAB> Amharic. An Arabic sentence
                       with no Amharic line yet shows in English on an Amharic page.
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
/* same as i18nBal in js/i18n.js: a bracket or a quote opened in the words closes in the words */
function bal(a,c,z){
  const n=x=>c.split(x).length-1;
  const move=([o,e])=>{
    const more=o===e?n(o)%2:n(o)-n(e);
    if(more>0&&z.charAt(0)===e){c+=e;z=z.slice(1);return true}
    if((o===e?more:more<0)&&a.slice(-1)===o){c=o+c;a=a.slice(0,-1);return true}
    return false;
  };
  while(['()','«»','“”','""'].some(move));
  return c;
}
/* one kind of quotes on a page, whichever the list has: "so" in English, «so» in Amharic (as i18nPunct in js/i18n.js) */
const quotes=(lang,s)=>lang==='am'?s.replace(/"([^"]*)"/g,'«$1»'):s.replace(/[«»]/g,'"');
/* same as i18nMarks in js/i18n.js: Arabic vowel marks right after the last letter (نهائياً) stay with the words */
const MARKS=/^[\u064B-\u065F\u0670]+/;
function key(s){s=String(s).replace(/\s+/g,' ');const m=s.match(SPLIT);const mk=(m[3].match(MARKS)||[''])[0];return bal(m[1],m[2]+mk,m[3].slice(mk.length)).replace(NUM,'{n}')}
function build(lang,base){
  const dict={},bad=[];
  const has=f=>fs.existsSync(path.join(dir,f));
  for(const [a,e] of (has(lang+'.tsv')?rows(lang+'.tsv'):[])){
    const k=key(a),v=key(quotes(lang,e));
    if(!k||!HASAR.test(k)||/^[ء-ي]$/.test(k))continue;
    if((k.match(/\{n\}/g)||[]).length!==(v.match(/\{n\}/g)||[]).length){bad.push(a);continue}
    if(HASAR.test(v)||dict[k]!=null)continue;
    dict[k]=v;
    /* also without the end marks, so نهائيا and نهائياً both match */
    const k0=k.replace(/[\u064B-\u065F\u0670]+$/,'');if(k0!==k&&k0&&dict[k0]==null)dict[k0]=v;
  }
  let missing=0;
  if(base)for(const k in base.dict)if(dict[k]==null){dict[k]=base.dict[k];missing++}
  const tl=[],seen={};
  for(const [a0,e0] of (has(lang+'-templates.tsv')?rows(lang+'-templates.tsv'):[])){
    const a=a0.replace(/\s+/g,' ').trim().replace(/^[·•]\s*/,''),e=quotes(lang,e0).replace(/\s+/g,' ').trim().replace(/^[·•]\s*/,'');
    const n=(a.match(/\{[ns]\}/g)||[]).length;
    if([...e.matchAll(/\{(\d)t?\}/g)].some(m=>+m[1]>n)){bad.push(a0);continue}
    if(seen[a])continue;seen[a]=1;tl.push([a,e]);
  }
  let tmiss=0;
  if(base)for(const p of base.tl)if(!seen[p[0]]){seen[p[0]]=1;tl.push(p);tmiss++}
  tl.sort((x,y)=>y[0].replace(/\{[ns]\}/g,'').length-x[0].replace(/\{[ns]\}/g,'').length);
  const name=lang==='en'?'English':'Amharic';
  fs.writeFileSync(path.join(root,'js','i18n-'+lang+'.js'),
    '/* '+name+' for every screen. Made by tools/i18n/build.js from tools/i18n/*.tsv, so edit those and run it. */\n'
    +'var APP_TR_LANG='+JSON.stringify(lang)+';\n'
    +'var APP_TR_DICT='+JSON.stringify(dict).replace(/","/g,'",\n"')+';\n'
    +'var APP_TR_TPL='+JSON.stringify(tl).replace(/\],\[/g,'],\n[')+';\n');
  console.log(lang,'sentences',Object.keys(dict).length,'templates',tl.length,
    base?('(from English: '+missing+' sentences, '+tmiss+' templates)'):'',bad.length?('skipped: '+bad.join(' | ')):'');
  return {dict,tl};
}
const en=build('en',null);
build('am',en);
