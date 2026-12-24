/* =========================================================
   What was read, the same on every device of the account
   Each chat has one line: everything up to it was read. It is the time of a message, as the server wrote it, so the clock of this
   device does not matter, and it only moves forward. It moves when messages are on the screen and someone is looking at them: a
   window behind the others, a computer nobody sits at, or a message that is still locked here reads nothing.
   The server keeps the lines (mark_read, table chat_reads). A device that was closed takes them when it opens, and the devices that
   are open hear of them at once, on the account's own channel (startGlobalUnreadSub in app.js). A copy stays on this device (lr_...),
   so it counts without internet too, and what the server could not be told, it is told when the lists are loaded again (settle).
   ========================================================= */
var Reads=(function(){
  var IDLE=60000,usedAt=window.wasOpen?0:Date.now();     // a computer that was not touched for this long: maybe nobody is there. Nor when the app started again by itself (app.js)
  var said={},known=false,asking=null;        // chat -> its line, as the server has it, and whether it told us by now
  var out={},timer=null,sentAt=0,tries=0;     // chat -> the line the server is about to be told
  var news={};                                // chat -> the line the other devices are about to hear
  var gen=0;                                  // another account is signed in now: what was asked before does not count

  function ms(t){return Date.parse(t)||0}
  function mine(chat){return parseInt(lsGet('lr_'+me.user+'_'+chat),10)||0}
  function move(chat,t){if(t>mine(chat))lsSet('lr_'+me.user+'_'+chat,String(t))}
  function sane(t){return Math.min(t,serverNow()+300000)}     // a message may claim a date from the future. The server does not believe it either

  /* ---------- reading here ---------- */
  function looking(){
    return document.visibilityState==='visible'&&!appLocked&&currentTab==='chats'&&!$('activeChatBox').classList.contains('hidden')
      &&(isTouch()||document.hasFocus()&&Date.now()-usedAt<IDLE);
  }
  // The newest message on the screen. While this device does not have the key of the encrypted chats, it ends before the first one that
  // is still locked.
  function newest(chat){
    var from=mine(chat),shut=E2E.state()!=='ready',l=[],top=null,i;
    Object.keys(msgRows).forEach(function(id){var r=msgRows[id];if(/^\d+$/.test(id)&&r.chat_id===chat&&ms(r.created_at)>=from)l.push(r)});
    l.sort(function(a,b){return ms(a.created_at)-ms(b.created_at)});
    for(i=0;i<l.length&&!(shut&&(l[i]._e2eFail||l[i]._mkFail));i++)top=l[i];
    return top;
  }
  // The chat is open in front of someone. false: nobody is looking, so it waits until they are back (again).
  function seen(chat){
    if(!looking())return false;
    var top=chat===activeChat&&isMyChatId(chat)?newest(chat):null,t=top?ms(top.created_at):0;
    if(t){move(chat,sane(t));if(t>(said[chat]||0))tell(chat,top.created_at)}
    return true;
  }
  function again(){if(me&&!isGuestMode&&activeChat&&lastRow&&lastRow.chat_id===activeChat)markChatAsRead(activeChat)}
  function used(){var away=Date.now()-usedAt>=IDLE;usedAt=Date.now();if(away)again()}
  ['pointermove','pointerdown','keydown','wheel'].forEach(function(e){document.addEventListener(e,used,{passive:true,capture:true})});
  window.addEventListener('focus',function(){usedAt=Date.now();again()});
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='visible')setTimeout(again,0);     // after the app's own lock had its say (security.js)
    else if(timer)send();
  });

  /* ---------- telling the server, and through it the other devices ---------- */
  // Not before the server said where the lines are: so what it says then was read earlier or elsewhere, and not here just now (ready).
  function tell(chat,at){
    if(ms(at)<=ms(out[chat]))return;
    out[chat]=at;soon();
  }
  function soon(){if(known&&!timer&&Object.keys(out).length)timer=setTimeout(send,Math.max(0,sentAt+1000-Date.now()))}
  async function send(){
    clearTimeout(timer);timer=null;
    var g=gen,now=out,r;out={};sentAt=Date.now();
    Object.keys(now).forEach(function(c){if(ms(now[c])<=(said[c]||0))delete now[c]});     // it knows by now
    if(!Object.keys(now).length)return;
    try{r=await db.rpc('mark_read',{p_reads:now})}catch(e){r={error:e}}
    if(g!==gen)return;
    if(!r.data){     // a few more tries, and then the lists bring it back (settle)
      if(++tries>3){tries=0;return}
      Object.keys(now).forEach(function(c){tell(c,now[c])});
      clearTimeout(timer);timer=setTimeout(send,tries*5000);
      return;
    }
    tries=0;
    var o=lines(r.data);hear(o);Object.assign(news,o);spread();
  }
  // To the devices that are open. While the channel is not (the app is still opening, or the connection is coming back), it waits (joined).
  function spread(){
    if(!Object.keys(news).length||!globalMsgSub||globalMsgSub.state!=='joined')return;
    try{globalMsgSub.send({type:'broadcast',event:'read',payload:news})}catch(e){}
    news={};
  }

  /* ---------- hearing where the lines are ---------- */
  function lines(rows){var o={};rows.forEach(function(x){o[x.chat_id]=x.read_at});return o}
  // null: the server did not say. Then this device's own copy counts.
  function ask(){
    if(asking)return asking;
    var g=gen,p=asking=db.from('chat_reads').select('chat_id,read_at').order('read_at',{ascending:false}).limit(1000)
      .then(function(r){return r.data&&g===gen?lines(r.data):null},function(){return null})
      .then(function(o){if(asking===p)asking=null;return o});
    return p;
  }
  // The server said where all the lines are.
  function all(o,quiet){if(!o||!me)return;hear(o,quiet);known=true;soon()}
  // A chat is being opened right after the app itself. How far was it read before, here or elsewhere? Nobody waits long for the answer.
  function ready(chat){
    return (known?Promise.resolve():Promise.race([ask().then(function(o){all(o)}),new Promise(function(ok){setTimeout(ok,1500)})])).then(function(){return said[chat]||0});
  }
  // From the server or from another device: what was waiting here because of it goes away. quiet: it is all counted right after this.
  function hear(o,quiet){
    if(!me||isGuestMode||!o||typeof o!=='object')return;
    var moved=Object.keys(o).filter(function(c){
      var t=ms(o[c]);if(t<=(said[c]||0))return false;
      said[c]=t;move(c,t);
      return true;
    });
    if(quiet||!moved.length)return;
    Promise.all(moved.map(async function(c){
      var first=unreadByChat[c]?Math.min.apply(null,unreadAt[c]||[]):Infinity;
      if(unreadByChat[c])setUnread(c,(unreadAt[c]||[]).filter(function(t){return t>said[c]}));
      if(unreadByChat[c])return '';
      return await untellOutside('chat-'+c)||serverNow()-first>3000?'chat-'+c:'';     // there was an alert, or it waited here long enough for one
    })).then(function(l){tookAlerts(l.filter(Boolean))});
    updateNavUnreadBadge();renderChatSidebarSoon();if(currentTab==='rooms')renderRooms();
  }
  // The channel is open, for the first time or once more: something may have been said before it was.
  function joined(){spread();ask().then(function(o){all(o)})}
  // With the lists (loadChatMeta). rows: the newest messages of all chats, newest first. What was read here and the server does not know, it is
  // told now: there was no internet, or it was before the server kept the lines. In a chat that has no line yet the two ticks count
  // too, because they come from a device that had it open.
  function settle(o,rows){
    if(!o||!me)return;
    all(o,true);
    var done={};
    rows.forEach(function(m){
      var c=m.chat_id,t=ms(m.created_at);if(done[c]||!t)return;
      var ticked=!said[c]&&m.delivered&&m.from_user!==me.user&&c.indexOf('group_')!==0&&m.msg_type!=='call'&&m.msg_type!=='clear';
      if(t>mine(c)&&!ticked)return;
      done[c]=1;if(t>(said[c]||0)){move(c,sane(t));tell(c,m.created_at)}
    });
  }
  // Was it read on another device before it got here?
  function before(m){return ms(m.created_at)<=(said[m.chat_id]||0)}
  function reset(){gen++;said={};known=false;asking=null;out={};news={};clearTimeout(timer);timer=null;tries=0}
  return {seen:seen,again:again,ask:ask,ready:ready,hear:hear,joined:joined,settle:settle,before:before,reset:reset};
})();
