/* =========================================================
   ابتسامات دردشتنا: رسومات البرنامج مكان وجوه الهاتف، في الرسائل والتفاعلات ولوحة الوجوه وكل مكان في التطبيق.
   هذا الملف يصنعه tools/emoji/build.mjs من tools/emoji/runtime.js والرسومات في tools/emoji/draw.mjs: لا يُعدَّل باليد.
   الرسالة نفسها لا تتغير: فيها وجه الهاتف، فيراه كما هو من لم يحدّث التطبيق، ومن اختار «وجوه الهاتف».
   ما ليس له وجه خاص في الهاتف (الكرك والدلّة والتمرة) يُرسل بوجه قريب منه وعلامة لا تُرى بعده (U+E0101...).
   الوجه يبقى نصًا داخل الرسمة، فالنسخ والبحث وقارئ الشاشة كما كانت.
   ========================================================= */
var AppEmo=(function(){
  var PICS=__PICS__;      // [id, key, names [ar,en,am], svg, group]
  var byKey={},re=null,obs=null,on=false,queue=[],timer=0,css=null;
  var SKIP={TEXTAREA:1,INPUT:1,SCRIPT:1,STYLE:1,SELECT:1,OPTION:1,CODE:1,PRE:1,TITLE:1};
  var MARK=/[\u{E0100}-\u{E01EF}]/gu;
  PICS.forEach(function(p){byKey[p[1]]=p});
  function lang(){var l=typeof getAppLang==='function'?getAppLang():'ar';return l==='en'?1:l==='am'?2:0}
  function escRe(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
  // The longest first, so that a key with its mark wins over the same face without it. \uFE0F may follow any face.
  function build(){
    var keys=PICS.map(function(p){return p[1]}).sort(function(a,b){return b.length-a.length});
    var body='('+keys.map(function(k){return escRe(k.replace(/\uFE0F/g,''))}).join('|')+')\\uFE0F?([\\u{E0100}-\\u{E01EF}])?(?![\\uFE0F\\u200D\\u{1F3FB}-\\u{1F3FF}\\u20E3])';
    try{re=new RegExp('(?<!\\u200D)'+body,'gu')}catch(e){re=new RegExp(body,'gu')}     // old Safari has no look-behind
  }
  function keyOf(m){var base=m[1],mark=m[2]||'',k=byKey[base+mark]||byKey[base+'\uFE0F'+mark];if(!k&&mark)k=byKey[base]||byKey[base+'\uFE0F'];return k}
  function style(){
    if(css)return;css=document.createElement('style');css.id='aemoCss';
    css.textContent='.aemo{display:inline-block;position:relative;width:1.22em;height:1.22em;vertical-align:-.24em;margin:0 .02em;background:center/contain no-repeat;line-height:1}'
      +'.aemo>i{position:absolute;inset:0;opacity:0;font-style:normal;overflow:hidden;font-size:.8em;line-height:1.5;text-align:center}'
      +PICS.map(function(p){return '.aemo[data-e="'+p[0]+'"]{background-image:url("data:image/svg+xml,'+p[3]+'")}'}).join('');
    document.head.appendChild(css);
  }
  // Not where people type, not in code, not inside a drawing, and not twice
  function no(e){return SKIP[e.nodeName.toUpperCase()]||e.namespaceURI==='http://www.w3.org/2000/svg'||e.isContentEditable||e.classList&&(e.classList.contains('aemo')||e.classList.contains('noaemo'))}
  function skip(n){for(var e=n.parentNode;e&&e.nodeType===1;e=e.parentNode)if(no(e))return true;return false}
  function wrapText(t){
    var s=t.nodeValue;re.lastIndex=0;if(!re.test(s))return;re.lastIndex=0;
    var f=document.createDocumentFragment(),last=0,m,L=lang();
    while((m=re.exec(s))){
      var p=keyOf(m);if(!p)continue;
      if(m.index>last)f.appendChild(document.createTextNode(s.slice(last,m.index)));
      var sp=document.createElement('span');sp.className='aemo';sp.dataset.e=p[0];sp.setAttribute('role','img');sp.setAttribute('aria-label',p[2][L]||p[2][0]);
      var i=document.createElement('i');i.setAttribute('aria-hidden','true');i.textContent=m[0];sp.appendChild(i);f.appendChild(sp);
      last=m.index+m[0].length;
    }
    if(!last)return;
    if(last<s.length)f.appendChild(document.createTextNode(s.slice(last)));
    t.parentNode.replaceChild(f,t);
  }
  function walk(root){
    if(!root)return;
    if(root.nodeType===3){if(root.parentNode&&!skip(root))wrapText(root);return}
    if(root.nodeType!==1||no(root)||skip(root))return;
    var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),list=[],n;
    while((n=w.nextNode()))if(n.nodeValue.length>0&&/[^\x00-\u2000]/.test(n.nodeValue))list.push(n);
    list.forEach(function(t){if(t.parentNode&&!skip(t))wrapText(t)});
  }
  function flush(){timer=0;var q=queue;queue=[];if(!on)return;hook();q.forEach(function(n){if(n.isConnected)walk(n)})}
  function later(n){queue.push(n);if(!timer)timer=requestAnimationFrame(flush)}
  /* ---------- the faces panel: ours first, then the phone's that have no drawing ---------- */
  function panel(){
    var p=document.getElementById('emojiPanel');if(!p||typeof EMOJIS==='undefined')return;
    var list=on?PICS.map(function(x){return x[1]}):EMOJIS.slice();
    if(on){var have={};PICS.forEach(function(x){have[x[1].replace(/\uFE0F/g,'')]=1});EMOJIS.forEach(function(e){if(!have[e.replace(/\uFE0F/g,'')])list.push(e)})}
    Array.prototype.slice.call(p.children).forEach(function(c){if(c.nodeName==='BUTTON')c.remove()});
    var tabs=p.querySelector(':scope > .ax-tabs'),html=list.map(function(e){return '<button type="button" onclick="insEmoji('+jsq(e)+')">'+e+'</button>'}).join('');
    if(tabs)tabs.insertAdjacentHTML('afterend',html);else p.insertAdjacentHTML('afterbegin',html);
  }
  var origBuild=null,origOnly=null;
  function hook(){
    if(!origBuild&&typeof buildEmoji==='function'){origBuild=buildEmoji;window.buildEmoji=function(){origBuild.apply(this,arguments);if(on)panel()}}
    // A message of faces alone is drawn big. The mark after a face does not change that
    if(!origOnly&&typeof isEmojiOnly==='function'){origOnly=isEmojiOnly;window.isEmojiOnly=function(t){return origOnly(typeof t==='string'?t.replace(MARK,''):t)}}
  }
  function start(){
    if(on)return;on=true;if(!re)build();style();hook();
    walk(document.body);panel();
    if(!obs&&window.MutationObserver)obs=new MutationObserver(function(ms){ms.forEach(function(m){
      if(m.type==='characterData')later(m.target);else m.addedNodes.forEach(later)})});
    if(obs)obs.observe(document.body,{childList:true,subtree:true,characterData:true});
  }
  function stop(){
    if(!on)return;on=false;if(obs)obs.disconnect();queue=[];
    document.querySelectorAll('.aemo').forEach(function(sp){var i=sp.querySelector('i');sp.parentNode.replaceChild(document.createTextNode(i?i.textContent:''),sp)});
    panel();
  }
  /* For the picker of reactions and anyone else who wants the picture of one face, as HTML */
  function pic(e){var k=byKey[e]||byKey[e+'\uFE0F']||byKey[e.replace(/\uFE0F/g,'')];if(!k||!on)return esc(e);return '<span class="aemo" data-e="'+k[0]+'" role="img" aria-label="'+esc(k[2][lang()]||k[2][0])+'"><i aria-hidden="true">'+esc(e)+'</i></span>'}
  return {start:start,stop:stop,pic:pic,on:function(){return on},list:function(){return PICS.map(function(p){return {id:p[0],key:p[1],names:p[2],group:p[4]}})}};
})();
