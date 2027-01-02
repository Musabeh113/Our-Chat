/* =========================================================
   Our chat — core: config, icons, helpers, UI primitives, boot, auth
   (Same database tables & columns as before — drop-in replacement)
   ========================================================= */
/* ثيم التطبيق المختار: نطبّقه قبل ما تنرسم الصفحة عشان ما يبان وميض */
(function(){try{var l=localStorage.getItem('ourchat_look_cur');if(!l)return;var d=document.documentElement;if(l.indexOf('legacy:')===0)d.setAttribute('data-app-theme',l.slice(7));else if(/^[a-z]+$/.test(l))d.setAttribute('data-look',l)}catch(e){}})();
/* شكل التطبيق المختار: نطبّقه أيضًا قبل الرسم. ملفه js/shapes.js لا يُحمَّل إلا لمن اختار شكلًا غير الأصلي */
(function(){try{var s=localStorage.getItem('ourchat_shape_cur');if(s&&/^[a-z]+$/.test(s)&&!/[?&]join=/.test(location.search))document.documentElement.setAttribute('data-shape',s)}catch(e){}})();
var SURL='https://ssernjzfqktyeatnwvwa.supabase.co';
var SKEY='sb_publishable_YD_REBJD6JwmfM0msnAEhQ_h9dUz4r2';
var VAPID_PUBLIC_KEY='BDrsmBNXPnQw3sGJxzbDwJ4eq9XCPfSx2gp_mjbERtuZk2TqzafxKmEWT0Hrt6uAyOeI_n1En8GXTbCmwrw4Rfs';

var GUEST_AVATAR="data:image/svg+xml;utf8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="#e6eefc"/><circle cx="60" cy="44" r="19" fill="#1a5fd0"/><path d="M25 100c0-19 15.5-31 35-31s35 12 35 31" fill="#1a5fd0"/></svg>');
var CALL_AVATAR="data:image/svg+xml;utf8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="34" fill="#1b8a3d"/><path d="M43.1 53.95a75.25 75.25 0 0032.95 32.95l11-11c1.35-1.35 3.35-1.8 5.1-1.2 5.6 1.85 11.65 2.85 17.85 2.85 2.75 0 5 2.25 5 5V100c0 2.75-2.25 5-5 5-46.95 0-85-38.05-85-85 0-2.75 2.25-5 5-5h17.5c2.75 0 5 2.25 5 5 0 6.25 1 12.25 2.85 17.85.55 1.75.15 3.7-1.25 5.1l-11 11z" transform="scale(0.62) translate(36, 36)" fill="#ffffff"/></svg>');

var ICE_SERVERS=[
  {urls:'stun:stun.l.google.com:19302'},
  {urls:'stun:stun1.l.google.com:19302'},
  {urls:'stun:stun2.l.google.com:19302'},
  {urls:'stun:stun.cloudflare.com:3478'},
  {urls:'turn:openrelay.metered.ca:80',username:'openrelayproject',credential:'openrelayproject'},
  {urls:'turn:openrelay.metered.ca:443',username:'openrelayproject',credential:'openrelayproject'},
  {urls:'turn:openrelay.metered.ca:443?transport=tcp',username:'openrelayproject',credential:'openrelayproject'},
  {urls:'turns:openrelay.metered.ca:443?transport=tcp',username:'openrelayproject',credential:'openrelayproject'}
];
var _iceRefreshed=false;
async function refreshDynamicIceServers(){
  if(_iceRefreshed)return;
  _iceRefreshed=true;
  try{
    var res=await db.functions.invoke('turn',{body:{}});
    var list=res&&res.data&&res.data.iceServers;
    // Keep only entries the browser can use; a bad or empty URL would make
    // RTCPeerConnection reject the whole list, so drop it and keep our fallback.
    var okUrl=function(x){return typeof x==='string'&&/^(stuns?|turns?):/i.test(x)};
    var good=Array.isArray(list)?list.filter(function(s){var u=s&&s.urls;return typeof u==='string'?okUrl(u):(Array.isArray(u)&&u.length>0&&u.every(okUrl))}):[];
    if(good.length)ICE_SERVERS=good.concat(ICE_SERVERS);
    else _iceRefreshed=false;
  }catch(e){_iceRefreshed=false}
}

var EMOJIS=['😀','😂','🤣','😍','🥰','😘','😊','🙂','😇','😎','🤩','🥳','🤔','😴','😔','😢','😭','😤','😡','🙏','🤲','👍','👎','👏','🙌','👌','✌️','🤝','💪','🫡','🫶','👋','❤️','🧡','💛','💚','💙','💜','🖤','💔','❤️‍🔥','💕','💯','✅','⭐','💫','🔥','🎉','🎂','🎁','🎈','🌹','🌺','💐','🌈','🌙','☀️','🌴','🕌','☕','🍰','🍕','🏆','📞'];

/* ---------- Icons (Material, Apache 2.0) ---------- */
var ICONS={
  expand:'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z',
  shrink:'M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z',
  games:'M21.58 16.09l-1.09-7.66A3.996 3.996 0 0016.53 5H7.47C5.48 5 3.79 6.46 3.51 8.43l-1.09 7.66C2.2 17.63 3.39 19 4.94 19c.68 0 1.32-.27 1.8-.75L9 16h6l2.25 2.25c.48.48 1.13.75 1.8.75 1.56 0 2.75-1.37 2.53-2.91zM11 11H9v2H8v-2H6v-1h2V8h1v2h2v1zm4-1c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm2 3c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z',
  volume:'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
  phone:'M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
  video:'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
  videoOff:'M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2L2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z',
  hangup:'M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 00-2.67-1.85.996.996 0 01-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z',
  mic:'M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z',
  micOff:'M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3L3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z',
  chat:'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z',
  forum:'M21 6h-2v9H6v2c0 .55.45 1 1 1h11l4 4V7c0-.55-.45-1-1-1zm-4 6V3c0-.55-.45-1-1-1H3c-.55 0-1 .45-1 1v14l4-4h10c.55 0 1-.45 1-1z',
  send:'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z',
  attach:'M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5a2.5 2.5 0 0 1 5 0v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5a2.5 2.5 0 0 0 5 0V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z',
  emoji:'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z',
  personAdd:'M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  people:'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  plus:'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  close:'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  replay:'M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8A5.87 5.87 0 0 1 6 12c0-3.31 2.69-6 6-6zm6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26z',
  check:'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  doneAll:'M18 7l-1.41-1.41-6.34 6.34 1.41 1.41L18 7zm4.24-1.41L11.66 16.17 7.48 12l-1.41 1.41L11.66 19l12-12-1.42-1.41zM.41 13.41L6 19l1.41-1.41L1.83 12 .41 13.41z',
  clock:'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  back:'M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z',
  bell:'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z',
  link:'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  copy:'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  share:'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z',
  trash:'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  play:'M8 5v14l11-7z',
  pause:'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
  download:'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
  help:'M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z',
  info:'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  eye:'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z',
  eyeOff:'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z',
  qr:'M9.5 6.5v3h-3v-3h3M11 5H5v6h6V5zm-1.5 9.5v3h-3v-3h3M11 13H5v6h6v-6zm6.5-6.5v3h-3v-3h3M19 5h-6v6h6V5zm-6 8h1.5v1.5H13V13zm1.5 1.5H16V16h-1.5v-1.5zM16 13h1.5v1.5H16V13zm-3 3h1.5v1.5H13V16zm1.5 1.5H16V19h-1.5v-1.5zM16 16h1.5v1.5H16V16zm1.5-1.5H19V16h-1.5v-1.5zm0 3H19V19h-1.5v-1.5zM22 7h-2V4h-3V2h5v5zm0 15v-5h-2v3h-3v2h5zM2 22h5v-2H4v-3H2v5zM2 2v5h2V4h3V2H2z',
  flip:'M20 4h-3.17L15 2H9L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-5 11.5V13H9v2.5L5.5 12 9 8.5V11h6V8.5l3.5 3.5-3.5 3.5z',
  image:'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
  file:'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  logout:'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
  login:'M11 7L9.6 8.4l2.6 2.6H2v2h10.2l-2.6 2.6L11 17l5-5-5-5zm9 12h-8v2h8c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-8v2h8v14z',
  camera:'M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z',
  timer:'M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5l-4-4V4h8v3.5l-4 4z',
  cloudOff:'M19.35 10.04C18.67 6.59 15.64 4 12 4c-1.48 0-2.85.43-4.01 1.17l1.46 1.46C10.21 6.23 11.08 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3 0 1.13-.64 2.11-1.56 2.62l1.45 1.45C23.16 18.16 24 16.68 24 15c0-2.64-2.05-4.78-4.65-4.96zM3 5.27l2.75 2.74C2.56 8.15 0 10.77 0 14c0 3.31 2.69 6 6 6h11.73l2 2L21 20.73 4.27 4 3 5.27zM7.73 10l8 8H6c-2.21 0-4-1.79-4-4s1.79-4 4-4h1.73z',
  checkCircle:'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  circle:'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z',
  arrowDown:'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
  screen:'M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.11-.9-2-2-2H4c-1.11 0-2 .89-2 2v10c0 1.1.89 2 2 2H0v2h24v-2h-4zm-7-3.53v-2.19c-2.78 0-4.61.85-6 2.72.56-2.67 2.11-5.33 6-5.87V7l4 3.73-4 3.74z',
  board:'M20 3H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h4.35L6.9 21h2.15l1.45-4h3l1.45 4h2.15l-1.45-4H20c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 12H4V5h16v10zM7.9 12.9c.9-2.5 1.9-3.6 2.7-3.4.9.2.2 2.7 1.8 3 1.3.2 2.2-1.2 4.1-3.6l-1.2-1c-1.5 1.9-2.2 2.9-2.6 2.8-.5-.1-.1-2.4-1.9-2.8-1.7-.4-3.1 1.3-4.3 4.5z',
  grid:'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
  more:'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  reply:'M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z',
  pin:'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z',
pinTop:'M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z',
edit:'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  missed:'M19.59 7L12 14.59 6.41 9H11V7H3v8h2v-4.59l7 7 9-9z',
  search:'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.11-.59 4.27-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  shield:'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
  mail:'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H4V8l8 5 8-5v10zm-8-7L4 6h16l-8 5z',
  sparkle:'M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z',
  lock:'M7 10V7a5 5 0 0 1 10 0v3h.5a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-6A2.5 2.5 0 0 1 6.5 10zm2 0h6V7a3 3 0 0 0-6 0zm3 3.2a1.7 1.7 0 0 0-.9 3.15V18h1.8v-1.65a1.7 1.7 0 0 0-.9-3.15z',
  key:'M15.5 2.5a6 6 0 0 0-5.7 7.9L3 17.2V21h3.8v-2.2H9v-2.2h2.2l2.4-2.4a6 6 0 1 0 1.9-11.7zm1.6 2.9a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8z',
  person:'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  flag:'M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z',
  heart:'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  heartLine:'M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55l-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z',
  trophy:'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0011 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 003.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z'
};
/* an arrow back points to where the page came from: the right in Arabic, the left in English and Amharic (css: .ic-back) */
function ic(n,cls){return '<svg class="'+(cls||'svg-ic')+(n==='back'?' ic-back':'')+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+(ICONS[n]||'')+'"/></svg>'}
function hydrateIcons(root){
  (root||document).querySelectorAll('i[data-ic]').forEach(function(el){
    var t=document.createElement('span');
    t.innerHTML=ic(el.getAttribute('data-ic'),el.getAttribute('data-c')||'svg-ic');
    el.parentNode.replaceChild(t.firstChild,el);
  });
}
var SVG_PHONE=ic('phone'),SVG_HANGUP=ic('hangup'),SVG_MIC=ic('mic'),SVG_MIC_OFF=ic('micOff'),SVG_CAM=ic('video'),SVG_CAM_OFF=ic('videoOff');

