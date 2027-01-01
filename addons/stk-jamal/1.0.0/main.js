/* The stickers. The panel takes the place of the faces, above the message box, and a tap sends one.
   A sticker travels as its name, not as a picture. Whoever gets it sees it for nothing, with or without this add-on (draw in js/addons.js).
   pack.json says what is in the pack, and who owns it. The pictures are in addons/packs/<pack>/<version>. */
const CSS=':host{grid-column:1/-1;font-family:var(--font)}:host([hidden]){display:none}'
  +'.g{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}'
  +'button{border:0;background:none;border-radius:16px;padding:4px;aspect-ratio:1;display:flex;align-items:center;justify-content:center;font-size:40px;cursor:pointer;transition:transform .12s;-webkit-tap-highlight-color:transparent}'
  +'button:hover,button:focus-visible{background:var(--surface-2)}button:active{transform:scale(.9)}'
  +'button:focus-visible{outline:2px solid var(--accent)}img{width:100%;height:100%;object-fit:contain;display:block}';

export default {
  async init(ctx){ctx.state.pack=await (await fetch(new URL('pack.json',import.meta.url))).json()},
  open(slot,panel,ctx){
    const {pack,host}=ctx.state;
    if(host){host.hidden=false;return}
    const root=ctx.mount(panel,CSS),grid=document.createElement('div');
    grid.className='g';ctx.state.host=root.host;
    pack.list.forEach(([name,words,moves])=>{
      const b=document.createElement('button'),img=new Image(80,80);
      b.type='button';b.setAttribute('aria-label',ctx.t(words));img.alt='';img.loading='lazy';img.decoding='async';
      img.onerror=()=>img.replaceWith(words.split(' ')[0]);     // no internet, and it was never seen here: its emoji
      img.src=new URL('../../packs/'+pack.id+'/'+pack.v+'/'+name+'.webp',import.meta.url);
      b.onclick=()=>ctx.send(words+'␟stk1␟'+pack.id+'@'+pack.v+'/'+name+(moves?'+a':''));
      b.append(img);grid.append(b);
    });
    root.append(grid);
  }
};
