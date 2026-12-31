/* Our chat — سجل الدخول والخروج (js/calllog.js)

   While I am in a group call, or in a call by link, a very small grey line among the messages of that group says who came in and who went:
   «دخل المكالمة: سارة ١٧:٠٥», «خرج من المكالمة: علي ١٧:٢٠». Several who come or go within a minute share one line.
   A line that broke and came back within 10 seconds writes nothing, the same as the bell (js/joinbell.js).

   It is what this phone saw, kept on this phone only (the last 40 lines of each group, for a week). Nothing goes to the server.
   calls.js tells it who came (roomSaw), who said that they leave, and whose line is gone (dropRoomPeer). */
(function(){
var W=window,KEY='ourchat.calltrail.',QUIET=10000,JOIN=60000,KEEP=40,WEEK=7*864e5;
var gone={},left={},late={},obs=null,busy=false;

function grp(){return typeof roomCallGroup==='function'?roomCallGroup():null}
function keyOf(pid){var k=(W._roomPeerUserKeys||{})[pid];return k||('n:'+((W.roomPeerNames||{})[pid]||pid))}
function nameOf(pid){var n=(W.roomPeerNames||{})[pid]||'';return (n&&typeof roomShown==='function'?roomShown(n):n)||'شخص'}

function read(gid){
  var a=[];try{a=JSON.parse(localStorage.getItem(KEY+gid)||'[]')}catch(e){}
  if(!Array.isArray(a))a=[];
  var old=Date.now()-WEEK;
  return a.filter(function(x){return x&&x.t>old&&(x.k==='in'||x.k==='out')&&Array.isArray(x.n)});
}
function keep(gid,a){try{localStorage.setItem(KEY+gid,JSON.stringify(a.slice(-KEEP)))}catch(e){}}

function words(x){return (x.k==='in'?'دخل المكالمة: ':'خرج من المكالمة: ')+x.n.join('، ')}
function lineHTML(x,i){
  return '<div class="call-trail'+(x.k==='out'?' out':'')+'" data-trail="'+i+'" data-t="'+x.t+'"><span>'+esc(words(x))+'</span> <small>'+esc(fmtTime(new Date(x.t).toISOString()))+'</small></div>';
}
function here(gid){return !!(W.activeIsGroup&&W.activeGrpId!=null&&typeof sameId==='function'&&sameId(W.activeGrpId,gid))}

/* the lines of the group that is open, each among the messages by its time */
function place(){
  var box=$('msgs');if(!box||busy)return;
  var gid=W.activeIsGroup?W.activeGrpId:null;
  busy=true;
  try{
    var a=gid==null?[]:read(gid),have=box.querySelectorAll(':scope>.call-trail');
    var same=have.length===a.length&&a.every(function(x,i){return have[i].dataset.t===String(x.t)&&have[i].textContent.indexOf(x.n[x.n.length-1])>=0});
    if(same&&(!a.length||box.querySelector('[data-id]')||!box.querySelector('.msgs-loading')))return;
    Array.prototype.forEach.call(have,function(el){el.remove()});
    if(!a.length||box.querySelector('.msgs-loading,.msgs-err'))return;
    var rows=Array.prototype.filter.call(box.querySelectorAll(':scope>[data-id]'),function(el){return W.msgRows&&msgRows[el.dataset.id]});
    var j=0;
    a.forEach(function(x,i){
      while(j<rows.length&&Date.parse(msgRows[rows[j].dataset.id].created_at)<=x.t)j++;
      var at=rows[j];
      if(at){var p=at.previousElementSibling;if(p&&p.classList.contains('day-sep'))at=p;at.insertAdjacentHTML('beforebegin',lineHTML(x,i))}
      else box.insertAdjacentHTML('beforeend',lineHTML(x,i));
    });
  }finally{busy=false}
}
function watch(){
  var box=$('msgs');if(!box||obs||!W.MutationObserver)return;
  var t=0;
  obs=new MutationObserver(function(){if(busy||t)return;t=setTimeout(function(){t=0;place()},60)});
  obs.observe(box,{childList:true});
}

/* a new line, or one more name on the last line when it is of the same kind and less than a minute old */
function note(kind,name,at){
  var g=grp();if(!g)return;
  var a=read(g.id),x=a[a.length-1];
  if(x&&x.k===kind&&at-x.t<JOIN&&at>=x.t){if(x.n.indexOf(name)<0)x.n.push(name)}
  else a.push({t:at,k:kind,n:[name]});
  keep(g.id,a);
  if(!here(g.id))return;
  var near=typeof isNearBottom==='function'&&isNearBottom();
  watch();place();
  if(near&&typeof scrollToBottom==='function')scrollToBottom(true);
}

W.callLogCame=function(pid){
  if(!W.inRoomCall)return;
  if(Date.now()-(W.roomJoinedAt||0)<6000)return;                        // those who were here before me
  var k=keyOf(pid),t=gone[k];delete gone[k];
  if(late[k]){clearTimeout(late[k]);delete late[k]}
  if(t&&Date.now()-t<QUIET)return;                                      // the line broke and came back at once: they never left
  note('in',nameOf(pid),Date.now());
};
W.callLogLeft=function(pid){left[keyOf(pid)]=1};
W.callLogGone=function(pid){
  if(!W.inRoomCall)return;
  var k=keyOf(pid),nm=nameOf(pid),at=Date.now();
  if(left[k]){delete left[k];delete gone[k];note('out',nm,at);return}  // they said that they leave
  gone[k]=at;clearTimeout(late[k]);
  late[k]=setTimeout(function(){delete late[k];if(gone[k]===at&&W.inRoomCall)note('out',nm,at)},QUIET);     // not back within 10 seconds: they went
};
W.callLogReset=function(){Object.keys(late).forEach(function(k){clearTimeout(late[k])});gone={};left={};late={}};
W.callLogPlace=function(){watch();place()};

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
