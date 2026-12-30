/* =========================================================
   Our chat: the shape of the app («شكل التطبيق»)
   ---------------------------------------------------------
   A look (theme.js) changes colours. A shape changes where things sit: the tabs, the top bar
   and the tools of a conversation. It never changes what the app can do, and nothing that was
   written or open is lost when the shape changes.

   1. Data     TOOLS (every tool once) and SHAPES (where each tool starts).
   2. Engine   pure functions: read a layout, repair it, fit it to the width, edit it, save it.
   3. Page     puts the app's own buttons in place, and puts them back for the original shape.
   4. Editor   «تخصيص الأزرار».

   Loaded only for people who chose a shape: see loadShapes() in js/core.js. The colours and
   sizes are at the end of css/app.css, under html[data-shape].
   ========================================================= */
var Shapes=(function(){

/* ---------- 1. Data ---------- */
var P='composer.primary',C='composer.secondary',H='header.actions',D='quickDrawer';

/* zones: where a tool may sit. needs: the kind of chat it works in (see can()).
   priority: when there is no room, the highest number leaves first.
   guarded: a slip of the finger would call someone, so it never sits next to the send button. */
var TOOLS=[
  {id:'send',name:'إرسال',icon:'send',zones:[P],locked:1,priority:0},
  {id:'more',name:'الأدوات',icon:'plus',zones:[P],locked:1,priority:1},
  {id:'emoji',name:'وجوه',icon:'emoji',zones:[P,C,D],priority:10,run:function(e){toggleEmoji(e)}},
  {id:'voice',name:'رسالة صوتية',icon:'mic',zones:[P,C,D],priority:12,run:function(){startVoice()}},
  {id:'camera',name:'الكاميرا',icon:'camera',zones:[P,C,D],needs:'touch',priority:14,run:function(){$('shCam').click()}},
  {id:'gallery',name:'الصور',icon:'image',zones:[P,C,D],priority:16,run:function(){$('shPics').click()}},
  {id:'file',name:'ملف',icon:'attach',zones:[P,C,D],priority:18,run:function(){$('fi').click()}},
  {id:'call.voice',name:'مكالمة صوتية',icon:'phone',zones:[P,H,D],needs:'talk',guarded:1,priority:22,el:['callAudioBtn','grpJoinCallBtn'],
    run:function(){if(activeIsGroup)joinRoomCall(true);else startCall(false)}},
  {id:'call.video',name:'مكالمة فيديو',icon:'video',zones:[P,H,D],needs:'one',guarded:1,priority:24,el:['callVideoBtn'],run:function(){startCall(true)}},
  {id:'people',name:'الأعضاء',icon:'people',zones:[H,D],needs:'members',priority:26,run:function(){openGrpMembersModal()}},
  {id:'location',name:'الموقع',icon:'pin',zones:[P,C,D],priority:30,run:function(){shareLocation()}},
  {id:'poll',name:'تصويت',icon:'poll',zones:[P,C,D],needs:'group',priority:32,run:function(){openPollCreator()}},
  {id:'checklist',name:'قائمة',icon:'list',zones:[P,C,D],priority:34,run:function(){openChecklistCreator()}},
  {id:'game',name:'لعبة',icon:'games',zones:[P,C,D],priority:36,run:function(){shareGameFromChat()}},
  {id:'once',name:'تُعرض مرة',icon:'eye',zones:[P,C,D],needs:'one',priority:38,run:function(){toggleViewOnce()}},
  {id:'mute',name:'كتم',icon:'bell',zones:[H,D],needs:'chat',priority:42,run:function(){openMutePicker()}},
  {id:'timer',name:'رسائل تختفي',icon:'clock',zones:[H,D],needs:'chat',priority:44,run:function(){openTimerPicker()}},
  {id:'screen',name:'مشاركة الشاشة',icon:'screen',zones:[C,D],needs:'one',priority:50,run:function(){toggleScreenShare()}},
  {id:'event',name:'موعد',icon:'clock',zones:[C,D],needs:'group',priority:52,run:function(){openEventCreator()}},
  {id:'sched',name:'رسالة مجدولة',icon:'clock',zones:[C,D],needs:'chat',priority:54,run:function(){openSchedule()}},
  {id:'quick',name:'ردود سريعة',icon:'send',zones:[C,D],priority:56,run:function(){openQuickReplies(true)}}
];
var TOOL={};TOOLS.forEach(function(t){TOOL[t.id]=t});

/* has: the parts of the page a shape changes. The rest of the app stays as it is.
     home     the page's name in the top bar, «الساحة», and a page for a new chat
     tabs     three tabs, and one button for a new chat
     filters  three quick views of the chat list
     swipe    a message dragged sideways is answered
     hold     the microphone records while it is held
     command  no tabs: one line at the bottom finds people and pages
     lines    messages as lines, and pictures only when asked for
     resume   opens in the conversation it was closed in
   «برق» also turns the fast mode on: see js/speed.js. */
var SHAPES={
  majlis:{id:'majlis',v:'1.1',name:'مجلس',has:{home:1,tabs:1,filters:1,swipe:1,hold:1},slots:{
    'composer.primary':{inFieldStart:['emoji'],inFieldEnd:['more','camera'],primary:{active:'send',idle:'voice'}},
    'composer.secondary':[],
    'header.actions':['call.video','call.voice'],
    quickDrawer:['gallery','file','location','poll','checklist','game','once']
  }},
  barq:{id:'barq',v:'1.1',name:'برق',has:{home:1,command:1,lines:1,resume:1},slots:{
    'composer.primary':{leading:['more'],primary:{active:'send',idle:'none'}},
    'composer.secondary':[],
    'header.actions':[],
    quickDrawer:['voice','gallery','camera','file','call.voice','call.video','emoji','location','poll','checklist','game','once']
  }}
};
/* Ready arrangements, one tap in «حسابي». The hand counts for every shape, the others for the shape in use. */
var READY=[
  {id:'own',name:'المعتاد'},
  {id:'right',name:'لليد اليمنى',hand:'right'},
  {id:'left',name:'لليد اليسرى',hand:'left'},
  {id:'few',name:'أزرار أقل',layout:{
    'composer.primary':{leading:['more'],primary:{active:'send',idle:'voice'}},'composer.secondary':[],'header.actions':[],quickDrawer:[]
  }}
];
/* What the menu holds and what the line of «برق» can open.
   tab: «مجلس» has a tab or a button for it. typed: not in the menu, found by its name only. also: other words for it. */
var PAGES=[
  {id:'new',name:'محادثة جديدة',sub:'أصحابك، وكودك، وإضافة شخص',icon:'edit',go:"switchTab('friends')",tab:1,also:'جهات الاتصال صديق كود contacts friends'},
  {id:'rooms',name:'الساحة',sub:'الحالات والمجموعات',icon:'plaza',go:"switchTab('rooms')",tab:1,also:'حالة ستوري قروب stories groups'},
  {id:'games',name:'الألعاب',sub:'',icon:'games',go:'openGamesFromNav()',tab:1,also:'games'},
  {id:'tools'},                                 /* «المساعد»، «مكالمة برابط»، and whatever the app adds to them */
  {id:'stars',name:'نجومي ومهام اليوم',sub:'',emo:'⭐',go:"openStarsThemeModal('missions')",also:'المتجر stars store'},
  {id:'me',name:'حسابي',sub:'صورتك وشكل التطبيق والأمان',emo:'👤',go:'toggleMyProfile(true)',also:'ملفي الإعدادات profile settings'},
  {id:'help',name:'المساعدة',sub:'',icon:'help',go:'openHelp()',also:'help'},
  {id:'look',name:'الشكل',sub:'شكل التطبيق وألوانه',emo:'🎨',go:"toggleMyProfile(true,'look')",typed:1,also:'ثيم خلفية theme layout'},
  {id:'options',name:'الخيارات',sub:'الخط والتنبيهات والسرعة',emo:'⚙️',go:"toggleMyProfile(true,'settings')",typed:1,also:'لغة صوت options language'},
  {id:'safe',name:'الأمان',sub:'',emo:'🔐',go:"toggleMyProfile(true,'security')",typed:1,also:'قفل كلمة المرور security lock'},
  {id:'code',name:'كودي',sub:'',emo:'🪪',go:"toggleMyProfile(true,'code')",typed:1,also:'مربع qr code'},
  {id:'add',name:'إضافة شخص',sub:'',icon:'personAdd',go:"openAddFriendModal('code')",typed:1,also:'صديق add'},
  {id:'near',name:'أضف من بجانبي',sub:'',emo:'👋',go:"openAddFriendModal('near')",typed:1,also:'قريب near'},
  {id:'group',name:'مجموعة دائمة',sub:'',icon:'people',go:"openCreateGrpModal('perm')",typed:1,also:'قروب جديد new group'},
  {id:'temp',name:'مجموعة مؤقتة',sub:'',icon:'timer',go:"openCreateGrpModal('temp')",typed:1,also:'قروب temporary group'},
  {id:'story',name:'أضف حالة',sub:'',icon:'camera',go:'pickStoryPhoto()',typed:1,also:'ستوري صورة story'},
  {id:'invite',name:'ادعُ صديق',sub:'',icon:'share',go:'inviteFriends()',typed:1,also:'دعوة invite'}
];

/* ---------- 2. Engine ---------- */
var POS=['leading','inFieldStart','inFieldEnd','trailing'],POS_MAX={leading:2,inFieldStart:1,inFieldEnd:2,trailing:1};
var ZONES=[P,C,H,D],HEAD_MAX=3,CHIP_MAX=8,TARGET=48;
var IDLE=['voice','camera','none'];

function clone(v){return JSON.parse(JSON.stringify(v))}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function tool(id){return typeof id==='string'&&Object.prototype.hasOwnProperty.call(TOOL,id)?TOOL[id]:null}
function allowed(t,z){return t.zones.indexOf(z)>=0}
function flat(list){return Array.prototype.concat.apply([],list)}
function sideTools(cp){return flat(POS.map(function(p){return cp[p]||[]}))}
/* Of these tools, the one that matters least (locked tools never leave). */
function least(ids){
  return ids.filter(function(id){return !TOOL[id].locked}).reduce(function(a,b){return a===null||TOOL[b].priority>=TOOL[a].priority?b:a},null);
}
/* The one place of a tool: {zone,pos,index}. pos is 'primary' for the button itself. */
function placeOf(l,id){
  var cp=l[P],i,k;
  for(i=0;i<POS.length;i++){k=(cp[POS[i]]||[]).indexOf(id);if(k>=0)return {zone:P,pos:POS[i],index:k}}
  if(id==='send'||id===cp.primary.idle)return {zone:P,pos:'primary',index:0};
  var zs=[H,C,D];
  for(i=0;i<zs.length;i++){k=l[zs[i]].indexOf(id);if(k>=0)return {zone:zs[i],index:k}}
  return null;
}
/* Tools that sit nowhere. They stay one tap away, at the end of the tools window. */
function unplaced(l){return TOOLS.map(function(t){return t.id}).filter(function(id){return !placeOf(l,id)})}

function readable(z,v){return z===P?(!!v&&typeof v==='object'&&!Array.isArray(v)):Array.isArray(v)}
function idOf(x){return typeof x==='string'?x:(x&&typeof x.id==='string'?x.id:null)}
function idsIn(z,v){
  function ids(a){return Array.isArray(a)?a.map(idOf).filter(Boolean):[]}
  if(z!==P)return ids(v);
  var idle=v&&v.primary&&v.primary.idle;
  return flat(POS.map(function(p){return ids(v&&v[p])})).concat(typeof idle==='string'&&idle!=='none'?[idle]:[]);
}

/* Each zone comes whole from the nearest place that has it: this chat, this shape, every shape, the shape's own start. */
function resolve(shape,ov,chatId,skip){
  var ladder=(chatId?['conversation:'+chatId]:[]).concat(['shell:'+shape.id,'global']),custom={},from={},bad=[];
  ZONES.forEach(function(z){
    from[z]='shape';
    for(var i=0;i<ladder.length;i++){
      if(skip&&skip.indexOf(ladder[i])>=0)continue;
      var s=ov&&ov.scopes&&ov.scopes[ladder[i]],zs=s&&s.zones;
      if(!zs||typeof zs!=='object'||!(z in zs))continue;
      if(readable(z,zs[z])){custom[z]=zs[z];from[z]=ladder[i]}else bad.push(z);
      break;
    }
  });
  return {layout:normalize(shape.slots,custom),from:from,bad:bad};
}
/* A tool the person placed leaves the zones they did not touch; a tool that lost its place joins the end of the tools window. */
function normalize(base,custom){
  var own={},out=clone(base);
  ZONES.forEach(function(z){if(z in custom)idsIn(z,custom[z]).forEach(function(id){own[id]=1})});
  function free(id){return !own[id]}
  ZONES.forEach(function(z){
    if(z in custom){out[z]=clone(custom[z]);return}
    if(z!==P){out[z]=out[z].filter(free);return}
    POS.forEach(function(p){if(out[P][p])out[P][p]=out[P][p].filter(free)});
    if(own[out[P].primary.idle])out[P].primary.idle='none';
  });
  if(!(D in custom)){
    var have=clone(own);
    ZONES.forEach(function(z){idsIn(z,out[z]).forEach(function(id){have[id]=1})});
    sideTools(base[P]).concat([base[P].primary.idle],base[H],base[C],base[D]).forEach(function(id){
      if(id!=='none'&&!have[id]){have[id]=1;out[D].push(id)}
    });
  }
  return out;
}

/* Reads any saved layout and returns one the app can draw. Never throws; running it twice changes nothing the second time. */
function repair(input,base,bad){
  var src=input&&typeof input==='object'?input:{},notes=(bad||[]).slice(),extra=[];
  function pick(z){if(readable(z,src[z]))return clone(src[z]);notes.push(z);return clone(base[z])}
  function sift(list,z){
    return (Array.isArray(list)?list:[]).map(function(x){
      var id=idOf(x),t=tool(id);
      if(t&&allowed(t,z)){if(id!==x)notes.push(id);return id}
      if(t&&allowed(t,D))extra.push(id);
      notes.push(id||z);return null;
    }).filter(Boolean);
  }
  var cp=pick(P),head0=pick(H),chips0=pick(C),drawer0=pick(D),pos={};
  Object.keys(cp).forEach(function(k){if(POS.indexOf(k)<0&&k!=='primary')notes.push(k)});
  POS.forEach(function(p){pos[p]=sift(cp[p],P)});
  var head=sift(head0,H),chips=sift(chips0,C),drawer=sift(drawer0,D);drawer=drawer.concat(extra);

  /* the send button and «الأدوات» are always there */
  var raw=cp.primary&&typeof cp.primary==='object'?cp.primary:{},idle=IDLE.indexOf(raw.idle)>=0?raw.idle:base[P].primary.idle;
  if(raw.active!=='send'||raw.idle!==idle)notes.push('send');
  if(sideTools(pos).indexOf('more')<0){pos.leading.unshift('more');notes.push('more')}

  /* every tool once */
  var seen={send:1};if(idle!=='none')seen[idle]=1;
  function once(list){return list.filter(function(id){if(seen[id]){notes.push(id);return false}seen[id]=1;return true})}
  POS.forEach(function(p){pos[p]=once(pos[p])});
  head=once(head);chips=once(chips);drawer=once(drawer);

  /* too many in one place: the least important go to the tools window */
  function spill(list,max){while(list.length>max){var out=least(list);list.splice(list.indexOf(out),1);drawer.push(out);notes.push(out)}}
  POS.forEach(function(p){spill(pos[p],POS_MAX[p])});spill(head,HEAD_MAX);spill(chips,CHIP_MAX);

  /* call buttons only at the far end of the row */
  POS.forEach(function(p){
    if(p==='leading')return;
    pos[p].filter(function(id){return TOOL[id].guarded}).forEach(function(id){pos[p].splice(pos[p].indexOf(id),1);drawer.push(id);notes.push(id)});
  });
  var row={};POS.forEach(function(p){if(pos[p].length||Array.isArray(cp[p]))row[p]=pos[p]});
  row.primary={active:'send',idle:idle};
  var out={};out[P]=row;out[C]=chips;out[H]=head;out[D]=drawer;
  return {layout:out,notes:notes};
}

/* How many fit, counting the send button. Large text needs more room. */
function rowRoom(w,scale){return (w<340?4:w<600?5:7)-(scale>=1.3?1:0)}
function headRoom(w,scale){return (w<600?2:3)-(scale>=1.3?1:0)}
/* What to draw right now. Folds what does not fit; the saved layout is never touched. */
function fit(l,o){
  var cap={row:rowRoom(o.width,o.scale),head:headRoom(o.width,o.scale)},hidden=o.hidden||{},row={},folded=[],typing=null;
  function show(ids){return (ids||[]).filter(function(id){return !hidden[id]})}
  POS.forEach(function(p){row[p]=show(l[P][p])});
  while(sideTools(row).length+1>cap.row){
    var gone=least(sideTools(row));if(!gone)break;
    POS.forEach(function(p){row[p]=row[p].filter(function(id){return id!==gone})});folded.push(gone);
  }
  if(o.typing){
    var side=sideTools(row),pin=side.indexOf('emoji')>=0?'emoji':side.indexOf('more')>=0?'more':side[0],kept=o.width>=360&&pin?[pin]:[];
    typing={kept:kept,more:side.length>kept.length};
  }
  var head=show(l[H]),over=[];
  while(head.length>cap.head){var out=least(head);head.splice(head.indexOf(out),1);over.unshift(out)}
  return {cap:cap,row:row,folded:folded,typing:typing,chips:show(l[C]),head:head,over:over};
}

/* --- editing: every change returns a new layout, or the reason it is not allowed --- */
function without(l,id){
  var out=clone(l);
  function drop(x){return x!==id}
  POS.forEach(function(p){if(out[P][p])out[P][p]=out[P][p].filter(drop)});
  [C,H,D].forEach(function(z){out[z]=out[z].filter(drop)});
  return out;
}
function refusal(id,t){
  if(id==='send')return 'send';
  if(id==='more')return t.zone===P?null:'more';
  if(!allowed(TOOL[id],t.zone))return 'zone';
  if(t.zone===P&&t.pos!=='leading'&&TOOL[id].guarded)return 'guard';
  return null;
}
function insert(l,id,t,at){
  if(t.zone===P&&!l[P][t.pos])l[P][t.pos]=[];
  var list=t.zone===P?l[P][t.pos]:l[t.zone];
  list.splice(at===undefined?(t.index===undefined?list.length:t.index):at,0,id);
}
/* Taken out of sight, a tool goes to the end of the tools window. Taken out of the window, it stays under «أدوات أخرى». */
function remove(l,id){
  if(id==='send'||id==='more')return {ok:false,why:id};
  var at=placeOf(l,id);
  if(!at)return {ok:true,layout:l,effect:'none'};
  if(at.pos==='primary')return setIdle(l,'none');
  var out=without(l,id);
  if(at.zone===D)return {ok:true,layout:out,effect:'other'};
  out[D].push(id);return {ok:true,layout:out,effect:'drawer'};
}
/* A full place swaps with the tool under the finger, or sends its least important tool to the tools window. */
function place(l,id,t,cap){
  if(t.zone==='out')return remove(l,id);
  var no=refusal(id,t);if(no)return {ok:false,why:no};
  var from=placeOf(l,id);if(from&&from.pos==='primary')return {ok:false,why:'send'};
  var out=without(l,id),list=t.zone===P?(out[P][t.pos]||[]):out[t.zone];
  var full=t.zone===P?list.length>=POS_MAX[t.pos]:t.zone===C?list.length>=CHIP_MAX:false;
  var tight=t.zone===P?sideTools(out[P]).length+1>=cap.row:t.zone===H?list.length>=cap.head:false;
  if(!full&&!tight){insert(out,id,t);return {ok:true,layout:out,effect:'placed'}}
  var onto=t.onto&&t.onto!==id&&list.indexOf(t.onto)>=0&&!TOOL[t.onto].locked?t.onto:null;
  var gone=onto||least(full||t.zone!==P?list:sideTools(out[P]));
  if(!gone)return {ok:false,why:'full'};
  var at=onto?list.indexOf(onto):t.index,next=without(out,gone),len=(t.zone===P?(next[P][t.pos]||[]):next[t.zone]).length;
  insert(next,id,t,at===undefined?undefined:Math.min(at,len));
  if(onto&&from&&from.zone!==D){
    var back={zone:from.zone,pos:from.pos};
    if(!refusal(gone,back)){insert(next,gone,back,from.index);return {ok:true,layout:next,effect:'swapped',other:gone}}
  }
  if(allowed(TOOL[gone],D))next[D].push(gone);
  return {ok:true,layout:next,effect:'pushed',other:gone};
}
/* What the send button does while the field is empty. What it did before goes to the tools window. */
function setIdle(l,idle){
  var old=l[P].primary.idle,out=idle==='none'?clone(l):without(l,idle);
  out[P].primary={active:'send',idle:idle};
  if(old!=='none'&&old!==idle)out[D].push(old);
  return {ok:true,layout:out,effect:'placed'};
}

/* --- saving: only the zones that differ are kept, under this chat, this shape or every shape --- */
function saveEdit(ov,shape,scope,layout,now){
  var out=clone(ov),chat=scope.indexOf('conversation:')===0?scope.slice(13):null;
  var base=resolve(shape,ov,chat,scope==='global'?['global','shell:'+shape.id]:[scope]).layout,zones={};
  [P,C,H].forEach(function(z){if(!same(layout[z],base[z]))zones[z]=clone(layout[z])});
  if(!same(normalize(base,zones)[D],layout[D]))zones[D]=clone(layout[D]);
  if(scope==='global'){
    var near=out.scopes['shell:'+shape.id];
    if(near&&near.zones){
      ZONES.forEach(function(z){if(z in zones)delete near.zones[z]});
      if(!Object.keys(near.zones).length)delete out.scopes['shell:'+shape.id];
    }
  }
  if(!Object.keys(zones).length){delete out.scopes[scope];return out}
  out.scopes[scope]={baseVersion:shape.v,rev:((ov.scopes[scope]||{}).rev||0)+1,updatedAt:now,zones:zones};
  return out;
}
/* Saves a repaired layout, so the same repair is not made again at every start. */
function keepRepaired(ov,shape,layout,now,chatId){
  var out=clone(ov),ladder=(chatId?['conversation:'+chatId]:[]).concat(['shell:'+shape.id,'global']),touched={};
  function zonesOf(k){return out.scopes[k]&&out.scopes[k].zones}
  ladder.forEach(function(k){ZONES.forEach(function(z){var s=zonesOf(k);if(s&&z in s&&!readable(z,s[z])){delete s[z];touched[k]=1}})});
  var home=ladder.filter(zonesOf)[0];
  function put(z,k){zonesOf(k)[z]=clone(layout[z]);touched[k]=1}
  if(home){
    var now1=resolve(shape,out,chatId);
    ZONES.forEach(function(z){if(!same(now1.layout[z],layout[z]))put(z,now1.from[z]==='shape'?home:now1.from[z])});
    if(!same(resolve(shape,out,chatId).layout,layout))ZONES.forEach(function(z){put(z,home)});
  }
  Object.keys(touched).forEach(function(k){
    var s=out.scopes[k];
    if(!s.zones||!Object.keys(s.zones).length){delete out.scopes[k];return}
    s.rev=(typeof s.rev==='number'&&s.rev%1===0?s.rev:0)+1;s.updatedAt=now;
  });
  return out;
}

/* ---------- 3. The page ---------- */
var cur=null;                                   /* the shape in use; null is the original */
var ov=null;                                    /* what this person changed */
var filter='all',typing=false,open=false,view=null,plazaNow='';
var moved=[],made=[],kept=[],slot={},cardMark=null;

ICONS.menu='M3 6h18v2H3zM3 11h18v2H3zM3 16h18v2H3z';
ICONS.poll='M4 4h9v4H4zM4 10h16v4H4zM4 16h6v4H4z';
ICONS.list='M9 5h12v2H9zM9 11h12v2H9zM9 17h12v2H9zM3 4h4v4H3zM3 10h4v4H3zM3 16h4v4H3z';
ICONS.fold='M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z';
ICONS.plaza='M12 2.5a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6zM6.3 12.4a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6zm11.4 0a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6z';
ICONS.sliders='M4 7h9.2a3 3 0 0 1 5.6 0H20v2h-1.2a3 3 0 0 1-5.6 0H4zm0 8h1.2a3 3 0 0 1 5.6 0H20v2h-9.2a3 3 0 0 1-5.6 0H4z';

function nowIso(){return new Date().toISOString()}
function ovKey(){return 'ourchat_slots_'+(me?me.user:'')}
function readOv(){
  var o=null;try{o=JSON.parse(lsGet(ovKey())||'null')}catch(e){}
  if(!o||typeof o!=='object'||!o.scopes||typeof o.scopes!=='object'||Array.isArray(o.scopes))o={schemaVersion:'1.1',scopes:{}};
  if(['left','right'].indexOf(o.thumbSide)<0)o.thumbSide='auto';
  return o;
}
function saveOv(){lsSet(ovKey(),JSON.stringify(ov))}
function has(k){return !!(cur&&cur.has[k])}
function rtl(){return document.documentElement.getAttribute('dir')!=='ltr'}
/* True when the chosen hand is on the side where a line starts, so the two ends of the row trade places. */
function swapped(){return !!ov&&ov.thumbSide!=='auto'&&(ov.thumbSide==='right')===rtl()}
function paintHand(){document.documentElement.classList.toggle('sh-swap',!!cur&&swapped())}
/* Our own words in the language of the screen, for the few places the translator does not reach. */
function tr(s){return (i18nOn&&i18nText(s))||s}
function scale(){var f=document.documentElement.getAttribute('data-fs');return f==='xl'?1.32:f==='l'?1.16:1}

/* Which tools fit this kind of chat. It cannot change while the chat is open, so the rest is simply not drawn. */
function can(id){
  var n=TOOL[id].needs,grp=!!activeIsGroup,saved=!grp&&isSavedChat(activeChat),room=grp&&activeIsCallRoom();
  if(!n)return true;
  if(n==='touch')return isTouch();
  if(n==='one')return !grp&&!saved;
  if(n==='talk')return !saved;
  if(n==='group')return grp;
  if(n==='members')return grp&&!room;
  return !room;                                 /* 'chat': anything but a call by link */
}
/* The app hides its call buttons for a blocked person or during a call. The same tool elsewhere follows them. */
function usable(id){var el=TOOL[id].el;return !el||el.some(function(x){var b=$(x);return b&&!b.classList.contains('hidden')})}
function hidden(){var h={};TOOLS.forEach(function(t){if(!can(t.id))h[t.id]=1});return h}
function layoutNow(chatId){
  var r=resolve(cur,ov,chatId),fx=repair(r.layout,cur.slots,r.bad);
  if(fx.notes.length){ov=keepRepaired(ov,cur,fx.layout,nowIso(),chatId);saveOv()}
  return fx.layout;
}

/* Pieces of the page that move leave a mark behind, so the original shape comes back exactly as it was. */
function mark(el){var m=document.createComment('shape');el.parentNode.insertBefore(m,el);moved.push([el,m]);return m}
function move(el,parent,before){mark(el);parent.insertBefore(el,before||null)}
function make(html,parent,before){
  var t=document.createElement('div');t.innerHTML=html;var el=t.firstElementChild;
  made.push(el);parent.insertBefore(el,before||null);return el;
}
/* Attributes changed for a shape, with what they were. */
function keep(el,set){for(var k in set){kept.push([el,k,el.getAttribute(k)]);el.setAttribute(k,set[k])}}
function unbuild(){
  kept.reverse().forEach(function(k){if(k[2]===null)k[0].removeAttribute(k[1]);else k[0].setAttribute(k[1],k[2])});kept=[];
  if(has('command')){$('srchChats').value='';$('tgChatList').classList.remove('sh-found')}
  $('msgs').classList.remove('sh-whole');
  ['--sh-me','--sh-them'].forEach(function(v){$('msgs').style.removeProperty(v)});
  moved.reverse().forEach(function(m){m[1].parentNode.insertBefore(m[0],m[1]);m[1].parentNode.removeChild(m[1])});moved=[];
  made.forEach(function(el){if(el.parentNode)el.parentNode.removeChild(el)});made=[];slot={};plazaNow='';
  $('activeChatBox').classList.remove('sh-chipped');
  Array.prototype.forEach.call(document.querySelectorAll('.sh-off'),function(el){el.classList.remove('sh-off')});
  Array.prototype.forEach.call(document.querySelectorAll('.chat-hdr-acts>*'),function(el){el.style.order=''});
  var b=$('mainActBtn'),chats=$('tab-chats');
  b.classList.remove('dim');b.removeAttribute('aria-disabled');delete b.dataset.mode;delete b.dataset.idle;
  if(currentTab!=='chats'){chats.classList.remove('active');chats.removeAttribute('aria-current')}
  if(hasLayer('shape:new'))dropLayer('shape:new');
}
function toolBtn(id,cls){
  var t=TOOL[id],n=esc(t.name);
  return '<button type="button" class="'+cls+'" data-sh="run" data-a="'+esc(id)+'" aria-label="'+n+'" title="'+n+'">'+ic(t.icon)+(cls==='sh-chip'?'<span>'+n+'</span>':'')+'</button>';
}
function build(){
  var bar=$('chatbar'),f;
  var row=make('<div class="sh-row" id="shRow"><div class="sh-slot" data-pos="leading"></div><div class="sh-field"><div class="sh-slot" data-pos="inFieldStart"></div><div class="sh-slot" data-pos="inFieldEnd"></div></div><div class="sh-slot" data-pos="trailing"></div></div>',bar);
  Array.prototype.forEach.call(row.querySelectorAll('.sh-slot'),function(s){slot[s.getAttribute('data-pos')]=s});
  move($('i-msg'),row.querySelector('.sh-field'),slot.inFieldEnd);
  move($('mainActBtn'),row);
  make('<div class="sh-chips hidden" id="shChips" role="group" aria-label="أدوات سريعة"></div>',bar,bar.firstChild);
  make('<input type="file" id="shCam" class="hidden" accept="image/*" capture="environment" aria-hidden="true" tabindex="-1">',bar).onchange=function(){sendFile(this)};
  make('<input type="file" id="shPics" class="hidden" accept="image/*,video/*" multiple aria-hidden="true" tabindex="-1">',bar).onchange=function(){sendFile(this)};
  if(!has('home'))return;
  var brand=document.querySelector('#mainTopbar .brand'),acts=$('topBarActions'),menu='<button type="button" class="m-icon-btn plain" id="shMenuBtn" data-sh="menu" aria-haspopup="dialog" aria-label="القائمة" title="القائمة">'+ic('menu')+'<span class="stars-dot hidden" id="shMenuDot"></span></button>';
  make('<button type="button" class="m-icon-btn plain sh-back hidden" id="shBack" data-sh="back" aria-label="رجوع" title="رجوع">'+ic('back')+'</button>',brand,brand.firstChild);
  make('<span class="sh-title" id="shTitle" role="heading" aria-level="1"></span>',brand);
  if(has('tabs')){
    make(menu,acts,$('top-my-av-btn'));
    make('<span class="sh-lbl">الساحة</span>',$('tab-rooms'));
    make('<span class="nt-ic sh-tab-ic">'+ic('plaza')+'<span class="stars-dot hidden" id="shPlazaDot"></span></span>',$('tab-rooms')); /* after the label: i18n.js counts the tab's children */
    make('<button type="button" class="sh-fab" id="shFab" data-sh="new">'+ic('edit')+'<span>محادثة جديدة</span></button>',$('tgSidebar'));
  }
  if(has('command')){
    make('<button type="button" class="m-icon-btn plain" id="shNew" data-sh="new" aria-label="محادثة جديدة" title="محادثة جديدة">'+ic('edit')+'</button>',acts,$('top-my-av-btn'));
    var cmd=make('<div class="sh-cmd" id="shCmd"><span class="sr-only" id="shCount" role="status"></span></div>',$('app'),$('mainNav'));
    move(document.querySelector('#tgSidebar .sb-search'),cmd);
    keep($('srchChats'),{'aria-label':'ابحث عن شخص أو صفحة',placeholder:$('srchChats').placeholder,enterkeyhint:'go',autocomplete:'off',autocapitalize:'off',spellcheck:'false'});
    make(menu,cmd);
  }
  if(has('filters'))make('<div class="sh-filters" id="shFilters" role="group" aria-label="تصفية المحادثات">'
    +[['all','الكل'],['wait','بانتظار ردّي'],['groups','المجموعات']].map(function(x){return '<button type="button" data-sh="filter" data-a="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>',$('tgSidebar'),$('tgChatList'));
  f=document.querySelector('#roomsView .page-inner');
  make('<section class="sh-plaza" id="shPlaza" aria-label="الحالات"></section>',f,f.firstChild);
  move(document.querySelector('#roomsView .action-row'),f);
  /* «مكالمة برابط» sits in the menu here, where nobody looks for it: the page for a new chat shows it too */
  var add=document.querySelector('#friendsView .action-row');
  make('<button type="button" class="action-tile sh-call" onclick="startInstantCallRoom()"><span class="at-ic">'+ic('link')+'</span><span><span class="at-title">مكالمة برابط</span><span class="at-sub">التواصل الفوري مع أي شخص في العالم</span></span></button>',add.parentNode,add.nextSibling);
  cardMark=mark($('myCodeCard'));
}

/* The first message that is whole on the screen (or the one that fills it) and how far it is from the top:
   messages change height with the shape, their order does not. */
function whereAmI(){
  if(!activeChat||isNearBottom())return null;
  var box=$('msgsScroll').getBoundingClientRect(),els=$('msgs').querySelectorAll('[data-id]'),part=null;
  for(var i=0;i<els.length;i++){
    var r=els[i].getBoundingClientRect();if(r.bottom<=box.top)continue;
    var at={id:els[i].getAttribute('data-id'),off:r.top-box.top};
    if(r.top>=box.top)return r.top<box.bottom||!part?at:part;
    part=at;
  }
  return part;
}
function goBackTo(w){
  if(!activeChat)return;
  var el=w&&msgEl(w.id);if(!el){scrollToBottom(false);return}
  wake();
  var sc=$('msgsScroll');sc.scrollTop+=el.getBoundingClientRect().top-sc.getBoundingClientRect().top-w.off;updateJumpBtn();
}
function apply(id){
  var next=SHAPES[id]||null;if(next===cur)return;
  var was=whereAmI(),d=document.documentElement;
  hideEmoji();closeAttachMenu();unbuild();
  cur=next;filter='all';typing=open=false;view=null;
  if(cur)d.setAttribute('data-shape',cur.id);else d.removeAttribute('data-shape');
  if(cur){lsSet('ourchat_shape_cur',cur.id);build()}else lsDel('ourchat_shape_cur');
  paintHand();names();applySpeed();renderSpeedSection();
  if(!has('lines'))Array.prototype.forEach.call($('msgs').querySelectorAll('.sh-pic'),function(b){e2mRerender(b.getAttribute('data-a'))});
  updateMainAct();
  refreshAllViews();onTab(currentTab);
  if(activeChat){onChat();autoGrowComposer();goBackTo(was)}
  if(typeof applyMyLook==='function')applyMyLook();
}
/* Chosen in «حسابي»: saved for this account on this device, with one tap to go back. */
function set(id,quiet){
  var before=cur?cur.id:'original';if(id===before||!me||isGuestMode)return;
  lsSet('ourchat_shape_'+me.user,id);
  if(!ov)ov=readOv();
  watching=true;apply(id);
  if(typeof renderShapeSection==='function')renderShapeSection();
  if(!quiet)toast('صار شكل التطبيق «'+shapeLabel(id)+'»','ok',{action:'تراجع',onAction:function(){set(before,true)}});
}
function start(id){ov=readOv();cur=null;apply(id)}
function stop(){up=watching=false;if(cur)apply('');ov=null}
/* --- ready arrangements --- */
function readyOn(r){
  if(r.hand)return ov.thumbSide===r.hand;
  if(r.layout)return same(layoutNow(null),r.layout);
  return ov.thumbSide==='auto'&&!ov.scopes['shell:'+cur.id];
}
/* «برق» starts with fewer buttons than that already. */
function ready(){return !cur?[]:READY.filter(function(r){return !r.layout||!has('command')}).map(function(r){return {id:r.id,name:r.name,on:readyOn(r)}})}
function pick(id){
  var r=READY.filter(function(x){return x.id===id})[0],was=clone(ov);if(!cur||!r||readyOn(r))return;
  if(r.hand)ov.thumbSide=r.hand;
  else if(r.layout)ov=saveEdit(ov,cur,'shell:'+cur.id,r.layout,nowIso());
  else{ov.thumbSide='auto';delete ov.scopes['shell:'+cur.id]}
  function show(){saveOv();paintHand();draw();if(typeof renderShapeSection==='function')renderShapeSection()}
  show();toast('صار ترتيب الأزرار «'+r.name+'»','ok',{action:'تراجع',onAction:function(){ov=was;show()}});
}
/* --- opens where it was left --- */
var up=false,watching=false,noted=null;
function note(){
  if(!watching||!has('resume')||!me)return;
  var k='ourchat_open_'+me.user,v=activeChat||'';if(k+v!==noted){noted=k+v;lsSet(k,v)}
}
/* enter() calls when the names are here. Behind the lock nothing opens, so nobody is told that a message was seen;
   security.js calls again when the lock is gone. A call by link is never joined again by itself. */
function onReady(app){
  if(app)up=true;
  if(!up||!has('home')||appLocked||watching)return;
  watching=true;
  if(has('resume')&&!activeChat){
    var id=lsGet('ourchat_open_'+me.user);
    var f=id&&myFriends.filter(function(c){return cid(me.code,c)===id})[0],g=id&&!f&&myGroups.filter(function(x){return 'group_'+x.id===id&&!isCallCode(x.code)})[0];
    if(f)openChat(f);else if(g)openGroup(g.id);
  }
  note();
  if(has('command')&&!activeChat&&!isTouch())$('srchChats').focus();
}

/* --- the conversation --- */
function draw(){
  if(!cur||!activeChat)return;
  var w=$('activeChatBox').clientWidth||window.innerWidth,l=layoutNow(activeChat);
  var f=view=fit(l,{width:w,scale:scale(),typing:typing&&!open&&w<600,hidden:hidden()});
  paintHand();
  POS.forEach(function(p){
    var ids=f.typing?f.row[p].filter(function(id){return f.typing.kept.indexOf(id)>=0}):f.row[p];
    slot[p].innerHTML=ids.map(function(id){return toolBtn(id,'sh-tool')}).join('')
      +(p==='inFieldEnd'&&f.typing&&f.typing.more?'<button type="button" class="sh-tool" data-sh="unfold" aria-label="أظهر الأدوات" title="أظهر الأدوات">'+ic('fold','svg-ic sh-dir')+'</button>':'');
  });
  var ch=$('shChips');ch.innerHTML=f.chips.map(function(id){return toolBtn(id,'sh-chip')}).join('');ch.classList.toggle('hidden',!f.chips.length);$('activeChatBox').classList.toggle('sh-chipped',!!f.chips.length);
  /* the header keeps the app's own call buttons, so everything the app does with them still works */
  var acts=document.querySelector('.chat-hdr-acts');
  Array.prototype.forEach.call(acts.querySelectorAll('.sh-h'),function(b){b.parentNode.removeChild(b)});
  TOOLS.forEach(function(t){
    var at=f.head.indexOf(t.id);
    if(t.el)t.el.forEach(function(x){$(x).classList.toggle('sh-off',at<0);$(x).style.order=at<0?'':at});
    else if(at>=0){acts.insertAdjacentHTML('beforeend',toolBtn(t.id,'m-icon-btn sh-h'));acts.lastElementChild.style.order=at}
  });
  Array.prototype.forEach.call(acts.children,function(b){if(b.style.order==='')b.style.order=10});
  paintMain(l[P].primary.idle);autoGrowComposer(); /* the field may be wider or narrower now */
}
/* The send button while the field is empty: record (the app's own way), open the camera, or rest. */
function paintMain(idle){
  var b=$('mainActBtn'),empty=!$('i-msg').value.trim();
  if(idle==='camera'&&!isTouch())idle='none';
  var rest=empty&&idle==='none';
  b.dataset.idle=idle;
  b.classList.toggle('dim',rest);
  if(rest)b.setAttribute('aria-disabled','true');else b.removeAttribute('aria-disabled');
  if(!empty)return;
  $('voiceBtn').innerHTML=idle==='voice'?ic('mic'):idle==='camera'?ic('camera'):ic('send','svg-ic flip-x');
  b.setAttribute('aria-label',idle==='voice'?'تسجيل رسالة صوتية':idle==='camera'?'الكاميرا':'إرسال الرسالة');
}
/* Called by onMainAct() when the field is empty. True: the shape handled the tap. */
function onMain(){
  if(!cur)return false;
  var idle=$('mainActBtn').dataset.idle;
  if(idle==='camera'){run('camera');return true}
  return idle==='none';
}
function onChat(){
  if(!cur)return;
  if(has('command')&&$('srchChats').value)done();
  $('msgs').classList.remove('sh-whole');names();open=false;typing=!!$('i-msg').value.trim();draw();
}
function onType(on){
  if(!cur||!activeChat)return;
  if(on===typing){if(!on)paintMain($('mainActBtn').dataset.idle||'voice');return}
  typing=on;open=false;draw();
}
function run(id,e){
  var t=TOOL[id];if(!t)return;
  if(id==='more'){openDrawer();return}
  if(id!=='emoji')hideEmoji();
  if(t.run)t.run(e);
}

/* --- messages as lines: who is speaking stands above each run of lines, and a picture waits to be asked for ---
   In a group the app already writes the name of everyone but me. */
function names(){
  if(!has('lines'))return;
  var st=$('msgs').style;
  function say(t){return JSON.stringify(String(t).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g,' '))}
  st.setProperty('--sh-me',say(tr('أنت')));
  st.setProperty('--sh-them',activeIsGroup||!activeChat?'none':say($('chat-title').textContent));
}
/* «برق» does not draw old messages until they come near (see app.css). Finding one of them needs its real place,
   so from then on this conversation is drawn whole. */
function wake(){if(has('lines'))$('msgs').classList.add('sh-whole')}
new MutationObserver(names).observe($('chat-title'),{childList:true,characterData:true,subtree:true});
var shown={};                                   /* pictures already asked for, and the ones just sent */
function picOff(x){return has('lines')&&!x._pending&&!x._failed&&!shown[x.id]}
function picHTML(x){
  var v=x.msg_type==='video';
  return '<button type="button" class="sh-pic" data-sh="pic" data-a="'+esc(x.id)+'">'+ic(v?'video':'image','svg-ic-sm')+'<span>'+(v?'اضغط لعرض الفيديو':'اضغط لعرض الصورة')+'</span></button>';
}
function onSent(x){shown[x.id]=1}
function showPic(id){
  shown[id]=1;e2mRerender(id);
  var w=msgEl(id),b=w&&w.querySelector('.img-open,.e2m-video'),v=w&&w.querySelector('video');
  if(b&&b.classList.contains('e2m-video'))e2mOpenVideo(b);
  if(v)v.play().catch(function(){});
  if((b||v)&&!isTouch())try{(b||v).focus({preventScroll:true})}catch(e){}
}

/* --- windows: the same sheet as the rest of the app; focus goes in and comes back --- */
function sheet(id,title,html){
  var m=$(id);
  if(!m){
    m=document.createElement('div');m.id=id;m.className='modal-backdrop sh-sheet';
    m.innerHTML='<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="'+id+'T"><div class="modal-hdr"><h3 id="'+id+'T" tabindex="-1"></h3><button type="button" class="m-icon-btn x-btn" data-sh="close" aria-label="إغلاق">'+ic('close')+'</button></div><div class="sh-body"></div></div>';
    m.addEventListener('click',function(e){if(e.target===m||e.target.closest('[data-sh="close"]')){hideModal(id);return}act(e)});
    document.body.appendChild(m);
  }
  $(id+'T').textContent=title;m.querySelector('.sh-body').innerHTML=html;
  if(m.classList.contains('on'))return m;
  var back=document.activeElement;
  modalHooks[id]=function(){if(back&&back.isConnected&&back.offsetParent&&!isTouch())try{back.focus({preventScroll:true})}catch(e){}};
  m.querySelector('.modal-card').scrollTop=0;showModal(id);
  setTimeout(function(){try{$(id+'T').focus({preventScroll:true})}catch(e){}},60);
  return m;
}
function tile(id){
  var t=TOOL[id],n=t.name;
  if(id==='call.voice'&&activeIsGroup)n='مكالمة جماعية';
  if(id==='mute'&&typeof chatMuted==='function'&&chatMuted(activeChat))n='مكتومة';
  return '<button type="button" class="sh-tile" data-sh="pick" data-a="'+esc(id)+'"><span class="sh-ic">'+ic(t.icon)+'</span><span>'+esc(n)+'</span></button>';
}
function openDrawer(){
  if(!cur||!activeChat)return;hideEmoji();
  var l=layoutNow(activeChat),off=hidden();
  function ok(id){return !off[id]&&usable(id)}
  var main=view.folded.concat(view.over,l[D]).filter(ok),rest=unplaced(l).filter(ok);
  /* the assistant's own options come first in its chat, taken from the menu secretary.js made */
  var help=isSavedChat(activeChat)?Array.prototype.map.call(document.querySelectorAll('#secPlusMenu .sec-menu-btn'),function(b){
    var x=b.children;return '<button type="button" class="sh-tile" onclick="hideModal(\'shDrawer\');'+esc(b.getAttribute('onclick'))+'"><span class="sh-ic">'+x[0].innerHTML+'</span><span>'+x[1].innerHTML+'</span></button>';
  }).join(''):'';
  var added=Addons.items('attach').map(function(x){
    return '<button type="button" class="sh-tile" onclick="hideModal(\'shDrawer\');Addons.open('+jsq(x.addon)+',\'attach\')"><span class="sh-ic">'+x.pic+'</span><span>'+esc(x.label)+'</span></button>';
  }).join('');
  sheet('shDrawer','الأدوات',(help?'<div class="sh-grid">'+help+'</div>':'')+(main.length?'<div class="sh-grid">'+main.map(tile).join('')+'</div>':'')
    +(added?'<div class="sh-grid">'+added+'</div>':'')
    +(rest.length?'<div class="shop-sub-h">أدوات أخرى</div><div class="sh-grid">'+rest.map(tile).join('')+'</div>':'')
    +'<button type="button" class="m-btn ghost full" data-sh="edit" data-a="chat">'+ic('sliders','svg-ic-sm')+'<span>تخصيص الأزرار</span></button>');
}
/* The pages as they are now: how many stars, what is new. */
function pages(){
  var claim=typeof countClaimableMissions==='function'?countClaimableMissions():0,stars=typeof getUserStars==='function'?getUserStars():0,l=[];
  function dot(on,why){return on?'<span class="sh-dot" title="'+why+'"></span>':''}
  PAGES.forEach(function(p){
    if(p.id==='tools'){
      menuTools().forEach(function(it){
        var n=unreadByChat[it.chatId]||0;
        l.push({name:it.name,sub:it.subtitle,go:it.onclick||'',pic:'<img class="sh-mi" src="'+esc(it.avatar||letterAvatar(it.name,it.id,true))+'" alt="">',mark:n?'<span class="unread-badge">'+(n>99?'99+':n)+'</span>':''});
      });
      return;
    }
    l.push({name:p.name,sub:p.id==='stars'?'رصيدك '+arDigits(stars)+' نجمة':p.sub,go:p.go,pic:p.emo||ic(p.icon),tab:p.tab,typed:p.typed,also:p.also,
      mark:p.id==='stars'?dot(claim,'مكافأة بانتظارك'):p.id==='rooms'?dot(newStories(),'حالات جديدة'):''});
  });
  return l;
}
function newStories(){return storyQueue().some(function(c){return !storyAllSeen(c)})}
function openMenu(){
  sheet('shMenu','القائمة','<div class="timer-opts">'+pages().filter(function(p){return !p.typed&&(!p.tab||has('command'))}).map(function(p){
    return '<button type="button" class="timer-opt" onclick="hideModal(\'shMenu\');'+p.go+'"><span class="cm-ic">'+p.pic+'</span><span class="to-txt"><b>'+esc(p.name)+'</b>'+(p.sub?'<small>'+esc(p.sub)+'</small>':'')+'</span>'+p.mark+'</button>';
  }).join('')+'</div>');
}
function menuTools(){return chatListItems().filter(function(it){return it.type==='plugin'&&it.id!=='games_store_entry'})}
var ACT={
  run:function(a,e){run(a,e)},
  /* a file window opens only straight from the finger's tap, so the tool runs first */
  pick:function(a,e){if(a==='emoji'){hideModal('shDrawer');toggleEmoji(e);return}run(a,e);hideModal('shDrawer')},
  unfold:function(){open=true;draw()},
  menu:openMenu,
  back:function(){switchTab('chats')},
  'new':function(){switchTab('friends')},
  filter:function(a){filter=a;renderChatSidebar();$('tgChatList').scrollTop=0},
  story:function(a){openStories(a,true)},
  myStory:function(){if(hasStory(me.code))openStories(me.code);else pickStoryPhoto()},
  addStory:function(){pickStoryPhoto()},
  pic:showPic,
  edit:function(a){hideModal('shDrawer');edit(a==='chat'?activeChat:null)}
};
function act(e){
  var b=e.target.closest('[data-sh]');if(!b||b.disabled)return;
  var f=ACT[b.getAttribute('data-sh')]||(ed&&EDIT[b.getAttribute('data-sh')]);
  if(f)f(b.getAttribute('data-a')||'',e,b);
}
$('app').addEventListener('click',act);

/* --- home --- */
var TITLES={chats:'المحادثات',rooms:'الساحة',friends:'محادثة جديدة'};
function onTab(tab){
  if(!has('home'))return;
  var fresh=tab==='friends',c=$('tab-chats'),inside=fresh||(!has('tabs')&&tab==='rooms');
  $('shTitle').textContent=TITLES[tab]||TITLES.chats;
  $('shBack').classList.toggle('hidden',!inside);
  if(!inside){if(hasLayer('shape:new'))dropLayer('shape:new');return}
  pushLayer('shape:new');if(!fresh)return;
  c.classList.add('active');c.setAttribute('aria-current','true');
  /* people first once there are some; before that, the code to share */
  var card=$('myCodeCard'),box=card.parentNode;
  if(myFriends.length)box.appendChild(card);else box.insertBefore(card,cardMark);
}
function onBack(){switchTab('chats')}
/* The list of chats, before it is drawn. */
function onList(items){
  if(!has('home'))return items;
  names();note();
  var n=(typeof countClaimableMissions==='function'?countClaimableMissions():0)+menuTools().reduce(function(s,it){return s+(unreadByChat[it.chatId]||0)},0);
  $('shMenuDot').classList.toggle('hidden',!n&&!(has('command')&&newStories()));
  if(!has('filters'))return items;
  Array.prototype.forEach.call($('shFilters').children,function(b){b.setAttribute('aria-pressed',b.getAttribute('data-a')===filter?'true':'false')});
  if(filter==='all')return items;
  return items.filter(function(it){
    if(filter==='groups')return it.type==='group';
    var m=it.meta;return it.type==='friend'&&!!m&&m.from_user!==me.user&&['call','timer','clear'].indexOf(m.msg_type||'text')<0;
  });
}
function emptyList(){return filter==='all'?'':'<div class="list-note">'+(filter==='wait'?'لا أحد ينتظر ردّك الآن.':'ليس لديك مجموعات حتى الآن. أنشئ واحدة من «الساحة».')+'</div>'}
/* «الساحة»: everyone's stories as cards, then the groups below them. */
function onRooms(){
  if(!has('home'))return;
  var mine=activeStories(me.code),last=mine[mine.length-1],codes=storyQueue(),slow=isRocketMode();
  function card(code,s,name,sub,what,cls){
    return '<button type="button" class="sh-story'+cls+(s&&!slow?' pic':'')+'" data-sh="'+what+'" data-a="'+esc(code)+'">'
      +(s&&!slow?'<img class="ph" src="'+esc(s.url)+'" alt="" loading="lazy" onerror="this.parentNode.classList.remove(\'pic\');this.remove()">':'')
      +'<span class="av"><img src="'+esc(getAvatar(code))+'" alt=""></span><span class="nm noi18n">'+esc(name)+'</span><small>'+esc(sub)+'</small></button>';
  }
  var html='<div class="sec-title sh-row-h"><span>الحالات</span><button type="button" class="m-btn tonal sm" data-sh="addStory">'+ic('camera','svg-ic-sm')+'<span>أضف حالة</span></button></div>'
    +(last||codes.length?'<div class="sh-stories">'
      +(last?card(me.code,last,me.name||me.user,'حالتك','myStory',' mine'):'')
      +codes.map(function(c){var a=activeStories(c),s=a[a.length-1];return card(c,s,namesByCode[c]||'صديق',fmtListTime(s.created_at),'story',storyAllSeen(c)?' seen':'')}).join('')+'</div>'
      :'<div class="look-hint">أضف صورة لحالتك واختر مدة بقائها؛ ولا يراها إلا أصحابك</div>');
  /* drawn only when something changed: the groups are redrawn with every message, the pictures need not be */
  if(html!==plazaNow){plazaNow=html;$('shPlaza').innerHTML=html}
  if(has('tabs'))$('shPlazaDot').classList.toggle('hidden',!newStories());
}
/* The phone's own bar takes the colour of the top bar. */
function onLook(){
  if(!has('home'))return;
  var c=document.createElement('canvas').getContext('2d');c.fillStyle='#000';c.fillStyle=getComputedStyle($('mainTopbar')).backgroundColor;
  c.fillRect(0,0,1,1);var p=c.getImageData(0,0,1,1).data;
  setThemeColorMeta('rgb('+p[0]+','+p[1]+','+p[2]+')');
}

/* --- the line of «برق»: people, groups and pages in one place ---
   The best answer is the last one, right above the finger, and it stays there however many there are. Enter opens it. */
/* Letters that people type in more than one way count as one. */
function plain(t){return String(t||'').toLowerCase().replace(/[\u064b-\u0652\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/\s+/g,' ').trim()}
/* 3: starts with it. 2: one of its words does. 1: it is inside a word. 0: not there. */
function fits(name,q){
  var n=plain(name),i=n.indexOf(q),best=0;
  for(;i>=0;i=n.indexOf(q,i+1)){
    var cut=n.slice(0,i).replace(/(^|\s)ال$/,'$1');
    best=Math.max(best,cut===''?3:/\s$/.test(cut)?2:1);
  }
  return best;
}
/* Called by renderChatSidebar() before it draws. True: the answers are on the screen. */
function onFind(all,typed){
  if(!has('command'))return false;
  var el=$('tgChatList'),inp=$('srchChats'),q=plain(typed),l=[],hint=tr('ابحث، أو اكتب اسم صفحة');
  if(inp.placeholder!==hint)inp.placeholder=hint;
  /* the list is drawn again with every message: someone moving in it with the arrows stays on the same row */
  var at=document.activeElement,row=at&&at.closest('#tgChatList .chat-item'),go=row&&row.getAttribute('onclick');
  if(go)Promise.resolve().then(function(){
    var same=!row.isConnected&&Array.prototype.filter.call(el.querySelectorAll('.chat-item'),function(x){return x.getAttribute('onclick')===go})[0];
    if(same)same.focus({preventScroll:true});
  });
  el.classList.toggle('sh-found',!!q);
  if(!q){$('shCount').textContent='';return false}
  if(currentTab!=='chats'){switchTab('chats');return true}
  /* one letter is inside almost every name, so it counts only where a word starts */
  function add(score,html){if(score>(q.length<2?3:0))l.push({s:score,h:html})}
  all.forEach(function(it){var n=it.type==='plugin'?0:fits(it.name,q);add(n&&n*2+1,chatItemHTML(it))}); /* a person comes before a page */
  pages().forEach(function(p){
    add(Math.max(fits(p.name,q),fits(tr(p.name),q))*2||(fits(p.also||'',q)>1?1:0),
      '<div class="chat-item sh-page" role="button" tabindex="0" onclick="Shapes.done();'+p.go+'"><span class="sh-ic">'+p.pic+'</span><div class="ci-main"><div class="ci-row1"><span class="ci-name">'+esc(tr(p.name))+'</span></div>' /* the translator leaves the names in this list alone */
      +(p.sub?'<div class="ci-row2"><span class="ci-prev">'+esc(tr(p.sub))+'</span></div>':'')+'</div>'+p.mark+'</div>');
  });
  l.sort(function(a,b){return b.s-a.s}).reverse();
  el.innerHTML=l.map(function(x){return x.h}).join('')||'<div class="list-note">لا أحد ولا صفحة بهذا الاسم.</div>';
  if(l.length){el.lastElementChild.classList.add('sh-best');el.lastElementChild.insertAdjacentHTML('beforeend','<kbd class="sh-key noi18n" aria-hidden="true">Enter</kbd>')}
  $('shCount').textContent='النتائج: '+arDigits(l.length);
  el.scrollTop=el.scrollHeight;
  return true;
}
function done(){$('srchChats').value='';renderChatSidebar();$('tgChatList').scrollTop=0}
$('srchChats').addEventListener('keydown',function(e){
  if(!has('command')||e.isComposing||e.keyCode===229)return;
  var l=$('tgChatList').querySelectorAll('.chat-item'),q=this.value.trim(),best=l[q?l.length-1:0];
  if(e.key==='Enter'){if(q){e.preventDefault();if(best)best.click()}}
  else if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();if(best)best.focus()}
  else if(e.key==='Escape'&&q){e.stopPropagation();done()}
});
$('tgChatList').addEventListener('keydown',function(e){
  var up=e.key==='ArrowUp',it=e.target.closest('.chat-item');if(!has('command')||!it||(!up&&e.key!=='ArrowDown'))return;
  var l=Array.prototype.slice.call(this.querySelectorAll('.chat-item')),to=l[l.indexOf(it)+(up?-1:1)];
  e.preventDefault();if(to)to.focus();else if(!up)$('srchChats').focus();
});
/* Ctrl+K (⌘K) goes to the line from anywhere; Escape leaves the conversation. What was written stays. */
document.addEventListener('keydown',function(e){
  if(!has('command')||!me||isGuestMode||appLocked)return;
  var top=uiLayers[uiLayers.length-1],k=(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.code==='KeyK'||e.key==='k');
  if(k)e.preventDefault();
  else if(e.key!=='Escape'||top!=='chat'||e.isComposing||!$('emojiPanel').classList.contains('hidden')||!$('ctxMenu').classList.contains('hidden'))return;
  if(top&&top!=='chat'&&top!=='shape:new')return;
  if(isRec)return;
  if(!k&&editingMsg){cancelEdit();return}
  if(!k&&pendingReply){clearReply();return}
  if(activeChat)closeChat();
  if(currentTab!=='chats')switchTab('chats');
  $('srchChats').focus();$('srchChats').select();
},true);

/* --- fingers ---
   The listeners never block scrolling: touch-action in app.css keeps the moves we need. */
/* One sideways drag, towards the end of the line. from() says what is under the finger; go() runs when it was pulled far enough. */
function pull(box,from,go){
  var s=null;
  box.addEventListener('touchstart',function(e){
    s=null;var t=e.touches[0];
    if(e.touches.length>1||t.clientX<24||t.clientX>window.innerWidth-24)return; /* the edges belong to the phone's own back gesture */
    var el=from(e);if(el)s={el:el,x:t.clientX,y:t.clientY,on:false,d:0};
  },{passive:true});
  box.addEventListener('touchmove',function(e){
    if(!s)return;
    var t=e.touches[0],dx=(t.clientX-s.x)*(rtl()?-1:1),dy=Math.abs(t.clientY-s.y);
    if(!s.on){if(dy>10||dx<-10){s=null;return}if(dx<14)return;s.on=true;s.el.classList.add('sh-drag')}
    var d=Math.max(0,Math.min(76,dx-14)),far=d>=56;
    if(far&&s.d<56&&!isRocketMode())try{if(navigator.vibrate)navigator.vibrate(12)}catch(x){}
    s.d=d;s.el.style.setProperty('--dx',(rtl()?-d:d)+'px');s.el.classList.toggle('sh-ready',far);
  },{passive:true});
  ['touchend','touchcancel'].forEach(function(ev){box.addEventListener(ev,function(){
    if(!s)return;var x=s;s=null;
    x.el.style.removeProperty('--dx');x.el.classList.remove('sh-drag','sh-ready');
    if(ev==='touchend'&&x.d>=56)go(x.el);
  },{passive:true})});
}
/* «مجلس»: a message dragged sideways is answered. */
pull($('msgs'),function(e){
  var w=has('swipe')&&e.target.closest('.mwrap');
  if(!w||w.dataset.pending||w.dataset.failed||['vo','call','timer','clear'].indexOf(w.dataset.type)>=0||isNaN(Number(w.dataset.id))||!mayWriteHere())return null;
  return e.target.closest('.vp-wave,video,input')?null:w;
},function(w){startReply(w.dataset.id)});
/* «برق»: a chat dragged sideways asks for how long to mute it. The same is in the menu of the chat. */
pull($('tgChatList'),function(e){return has('command')&&e.target.closest('.chat-item[data-chat]')},function(w){openMutePicker(w.dataset.chat)});

/* Hold: records while the finger is down and sends when it is lifted. Far from the button cancels, up keeps recording.
   A short tap still works as before: it starts a recording with «إلغاء» and «إرسال». */
var hold=null;
function holdSay(on){$('recBar').classList.toggle('sh-hold',on);document.querySelector('#recBar .rec-hint').textContent=on?'أفلت للإرسال، واسحب بعيدًا للإلغاء':'يسجّل…'}
function holdEnd(){if(!hold)return;clearTimeout(hold.t);if(hold.on)holdSay(false);hold=null}
$('mainActBtn').addEventListener('touchstart',function(e){
  holdEnd();
  if(!has('hold')||this.dataset.mode==='send'||this.dataset.idle!=='voice'||e.touches.length>1)return;
  var t=e.touches[0];
  hold={x:t.clientX,y:t.clientY,on:false,t:setTimeout(function(){hold.on=true;holdSay(true);startVoice()},250)};
},{passive:true});
$('mainActBtn').addEventListener('touchmove',function(e){
  if(!hold)return;
  var t=e.touches[0],dx=Math.abs(t.clientX-hold.x),up=hold.y-t.clientY;
  if(!hold.on){if(dx>12||Math.abs(up)>12)holdEnd();return}
  if(dx>=90){holdEnd();cancelVoiceIfRecording()}
  else if(up>=60)holdEnd();
},{passive:true});
$('mainActBtn').addEventListener('touchend',function(e){
  if(!hold)return;var on=hold.on;holdEnd();
  if(!on)return;
  if(e.cancelable)e.preventDefault();
  if(isRec)finishVoice(true);               /* not recording yet (the phone asked for permission): it goes on with its buttons */
},{passive:false});
$('mainActBtn').addEventListener('touchcancel',holdEnd,{passive:true});
$('mainActBtn').addEventListener('contextmenu',function(e){if(has('hold'))e.preventDefault()});

var lastW=window.innerWidth;
window.addEventListener('resize',function(){if(cur&&activeChat&&window.innerWidth!==lastW)draw();lastW=window.innerWidth});

/* ---------- 4. The editor: «تخصيص الأزرار» ---------- */
var ed=null,dr=null;
var PLACES=[
  {zone:P,pos:'leading',name:'قبل حقل الكتابة'},{zone:P,pos:'inFieldStart',name:'داخل الحقل، في أوله'},
  {zone:P,pos:'inFieldEnd',name:'داخل الحقل، في آخره'},{zone:P,pos:'trailing',name:'بعد حقل الكتابة'},
  {zone:H,name:'أعلى المحادثة'},{zone:C,name:'شريحة فوق حقل الكتابة'},{zone:D,name:'نافذة الأدوات +'},{zone:'out',name:'أدوات أخرى'}
];
var WHY={
  send:'زر الإرسال ثابت في مكانه.',more:'زر الأدوات + يبقى في صف الكتابة.',full:'لا مكان هنا. انقل زرًا منه أولًا.',
  guard:'زر الاتصال لا يجاور زر الإرسال، حتى لا يُضغط بالخطأ.',zone:'هذا الزر لا يعمل في هذا المكان.'
};
function q(id){return 'زر «'+TOOL[id].name+'»'}
function result(r,id){
  if(!r.ok)return WHY[r.why];
  if(r.effect==='swapped')return 'يتبادل المكان مع '+q(r.other);
  if(r.effect==='pushed')return 'وينتقل '+q(r.other)+' إلى نافذة الأدوات';
  return '';
}
function takeOut(l,id){var at=placeOf(l,id),r=remove(l,id);return r.ok&&at&&at.zone!==D?remove(r.layout,id):r}
function edit(chatId){
  if(!cur)return;
  var own=chatId&&ov.scopes['conversation:'+chatId];
  ed={chat:chatId,scope:own?'chat':'all',undo:[],say:'',bad:false};
  edLoad();
  var m=sheet('shEdit','تخصيص الأزرار','<div id="edBody"></div>'),old=modalHooks.shEdit;
  modalHooks.shEdit=function(){edDrop();ed=null;if(old)old()};
  if(!m.dataset.drag){m.dataset.drag='1';edListen(m)}
  edDraw();
}
function edLoad(){
  ed.layout=layoutNow(ed.scope==='chat'?ed.chat:null);ed.saved=clone(ed.layout);ed.undo=[];
  var w=$('activeChatBox').clientWidth||(window.innerWidth<760?window.innerWidth:window.innerWidth-370);
  ed.cap={row:rowRoom(w,scale()),head:headRoom(w,scale())};
}
function edTile(id,label){
  var t=TOOL[id],n=esc(t.name);
  return '<button type="button" class="ed-tile'+(t.locked?' lock':'')+(label?' wide':'')+'" data-sh="ask" data-a="'+esc(id)+'" data-id="'+esc(id)+'" aria-label="'+n+'">'+ic(t.icon)+(label?'<span>'+n+'</span>':'')+'</button>';
}
function edZone(z,pos,ids,label,cls){
  return '<div class="ed-zone '+(cls||'')+'" data-zone="'+z+'"'+(pos?' data-pos="'+pos+'"':'')+'>'+ids.map(function(id){return edTile(id,label)}).join('')+(label&&!ids.length?'<span class="ed-none">'+(z===C?'شرائح سريعة':'لا شيء هنا')+'</span>':'')+'</div>';
}
function edDraw(){
  var l=ed.layout,cp=l[P],idle=cp.primary.idle,box=$('edBody'),top=box.closest('.modal-card').scrollTop;
  function z(pos){return edZone(P,pos,cp[pos]||[],false)}
  box.innerHTML='<p class="look-hint">اسحب زرًا إلى مكان آخر، أو اضغط عليه لتختار مكانه.</p>'
    +'<div class="ed-chat"><div class="ed-h"><span class="ed-who"><i></i><i></i></span>'+edZone(H,'',l[H],false)+'</div>'
    +'<div class="ed-msgs"><i></i><i></i></div>'
    +edZone(C,'',l[C],true,'ed-chips')
    +'<div class="ed-row">'+z('leading')+'<div class="ed-field">'+z('inFieldStart')+'<span class="ed-txt">رسالتك</span>'+z('inFieldEnd')+'</div>'+z('trailing')
    +'<button type="button" class="ed-main" data-sh="askMain" aria-label="زر الإرسال: ماذا يفعل والحقل فارغ">'+ic(idle==='camera'?'camera':idle==='none'?'send':'mic',idle==='none'?'svg-ic flip-x':'svg-ic')+'</button></div></div>'
    +'<div class="shop-sub-h">نافذة الأدوات +</div>'+edZone(D,'',l[D],true,'ed-grid')
    +'<div class="shop-sub-h">أدوات أخرى</div>'+edZone('out','',unplaced(l),true,'ed-grid')
    +(ed.chat?'<div class="seg ed-scope" role="group" aria-label="لأي محادثة"><button type="button" data-sh="scope" data-a="all" class="'+(ed.scope==='all'?'on':'')+'" aria-pressed="'+(ed.scope==='all')+'">كل المحادثات</button><button type="button" data-sh="scope" data-a="chat" class="'+(ed.scope==='chat'?'on':'')+'" aria-pressed="'+(ed.scope==='chat')+'">هذه المحادثة فقط</button></div>':'')
    +'<button type="button" class="m-btn ghost full sm" data-sh="reset">أعد الترتيب الأصلي</button>'
    +'<div class="ed-foot"><div class="ed-say'+(ed.bad?' bad':'')+'" id="edSay" role="status" aria-live="polite">'+esc(ed.say)+'</div><div class="btn-pair">'
    +'<button type="button" class="m-btn" data-sh="save"'+(same(l,ed.saved)?' disabled':'')+'>حفظ</button>'
    +'<button type="button" class="m-btn tonal" data-sh="undo"'+(ed.undo.length?'':' disabled')+'>تراجع</button></div></div>';
  box.closest('.modal-card').scrollTop=top;
}
function edTell(txt,bad){ed.say=txt;ed.bad=!!bad;var s=$('edSay');if(s){s.textContent=txt;s.classList.toggle('bad',!!bad)}}
function edTry(id,t,name){
  var r=t.zone==='out'?takeOut(ed.layout,id):place(ed.layout,id,t,ed.cap);
  if(!r.ok){edTell(WHY[r.why],true);return false}
  if(same(r.layout,ed.layout))return false;
  ed.undo.push(ed.layout);if(ed.undo.length>40)ed.undo.shift();
  ed.layout=r.layout;ed.bad=false;
  ed.say=q(id)+': '+name+(result(r,id)?'، '+result(r,id):'')+'.';
  edDraw();
  var b=$('edBody').querySelector('[data-id="'+id+'"]');if(b)try{b.focus({preventScroll:true})}catch(e){}
  return true;
}
var EDIT={
  ask:function(id,e){
    if(dr&&dr.just&&Date.now()-dr.just<400)return;
    var at=placeOf(ed.layout,id);
    sheet('shMove','انقل '+q(id)+' إلى','<div class="timer-opts">'+PLACES.map(function(pl,i){
      var here=at?(at.zone===pl.zone&&(pl.zone!==P||at.pos===pl.pos)):pl.zone==='out';
      var r=here?null:pl.zone==='out'?takeOut(ed.layout,id):place(ed.layout,id,pl,ed.cap);
      var sub=here?'مكانه الآن':result(r,id);
      return '<button type="button" class="timer-opt'+(here?' on':'')+'" data-sh="put" data-a="'+id+'|'+i+'"'+(here||!r.ok?' disabled':'')+'><span class="to-dot"></span><span class="to-txt"><b>'+esc(pl.name)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span></button>';
    }).join('')+'</div>');
  },
  put:function(a){
    var x=a.split('|'),pl=PLACES[+x[1]];hideModal('shMove');edTry(x[0],{zone:pl.zone,pos:pl.pos},pl.name);
  },
  askMain:function(){
    var now=ed.layout[P].primary.idle;
    sheet('shMove','زر الإرسال والحقل فارغ','<div class="timer-opts">'+[['voice','تسجيل رسالة صوتية'],['camera','فتح الكاميرا'],['none','لا شيء']].map(function(x){
      return '<button type="button" class="timer-opt'+(now===x[0]?' on':'')+'" data-sh="idle" data-a="'+x[0]+'"><span class="to-dot"></span><span class="to-txt"><b>'+x[1]+'</b></span></button>'}).join('')+'</div>');
  },
  idle:function(a){
    hideModal('shMove');if(a===ed.layout[P].primary.idle)return;
    ed.undo.push(ed.layout);ed.layout=setIdle(ed.layout,a).layout;ed.say='تغيّر عمل زر الإرسال والحقل فارغ.';ed.bad=false;edDraw();
  },
  undo:function(){if(!ed.undo.length)return;ed.layout=ed.undo.pop();ed.say='رجعت خطوة.';ed.bad=false;edDraw()},
  reset:function(){
    var base=ed.scope==='chat'?resolve(cur,ov,ed.chat,['conversation:'+ed.chat]).layout:clone(cur.slots);
    if(same(base,ed.layout)){edTell('هذا هو الترتيب الأصلي.');return}
    ed.undo.push(ed.layout);ed.layout=base;ed.say='عاد الترتيب الأصلي. اضغط «حفظ» لتثبيته.';ed.bad=false;edDraw();
  },
  scope:function(a){if(a===ed.scope)return;ed.scope=a;ed.say='';edLoad();edDraw()},
  save:function(){
    var before=clone(ov),scope=ed.scope==='chat'?'conversation:'+ed.chat:'shell:'+cur.id;
    ov=saveEdit(ov,cur,scope,ed.layout,nowIso());saveOv();hideModal('shEdit');draw();
    toast('حُفظ ترتيب أزرارك ✓','ok',{action:'تراجع',onAction:function(){ov=before;saveOv();draw()}});
  }
};
/* Dragging: at once with a mouse; with a finger after a short press, so the window can still be scrolled. */
function edDrop(){if(!dr)return;clearTimeout(dr.t);if(dr.g&&dr.g.parentNode)dr.g.parentNode.removeChild(dr.g);if(dr.el)dr.el.classList.remove('lift');clearInterval(dr.roll);var j=dr.on?Date.now():0;dr=j?{just:j}:null}
function edLift(){
  dr.on=true;dr.el.classList.add('lift');
  dr.g=dr.el.cloneNode(true);dr.g.className+=' ed-ghost';dr.g.removeAttribute('data-id');document.body.appendChild(dr.g);
  try{if(navigator.vibrate&&dr.touch)navigator.vibrate(12)}catch(e){}
  var card=$('shEdit').querySelector('.modal-card');
  dr.roll=setInterval(function(){var r=card.getBoundingClientRect();if(dr.y<r.top+56)card.scrollTop-=9;else if(dr.y>r.bottom-120)card.scrollTop+=9},16);
  edFollow(dr.x,dr.y);
}
function edTarget(x,y){
  var el=document.elementFromPoint(x,y),z=el&&el.closest('.ed-zone');
  if(!z){var f=el&&el.closest('.ed-field');z=f?f.querySelector('[data-pos="inFieldEnd"]'):null}
  if(!z)return null;
  var t={zone:z.getAttribute('data-zone')},pos=z.getAttribute('data-pos');if(pos)t.pos=pos;
  var tiles=Array.prototype.filter.call(z.querySelectorAll('.ed-tile'),function(b){return b!==dr.el}),i;
  t.index=tiles.length;
  for(i=0;i<tiles.length;i++){
    var r=tiles[i].getBoundingClientRect(),mid=r.left+r.width/2;
    if(y<r.top||(y<r.bottom&&(rtl()?x>mid:x<mid))){t.index=i;break}
  }
  var on=el.closest('.ed-tile');if(on&&on!==dr.el)t.onto=on.getAttribute('data-id');
  t.name=PLACES.filter(function(p){return p.zone===t.zone&&(!t.pos||p.pos===t.pos)})[0].name;t.box=z;
  return t;
}
function edFollow(x,y){
  dr.x=x;dr.y=y;dr.g.style.transform='translate('+(x-26)+'px,'+(y-34)+'px)';
  var t=dr.to=edTarget(x,y);
  Array.prototype.forEach.call($('edBody').querySelectorAll('.ed-zone'),function(z){z.classList.remove('yes','no')});
  if(!t){edTell('');return}
  var r=t.zone==='out'?takeOut(ed.layout,dr.id):place(ed.layout,dr.id,t,ed.cap);
  t.box.classList.add(r.ok?'yes':'no');
  edTell(r.ok?t.name+(result(r,dr.id)?'، '+result(r,dr.id):''):WHY[r.why],!r.ok);
}
function edListen(m){
  m.addEventListener('pointerdown',function(e){
    var b=e.target.closest('.ed-tile');if(!b||e.button||!ed)return;
    edDrop();dr={id:b.getAttribute('data-id'),el:b,x:e.clientX,y:e.clientY,p:e.pointerId,touch:e.pointerType!=='mouse',on:false};
    if(dr.touch)dr.t=setTimeout(function(){if(dr&&!dr.on)edLift()},200);
  });
  document.addEventListener('pointermove',function(e){
    if(!dr||dr.just||e.pointerId!==dr.p)return;
    if(!dr.on){
      if(Math.abs(e.clientX-dr.x)+Math.abs(e.clientY-dr.y)<8)return;
      if(dr.touch){edDrop();return}
      edLift();
    }
    edFollow(e.clientX,e.clientY);
  });
  document.addEventListener('pointerup',function(e){
    if(!dr||dr.just||e.pointerId!==dr.p)return;
    var on=dr.on,t=dr.to,id=dr.id;edDrop();
    if(on&&t&&!edTry(id,t,t.name))edDraw();else if(on&&!t)edDraw();
  });
  document.addEventListener('pointercancel',function(){if(dr&&!dr.just)edDrop()});
  m.addEventListener('touchmove',function(e){if(dr&&dr.on&&e.cancelable)e.preventDefault()},{passive:false});
}

return {
  has:has,set:set,start:start,stop:stop,edit:function(){edit(null)},current:function(){return cur?cur.id:'original'},ready:ready,pick:pick,done:done,
  onReady:onReady,onTab:onTab,onChat:onChat,onType:onType,onMain:onMain,onList:onList,onFind:onFind,emptyList:emptyList,onRooms:onRooms,onLook:onLook,onBack:onBack,redraw:draw,
  picOff:picOff,picHTML:picHTML,onSent:onSent,wake:wake,
  /* for tools/shapes/check.js */
  engine:{TOOLS:TOOLS,SHAPES:SHAPES,READY:READY,PAGES:PAGES,resolve:resolve,normalize:normalize,repair:repair,fit:fit,place:place,remove:remove,setIdle:setIdle,saveEdit:saveEdit,keepRepaired:keepRepaired,placeOf:placeOf,unplaced:unplaced}
};
})();
