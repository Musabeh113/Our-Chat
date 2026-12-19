/* ===== نسخة احتياطية للمحادثات في جوجل درايف =====
   الملفات تُحفظ في درايف الشخص نفسه، والتطبيق يستطيع يرى فقط الملفات الذي هو سواها (drive.file). */
var DRIVE_CLIENT_ID='771544772082-c2kn7hhmhjb95had2vebgbc2kevq9qgj.apps.googleusercontent.com';
var DRIVE_SCOPE='https://www.googleapis.com/auth/drive.file';
var DRIVE_FOLDER_NAME='Our chat - نسخة احتياطية';
var driveToken=null,driveTokenExp=0,driveBusy=false;

function driveBackupAvailable(){return !!DRIVE_CLIENT_ID&&!!me&&!isGuestMode}
function driveLastKey(){return 'drive_last_'+(me?me.user:'')}
function refreshBackupUI(){
  var sec=$('backupSec');
  if(sec){
    if(!driveBackupAvailable())sec.classList.add('hidden');
    else{
      sec.classList.remove('hidden');
      var last=parseInt(lsGet(driveLastKey())||'0',10),st=$('backupStatus');
      if(st)st.textContent=last?('آخر نسخة: '+arDigits(new Date(last).toLocaleString(uiLocale(),{dateStyle:'medium',timeStyle:'short'}))):'لم تُنشئ نسخة حتى الآن';
      loadGis().catch(function(){});
    }
  }
  refreshOneDriveUI();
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
async function driveFetch(url,opts,retried,asText){
  var tok=await getDriveToken();
  opts=opts||{};opts.headers=Object.assign({},opts.headers||{},{Authorization:'Bearer '+tok});
  var r=await fetch(url,opts);
  if(r.status===401&&!retried){driveToken=null;return driveFetch(url,opts,true,asText)}
  if(!r.ok){var t='';try{t=await r.text()}catch(e){}var err=new Error('drive_'+r.status);err.status=r.status;err.body=t;throw err}
  return asText?r.text():r.json();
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
    // The copy in Drive is now locked with a password; get (or set) the key first.
    var keyInfo=await getDriveCryptoKey();
    if(!keyInfo)return; // the person cancelled the password step
    var f=buildBackupFiles(rows);
    var payload=JSON.stringify({kind:'ourchat-backup',v:1,at:new Date().toISOString(),account:{name:me.name||me.user,code:me.code},txt:f.txt,data:f.json});
    var enc=await E2E.encWithKey(keyInfo,payload);
    var folder=await driveFindOrCreateFolder();
    var base='محادثاتي '+me.code;
    // The .json holds the locked backup; the .txt becomes a short readme so no plaintext is left behind.
    await driveSaveFile(folder,base+'.json','application/json',enc);
    await driveSaveFile(folder,base+'.txt','text/plain',DRIVE_README);
    lsSet(driveLastKey(),String(Date.now()));
    refreshBackupUI();
    toast('حُفظت نسخة مشفّرة من رسائلك ('+arDigits(f.count)+') في جوجل درايف ✓','ok',{action:'افتح درايف',onAction:function(){window.open('https://drive.google.com/drive/folders/'+encodeURIComponent(folder),'_blank','noopener')}});
  }catch(e){
    var m=String(e&&e.message||'');
    if(e&&e.e2eLocked)toast('لم نحفظ النسخة، لأن هناك رسائل مشفرة مقفلة على هذا الجهاز وستُحفظ فارغة. افتحها أولًا وحاول مرة أخرى.','err',{action:'افتحها',onAction:openE2ESetup});
    else if(/popup_closed|access_denied|not_granted/.test(m))toast('لم تُحفظ النسخة لأنك لم تسمح لدرايف','err');
    else if(/popup_failed|popup/.test(m))toast('المتصفح منع نافذة جوجل، اضغط الزر مرة أخرى','err');
    else if(e&&e.status===403)toast('جوجل درايف غير مفعّل للتطبيق بعد، حاول لاحقًا','err');
    else if(/unsupported/.test(m))toast('جهازك لا يدعم التشفير، فلم أحفظ النسخة','err');
    else toast('لم أستطع حفظ النسخة، تأكد من الإنترنت وحاول مرة أخرى','err');
  }finally{
    driveBusy=false;if(lbl)lbl.textContent=orig;if(btn)btn.disabled=false;
  }
}

