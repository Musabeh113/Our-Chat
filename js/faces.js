/* =========================================================
   The faces and the stickers, above the message box
   Down the side stands what someone wants to say: hello, thank you, congratulations... Each page has the faces and the stickers for it, out of
   all the packs together. The heart keeps what was chosen with a long press, the clock what was sent last, and the row of packs shows one whole pack.
   A pack is an add-on with a pack.json (tools/addons.js). An add-on that has a place here without one, like «ملصقاتي», draws its own page.
   toggleEmoji in js/chat.js asks for this file when the panel first opens. What is kept stays on this phone, and goes when someone signs out:
   its name begins like those of the add-ons (logout in js/addons.js).
   ========================================================= */
var Faces=(function(){
  var KEY='ourchat_ax_faces_',MOST={last:24,faces:16,fav:200,favFaces:200};
  /* id, the face beside it, its name, its faces, then the emoji that its stickers begin with. So a new pack needs nothing here. Only the faces that are
     there are shown: a cup of karak or a dalla (the sign after ☕, tools/emoji) is not, for someone who chose the faces of the phone */
  var MEANS=[
    ['hi','👋','سلام',['👋','🤝','🤗','☀️','🌙','☕','☕\u{E0101}','☕\u{E0102}','🕌','🌹'],'👋☀🌙🕌☕🥂'],
    ['thx','🙏','شكرًا',['🙏','🤲','🌹','💐','🫶','🥰','😊','❤️','👏'],'🙏🌷🥰💌🤲💗🍎🥺'],
    ['yay','🎉','مبروك',['🎉','🥳','👏','⭐','🌹','💪','🏆','🎂','🎁','🎈','💐'],'🎉🎈🎓🎆🍼✨⭐🏅🏆😎💃🍀🙌😊'],
    ['love','😍','حب',['❤️','😍','🥰','😘','🤗','🫶','💕','🌹','❤️‍🔥','💙','💚','💛'],'❤😍🤗😉😊'],
    ['fun','😂','ضحك',['😂','🤣','😄','😅','😛','😏','😉','😎','😮','😱','🤫'],'😂🤣😹😮😱⁉🤯🍿💃😉'],
    ['sad','😢','زعل',['😢','😭','💔','😔','🥺','😡','😤','😴','😐','👎'],'😢😡😭😠😾🥺😴🥱😵🛋😋🐟🥵🙄😶🤔'],
    ['work','✅','العمل',['✅','👍','👌','💪','💯','🤝','🤔','📞','⭐'],'👍👌🚗💨🏃✅⚙🎧⏳📨🙌🏆💡✋📚💪🍀⚽']
  ];
  // What the words say comes before the emoji: a moon is a good night, and also Ramadan
  var WORDS=[[/شكر/,['thx']],[/السلامة|(^| )عيد|رمضان|كل عام|سنة سعيدة/,['yay','hi']],[/استراحة/,['work']],[/صباح|مساء|تصبح|جمعة/,['hi']]];
  // The dictionary has these as the words of a sticker, and they are too long for the side
  var SHORT={en:{thx:'Thanks',yay:'Congrats'},am:{thx:'ምስጋና',yay:'ደስታ'}};
  var CSS='#emojiPanel{transform:none;max-width:none;max-height:none;padding:0;display:flex;overflow:hidden;animation:fpIn .16s cubic-bezier(.2,.9,.3,1)}'
    +'@keyframes fpIn{from{transform:translateY(14px);opacity:0}}@media(prefers-reduced-motion:reduce){#emojiPanel{animation:none}}'
    +'#emojiPanel.flush{border-radius:22px 22px 0 0;border-width:1px 0 0}'
    +'#emojiPanel button{display:flex;align-items:center;justify-content:center;flex:none;padding:0;color:var(--ink);-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}'
    +'#emojiPanel button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}'
    +'#emojiPanel :is(.fp-side,.fp-page,.fp-row,.fp-packs){scrollbar-width:none}#emojiPanel :is(.fp-side,.fp-page,.fp-row,.fp-packs)::-webkit-scrollbar{display:none}'
    +'.fp-side{flex:none;display:flex;flex-direction:column;min-width:66px;max-width:92px;padding:3px;overflow-y:auto;overscroll-behavior:contain;background:var(--surface-2)}'
    +'#emojiPanel .fp-side button{flex:1 0 var(--one);min-height:max-content;padding:2px 3px;flex-direction:column;border-radius:13px;font-size:calc(20px*var(--fs));line-height:1.15}.fp-side button>span:first-child{display:flex}'
    +'.fp-side button>span:last-child{font-size:calc(12px*var(--fs));font-weight:600;line-height:1.3}.fp-side [aria-selected=false] svg{color:var(--sub)}.fp-side svg{width:calc(22px*var(--fs));height:calc(22px*var(--fs))}'
    +'#emojiPanel .fp-side [aria-selected=true]{background:var(--accent);color:var(--accent-ink)}.fp-side [aria-selected=true]>span:last-child{font-weight:700}'
    +'.fp-page{flex:1;min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:0 10px 10px}'
    +'.fp-row,.fp-packs{display:flex;overflow-x:auto;overscroll-behavior-x:contain;margin:0 -10px;padding:3px 10px}'
    +'.fp-row:empty,.fp-packs:empty{display:none}#emojiPanel .fp-row button{width:44px;height:44px}'
    +'.fp-packs{position:sticky;top:0;z-index:1;gap:4px;background:var(--surface);border:solid var(--line);border-width:0 0 1px}.fp-row:not(:empty)+.fp-packs{border-top-width:1px}'
    +'#emojiPanel .fp-packs button{width:48px;height:46px;padding:3px;border-radius:13px;color:var(--sub);font-size:calc(22px*var(--fs))}.fp-packs img{width:100%;height:100%;object-fit:contain}'
    +'#emojiPanel .fp-packs [aria-selected=true]{background:var(--accent-soft);color:var(--accent);box-shadow:inset 0 0 0 2px var(--accent)}'
    +'.fp-h{margin:8px 2px 2px;font-size:calc(14px*var(--fs));font-weight:700;color:var(--ink)}'
    +'.fp-faces{display:grid;grid-template-columns:repeat(auto-fill,minmax(max(42px,12%),1fr));padding-top:4px}#emojiPanel .fp-faces button{min-height:44px}'
    +'.fp-stk{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px;padding-top:8px}'
    +'#emojiPanel .fp-stk button{position:relative;aspect-ratio:1;padding:3px;border-radius:16px;font-size:40px;transition:transform .12s}#emojiPanel .fp-stk button:active{transform:scale(.92)}'
    +'.fp-stk img{width:100%;height:100%;object-fit:contain;display:block}'
    +'#emojiPanel .fp-on::after{content:"♥";position:absolute;top:0;inset-inline-end:0;width:18px;height:18px;border-radius:50%;background:var(--surface);color:var(--err);font:700 12px/18px var(--font);text-align:center}'
    +'#emojiPanel .fp-row button,#emojiPanel .fp-faces button{position:relative}'
    +'.fp-none{margin:26px auto 0;max-width:230px;text-align:center;font-size:calc(14px*var(--fs));line-height:1.7;color:var(--sub)}.fp-none svg{display:block;margin:0 auto 6px;width:34px;height:34px;color:var(--accent)}'
    +'#emojiPanel .fp-none .m-btn{display:inline-flex;margin-top:10px;padding:7px 14px;min-height:44px;font-size:calc(14px*var(--fs));background:var(--accent-soft);color:var(--accent);border-radius:999px}';

  /* ---------- what is kept ---------- */
  function kept(){
    var k={last:[],faces:[],fav:[],favFaces:[]};
    try{var was=JSON.parse(lsGet(KEY+me.user)||'{}');Object.keys(k).forEach(function(n){if(Array.isArray(was[n]))k[n]=was[n]})}catch(e){}
    return k;
  }
  // To the front of its list, once. off: out of it
  function put(n,x,off){
    if(!me)return;var k=kept();
    k[n]=(off?[]:[x]).concat(k[n].filter(function(y){return y!==x})).slice(0,MOST[n]);
    lsSet(KEY+me.user,JSON.stringify(k));
  }
  /* What was sent (sendAx in js/chat.js). A sticker of a pack goes by its name. One of «ملصقاتي» is a picture, and goes by what that add-on calls it
     (idOf in addons/mystickers) */
  async function sent(what,move){
    if(typeof what==='string'){var m=/␟stk1␟([a-z0-9-]+)@\d+\/([a-z0-9-]+)/.exec(what);if(m)put('last',m[1]+'/'+m[2]);return}
    var h=new Uint8Array(await crypto.subtle.digest('SHA-256',await what.arrayBuffer()));
    put('last','mine/'+Array.from(h.slice(0,16),function(x){return x.toString(16).padStart(2,'0')}).join('')+(move?'-'+move:''));
  }

  /* ---------- the faces ---------- */
  function bare(e){return e.replace(/\uFE0F/g,'')}
  // The drawings of the app first (js/appemoji.js), then those of the phone that have none
  function all(){
    var l=window.AppEmo&&AppEmo.on()?AppEmo.list().map(function(x){return x.key}):[],have={};
    return l.concat(EMOJIS).filter(function(e){var b=bare(e);if(have[b])return false;return have[b]=true});
  }
  function pic(e){return window.AppEmo&&AppEmo.on()?AppEmo.pic(e):esc(e)}
  function facesHTML(l){
    var k=kept().favFaces;
    return l.map(function(e){return '<button type="button" data-face="'+esc(e)+'"'+(k.indexOf(e)>=0?' class="fp-on"':'')+'>'+pic(e)+'</button>'}).join('');
  }
  function there(l){var h={};all().forEach(function(e){h[bare(e)]=e});return l.map(function(e){return h[bare(e)]}).filter(Boolean)}

  /* ---------- the packs ---------- */
  // What a sticker says, from its emoji and its words
  function means(pack,words){
    var e=bare(words.split(' ')[0]),w=WORDS.find(function(x){return x[0].test(words)});
    var out=w?w[1].slice():MEANS.filter(function(m){return Array.from(m[4]).indexOf(e)>=0}).map(function(m){return m[0]});
    if(/^stk-(work|school)$/.test(pack)&&out.indexOf('work')<0)out.push('work');
    return out;
  }
  var lists={};
  function listOf(m){
    var at='./addons/'+m.id+'/'+m.version+'/pack.json';
    if(!lists[at])lists[at]=fetch(at).then(function(r){if(!r.ok)throw new Error('http_'+r.status);return r.json()}).then(function(p){
      return p.list.map(function(s){return {key:p.id+'/'+s[0],words:s[1],means:means(p.id,s[1]),src:'./addons/packs/'+p.id+'/'+p.v+'/'+s[0]+'.webp',text:s[1]+'␟stk1␟'+p.id+'@'+p.v+'/'+s[0]+(s[2]?'+a':'')}});
    }).catch(function(e){delete lists[at];console.error('pack '+m.id,e);return []});
    return lists[at];
  }
  // Those that are on. «ملصقاتي» stands first
  function packs(){
    var on=Addons.state().on;
    return Addons.items('emoji').map(function(x){
      var m=on[x.addon],own=!(m.integrityHash||{})['pack.json'];
      return {id:x.addon,name:m.name||x.label,pic:x.addon==='mystickers'?ic('sparkle'):x.pic,own:own,img:!own&&m.pics&&m.pics[0],m:m};
    }).sort(function(a,b){return (b.id==='mystickers')-(a.id==='mystickers')});
  }
  async function everything(l){return Promise.all(l.filter(function(p){return !p.own}).map(function(p){return listOf(p.m)}))}
  // One of each pack in turn, so that the first ones seen are not all of one pack
  function mixed(ls,id){
    var first=Array.from(MEANS.find(function(m){return m[0]===id})[4]),rank=function(s){return (first.indexOf(bare(s.words.split(' ')[0]))+99)%99};     // what is not among them, last
    var out=[],l=ls.map(function(x){return x.filter(function(s){return s.means.indexOf(id)>=0}).sort(function(a,b){return rank(a)-rank(b)})});
    for(var i=0;l.some(function(x){return i<x.length});i++)l.forEach(function(x){if(x[i])out.push(x[i])});
    return out;
  }
  // Those with these names, in this order. What a pack that was taken off had is left out, and is back when the pack is
  async function named(keys,l){
    var by={};(await everything(l)).forEach(function(x){x.forEach(function(s){by[s.key]=s})});
    if(keys.some(function(k){return !k.indexOf('mine/')}))(await mine()).forEach(function(s){by[s.key]=s});
    return keys.map(function(k){return by[k]}).filter(Boolean);
  }
  function mine(){
    if(!Addons.state().on.mystickers)return Promise.resolve([]);
    return Addons.start('mystickers').then(function(a){return a.open('stickers',undefined,a.ctx)}).then(function(l){
      return l.map(function(x){return {key:'mine/'+x.id,words:'ملصق',blob:x.pic,move:x.id.split('-')[1]||''}});
    }).catch(function(e){console.error('mystickers',e);return []});
  }

  /* ---------- the panel ---------- */
  var box=null,shown={},turn=0,urls=[];
  function part(c){return box.querySelector('.fp-'+c)}
  function side(id,p,name){
    var short=(SHORT[UI_LANG]||{})[id];
    return '<button type="button" role="tab" data-tab="='+id+'"><span aria-hidden="true">'+p+'</span><span'+(short?' class="noi18n"':'')+'>'+(short||name)+'</span></button>';
  }
  function build(){
    if(!$('fpCss')){var s=document.createElement('style');s.id='fpCss';s.textContent=CSS;document.head.appendChild(s)}
    if(!box){
      box=$('emojiPanel');box.addEventListener('click',tap);
      box.addEventListener('pointerdown',down);['pointerup','pointercancel','pointerleave'].forEach(function(n){box.addEventListener(n,up)});
      box.addEventListener('pointermove',function(e){if(hold&&Math.abs(e.clientX-hold.x)+Math.abs(e.clientY-hold.y)>12)up()});
      box.addEventListener('contextmenu',menu);
      box.addEventListener('click',function(e){if(held){held=false;e.stopPropagation();e.preventDefault()}},true);     // the end of a long press
      // The wheel of a mouse, over a row that goes sideways
      box.addEventListener('wheel',function(e){
        var r=e.target.closest('.fp-row,.fp-packs');if(!r||!e.deltaY||r.scrollWidth<=r.clientWidth)return;
        e.preventDefault();r.scrollLeft+=document.documentElement.dir==='rtl'?-e.deltaY:e.deltaY;
      },{passive:false});
      addEventListener('resize',function(){if(!box.classList.contains('hidden'))place()});
    }
    // What an add-on drew stays: it knows its own place
    var own=part('own')||document.createElement('div');own.className='fp-own';
    box.innerHTML='<div class="fp-side" role="tablist" aria-orientation="vertical" aria-label="ماذا تريد أن تقول؟">'
      +side('fav',ic('heart'),'المفضلة')+side('last',ic('clock'),'الأخيرة')+side('all',pic('🙂'),'وجوه')+MEANS.map(function(m){return side(m[0],pic(m[1]),m[2])}).join('')
      +'</div><div class="fp-page"><div class="fp-row"></div><div class="fp-packs" role="tablist" aria-label="ملصقات"></div><div class="fp-body"></div></div>';
    part('page').appendChild(own);
  }
  // On a phone as wide as the screen, and on the writing row. On a computer above its button
  function place(){
    var bar=$('chatbar').getBoundingClientRect(),btn=$('emojiBtn').getBoundingClientRect(),flush=bar.width>innerWidth-4,w=flush?innerWidth:Math.min(bar.width-16,420);
    var rtl=document.documentElement.dir==='rtl',at=btn.width?btn:{left:bar.left+8,right:bar.right-8};
    var x=flush?0:Math.max(bar.left+8,Math.min(bar.right-8-w,rtl?at.right-w:at.left));
    var h=Math.max(200,Math.min(456,bar.top-(bar.top>500?150:64))),n=(h-7)/44;
    box.classList.toggle('flush',flush);
    Object.assign(box.style,{left:x+'px',width:w+'px',bottom:Math.max(0,innerHeight-bar.top+(flush?0:8))+'px',height:h+'px'});
    box.style.setProperty('--one',(n<MEANS.length+3?(h-7)/(Math.floor(n-.5)+.5):44)+'px');     // not room for all of them: half of one shows that there are more
  }
  function open(){
    build();place();box.classList.remove('hidden');
    var l=packs();
    part('packs').innerHTML=l.length?l.map(function(p){
      return '<button type="button" role="tab" data-tab="'+esc(p.id)+'" aria-label="'+esc(p.name)+'" title="'+esc(p.name)+'">'+(p.img?'<img src="./addons/packs/'+esc(p.img)+'.webp" alt="" draggable="false">':p.pic)+'</button>'}).join('')
      +'<button type="button" data-do="store" aria-label="أضف ملصقات" title="أضف ملصقات">'+ic('plus')+'</button>':'';
    show(emojiTab);
  }
  function has(id){return !!box.querySelector('[data-tab="'+id+'"]')}
  function nothing(icon,words,add){return '<div class="fp-none">'+(icon?ic(icon):'')+'<div>'+words+'</div>'+(add?'<button type="button" class="m-btn" data-do="store">أضف ملصقات</button>':'')+'</div>'}
  function stickersHTML(l){
    var k=kept().fav;
    return '<div class="fp-stk">'+l.map(function(s,i){
      return '<button type="button" data-stk="'+i+'" aria-label="'+esc(appWords(s.words))+'"'+(k.indexOf(s.key)>=0?' class="fp-on"':'')+'><img'+(s.src?' src="'+esc(s.src)+'"':'')+' alt="" loading="lazy" decoding="async" draggable="false"></button>'}).join('')+'</div>';
  }
  async function show(id){
    if(!id||!has(id)){var k0=kept();id=k0.last.length||k0.faces.length?'=last':'=all'}     // the first time, or its pack was taken off
    emojiTab=id;var now=++turn,k=kept(),l=packs(),p=l.find(function(x){return x.id===id}),m=MEANS.find(function(x){return '='+x[0]===id}),some=l.some(function(x){return !x.own});
    box.querySelectorAll('[data-tab]').forEach(function(b){var on=b.dataset.tab===id;b.setAttribute('aria-selected',on);if(on)b.scrollIntoView({block:'nearest',inline:'nearest'})});
    part('page').scrollTop=0;
    var body=part('body'),own=part('own'),row=m?there(m[3]):there(id==='=fav'?k.favFaces:k.faces);
    if(p&&!row.length)row=all().slice(0,8);
    // Without a pack there are only faces to show, so they get the room
    part('row').innerHTML=m&&!some?'':facesHTML(row);part('row').scrollLeft=0;
    body.innerHTML=id==='=all'?'<div class="fp-faces">'+facesHTML(all())+'</div>':m&&!some?'<div class="fp-faces">'+facesHTML(row)+'</div>':p?'<div class="fp-h">'+esc(p.name)+'</div>':'';
    own.hidden=!(p&&p.own);shown={};
    if(id==='=all')return;
    if(p&&p.own){
      await Addons.open(id,'emoji',own);if(now!==turn)return;
      own.querySelectorAll('[data-addon]').forEach(function(h){h.hidden=h.dataset.addon!==id});
      if(!own.querySelector('[data-addon="'+id+'"]'))show('=all');     // it did not open
      return;
    }
    var s=p?await listOf(p.m):m?mixed(await everything(l),m[0]):await named(id==='=fav'?k.fav:k.last,l);
    if(now!==turn)return;
    body.insertAdjacentHTML('beforeend',s.length?stickersHTML(s)
      :id==='=fav'?(row.length?'':nothing('heart','اضغط مطوّلًا على أي وجه أو ملصق تحبه، فتجده هنا دائمًا.'))
      :id==='=last'?(row.length?'':nothing('clock','ما ترسله من وجوه وملصقات تجده هنا.'))
      :p?nothing('cloudOff','تعذّر فتح الملصقات. تأكد من الإنترنت وحاول مرة أخرى.')
      :nothing('','أضف مجموعة ملصقات مجانية، فتجد ملصقاتها هنا.',true));
    shown=s;
    var old=urls;urls=[];old.forEach(function(u){URL.revokeObjectURL(u)});
    body.querySelectorAll('.fp-stk img').forEach(function(img,i){
      img.onerror=function(){img.parentNode.innerHTML=pic(s[i].words.split(' ')[0])};     // no internet, and it was never seen here: its emoji
      if(s[i].blob)s[i].blob().then(function(b){if(now!==turn)return;var u=URL.createObjectURL(b);urls.push(u);img.src=u}).catch(function(e){console.error('sticker',e)});
    });
  }

  /* ---------- a tap sends it, a long press keeps it ---------- */
  function tap(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.dataset.tab)show(b.dataset.tab);
    else if(b.dataset.face){insEmoji(b.dataset.face);put('faces',b.dataset.face)}
    else if(b.dataset.stk){
      var s=shown[b.dataset.stk],to=activeChat;
      if(s.text)sendAx(s.text);
      else{shown={};s.blob().then(function(p){sendAx(p,s.move,to)}).catch(function(e){console.error('sticker',e);toast('تعذّر فتح الملصق','err')})}     // one tap, one sticker
    }
    else if(b.dataset.do==='store'&&typeof openGamesModal==='function'){hideEmoji();openGamesModal();storeSetStoreTab('stickers')}
  }
  var hold=null,held=false;
  function up(){if(hold){clearTimeout(hold.t);hold=null}}
  // In the page of «ملصقاتي» the button carries its sticker (one, in addons/mystickers)
  function what(e){
    var b=e.target.closest('button'),o=e.composedPath().find(function(n){return n.one&&n.one.id});
    if(o)return {list:'fav',key:'mine/'+o.one.id,el:o};
    if(!b)return null;
    return b.dataset.face?{list:'favFaces',key:b.dataset.face,el:b}:b.dataset.stk&&shown[b.dataset.stk]?{list:'fav',key:shown[b.dataset.stk].key,el:b}:null;
  }
  function down(e){
    up();held=false;var w=e.button?null:what(e);if(!w)return;
    hold={x:e.clientX,y:e.clientY,t:setTimeout(function(){hold=null;held=true;like(w)},480)};
  }
  // The right button of a mouse, and phones that say a long press themselves
  function menu(e){
    var w=what(e);if(!w)return;e.preventDefault();
    if(hold){up();held=true;like(w)}else if(e.button===2&&e.pointerType!=='touch'&&!held)like(w);
  }
  function like(w){
    var off=kept()[w.list].indexOf(w.key)>=0,flip=function(o){put(w.list,w.key,o);if(emojiTab==='=fav'&&!box.classList.contains('hidden'))show('=fav');else w.el.classList.toggle('fp-on',!o)};
    try{if(navigator.vibrate)navigator.vibrate(15)}catch(x){}
    flip(off);
    toast(off?'خرج من المفضلة':'صار في المفضلة','ok',{icon:'heart',action:'تراجع',onAction:function(){flip(!off)}});
  }

  return {open:open,sent:sent,means:means};
})();
