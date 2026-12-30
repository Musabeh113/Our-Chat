/* =========================================================
   Search inside a chat
   The chat folds: what is not looked for is out of sight, and what is found stays the same message in its own place, so a photo opens,
   a voice note plays and a link works from there. A tap on one opens the chat again around it.
   It is done on this phone. What two people write to each other is locked, and the server cannot read it.
   ========================================================= */
window.Find=window.Find||(function(){     // it may have been asked for twice
  var chat=null,bar,fld;              // the chat that is searched, and the bar that takes the place of the message box
  var kind='',words=[];               // what is looked for: photos, voice notes..., and words
  var folded=false,there=false;       // there: one of them was tapped, and the chat is open around it
  var was=null,foldAt=0;              // where the reader was before, and where among what was found
  var cur='';                         // the one that the arrows are at
  var known={},looksT=null,quiet;     // known: message -> [its row, its words, its plain words]
  var KINDS=[['image','image','صور'],['voice','mic','صوت'],['link','link','روابط'],['file','file','ملفات'],['location','pin','أماكن']];
  var LINK=/https?:\/\/|www\.|[a-z0-9-]\.(github\.io|com|net|org|io|app|me|co|ae)\b/i;
  var TALK={text:1,story_reply:1,auto:1};
  var PAGES=4;                        // how many pages of older messages are fetched without being asked

  /* ---------- words ----------
     The same word is written in many ways: with its marks or without them, أ or ا, ة or ه, ٣ or 3, 050 123 or 050-123. at[i] is where the letter i
     of the plain words stands in the real ones. */
  var SAME={'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ى':'ي','ة':'ه','ؤ':'و','ئ':'ي'},ETHI=[[0x1210,0x1200],[0x1280,0x1200],[0x1220,0x1230],[0x12d0,0x12a0],[0x1340,0x1338]];
  function plain(t){
    var s='',at=[],i,k,c;
    for(i=0;i<t.length;i++){
      c=t[i];k=t.charCodeAt(i);
      if(k>=0x64b&&k<=0x65f||k===0x670||k===0x640||k>=0x200b&&k<=0x200f||k>=0x202a&&k<=0x202e||k>=0x2066&&k<=0x2069)continue;
      if((c===' '||c==='-'||k===0xa0)&&s&&/\d/.test(s[s.length-1])&&/^[\s-]*[\d٠-٩۰-۹]/.test(t.slice(i,i+4)))continue;     // inside a phone number
      if(k>=0x660&&k<=0x669)c=String(k-0x660);
      else if(k>=0x6f0&&k<=0x6f9)c=String(k-0x6f0);
      else if(k>=0x1200&&k<0x1380)ETHI.forEach(function(e){if(k>=e[0]&&k<e[0]+7)c=String.fromCharCode(k-e[0]+e[1])});     // Amharic letters that sound the same
      else c=SAME[c]||c.toLowerCase();
      for(k=0;k<c.length;k++){s+=c[k];at.push(i)}
    }
    return {s:s,at:at};
  }
  function wordsOf(x){
    var t=x.msg_type||'text',l;
    if(x._e2eFail||x._mkFail||x.view_once||t==='call'||t==='timer'||t==='clear')return '';
    if(TALK[t]||t==='evrem'||t==='file'&&x.text)return String(x.text||'');
    if(t==='poll'&&pollOf(x))return [x.poll.q].concat(x.poll.o).join('\n');
    if(t==='checklist')return (l=parseChecklist(x.text))?[l.t].concat(l.items).join('\n'):'';
    l=appWords(replySnipOf(x));          // «صورة», «رسالة صوتية»
    return (t==='image'||t==='video')&&!isStickerText(x.text)?String(x.text||'')+'\n'+l:l;
  }
  function info(x){
    var k=known[x.id],w;
    if(k&&k[0]===x&&k[1]===x.text)return k;
    w=wordsOf(x);return known[x.id]=[x,x.text,plain(w).s,w&&kindOf(x)];
  }
  function kindOf(x){
    var t=x.msg_type||'text';
    if(t==='image')return isStickerText(x.text)?'':t;
    return t==='video'?'image':t==='voice'||t==='file'||t==='location'?t:TALK[t]&&LINK.test(x.text||'')?'link':'';
  }
  function fits(x,l){var k=info(x);return !!k[2]&&(!kind||k[3]===kind)&&l.every(function(w){return k[2].indexOf(w)>=0})}

  /* ---------- what is found ---------- */
  function looksFor(){return !!(kind||words.length)}
  function count(n){return n===1?'رسالة واحدة':n===2?'رسالتان':n%100>2&&n%100<11?arDigits(n)+' رسائل':arDigits(n)+' رسالة'}
  function rows(){return Object.keys(msgRows).map(function(id){return msgRows[id]})}
  function mark(){
    if(!chat)return;
    var box=$('msgs'),lines=shapeHas('lines'),l=words,n=0,day=null;
    if(looksFor()&&above.length)drawAbove(above.length);
    if(l.length&&!rows().some(function(x){return fits(x,l)})){     // «العنوان» was not said, but «عنوان البيت» may have been
      var bare=l.map(function(w){return w.length>4?w.replace(/^ال/,''):w});
      if(rows().some(function(x){return fits(x,bare)}))l=bare;
    }
    Array.prototype.forEach.call(box.children,function(el){
      var x=msgRows[el.dataset.id],b,who;
      if(el.classList.contains('day-sep')){day=el;el.classList.remove('hit');return}
      if(!x)return;
      var yes=looksFor()&&fits(x,l);
      el.classList.toggle('hit',yes);
      if(!yes)return;
      n++;if(day){day.classList.add('hit');day=null}
      // The name stood over a message before it, and that one may be folded away.
      if(el.classList.contains('cont')&&(b=el.querySelector('.bub'))&&(who=x.from_user!==me.user?activeIsGroup||lines?shownName(x.from_user):'':lines?appWords('أنت'):'')){
        b.dataset.who=who;b.style.setProperty('--who',lines?'inherit':senderColor(x.from_user));
      }
    });
    var l2=hits(),i=at(l2);
    $('findN').textContent=n?(i>=0?arDigits(i+1)+'/':'')+arDigits(n):'';$('findSay').textContent=looksFor()?n?count(n):'لا نتائج':'';
    $('findUp').hidden=$('findDown').hidden=!n;$('findUp').disabled=i===0;$('findDown').disabled=i<0||i===n-1;
    $('findNone').classList.toggle('hidden',!looksFor()||!!n||there);
    draw();paint(l);
  }
  // The words that are looked for take a colour, and the messages themselves are not touched.
  function paint(l){
    if(!window.CSS||!CSS.highlights||!window.Highlight)return;
    var h=new Highlight();
    if(l&&l.length)$('msgs').querySelectorAll('.hit .bub').forEach(function(b){
      var w=document.createTreeWalker(b,4),t;
      while((t=w.nextNode())){
        if(t.parentElement.closest('.meta,.meta-sp,.sender,.reply-quote,.vplayer,.spl:not(.open)'))continue;
        var p=plain(t.data);
        l.forEach(function(q){
          for(var i=p.s.indexOf(q);i>=0;i=p.s.indexOf(q,i+q.length)){
            var r=document.createRange(),e=p.at[i+q.length-1]+1;
            while(/[\u064b-\u065f\u0670]/.test(t.data[e]||''))e++;
            r.setStart(t,p.at[i]);r.setEnd(t,e);h.add(r);
          }
        });
      }
    });
    if(h.size)CSS.highlights.set('find',h);else CSS.highlights.delete('find');
  }
  // Photos, voice notes... : only what this chat has, and how many. After a tap on a message: the way back to what was found.
  function draw(){
    var box=$('findKinds'),h='',n={};
    if(there)h='<button type="button" class="m-btn tonal sm full" data-back="1">'+ic('back','svg-ic-sm')+'<span>عد إلى النتائج</span></button>';
    else{
      rows().forEach(function(x){var k=info(x)[3];if(k)n[k]=(n[k]||0)+1});
      KINDS.forEach(function(k){
        if(n[k[0]]||kind===k[0])h+='<button type="button" class="chip" data-kind="'+k[0]+'" aria-pressed="'+(kind===k[0])+'">'+ic(k[1],'svg-ic-xs')+'<span>'+k[2]+'</span>'+(hasOlderMsgs?'':'<span>'+arDigits(n[k[0]]||0)+'</span>')+'</button>';
      });
    }
    if(box._is!==h){var x=box.scrollLeft;box.innerHTML=box._is=h;box.scrollLeft=x}
    box.classList.toggle('hidden',!h);
  }

  /* ---------- folding, and opening again ---------- */
  function fold(){setFold(true)}
  function unfold(){setFold(false)}
  function setFold(on){
    if(folded===on)return;
    folded=on;$('msgs').classList.toggle('folded',on);$('msgsScroll').classList.toggle('folded',on);
    $('msgs').setAttribute('aria-live',on?'off':'polite');     // what comes back into sight is not news
  }
  function place(){return {end:fromEnd()<4,seen:inView($('msgsScroll'))}}
  function back(p){
    var el=p&&!p.end&&p.seen&&msgEl(p.seen.id),sc=$('msgsScroll');
    if(!p)return;
    if(el)scrollSelf(sc.scrollTop+el.getBoundingClientRect().top-sc.getBoundingClientRect().top-p.seen.y);else scrollToBottom(false);
  }
  function look(){
    if(!chat)return;
    clearTimeout(looksT);
    words=plain(fld.value).s.split(/\s+/).filter(function(w){return w&&w!=='ال'});     // the beginning of almost every word
    if(words.join('').length<2)words=[];
    var came=there;cur='';if(there){there=false;dropLayer('find:at')}
    if(looksFor()){if(!folded&&!came)was=place();fold();mark();scrollSelf($('msgsScroll').scrollHeight)}
    else if(folded){mark();unfold();back(was)}
    else mark();
  }
  // The chat opens around one of them, and it stays under the finger.
  function around(el){
    var sc=$('msgsScroll'),y=el.getBoundingClientRect().top;
    foldAt=sc.scrollTop;fld.blur();unfold();there=true;pushLayer('find:at');mark();
    scrollSelf(sc.scrollTop+el.getBoundingClientRect().top-y);
  }
  function go(id){
    var el=msgEl(id);$('ctxMenu').classList.add('hidden');
    if(el&&folded){cur=String(id);around(el);jumpToMsg(id)}
  }
  /* The arrows: from one that was found to the one before it (older, up) or after it (newer, down). The first press starts at the newest */
  function hits(){return Array.prototype.filter.call($('msgs').children,function(el){return el.classList.contains('hit')&&!!msgRows[el.dataset.id]})}
  function at(l){if(!cur)return -1;for(var i=0;i<l.length;i++)if(l[i].dataset.id===cur)return i;return -1}
  function step(d){
    var l=hits(),i=at(l);if(!l.length)return;
    i=i<0?l.length-1:Math.max(0,Math.min(l.length-1,i+d));
    var id=l[i].dataset.id;
    if(folded)go(id);else{cur=id;jumpToMsg(id);mark()}
  }
  function results(){there=false;fold();mark();scrollSelf(foldAt)}
  // What this phone does not have is on the server.
  async function older(n){
    var c=chat;
    while(n--&&chat===c&&hasOlderMsgs&&!isOffline()){
      var t=oldestLoadedTs;
      while(above.length&&chat===c)await new Promise(function(ok){setTimeout(ok,50)});     // those of the page before are still being drawn
      if(chat!==c||oldestLoadedTs!==t)return;
      await loadOlderMsgs(null);
      if(oldestLoadedTs===t)return;
    }
  }

  /* ---------- the bar ---------- */
  var seen=new MutationObserver(function(){clearTimeout(quiet);quiet=setTimeout(function(){if(!chat)return;var e=fromEnd()<4;mark();if(folded&&e)scrollSelf($('msgsScroll').scrollHeight)},30)});
  var low=0,room=window.ResizeObserver&&new ResizeObserver(function(){     // the keyboard came or went: what was found last stays in sight
    var sc=$('msgsScroll'),h=sc.clientHeight;if(folded&&h!==low)scrollSelf(sc.scrollTop+low-h);low=h;
  });
  function build(){
    if(bar)return;
    $('activeChatBox').insertAdjacentHTML('beforeend','<div id="findBar" class="find-bar hidden" role="search"><div id="findKinds" class="find-kinds" role="group" aria-label="ما نوع الرسالة؟"></div>'
      +'<div class="find-row"><button type="button" class="m-icon-btn plain" id="findX" aria-label="إغلاق البحث">'+ic('close')+'</button>'
      +'<div class="sb-search">'+ic('search','svg-ic-sm')+'<input id="i-find" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" placeholder="ابحث في هذه المحادثة" aria-label="ابحث في هذه المحادثة"><span id="findN" class="find-n" aria-hidden="true"></span></div>'
      +'<button type="button" class="m-icon-btn plain find-up" id="findUp" aria-label="النتيجة السابقة" hidden>'+ic('arrowDown')+'</button>'
      +'<button type="button" class="m-icon-btn plain" id="findDown" aria-label="النتيجة التالية" hidden>'+ic('arrowDown')+'</button></div>'
      +'<span id="findSay" class="sr-only" role="status"></span></div>');
    $('msgsScroll').insertAdjacentHTML('beforeend','<p id="findNone" class="find-none hidden">لا توجد رسالة بهذا الكلام.</p>');
    bar=$('findBar');fld=$('i-find');
    $('findX').onclick=function(){close()};
    $('findUp').onclick=function(){step(-1)};$('findDown').onclick=function(){step(1)};
    fld.addEventListener('input',function(){clearTimeout(looksT);looksT=setTimeout(look,fld.value?120:0)});
    fld.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();look();if(isTouch())fld.blur()}});
    $('findKinds').addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;
      if(b.dataset.back){dropLayer('find:at');results();return}
      kind=kind===b.dataset.kind?'':b.dataset.kind;if(isTouch())fld.blur();look();
    });
    $('msgs').addEventListener('click',function(e){
      var w=folded&&!e.defaultPrevented&&e.target.closest('[data-id]');if(!w)return;
      if(e.target.closest('.reply-quote')){around(w);return}     // it goes to the message that was answered
      if(e.target.closest('a,button,video,input,label,[role=button],.vplayer')||String(window.getSelection&&getSelection()||''))return;
      e.stopPropagation();go(w.dataset.id);
    },true);
  }
  function open(){
    if(!activeChat||!me)return;
    if(chat){fld.focus();return}
    build();
    chat=activeChat;kind='';words=[];there=false;known={};cur='';fld.value='';was=place();
    hideEmoji();closeAttachMenu();
    $('activeChatBox').classList.add('finding');bar.classList.remove('hidden');
    pushLayer('find');mark();drawTop(true);back(was);
    low=$('msgsScroll').clientHeight;if(room)room.observe($('msgsScroll'));
    seen.observe($('msgs'),{childList:true});
    try{fld.focus({preventScroll:true})}catch(e){fld.focus()}
    older(PAGES);
  }
  // here: the message that is being answered or changed. It stays in sight.
  function close(here){
    if(!chat)return;
    var el=here&&msgEl(here),sc=$('msgsScroll');
    chat=null;clearTimeout(looksT);clearTimeout(quiet);seen.disconnect();if(room)room.disconnect();
    if(document.activeElement===fld)fld.blur();
    if(!folded)was=place();
    unfold();paint();known={};
    $('activeChatBox').classList.remove('finding');bar.classList.add('hidden');$('findNone').classList.add('hidden');
    dropLayer('find:at');dropLayer('find');
    if(el)scrollSelf(sc.scrollTop+el.getBoundingClientRect().top-sc.getBoundingClientRect().top-(sc.clientHeight-el.offsetHeight)/2);
    else if(shownChat===activeChat)back(was);
    updateJumpBtn();
  }
  return {
    open:open,close:close,go:go,
    on:function(){return !!chat},folded:function(){return folded},
    onBack:function(l){if(l==='find:at')results();else close()}
  };
})();
