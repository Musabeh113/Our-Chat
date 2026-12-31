/* Our chat — جرس الدخول (js/joinbell.js)

   Somebody came into the group call, or into a call by link: a bell like a door's, a short buzz, and «دخل فلان». Whoever waits with the phone
   lying on the table hears it and picks it up. While the app is behind another one or the screen is off, a notice from the phone says the same,
   where the person let the app show notices.

   It rings for those who manage the group (the host of a call by link is its owner), and for anybody else who turned it on in «الأدوات».
   The choice is kept on this phone. calls.js tells it who came (roomSaw) and who went (dropRoomPeer). */
(function(){
var W=window,KEY='ourchat.joinbell',QUIET=10000,gone={},left={},wait=[],waitT=0,last=0;

function grp(){return typeof roomCallGroup==='function'?roomCallGroup():null}
function mine(){
  var v=null;try{v=localStorage.getItem(KEY)}catch(e){}
  if(v==='1'||v==='0')return v==='1';
  var g=grp();return !!(g&&W.me&&typeof grpAdmin==='function'&&grpAdmin(g,me.user));
}
/* sw.js reads it too: the alert from the server while the phone is locked follows the same choice */
function setMine(on){
  try{localStorage.setItem(KEY,on?'1':'0')}catch(e){}
  try{if('caches' in W)caches.open('ourchat-prefs').then(function(c){return c.put('./__prefs/joinbell',new Response(on?'1':'0'))}).catch(function(){})}catch(e){}
}
function keyOf(pid){var k=(W._roomPeerUserKeys||{})[pid];return k||('n:'+((W.roomPeerNames||{})[pid]||pid))}
function nameOf(pid){var n=(W.roomPeerNames||{})[pid]||'';return n&&typeof roomShown==='function'?roomShown(n):n}

/* a door bell: two notes, the second lower, each with a little shine above it */
function ring(){
  if(typeof tone!=='function')return;
  tone(880,0,0.75,0.32);tone(1760,0.005,0.35,0.06);
  tone(698.46,0.36,1.1,0.32);tone(1396.9,0.365,0.45,0.06);
}
function say(list){
  var n=list.length;
  return n<=2?'دخل المكالمة: '+list.join('، '):'دخل '+arDigits(n)+' أشخاص المكالمة';
}
function flush(){
  waitT=0;var list=wait;wait=[];if(!list.length||!W.inRoomCall)return;
  var words=say(list);
  if(Date.now()-last>2500){last=Date.now();ring()}
  try{if(navigator.vibrate&&document.visibilityState==='visible')navigator.vibrate([120,80,120])}catch(e){}
  toast(words,'',{icon:'personAdd',ms:3500});
  if(document.visibilityState!=='visible'&&typeof tellOutside==='function'){
    var g=grp(),title=g&&!isCallCode(g.code)&&g.name?g.name:'مكالمة بالرابط';
    tellOutside(appWords(words),appWords(title),'gjoin-'+(g?g.id:''),{group:g?String(g.id):'',local:true},{always:true});     // the alert from the server, a moment later, takes its place quietly
  }
}

/* from calls.js: the first word from a phone in this call */
W.joinBellCame=function(pid){
  if(!W.inRoomCall||!mine())return;
  if(Date.now()-(W.roomJoinedAt||0)<6000)return;                       // those who were here before me
  var k=keyOf(pid),t=gone[k];delete gone[k];
  if(t&&Date.now()-t<QUIET)return;                                     // the line broke and came back at once: they never left
  var nm=nameOf(pid);if(!nm)nm='شخص';
  wait.push(nm);if(!waitT)waitT=setTimeout(flush,1200);                 // several who come together ring once
};
/* from calls.js: they said that they leave (not a line that broke). When they come back, it rings. */
W.joinBellLeft=function(pid){left[keyOf(pid)]=1};
/* from calls.js: a phone is gone, or its line broke */
W.joinBellGone=function(pid){var k=keyOf(pid);if(left[k]){delete left[k];delete gone[k];return}gone[k]=Date.now()};
/* from calls.js, once I am in the call: the server tells the managers who are in it, for a phone that lies locked (supabase/functions/notify) */
W.joinBellTell=function(g){
  if(!g||!W.db||!db.functions)return;
  try{Promise.resolve(db.functions.invoke('notify',{body:{kind:'gjoin',group_id:String(g.id)}})).catch(function(){})}catch(e){}
};
W.joinBellReset=function(){gone={};left={};wait=[];clearTimeout(waitT);waitT=0};

/* «🔔 جرس الدخول» among the tools of a group call */
function draw(b){
  var on=mine();b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',on?'true':'false');
  b.innerHTML='<b>'+(on?'🔔':'🔕')+'</b><span>جرس الدخول</span>';
}
function place(){
  var tools=$('grpTools');if(!tools||$('grpBellBtn'))return;
  var b=document.createElement('button');b.type='button';b.className='grp-tool';b.id='grpBellBtn';
  b.onclick=function(){
    var on=!mine();setMine(on);draw(b);
    if(on)ring();
    toast(on?'سيرن الجرس عندما يدخل أحد':'لن يرن الجرس عندما يدخل أحد','',{icon:'bell',ms:2500});
  };
  draw(b);tools.appendChild(b);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',place);else place();
var prevUi=W.groupUi;
W.groupUi=function(){try{typeof prevUi==='function'&&prevUi.apply(this,arguments)}catch(e){}var b=$('grpBellBtn');if(b)draw(b)};
})();