var DRIVE_README='هذه نسخة احتياطية مشفّرة من Our chat.\nلقراءتها: افتح تطبيق Our chat ← الإعدادات ← «استرجاع نسخة درايف»، واكتب كلمة سرّك.\nمن دون كلمة السر لا يمكن فتح النسخة، ولا نستطيع استرجاعها لك.';

/* The key that locks/opens the Drive backup = the E2EE key-backup password.
   If a key is already active on this device, reuse it with no prompt. Otherwise ask:
   enter the existing key-backup password, or set a new one (which also becomes the
   key backup, so the message key is backed up too). Cached for the session. */
async function getDriveCryptoKey(){
  if(window._driveKeyCache)return window._driveKeyCache;
  if(typeof E2E==='undefined'){toast('التشفير غير متاح الآن','err');return null}
  var bk=E2E.backupKey&&E2E.backupKey();
  if(bk){window._driveKeyCache=bk;return bk}
  var info=E2E.backupInfo&&E2E.backupInfo(),hasBk=!!(info&&info.has);
  if(hasBk){
    var ok=await uiDialog({title:'كلمة سر النسخة',html:'<label for="dbP">اكتب كلمة سرّ نسختك (نفس كلمة سر حفظ المفتاح)</label><input id="dbP" type="password" autocomplete="current-password" dir="auto">',okText:'تشفير وحفظ',cancelText:'رجوع',icon:'lock'});
    if(!ok)return null;
    var p=($('dbP')&&$('dbP').value||'').trim();
    if(p.length<8){toast('كلمة السر ٨ حروف أو أكثر','err');return null}
    var k=await E2E.keyFromPass(p);window._driveKeyCache=k;return k;
  }
  var ok2=await uiDialog({title:'اختر كلمة سرّ لنسختك',html:'<p style="margin:0 0 8px">ستُشفَّر نسختك في درايف بهذه الكلمة. من ينسَها لا يستطيع فتح النسخة، ولا نستطيع استرجاعها له.</p><label for="dbN1">كلمة السر (٨ حروف أو أكثر)</label><input id="dbN1" type="password" autocomplete="new-password" dir="auto"><label for="dbN2">اكتبها مرة أخرى</label><input id="dbN2" type="password" autocomplete="new-password" dir="auto">',okText:'حفظ',cancelText:'رجوع',icon:'lock'});
  if(!ok2)return null;
  var p1=($('dbN1')&&$('dbN1').value||'').trim(),p2=($('dbN2')&&$('dbN2').value||'').trim();
  if(p1.length<8){toast('كلمة السر ٨ حروف أو أكثر','err');return null}
  if(p1!==p2){toast('الكلمتان غير متطابقتين','err');return null}
  // Make it the key-backup password too, so the message key is backed up (best effort).
  if(E2E.saveBackup&&E2E.state&&E2E.state()==='ready'){
    try{await E2E.saveBackup(p1);var bk2=E2E.backupKey&&E2E.backupKey();if(bk2){window._driveKeyCache=bk2;return bk2}}catch(e){}
  }
  var k2=await E2E.keyFromPass(p1);window._driveKeyCache=k2;return k2;
}

function downloadLocalText(name,text){
  try{var b=new Blob([text],{type:'text/plain;charset=utf-8'}),a=document.createElement('a');
    a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},2000);return true;}catch(e){return false}
}

