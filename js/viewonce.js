/* ---------- View-once messages («العرض مرة واحدة») ----------
   A message the receiver can open ONE time; after opening it is consumed on the
   server for BOTH sides (text cleared, row kept as a "opened once" placeholder).
   While it waits, it shows no content, has no menu (so it can't be copied,
   forwarded or reply-quoted), and its text isn't selectable. When opened it is
   shown only while the finger is held down, with the viewer's name watermarked
   over it, and it hides the moment the app loses focus.

   What a browser app CANNOT do (told to the user plainly): it cannot block a
   screenshot or a screen recording. Only a native Android build could, and iOS
   cannot at all. So the above are deterrents that raise the bar, not a guarantee.

   v1 covers 1:1 TEXT messages. (A group view-once would be consumed by the first
   opener for everyone, which isn't sensible; media view-once can follow later.) */

var voArmed = false;

/* Toggle "next message is view-once" from the «ملفاتي» menu. 1:1 chats only. */
function toggleViewOnce(){
  if(typeof closeAttachMenu === 'function') closeAttachMenu();
  if(activeIsGroup){ toast('العرض مرة واحدة متاح في المحادثات الفردية فقط',''); return; }
  voArmed = !voArmed;
  voSyncIndicator();
  toast(voArmed ? 'الرسالة التالية ستُعرض مرة واحدة فقط 👁' : 'أُلغي العرض مرة واحدة','ok');
}

/* Should the message now being sent be view-once? Reads and clears the arm flag. */
function voTakeArmed(chatId){
  if(!voArmed) return false;
  voArmed = false;
  voSyncIndicator();
  // Only for a 1:1 text chat (never groups).
  if(activeIsGroup) return false;
  return true;
}

function voSyncIndicator(){
  var b = $('voBadge');
  if(b) b.classList.toggle('hidden', !voArmed);
}

function voClearArmed(){ voArmed = false; voSyncIndicator(); }

/* The bubble for a view-once message (replaces the normal render for it). */
function voMsgHTML(x, sender, meta, mine, eid){
  var body;
  if(x.vo_seen){
    body = sender + '<span class="vo-note vo-gone">👁 <span>فُتحت مرة واحدة</span></span><span class="meta-sp"></span>' + meta;
  }else if(mine){
    body = sender + '<span class="vo-note vo-wait">👁 <span>رسالة تُعرض مرة واحدة · بانتظار فتحها</span></span><span class="meta-sp"></span>' + meta;
  }else{
    body = sender + '<button type="button" class="vo-open" data-id="' + eid + '" onclick="openViewOnce(this)">👁 <span>اضغط لعرضها مرة واحدة</span></button><span class="meta-sp"></span>' + meta;
  }
  return '<div class="mwrap ' + (mine ? 'me' : 'them') + ' vo-wrap" data-id="' + eid + '" data-type="vo"><div class="bub vo-bub">' + body + '</div></div>';
}

var _voText = '';
var _voMedia = null; // {type:'image'|'video', url:'blob:...'}
/* Open the one-time viewer: get the content (decrypt media FIRST, before it's
   consumed), consume on the server, then reveal only on hold. */
