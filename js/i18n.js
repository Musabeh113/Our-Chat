/* ---------- Multi-Language Support (ar, en, am) ---------- */
var APP_I18N = {
  ar: {
    dir: 'rtl',
    langCode: 'ar',
    chatsTab: 'المحادثات',
    friendsTab: 'جهات الاتصال',
    roomsTab: 'المجموعات',
    chatsTitle: 'المحادثات',
    inviteBtn: 'ادعُ صديق',
    friendsTitle: 'جهات الاتصال',
    roomsTitle: 'المجموعات',
    searchChats: 'ابحث باسم شخص أو مجموعة',
    searchFriends: 'ابحث بالاسم',
    searchRooms: 'ابحث عن مجموعة',
    msgPlaceholder: 'اكتب رسالتك…',
    sendBtn: 'إرسال',
    voiceLbl: 'صوت',
    filesLbl: 'ملفات',
    emojiLbl: 'وجوه',
    myAccount: 'حسابي',
    helpTitle: 'المساعدة',
    fontSize: 'حجم الخط',
    fontNormal: 'عادي',
    fontLarge: 'كبير',
    fontXLarge: 'أكبر',
    msgSound: 'صوت الرسائل',
    enablePush: 'شغّل التنبيهات ورنين المكالمات',
    installApp: 'تحميل وتثبيت التطبيق',
    logout: 'تسجيل الخروج',
    addPerson: 'إضافة شخص',
    permGroup: 'مجموعة دائمة',
    tempGroup: 'مجموعة مؤقتة',
    myGroups: 'مجموعاتك',
    langChanged: 'تم تغيير اللغة إلى العربية ✓'
  },
  en: {
    dir: 'ltr',
    langCode: 'en',
    chatsTab: 'Chats',
    friendsTab: 'Contacts',
    roomsTab: 'Groups',
    chatsTitle: 'Chats',
    inviteBtn: 'Invite',
    friendsTitle: 'Contacts',
    roomsTitle: 'Groups',
    searchChats: 'Search person or group',
    searchFriends: 'Search by name',
    searchRooms: 'Search groups',
    msgPlaceholder: 'Type a message…',
    sendBtn: 'Send',
    voiceLbl: 'Voice',
    filesLbl: 'Files',
    emojiLbl: 'Emoji',
    myAccount: 'My Account',
    helpTitle: 'Help',
    fontSize: 'Font Size',
    fontNormal: 'Normal',
    fontLarge: 'Large',
    fontXLarge: 'Extra Large',
    msgSound: 'Message Sound',
    enablePush: 'Enable Notifications & Ringtone',
    installApp: 'Download & Install App',
    logout: 'Log Out',
    addPerson: 'Add Person',
    permGroup: 'Group',
    tempGroup: 'Temporary Group',
    myGroups: 'Your Groups',
    langChanged: 'Language changed to English ✓'
  },
  am: {
    dir: 'ltr',
    langCode: 'am',
    chatsTab: 'ውይይቶች',
    friendsTab: 'እውቂያዎች',
    roomsTab: 'ቡድኖች',
    chatsTitle: 'ውይይቶች',
    inviteBtn: 'ጋብዝ',
    friendsTitle: 'እውቂያዎች',
    roomsTitle: 'ቡድኖች',
    searchChats: 'ሰው ወይም ቡድን ይፈልጉ',
    searchFriends: 'በስም ይፈልጉ',
    searchRooms: 'ቡድን ይፈልጉ',
    msgPlaceholder: 'መልዕክት ይጻፉ…',
    sendBtn: 'ላክ',
    voiceLbl: 'ድምጽ',
    filesLbl: 'ፋይሎች',
    emojiLbl: 'ስሜት ገላጭ',
    myAccount: 'መለያዬ',
    helpTitle: 'እርዳታ',
    fontSize: 'የፊደል መጠን',
    fontNormal: 'መደበኛ',
    fontLarge: 'ትልቅ',
    fontXLarge: 'በጣም ትልቅ',
    msgSound: 'የመልዕክት ድምጽ',
    enablePush: 'ማሳወቂያ እና ጥሪ ድምጽ ያብሩ',
    installApp: 'መተግበሪያውን ያውርዱ እና ይጫኑ',
    logout: 'ውጣ',
    addPerson: 'ሰው ጨምር',
    permGroup: 'የቤተሰብ ቡድን',
    tempGroup: 'ጊዜያዊ ቡድን',
    myGroups: 'ቡድኖችዎ',
    langChanged: 'ቋንቋው ወደ አማርኛ ተቀይሯል ✓'
  }
};