/* ---------- State ---------- */
var currentAccessToken=null;
var db,me,myFriends=[],myGroups=[],namesByCode={},namesByUser={},realNamesByCode={},realNamesByUser={},nicknamesByCode={},friendEmojisByCode={},framesByCode={},userByCode={},codeByUser={},lastSeenByCode={},onlineCodes={},avatarsByCode={},deletedCodes={};
var currentTab='chats',activeChat=null,activeIsGroup=false,activeIsAssistant=false,activeGrpId=null,activeFCode=null,selectedProfileCode=null,pendingInviteGrpId=null,pendingInviteKind='invite';
var subs=[],msgSub=null,globalMsgSub=null,unreadByChat={},unreadAt={},chatMeta={},presenceCh=null,presenceTimer=null,uiStatusTimer=null,ctxMsg=null;
var mediaRec=null,audioChunks=[],isRec=false,recStarting=false,recStream=null,recTimer=null,recStartTs=0,recSendOnStop=false,recMime='',recChat=null;
var pc=null,localStream=null,globalCallCh=null,peerCallCh=null,peerChReady=false,peerSigQueue=[],inCall=false,activeCallPeerCode=null,isVideoCall=false,micMuted=false,camOff=false;
var callConnected=false,callAccepted=false,callStartTs=0,callTimerInt=null,callNoAnswerTimer=null,callLogId=null,callLogBase='',callIsOutgoing=false,callEndReason='';
var ringTimer=null,vibTimer=null;
var resetTargetUser='',resetVerifiedCode='';
var qrStream=null,qrScanAnim=null;
var isGuestMode=false,guestAuthId='',guestSessionId='',guestAssignedName='',guestGrpCode='',guestGrpObj=null,guestKnockCh=null,guestKnockTimer=null,guestEntered=false,guestWaitSlowTimer=null;
var pendingGuestKnock=null,approvedGuestsMap={},rejectedGuestsMap={},tempRoomChannels={},tempExpiryTimer=null;
var roomCallCh=null,roomLocalStream=null,roomPcs={},roomPeerNames={},inRoomCall=false,roomMicMuted=false,roomCamOn=false,roomSelfPeerId='',roomAnnounceTimer=null;
var pendingJoinCode=null,memberKnocking=false,bootRetryFn=null,isNewUser=false,deferredInstall=null;

/* ---------- Small helpers ---------- */
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
// Only web links (https) and the phone's own temporary files open; anything else (javascript: and the like) is dropped
/* The photo window of Android gives Chrome some photos that it cannot read, now this one and now that one (Chromium 40123366). It opens only for a
   field that asks for pictures and videos alone, so such a field asks for one thing more when it is pressed: the camera and the files open instead,
   and what they give can be read. Not for the field that opens the camera by itself (capture), and only on Android: an iPhone makes its photos into
   JPEG by itself when a field asks for pictures alone. */
