/* ===== محرك الشطرنج القوي (المستوى الصعب) =====
   يعمل في عامل خلفي (Web Worker) لكي التطبيق ما يعلق وهو يفكّر.
   بحث متعمّق بالتدريج حتى يخلص الوقت (مع نافذة ضيقة حول النتيجة السابقة)، بحث الأكلات والكش، جدول مواقع محفوظة،
   ترتيب ذكي للحركات، تقليم الحركات الضعيفة، تقدير التبادل، تقييم فيه أمان الملك والأبراج المفتوحة، وكتاب افتتاحيات صغير.
   المدخل: { id, board: 8x8 ('P'..'k' أو ''), turn: 'w'|'b', castle: {wK,wQ,bK,bQ}, ep: {r,c}|null, ms, noise, game, book }
   game: رقم اللعبة، عشان المحرك يتذكر المواقع اللي صارت فيها ويتجنب التكرار وهو فائز.
   المخرج: { id, move: {fr,fc,tr,tc}, depth, score } */
(function(root){
'use strict';
var P=1,N=2,B=3,R=4,Q=5,K=6;
var CH={p:P,n:N,b:B,r:R,q:Q,k:K};
/* قيم القطع وجداول المواقع (PeSTO): وسط اللعب ونهايته، من جهة الأبيض، أول صف = الصف الثامن */
var MGV=[0,82,337,365,477,1025,0], EGV=[0,94,281,297,512,936,0], PH=[0,0,1,1,2,4,0];
var MG=[null,
[0,0,0,0,0,0,0,0,98,134,61,95,68,126,34,-11,-6,7,26,31,65,56,25,-20,-14,13,6,21,23,12,17,-23,-27,-2,-5,12,17,6,10,-25,-26,-4,-4,-10,3,3,33,-12,-35,-1,-20,-23,-15,24,38,-22,0,0,0,0,0,0,0,0],
[-167,-89,-34,-49,61,-97,-15,-107,-73,-41,72,36,23,62,7,-17,-47,60,37,65,84,129,73,44,-9,17,19,53,37,69,18,22,-13,4,16,13,28,19,21,-8,-23,-9,12,10,19,17,25,-16,-29,-53,-12,-3,-1,18,-14,-19,-105,-21,-58,-33,-17,-28,-19,-23],
[-29,4,-82,-37,-25,-42,7,-8,-26,16,-18,-13,30,59,18,-47,-16,37,43,40,35,50,37,-2,-4,5,19,50,37,37,7,-2,-6,13,13,26,34,12,10,4,0,15,15,15,14,27,18,10,4,15,16,0,7,21,33,1,-33,-3,-14,-21,-13,-12,-39,-21],
[32,42,32,51,63,9,31,43,27,32,58,62,80,67,26,44,-5,19,26,36,17,45,61,16,-24,-11,7,26,24,35,-8,-20,-36,-26,-12,-1,9,-7,6,-23,-45,-25,-16,-17,3,0,-5,-33,-44,-16,-20,-9,-1,11,-6,-71,-19,-13,1,17,16,7,-37,-26],
[-28,0,29,12,59,44,43,45,-24,-39,-5,1,-16,57,28,54,-13,-17,7,8,29,56,47,57,-27,-27,-16,-16,-1,17,-2,1,-9,-26,-9,-10,-2,-4,3,-3,-14,2,-11,-2,-5,2,14,5,-35,-8,11,2,8,15,-3,1,-1,-18,-9,10,-15,-25,-31,-50],
[-65,23,16,-15,-56,-34,2,13,29,-1,-20,-7,-8,-4,-38,-29,-9,24,2,-16,-20,6,22,-22,-17,-20,-12,-27,-30,-25,-14,-36,-49,-1,-27,-39,-46,-44,-33,-51,-14,-14,-22,-46,-44,-30,-15,-27,1,7,-8,-64,-43,-16,9,8,-15,36,12,-54,8,-28,24,14]];
var EG=[null,
[0,0,0,0,0,0,0,0,178,173,158,134,147,132,165,187,94,100,85,67,56,53,82,84,32,24,13,5,-2,4,17,17,13,9,-3,-7,-7,-8,3,-1,4,7,-6,1,0,-5,-1,-8,13,8,8,10,13,0,2,-7,0,0,0,0,0,0,0,0],
[-58,-38,-13,-28,-31,-27,-63,-99,-25,-8,-25,-2,-9,-25,-24,-52,-24,-20,10,9,-1,-9,-19,-41,-17,3,22,22,22,11,8,-18,-18,-6,16,25,16,17,4,-18,-23,-3,-1,15,10,-3,-20,-22,-42,-20,-10,-5,-2,-20,-23,-44,-29,-51,-23,-15,-22,-18,-50,-64],
[-14,-21,-11,-8,-7,-9,-17,-24,-8,-4,7,-12,-3,-13,-4,-14,2,-8,0,-1,-2,6,0,4,-3,9,12,9,14,10,3,2,-6,3,13,19,7,10,-3,-9,-12,-3,8,10,13,3,-7,-15,-14,-18,-7,-1,4,-9,-15,-27,-23,-9,-23,-5,-9,-16,-5,-17],
[13,10,18,15,12,12,8,5,11,13,13,11,-3,3,8,3,7,7,7,5,4,-3,-5,-3,4,3,13,1,2,1,-1,2,3,5,8,4,-5,-6,-8,-11,-4,0,-5,-1,-7,-12,-8,-16,-6,-6,0,2,-9,-9,-11,-3,-9,2,3,-1,-5,-13,4,-20],
[-9,22,22,27,27,19,10,20,-17,20,32,41,58,25,30,0,-20,6,9,49,47,35,19,9,3,22,24,45,57,40,57,36,-18,28,19,47,31,34,39,23,-16,-27,15,6,9,17,10,5,-22,-23,-30,-16,-16,-23,-36,-32,-33,-28,-22,-43,-5,-32,-20,-41],
[-74,-35,-18,-18,-11,15,4,-17,-12,17,14,17,17,38,23,11,10,17,23,15,20,45,44,13,-8,22,24,27,26,33,26,3,-18,-4,21,24,27,23,9,-11,-19,-3,11,21,23,16,7,-9,-27,-11,4,13,14,4,-5,-17,-53,-34,-21,-11,-28,-14,-24,-43]];

/* اللوح: 0x88، الخانة = صف*16 + عمود، الصف 0 فوق (جهة الأسود). الأبيض موجب والأسود سالب */
var bd=new Int8Array(128), side=1, cas=0, ep=-1, kSq=[0,0,0], ply=0;
var DN=[-33,-31,-18,-14,14,18,31,33], DB=[-17,-15,15,17], DR=[-16,-1,1,16], DK=[-17,-16,-15,-1,1,15,16,17];
/* هاش زوبريست بعددين 32 بت */
function rnd(){return (Math.random()*4294967296)>>>0}
var Z1=[],Z2=[],ZS1=rnd(),ZS2=rnd(),ZC1=[],ZC2=[],ZE1=[],ZE2=[];
for(var i=0;i<13*128;i++){Z1.push(rnd());Z2.push(rnd())}
for(i=0;i<16;i++){ZC1.push(rnd());ZC2.push(rnd())}
for(i=0;i<128;i++){ZE1.push(rnd());ZE2.push(rnd())}
var h1=0,h2=0;
function zi(pc,sq){return (pc+6)*128+sq}
function hashAll(){
  h1=0;h2=0;
  for(var s=0;s<128;s++){if(s&0x88)continue;var p=bd[s];if(p){h1^=Z1[zi(p,s)];h2^=Z2[zi(p,s)]}}
  if(side<0){h1^=ZS1;h2^=ZS2}
  h1^=ZC1[cas];h2^=ZC2[cas];
  if(ep>=0){h1^=ZE1[ep];h2^=ZE2[ep]}
}
/* حقوق التبييت: 1=أبيض قصير، 2=أبيض طويل، 4=أسود قصير، 8=أسود طويل */
var CASMASK=new Uint8Array(128);for(i=0;i<128;i++)CASMASK[i]=15;
CASMASK[0x74]=12;CASMASK[0x70]=13;CASMASK[0x77]=14;CASMASK[0x04]=3;CASMASK[0x00]=7;CASMASK[0x07]=11;

function attacked(sq,by){ /* هل الخانة sq مهددة من اللون by (1 أو -1) */
  var t,s,j,p;
  /* بيادق */
  if(by>0){s=sq+15;if(!(s&0x88)&&bd[s]===P)return true;s=sq+17;if(!(s&0x88)&&bd[s]===P)return true}
  else{s=sq-15;if(!(s&0x88)&&bd[s]===-P)return true;s=sq-17;if(!(s&0x88)&&bd[s]===-P)return true}
  for(j=0;j<8;j++){s=sq+DN[j];if(!(s&0x88)&&bd[s]===by*N)return true}
  for(j=0;j<8;j++){s=sq+DK[j];if(!(s&0x88)&&bd[s]===by*K)return true}
  for(j=0;j<4;j++){t=DB[j];s=sq+t;while(!(s&0x88)){p=bd[s];if(p){if(p===by*B||p===by*Q)return true;break}s+=t}}
  for(j=0;j<4;j++){t=DR[j];s=sq+t;while(!(s&0x88)){p=bd[s];if(p){if(p===by*R||p===by*Q)return true;break}s+=t}}
  return false;
}
function inCheck(c){return attacked(kSq[c>0?1:2],-c)}

/* الحركة رقم واحد: من | إلى<<7 | علم<<14. الأعلام: 1 أكل بالتجاوز، 2 تبييت، 3 ترقية لوزير، 4 خطوتين للبيدق */
function mv(f,t,fl){return f|(t<<7)|((fl||0)<<14)}
function genMoves(out,capsOnly){
  var n=0,c=side,s,t,j,p,d,a;
  for(s=0;s<128;s++){
    if(s&0x88){s+=7;continue}
    p=bd[s];if(!p||(p>0)!==(c>0))continue;
    a=p>0?p:-p;
    if(a===P){
      d=c>0?-16:16;t=s+d;
      var promo=(c>0&&(t>>4)===0)||(c<0&&(t>>4)===7);
      if(!(t&0x88)&&!bd[t]){
        if(promo)out[n++]=mv(s,t,3);
        else if(!capsOnly){out[n++]=mv(s,t);
          var st=(c>0&&(s>>4)===6)||(c<0&&(s>>4)===1);
          if(st&&!bd[t+d])out[n++]=mv(s,t+d,4)}
      }
      for(j=-1;j<=1;j+=2){t=s+d+j;if(t&0x88)continue;
        if(bd[t]&&(bd[t]>0)!==(c>0))out[n++]=mv(s,t,promo?3:0);
        else if(t===ep)out[n++]=mv(s,t,1)}
    }else if(a===N||a===K){
      var D=a===N?DN:DK;
      for(j=0;j<8;j++){t=s+D[j];if(t&0x88)continue;var q=bd[t];
        if(!q){if(!capsOnly)out[n++]=mv(s,t)}else if((q>0)!==(c>0))out[n++]=mv(s,t)}
      if(a===K&&!capsOnly){
        if(c>0&&s===0x74){
          if((cas&1)&&!bd[0x75]&&!bd[0x76]&&bd[0x77]===R&&!attacked(0x74,-1)&&!attacked(0x75,-1)&&!attacked(0x76,-1))out[n++]=mv(s,0x76,2);
          if((cas&2)&&!bd[0x73]&&!bd[0x72]&&!bd[0x71]&&bd[0x70]===R&&!attacked(0x74,-1)&&!attacked(0x73,-1)&&!attacked(0x72,-1))out[n++]=mv(s,0x72,2);
        }else if(c<0&&s===0x04){
          if((cas&4)&&!bd[0x05]&&!bd[0x06]&&bd[0x07]===-R&&!attacked(0x04,1)&&!attacked(0x05,1)&&!attacked(0x06,1))out[n++]=mv(s,0x06,2);
          if((cas&8)&&!bd[0x03]&&!bd[0x02]&&!bd[0x01]&&bd[0x00]===-R&&!attacked(0x04,1)&&!attacked(0x03,1)&&!attacked(0x02,1))out[n++]=mv(s,0x02,2);
        }
      }
    }else{
      var dirs=a===B?DB:(a===R?DR:DK),lim=dirs.length;
      for(j=0;j<lim;j++){d=dirs[j];t=s+d;
        while(!(t&0x88)){var q2=bd[t];
          if(!q2){if(!capsOnly)out[n++]=mv(s,t)}
          else{if((q2>0)!==(c>0))out[n++]=mv(s,t);break}
          t+=d}}
    }
  }
  return n;
}
/* تنفيذ الحركة والتراجع عنها */
var stCap=new Int8Array(512),stCas=new Uint8Array(512),stEp=new Int16Array(512),stH1=new Int32Array(512),stH2=new Int32Array(512);
function make(m){
  var f=m&127,t=(m>>7)&127,fl=m>>14,p=bd[f],cap=bd[t];
  stCap[ply]=cap;stCas[ply]=cas;stEp[ply]=ep;stH1[ply]=h1;stH2[ply]=h2;ply++;
  h1^=Z1[zi(p,f)];h2^=Z2[zi(p,f)];
  if(cap){h1^=Z1[zi(cap,t)];h2^=Z2[zi(cap,t)]}
  bd[f]=0;
  if(fl===1){var cs=t+(p>0?16:-16);h1^=Z1[zi(bd[cs],cs)];h2^=Z2[zi(bd[cs],cs)];bd[cs]=0}
  if(fl===3)p=p>0?Q:-Q;
  bd[t]=p;h1^=Z1[zi(p,t)];h2^=Z2[zi(p,t)];
  if(fl===2){var rf,rt;if(t===0x76){rf=0x77;rt=0x75}else if(t===0x72){rf=0x70;rt=0x73}else if(t===0x06){rf=0x07;rt=0x05}else{rf=0x00;rt=0x03}
    var rp=bd[rf];bd[rt]=rp;bd[rf]=0;h1^=Z1[zi(rp,rf)]^Z1[zi(rp,rt)];h2^=Z2[zi(rp,rf)]^Z2[zi(rp,rt)]}
  if(p===K)kSq[1]=t;else if(p===-K)kSq[2]=t;
  h1^=ZC1[cas];h2^=ZC2[cas];cas&=CASMASK[f]&CASMASK[t];h1^=ZC1[cas];h2^=ZC2[cas];
  if(ep>=0){h1^=ZE1[ep];h2^=ZE2[ep]}
  ep=fl===4?(f+t)>>1:-1;
  if(ep>=0){h1^=ZE1[ep];h2^=ZE2[ep]}
  side=-side;h1^=ZS1;h2^=ZS2;
}
function unmake(m){
  var f=m&127,t=(m>>7)&127,fl=m>>14;
  ply--;side=-side;
  var p=bd[t];if(fl===3)p=p>0?P:-P;
  bd[f]=p;bd[t]=stCap[ply];
  if(fl===1){bd[t+(p>0?16:-16)]=p>0?-P:P}
  if(fl===2){var rf,rt;if(t===0x76){rf=0x77;rt=0x75}else if(t===0x72){rf=0x70;rt=0x73}else if(t===0x06){rf=0x07;rt=0x05}else{rf=0x00;rt=0x03}
    bd[rf]=bd[rt];bd[rt]=0}
  if(p===K)kSq[1]=f;else if(p===-K)kSq[2]=f;
  cas=stCas[ply];ep=stEp[ply];h1=stH1[ply];h2=stH2[ply];
}
/* ===== التقييم (من جهة اللاعب اللي عليه الدور) =====
   قيم القطع ومواقعها، تركيب البيادق، درع البيادق قدام الملك، الأبراج في الأعمدة المفتوحة.
   (جرّبنا حساب حرية حركة كل قطعة وهجومها على الملك: أبطأ البحث وصار المحرك أضعف، فتركناه) */
var WPF=new Int8Array(10),BPF=new Int8Array(10),PCS=new Int16Array(40);
function shield(k,c){
  var r=k>>4,f=k&7,pen=0,ff,a,b;
  if(c>0){if(r<6)return -15}else{if(r>1)return -15}
  for(ff=f>0?f-1:0;ff<=(f<7?f+1:7);ff++){
    a=(r-c)*16+ff;b=(r-2*c)*16+ff;
    if(!(a&0x88)&&bd[a]===c*P)continue;
    if(!(b&0x88)&&bd[b]===c*P){pen-=8;continue}
    pen-=22;
    if(!(c>0?WPF:BPF)[ff+1])pen-=12; /* عمود مفتوح قدام الملك */
  }
  return pen;
}
function evaluate(){
  var mg=0,eg=0,ph=0,s,p,a,idx,wb=0,bb=0,wm=0,bm=0,wpn=0,bpn=0,np=0,wq=0,bq=0,f;
  WPF.fill(0);BPF.fill(0);
  for(s=0;s<128;s++){
    if(s&0x88){s+=7;continue}
    p=bd[s];if(!p)continue;
    a=p>0?p:-p;idx=p>0?((s>>4)*8+(s&7)):((7-(s>>4))*8+(s&7));
    var vm=MGV[a]+MG[a][idx],ve=EGV[a]+EG[a][idx];
    if(p>0){mg+=vm;eg+=ve;
      if(a===P){WPF[(s&7)+1]++;wpn++}
      else if(a!==K){wm+=MGV[a];if(a===B)wb++;if(a===Q)wq++;PCS[np++]=s}}
    else{mg-=vm;eg-=ve;
      if(a===P){BPF[(s&7)+1]++;bpn++}
      else if(a!==K){bm+=MGV[a];if(a===B)bb++;if(a===Q)bq++;PCS[np++]=s}}
    ph+=PH[a];
  }
  if(wb>=2){mg+=30;eg+=50}if(bb>=2){mg-=30;eg-=50}
  /* الأبراج في الأعمدة المفتوحة وفي الصف السابع */
  var wk=kSq[1],bk=kSq[2];
  for(var pi=0;pi<np;pi++){
    s=PCS[pi];p=bd[s];if(p!==R&&p!==-R)continue;var c=p>0?1:-1;
    f=(s&7)+1;var own=c>0?WPF[f]:BPF[f],opp=c>0?BPF[f]:WPF[f],mm=0,me=0;
    if(!own){if(!opp){mm+=25;me+=10}else{mm+=12;me+=6}}
    if(c>0&&(s>>4)===1&&(bk>>4)===0){mm+=20;me+=30}
    if(c<0&&(s>>4)===6&&(wk>>4)===7){mm+=20;me+=30}
    mg+=c*mm;eg+=c*me;
  }
  /* درع البيادق قدام الملك (وسط اللعب فقط) */
  if(bq||bm>=1000)mg+=shield(wk,1);
  if(wq||wm>=1000)mg-=shield(bk,-1);
  /* بيادق مكررة ومعزولة */
  for(f=1;f<=8;f++){
    if(WPF[f]>1){mg-=10*(WPF[f]-1);eg-=20*(WPF[f]-1)}
    if(BPF[f]>1){mg+=10*(BPF[f]-1);eg+=20*(BPF[f]-1)}
    if(WPF[f]&&!WPF[f-1]&&!WPF[f+1]){mg-=10;eg-=12}
    if(BPF[f]&&!BPF[f-1]&&!BPF[f+1]){mg+=10;eg+=12}
  }
  /* بيادق متقدمة بدون معارضة */
  for(s=0;s<128;s++){
    if(s&0x88){s+=7;continue}
    p=bd[s];if(p!==P&&p!==-P)continue;
    var cc=s&7,r=s>>4,passed=true,rr,x,dc;
    if(p===P){for(rr=r-1;rr>=0&&passed;rr--)for(dc=-1;dc<=1;dc++){x=cc+dc;if(x<0||x>7)continue;if(bd[rr*16+x]===-P){passed=false;break}}
      if(passed){var adv=6-r,bon=10+adv*adv*6;if(bd[s-16])bon>>=1;
        bon+=((Math.max(Math.abs((bk>>4)-(r-1)),Math.abs((bk&7)-cc))-Math.max(Math.abs((wk>>4)-(r-1)),Math.abs((wk&7)-cc)))*adv*2);
        eg+=bon;mg+=5+adv*4}}
    else{for(rr=r+1;rr<=7&&passed;rr++)for(dc=-1;dc<=1;dc++){x=cc+dc;if(x<0||x>7)continue;if(bd[rr*16+x]===P){passed=false;break}}
      if(passed){var adv2=r-1,bon2=10+adv2*adv2*6;if(bd[s+16])bon2>>=1;
        bon2+=((Math.max(Math.abs((wk>>4)-(r+1)),Math.abs((wk&7)-cc))-Math.max(Math.abs((bk>>4)-(r+1)),Math.abs((bk&7)-cc)))*adv2*2);
        eg-=bon2;mg-=5+adv2*4}}
  }
  if(ph>24)ph=24;
  var sc=((mg*ph)+(eg*(24-ph)))/24|0;
  /* في النهايات: اللي متقدم يدفع ملك الخصم للحافة ويقرّب ملكه */
  if(ph<=6&&Math.abs(sc)>200){
    var strong=sc>0?1:-1,wkk=kSq[strong>0?2:1],sk=kSq[strong>0?1:2];
    var cr=Math.max(3-(wkk>>4),(wkk>>4)-4),cf=Math.max(3-(wkk&7),(wkk&7)-4);
    var dist=Math.abs((wkk>>4)-(sk>>4))+Math.abs((wkk&7)-(sk&7));
    sc+=strong*((cr+cf)*12+(14-dist)*5);
  }
  /* تعادل غالبًا: الأقوى بلا بيادق وفرقه قطعة خفيفة أو أقل */
  if(sc>0&&!wpn&&wm-bm<=400)sc=sc>>3;
  else if(sc<0&&!bpn&&bm-wm<=400)sc=-((-sc)>>3);
  return (side>0?sc:-sc)+10;
}
/* تقدير تبادل القطع على خانة واحدة (SEE) */
function lva(sq,c){
  var s,j,t,p,best=-1,bv=99;
  if(c>0){s=sq+15;if(!(s&0x88)&&bd[s]===P)return s;s=sq+17;if(!(s&0x88)&&bd[s]===P)return s}
  else{s=sq-15;if(!(s&0x88)&&bd[s]===-P)return s;s=sq-17;if(!(s&0x88)&&bd[s]===-P)return s}
  for(j=0;j<8;j++){s=sq+DN[j];if(!(s&0x88)&&bd[s]===c*N)return s}
  for(j=0;j<4;j++){t=DB[j];s=sq+t;while(!(s&0x88)){p=bd[s];if(p){if(p===c*B){if(3<bv){bv=3;best=s}}else if(p===c*Q){if(5<bv){bv=5;best=s}}break}s+=t}}
  if(bv===3)return best;
  for(j=0;j<4;j++){t=DR[j];s=sq+t;while(!(s&0x88)){p=bd[s];if(p){if(p===c*R){if(4<bv){bv=4;best=s}}else if(p===c*Q){if(5<bv){bv=5;best=s}}break}s+=t}}
  if(best>=0)return best;
  for(j=0;j<8;j++){s=sq+DK[j];if(!(s&0x88)&&bd[s]===c*K)return s}
  return -1;
}
var SG=new Int32Array(40),SRS=new Int16Array(40),SRP=new Int8Array(40);
function see(m){
  var f=m&127,t=(m>>7)&127,fl=m>>14,pf=bd[f],c=pf>0?-1:1,d=0,nr=0,s;
  SG[0]=fl===1?VAL[P]:VAL[bd[t]>0?bd[t]:-bd[t]];
  var av=VAL[pf>0?pf:-pf];
  SRS[nr]=f;SRP[nr++]=pf;bd[f]=0;
  while(true){
    d++;SG[d]=av-SG[d-1];
    if(Math.max(-SG[d-1],SG[d])<0)break;
    s=lva(t,c);if(s<0)break;
    av=VAL[bd[s]>0?bd[s]:-bd[s]];SRS[nr]=s;SRP[nr++]=bd[s];bd[s]=0;c=-c;
    if(d>=38)break;
  }
  while(--d)SG[d-1]=-Math.max(-SG[d-1],SG[d]);
  while(nr--)bd[SRS[nr]]=SRP[nr];
  return SG[0];
}
/* جدول الحركات المحفوظة */
var TTSZ=1<<19,TTM=TTSZ-1,tK=new Uint32Array(TTSZ),tMv=new Int32Array(TTSZ),tSc=new Int32Array(TTSZ),tD=new Int8Array(TTSZ),tF=new Uint8Array(TTSZ),tA=new Uint8Array(TTSZ),age=0;
var MATE=30000,INF=32000;
var killers=[],hist=new Int32Array(128*128),nodes=0,stopAt=0,stopped=false,rep=[];
for(i=0;i<128;i++)killers.push([0,0]);
var VAL=[0,100,320,330,500,900,2000];
var LMR=[];for(i=0;i<64;i++){LMR.push(new Int8Array(64));for(var jj=1;jj<64;jj++)LMR[i][jj]=i?Math.floor(0.8+Math.log(i)*Math.log(jj)/2.3):0}
function scoreMoves(ms,n,sc,ttm,pl){
  for(var i=0;i<n;i++){var m=ms[i],t=(m>>7)&127,cp=bd[t],fl=m>>14;
    if(m===ttm)sc[i]=1e7;
    else if(cp||fl===1){var a=bd[m&127],vv=VAL[cp?(cp>0?cp:-cp):1],av=VAL[a>0?a:-a];
      sc[i]=(av<=vv||see(m)>=0)?2e6+vv*10-av:-1e6+vv*10-av} /* الأكلة الخاسرة آخر شي */
    else if(fl===3)sc[i]=1.9e6;
    else if(killers[pl][0]===m)sc[i]=8e5;
    else if(killers[pl][1]===m)sc[i]=7e5;
    else sc[i]=hist[(m&127)*128+t]}
}
function pick(ms,sc,n,i){var b=i;for(var j=i+1;j<n;j++)if(sc[j]>sc[b])b=j;if(b!==i){var t=ms[i];ms[i]=ms[b];ms[b]=t;t=sc[i];sc[i]=sc[b];sc[b]=t}return ms[i]}
var MB=[],SB=[];for(i=0;i<130;i++){MB.push(new Int32Array(256));SB.push(new Int32Array(256))}
function timeUp(){if((nodes&1023)===0&&Date.now()>stopAt)stopped=true;return stopped}
function qsearch(alpha,beta,pl){
  nodes++;if(timeUp())return 0;
  if(pl>=120)return evaluate();
  var chk=inCheck(side),stand=-INF,ms=MB[pl],sc=SB[pl],n,best;
  if(chk){n=genMoves(ms,false);best=-MATE+pl}
  else{
    stand=evaluate();
    if(stand>=beta)return stand;
    if(stand>alpha)alpha=stand;
    n=genMoves(ms,true);best=stand;
  }
  scoreMoves(ms,n,sc,0,pl);
  var legal=0;
  for(var i=0;i<n;i++){
    var m=pick(ms,sc,n,i);
    if(!chk){
      var cp=bd[(m>>7)&127];
      if((m>>14)!==3){
        if(cp&&stand+VAL[cp>0?cp:-cp]+200<alpha)continue; /* أكلة ما تفيد */
        if(sc[i]<0)continue; /* أكلة خاسرة */
      }
    }
    make(m);
    if(inCheck(-side)){unmake(m);continue}
    legal++;
    var v=-qsearch(-beta,-alpha,pl+1);
    unmake(m);
    if(stopped)return 0;
    if(v>best)best=v;
    if(v>=beta)return v;
    if(v>alpha)alpha=v;
  }
  return best;
}
function hasPieces(c){for(var s=0;s<128;s++){if(s&0x88){s+=7;continue}var p=bd[s]*c;if(p>1&&p<6)return true}return false}
function ttStore(ti,m,sc,d,fl,pl){
  if(tK[ti]===(h2>>>0)||tA[ti]!==age||d>=tD[ti]-1){
    if(sc>MATE-200)sc+=pl;else if(sc<-MATE+200)sc-=pl;
    if(!m&&tK[ti]===(h2>>>0))m=tMv[ti];
    tK[ti]=h2>>>0;tMv[ti]=m;tSc[ti]=sc;tD[ti]=d;tF[ti]=fl;tA[ti]=age}
}
function search(depth,alpha,beta,pl,canNull){
  var chk=inCheck(side);
  if(chk)depth++;
  if(depth<=0)return qsearch(alpha,beta,pl);
  nodes++;if(timeUp())return 0;
  if(pl>=110)return evaluate();
  if(pl>0){
    for(var ri=rep.length-3;ri>=0;ri-=2)if(rep[ri]===h1)return 0; /* تكرار = تعادل */
    if(alpha<-MATE+pl)alpha=-MATE+pl;if(beta>MATE-pl-1)beta=MATE-pl-1;if(alpha>=beta)return alpha;
  }
  var ti=h1&TTM,ttm=0,pv=beta-alpha>1;
  if(tK[ti]===(h2>>>0)){ttm=tMv[ti];
    if(pl>0&&!pv&&tD[ti]>=depth){var ts=tSc[ti],tf=tF[ti];
      if(ts>MATE-200)ts-=pl;else if(ts<-MATE+200)ts+=pl;
      if(tf===0||(tf===1&&ts>=beta)||(tf===2&&ts<=alpha))return ts}}
  var se=chk?-INF:evaluate();
  if(!pv&&!chk&&Math.abs(beta)<MATE-200){
    /* وضعنا أحسن بواضح من المطلوب: نكتفي */
    if(depth<=7&&se-80*depth>=beta)return se;
    /* وضعنا أسوأ بواضح: نشوف الأكلات بس */
    if(depth<=2&&se+260*depth<=alpha){var rv=qsearch(alpha,alpha+1,pl);if(rv<=alpha)return rv}
    /* حركة فارغة: حتى لو تركنا الدور للخصم وضعنا قوي، نقطع البحث */
    if(canNull&&depth>=3&&se>=beta&&hasPieces(side)){
      var R=3+((depth/6)|0)+Math.min(2,((se-beta)/200)|0);
      var oep=ep,oh1=h1,oh2=h2;
      if(ep>=0){h1^=ZE1[ep];h2^=ZE2[ep]}ep=-1;side=-side;h1^=ZS1;h2^=ZS2;rep.push(h1);
      var nv=-search(depth-1-R,-beta,-beta+1,pl+1,false);
      rep.pop();side=-side;ep=oep;h1=oh1;h2=oh2;
      if(stopped)return 0;
      if(nv>=beta)return nv>MATE-200?beta:nv;
    }
  }
  /* بحث تمهيدي إذا ما عندنا حركة محفوظة */
  if(!ttm&&pv&&depth>=6){search(depth-4,alpha,beta,pl,false);if(stopped)return 0;if(tK[ti]===(h2>>>0))ttm=tMv[ti]}
  var ms=MB[pl],sc=SB[pl],n=genMoves(ms,false);
  scoreMoves(ms,n,sc,ttm,pl);
  var best=-INF,bestM=0,legal=0,quiets=0,a0=alpha;
  var futile=!pv&&!chk&&depth<=3&&se+110+120*depth<=alpha;
  for(var i=0;i<n;i++){
    var m=pick(ms,sc,n,i);
    var cap=bd[(m>>7)&127]||(m>>14)===1,quiet=!cap&&(m>>14)!==3;
    /* أكلة خاسرة في عمق قليل: نتركها */
    if(!pv&&!chk&&legal&&cap&&depth<=4&&sc[i]<0&&see(m)<-90*depth)continue;
    make(m);
    if(inCheck(-side)){unmake(m);continue}
    legal++;
    var gives=inCheck(side);
    if(quiet){quiets++;
      if(legal>1&&!gives&&!chk&&!pv&&Math.abs(alpha)<MATE-200){
        if(futile||(depth<=4&&quiets>3+depth*depth)){unmake(m);continue}
      }
    }
    rep.push(h1);
    var v;
    if(legal===1)v=-search(depth-1,-beta,-alpha,pl+1,true);
    else{
      var red=0;
      if(depth>=3&&quiet&&!chk&&!gives){
        red=LMR[depth<63?depth:63][legal<63?legal:63];
        if(pv)red--;
        if(m===killers[pl][0]||m===killers[pl][1])red--;
        if(red<0)red=0;if(red>depth-2)red=depth-2;
      }
      v=-search(depth-1-red,-alpha-1,-alpha,pl+1,true);
      if(v>alpha&&red)v=-search(depth-1,-alpha-1,-alpha,pl+1,true);
      if(v>alpha&&v<beta)v=-search(depth-1,-beta,-alpha,pl+1,true);
    }
    rep.pop();unmake(m);
    if(stopped)return 0;
    if(v>best){best=v;bestM=m}
    if(v>alpha){alpha=v;
      if(alpha>=beta){
        if(quiet){if(killers[pl][0]!==m){killers[pl][1]=killers[pl][0];killers[pl][0]=m}hist[(m&127)*128+((m>>7)&127)]+=depth*depth}
        break}}
  }
  if(!legal)return chk?-MATE+pl:0;
  if(best===-INF)return alpha; /* كل الحركات تركناها */
  ttStore(ti,bestM,best,depth,best>=beta?1:(best<=a0?2:0),pl);
  return best;
}
/* كتاب افتتاحيات صغير: أول الحركات من افتتاحيات معروفة، عشان تكون قوية ومتنوعة */
var BOOK=[
'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7','e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6','e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7',
'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6','e2e4 e7e5 b1c3 g8f6 g1f3 b8c6','e2e4 e7e5 f1c4 g8f6 d2d3 c7c6','e2e4 e7e5 g1f3 d7d6 d2d4 g8f6',
'e2e4 e7e5 d2d4 e5d4 d1d4 b8c6','e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6','e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5',
'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6','e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7','e2e4 c7c5 c2c3 g8f6 e4e5 f6d5',
'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7','e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6','e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5',
'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5','e2e4 d7d5 e4d5 d8d5 b1c3 d5a5','e2e4 g7g6 d2d4 f8g7 b1c3 d7d6',
'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7','d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4','d2d4 g8f6 c2c4 e7e6 g1f3 d7d5 b1c3 f8e7',
'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8','d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8','d2d4 d7d5 g1f3 g8f6 c2c4 e7e6',
'd2d4 d7d5 c1f4 g8f6 e2e3 c7c5','d2d4 g8f6 g1f3 g7g6 g2g3 f8g7 f1g2 e8g8','d2d4 d7d5 e2e3 g8f6 g1f3 e7e6','d2d4 g8f6 c1g5 f6e4',
'c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5','c2c4 g8f6 b1c3 e7e6 e2e4 d7d5','c2c4 c7c5 g1f3 g8f6 b1c3 b8c6',
'g1f3 d7d5 g2g3 g8f6 f1g2 c7c6 e1g1 c8g4','g1f3 g8f6 c2c4 e7e6 g2g3 d7d5','b2b3 e7e5 c1b2 b8c6','f2f4 d7d5 g1f3 g8f6'];
var bookMap=null;
function bookKey(){var a=h1,b=h2;if(ep>=0){a^=ZE1[ep];b^=ZE2[ep]}return a+':'+(b>>>0)}
function sqOf(s){return (8-(s.charCodeAt(1)-48))*16+(s.charCodeAt(0)-97)}
function findMove(f,t){var ms=new Int32Array(256),n=genMoves(ms,false);for(var i=0;i<n;i++)if((ms[i]&127)===f&&((ms[i]>>7)&127)===t)return ms[i];return 0}
function buildBook(){
  bookMap={};
  var start=[['r','n','b','q','k','b','n','r'],['p','p','p','p','p','p','p','p'],['','','','','','','',''],['','','','','','','',''],['','','','','','','',''],['','','','','','','',''],['P','P','P','P','P','P','P','P'],['R','N','B','Q','K','B','N','R']];
  for(var l=0;l<BOOK.length;l++){
    load({board:start,turn:'w',castle:{wK:1,wQ:1,bK:1,bQ:1},ep:null});
    var mvs=BOOK[l].split(' ');
    for(var k=0;k<mvs.length;k++){
      var m=findMove(sqOf(mvs[k].slice(0,2)),sqOf(mvs[k].slice(2,4)));if(!m)break;
      var key=bookKey(),e=bookMap[key]||(bookMap[key]=[]);
      if(e.indexOf(m)<0)e.push(m);
      make(m);
    }
  }
}
var gameId=null,gameHist=[];
function load(o){
  bd.fill(0);
  for(var r=0;r<8;r++)for(var c=0;c<8;c++){var ch=o.board[r][c];if(!ch)continue;var a=CH[ch.toLowerCase()],v=ch===ch.toUpperCase()?a:-a;bd[r*16+c]=v;if(v===K)kSq[1]=r*16+c;if(v===-K)kSq[2]=r*16+c}
  side=o.turn==='w'?1:-1;
  var cs=o.castle||{};cas=(cs.wK?1:0)|(cs.wQ?2:0)|(cs.bK?4:0)|(cs.bQ?8:0);
  ep=o.ep?(o.ep.r*16+o.ep.c):-1;ply=0;hashAll();rep=[h1];
}
function rootSearch(d,alpha,beta,legalMs,rootSc){
  var curBest=0,curS=-INF,i,order=legalMs.slice();
  order.sort(function(x,y){return rootSc[y]-rootSc[x]});
  for(i=0;i<order.length;i++){
    var m=order[i];make(m);rep.push(h1);
    var v;
    if(i===0)v=-search(d-1,-beta,-alpha,1,true);
    else{v=-search(d-1,-alpha-1,-alpha,1,true);if(v>alpha&&v<beta&&!stopped)v=-search(d-1,-beta,-alpha,1,true)}
    rep.pop();unmake(m);
    if(stopped)break;
    rootSc[m]=v>alpha?v+100000:(i===0?v+50000:v); /* للترتيب في العمق الجاي */
    if(v>curS){curS=v;curBest=m}
    if(v>alpha)alpha=v;
    if(alpha>=beta)break;
  }
  return {m:curBest,s:curS};
}
function think(o){
  if(o.game!=null){if(o.game!==gameId){gameId=o.game;gameHist=[]}}else{gameId=null;gameHist=[]}
  if(o.book!==false&&!bookMap)buildBook();
  load(o);
  var rootKey=h1,ms=MB[0],n=genMoves(ms,false),legalMs=[],i;
  for(i=0;i<n;i++){make(ms[i]);if(!inCheck(-side))legalMs.push(ms[i]);unmake(ms[i])}
  if(!legalMs.length)return null;
  rep=gameHist.concat([h1]);
  function done(m,d,s){
    gameHist.push(rootKey);make(m);gameHist.push(h1);unmake(m);
    if(gameHist.length>300)gameHist=gameHist.slice(-300);
    return out(m,d,s);
  }
  if(legalMs.length===1)return done(legalMs[0],0,0);
  if(o.book!==false){var bk=bookMap[bookKey()];if(bk&&bk.length){var bm=bk[Math.floor(Math.random()*bk.length)];if(legalMs.indexOf(bm)>=0){nodes=0;return done(bm,0,0)}}}
  var budget=o.ms||1500,t0=Date.now();
  stopAt=t0+budget;stopped=false;nodes=0;age=(age+1)&255;
  for(i=0;i<hist.length;i++)hist[i]>>=3;
  for(i=0;i<128;i++){killers[i][0]=0;killers[i][1]=0}
  var rootSc={},isc=new Int32Array(256);scoreMoves(legalMs,legalMs.length,isc,0,0);for(i=0;i<legalMs.length;i++)rootSc[legalMs[i]]=isc[i];
  var bestM=legalMs[0],bestS=0,doneD=0,prevBest=0,stable=0;
  for(var d=1;d<=60;d++){
    var r,delta=30,alpha=-INF,beta=INF;
    if(d>=5&&Math.abs(bestS)<MATE-200){alpha=bestS-delta;beta=bestS+delta}
    while(true){
      r=rootSearch(d,alpha,beta,legalMs,rootSc);
      if(stopped)break;
      if(r.s<=alpha&&alpha>-INF){alpha=Math.max(-INF,r.s-delta);delta*=2;if(delta>500)alpha=-INF;continue}
      if(r.s>=beta&&beta<INF){bestM=r.m;beta=Math.min(INF,r.s+delta);delta*=2;if(delta>500)beta=INF;continue}
      break;
    }
    if(stopped){if(r&&r.m&&r.s>alpha&&r.s<beta&&r.s>bestS-30)bestM=r.m;break}
    bestM=r.m;bestS=r.s;doneD=d;
    if(bestM===prevBest)stable++;else stable=0;prevBest=bestM;
    if(Math.abs(bestS)>MATE-200&&d>=6)break;
    var el=Date.now()-t0;
    if(el>budget*(stable>=4?0.3:0.5))break; /* العمق الجاي ما بيخلص في الوقت */
  }
  /* تنويع اختياري (للمستويات الأسهل لو احتجناه): بين حركات قريبة من الأفضل */
  if(o.noise&&Math.abs(bestS)<MATE-200){
    var near=[];for(i=0;i<legalMs.length;i++){var v=rootSc[legalMs[i]];v=v>=100000?v-100000:(v>=50000?v-50000:v);if(legalMs[i]===bestM||v>=bestS-o.noise)near.push(legalMs[i])}
    if(near.length>1)bestM=near[Math.floor(Math.random()*near.length)];
  }
  return done(bestM,doneD,bestS);
}
function out(m,d,s){var f=m&127,t=(m>>7)&127;return {move:{fr:f>>4,fc:f&7,tr:t>>4,tc:t&7},depth:d,score:s,nodes:nodes}}
/* عدّ الحركات للفحص (perft) */
function perft(d){if(!d)return 1;var ms=new Int32Array(256),n=genMoves(ms,false),c=0;for(var i=0;i<n;i++){make(ms[i]);if(!inCheck(-side))c+=perft(d-1);unmake(ms[i])}return c}
var api={think:think,perft:function(o,d){load(o);return perft(d)}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof self!=='undefined'&&typeof self.postMessage==='function'&&typeof window==='undefined'){
  self.onmessage=function(e){var o=e.data||{};var r=null;try{r=think(o)}catch(err){r=null}self.postMessage({id:o.id,res:r})};
}
root.OurChessEngine=api;
})(typeof self!=='undefined'?self:this);