function getAppLang(){
  var l = lsGet('ui_lang') || 'ar';
  return APP_I18N[l] ? l : 'ar';
}

function applyAppLanguage(lang, silent){
  var code = APP_I18N[lang] ? lang : 'ar';
  var t = APP_I18N[code];
  lsSet('ui_lang', code);
  document.documentElement.setAttribute('lang', t.langCode);
  document.documentElement.setAttribute('dir', t.dir);

  var sel = $('langSelect');
  if(sel && sel.value !== code) sel.value = code;
  document.querySelectorAll('#langPick button').forEach(function(b){var on=b.lang===code;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});

  // Bottom / top nav tabs
  var tc = $('tab-chats'); if(tc && tc.children[1]) tc.children[1].textContent = t.chatsTab;
  var tf = $('tab-friends'); if(tf && tf.children[1]) tf.children[1].textContent = t.friendsTab;
  var tr = $('tab-rooms'); if(tr && tr.children[1]) tr.children[1].textContent = t.roomsTab;

  // Section titles & search inputs
  var sbH1 = document.querySelector('#tgSidebar .tg-sb-hdr h1');
  if(sbH1) sbH1.textContent = t.chatsTitle;
  if($('inviteFriendsLbl') && t.inviteBtn) $('inviteFriendsLbl').textContent = t.inviteBtn;
  var frH1 = document.querySelector('#friendsView .tg-sb-hdr h1');
  if(frH1) frH1.textContent = t.friendsTitle;
  var rmH1 = document.querySelector('#roomsView .tg-sb-hdr h1');
  if(rmH1) rmH1.textContent = t.roomsTitle;

  if($('srchChats')) $('srchChats').placeholder = t.searchChats;
  if($('srchFriends')) $('srchFriends').placeholder = t.searchFriends;
  if($('srchRooms')) $('srchRooms').placeholder = t.searchRooms;
  if($('i-msg')) $('i-msg').placeholder = t.msgPlaceholder;

  var attLbl = document.querySelector('#attachBtn .act-lbl');
  if(attLbl) attLbl.textContent = t.filesLbl;
  var emLbl = document.querySelector('#emojiBtn .act-lbl');
  if(emLbl) emLbl.textContent = t.emojiLbl;
  if($('mainActLbl') && $('mainActBtn') && $('mainActBtn').dataset.mode !== 'send'){
    $('mainActLbl').textContent = t.voiceLbl;
  }

  // Profile modal labels
  var mpH3 = document.querySelector('#myProfileModal .modal-hdr h3');
  if(mpH3) mpH3.textContent = t.myAccount;
  var fsBtns = document.querySelectorAll('#fsSeg button');
  if(fsBtns.length >= 3){
    fsBtns[0].textContent = t.fontNormal;
    fsBtns[1].textContent = t.fontLarge;
    fsBtns[2].textContent = t.fontXLarge;
  }
  var instSpan = document.querySelector('#installBtn span');
  if(instSpan) instSpan.textContent = t.installApp;
  var logSpan = document.querySelector('#myProfileModal .logout-row button span');
  if(logSpan) logSpan.textContent = t.logout;

  var addTileTitle = document.querySelector('#friendsView .action-tile .at-title');
  if(addTileTitle) addTileTitle.textContent = t.addPerson;
  var rmSecTitle = document.querySelector('#roomsView .sec-title');
  if(rmSecTitle) rmSecTitle.textContent = t.myGroups;

  if(code==='en'||code==='am')i18nLoadPack(code);
  else{if(i18nObs){i18nObs.disconnect();i18nObs=null}i18nOn=false}
  if(!silent && typeof toast === 'function'){
    toast(t.langChanged, 'ok');
  }
  /* Every screen is drawn again in the new language. Not in the middle of a call. */
  if(!silent){
    if(i18nBusy())UI_LANG=code;
    i18nReloadSoon();
  }
}
/* The three languages on the first screen, for someone who cannot read this one */
function pickLang(code){if(code!==getAppLang())applyAppLanguage(code)}
/* The page language is what the page was drawn with. A new choice reloads the page,
   but never while a call is ringing, being set up or running: it waits for the call to end. */
