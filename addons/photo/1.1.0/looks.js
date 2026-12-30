/* What the photo editor has ready. Numbers and names only, so that more of it can come from the store one day without a new editor.
   What the numbers of a filter mean is in work.js (tone, drawn). */
export const LOOKS=[
  {id:'cinema',name:'سينمائي',con:1.1,r:[[0,2],[64,52],[128,129],[192,203],[255,252]],g:[[0,8],[64,64],[128,128],[192,193],[255,247]],b:[[0,28],[64,78],[128,128],[192,181],[255,231]],dark:.4},
  {id:'warm',name:'دافئ',sat:1.1,r:[[0,4],[128,145],[250,255]],g:[[0,0],[128,132],[250,255]],b:[[0,0],[128,113],[255,233]]},
  {id:'cold',name:'بارد',sat:1.02,r:[[0,0],[128,115],[255,238]],g:[[0,0],[128,132],[250,255]],b:[[0,10],[128,151],[250,255]]},
  {id:'old',name:'قديم',sat:.75,mix:[.62,.42,.16,10,.42,.54,.16,3,.30,.36,.34,-6],r:[[0,36],[128,150],[255,247]],g:[[0,25],[128,133],[255,233]],b:[[0,30],[128,108],[255,190]],dark:.38,grain:10},
  {id:'bw',name:'أبيض وأسود',sat:0,con:1.2,dark:.2,grain:6},
  {id:'neon',name:'نيون',glow:[[255,60,225],[40,225,255],[10,8,32],[26,20,46]]},
  {id:'cartoon',name:'كرتوني',flat:4,step:20,rich:1.35,line:[46,64,.82]}
];

/* edge: how wide a frame is at the top, the sides and the bottom, as a part of the shorter side. line: a thin line inside it
   [colour, how far from the edge, how thick], with stars in the corners. weave: the pattern of the Sadu */
export const FRAMES=[
  {id:'white',name:'أبيض',edge:[.045,.045,.045],ink:'#ffffff'},
  {id:'card',name:'صورة فورية',edge:[.055,.055,.2],ink:'#fbfaf6'},
  {id:'film',name:'سينما',edge:[.1,0,.1],ink:'#000000'},
  {id:'gold',name:'مذهّب',edge:[.075,.075,.075],ink:'#12294d',line:['#e3bd62',.052,.007]},
  {id:'sadu',name:'سدو',edge:[.13,0,.13],ink:'#8f1d22',weave:['#f4ead6','#17120f','#d9822b']}
];

export const INKS=[['#ffffff','أبيض'],['#111111','أسود'],['#ffd400','أصفر'],['#ff8a1f','برتقالي'],['#e8354a','أحمر'],['#f28cc0','وردي'],['#8b5cf6','بنفسجي'],['#1f7ae0','أزرق'],['#17a673','أخضر']];

/* Words for this moment. Ramadan and Eid by the calendar of Umm al-Qura, which can be a day away from the moon that people see. Only in Arabic: who reads the
   app in another language gets the time of the day */
export function wishes(now,arabic){
  const h=now.getHours();let l=h<4||h>=21?['تصبح على خير','ليلة سعيدة','مساء الخير']:h<11?['صباح الخير','يوم سعيد','صباح الورد']:h<16?['يومك سعيد','اشتقت لك','شكرًا لك']:['مساء الخير','اشتقت لك','مساء الورد'];
  if(!arabic)return l;
  if(now.getDay()===5&&h>=4&&h<21)l=['جمعة مباركة',...l];
  try{
    const p={};new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'numeric'}).formatToParts(now).forEach(x=>{p[x.type]=+x.value});
    if(p.month===9)l=['رمضان كريم',...l];else if(p.month===10&&p.day<4||p.month===12&&p.day>9&&p.day<14)l=['عيدكم مبارك','كل عام وأنتم بخير',...l];
  }catch(e){}     // a phone without that calendar
  return l;
}
export const MORE=['شكرًا لك','مبروك','يا هلا','اشتقت لك','كل عام وأنت بخير','الحمد لله'];

/* Six results at a time, as settings of the editor. wish: which of the words for this moment. or: what takes its place while the background cannot be taken
   out. offer: there it offers to bring what that needs */
export const SETS=[
  [{name:'أوضح',better:true},{wish:0,better:true,look:'cinema'},{name:'ملصق',cut:1,rim:47,offer:true,or:{name:'سينمائي',better:true,look:'cinema'}},{name:'كرتوني',look:'cartoon'},{name:'في الفضاء',cut:1,rim:34,back:'space',or:{name:'قديم',look:'old'}},{name:'نيون',look:'neon'}],
  [{name:'دافئ',better:true,look:'warm'},{wish:1,better:true,look:'cold'},{name:'ملصق متوهّج',cut:1,rim:30,glow:true,or:{name:'بارد',better:true,look:'cold'}},{name:'صورة فورية',better:true,look:'old',frame:'card'},{name:'بين الزهور',cut:1,rim:34,back:'sakura',or:{name:'مذهّب',better:true,frame:'gold'}},{name:'أبيض وأسود',look:'bw'}],
  [{name:'بإطار السدو',better:true,frame:'sadu'},{wish:2,better:true,look:'bw'},{name:'ملصق',cut:1,rim:47,wish:0,or:{name:'سينمائي',better:true,look:'cinema'}},{name:'سينما',look:'cinema',frame:'film'},{name:'على الكثبان',cut:1,rim:34,back:'dunes',or:{name:'دافئ',look:'warm',frame:'white'}},{name:'مذهّب',better:true,look:'warm',frame:'gold'}]
];

// The stickers of «ملصقاتي», out of its store (addons/mystickers), where nothing is written
const answer=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
export async function mine(){
  const q=indexedDB.open('ourchat_ax_mystickers');q.onupgradeneeded=()=>q.transaction.abort();     // there is none, and it is not for us to make it
  let d;try{d=await answer(q)}catch(e){return []}
  try{
    const get=(n,k)=>answer(k===undefined?d.transaction(n).objectStore(n).getAll():d.transaction(n).objectStore(n).get(k)),key=await get('meta','key'),out=[];if(await get('meta','who')!==me.user)return [];
    for(const x of (await get('list')).sort((a,b)=>b.at-a.at).slice(0,40)){
      const p=await get('pics',x.id);out.push(URL.createObjectURL(new Blob([await crypto.subtle.decrypt({name:'AES-GCM',iv:p.iv,additionalData:new TextEncoder().encode(x.id)},key,p.b)],{type:x.type})));
    }
    return out;
  }finally{d.close()}
}
