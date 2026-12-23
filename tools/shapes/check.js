/* Checks the shapes of the app without opening it. Run after editing TOOLS, SHAPES, READY or PAGES in js/shapes.js:
     node tools/shapes/check.js
   It reads js/shapes.js as it is, makes thousands of random changes the way a person could, and looks
   at the rules that must never break: the send button and «الأدوات» are always there, every tool is in
   one place only, call buttons never sit next to the send button, nothing overflows, and what is saved
   comes back the same. It also looks for names with no English or Amharic line. */
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','..');
/* a page made of nothing: enough for the file to load, no more */
const nothing=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':nothing(),apply:()=>nothing(),set:()=>true});
const page={ICONS:{},$:nothing,document:nothing(),window:{innerWidth:390,addEventListener(){}},MutationObserver:nothing()};
vm.runInNewContext(fs.readFileSync(path.join(root,'js','shapes.js'),'utf8'),page);
const E=page.Shapes.engine,P='composer.primary',H='header.actions',C='composer.secondary',D='quickDrawer',POS=['leading','inFieldStart','inFieldEnd','trailing'];
const plain=v=>JSON.parse(JSON.stringify(v)),keys=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().map(k=>[k,keys(v[k])]):v,same=(a,b)=>JSON.stringify(keys(a))===JSON.stringify(keys(b)); /* the order of keys says nothing */
let bad=0;const fail=(what,l)=>{if(bad++<10)console.log('✗ '+what,l?JSON.stringify(l):'')};
const by={};E.TOOLS.forEach(t=>by[t.id]=t);
const lines=f=>new Set(fs.readFileSync(path.join(root,'tools','i18n',f),'utf8').split('\n').map(l=>l.split('\t')[0]));
const en=lines('en.tsv'),am=lines('am.tsv');
const words=[...E.TOOLS,...Object.values(E.SHAPES),...E.READY,...E.PAGES].flatMap(t=>[t.name,t.sub]).filter(Boolean);
for(const w of words)for(const [n,d] of [['English',en],['Amharic',am]])if(!d.has(w))fail('no '+n+' line for '+w);
/* a ready arrangement must need no repair in any shape, and leave no tool behind */
for(const shape of Object.values(E.SHAPES))for(const r of E.READY)if(r.layout){
  const l=E.repair(plain(r.layout),shape.slots);if(l.notes.length)fail(r.id+' in '+shape.id+' needs repair ('+l.notes+')');
}
const all=l=>POS.flatMap(p=>l[P][p]||[]).concat(l[H],l[C],l[D],l[P].primary.idle==='none'?[]:[l[P].primary.idle]);
function rules(l,where){
  const ids=all(l);
  if(new Set(ids).size!==ids.length)fail(where+': a tool sits in two places',l);
  if(!POS.some(p=>(l[P][p]||[]).includes('more')))fail(where+': «الأدوات» is gone',l);
  if(POS.slice(1).some(p=>(l[P][p]||[]).some(id=>by[id].guarded)))fail(where+': a call button near the send button',l);
  if(new Set([...ids,...E.unplaced(l),'send']).size!==E.TOOLS.length)fail(where+': a tool cannot be reached',l);
}
const pick=a=>a[Math.floor(Math.random()*a.length)];let tries=0;
for(const shape of Object.values(E.SHAPES)){
  const fresh=E.repair(plain(shape.slots),shape.slots);
  if(fresh.notes.length||!same(plain(fresh.layout),plain(shape.slots)))fail(shape.id+': its own start needs repair ('+fresh.notes+')');
  for(let n=0;n<400;n++){
    let l=plain(shape.slots),ov={schemaVersion:'1.1',scopes:{}};
    for(let i=0;i<30;i++){
      tries++;
      const w=pick([320,360,390,430,700,1100]),scale=pick([1,1.16,1.32]),f=E.fit(l,{width:w,scale,typing:Math.random()<.3,hidden:{}});
      const row=POS.flatMap(p=>f.row[p]);
      if(row.length+1>f.cap.row||f.head.length>f.cap.head)fail(shape.id+': too many for the width',f);
      if(!row.includes('more'))fail(shape.id+': «الأدوات» folded away',f);
      const zone=pick([P,P,H,C,D,'out']),t={zone};if(zone===P)t.pos=pick(POS);if(Math.random()<.5)t.index=pick([0,1,2]);if(Math.random()<.4)t.onto=pick(E.TOOLS).id;
      const r=Math.random()<.1?E.setIdle(l,pick(['voice','camera','none'])):E.place(l,pick(E.TOOLS).id,t,f.cap);
      if(!r.ok)continue;
      l=plain(r.layout);rules(l,shape.id);
      const again=E.repair(l,shape.slots);if(again.notes.length||!same(plain(again.layout),l))fail(shape.id+': an allowed change needs repair ('+again.notes+')',l);
    }
    ov=E.saveEdit(ov,shape,'shell:'+shape.id,l,'2026-01-01T00:00:00Z');
    if(!same(plain(E.repair(E.resolve(shape,plain(ov)).layout,shape.slots).layout),l))fail(shape.id+': what was saved came back different',l);
  }
}
console.log(bad?bad+' problems':'shapes: '+Object.keys(E.SHAPES).join(', ')+' — '+tries+' random changes, all rules hold');
process.exit(bad?1:0);
