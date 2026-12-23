/* =========================================================
   Our chat — Dedicated Private Secretary Module (secretary.js)
   - Chat: "المساعد" (uses saved_<user> so previous saved messages stay; the
     internal sender id stays "السكرتير الخاص" so old messages and E2EE keep working)
   - "+" button in composer:
     1) احفظ رسائلك -> pre-fills "احفظ لي هذه الرسالة: " and confirms saving
     2) المُذكّر -> date/time/daily reminder + "تمام" reply + alarm beep ("طيط طيط")
     3) عرض التذكيرات -> view/delete reminders & test alarm sound
   ========================================================= */
(function(){
  var SEC_AVATAR = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">'
    + '<rect width="120" height="120" rx="34" fill="#1a5fd0"/>'
    + '<rect x="30" y="24" width="60" height="72" rx="12" fill="#ffffff"/>'
    + '<rect x="42" y="42" width="36" height="7" rx="3.5" fill="#1a5fd0"/>'
    + '<rect x="42" y="57" width="36" height="7" rx="3.5" fill="#1a5fd0"/>'
    + '<rect x="42" y="72" width="24" height="7" rx="3.5" fill="#d99a1e"/>'
    + '</svg>'
  );

  var css = [
    '.sec-plus-menu{position:fixed;bottom:84px;background:var(--surface);border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow-2);z-index:260;min-width:220px;padding:6px;animation:popIn .14s ease-out}',
    '.sec-menu-btn{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:var(--ink);padding:12px 14px;border-radius:12px;font-size:calc(15px*var(--fs));font-weight:600;text-align:var(--start);cursor:pointer}',
    '.sec-menu-btn:hover{background:var(--surface-2)}',
    '.sec-rem-card{border:1px solid var(--line);border-radius:16px;padding:12px 14px;background:var(--surface-2);display:flex;align-items:center;justify-content:space-between;gap:10px}',
    '.sec-rem-info{flex:1;min-width:0}',
    '.sec-rem-title{font-weight:700;font-size:calc(15px*var(--fs))}',
    '.sec-rem-meta{font-size:calc(12.5px*var(--fs));color:var(--sub);margin-top:2px}',
    '.sec-alarm-pulse{animation:secAlarmPulse 1s ease-in-out infinite}',
    '@keyframes secAlarmPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}'
  ].join('\n');

  var styleEl = document.createElement('style');
  styleEl.id = 'ourChatSecretaryStyle';
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  var uiHtml = ''
    + '<div id="secPlusMenu" class="sec-plus-menu hidden" role="menu">'
    + '  <button type="button" class="sec-menu-btn" onclick="secStartSaveMessage()"><span>📝</span><span>احفظ رسائلك</span></button>'
    + '  <button type="button" class="sec-menu-btn" onclick="secOpenReminderModal()"><span>⏰</span><span>إضافة مُذكّر</span></button>'
    + '  <button type="button" class="sec-menu-btn" onclick="secOpenRemindersList()"><span>📋</span><span>عرض التذكيرات المحفوظة</span></button>'
    + '</div>'

    + '<div id="secReminderModal" class="modal-backdrop top" onclick="if(event.target===this)hideModal(\'secReminderModal\')">'
    + '  <div class="modal-card" role="dialog" aria-modal="true" aria-label="المُذكّر">'
    + '    <div class="modal-hdr"><h3>⏰ المُذكّر</h3><button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'secReminderModal\')" aria-label="إغلاق"><i data-ic="close"></i></button></div>'
    + '    <form onsubmit="event.preventDefault();secSubmitReminderForm()">'
    + '      <label for="secRemNote">ما الذي تريدني أن أذكّرك به؟</label>'
    + '      <input id="secRemNote" maxlength="160" placeholder="مثال: لدي امتحان" required>'
    + '      <label for="secRemDate">التاريخ</label>'
    + '      <input id="secRemDate" type="date" dir="ltr" required>'
    + '      <label for="secRemTime">الساعة (الوقت)</label>'
    + '      <input id="secRemTime" type="time" dir="ltr" required>'
    + '      <label class="chk-row"><input type="checkbox" id="secRemDaily"><span>تذكير يومي في نفس الوقت حتى هذا التاريخ</span></label>'
    + '      <div class="msg" id="secRemErr"></div>'
    + '      <button type="submit" class="m-btn lg full"><i data-ic="check"></i><span>حفظ التذكير</span></button>'
    + '    </form>'
    + '  </div>'
    + '</div>'

    + '<div id="secRemindersListModal" class="modal-backdrop top" onclick="if(event.target===this)hideModal(\'secRemindersListModal\')">'
    + '  <div class="modal-card" role="dialog" aria-modal="true" aria-label="التذكيرات المحفوظة">'
    + '    <div class="modal-hdr"><h3>التذكيرات المحفوظة</h3><button type="button" class="m-icon-btn x-btn" onclick="hideModal(\'secRemindersListModal\')" aria-label="إغلاق"><i data-ic="close"></i></button></div>'
    + '    <div id="secRemindersBox" style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px"></div>'
    + '    <div class="btn-pair">'
    + '      <button type="button" class="m-btn tonal sm" onclick="secOpenReminderModal()">+ تذكير جديد</button>'
    + '      <button type="button" class="m-btn ghost sm" onclick="secTestAlarmBeep()">🔔 تجربة المنبه</button>'
    + '    </div>'
    + '  </div>'
    + '</div>'

    + '<div id="secAlarmPopup" class="modal-backdrop top">'
    + '  <div class="modal-card center-txt" role="alertdialog" aria-modal="true" aria-label="تنبيه المُذكّر">'
    + '    <div class="modal-ic danger sec-alarm-pulse"><i data-ic="bell"></i></div>'
    + '    <h2 style="margin:6px 0;font-size:calc(21px*var(--fs))">⏰ حان وقت التذكير!</h2>'
    + '    <p id="secAlarmText" style="font-size:calc(18px*var(--fs));font-weight:700;margin:8px 0;color:var(--ink)"></p>'
    + '    <div id="secAlarmMeta" class="field-hint" style="margin-bottom:16px"></div>'
    + '    <button type="button" class="m-btn danger lg full" onclick="secStopAlarm()">إيقاف المنبه</button>'
    + '  </div>'
    + '</div>';

  var wrap = document.createElement('div');
  wrap.id = 'ourChatSecretaryWrap';
  wrap.innerHTML = uiHtml;
  document.body.appendChild(wrap);
  if (typeof hydrateIcons === 'function') hydrateIcons(wrap);

  function ensurePlusButtonInComposer(){
    var bar = $('chatbar');
    if(!bar) return;
    if(!$('secPlusBtn')){
      var emojiBtn = $('emojiBtn');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'secPlusBtn';
      btn.className = 'chat-act-col hidden';
      btn.setAttribute('aria-label', 'خيارات المساعد');
      btn.onclick = function(e){ secTogglePlusMenu(e); };
      btn.innerHTML = '<span class="m-icon-btn">' + (typeof ic === 'function' ? ic('plus') : '+') + '</span><span class="act-lbl">خيارات</span>';
      if(emojiBtn && emojiBtn.nextSibling){
        bar.insertBefore(btn, emojiBtn.nextSibling);
      }else{
        bar.insertBefore(btn, $('i-msg'));
      }
    }
  }

  function updateSecPlusVisibility(){
    ensurePlusButtonInComposer();
    var btn = $('secPlusBtn');
    if(!btn) return;
    var show = !!(typeof activeChat !== 'undefined' && isSavedChat(activeChat));
    btn.classList.toggle('hidden', !show);
    if(!show) secHidePlusMenu();
  }

  function secHidePlusMenu(){
    var m = $('secPlusMenu');
    if(m) m.classList.add('hidden');
  }

  window.secTogglePlusMenu = function(e){
    if(e) e.stopPropagation();
    if(typeof hideEmoji === 'function') hideEmoji();
    var m = $('secPlusMenu');
    if(!m) return;
    if(m.classList.contains('hidden')){
      var b = $('secPlusBtn') ? $('secPlusBtn').getBoundingClientRect() : $('chatbar').getBoundingClientRect();
      m.style.bottom = Math.max(12, window.innerHeight - b.top + 8) + 'px';
      var leftPos = Math.max(10, Math.min(b.left, window.innerWidth - 235));
      m.style.left = leftPos + 'px';
      m.classList.remove('hidden');
    }else{
      m.classList.add('hidden');
    }
  };

  document.addEventListener('click', function(e){
    if(!e.target.closest('#secPlusMenu') && !e.target.closest('#secPlusBtn')) secHidePlusMenu();
  });

  window.openSecretaryChat = async function(){
    if(isGuestMode || !me) return;
    var sid = savedMessagesChatId();
    if(activeChat === sid && !$('activeChatBox').classList.contains('hidden')){
      switchTab('chats');
      updateSecPlusVisibility();
      return;
    }
    await cleanupLeftCallRoomIfAny();
    leaveCurrentChatState();
    activeChat = sid;
    activeIsGroup = false;
    activeGrpId = null;
    activeFCode = null;
    resetChatHeaderToNormal();
    showChatPane();
    $('tempBannerBar').classList.add('hidden');
    $('chatFirstHintBar').classList.add('hidden');
    var av = $('chat-av');
    av.onerror = null;
    av.classList.remove('hidden');
    av.classList.add('sq');
    av.src = SEC_AVATAR;
    $('chat-title').classList.remove('hidden');
    $('chat-title').textContent = 'المساعد';
    $('chat-title').classList.add('app-word');
    $('grpAddBtn').classList.add('hidden');
    $('grpLinkBtn').classList.add('hidden');
    $('callAudioBtn').classList.add('hidden');
    $('callVideoBtn').classList.add('hidden');
    $('chat-status').textContent = '';
    $('chat-status').className = 'status-pill';
    updateSecPlusVisibility();
    renderChatSidebar();
    restoreDraft();
    loadMsgs();
    listenMsgs();
    if(typeof renderMuteUi === 'function') renderMuteUi();
    if(typeof renderE2EChatUi === 'function'){ renderE2EChatUi(); E2E.recheck(); }
    focusComposerIfDesktop();
  };

  window.openSavedMessages = window.openSecretaryChat;

  var secSaveMode = false;
  function setSecSaveMode(on){
    secSaveMode = !!on;
    var ta = $('i-msg');
    if(ta){
      ta.placeholder = secSaveMode ? '📝 وضع الحفظ: اكتب رسالتك واضغط إرسال…' : 'اكتب رسالتك…';
    }
  }
  window.secStartSaveMessage = function(){
    secHidePlusMenu();
    setSecSaveMode(true);
    var ta = $('i-msg');
    if(!ta) return;
    ta.value = String(ta.value || '').replace(/^احفظ لي هذه الرسالة\s*:?\s*/, '');
    autoGrowComposer();
    updateMainAct();
    ta.focus();
    toast(secLoc('اكتب رسالتك فقط واضغط إرسال ليتم حفظها بدون أي نص إضافي ✓'), 'ok');
  };

  /* ---------- Secretary replies into the chat ---------- */
  function secLoc(s){try{if(typeof i18nText==='function'){var r=i18nText(s);if(r!=null&&r!=='')return r;}}catch(e){}return s;}
  async function sendSecretaryReply(chatId, replyText){
    if(!chatId || !replyText) return;
    replyText = secLoc(replyText);
    try{
      // Locked like any saved message. If this phone can't lock it (no key yet), nothing goes
      // to the server; the reply only shows here.
      var sealed = (typeof E2E !== 'undefined') ? await E2E.seal(chatId, 'السكرتير الخاص', 'text', replyText) : replyText;
      var ins = await db.from('messages').insert({
        chat_id: chatId,
        from_user: 'السكرتير الخاص',
        text: sealed,
        delivered: true,
        msg_type: 'text'
      }).select().single();
      if(ins && ins.data){
        if(typeof E2E !== 'undefined') E2E.adopt(ins.data, replyText);
        if(activeChat === chatId && !msgEl(ins.data.id)) appendMsg(ins.data, true);
        setChatMeta(chatId, ins.data);
        renderChatSidebarSoon();
        return;
      }
    }catch(e){}
    if(activeChat === chatId){
      appendMsg({
        id: 'sec_' + Date.now(),
        chat_id: chatId,
        from_user: 'السكرتير الخاص',
        text: replyText,
        delivered: true,
        msg_type: 'text',
        created_at: new Date().toISOString()
      }, true);
    }
  }

  /* ---------- Reminders storage ---------- */
  function remKey(){ return 'sec_reminders_' + (me ? me.user : 'guest'); }
  function loadReminders(){
    try{
      var arr = JSON.parse(lsGet(remKey()) || '[]');
      return Array.isArray(arr) ? arr : [];
    }catch(e){ return []; }
  }
  function saveReminders(arr){
    lsSet(remKey(), JSON.stringify(arr || []));
  }
  function fmtDateAr(dateStr){
    var p = String(dateStr || '').split('-');
    if(p.length === 3) return p[2] + '/' + p[1] + '/' + p[0];
    return dateStr || '';
  }

  window.secOpenReminderModal = function(){
    secHidePlusMenu();
    hideModal('secRemindersListModal');
    var now = new Date(Date.now() + 60000);
    var yyyy = now.getFullYear();
    var mm = String(now.getMonth() + 1).padStart(2, '0');
    var dd = String(now.getDate()).padStart(2, '0');
    var hh = String(now.getHours()).padStart(2, '0');
    var mi = String(now.getMinutes()).padStart(2, '0');
    $('secRemNote').value = '';
    $('secRemDate').value = yyyy + '-' + mm + '-' + dd;
    $('secRemTime').value = hh + ':' + mi;
    $('secRemDaily').checked = false;
    $('secRemErr').textContent = '';
    showModal('secReminderModal');
  };

  function computeFirstTriggerTs(dateStr, timeStr, isDaily){
    var dp = dateStr.split('-');
    var tp = timeStr.split(':');
    var y = parseInt(dp[0], 10), m = parseInt(dp[1], 10) - 1, d = parseInt(dp[2], 10);
    var hh = parseInt(tp[0], 10), mi = parseInt(tp[1], 10);
    var targetEnd = new Date(y, m, d, hh, mi, 0, 0).getTime();
    if(!isDaily) return { triggerAt: targetEnd, endAt: targetEnd };
    var now = new Date();
    var todayFire = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mi, 0, 0).getTime();
    var nextFire = todayFire > Date.now() ? todayFire : (todayFire + 86400000);
    if(nextFire > targetEnd) nextFire = targetEnd;
    return { triggerAt: nextFire, endAt: targetEnd };
  }

  window.secSubmitReminderForm = async function(){
    var note = ($('secRemNote').value || '').trim();
    var dateStr = ($('secRemDate').value || '').trim();
    var timeStr = ($('secRemTime').value || '').trim();
    var isDaily = !!$('secRemDaily').checked;
    var err = $('secRemErr');
    err.textContent = '';
    if(!note){ err.textContent = 'اكتب نص التذكير أولاً.'; return; }
    if(!dateStr || !timeStr){ err.textContent = 'اختر التاريخ والوقت.'; return; }
    var times = computeFirstTriggerTs(dateStr, timeStr, isDaily);
    if(isNaN(times.endAt) || times.endAt <= Date.now()){
      err.textContent = 'اختر تاريخاً ووقتاً في المستقبل.';
      return;
    }
    var rem = {
      id: 'rem_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      note: note,
      dateStr: dateStr,
      timeStr: timeStr,
      daily: isDaily,
      triggerAt: times.triggerAt,
      endAt: times.endAt,
      done: false
    };
    var list = loadReminders();
    list.push(rem);
    saveReminders(list);
    hideModal('secReminderModal');

    var sid = savedMessagesChatId();
    var userMsg = secLoc('⏰ المُذكّر: ' + note + '\nالتاريخ: ' + fmtDateAr(dateStr) + ' — الساعة: ' + timeStr + (isDaily ? ' (تذكير يومي)' : ''));
    var sent = await sendTextMessage(userMsg, sid);
    // The reminder itself is kept on this phone either way; confirm in the chat once the note is saved.
    if(sent) setTimeout(function(){
      sendSecretaryReply(sid, 'تمام ✓ تم ضبط المُذكّر بنجاح، وسأنبهك في الوقت المحدد.');
    }, 350);
  };

  window.secOpenRemindersList = function(){
    secHidePlusMenu();
    renderRemindersList();
    showModal('secRemindersListModal');
  };

  function renderRemindersList(){
    var box = $('secRemindersBox');
    if(!box) return;
    var list = loadReminders().filter(function(r){ return !r.done; });
    if(!list.length){
      box.innerHTML = '<div class="list-note">لا توجد تذكيرات نشطة حالياً.</div>';
      return;
    }
    list.sort(function(a,b){ return a.triggerAt - b.triggerAt; });
    box.innerHTML = list.map(function(r){
      return '<div class="sec-rem-card">'
        + '<div class="sec-rem-info">'
        + '<div class="sec-rem-title">⏰ ' + esc(r.note) + '</div>'
        + '<div class="sec-rem-meta">' + esc(fmtDateAr(r.dateStr)) + ' — الساعة ' + esc(r.timeStr) + (r.daily ? ' • يومياً' : '') + '</div>'
        + '</div>'
        + '<button type="button" class="m-btn danger-soft sm" onclick="secDeleteReminder(' + jsq(r.id) + ')">حذف</button>'
        + '</div>';
    }).join('');
  }

  window.secDeleteReminder = function(id){
    var list = loadReminders().filter(function(r){ return r.id !== id; });
    saveReminders(list);
    renderRemindersList();
    toast(secLoc('تم حذف التذكير ✓'), 'ok');
  };

  /* ---------- Parse natural reminder text typed directly in Secretary chat ---------- */
  function tryParseTypedReminder(text){
    var s = normDigits(text || '');
    var dm1 = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    var dm2 = s.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    var dateStr = '';
    if(dm1){
      dateStr = dm1[3] + '-' + String(dm1[2]).padStart(2,'0') + '-' + String(dm1[1]).padStart(2,'0');
    }else if(dm2){
      dateStr = dm2[1] + '-' + String(dm2[2]).padStart(2,'0') + '-' + String(dm2[3]).padStart(2,'0');
    }
    if(!dateStr) return null;
    var tm = s.match(/(\d{1,2}):(\d{2})/);
    var timeStr = tm ? (String(tm[1]).padStart(2,'0') + ':' + tm[2]) : '09:00';
    var isDaily = /يومي|يومياً|يوميا/.test(text);
    var note = text.replace(/(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4})|(\d{1,2}:\d{2})|المذكر|المُذكّر|تذكير|الساعة|تاريخ/g, '').replace(/\s+/g,' ').trim();
    if(!note) note = 'تذكير مجدول';
    var times = computeFirstTriggerTs(dateStr, timeStr, isDaily);
    if(isNaN(times.endAt) || times.endAt <= Date.now()) return null;
    return {
      id: 'rem_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      note: note,
      dateStr: dateStr,
      timeStr: timeStr,
      daily: isDaily,
      triggerAt: times.triggerAt,
      endAt: times.endAt,
      done: false
    };
  }

  /* ---------- Smart Secretary via Gemini (reminders + support/FAQ) ---------- */
  function secBuildReminderFrom(r){
    if(!r) return null;
    var dateStr = String(r.date || '').trim();
    var timeStr = String(r.time || '09:00').trim();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    if(!/^\d{2}:\d{2}$/.test(timeStr)) timeStr = '09:00';
    var isDaily = !!r.daily;
    var note = String(r.note || '').trim() || 'تذكير مجدول';
    var times = computeFirstTriggerTs(dateStr, timeStr, isDaily);
    if(isNaN(times.endAt) || times.endAt <= Date.now()) return null;
    return {
      id: 'rem_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      note: note, dateStr: dateStr, timeStr: timeStr, daily: isDaily,
      triggerAt: times.triggerAt, endAt: times.endAt, done: false
    };
  }

  async function secCallAI(text){
    try{
      if(typeof db === 'undefined' || !db || !db.functions) return null;
      var now = new Date();
      var pad = function(n){ return String(n).padStart(2,'0'); };
      var nowLocal = now.getFullYear() + '-' + pad(now.getMonth()+1) + '-' + pad(now.getDate())
        + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes());
      var lang = (typeof getAppLang === 'function') ? getAppLang() : 'ar';
      var res = await db.functions.invoke('secretary-ai', { body: { text: text, now: nowLocal, lang: lang } });
      if(!res || res.error) return null;
      var d = res.data;
      if(!d || !d.ok) return null;
      return d;
    }catch(e){ return null; }
  }

  // Understand a natural-language line typed in the Secretary chat. Best-effort:
  // if Gemini is unavailable, the line simply stays saved as a plain note, so
  // the Secretary never breaks.
  // Loose match of a reminder's note against keywords the user gave.
  function secRemMatches(r, match){
    var m = normDigits(String(match || '')).replace(/\s+/g, '');
    if(!m) return false;
    var note = normDigits(String(r.note || '')).replace(/\s+/g, '');
    return note.indexOf(m) !== -1 || m.indexOf(note) !== -1;
  }

  // Cancel/stop/delete an existing reminder from a natural-language request.
  function secHandleCancel(cancel, chatId, sent){
    cancel = cancel || {};
    var say = function(msg){ if(sent) setTimeout(function(){ sendSecretaryReply(chatId, msg); }, 350); };
    var all = loadReminders();
    var active = all.filter(function(r){ return !r.done; });
    if(!active.length){ say('لا توجد تذكيرات نشطة لإلغائها.'); return; }
    if(cancel.all){
      saveReminders(all.filter(function(r){ return r.done; }));
      try{ renderRemindersList(); }catch(e){}
      say('تم ✓ ألغيت كل التذكيرات (' + active.length + ').');
      return;
    }
    var match = String(cancel.match || '').trim();
    var matches = match ? active.filter(function(r){ return secRemMatches(r, match); })
                        : (active.length === 1 ? active.slice() : []);
    if(matches.length === 1){
      var tgt = matches[0];
      saveReminders(all.filter(function(r){ return r.id !== tgt.id; }));
      try{ renderRemindersList(); }catch(e){}
      say('تم ✓ ألغيت تذكير «' + tgt.note + '» (' + fmtDateAr(tgt.dateStr) + ' الساعة ' + tgt.timeStr + ').');
      return;
    }
    var lines = active.slice().sort(function(a,b){ return a.triggerAt - b.triggerAt; })
      .map(function(r, i){ return (i + 1) + '. ' + r.note + ' — ' + fmtDateAr(r.dateStr) + ' الساعة ' + r.timeStr; })
      .join('\n');
    var head = match ? 'لم أجد تذكيراً مطابقاً تماماً. تذكيراتك النشطة:'
                     : 'لديك أكثر من تذكير. أيّها تريد إلغاءه؟';
    say(head + '\n' + lines + '\nاكتب مثلاً: «ألغِ تذكير الاجتماع»، أو «ألغِ كل التذكيرات».');
  }

  async function secSmartHandle(text, chatId){
    var sent = await sendTextMessage(text, chatId);
    var d = await secCallAI(text);
    if(!d) return; // fallback: text is kept as a saved note, nothing more
    if(d.kind === 'cancel'){
      secHandleCancel(d.cancel, chatId, sent);
      return;
    }
    if(d.kind === 'reminder'){
      var rem = secBuildReminderFrom(d.reminder);
      if(rem){
        var list = loadReminders();
        list.push(rem);
        saveReminders(list);
        if(sent) setTimeout(function(){
          sendSecretaryReply(chatId, 'تمام ✓ تم ضبط المُذكّر لتاريخ ' + fmtDateAr(rem.dateStr) + ' الساعة ' + rem.timeStr + (rem.daily ? ' (يومياً)' : '') + '.');
        }, 350);
        return;
      }
    }
    if(d.kind === 'answer' && d.answer){
      var ans = String(d.answer).trim();
      if(ans && sent) setTimeout(function(){ sendSecretaryReply(chatId, ans); }, 350);
      return;
    }
    // kind === 'none' or an unusable result: leave the saved note as-is.
  }

  /* ---------- Alarm sound ("طيط طيط طيط") & checker ---------- */
  var secAlarmTimer = null;
  var secAlarmVib = null;

  function playOneBeepBurst(){
    if(typeof tone === 'function'){
      tone(1046.5, 0.00, 0.14, 0.28);
      tone(1046.5, 0.20, 0.14, 0.28);
      tone(1318.5, 0.40, 0.24, 0.30);
    }
  }

  window.secTestAlarmBeep = function(){
    playOneBeepBurst();
    toast(secLoc('🔔 هذا هو صوت منبه المُذكّر'), 'ok');
  };

  function startSecretaryAlarmSound(){
    secStopAlarmSoundOnly();
    playOneBeepBurst();
    secAlarmTimer = setInterval(playOneBeepBurst, 1100);
    if(navigator.vibrate){
      try{ navigator.vibrate([300, 150, 300, 150, 400]); }catch(e){}
      secAlarmVib = setInterval(function(){
        try{ navigator.vibrate([300, 150, 300, 150, 400]); }catch(e){}
      }, 1500);
    }
  }

  function secStopAlarmSoundOnly(){
    if(secAlarmTimer){ clearInterval(secAlarmTimer); secAlarmTimer = null; }
    if(secAlarmVib){ clearInterval(secAlarmVib); secAlarmVib = null; }
    if(navigator.vibrate){ try{ navigator.vibrate(0); }catch(e){} }
  }

  window.secStopAlarm = function(){
    secStopAlarmSoundOnly();
    hideModal('secAlarmPopup');
  };
  if(typeof modalHooks !== 'undefined'){
    modalHooks.secAlarmPopup = secStopAlarmSoundOnly;
  }

  function triggerAlarmNow(rem){
    startSecretaryAlarmSound();
    $('secAlarmText').textContent = rem.note;
    $('secAlarmMeta').textContent = fmtDateAr(rem.dateStr) + ' — الساعة ' + rem.timeStr;
    showModal('secAlarmPopup');
    try{
      if('Notification' in window && Notification.permission === 'granted'){
        new Notification(secLoc('⏰ تنبيه المساعد'), { body: rem.note, tag: rem.id, requireInteraction: true });
      }
    }catch(e){}
    if(me && !isGuestMode){
      sendSecretaryReply(savedMessagesChatId(), '🔔 تنبيه المُذكّر: ' + rem.note);
    }
  }

  setInterval(function(){
    if(!me || isGuestMode) return;
    var list = loadReminders();
    if(!list.length) return;
    var now = Date.now(), changed = false;
    for(var i = 0; i < list.length; i++){
      var r = list[i];
      if(!r.done && r.triggerAt <= now){
        changed = true;
        if(r.daily && (r.triggerAt + 86400000) <= r.endAt){
          r.triggerAt += 86400000;
        }else{
          r.done = true;
        }
        triggerAlarmNow(r);
      }
    }
    if(changed) saveReminders(list);
  }, 1000);

  /* ---------- Hooks into index.html ---------- */
  var _prevResetHook = window.onChatHeaderReset;
  window.onChatHeaderReset = function(){
    if(typeof _prevResetHook === 'function') _prevResetHook();
    setSecSaveMode(false);
    updateSecPlusVisibility();
  };

  var _prevSendHook = window.onBeforeSendText;
  window.onBeforeSendText = function(text, chatId){
    if(isSavedChat(chatId)){
      var trimmed = String(text || '').trim();
      var parsedRem = tryParseTypedReminder(trimmed);
      if(parsedRem){
        var list = loadReminders();
        list.push(parsedRem);
        saveReminders(list);
        sendTextMessage(trimmed, chatId).then(function(sent){
          if(sent) setTimeout(function(){
            sendSecretaryReply(chatId, 'تمام ✓ تم ضبط المُذكّر لتاريخ ' + fmtDateAr(parsedRem.dateStr) + ' الساعة ' + parsedRem.timeStr + '.');
          }, 350);
        });
        return true;
      }
      var hasSavePrefix = /^احفظ لي هذه الرسالة\s*:?\s*/.test(trimmed);
      if(secSaveMode || hasSavePrefix){
        var cleanMsg = trimmed.replace(/^احفظ لي هذه الرسالة\s*:?\s*/, '').trim();
        setSecSaveMode(false);
        if(!cleanMsg){
          toast(secLoc('اكتب الرسالة التي تريد حفظها أولاً.'), 'err');
          return true;
        }
        // Say it's saved only once the note really went in.
        sendTextMessage(cleanMsg, chatId).then(function(sent){
          if(sent) setTimeout(function(){
            sendSecretaryReply(chatId, 'تم ✓ حُفظت رسالتك بنجاح.');
          }, 350);
        });
        return true;
      }
      // Smart assistant: understand a natural-language line (reminders + support/FAQ)
      // via Gemini. Best-effort — if Gemini is unavailable it just stays a saved note,
      // so the assistant never breaks and works offline for the simple cases above.
      secSmartHandle(trimmed, chatId);
      return true;
    }
    if(typeof _prevSendHook === 'function') return _prevSendHook(text, chatId);
    return false;
  };

  /* ---------- Register in Chat Sidebar (Order 1: Top) ---------- */
  function registerSecretary(){
    ensurePlusButtonInComposer();
    if(typeof registerChatPlugin === 'function'){
      registerChatPlugin({
        id: 'secretary',
        order: 1,
        getItem: function(){
          var sid = savedMessagesChatId();
          return {
            id: sid,
            chatId: sid,
            name: 'المساعد',
            chipName: 'المساعد',
            subtitle: 'حفظ الرسائل والمُذكّر',
            avatar: SEC_AVATAR,
            meta: chatMeta[sid],
            onclick: 'openSecretaryChat()'
          };
        }
      });
    }
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', registerSecretary);
  }else{
    registerSecretary();
  }
})();