// Restore = fetch the Drive backup, decrypt it with the password, and hand back the readable transcript.
async function doDriveRestore(btn){
  if(driveBusy||!driveBackupAvailable())return;
  driveBusy=true;
  var lbl=btn&&btn.querySelector('span'),orig=lbl?lbl.textContent:'';
  if(lbl)lbl.textContent='جاري الفتح…';if(btn)btn.disabled=true;
  try{
    await getDriveToken();
    var folder=await driveFindOrCreateFolder();
    var base='محادثاتي '+me.code;
    var q="name='"+driveQ(base+'.json')+"' and '"+driveQ(folder)+"' in parents and trashed=false";
    var fl=await driveFetch('https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&q='+encodeURIComponent(q));
    if(!fl.files||!fl.files.length){toast('لا توجد نسخة في درايف بعد','');return}
    var content=await driveFetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(fl.files[0].id)+'?alt=media',{},false,true);
    var obj=null;try{obj=JSON.parse(content)}catch(e){}
    if(obj&&obj.kind==='drivebak'){
      var ok=await uiDialog({title:'كلمة سر النسخة',html:'<label for="drP">اكتب كلمة سرّ نسختك لفتحها</label><input id="drP" type="password" autocomplete="current-password" dir="auto">',okText:'افتح',cancelText:'رجوع',icon:'lock'});
      if(!ok)return;
      var p=($('drP')&&$('drP').value||'').trim();if(!p)return;
      var inner;try{inner=await E2E.decText(p,content)}catch(e){toast('كلمة السر غير صحيحة، أو الملف تالف','err');return}
      var data=null;try{data=JSON.parse(inner)}catch(e){}
      var txt=(data&&data.txt)||inner;
      downloadLocalText(base+'.txt',txt);
      toast('فُتحت النسخة وحُفظت على جهازك ✓','ok');
    }else if(obj&&obj.app==='Our chat'){
      // Old, unencrypted backup from before this update.
      downloadLocalText(base+'.json',content);
      toast('هذه نسخة قديمة غير مشفّرة، حُفظت على جهازك ✓','ok');
    }else{
      toast('تعذّر قراءة النسخة','err');
    }
  }catch(e){
    var m=String(e&&e.message||'');
    if(/popup_closed|access_denied|not_granted/.test(m))toast('لم نفتح النسخة لأنك لم تسمح لدرايف','err');
    else if(/popup/.test(m))toast('المتصفح منع نافذة جوجل، اضغط الزر مرة أخرى','err');
    else toast('تعذّر فتح النسخة، تأكد من الإنترنت وحاول مرة أخرى','err');
  }finally{
    driveBusy=false;if(lbl)lbl.textContent=orig;if(btn)btn.disabled=false;
  }
}

/* ===== نسخة احتياطية مشفّرة على OneDrive =====
   نفس الغلاف المشفّر وكلمة السر المستعملة لدرايف تماماً (getDriveCryptoKey + E2E).
   الملف يُحفظ في «مجلد التطبيق» الخاص على OneDrive (صلاحية Files.ReadWrite.AppFolder فقط،
   فلا يرى التطبيق بقية ملفاتك). يفعّل القسم فقط عند وضع ONEDRIVE_CLIENT_ID (معرّف علني، ليس سرّاً). */
var ONEDRIVE_CLIENT_ID='';   // ← معرّف تطبيق Microsoft (عام/public client). ضعه هنا لتفعيل نسخة OneDrive.
var OD_SCOPES=['Files.ReadWrite.AppFolder'];
var OD_AUTHORITY='https://login.microsoftonline.com/common';
var odToken=null,odTokenExp=0,odBusy=false,_odMsal=null,_odAccount=null;