var i18nPageLang=(typeof UI_LANG!=='undefined')?UI_LANG:'ar',i18nReloadTimer=null,i18nTouched=false;
function i18nBusy(){
  var ov=document.getElementById('callOverlay'),gi=document.getElementById('grpInviteModal');
  return !!((typeof pc!=='undefined'&&pc)||(typeof inCall!=='undefined'&&inCall)||(typeof activeCallRoomId!=='undefined'&&activeCallRoomId)
    ||(typeof inRoomCall!=='undefined'&&inRoomCall)||window._roomJoining||window._callAccepting||(ov&&ov.classList.contains('on'))||(gi&&gi.classList.contains('on')));
}
function i18nReloadSoon(){
  if(i18nReloadTimer)return;
  i18nReloadTimer=setTimeout(function tick(){
    /* Same language as the page: nothing to redraw, unless English text was already put on an Arabic or Amharic page */
    if(getAppLang()===i18nPageLang&&!i18nTouched){i18nReloadTimer=null;return}
    if(i18nBusy()){i18nReloadTimer=setTimeout(tick,2000);return}
    location.reload();
  },700);
}
/* The words for English (js/i18n-en.js) or Amharic (js/i18n-am.js). Each file sets APP_TR_DICT
   and APP_TR_TPL. A page holds one language: changing it reloads the page. */
function i18nLoadPack(code){
  if(i18nOn)return;
  if(typeof APP_TR_DICT!=='undefined'&&window.APP_TR_LANG===code){i18nStartEnglish();return}
  if(window._i18nLoading)return;window._i18nLoading=true;
  loadScript([fileUrl('js/i18n-'+code+'.js')],function(){window._i18nLoading=false;keepFile('js/i18n-'+code+'.js');if(getAppLang()===code&&window.APP_TR_LANG===code)i18nStartEnglish()},function(){window._i18nLoading=false});
}
function i18nLoadEnglish(){i18nLoadPack('en')}

/* ---------- Full English (or Amharic) for every screen ----------
   APP_TR_DICT (js/i18n-en.js or js/i18n-am.js) holds the words for each Arabic sentence of the app,
   with numbers written as {n}. When English is on, every Arabic text on the screen is
   looked up and swapped, and new screens are swapped as they appear.
   People's own words (messages, names, previews) are never touched. */
var I18N_USER='.txt,.emo,.sender,.ci-name,.f-name,.room-name,.mr-name,.mc-name,.st-name,.grp-tile-name,.grp-tile-center-name,.nm,.noi18n,'
  +'.sec-rem-title,#secAlarmText,#chat-title,#callPeerName,#fm-name,#fm-real-name,#mp-name,[contenteditable]';
