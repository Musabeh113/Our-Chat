/* ===== نسخة احتياطية للمحادثات في جوجل درايف =====
   الملفات تُحفظ في درايف الشخص نفسه، والتطبيق يستطيع يرى فقط الملفات الذي هو سواها (drive.file). */
var DRIVE_CLIENT_ID='771544772082-c2kn7hhmhjb95had2vebgbc2kevq9qgj.apps.googleusercontent.com';
var DRIVE_SCOPE='https://www.googleapis.com/auth/drive.file';
var DRIVE_FOLDER_NAME='Our chat - نسخة احتياطية';
var driveToken=null,driveTokenExp=0,driveBusy=false;

function driveBackupAvailable(){return !!DRIVE_CLIENT_ID&&!!me&&!isGuestMode}
function driveLastKey(){return 'drive_last_'+(me?me.user:'')}
function refreshBackupUI(){
  var sec=$('backupSec');if(!sec)return;
  if(!driveBackupAvailable()){sec.classList.add('hidden');return}
  sec.classList.remove('hidden');
  var last=parseInt(lsGet(driveLastKey())||'0',10),st=$('backupStatus');
  if(st)st.textContent=last?('آخر نسخة: '+arDigits(new Date(last).toLocaleString(uiLocale(),{dateStyle:'medium',timeStyle:'short'}))):'لم تُنشئ نسخة حتى الآن';
  loadGis().catch(function(){});
}
function loadGis(){
  return new Promise(function(res,rej){
    if(window.google&&google.accounts&&google.accounts.oauth2)return res();
    loadScript(['https://accounts.google.com/gsi/client'],res,function(){rej(new Error('gis_load'))});
  });
}
function getDriveToken(){
  return new Promise(function(res,rej){
    if(driveToken&&Date.now()<driveTokenExp-60000)return res(driveToken);
    loadGis().then(function(){
      var tc=google.accounts.oauth2.initTokenClient({
        client_id:DRIVE_CLIENT_ID,scope:DRIVE_SCOPE,
        callback:function(r){
          if(r&&r.access_token&&google.accounts.oauth2.hasGrantedAllScopes(r,DRIVE_SCOPE)){
            driveToken=r.access_token;driveTokenExp=Date.now()+((+r.expires_in||3600)*1000);res(driveToken);
          }else rej(new Error((r&&r.error)||'not_granted'));
        },
        error_callback:function(e){rej(new Error((e&&e.type)||'popup'))}
      });
      tc.requestAccessToken({prompt:''});
    },rej);
  });
}
async function driveFetch(url,opts,retried){
  var tok=await getDriveToken();
  opts=opts||{};opts.headers=Object.assign({},opts.headers||{},{Authorization:'Bearer '+tok});
  var r=await fetch(url,opts);
  if(r.status===401&&!retried){driveToken=null;return driveFetch(url,opts,true)}
  if(!r.ok){var t='';try{t=await r.text()}catch(e){}var err=new Error('drive_'+r.status);err.status=r.status;err.body=t;throw err}
  return r.json();
}
function driveQ(s){return String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")}
async function driveFindOrCreateFolder(){
  var q="name='"+driveQ(DRIVE_FOLDER_NAME)+"' and mimeType='application/vnd.google-apps.folder' and trashed=false";
  var f=await driveFetch('https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&q='+encodeURIComponent(q));
  if(f.files&&f.files.length)return f.files[0].id;
  var c=await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:DRIVE_FOLDER_NAME,mimeType:'application/vnd.google-apps.folder'})});
  return c.id;
}
async function driveSaveFile(folderId,name,mime,content){
  var q="name='"+driveQ(name)+"' and '"+driveQ(folderId)+"' in parents and trashed=false";
  var f=await driveFetch('https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&q='+encodeURIComponent(q));
  var blob=new Blob([content],{type:mime+';charset=utf-8'});
  if(f.files&&f.files.length){
    return driveFetch('https://www.googleapis.com/upload/drive/v3/files/'+encodeURIComponent(f.files[0].id)+'?uploadType=media&fields=id',{method:'PATCH',headers:{'Content-Type':mime+';charset=utf-8'},body:blob});
  }
  var b='oc'+Date.now().toString(36);
  var body=new Blob(['--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name:name,parents:[folderId],mimeType:mime})+'\r\n--'+b+'\r\nContent-Type: '+mime+'; charset=UTF-8\r\n\r\n',blob,'\r\n--'+b+'--'],{type:'multipart/related; boundary='+b});
  return driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body:body});
}
function backupChatTitle(chatId){
  if(chatId===savedMessagesChatId())return 'رسائلي المحفوظة';
  if(chatId.indexOf('group_')===0){var gid=chatId.slice(6),g=myGroups.find(function(x){return String(x.id)===gid});return 'مجموعة: '+((g&&g.name)||'مجموعة')}
  var other=chatId.split('_').filter(function(c){return c!==me.code})[0]||'';
  return 'محادثة مع '+(namesByCode[other]||other);
}
function backupWho(u){return (me&&u===me.user)?'أنت':(namesByUser[u]||u||'')}
async function collectBackupMessages(){
  var ids=allMyChatIds(),all=[];
  for(var i=0;i<ids.length;i+=25){
    var part=ids.slice(i,i+25),from=0;
    while(true){
      var r=await db.from('messages').select('id,chat_id,from_user,text,msg_type,attachment_url,created_at,reactions').in('chat_id',part).order('id',{ascending:true}).range(from,from+999);
      if(r.error)throw r.error;
      var rows=r.data||[];
      if(typeof E2E!=='undefined')await E2E.openRows(rows);
      all=all.concat(rows);
      if(rows.length<1000)break;from+=1000;
    }
  }
  return all;
}
function buildBackupFiles(rows){
  var byChat={};rows.forEach(function(m){(byChat[m.chat_id]=byChat[m.chat_id]||[]).push(m)});
  var now=new Date(),chats=[];
  Object.keys(byChat).forEach(function(id){
    chats.push({id:id,title:backupChatTitle(id),messages:byChat[id].map(function(m){
      // A locked file: its link holds scrambled bytes, so the copy keeps the file's key with it.
      var o={at:m.created_at,from:m.from_user,from_name:backupWho(m.from_user),type:m.msg_type||'text',text:m.text||'',file:(m._mBase||m.attachment_url)||null,reactions:m.reactions||{}};
      if(m._mk)o.file_key={alg:'AES-256-GCM',key:m._mk.k,iv:m._mk.iv,aad:'ourchat-media1',type:m._mk.m};
      return o;
    })});
  });
  chats.sort(function(a,b){return a.title.localeCompare(b.title,'ar')});
  var json=JSON.stringify({app:'Our chat',version:1,exported_at:now.toISOString(),account:{name:me.name||me.user,code:me.code},chats:chats},null,1);
  var kind={image:'صورة',video:'فيديو',file:'ملف',voice:'رسالة صوتية',call:'مكالمة',story_reply:'رد على حالة'};
  var lines=['Our chat - نسخة احتياطية','الحساب: '+(me.name||me.user)+' ('+me.code+')','التاريخ: '+now.toLocaleString('ar'),''];
  chats.forEach(function(c){
    lines.push('==== '+c.title+' ====');
    c.messages.forEach(function(m){
      var t=new Date(m.at),ts=t.toLocaleDateString('en-CA')+' '+t.toTimeString().slice(0,5);
      var body=m.text;if(kind[m.type]&&m.type!=='call')body='['+kind[m.type]+(m.file?': '+m.file:'')+(m.file_key?' (مشفر)':'')+']'+(m.text&&m.type!=='voice'?' '+m.text:'');
      if(m.type==='call')body='['+kind.call+'] '+m.text;
      if(m.type==='clear')body='[مُسحت المحادثة عند الطرفين]';
      if(m.type==='timer')body='[الرسائل المختفية: '+(m.text==='86400'?'يوم':(m.text==='604800'?'أسبوع':'طفّيت'))+']';
      var rx=Object.keys(m.reactions||{}).map(function(k){return m.reactions[k]}).join('');
      lines.push('['+ts+'] '+m.from_name+': '+body+(rx?'  '+rx:''));
    });
    lines.push('');
  });
  return {json:json,txt:lines.join('\n'),count:rows.length};
}
async function doDriveBackup(btn){
  if(driveBusy||!driveBackupAvailable())return;
  driveBusy=true;
  var lbl=btn&&btn.querySelector('span'),orig=lbl?lbl.textContent:'';
  if(lbl)lbl.textContent='جاري الحفظ…';if(btn)btn.disabled=true;
  try{
    await getDriveToken();
    var rows=await collectBackupMessages();
    // A phone without the encryption key would save blanks over a good copy: stop instead.
    if(rows.some(function(m){return m._e2eFail||m._mkFail})){var le=new Error('e2e_locked');le.e2eLocked=true;throw le}
    // The copy in Drive is readable (not locked). Say so once, before the first copy with locked chats.
    var hasE2E=rows.some(function(m){return m._e2e});
    if(hasE2E&&!lsGet('ourchat_e2e_drive_ok_'+me.user)){
      var go=await uiConfirm('نسخة درايف غير مشفرة','ستُحفظ رسائلك المشفرة في درايف مفتوحة، أي أن أي شخص يدخل حساب جوجل الخاص بك يستطيع قراءتها. هل تكمل؟','احفظها',false,'lock');
      if(!go)return;
      lsSet('ourchat_e2e_drive_ok_'+me.user,'1');
    }
    var f=buildBackupFiles(rows);
    var folder=await driveFindOrCreateFolder();
    var base='محادثاتي '+me.code;
    await driveSaveFile(folder,base+'.txt','text/plain',f.txt);
    await driveSaveFile(folder,base+'.json','application/json',f.json);
    lsSet(driveLastKey(),String(Date.now()));
    refreshBackupUI();
    toast('حُفظت نسخة من رسائلك ('+arDigits(f.count)+') في جوجل درايف ✓','ok',{action:'افتح درايف',onAction:function(){window.open('https://drive.google.com/drive/folders/'+encodeURIComponent(folder),'_blank','noopener')}});
  }catch(e){
    var m=String(e&&e.message||'');
    if(e&&e.e2eLocked)toast('لم نحفظ النسخة، لأن هناك رسائل مشفرة مقفلة على هذا الجهاز وستُحفظ فارغة. افتحها أولًا وحاول مرة أخرى.','err',{action:'افتحها',onAction:openE2ESetup});
    else if(/popup_closed|access_denied|not_granted/.test(m))toast('لم تُحفظ النسخة لأنك لم تسمح لدرايف','err');
    else if(/popup_failed|popup/.test(m))toast('المتصفح منع نافذة جوجل، اضغط الزر مرة أخرى','err');
    else if(e&&e.status===403)toast('جوجل درايف غير مفعّل للتطبيق بعد، حاول لاحقًا','err');
    else toast('لم أستطع حفظ النسخة، تأكد من الإنترنت وحاول مرة أخرى','err');
  }finally{
    driveBusy=false;if(lbl)lbl.textContent=orig;if(btn)btn.disabled=false;
  }
}