if(/Android/i.test(navigator.userAgent))document.addEventListener('click',function(e){
  var f=e.target;
  if(f&&f.type==='file'&&!f.hasAttribute('capture')&&/^((image|video)\/[^,]+(,|$))+$/.test(f.accept))f.accept+=',application/x-our-chat';
},true);
function safeUrl(u){u=String(u==null?'':u).trim();return /^(https:\/\/|blob:)/i.test(u)?u:''}
function isTooMany(r){var e=r&&r.error;return !!e&&/too_many/.test(String(e.message||e))}
function jsq(s){return esc(JSON.stringify(String(s==null?'':s)))}
function hashStr(s){s=String(s||'');var h=0;for(var i=0;i<s.length;i++){h=((h<<5)-h+s.charCodeAt(i))|0}return Math.abs(h)}
function normDigits(s){return String(s==null?'':s).replace(/[٠-٩]/g,function(d){return String(d.charCodeAt(0)-0x660)}).replace(/[۰-۹]/g,function(d){return String(d.charCodeAt(0)-0x6F0)})}
/* The app's language (ar, en or am). Numbers are Arabic-Indic only in Arabic. */
var UI_LANG=(function(){var l=null;try{l=localStorage.getItem('ui_lang')}catch(e){}return (l==='en'||l==='am')?l:'ar'})();
function uiLocale(){return UI_LANG==='en'?'en-US':(UI_LANG==='am'?'am-ET':'ar-EG')}
function arDigits(s){if(UI_LANG!=='ar')return String(s);return String(s).replace(/[0-9]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.charAt(+d)})}
function fmtDur(sec){sec=Math.max(0,Math.round(sec||0));var h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;return (h?h+':'+(m<10?'0':''):'')+m+':'+(s<10?'0':'')+s}
function parseDur(t){var m=String(t||'').match(/^(\d+):(\d{2})(?:␟fx␟[a-z]{2,10})?$/);return m?(parseInt(m[1],10)*60+parseInt(m[2],10)):0}
function sameId(a,b){return String(a)===String(b)}
function isIOS(){return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
function isStandalone(){try{return window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){return false}}
function isTouch(){try{return window.matchMedia('(hover: none)').matches}catch(e){return false}}
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function lsDel(k){try{localStorage.removeItem(k)}catch(e){}}
function isCallCode(code){return !!(code&&String(code).indexOf('CALL-')===0)}
function isGuestName(u){return /^Guest\s+\d+$/i.test(String(u||''))}
/* What people see for a member of a group. In the data a guest is "Guest 3"; people see the name that he wrote at the door (guest_names in the group's
   row). Nobody proved that name, so the word guest always goes with it. The "Guest 3" of another group is somebody else, so the group is always asked:
   the one that is given, or the one whose chat is open. */
function chatGroup(chatId){var id=String(chatId||'');return id.indexOf('group_')===0&&myGroups.find(function(g){return String(g.id)===id.slice(6)})||null}
function guestSays(n,g){var o=isGuestName(n)&&g&&g.guest_names;return o&&typeof o[n]==='string'?o[n]:''}
function shownName(n,g){var s=guestSays(n,g===undefined?chatGroup(activeChat):g);return s?s+' ('+appWords('ضيف')+')':namesByUser[n]||n||''}
function randCode(n){var a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',b=new Uint8Array(n),o='';(window.crypto||window.msCrypto).getRandomValues(b);for(var i=0;i<n;i++)o+=a[b[i]%a.length];return o}
function gc(){return 'GRP-'+randCode(10)}
function maskEmail(em){var p=String(em||'').split('@');if(p.length<2)return em;return p[0].slice(0,2)+'•••@'+p[1]}

/* ---------- Time ---------- */
var _tf=null,_tfLoc='';
function fmtTime(iso){
  try{var d=new Date(iso);if(isNaN(d.getTime()))return '';
    var loc=uiLocale();if(!_tf||_tfLoc!==loc){_tf=new Intl.DateTimeFormat(loc,{hour:'numeric',minute:'2-digit'});_tfLoc=loc}
    return _tf.format(d);
  }catch(e){return ''}
}
/* People's words can run the other way from the screen: an Arabic message on an English page, or an English one on an Arabic page.
   wordsDir gives 'rtl' or 'ltr' then, by their first letter, and '' when both run the same way, so nothing on the page changes. */
function wordsDir(s){
  var m=String(s||'').match(/\p{L}/u);if(!m)return '';
  var d=/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.test(m[0])?'rtl':'ltr';
  return d===(UI_LANG==='ar'?'rtl':'ltr')?'':d;
}
function dirAttr(s){var d=wordsDir(s);return d?' dir="'+d+'"':''}
function listSep(){return UI_LANG==='ar'?'، ':UI_LANG==='am'?'፣ ':', '}     // between the names in a list
/* The app's own words where the translator can't reach them: a shared invitation, a phone notification,
   a name that stands in for a person. A line with a link in it stays as it is. */
function appWords(s){
  if(UI_LANG==='ar'||typeof i18nText!=='function')return s;
  return String(s).split('\n').map(function(l){
    if(/https?:\/\//.test(l))return l;
    var r=null;try{r=i18nText(l)}catch(e){}
    return r==null?l:r;
  }).join('\n');
}
function setWords(el,s){el.textContent=s;var d=wordsDir(s);if(d)el.setAttribute('dir',d);else el.removeAttribute('dir')}
function startOfDay(d){var x=new Date(d);x.setHours(0,0,0,0);return x.getTime()}
function dayDiff(iso){return Math.round((startOfDay(new Date())-startOfDay(new Date(iso)))/86400000)}
function dayKeyOf(row){var d=new Date(row&&row.created_at);return isNaN(d.getTime())?'':d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate()}
function dayLabel(iso){
  var d=new Date(iso);if(isNaN(d.getTime()))return '';
  var diff=dayDiff(iso);
  if(diff===0)return 'اليوم';
  if(diff===1)return 'أمس';
  try{
    if(diff>1&&diff<7)return d.toLocaleDateString(uiLocale(),{weekday:'long'});
    var o={day:'numeric',month:'long'};if(d.getFullYear()!==new Date().getFullYear())o.year='numeric';
    return d.toLocaleDateString(uiLocale(),o);
  }catch(e){return ''}
}
function fmtListTime(iso){
  if(!iso)return '';
  var diff=dayDiff(iso);
  if(diff===0)return fmtTime(iso);
  if(diff===1)return 'أمس';
  try{
    var d=new Date(iso);
    if(diff>1&&diff<7)return d.toLocaleDateString(uiLocale(),{weekday:'long'});
    return d.toLocaleDateString(uiLocale(),{day:'numeric',month:'short'});
  }catch(e){return ''}
}

/* ---------- Avatars (photo or a friendly letter) ---------- */
var AV_PALETTE=[['#d6e4ff','#1a4fa8'],['#ffe2c4','#944a00'],['#d6f1de','#17703a'],['#ffd9d6','#a3271c'],['#eadcff','#6230b0'],['#cff0f0','#0f6a6d'],['#fff0b8','#755600'],['#ffdcec','#9c2459']];
var _avCache={};
function initialOf(name){
  var s=String(name||'').trim();if(!s)return '؟';
  if(/^ال/.test(s)&&s.length>3)s=s.slice(2);
  var ch=Array.from(s)[0]||'؟';
  return ch.toUpperCase();
}
function letterAvatar(name,seed,square){
  var key=(square?'g|':'p|')+name+'|'+seed;
  if(_avCache[key])return _avCache[key];
  var pal=AV_PALETTE[hashStr(String(seed||name))%AV_PALETTE.length];
  var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="'+(square?34:60)+'" fill="'+pal[0]+'"/>'
    +'<text x="60" y="60" dy=".36em" text-anchor="middle" font-family="Tahoma,Segoe UI,Geeza Pro,Noto Sans Arabic,Arial,sans-serif" font-size="54" font-weight="700" fill="'+pal[1]+'">'+esc(initialOf(name))+'</text></svg>';
  var url='data:image/svg+xml;utf8,'+encodeURIComponent(svg);
  _avCache[key]=url;
  return url;
}
var FRAME_STYLES=[
  {id:'none',label:'بدون إطار'},
  {id:'emerald',label:'زمردي'},
  {id:'gold',label:'دائرة ذهبية'},
  {id:'swords',label:'سيوف'},
  {id:'fire',label:'نار'},
  {id:'stars',label:'نجوم'},
  {id:'ice',label:'جليدي'},
  {id:'lightning',label:'برق'},
  {id:'moon',label:'هلال'},
  {id:'rose',label:'ورود'},
  {id:'neon',label:'نيون'},
  {id:'ocean',label:'أمواج'},
  {id:'sunset',label:'غروب'},
  {id:'rainbow',label:'ملوّن'},
  {id:'hearts',label:'قلوب'},
  {id:'royal',label:'ملكي'},
  {id:'diamond',label:'ألماس'},
  {id:'butterfly',label:'فراشات'},
  {id:'galaxy',label:'مجرة'},
  {id:'shield',label:'درع الفارس'},
  {id:'champion',label:'البطل'}
];
var VALID_FRAMES={};
FRAME_STYLES.forEach(function(x){VALID_FRAMES[x.id]=1});
function isCustomFrameUrl(s){
  if(typeof s!=='string'||s.indexOf('url:')!==0)return false;
  var u=s.slice(4).trim();
  return /^https?:\/\/\S+$/i.test(u)&&u.length<=900;
}
function customFrameUrlOf(s){return isCustomFrameUrl(s)?s.slice(4).trim():''}
function normalizeFrameStyle(s){
  if(typeof s!=='string')return 'none';
  s=s.trim();
  if(VALID_FRAMES[s])return s;
  if(isCustomFrameUrl(s))return 'url:'+s.slice(4).trim();
  return 'none';
}
function getFrameStyle(code){
  if(!code)return 'none';
  var f=framesByCode[code];
  if(!f&&me&&me.code===code)f=me.frame_style;
  return normalizeFrameStyle(f);
}
function frameClass(code){
  var f=getFrameStyle(code);
  if(f==='none')return '';
  if(isCustomFrameUrl(f))return ' av-framed frame-custom';
  return ' av-framed frame-'+f;
}
function frameOverlayHTML(code){
  var u=customFrameUrlOf(getFrameStyle(code));
  if(!u)return '';
  return '<img class="av-frame-img" src="'+esc(u)+'" alt="" onerror="this.remove()">';
}
function applyFrameToEl(el,code){
  if(!el)return;
  Array.prototype.slice.call(el.classList).forEach(function(cl){
    if(cl==='av-framed'||cl.indexOf('frame-')===0)el.classList.remove(cl);
  });
  var oldImg=el.querySelector(':scope > .av-frame-img');
  if(oldImg)oldImg.remove();
  var f=getFrameStyle(code);
  if(f==='none')return;
  if(isCustomFrameUrl(f)){
    el.classList.add('av-framed','frame-custom');
    var img=document.createElement('img');
    img.className='av-frame-img';
    img.alt='';
    img.src=f.slice(4).trim();
    img.onerror=function(){img.remove()};
    el.appendChild(img);
  }else{
    el.classList.add('av-framed','frame-'+f);
  }
}
function getOriginalAvatar(code){
  if(code&&avatarsByCode[code])return avatarsByCode[code];
  if(!code||String(code).indexOf('GUEST-')===0)return GUEST_AVATAR;
  return letterAvatar(namesByCode[code]||'؟',code,false);
}
function getAvatar(code){
  if(code&&(!me||code!==me.code)&&nicknamesByCode[code]&&nicknamesByCode[code].custom_avatar_url)return nicknamesByCode[code].custom_avatar_url;
  return getOriginalAvatar(code);
}
function avatarForUser(u){
  if(isGuestName(u))return GUEST_AVATAR;
  var c=codeByUser[u];
  if(c)return getAvatar(c);
  return letterAvatar(namesByUser[u]||u,u,false);
}
function groupAvatar(g){
  if(!g)return letterAvatar('م','grp',true);
  if(isCallCode(g.code))return CALL_AVATAR;
  return letterAvatar(g.name||'مجموعة','g'+g.id,true);
}
function fallbackAvatarAttr(name,seed,square){
  return ' onerror="this.onerror=null;this.src='+esc(JSON.stringify(letterAvatar(name,seed,square)))+'"';
}
var SENDER_COLORS=['#1a5fd0','#b3530a','#17803d','#c0322a','#7440c8','#0f7a7d','#8a6300','#b02a68'];
function senderColor(u){
  var c=SENDER_COLORS[hashStr(u)%SENDER_COLORS.length];
  try{if(window.matchMedia('(prefers-color-scheme: dark)').matches){
    var dark=['#86b2ff','#ffb36b','#7fd69a','#ff8f86','#c3a3ff','#6fd6d8','#f0cc6b','#ff8fbf'];return dark[hashStr(u)%dark.length];
  }}catch(e){}
  return c;
}

/* ---------- Toasts ---------- */
function toast(msg,type,opts){
  opts=opts||{};
  var w=$('toastWrap');if(!w)return function(){};
  var t=document.createElement('div');
  t.className='toast'+(type?' '+type:'');
  t.setAttribute('role',type==='err'?'alert':'status');
  var icn=opts.icon||(type==='ok'?'checkCircle':type==='err'?'info':'');
  if(icn)t.insertAdjacentHTML('beforeend','<span class="t-ic">'+ic(icn,'svg-ic-sm')+'</span>');
  var s=document.createElement('span');s.className='toast-txt';if(opts.html)s.innerHTML=opts.html;else s.textContent=msg;t.appendChild(s);
  var done=false,tm=null;
  function remove(){if(done)return;done=true;clearTimeout(tm);t.classList.add('out');setTimeout(function(){if(t.parentNode)t.parentNode.removeChild(t)},220)}
  if(opts.action){
    var b=document.createElement('button');b.type='button';b.className='toast-act';b.textContent=opts.action;
    b.onclick=function(e){e.stopPropagation();remove();try{if(opts.onAction)opts.onAction()}catch(x){}};
    t.appendChild(b);
  }
  t.onclick=function(){if(swiped){swiped=false;return}try{if(opts.onClick)opts.onClick()}catch(x){}remove()};
  /* A finger moves it aside, to the right or to the left, and past a third of its width (or with a quick flick) it goes that way.
     Less than that and it comes back. While the finger is on it, it does not go away by itself. An up or down move is left to the page. */
  var pid=null,sx=0,sy=0,dx=0,t0=0,drag=false,swiped=false,left=0,life=opts.ms||(opts.action?6500:3400),endAt=Date.now()+life;
  t.style.touchAction='pan-y';
  function again(){if(done)return;clearTimeout(tm);endAt=Date.now()+Math.max(1500,left);tm=setTimeout(remove,endAt-Date.now())}
  function fling(dir){
    if(done)return;done=true;clearTimeout(tm);
    t.style.transition='transform .2s ease-out,opacity .2s';t.style.transform='translateX('+dir*(t.offsetWidth+40)+'px)';t.style.opacity='0';
    setTimeout(function(){   // the ones under it move up into its place, not in one jump
      t.style.transition='height .16s,padding .16s,margin .16s';t.style.height=t.offsetHeight+'px';t.style.overflow='hidden';
      t.offsetHeight;t.style.height='0';t.style.paddingTop=t.style.paddingBottom='0';t.style.marginBottom='-8px';
      setTimeout(function(){if(t.parentNode)t.parentNode.removeChild(t)},180);
    },200);
  }
  t.addEventListener('pointerdown',function(e){
    if(done||pid!==null||e.button>0||(e.target.closest&&e.target.closest('.toast-act')))return;
    pid=e.pointerId;sx=e.clientX;sy=e.clientY;dx=0;t0=Date.now();drag=false;swiped=false;left=endAt-Date.now();clearTimeout(tm);
  });
  t.addEventListener('pointermove',function(e){
    if(e.pointerId!==pid)return;
    var x=e.clientX-sx,y=e.clientY-sy;
    if(!drag){
      if(Math.abs(x)<8&&Math.abs(y)<8)return;
      if(Math.abs(y)>=Math.abs(x)){pid=null;again();return}
      drag=true;swiped=true;try{t.setPointerCapture(pid)}catch(_){}
      t.style.transition='none';t.style.animation='none';
    }
    dx=x;t.style.transform='translateX('+dx+'px)';t.style.opacity=String(Math.max(.25,1-Math.abs(dx)/(t.offsetWidth||300)));
  });
  function lift(e){
    if(e.pointerId!==pid)return;pid=null;
    if(!drag){again();return}
    var w0=t.offsetWidth||300,v=Math.abs(dx)/Math.max(1,Date.now()-t0);
    if(Math.abs(dx)>w0/3||(Math.abs(dx)>40&&v>.5))fling(dx>0?1:-1);
    else{t.style.transition='transform .18s ease-out,opacity .18s';t.style.transform='';t.style.opacity='';again()}
    if(e.type==='pointercancel')swiped=false;
  }
  t.addEventListener('pointerup',lift);t.addEventListener('pointercancel',lift);
  var win=!!document.querySelector('.modal-backdrop.on');
  w.classList.toggle('on-win',win);w.classList.toggle('in-chat',!win&&$('app').classList.contains('in-chat'));
  w.appendChild(t);
  while(w.children.length>3)w.removeChild(w.firstChild);
  tm=setTimeout(remove,life);
  return remove;
}

/* ---------- The strip above everything ----------
   What should stay in sight on every screen and in every chat: words, the time left to a moment, and where and when that is. An add-on asks
   for it (addons/prayer: the time left to Maghrib) and says what comes next. When the moment is there it says «done», for as long as «stay».
   It is kept on the phone, so it is there at once when the app opens again (showApp). */
var stripT=null,stripTick=function(){};
function stripKey(){return 'ourchat_strip_'+(me?me.user:'')}
function showStrip(s){
  var b=$('topStrip'),k=b.children,since=Date.now(),said='';
  clearTimeout(stripT);stripTick=function(){};
  b.classList.toggle('hidden',!s);document.documentElement.classList.toggle('has-strip',!!s);
  if(!s){lsDel(stripKey());return}
  lsSet(stripKey(),JSON.stringify(s));
  b.dataset.by=s.by;k[2].textContent=s.where;k[3].textContent=s.at;
  stripTick=function(){
    clearTimeout(stripT);
    var now=Date.now(),left=s.to-now,late=-left-s.stay,x=Math.ceil(left/1000),two=function(n){return (n<10?':0':':')+n},w=left<=0&&late<=60000?s.done:s.words;
    if(late>60000&&now-since>8000){showStrip();return}     // nobody said what comes next
    if(said!==w){said=w;k[0].textContent=w}
    k[1].textContent=left>0?arDigits(Math.floor(x/3600)+two(Math.floor(x/60)%60)+two(x%60)):'';
    if(document.visibilityState==='visible')stripT=setTimeout(stripTick,left>0?left%1000+5:1000);
  };
  stripTick();
}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')stripTick()});

/* ---------- History layers: the phone's back button closes things instead of leaving the app ----------
   Each thing that is open has a step of its own in the browser's history. When one is closed with a tap its step goes too, and the browser takes a
   moment for that. A step made in that moment would be lost, and the next back would leave the app, so what is opened meanwhile waits for its step. */
var uiLayers=[],stepsToMake=0,stepsToDrop=0,dropTimer=null,onTheWayBack=null;
function makeStep(n){try{history.pushState({dl:n},'')}catch(e){}}
function pushLayer(name){
  if(hasLayer(name))return;
  uiLayers.push(name);
  if(stepsToDrop)stepsToDrop--;     // the step of what has just closed does for this one
  else if(onTheWayBack)stepsToMake++;
  else makeStep(uiLayers.length);
}
function dropLayer(name){
  var i=uiLayers.lastIndexOf(name);if(i<0)return;
  uiLayers.splice(i,1);
  if(stepsToMake){stepsToMake--;return}
  stepsToDrop++;
  if(!dropTimer&&!onTheWayBack)dropTimer=setTimeout(dropSteps,0);
}
function dropSteps(){
  var n=stepsToDrop;dropTimer=null;stepsToDrop=0;if(!n)return;
  onTheWayBack=setTimeout(stepsDropped,2000);     // in case the browser never says that it is there
  history.go(-n);
}
function stepsDropped(){
  clearTimeout(onTheWayBack);onTheWayBack=null;
  for(;stepsToMake;stepsToMake--)makeStep(uiLayers.length-stepsToMake+1);
  dropSteps();
}
window.addEventListener('popstate',function(){
  if(onTheWayBack){stepsDropped();return}
  var top=uiLayers.pop();if(!top)return;
  closeLayerUI(top);
});
/* The faces, or the menu of a message: they have no step of their own */
function closeSmall(){
  if(!$('emojiPanel').classList.contains('hidden')){hideEmoji();return true}
  if(!$('ctxMenu').classList.contains('hidden')){$('ctxMenu').classList.add('hidden');return true}
}
/* Android's own back button, in a browser that asks the page first (CloseWatcher). With nothing open, the first back only says that another one leaves.
   It also takes someone whom an alert brought straight to a chat back to the list: Chrome skips the steps of a page that was not touched yet. */
function watchBack(){
  new CloseWatcher().onclose=function(){
    var top=uiLayers[uiLayers.length-1];
    if((!top||top==='chat')&&closeSmall()){watchBack();return}
    if(top){watchBack();history.back();return}
    toast('اضغط رجوع مرة أخرى للخروج','',{ms:2500});setTimeout(watchBack,2500);
  };
}
if(window.CloseWatcher&&/Android/.test(navigator.userAgent))watchBack();
function closeLayerUI(name){
  if(name==='chat')closeChat(true);
  else if(name==='lightbox')closeLightbox(true);
  else if(name==='story'&&typeof closeStoryViewer==='function')closeStoryViewer(true);
  else if(name==='board'&&typeof wbBack==='function')wbBack();
  else if(name==='grpcall'&&typeof grpStageBack==='function')grpStageBack();
  else if(name==='gmap'&&typeof groupMapBack==='function')groupMapBack();
  else if(name==='fmap'&&window.FriendMap)FriendMap.back();
  else if(/^find/.test(name)&&window.Find)Find.onBack(name);
  else if(name==='shape:new'&&window.Shapes)Shapes.onBack();
  else if(typeof gameBack==='function'&&gameBack(name)){}
  else if(name.indexOf('modal:')===0)hideModal(name.slice(6),true);
}
function hasLayer(name){return uiLayers.indexOf(name)>=0}

/* ---------- What rings comes to the front ----------
   A call can come while a game, a photo, a story or a question is open, and most of them are drawn above it. They go under it, and are
   there again, as they were, when it ends or becomes the small window (calls.js). So too for the windows in RINGS: a group that calls,
   a guest at the door, a reminder. */
var RINGS=['grpInviteModal','guestKnockModal','secAlarmPopup'];
var under={};     // for each that is in front: the windows that went under it
function openWindows(but){return [].filter.call(document.querySelectorAll('.modal-backdrop.on,.lightbox.on,.story-viewer.on,.vo-viewer:not(.hidden),.grp-call-stage.wb-full'),function(x){return x.id!==but})}
function drawUnder(){
  document.querySelectorAll('.under-call').forEach(function(x){x.classList.remove('under-call')});
  for(var id in under)under[id].forEach(function(x){x.classList.add('under-call')});
}
function ringFront(id){under[id]=openWindows(id);drawUnder()}
function ringOver(id){delete under[id];drawUnder()}
function ringForget(m){for(var id in under)under[id]=under[id].filter(function(x){return x!==m})}
/* A window that opens during a call is above it. While the call still waits for an answer nobody opened it: it came by itself, and waits. */
function ringPlace(m){
  ringForget(m);
  if(RINGS.indexOf(m.id)>=0){ringFront(m.id);return}
  if(under.callOverlay&&inCall&&!callIsOutgoing&&!callAccepted)under.callOverlay.push(m);
  drawUnder();
}

/* ---------- Modals & dialogs ---------- */
var modalHooks={};
/* The small window of a call stays over the games, to go on talking there. Under any other window: it would stand on its words and buttons */
function pipUnder(){$('floatingCallPip').classList.toggle('low',openWindows().some(function(m){return m.matches('.modal-backdrop:not(#gamesModal,[id$="PlayModal"],#numTrackModal)')}))}
function showModal(id,noLayer){
  var m=$(id);if(!m)return;
  var isNew=!m.classList.contains('on');
  if(isNew){m.classList.add('on');if(!noLayer)pushLayer('modal:'+id)}
  if(isNew||id==='dialogModal'||RINGS.indexOf(id)>=0)ringPlace(m);     // these ask something new each time
  pipUnder();
  if(!isTouch()){
    setTimeout(function(){var f=m.querySelector('input:not([type=hidden]):not([readonly]):not(.hidden),select');if(f&&f.offsetParent)try{f.focus({preventScroll:true})}catch(e){}},80);
  }
}
function hideModal(id,fromPop){
  var m=$(id);if(!m||!m.classList.contains('on'))return;
  m.classList.remove('on');ringForget(m);ringOver(id);pipUnder();
  if(!fromPop)dropLayer('modal:'+id);
  if(modalHooks[id])try{modalHooks[id]()}catch(e){}
}
var dlgResolve=null;
function uiDialog(o){
  o=o||{};
  return new Promise(function(resolve){
    if(dlgResolve){var prev=dlgResolve;dlgResolve=null;prev(false)}
    dlgResolve=resolve;
    var icEl=$('dlgIc');icEl.innerHTML=ic(o.icon||'help');icEl.className='modal-ic'+(o.danger?' danger':(o.tone==='ok'?' ok':''));
    $('dlgTitle').textContent=o.title||'';
    var b=$('dlgBody');
    if(o.html)b.innerHTML=o.html;else b.textContent=o.text||'';
    b.classList.toggle('hidden',!o.html&&!o.text);
    var ok=$('dlgOk');ok.textContent=o.okText||'تمام';ok.className='m-btn lg'+(o.danger?' danger':'');
    var al=$('dlgAlt');if(al){al.className='m-btn lg'+(o.altDanger===false?' tonal':' danger')+(o.altText?'':' hidden');al.textContent=o.altText||'';if(al.parentNode)al.parentNode.classList.toggle('btn-stack',!!o.altText)}
    var c=$('dlgCancel');
    if(o.cancelText===false)c.classList.add('hidden');else{c.classList.remove('hidden');c.textContent=o.cancelText||'إلغاء'}
    showModal('dialogModal',o.noLayer);
    setTimeout(function(){try{ok.focus({preventScroll:true})}catch(e){}},90);
  });
}
function dlgAnswer(v){var r=dlgResolve;dlgResolve=null;hideModal('dialogModal');if(r)r(v==='alt'?'alt':!!v)}
modalHooks.dialogModal=function(){if(dlgResolve){var r=dlgResolve;dlgResolve=null;r(false)}};
function uiConfirm(title,text,okText,danger,icon){return uiDialog({title:title,text:text,okText:okText||'نعم',cancelText:'لا، رجوع',danger:!!danger,icon:icon||(danger?'trash':'help')})}
function uiAlert(title,text,icon){return uiDialog({title:title,text:text,okText:'تمام',cancelText:false,icon:icon||'info'})}

function mediaErrorHelp(err,kind){
  var name=(err&&err.name)||'';
  var what=kind==='cam'?'الكاميرا':'المايك';
  if(name==='NotFoundError'||name==='DevicesNotFoundError'||name==='OverconstrainedError')
    return uiAlert('لم نعثر على '+what,'تأكد أن جهازك فيه '+what+' وأنه يعمل، وحاول مرة أخرى.',kind==='cam'?'videoOff':'micOff');
  if(name==='NotReadableError'||name==='TrackStartError'||name==='AbortError')
    return uiAlert(what+' مشغول',what+' مستخدم في برنامج آخر (مثل مكالمة أو تطبيق كاميرا). أغلقه وحاول مرة أخرى.',kind==='cam'?'videoOff':'micOff');
  if(!window.isSecureContext)
    return uiAlert('لا نستطيع الوصول إلى'+what,'افتح التطبيق من رابط يبدأ بـ https لكي يعمل '+what+'.');
  return showPermissionHelp(kind);
}
function showPermissionHelp(kind){
  var what=kind==='cam'?'الكاميرا':kind==='notif'?'التنبيهات':'المايك';
  /* «سماح» is a person's name too, so the translator leaves it alone: the word is chosen here */
  var steps,yes='<b class="noi18n">'+(UI_LANG==='en'?'Allow':UI_LANG==='am'?'ፍቀድ':'سماح')+'</b>';
  if(isIOS()){
    if(kind==='notif')steps=['افتح <b>الإعدادات</b> في الآيفون','اختر <b>الإشعارات</b> ثم <b>Our chat</b>','شغّل <b>السماح بالإشعارات</b>'];
    else steps=['افتح <b>الإعدادات</b> في الآيفون','اختر <b>Safari</b> (أو المتصفح الذي تستخدمه)','اضغط <b>'+(kind==='cam'?'الكاميرا':'الميكروفون')+'</b> واختر '+yes,'ارجع هنا وحاول مرة أخرى'];
  }else{
    steps=['اضغط علامة <b>🔒</b> بجانب رابط الموقع في الأعلى','اختر <b>الأذونات</b> أو <b>إعدادات الموقع</b>',(UI_LANG==='ar'?'اجعل <b>'+what+'</b> على ':'<b>'+what+'</b>: ')+yes,'حدّث الصفحة وحاول مرة أخرى'];
  }
  return uiDialog({icon:kind==='cam'?'video':kind==='notif'?'bell':'mic',title:'نحتاج إذنًا '+what,
    html:'<div>المتصفح يمنع '+what+' الآن. لكي تسمح له:</div><ol>'+steps.map(function(s){return '<li>'+s+'</li>'}).join('')+'</ol>',okText:'فهمت',cancelText:false});
}
function showIosInstallHelp(reason){
  return uiDialog({icon:'download',title:'ثبّت Our chat على الآيفون',
    html:(reason?'<div>'+esc(reason)+'</div>':'')+'<ol><li>افتح الموقع في <b>Safari</b></li><li>اضغط زر <b>المشاركة</b> (مربع بداخله سهم ⬆️)</li><li>اختر <b>إضافة إلى الشاشة الرئيسية</b> ثم <b>إضافة</b></li><li>افتح Our chat من الأيقونة الجديدة وشغّل التنبيهات</li></ol>',
    okText:'فهمت',cancelText:false});
}

/* ---------- Busy buttons, copy, share ---------- */
function setBusy(btn,busy,text){
  if(!btn)return;
  if(busy){
    if(btn.dataset.busy==='1')return;
    btn.dataset.busy='1';btn.dataset.label=btn.innerHTML;btn.disabled=true;btn.classList.add('busy');
    btn.innerHTML='<span class="btn-spin"></span><span>'+esc(text||'لحظة…')+'</span>';
  }else{
    if(btn.dataset.busy!=='1')return;
    btn.dataset.busy='';btn.disabled=false;btn.classList.remove('busy');
    if(btn.dataset.label!=null)btn.innerHTML=btn.dataset.label;
  }
}
function legacyCopy(t){
  try{var ta=document.createElement('textarea');ta.value=t;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();var ok=document.execCommand('copy');document.body.removeChild(ta);return ok}catch(e){return false}
}
function copyText(t,okMsg){
  t=String(t==null?'':t);if(!t)return;
  var done=function(){toast(okMsg||'تم النسخ ✓','ok')};
  var fail=function(){toast('تعذر النسخ تلقائيًا. اضغط مطولًا على النص وانسخه.','err')};
  if(navigator.clipboard&&window.isSecureContext){
    navigator.clipboard.writeText(t).then(done).catch(function(){legacyCopy(t)?done():fail()});
  }else{legacyCopy(t)?done():fail()}
}
function openWhatsApp(text,to){     // to: a number with its country, or nobody yet
  var u='https://wa.me/'+(to||'')+'?text='+encodeURIComponent(text);
  var w=window.open(u,'_blank','noopener');
  if(!w)location.href=u;
}
function shareText(title,text,url){
  if(navigator.share){
    var data={title:title,text:text};if(url&&text.indexOf(url)<0)data.url=url;
    navigator.share(data).catch(function(){});
  }else{copyText(text+(url&&text.indexOf(url)<0?'\n'+url:''),'نسخنا الرسالة، الصقها أينما تريد ✓')}
}

/* ---------- Sounds (one shared audio engine, unlocked on first tap) ---------- */
var sharedAudioCtx=null;
function getAudioCtx(){
  try{
    if(!sharedAudioCtx){var AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;sharedAudioCtx=new AC()}
    if(sharedAudioCtx.state==='suspended')sharedAudioCtx.resume().catch(function(){});
    return sharedAudioCtx;
  }catch(e){return null}
}
document.addEventListener('pointerdown',function(){if(!sharedAudioCtx||sharedAudioCtx.state==='suspended')getAudioCtx()},{passive:true,capture:true});
function tone(freq,start,dur,vol,type,toFreq){     // type: the shape of the wave (sine when not given). toFreq: the pitch slides to it
  var c=getAudioCtx();if(!c)return;
  try{
    var t0=c.currentTime+start,o=c.createOscillator(),g=c.createGain();
    o.type=type||'sine';o.frequency.setValueAtTime(freq,t0);if(toFreq)o.frequency.exponentialRampToValueAtTime(toFreq,t0+dur*0.8);
    g.gain.setValueAtTime(0.0001,t0);g.gain.exponentialRampToValueAtTime(vol,t0+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+dur+0.05);
  }catch(e){}
}
/* The sounds of messages: one when a message comes, one when the person sends one. They are made here, in the app, and are no
   recording, so they belong to it and are there without internet. Each set has both. */
function pluck(freq,start,vol){tone(freq,start,0.4,vol,'triangle');tone(freq*2,start,0.2,vol*0.35)}
var SND_SETS={
  tap:{name:'نقرة',got:function(){tone(880,0,0.12,0.07);tone(1318.5,0.09,0.18,0.05)},sent:function(){tone(660,0,0.1,0.06,'sine',990)}},
  bubble:{name:'فقاعة',got:function(){tone(950,0,0.1,0.07,'sine',520);tone(1250,0.11,0.12,0.06,'sine',700)},sent:function(){tone(380,0,0.13,0.08,'sine',1150)}},
  drop:{name:'قطرة',got:function(){tone(1800,0,0.12,0.07,'sine',700);tone(1300,0.15,0.1,0.04,'sine',620)},sent:function(){tone(1500,0,0.09,0.07,'sine',600)}},
  oud:{name:'عود',got:function(){pluck(622.25,0,0.09);pluck(739.99,0.11,0.08)},sent:function(){pluck(392,0,0.08)}}
};
function soundOn(){return lsGet('ui_sound')!=='0'}
function sendSoundOn(){return lsGet('ui_sound_send')!=='0'}
function stkSoundOn(){return lsGet('ui_stk_snd')!=='0'}     // a sticker that has a sound, when it is tapped
function soundSet(){var s=lsGet('ui_snd_set');return SND_SETS[s]?s:'tap'}
var _sndAt=0;     // many messages at once (several pictures, a burst from a group) make one sound, not many
function sndGap(){var n=Date.now();if(n-_sndAt<250)return false;_sndAt=n;return true}
function playMsgSound(){if(!soundOn()||!sndGap())return;SND_SETS[soundSet()].got()}
/* A message that the person has just written, in the chat in front of them. Not one that goes again by itself, nor in a chat they muted */
function playSentSound(chatId){
  if(!sendSoundOn()||sendingAgain||document.visibilityState!=='visible'||!chatId||chatId!==activeChat)return;
  if(typeof chatMuted==='function'&&chatMuted(chatId))return;
  if(sndGap())SND_SETS[soundSet()].sent();
}
function startRingtone(isIncoming){
  stopRingtone();
  var play=function(){
    if(isIncoming){tone(523.25,0,0.55,0.22);tone(659.25,0.18,0.55,0.2)}
    else tone(440,0,0.8,0.14);
  };
  play();
  ringTimer=setInterval(play,isIncoming?1500:2500);
  if(isIncoming&&navigator.vibrate){
    try{navigator.vibrate([500,250,500])}catch(e){}
    vibTimer=setInterval(function(){try{navigator.vibrate([500,250,500])}catch(e){}},1500);
  }
}
function stopRingtone(){
  if(ringTimer){clearInterval(ringTimer);ringTimer=null}
  if(vibTimer){clearInterval(vibTimer);vibTimer=null}
  if(navigator.vibrate){try{navigator.vibrate(0)}catch(e){}}
}

/* ---------- Settings ---------- */
function applyFontScale(v,silent){
  if(v!=='l'&&v!=='xl')v='n';
  var d=document.documentElement;
  if(v==='n')d.removeAttribute('data-fs');else d.setAttribute('data-fs',v);
  lsSet('ui_fs',v);
  document.querySelectorAll('#fsSeg button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-fs')===v)});
  if(window.Shapes)Shapes.redraw();
}
function setSoundPref(on){lsSet('ui_sound',on?'1':'0');if(on){_sndAt=0;playMsgSound()}}
function setSendSoundPref(on){lsSet('ui_sound_send',on?'1':'0');if(on)SND_SETS[soundSet()].sent()}
function setStkSoundPref(on){lsSet('ui_stk_snd',on?'1':'0')}
function setSoundSet(id){
  if(!SND_SETS[id])return;
  lsSet('ui_snd_set',id);renderSoundSettings();
  var s=SND_SETS[id];s.sent();setTimeout(s.got,450);     // what they chose, both ways
}
function renderSoundSettings(){
  var a=$('soundToggle'),b=$('sendSoundToggle'),seg=$('sndSeg'),cur=soundSet();
  if(a)a.checked=soundOn();
  if(b)b.checked=sendSoundOn();
  var c=$('stkSoundToggle');if(c)c.checked=stkSoundOn();
  if(seg){
    if(!seg.firstChild)seg.innerHTML=Object.keys(SND_SETS).map(function(k){return '<button type="button" data-snd="'+k+'" onclick="setSoundSet(\''+k+'\')">'+esc(SND_SETS[k].name)+'</button>'}).join('');
    seg.querySelectorAll('button').forEach(function(x){var on=x.getAttribute('data-snd')===cur;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
  }
}

/* =========================================================
   Boot
   ========================================================= */
var APP_BUILD_VER='2027-01-02-v204';
var APP_BUILD_AT='2027-01-02T14:44:00+04:00'; /* set by tools/bump.sh with every update */
/* Files the app asks for later, each with the mark of its content (written by tools/bump.sh, see tools/marks.js).
   A new file of this kind only needs its name here. */
var APP_FILES={'secretary.js':'bef2ee75aa52','theme.js':'5ae89a6e4386','games.js':'fac96fbed0ea','js/shapes.js':'7adb51454ab1','js/chess-engine.js':'7a9893ddb33d','js/vendor/qrcode.js':'18ae399f8118','addons/catalog.json':'7442d929d91a','js/i18n-en.js':'634c9f919461','js/i18n-am.js':'d858a67502fa','js/find.js':'8a89e1c23589','js/phone.js':'5e78ed2c705e','js/friendmap.js':'fe8d03e229ce','js/media.js':'58ca930c17b1','js/posts.js':'e99fe7e54f06','js/ambient.js':'b699534d274e','js/screentime.js':'0cc03c0ef82f','js/appemoji.js':'bda60758152a','js/faces.js':'f28a7c150e40'};
function fileUrl(f){return './'+f+'?v='+(APP_FILES[f]||APP_BUILD_VER)}
/* وقت البرنامج اليومي (js/screentime.js): لا يُحمَّل إلا لمن شغّله أو فتح إعداده */
var _stP=null;
function loadScreenTime(){return _stP||(_stP=new Promise(function(res){loadScript([fileUrl('js/screentime.js')],function(){res(!!window.ScreenTime)},function(){_stP=null;res(false)})}))}
function openScreenTime(){loadScreenTime().then(function(ok){if(ok)ScreenTime.open();else toast('تعذر فتح إعداد الوقت. تأكد من الإنترنت وحاول مرة أخرى.','err')})}
document.addEventListener('DOMContentLoaded',function(){if(lsGet('ourchat_screentime'))loadScreenTime()});
/* A file that only some phones need (a language): the service worker keeps it, so it is here without internet too */
function keepFile(f){
  try{navigator.serviceWorker.ready.then(function(r){if(r.active)r.active.postMessage({type:'KEEP',url:new URL(fileUrl(f),location.href).href})},function(){})}catch(e){}
}
/* "Last update" line in Help: a short stamp of when this version was made,
   day month year hour minute in UAE time, e.g. 131220261034. Same for everyone. */
function appUpdatedLabel(){
  var m=String(APP_BUILD_AT).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return 'إصدار: '+(m?m[3]+m[2]+m[1]+m[4]+m[5]:APP_BUILD_VER);
}
function renderAppUpdated(){var el=document.getElementById('helpUpdated');if(el){el.textContent=appUpdatedLabel();el.setAttribute('dir','rtl')}}
async function forceClearAppCachesAndReload(){
  try{
    if('caches' in window){
      var keys=await caches.keys();
      keys=keys.filter(function(k){return !/^ourchat-(addons|packs)-/.test(k)});     /* what was added from the store stays (sw.js) */
      await Promise.all(keys.map(function(k){return caches.delete(k)}));
    }
    if('serviceWorker' in navigator){
      var regs=await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(function(r){return r.update().catch(function(){})}));
    }
  }catch(e){}
  var base=location.href.split('#')[0].split('?')[0];
  location.replace(base+'?upd='+Date.now());
}
if('serviceWorker' in navigator){
  var swReg=null,_updWait=null;
  /* A newer version came while the app was open: start again with it, but never in the middle of a call or a voice note, nor while a
     message is on its way or someone is choosing who gets a file (js/shared.js).
     The chat that is open opens again then (alertTap in app.js), with what was being written in it */
  var midway=function(){
    try{return Shared.asking()||window.Phone&&Phone.busy()||Object.keys(pendingPayloads).some(function(k){var p=pendingPayloads[k];return !p.failed&&!p.adopted})}catch(e){return false}
  };
  var startNewVersion=function(){
    clearTimeout(_updWait);
    if(typeof i18nBusy==='function'&&i18nBusy()||typeof isRec!=='undefined'&&isRec||midway()){_updWait=setTimeout(startNewVersion,2000);return}
    try{if(me&&!isGuestMode){saveDraft();if(currentTab==='chats'&&isMyChatId(activeChat)&&!shapeHas('resume'))sessionStorage.setItem('ourchat_open',activeChat)}}catch(e){}
    location.reload();
  };
  var verNo=function(v){return +(/-v(\d+)$/.exec(v||'')||[0,0])[1]};
  var lookForNewer=function(){try{var p=swReg&&swReg.update();if(p&&p.catch)p.catch(function(){})}catch(e){}};     /* without internet it fails, and that is fine */
  /* Looking for a newer version starts once the screen is up. The app's own files come first, and while the worker is
     still busy handing them over it can hold the newer one back for minutes. */
  var watchVersions=function(){
    if(watchVersions.on)return;watchVersions.on=true;
    navigator.serviceWorker.register('./sw.js?v='+APP_BUILD_VER).then(function(reg){
      swReg=reg;lookForNewer();
      if(reg.waiting)try{reg.waiting.postMessage({type:'SKIP_WAITING'})}catch(e){}
      reg.addEventListener('updatefound',function(){
        var nw=reg.installing;
        if(!nw)return;
        nw.addEventListener('statechange',function(){
          if(nw.state==='installed'&&navigator.serviceWorker.controller){
            try{nw.postMessage({type:'SKIP_WAITING'})}catch(e){}
          }
        });
      });
    }).catch(function(e){console.warn('SW error:',e)});
  };
  if(document.readyState==='complete')watchVersions();
  else{window.addEventListener('load',watchVersions);setTimeout(watchVersions,6000)}
  navigator.serviceWorker.addEventListener('message',function(ev){
    var d=ev.data;
    if(d&&d.type==='NO_NET')Offline.noNet();
    if(d&&d.type==='SHARED'&&typeof Shared==='object')Shared.here(ev.ports[0],d.ok);
    if(d&&d.type==='APP_VERSION'&&verNo(d.ver)>verNo(APP_BUILD_VER))startNewVersion();
    if(d&&(d.type==='OPEN_CALL'||d.type==='OPEN_CHAT')&&typeof openFromAlert==='function')openFromAlert(d.chat,d.callerCode);
    if(d&&d.type==='OPEN_ASKS'&&typeof askDoor==='function')askDoor().then(showAsks);
  });
  /* Once the app is open on screen, clear our notifications from the phone's notification bar */
  var clearTrayNotifs=function(){
    try{
      navigator.serviceWorker.getRegistration().then(function(r){
        if(r&&r.getNotifications)return r.getNotifications().then(function(l){l.forEach(function(n){try{n.close()}catch(e){}})});
      }).catch(function(){});
    }catch(e){}
  };
  clearTrayNotifs();
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'){clearTrayNotifs();lookForNewer()}});
}
function loadScript(urls,ok,fail){
  var i=0;
  (function next(){
    if(i>=urls.length){if(fail)fail();return}
    var s=document.createElement('script');s.src=urls[i++];
    s.onload=function(){if(ok)ok()};
    s.onerror=function(){if(s.parentNode)s.parentNode.removeChild(s);next()};
    document.head.appendChild(s);
  })();
}
/* Parts of the first screen: the frames around the photos and the stars, and the assistant's button. It waits for them, but not long (showApp) */
var firstFiles=null;
function loadFirst(){
  firstFiles=Promise.all(['theme.js','secretary.js'].map(function(f){return new Promise(function(ok){loadScript([fileUrl(f)],ok,ok)})}));
}
/* The reader of square codes is fetched when the page with the camera opens (switchAddFriendMode), not with the app */
var _jsQrP=null;
function loadJsQr(cb){
  if(!_jsQrP)_jsQrP=new Promise(function(res){
    loadScript(['https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js','https://unpkg.com/jsqr@1.4.0/dist/jsQR.js'],function(){res(!!window.jsQR)},function(){_jsQrP=null;res(false)});
  });
  _jsQrP.then(function(ok){if(!cb)return;if(ok)cb();else toast('تعذر تشغيل قارئ المربع، اكتب الكود بنفسك.','err')});
}
/* ---------- The shape of the app (js/shapes.js) ----------
   The original shape needs none of this. For another shape the file is fetched while the splash is still up. */
var _shapesP=null;
function loadShapes(){
  if(window.Shapes)return Promise.resolve(true);
  if(!_shapesP)_shapesP=new Promise(function(res){
    loadScript([fileUrl('js/shapes.js')],function(){res(!!window.Shapes)},function(){_shapesP=null;res(false)});
  });
  return _shapesP;
}
function getMyShape(){return (me&&lsGet('ourchat_shape_'+me.user))||'original'}
function shapeHas(k){return !!(window.Shapes&&Shapes.has(k))}
/* Called by enter() before the first screen. If the file does not come, the original shape opens and the choice is kept. */
async function shapeBoot(){
  var id=getMyShape();
  if(id!=='original'){
    var ok=await Promise.race([loadShapes(),new Promise(function(res){setTimeout(function(){res(false)},6000)})]);
    if(ok)try{Shapes.start(id)}catch(e){try{Shapes.stop()}catch(x){}}
  }
  if(!window.Shapes||Shapes.current()==='original')document.documentElement.removeAttribute('data-shape');
}
function initDB(){
  hydrateIcons();
  applyFontScale(lsGet('ui_fs')||'n',true);
  applyAppLanguage(getAppLang(), true);
  renderSoundSettings();
  /* js/vendor/supabase.js: the connection library is one of the app's own files, so it is here without internet too */
  try{db=window.supabase.createClient(SURL,SKEY,{auth:{flowType:'pkce',skipAutoInitialize:Offline.startsAsleep()},global:{fetch:Offline.net}})}catch(e){bootFail();return}
  Offline.attach();
  /* Every live channel is private: the server checks who may open it (see 20261212140000_lock_realtime.sql) */
  try{var _rawChannel=db.channel.bind(db);db.channel=function(name,opts){opts=Object.assign({},opts||{});opts.config=Object.assign({},opts.config||{},{private:true});return _rawChannel(name,opts)}}catch(e){}
  boot();
}
function bootFail(){
  var d=document.documentElement;d.classList.remove('is-join');d.classList.add('has-session');
  $('splashMsg').textContent='تعذر فتح التطبيق. تأكد أن الإنترنت يعمل واضغط (إعادة المحاولة).';
  $('splashRetry').classList.remove('hidden');
  bootRetryFn=function(){location.reload()};
}
function retryBoot(){
  $('splashRetry').classList.add('hidden');$('splashLogout').classList.add('hidden');
  $('splashMsg').textContent='لحظة، نعيد المحاولة…';
  if(bootRetryFn)bootRetryFn();
}
/* Nobody answered: open without internet (offline.js), or say that internet is needed */
function noAnswer(){
  if(Offline.open(true))return;
  showSplashError(Offline.old()?'مرّ أكثر من ٣٠ يومًا على آخر اتصال لك بالإنترنت. اتصل به مرة واحدة ليفتح حسابك.':'تعذر الاتصال بالإنترنت. تأكد من الشبكة واضغط (إعادة المحاولة).',function(){enter()});
}
function forgetSessionAndShowAuth(){lsDel('fu');Offline.signOut();showAuth()}
function hideSplash(){document.documentElement.classList.remove('has-session')}
function showSplashError(msg,fn){
  document.documentElement.classList.add('has-session');
  $('splashMsg').textContent=msg;
  $('splashRetry').classList.remove('hidden');$('splashLogout').classList.remove('hidden');
  bootRetryFn=fn;
}
async function boot(){
  setupComposer();
  setupInputs();
  setupNetworkWatch();
  var params=new URLSearchParams(location.search);
  var joinCode=params.get('join');
  var sess=null,got=null;
  if(!joinCode&&Offline.start())return;     /* open from what this phone keeps; the server is asked at the same time (offline.js) */
  try{got=await db.auth.getSession();sess=got.data.session}catch(e){sess=null}
  if(Offline.opened())return;     /* it took too long, and the app is open without internet meanwhile */
  if(!sess&&got&&Offline.netFault(got.error)){noAnswer();return}     /* signed in, but it could not be renewed: not a reason to ask for the password */
  if(sess)currentAccessToken=sess.access_token;
  var oauthErr=cleanOAuthParams(params);
  checkGoogleSignin();
  var isGuestSess=!!(sess&&sess.user&&sess.user.is_anonymous);
  if(joinCode){
    joinCode=normDigits(joinCode).trim().toUpperCase();
    if(sess&&!isGuestSess){pendingJoinCode=joinCode;enter();return}
    if(params.get('in')){pendingJoinCode=joinCode;showAuth();pg('login');return}     /* guestSignIn: the link opens once they are signed in */
    startGuestJoinFlow(joinCode);return;
  }
  if(sess&&!isGuestSess){enter();return}
  showInviteWelcome(params);
  /* Old sessions only stored the name; ask once for the password to move to secure sign-in */
  var legacyU=lsGet('fu');
  if(legacyU){
    lsDel('fu');showAuth();pg('login');$('i-lu').value=legacyU;
    toast('حدّثنا حماية الحسابات. سجّل دخولك مرة واحدة فقط، وبعدها يبقى محفوظًا.','',{icon:'login',ms:7000});
    return;
  }
  showAuth();
  if(oauthErr)toast('لم يكتمل الدخول بحساب Google. حاول مرة أخرى.','err');
}
/* Games a challenge link can start (name shown before games.js has loaded) */
var CHALLENGE_GAMES={xo:'إكس أو',uno:'أونو',snakes:'السلم والثعبان',chess:'الشطرنج',blockblast:'بلوك بلاست',memory:'الذاكرة',numtrack:'تتبّع الأرقام'};
function challengeGameOf(params){var g=String(params.get('play')||'').toLowerCase();return CHALLENGE_GAMES[g]?g:''}
/* Someone opened a friend's invite link without an account: say who invited them and lead with sign-up */
var invitedByName='';
function showInviteWelcome(params){
  var code=params.get('add');if(!code)return;
  var nm=String(params.get('from')||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,24);
  invitedByName=nm;
  var b=$('inviteBanner'),t=$('inviteBannerTxt');if(!b||!t)return;
  t.textContent='';
  var game=challengeGameOf(params);
  if(game){
    var who=nm||'صديقك';
    var gb=document.createElement('b');gb.textContent=who;t.appendChild(gb);
    t.insertBefore(document.createTextNode('تحدّاك '),gb);
    t.appendChild(document.createTextNode(' في '+CHALLENGE_GAMES[game]+' 🎮 سجّل، وستلعبان مباشرة.'));
  }
  else if(nm){var bb=document.createElement('b');bb.textContent=nm;t.appendChild(bb);t.insertBefore(document.createTextNode('دعوة من '),bb);t.appendChild(document.createTextNode(' للدردشة في Our chat. سجّل، وستجد المحادثة جاهزة.'))}
  else t.textContent='لديك دعوة للدردشة في Our chat. سجّل، وستجد المحادثة جاهزة.';
  b.classList.remove('hidden');
  var sb=$('welcomeSignupBtn');if(sb){var sp=sb.querySelector('span');if(sp)sp.textContent='أنشئ حسابك وابدأ'}
}
function showAuth(){
  Offline.wipe();checkGoogleSignin();
  var d=document.documentElement;d.classList.remove('has-session','is-join');
  $('auth').style.display='';
  $('app').classList.remove('on');
  var last=lsGet('last_user');
  var invited=!!new URLSearchParams(location.search).get('add');
  if(last&&!invited){$('i-lu').value=last;pg('login')}else pg('welcome');
}
function setupIosViewport(){
  /* iPhone: keep the header and the message box visible when the keyboard opens */
  if(!window.visualViewport||!isIOS())return;
  var upd=function(){
    document.documentElement.style.setProperty('--app-h',Math.round(window.visualViewport.height)+'px');
    var a=document.activeElement;
    if(a&&(a.id==='i-msg'||a.id==='i-find'||(a.id==='srchChats'&&shapeHas('command')))&&window.scrollY)window.scrollTo(0,0);
  };
  window.visualViewport.addEventListener('resize',upd);
  window.visualViewport.addEventListener('scroll',upd);
  upd();
}
function setupInputs(){
  setupIosViewport();
  var fc=$('i-fc');
  if(fc)fc.addEventListener('input',function(){var v=normDigits(fc.value).toUpperCase();if(v!==fc.value)fc.value=v});
  var cd=$('i-fcode');
  if(cd)cd.addEventListener('input',function(){var v=normDigits(cd.value).replace(/\D/g,'').slice(0,8);if(v!==cd.value)cd.value=v});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){
      if(closeSmall())return;
      if(typeof gameEscape==='function'&&gameEscape())return;
      var top=uiLayers[uiLayers.length-1];
      if(top&&top!=='chat'){history.back()}
    }else if(e.key==='Enter'&&e.target&&e.target.getAttribute&&e.target.getAttribute('role')==='button'&&e.target.tagName!=='BUTTON'){
      e.preventDefault();e.target.click();
    }
  });
}