var I18N_SKIP=I18N_USER+',script,style,code,pre,textarea,input';
/* The app's own words that sit where names go («حالتك», the assistant's name, a badge beside a name) carry app-word: those are translated. */
var I18N_APPW='.app-word,.temp-badge';
var I18N_ATTRS=['placeholder','title','aria-label','alt'];
var I18N_SPLIT=/^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u;
/* Arabic vowel marks right after the last letter (نهائياً) belong to the words, not to what follows them. */
var I18N_MARKS=/^[\u064B-\u065F\u0670]+/;
var I18N_NUM=/[0-9٠-٩۰-۹]+(?:[.,:٫][0-9٠-٩۰-۹]+)*/g;
var I18N_HASAR=/[ء-يٱ-ۓ]/;
var I18N_PIECES=/([0-9٠-٩۰-۹]+(?:[.,:٫][0-9٠-٩۰-۹]+)*|[«»"“”()\[\]:•·|\/—–←→\n]+|[←-⯿☀-➿️‍]+|[\uD83C-\uDBFF][\uDC00-\uDFFF](?:[️‍]|[\uD83C-\uDBFF][\uDC00-\uDFFF])*)/;
var I18N_NAMEY=['سماح','جواهر','هلال','ورود','شروق'],i18nCurEl=null;
var i18nDone=window.WeakMap?new WeakMap():null,i18nOn=false,i18nObs=null,i18nQueue=[],i18nTimer=null;

function i18nWestern(s){return String(s).replace(/[٠-٩]/g,function(d){return d.charCodeAt(0)-0x660}).replace(/[۰-۹]/g,function(d){return d.charCodeAt(0)-0x6F0}).replace(/٫/g,'.')}
/* The Arabic marks around the words, as the page's language writes them. Amharic has « » too, and a full stop of its own (end: the marks after the words) */
function i18nPunct(s,end){
  var am=UI_LANG==='am';
  s=String(s).replace(/\u066A/g,'%').replace(/،/g,am?'፣':',').replace(/؟/g,'?').replace(/؛/g,am?'፤':';').replace(/ـ/g,'');
  return am?(end?s.replace(/(^|[^.])\.(?!\.)/g,'$1።'):s):s.replace(/[«»]/g,'"');
}
/* "Chess (Chess)" style: a bracket or a quote opened in the words closes in the words. */
function i18nBal(m){
  var a=m[1],c=m[2],z=m[3];
  function n(x){return c.split(x).length-1}
  function move(p){
    var o=p[0],e=p[1],more=o===e?n(o)%2:n(o)-n(e);
    if(more>0&&z.charAt(0)===e){c+=e;z=z.slice(1);return true}
    if((o===e?more:more<0)&&a.slice(-1)===o){c=o+c;a=a.slice(0,-1);return true}
    return false;
  }
  while(['()','«»','“”','""'].some(move));
  return [m[0],a,c,z];
}
/* One sentence: keep what's around the words (emoji, marks), swap the words. */
function i18nOne(t){
  if(!I18N_HASAR.test(t))return null;
  var m=String(t).match(I18N_SPLIT);if(!m)return null;
  var mk=(m[3].match(I18N_MARKS)||[''])[0];
  m=i18nBal([m[0],m[1],m[2].replace(/\s+/g,' ')+mk,m[3].slice(mk.length)]);
  var core=m[2],nums=core.match(I18N_NUM)||[];
  var key=core.replace(I18N_NUM,'{n}'),en=APP_TR_DICT[key];
  if(en==null)return null;
  /* Theme names that are also people's names: only on a theme or piece label. */
  if(I18N_NAMEY.indexOf(key)>=0&&!(i18nCurEl&&i18nCurEl.closest&&i18nCurEl.closest('.lk-name,.sf-name,[class*="skin"]')))return null;
  var i=0;en=en.replace(/\{n\}/g,function(){return i18nWestern(nums[i++]||'')});
  return i18nPunct(m[1])+en+i18nPunct(m[3],true);
}
/* Sentences made in code with a name or a number inside: APP_TR_TPL ("{n}" a number, "{s}" any words).
   In the English, {1} is the first of them; {1t} means those words are translated too (a game or theme name). */
var i18nTplList=null,I18N_NUMRE='([0-9\u0660-\u0669\u06F0-\u06F9]+(?:[.,:\u066B][0-9\u0660-\u0669\u06F0-\u06F9]+)*)';
function i18nTplInit(){
  if(i18nTplList)return i18nTplList;i18nTplList=[];
  if(typeof APP_TR_TPL==='undefined')return i18nTplList;
  APP_TR_TPL.forEach(function(p){
    var kinds=[],re='^\\s*';
    p[0].split(/(\{[ns]\})/).forEach(function(x){
      if(x==='{n}'){kinds.push('n');re+=I18N_NUMRE}
      else if(x==='{s}'){kinds.push('s');re+='(.+?)'}
      else if(x)re+=x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/ /g,'\\s+');
    });
    try{i18nTplList.push([new RegExp(re+'\\s*$'),p[1],kinds])}catch(e){}
  });
  return i18nTplList;
}
function i18nTpl(t){
  var list=i18nTplInit(),s=String(t),sp=s.match(/^(\s*)[\s\S]*?(\s*)$/);
  for(var i=0;i<list.length;i++){
    var m=s.match(list[i][0]);if(!m)continue;
    var kinds=list[i][2];
    return sp[1]+list[i][1].replace(/\{(\d)(t?)\}/g,function(_,k,tt){
      var v=m[+k]||'';
      if(kinds[k-1]==='n')return i18nWestern(v);
      if(tt){var r=i18nText(v);if(r!=null)return r}
      return v;
    })+sp[2];
  }
  return null;
}
/* Sentences glued together in code: cover every word with known sentences, longest first. */
function i18nJoin(t){
  var m=String(t).match(/^(\s*)([\s\S]*?)(\s*)$/),w=m[2].split(/\s+/);
  if(w.length<2||w.length>40)return null;
  var out=[],i=0;
  while(i<w.length){
    var hit=null;
    for(var j=w.length;j>i;j--){var r=i18nOne(w.slice(i,j).join(' '));if(r!=null){hit=r;i=j;break}}
    if(hit==null)return null;
    out.push(hit);
  }
  return m[1]+out.join(' ')+m[3];
}
/* Any text: the whole first, then piece by piece around numbers, emoji and marks. */
var I18N_ARNUM=/[\u0660-\u0669\u066A\u066B]/,I18N_LEAD=/^([^\p{L}\p{N}«("“]+)([\s\S]+)$/u;
function i18nText(t){
  if(!t||typeof APP_TR_DICT==='undefined')return null;
  if(!I18N_HASAR.test(t))return I18N_ARNUM.test(t)?i18nWestern(i18nPunct(t)):null;
  var whole=i18nOne(t);if(whole==null)whole=i18nTpl(t);
  /* a sentence made in code fits after an emoji too: «⏳ باقي 19 س و59 د» */
  if(whole==null){var ld=String(t).match(I18N_LEAD),lr=ld?i18nTpl(ld[2]):null;if(lr!=null)whole=ld[1]+lr}
  if(whole!=null)return whole;
  /* Lines joined with · or • : each line on its own. */
  var segs=String(t).split(/(\s*[·•|]\s*|\n+)/);
  if(segs.length>1){
    var ch=false;
    for(var k=0;k<segs.length;k+=2){if(!I18N_HASAR.test(segs[k]))continue;var sr=i18nText(segs[k]);if(sr!=null){segs[k]=sr;ch=true}}
    if(ch){var so=segs.join('');return I18N_HASAR.test(so)?so:i18nWestern(i18nPunct(so))}
    return null;
  }
  var parts=String(t).split(I18N_PIECES),changed=false;
  for(var i=0;i<parts.length;i++){
    if(!parts[i]||!I18N_HASAR.test(parts[i]))continue;
    var r=i18nOne(parts[i]);if(r==null)r=i18nTpl(parts[i]);if(r==null)r=i18nJoin(parts[i]);
    if(r!=null){parts[i]=r;changed=true}
  }
  if(!changed)return null;
  var out=parts.join('');
  if(!I18N_HASAR.test(out))out=i18nWestern(i18nPunct(out));
  return out;
}
/* inside a place of people's words, unless the nearer mark says these words are the app's own */
function i18nIn(el,sel){try{var c=el&&el.closest&&el.closest(sel);if(!c)return false;var w=el.closest(I18N_APPW);return !(w&&c.contains(w))}catch(e){return false}}
function i18nSkip(el){return i18nIn(el,I18N_SKIP)}
function i18nUser(el){return i18nIn(el,I18N_USER)}
function i18nHasApp(el){try{return el.matches(I18N_APPW)||!!el.querySelector(I18N_APPW)}catch(e){return false}}
function i18nNode(n){
  if(n.nodeType===3){
    var p=n.parentNode;if(!p||i18nSkip(p))return;
    i18nTextNode(n);
  }else if(n.nodeType===1){
    i18nAttrs(n);
    if(i18nSkip(n)&&!i18nHasApp(n))return;
    var w=document.createTreeWalker(n,5,{acceptNode:function(x){
      if(x.nodeType===1){
        i18nAttrs(x);
        try{if(x.matches(I18N_SKIP)&&!i18nHasApp(x))return 2}catch(e){}
        return 3;
      }
      return (I18N_HASAR.test(x.nodeValue)||I18N_ARNUM.test(x.nodeValue))&&!i18nSkip(x.parentNode)?1:3;
    }});
    var list=[],x;while((x=w.nextNode()))list.push(x);
    list.forEach(i18nTextNode);
  }
}
/* Our own output is never translated a second time, so a name inside it stays as written. */
function i18nTextNode(t){
  var v=t.nodeValue;if(i18nDone&&i18nDone.get(t)===v)return;
  i18nCurEl=t.parentNode;var r=i18nText(v);i18nCurEl=null;
  if(r!=null&&r!==v){if(i18nDone)i18nDone.set(t,r);t.nodeValue=r}
}
function i18nAttrs(el){
  if(!el.getAttribute)return;
  for(var i=0;i<I18N_ATTRS.length;i++){
    var a=I18N_ATTRS[i],v=el.getAttribute(a);
    if(v&&I18N_HASAR.test(v)){
      if(i18nUser(el))continue;
      var d=i18nDone&&i18nDone.get(el);if(d&&d[a]===v)continue;
      var r=i18nText(v);if(r!=null&&r!==v){if(i18nDone){if(!d){d={};i18nDone.set(el,d)}d[a]=r}el.setAttribute(a,r)}
    }
  }
}
function i18nFlush(){
  i18nTimer=null;var q=i18nQueue;i18nQueue=[];
  for(var i=0;i<q.length;i++){if(q[i].isConnected!==false)i18nNode(q[i])}
}
function i18nPush(n){i18nQueue.push(n);if(!i18nTimer)i18nTimer=setTimeout(i18nFlush,0)}
function i18nStartEnglish(){
  if(i18nOn||typeof APP_TR_DICT==='undefined'||!document.body)return;
  i18nOn=true;if(i18nPageLang!==window.APP_TR_LANG)i18nTouched=true;
  var tt=i18nText(document.title);if(tt)document.title=tt;
  i18nNode(document.body);
  if(!window.MutationObserver)return;
  i18nObs=new MutationObserver(function(muts){
    for(var i=0;i<muts.length;i++){
      var m=muts[i];
      if(m.type==='childList'){for(var j=0;j<m.addedNodes.length;j++)i18nPush(m.addedNodes[j])}
      else if(m.type==='characterData')i18nPush(m.target);
      else if(m.type==='attributes')i18nPush(m.target);
    }
  });
  i18nObs.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:I18N_ATTRS});
}