async function openViewOnce(btn){
  var id = btn && btn.getAttribute('data-id');
  var row = id && msgRows[id];
  if(!row) return;
  if(row.vo_seen){ toast('فُتحت هذه الرسالة من قبل',''); return; }
  var t = row.msg_type || 'text';
  _voText = ''; _voMedia = null;
  if(t === 'image' || t === 'video'){
    var url = '';
    try{
      if(row._mk){ url = (typeof E2E !== 'undefined' && E2E.mediaCached && E2E.mediaCached(row)) || (E2E.mediaUrl ? await E2E.mediaUrl(row) : ''); }
      else { var a = row.attachment_url; url = (a && a !== '#') ? a : ''; }
    }catch(e){ url = ''; }
    if(!url){ toast('تعذّر فتح الوسائط','err'); return; }
    _voMedia = { type: t, url: url };
  }else{
    var text = String(row.text || '');
    if(row._e2eFail || !text){ toast('تعذّر فتح الرسالة','err'); return; }
    _voText = text;
  }
  // Consume on the server for BOTH sides. Only reveal once the server confirms
  // it (returns true); otherwise the message is NOT one-time (it would re-appear
  // on reload / realtime), so we refuse to show it rather than leak it.
  var consumed = false;
  try{
    if(typeof db !== 'undefined' && db && db.rpc){
      var res = await db.rpc('msg_vo_consume', { p_id: Number(id) });
      consumed = !!(res && !res.error && res.data === true);
    }
  }catch(e){ consumed = false; }
  if(!consumed){ toast('تعذّر فتح الرسالة الآن، حاول مرة أخرى','err'); return; }
  // Server confirmed the one-time consume: lock it on THIS device right away too,
  // so it can never be reopened even if the realtime echo is delayed or dropped.
  row.vo_seen = true; row.text = null; row.attachment_url = null; row._e2eFail = false; row._mk = null;
  try{
    var el = (typeof msgEl === 'function') && msgEl(id);
    if(el && typeof msgHTML === 'function') el.outerHTML = msgHTML(row, el.classList.contains('cont'), false);
  }catch(e){}
  if(typeof renderChatSidebarSoon === 'function') renderChatSidebarSoon();
  voShowViewer();
}

function voShowViewer(){
  var v = $('voViewer'); if(!v) return;
  var c = $('voContent');
  if(c){
    if(_voMedia && _voMedia.type === 'image'){
      c.innerHTML = '';
      var im = new Image();
      im.className = 'vo-media';
      im.alt = '';
      im.draggable = false;
      im.src = _voMedia.url;
      c.appendChild(im);
    }else if(_voMedia && _voMedia.type === 'video'){
      c.innerHTML = '';
      var vid = document.createElement('video');
      vid.className = 'vo-media';
      vid.src = _voMedia.url;
      vid.setAttribute('playsinline',''); vid.setAttribute('webkit-playsinline','');
      vid.controls = false; vid.loop = true;
      c.appendChild(vid);
    }else{
      c.textContent = _voText;
    }
  }
  var wm = $('voWm');
  if(wm){
    var who = (me && (me.name || me.user)) ? (me.name || me.user) : '';
    var cell = '<span>' + esc(who) + '</span>';
    wm.innerHTML = new Array(40).join(cell + ' ');
  }
  v.classList.remove('hidden');
  v.setAttribute('aria-hidden','false');
  voReveal(false);
}

function voReveal(on){
  var v = $('voViewer'); if(!v) return;
  v.classList.toggle('vo-revealed', !!on);
  var c = $('voContent'), vid = c && c.querySelector('video');
  if(vid){ if(on){ try{ vid.play(); }catch(e){} } else { try{ vid.pause(); }catch(e){} } }
}

function voClose(){
  var v = $('voViewer'); if(!v) return;
  v.classList.add('hidden');
  v.classList.remove('vo-revealed');
  v.setAttribute('aria-hidden','true');
  _voText = '';
  var c = $('voContent'); if(c) c.textContent = '';
}

/* Wire the hold-to-reveal and hide-on-blur once. */
function voInit(){
  var stage = $('voStage'), v = $('voViewer');
  if(!stage || !v || stage._voWired) return;
  stage._voWired = true;
  var down = function(e){ if(e && e.preventDefault) e.preventDefault(); voReveal(true); };
  var up = function(){ voReveal(false); };
  stage.addEventListener('pointerdown', down);
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointerleave', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('contextmenu', function(e){ e.preventDefault(); });
  // Hide the moment the app is backgrounded or loses focus (deters screen capture tools).
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState !== 'visible') voReveal(false); });
  window.addEventListener('blur', function(){ voReveal(false); });
}
if(document.readyState !== 'loading') voInit();
else document.addEventListener('DOMContentLoaded', voInit);