/* =========================================================
   Auth
   ========================================================= */
function pg(id){
  ['welcome','signup','login','forgot','verify','newpass','gname','tfa'].forEach(function(x){var el=$('pg-'+x);if(el)el.classList.add('hidden')});
  var t=$('pg-'+id);if(t)t.classList.remove('hidden');
  $('authBrand').classList.toggle('hidden',id==='welcome');
  try{window.scrollTo(0,0)}catch(e){}
  var f=t&&t.querySelector('input');
  if(f&&!isTouch())setTimeout(function(){try{(f.value?(t.querySelectorAll('input')[1]||f):f).focus()}catch(e){}},60);
}
function togglePw(btn){
  var inp=btn.parentNode.querySelector('input');if(!inp)return;
  var show=inp.type==='password';
  inp.type=show?'text':'password';
  btn.innerHTML=ic(show?'eyeOff':'eye');
  btn.setAttribute('aria-label',show?'إخفاء كلمة المرور':'إظهار كلمة المرور');
}
/* ---------- Secure sign-in (Supabase Auth + "account" Edge Function) ---------- */
async function accountFn(action,payload){
  try{
    var r=await db.functions.invoke('account',{body:Object.assign({action:action},payload||{})});
    if(r.error||!r.data)return {ok:false,error:'network'};
    return r.data;
  }catch(e){return {ok:false,error:'network'}}
}
async function signInWithAuthEmail(email,p){
  var cands=[normDigits(p)],t=normDigits(String(p).trim());
  if(cands.indexOf(t)<0)cands.push(t);
  var last=null;
  for(var i=0;i<cands.length;i++){
    var r;
    try{r=await db.auth.signInWithPassword({email:email,password:cands[i]})}catch(e){return {ok:false,error:'network'}}
    if(!r.error&&r.data&&r.data.session){currentAccessToken=r.data.session.access_token;return {ok:true}}
    last=r.error;
  }
  var wrong=last&&(last.status===400||/invalid/i.test(last.message||''));
  return {ok:false,error:wrong?'wrong_password':'network'};
}
async function doSignup(btn){
  var u=$('i-nu').value.trim().replace(/\s+/g,' '),
      em=$('i-ne').value.trim().toLowerCase(),
      p=$('i-np').value,
      m=$('m-signup');
  m.className='msg';m.textContent='';
  if(!u){m.textContent='نسيت كتابة اسمك. اكتب أي اسم تحبه.';$('i-nu').focus();return}
  if(em&&!/^\S+@\S+\.\S+$/.test(em)){m.textContent='الإيميل غير مكتوب بشكل صحيح (مثال: name@gmail.com). أو اتركه فارغًا.';$('i-ne').focus();return}
  if(normDigits(p).length<8){m.textContent='كلمة المرور قصيرة، لازم تكون ٨ أحرف أو أرقام على الأقل.';$('i-np').focus();return}
  setBusy(btn,true,'نجهّز حسابك…');
  try{
    var res=await accountFn('signup',{username:u,password:p,email:em});
    if(!res.ok){
      if(res.error==='taken'){m.textContent='هذا الاسم مستخدم. جرّب اسمًا آخر، مثلًا: '+u+' '+(Math.floor(Math.random()*90)+10);return}
      if(res.error==='too_many'){m.textContent='أُنشئت حسابات كثيرة من هذه الشبكة. حاول بعد ساعة.';return}
      if(res.error==='bad_username'){m.textContent='الاسم طويل، اجعله أقل من ٤٠ حرفًا.';$('i-nu').focus();return}
      if(res.error==='bad_email'){m.textContent='الإيميل غير مكتوب بشكل صحيح (مثال: name@gmail.com). أو اتركه فارغًا.';$('i-ne').focus();return}
      if(res.error==='short_password'){m.textContent='كلمة المرور قصيرة، لازم تكون ٨ أحرف أو أرقام على الأقل.';$('i-np').focus();return}
      if(res.error==='network'){m.textContent='تعذر الاتصال بالإنترنت. تأكد من الشبكة وحاول مرة أخرى.';return}
      m.textContent='حدث خطأ ولم يُنشأ الحساب. حاول مرة أخرى.';return;
    }
    var si=await signInWithAuthEmail(res.email,p);
    if(!si.ok){$('i-lu').value=res.username||u;pg('login');$('m-login').textContent='أُنشئ حسابك ✓ سجّل دخولك الآن.';return}
    lsDel('fu');isNewUser=true;
    enter();
  }catch(e){m.textContent='حدث خطأ غير متوقع. حاول مرة أخرى.'}
  finally{setBusy(btn,false)}
}
async function doLogin(btn){
  var u=$('i-lu').value.trim().replace(/\s+/g,' '),p=$('i-lp').value,m=$('m-login');
  m.className='msg';m.textContent='';
  if(!u){m.textContent='اكتب اسمك أولًا.';$('i-lu').focus();return}
  if(!p){m.textContent='اكتب كلمة المرور.';$('i-lp').focus();return}
  setBusy(btn,true,'جاري الدخول…');
  var netMsg='تعذر الاتصال بالإنترنت. تأكد من الشبكة وحاول مرة أخرى.';
  var wrongMsg='كلمة المرور خاطئة. حاول مرة أخرى، أو اضغط (نسيت كلمة المرور؟).';
  try{
    var lk=await db.rpc('login_lookup',{p_user:u});
    if(lk.error){m.textContent=netMsg;return}
    var row=(lk.data||[])[0];
    if(!row){m.textContent='لم نعثر على حساب بهذا الاسم. تأكد أنك كتبته كما سجلته.';return}
    if(row.google){m.textContent=googleAccMsg;return}
    var email=row.email;
    if(row.legacy||!email){
      var mg=await accountFn('migrate',{username:row.username,password:p});
      if(!mg.ok){
        if(mg.error==='google_account'){m.textContent=googleAccMsg;return}
        if(mg.error==='wrong_password'){m.textContent=wrongMsg;return}
        if(mg.error==='too_many'){m.textContent='حاولت كثيرًا. انتظر ربع ساعة وحاول مرة أخرى.';return}
        m.textContent=netMsg;return;
      }
      email=mg.email;
    }
    var si=await signInWithAuthEmail(email,p);
    if(!si.ok){m.textContent=si.error==='wrong_password'?wrongMsg:netMsg;return}
    lsDel('fu');
    enter();
  }catch(e){m.textContent='حدث خطأ غير متوقع. حاول مرة أخرى.'}
  finally{setBusy(btn,false)}
}
/* ---------- Sign in with Google ---------- */
var googleAccMsg='هذا الحساب يدخل بحساب Google. اضغط (المتابعة باستخدام Google) في الأسفل.';
/* Show the Google buttons only when Google sign-in is switched on in Supabase */
var googleAsked=false;
function checkGoogleSignin(){
  if(googleAsked)return;googleAsked=true;
  fetch(SURL+'/auth/v1/settings',{headers:{apikey:SKEY}}).then(function(r){return r.ok?r.json():null}).then(function(st){
    var on=!!(st&&st.external&&st.external.google);
    document.querySelectorAll('.g-wrap').forEach(function(el){el.classList.toggle('hidden',!on)});
  }).catch(function(){googleAsked=false});
}
/* Back from Google: take the sign-in code (or error) out of the address bar */
function cleanOAuthParams(params){
  var err=params.get('error_description')||params.get('error');
  var keys=['code','error','error_code','error_description','state'],changed=false;
  try{
    var u=new URL(location.href);
    keys.forEach(function(k){if(u.searchParams.has(k)){u.searchParams.delete(k);changed=true}});
    if(/error|access_token/.test(u.hash)){u.hash='';changed=true}
    if(changed)history.replaceState(history.state,'',u.toString());
  }catch(e){}
  return err||'';
}
async function signInWithGoogle(btn){
  setBusy(btn,true,'نفتح Google…');
  try{
    var u=new URL(location.href);
    ['code','error','error_code','error_description','state'].forEach(function(k){u.searchParams.delete(k)});
    u.hash='';
    var r=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:u.toString(),queryParams:{prompt:'select_account'}}});
    if(r&&r.error){toast('تعذر فتح Google. حاول مرة أخرى.','err');setBusy(btn,false)}
  }catch(e){toast('تعذر فتح Google. حاول مرة أخرى.','err');setBusy(btn,false)}
}
function isGoogleUser(user){
  var am=(user&&user.app_metadata)||{};
  var prov=am.providers||(am.provider?[am.provider]:[]);
  return prov.indexOf('google')>=0&&!user.is_anonymous;
}
/* First Google sign-in: the person picks the name others will see */
function showGoogleNamePage(user){
  showAuth();
  var md=(user&&user.user_metadata)||{};
  var guess=String(md.given_name||md.full_name||md.name||'').replace(/[\u0000-\u001f<>]/g,'').trim().replace(/\s+/g,' ').slice(0,24);
  var inp=$('i-gn');if(inp&&!inp.value)inp.value=guess;
  $('m-gname').textContent='';
  pg('gname');
}
async function doGoogleFinish(btn){
  var u=$('i-gn').value.trim().replace(/\s+/g,' '),m=$('m-gname');
  m.className='msg';m.textContent='';
  if(!u){m.textContent='نسيت كتابة اسمك. اكتب أي اسم تحبه.';$('i-gn').focus();return}
  setBusy(btn,true,'نجهّز حسابك…');
  try{
    var res=await accountFn('google_finish',{username:u});
    if(!res.ok){
      if(res.error==='taken'){m.textContent='هذا الاسم مستخدم. جرّب اسمًا آخر، مثلًا: '+u+' '+(Math.floor(Math.random()*90)+10);return}
      if(res.error==='too_many'){m.textContent='أُنشئت حسابات كثيرة من هذه الشبكة. حاول بعد ساعة.';return}
      if(res.error==='bad_username'){m.textContent='الاسم طويل، اجعله أقل من ٤٠ حرفًا.';$('i-gn').focus();return}
      if(res.error==='no_session'||res.error==='not_google'){m.textContent='انتهى الدخول بحساب Google. اضغط إلغاء وحاول مرة أخرى.';return}
      if(res.error==='network'){m.textContent='تعذر الاتصال بالإنترنت. تأكد من الشبكة وحاول مرة أخرى.';return}
      m.textContent='حدث خطأ ولم يُنشأ الحساب. حاول مرة أخرى.';return;
    }
    isNewUser=true;
    enter();
  }catch(e){m.textContent='حدث خطأ غير متوقع. حاول مرة أخرى.'}
  finally{setBusy(btn,false)}
}
function cancelGoogleSignup(){
  try{db.auth.signOut()}catch(e){}
  $('i-gn').value='';
  showAuth();pg('welcome');
}
function openForgotPg(){
  resetTargetUser='';resetVerifiedCode='';
  $('i-fu').value=$('i-lu').value.trim();
  $('i-fe').value='';
  $('m-forgot').textContent='';
  pg('forgot');
}
async function doSendResetCode(btn,msgEl){
  var u=$('i-fu').value.trim(),em=$('i-fe').value.trim().toLowerCase(),m=msgEl||$('m-forgot');
  m.className='msg';m.textContent='';
  if(!u||!em){m.textContent='اكتب اسمك وإيميلك أولًا.';return}
  setBusy(btn,true,'جاري الإرسال…');
  try{
    var res=await accountFn('reset_request',{username:u,email:em});
    if(!res.ok){
      if(res.error==='not_found'){m.textContent='لم نعثر على حساب بهذا الاسم.';return}
      if(res.error==='google_account'){m.textContent='هذا الحساب يدخل بحساب Google، فلا يحتاج كلمة مرور. ارجع واضغط (المتابعة باستخدام Google).';return}
      if(res.error==='no_email'||res.error==='email_mismatch'){m.textContent='هذا الإيميل لا يطابق الإيميل المحفوظ في حسابك.';return}
      if(res.error==='wait'){m.textContent='أرسلنا لك رقمًا قبل قليل. انتظر دقيقة وحاول مرة أخرى.';return}
      if(res.error==='send_failed'){m.textContent='تعذر إرسال الإيميل الآن، حاول بعد قليل.';return}
      m.textContent='توجد مشكلة في الإنترنت، حاول مرة أخرى.';return;
    }
    resetTargetUser=res.username;
    $('i-fcode').value='';
    var mv=$('m-verify');mv.className='msg ok';mv.textContent='أرسلنا رقمًا من ٨ أرقام إلى '+maskEmail(em)+'.';
    pg('verify');
  }catch(e){m.textContent='حدث خطأ غير متوقع، حاول مرة أخرى.'}
  finally{setBusy(btn,false)}
}
async function doVerifyResetCode(btn){
  var code=normDigits($('i-fcode').value).replace(/\D/g,''),m=$('m-verify');
  m.className='msg';
  if(!/^\d{8}$/.test(code)){m.textContent='يجب أن يكون الرقم ٨ أرقام بالضبط.';return}
  if(!resetTargetUser){m.textContent='انتهى الوقت. ارجع واطلب رقمًا جديدًا.';pg('forgot');return}
  setBusy(btn,true,'نتأكد من الرقم…');
  try{
    var res=await accountFn('reset_verify',{username:resetTargetUser,code:code});
    if(!res.ok){
      if(res.error==='bad_code'){m.textContent='الرقم خاطئ. تأكد منه في إيميلك.';return}
      if(res.error==='expired'){m.textContent='انتهت مدة هذا الرقم (١٠ دقائق). اضغط (أرسل الرقم مرة أخرى).';return}
      if(res.error==='too_many'){m.textContent='أخطأت في الرقم أكثر من مرة. ارجع واطلب رقمًا جديدًا.';return}
      m.textContent='توجد مشكلة في الإنترنت، حاول مرة أخرى.';return;
    }
    resetVerifiedCode=code;
    $('i-fnp1').value='';$('i-fnp2').value='';$('m-newpass').textContent='';
    pg('newpass');
  }finally{setBusy(btn,false)}
}
async function doResetPassword(btn){
  var p1=$('i-fnp1').value,p2=$('i-fnp2').value,m=$('m-newpass');
  m.className='msg';
  if(!resetTargetUser||!resetVerifiedCode){m.textContent='ارجع وابدأ الخطوات من جديد.';pg('forgot');return}
  if(normDigits(p1).length<8){m.textContent='كلمة المرور قصيرة، لازم ٨ أحرف أو أرقام على الأقل.';return}
  if(normDigits(p1)!==normDigits(p2)){m.textContent='الكلمتان غير متطابقتين. اكتبهما بالشكل نفسه.';return}
  setBusy(btn,true,'نحفظ كلمة المرور…');
  try{
    var res=await accountFn('reset_confirm',{username:resetTargetUser,code:resetVerifiedCode,password:p1});
    if(!res.ok){
      if(res.error==='bad_code'||res.error==='expired'||res.error==='too_many'){resetVerifiedCode='';pg('verify');$('m-verify').textContent='انتهت مدة الرقم أو حدث خطأ. اطلب رقمًا جديدًا.';return}
      m.textContent='تعذر حفظ كلمة المرور. تأكد من الإنترنت وحاول مرة أخرى.';return;
    }
    var targetU=res.username||resetTargetUser;resetTargetUser='';resetVerifiedCode='';
    var si=await signInWithAuthEmail(res.email,p1);
    toast('تم تغيير كلمة المرور ✓','ok');
    if(res.tfa_cleared)toast('أُلغيت كلمة المرور الإضافية وخرجت أجهزتك الأخرى. تستطيع تفعيلها من جديد من «🔐 الأمان».','ok',{ms:7000});
    if(!si.ok){showAuth();pg('login');$('i-lu').value=targetU;return}
    lsDel('fu');
    enter();
  }finally{setBusy(btn,false)}
}
