/* ============================================================
   Our chat — screen 1: group type picker in "Create group"
   Adds the 4-type choice (friends / class / lecture / meeting)
   and one-line summary to #cg-mode-perm, and exposes:
     window.groupMakeRules() -> null (friends) or {type,join,write,speak}
     window.groupMakeReset() -> resets selection to friends
   ============================================================ */
(function(){
  var TYPES=[
    {
      id:'friends',
      label:'أصحاب',
      rules:null,
      note:'الكل يكتب ويتكلم، وكل عضو يضيف أصحابه.'
    },
    {
      id:'class',
      label:'فصل',
      rules:{type:'class',join:'ask',write:'all',speak:'stage'},
      note:'أنت تقبل من يدخل. الكل يكتب، وفي المكالمة يتكلم المتحدث فقط.'
    },
    {
      id:'lecture',
      label:'محاضرة',
      rules:{type:'lecture',join:'ask',write:'admins',speak:'stage'},
      note:'أنت تقبل من يدخل. المدراء فقط يكتبون ويتكلمون، ومن يرفع يده تعطيه الكلمة.'
    },
    {
      id:'meeting',
      label:'اجتماع',
      rules:{type:'meeting',join:'ask',write:'all',speak:'all'},
      note:'أنت تقبل من يدخل. الكل يكتب ويتكلم.'
    }
  ];

  var picked='friends';

  function ensureStyle(){
    if($('gmMakeStyle'))return;
    var s=document.createElement('style');
    s.id='gmMakeStyle';
    s.textContent=[
      '#cg-mode-perm>.field-hint{display:none}',
      '.gm-pick{margin-top:12px}',
      '.gm-lbl{font-weight:600;font-size:calc(14.5px*var(--fs));color:var(--ink);margin:0 0 8px;text-align:start}',
      '.gm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
      '.gm-opt{border:0;border-radius:14px;min-height:var(--tap);padding:8px 12px;background:var(--surface-2);color:var(--ink);'
        +'box-shadow:inset 0 0 0 1.5px var(--line);font-size:calc(15px*var(--fs));font-weight:600;line-height:1.3;'
        +'display:flex;align-items:center;justify-content:center;gap:6px;text-align:center;transition:background .15s,box-shadow .15s,transform .1s}',
      '.gm-opt:active{transform:scale(.98)}',
      '.gm-opt .gm-chk{display:none;flex:0 0 auto}',
      '.gm-opt.on{background:var(--accent-soft);color:var(--accent);box-shadow:inset 0 0 0 2px var(--accent);font-weight:700}',
      '.gm-opt.on .gm-chk{display:inline-flex}',
      '.gm-note{font-size:calc(13.5px*var(--fs));color:var(--sub);margin:8px 2px 12px;line-height:1.5;min-height:calc(20px*var(--fs));text-align:start}',
      'html.rocket .gm-opt{transition:none}',
      '@media(prefers-reduced-motion:reduce){.gm-opt{transition:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function findType(id){
    for(var i=0;i<TYPES.length;i++)if(TYPES[i].id===id)return TYPES[i];
    return TYPES[0];
  }

  function render(){
    var box=$('gmTypeWrap');
    if(!box)return;
    var cur=findType(picked);
    var btns=box.querySelectorAll('.gm-opt');
    for(var i=0;i<btns.length;i++){
      var on=btns[i].getAttribute('data-type')===cur.id;
      btns[i].classList.toggle('on',on);
      btns[i].setAttribute('aria-checked',on?'true':'false');
    }
    var note=$('gmTypeNote');
    if(note)note.textContent=cur.note;
  }

  function mount(){
    var form=$('cg-mode-perm');
    if(!form)return;
    ensureStyle();
    if($('gmTypeWrap')){render();return}
    var wrap=document.createElement('div');
    wrap.id='gmTypeWrap';
    wrap.className='gm-pick';
    var chk=(typeof ic==='function')?ic('check','svg-ic-xs'):'';
    var h='<div class="gm-lbl" id="gmTypeLbl">لمن هذه المجموعة؟</div>'
      +'<div class="gm-grid" role="radiogroup" aria-labelledby="gmTypeLbl">';
    for(var i=0;i<TYPES.length;i++){
      var t=TYPES[i];
      h+='<button type="button" class="gm-opt" role="radio" aria-checked="false" data-type="'+t.id+'">'
        +'<span class="gm-chk" aria-hidden="true">'+chk+'</span>'
        +'<span>'+t.label+'</span></button>';
    }
    h+='</div><div class="gm-note" id="gmTypeNote" aria-live="polite"></div>';
    wrap.innerHTML=h;
    wrap.addEventListener('click',function(e){
      var b=e.target&&e.target.closest&&e.target.closest('.gm-opt');
      if(!b)return;
      picked=b.getAttribute('data-type')||'friends';
      render();
    });
    var btn=$('btnCreateGrp');
    if(btn&&btn.parentNode===form)form.insertBefore(wrap,btn);
    else form.appendChild(wrap);
    render();
  }

  window.groupMakeRules=function(){
    var r=findType(picked).rules;
    return r?{type:r.type,join:r.join,write:r.write,speak:r.speak}:null;
  };

  window.groupMakeReset=function(){
    picked='friends';
    mount();
  };

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);
  else mount();
})();