function oneDriveAvailable(){return !!ONEDRIVE_CLIENT_ID&&!!me&&!isGuestMode}
function odLastKey(){return 'od_last_'+(me?me.user:'')}
function refreshOneDriveUI(){
  var sec=$('backupSecOd');if(!sec)return;
  if(!oneDriveAvailable()){sec.classList.add('hidden');return}
  sec.classList.remove('hidden');
  var last=parseInt(lsGet(odLastKey())||'0',10),st=$('odBackupStatus');
  if(st)st.textContent=last?('آخر نسخة: '+arDigits(new Date(last).toLocaleString(uiLocale(),{dateStyle:'medium',timeStyle:'short'}))):'لم تُنشئ نسخة حتى الآن';
}
function loadMsal(){
  return new Promise(function(res,rej){
    if(window.msal&&msal.PublicClientApplication)return res();
    loadScript(['https://alcdn.msftauth.net/browser/2.38.3/js/msal-browser.min.js','https://cdn.jsdelivr.net/npm/@azure/msal-browser@2.38.3/dist/msal-browser.min.js'],res,function(){rej(new Error('msal_load'))});
  });
}
function odMsal(){
  if(_odMsal)return Promise.resolve(_odMsal);
  return loadMsal().then(function(){
    _odMsal=new msal.PublicClientApplication({
      auth:{clientId:ONEDRIVE_CLIENT_ID,authority:OD_AUTHORITY,redirectUri:location.origin+location.pathname},
      cache:{cacheLocation:'localStorage'}
    });
    return _odMsal;
  });
}
async function getOdToken(){
  if(odToken&&Date.now()<odTokenExp-60000)return odToken;
  var pca=await odMsal();
  var req={scopes:OD_SCOPES},acct=_odAccount||(pca.getAllAccounts&&pca.getAllAccounts()[0]),r;
  if(acct){req.account=acct;try{r=await pca.acquireTokenSilent(req)}catch(e){r=await pca.acquireTokenPopup(req)}}
  else r=await pca.acquireTokenPopup(req);
  if(!r||!r.accessToken)throw new Error('od_not_granted');
  _odAccount=r.account;odToken=r.accessToken;
  odTokenExp=(r.expiresOn&&r.expiresOn.getTime)?r.expiresOn.getTime():(Date.now()+3300000);
  return odToken;
}
async function odFetch(url,opts,retried,asText){
  var tok=await getOdToken();
  opts=opts||{};opts.headers=Object.assign({},opts.headers||{},{Authorization:'Bearer '+tok});
  var r=await fetch(url,opts);
  if(r.status===401&&!retried){odToken=null;return odFetch(url,opts,true,asText)}
  if(r.status===404)return null;
  if(!r.ok){var t='';try{t=await r.text()}catch(e){}var err=new Error('od_'+r.status);err.status=r.status;err.body=t;throw err}
  return asText?r.text():r.json();
}
function odItemUrl(name){
  return 'https://graph.microsoft.com/v1.0/me/drive/special/approot:/'+encodeURIComponent(name)+':/content';
}
async function odSaveFile(name,mime,content){
  var blob=new Blob([content],{type:mime+';charset=utf-8'});
  return odFetch(odItemUrl(name),{method:'PUT',headers:{'Content-Type':mime+';charset=utf-8'},body:blob});
}
async function doOneDriveBackup(btn){
  if(odBusy||!oneDriveAvailable())return;
  odBusy=true;
  var lbl=btn&&btn.querySelector('span'),orig=lbl?lbl.textContent:'';
  if(lbl)lbl.textContent='جاري الحفظ…';if(btn)btn.disabled=true;
  try{
    await getOdToken();
    var rows=await collectBackupMessages();
    if(rows.some(function(m){return m._e2eFail||m._mkFail})){var le=new Error('e2e_locked');le.e2eLocked=true;throw le}
    var keyInfo=await getDriveCryptoKey();
    if(!keyInfo)return;
    var f=buildBackupFiles(rows);
    var payload=JSON.stringify({kind:'ourchat-backup',v:1,at:new Date().toISOString(),account:{name:me.name||me.user,code:me.code},txt:f.txt,data:f.json});
    var enc=await E2E.encWithKey(keyInfo,payload);
    var base='محادثاتي '+me.code;
    await odSaveFile(base+'.json','application/json',enc);
    await odSaveFile(base+'.txt','text/plain',DRIVE_README);
    lsSet(odLastKey(),String(Date.now()));
    refreshOneDriveUI();
    toast('حُفظت نسخة مشفّرة من رسائلك ('+arDigits(f.count)+') في OneDrive ✓','ok');
  }catch(e){
    var m=String(e&&e.message||'');
    if(e&&e.e2eLocked)toast('لم نحفظ النسخة، لأن هناك رسائل مشفرة مقفلة على هذا الجهاز وستُحفظ فارغة. افتحها أولًا وحاول مرة أخرى.','err',{action:'افتحها',onAction:openE2ESetup});
    else if(/user_cancelled|popup_window_error|access_denied|od_not_granted|interaction_in_progress/.test(m))toast('لم تُحفظ النسخة لأنك لم تُكمل تسجيل الدخول في Microsoft','err');
    else if(/msal_load/.test(m))toast('تعذّر تحميل مكوّن Microsoft، تأكد من الإنترنت وحاول مرة أخرى','err');
    else if(/unsupported/.test(m))toast('جهازك لا يدعم التشفير، فلم أحفظ النسخة','err');
    else toast('لم أستطع حفظ النسخة على OneDrive، تأكد من الإنترنت وحاول مرة أخرى','err');
  }finally{
    odBusy=false;if(lbl)lbl.textContent=orig;if(btn)btn.disabled=false;
  }
}
async function doOneDriveRestore(btn){
  if(odBusy||!oneDriveAvailable())return;
  odBusy=true;
  var lbl=btn&&btn.querySelector('span'),orig=lbl?lbl.textContent:'';
  if(lbl)lbl.textContent='جاري الفتح…';if(btn)btn.disabled=true;
  try{
    await getOdToken();
    var base='محادثاتي '+me.code;
    var content=await odFetch(odItemUrl(base+'.json'),{},false,true);
    if(content===null){toast('لا توجد نسخة في OneDrive بعد','');return}
    var obj=null;try{obj=JSON.parse(content)}catch(e){}
    if(obj&&obj.kind==='drivebak'){
      var ok=await uiDialog({title:'كلمة سر النسخة',html:'<label for="odrP">اكتب كلمة سرّ نسختك لفتحها</label><input id="odrP" type="password" autocomplete="current-password" dir="auto">',okText:'افتح',cancelText:'رجوع',icon:'lock'});
      if(!ok)return;
      var p=($('odrP')&&$('odrP').value||'').trim();if(!p)return;
      var inner;try{inner=await E2E.decText(p,content)}catch(e){toast('كلمة السر غير صحيحة، أو الملف تالف','err');return}
      var data=null;try{data=JSON.parse(inner)}catch(e){}
      var txt=(data&&data.txt)||inner;
      downloadLocalText(base+'.txt',txt);
      toast('فُتحت النسخة وحُفظت على جهازك ✓','ok');
    }else if(obj&&obj.app==='Our chat'){
      downloadLocalText(base+'.json',content);
      toast('هذه نسخة قديمة غير مشفّرة، حُفظت على جهازك ✓','ok');
    }else{
      toast('تعذّر قراءة النسخة','err');
    }
  }catch(e){
    var m=String(e&&e.message||'');
    if(/user_cancelled|popup_window_error|access_denied|od_not_granted|interaction_in_progress/.test(m))toast('لم نفتح النسخة لأنك لم تُكمل تسجيل الدخول في Microsoft','err');
    else if(/msal_load/.test(m))toast('تعذّر تحميل مكوّن Microsoft، تأكد من الإنترنت وحاول مرة أخرى','err');
    else toast('تعذّر فتح النسخة، تأكد من الإنترنت وحاول مرة أخرى','err');
  }finally{
    odBusy=false;if(lbl)lbl.textContent=orig;if(btn)btn.disabled=false;
  }
}
