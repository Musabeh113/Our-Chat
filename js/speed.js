/* ===== سرعة التطبيق: تلقائي / عادي / الصاروخ =====
   الصاروخ يوقف الحركات والتأثيرات الثقيلة والخط الخاص لكي يمشي التطبيق أسرع على الجوالات البطيئة.
   الإعداد لهذا الجهاز فقط. الفحص الأول يصير في <head> قبل ما تنرسم الصفحة. */
var SPEED_KEY='ourchat_speed';
function getSpeedPref(){var v=lsGet(SPEED_KEY);return (v==='rocket'||v==='normal')?v:'auto'}
function speedIsSlowPhone(){return !!window.__slowPhone}
function isRocketMode(){return document.documentElement.classList.contains('rocket')}
/* شكل «برق» بلا حركات من أصله. من اختار «عادي» بنفسه تبقى له الحركات */
function shapeIsFast(){return document.documentElement.getAttribute('data-shape')==='barq'}
function applySpeed(){
  var p=getSpeedPref(),on=p==='rocket'||(p==='auto'&&(speedIsSlowPhone()||shapeIsFast()));
  document.documentElement.classList.toggle('rocket',on);
  var f=document.getElementById('fontMain');if(f&&!on&&f.media!=='all')f.media='all';
}
function setSpeedPref(v){
  if(v!=='rocket'&&v!=='normal')v='auto';
  if(v==='auto')lsDel(SPEED_KEY);else lsSet(SPEED_KEY,v);
  applySpeed();renderSpeedSection();
  if(typeof applyFx==='function'){applyFx();renderFxSection()}
  toast(isRocketMode()?'🚀 شغّلنا الصاروخ: بدون حركات، أسرع ما يكون':'✨ رجعنا كل الحركات والتأثيرات','ok');
}
var SPEED_OPTS=[
  {id:'auto',ic:'⚙️',name:'تلقائي',sub:'حسب هاتفك'},
  {id:'normal',ic:'✨',name:'عادي',sub:'كل الحركات'},
  {id:'rocket',ic:'🚀',name:'الصاروخ',sub:'أسرع ما يكون'}
];
function renderSpeedSection(){
  var row=$('speedRow');if(!row)return;
  var cur=getSpeedPref();
  row.innerHTML=SPEED_OPTS.map(function(o){
    return '<button type="button" class="speed-card'+(cur===o.id?' on':'')+'" onclick="setSpeedPref('+jsq(o.id)+')" aria-pressed="'+(cur===o.id)+'"><span class="sp-ic">'+o.ic+'</span><span class="sp-name">'+esc(o.name)+'</span><span class="sp-sub">'+esc(o.sub)+'</span></button>';
  }).join('');
  var n=$('speedNote');
  if(n){
    n.textContent=cur!=='auto'?'':shapeIsFast()?'شكل «برق» يشغّل الصاروخ تلقائيًا.':(speedIsSlowPhone()?'هاتفك بطيء قليلًا، فشغّلنا الصاروخ تلقائيًا.':'هاتفك سريع، فأبقينا كل الحركات.');
    n.classList.toggle('hidden',cur!=='auto');
  }
}
applySpeed();
