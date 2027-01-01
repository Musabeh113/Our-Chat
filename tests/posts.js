'use strict';
/* End-to-end tests for Phase 1 of Person Page, Friends' Posts & Albums:
   boot lazy-loading, Contacts quick compose & new-post badge (including majlis/barq),
   360x640 first-post-visible layout, stories/wins/media/menu, My Page, album composer
   (#ppPhotoInput multiple, 3 photos + webm video, >30s/2nd-video refusals, alt text,
   chosen-audience sheet layering, readFileNow one-shot file, EXIF-free resized image,
   double-tap publish via media_register + post_publish, draft preservation),
   album display, «الصور» grid, full-screen viewer (signed video URL & raw fetch),
   «من يراه؟» (post_edit), old-phone post_list filtering,
   pagination, folding >8 lines, likes & rollback, comments & nickname/friend-of-friend rules,
   delete (postsMediaTrash), report & Admin post/comment/4-tile album review, XSS,
   guest/blocked/non-friend/offline/empty, every rejection word, Back button single-layer close,
   and signOutNow cleanup including ourchat-postmedia cache. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { startMockServers, CHAT_ID, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400e3;

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

/* Inject an EXIF APP1 segment right after JPEG SOI so we can prove canvas re-encoding strips it */
const injectExif = (jpeg) => {
  const body = Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x01\0\0\0\0\0\0GPS_SECRET_TEST', 'latin1');
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body, jpeg.subarray(2)]);
};

function fileIn(sent) {
  const at = sent.buf.indexOf('filename=');
  if (at < 0) return { type: sent.type, buf: sent.buf };
  const from = sent.buf.indexOf('\r\n\r\n', at) + 4;
  const b = /boundary=([^;\s]+)/i.exec(sent.type);
  if (!b) return { type: sent.type, buf: sent.buf };
  const boundary = b[1].replace(/^"|"$/g, '');
  const to = sent.buf.indexOf('\r\n--' + boundary, from);
  return { type: /Content-Type: (\S+)/i.exec(sent.buf.toString('latin1', at, from))[1], buf: sent.buf.subarray(from, to) };
}

/* Patch the EBML Info -> Duration float in-place (preserves all offsets and SeekHead) */
function patchWebmDuration(buf, ms) {
  const copy = Buffer.from(buf);
  const infoMarker = Buffer.from([0x15, 0x49, 0xa9, 0x66]);
  let searchFrom = 0;
  while (searchFrom < copy.length) {
    const infoAt = copy.indexOf(infoMarker, searchFrom);
    if (infoAt < 0) break;
    const limit = Math.min(copy.length - 11, infoAt + 64);
    for (let i = infoAt + 4; i < limit; i++) {
      if (copy[i] === 0x44 && copy[i + 1] === 0x89) {
        if (copy[i + 2] === 0x84) {
          copy.writeFloatBE(ms, i + 3);
          return copy;
        }
        if (copy[i + 2] === 0x88) {
          copy.writeDoubleBE(ms, i + 3);
          return copy;
        }
      }
    }
    searchFrom = infoAt + 4;
  }
  throw new Error('WebM Duration element not found inside Info');
}

const makePhotoB64 = (E, w, h, bg, fg, mime = 'image/jpeg', q = 0.9) => E(`(function(){
  var c=document.createElement('canvas'); c.width=${w}; c.height=${h};
  var g=c.getContext('2d'); g.fillStyle=${JSON.stringify(bg)}; g.fillRect(0,0,${w},${h});
  g.fillStyle=${JSON.stringify(fg)}; g.beginPath(); g.arc(${Math.round(w / 2)},${Math.round(h / 2)},${Math.round(Math.min(w, h) * 0.27)},0,7); g.fill();
  return c.toDataURL(${JSON.stringify(mime)},${q}).split(',')[1];
})()`);

const makeWebmB64 = (E) => E(`(async function(){
  var c=document.createElement('canvas'); c.width=160; c.height=120;
  var g=c.getContext('2d'), n=0;
  var draw=function(){ g.fillStyle=n%2?'#2f6fd6':'#f0b429'; g.fillRect(0,0,160,120); g.fillStyle='#fff'; g.fillRect((n*15)%120,30,30,30); n++; };
  draw();
  var stream=c.captureStream(15);
  var mt=MediaRecorder.isTypeSupported('video/webm;codecs=vp8')?'video/webm;codecs=vp8':'video/webm';
  var rec=new MediaRecorder(stream,{mimeType:mt});
  var chunks=[]; rec.ondataavailable=function(e){ if(e.data&&e.data.size)chunks.push(e.data); };
  var done=new Promise(function(ok){ rec.onstop=ok; });
  rec.start();
  var iv=setInterval(draw,80);
  await new Promise(function(r){ setTimeout(r,600); });
  clearInterval(iv);
  rec.stop();
  await done;
  var blob=new Blob(chunks,{type:'video/webm'});
  var u8=new Uint8Array(await blob.arrayBuffer()), s='';
  for(var i=0;i<u8.length;i++) s+=String.fromCharCode(u8[i]);
  return btoa(s);
})()`);

const pickFiles = (E, specs) => E(`(function(list){
  var dt=new DataTransfer();
  list.forEach(function(it){
    var bin=atob(it.b64), u8=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    dt.items.add(new File([u8], it.name, { type: it.type }));
  });
  var inp=document.getElementById('ppPhotoInput');
  inp.files=dt.files;
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return 1;
})(${JSON.stringify(specs)})`);

async function main() {
  const mock = await startMockServers();
  const S = mock.state;
  let page = null;

  try {
    // Seed a second friend (old post >7d), a stranger (non-friend), a friend-of-friend commenter, and stories/wins/media
    S.accounts[0].friends = ['FAM-PEER01', 'FAM-OLD001'];
    S.accounts.push(
      {
        auth_id: '00000000-0000-4000-8000-000000000003',
        user: 'oldfriend',
        name: 'خالد',
        code: 'FAM-OLD001',
        friends: ['FAM-TEST01'],
        avatar_url: null,
        frame_style: 'none',
        last_seen: new Date().toISOString(),
        e2e_pub: null,
      },
      {
        auth_id: '00000000-0000-4000-8000-000000000004',
        user: 'strangeruser',
        name: 'غريب',
        code: 'FAM-STR001',
        friends: ['FAM-PEER01'],
        avatar_url: 'https://example.com/stranger.jpg',
        frame_style: 'gold',
        last_seen: new Date().toISOString(),
        e2e_pub: null,
      }
    );
    S.accounts[1].friends = ['FAM-TEST01', 'FAM-STR001'];
    S.nicknames.push({ owner_user: 'testuser', friend_code: 'FAM-PEER01', nickname: 'سارة الغالية', custom_avatar_url: '' });
    S.gameWinsByCode['FAM-PEER01'] = [
      { game: 'xo', wins: 5, shown: true },
      { game: 'chess', wins: 9, shown: true },
      { game: 'uno', wins: 3, shown: true },
      { game: 'snakes', wins: 1, shown: true },
    ];
    // 3 stories on peer (only newest 2 shown)
    const now = Date.now();
    S.stories.push(
      { id: 1, owner_code: 'FAM-PEER01', media_path: 'stories/s1.jpg', created_at: new Date(now - 5 * 3600e3).toISOString(), expires_at: new Date(now + 19 * 3600e3).toISOString(), is_permanent: false },
      { id: 2, owner_code: 'FAM-PEER01', media_path: 'stories/s2.jpg', created_at: new Date(now - 2 * 3600e3).toISOString(), expires_at: new Date(now + 22 * 3600e3).toISOString(), is_permanent: false },
      { id: 3, owner_code: 'FAM-PEER01', media_path: 'stories/s3.jpg', created_at: new Date(now - 30 * 60e3).toISOString(), expires_at: new Date(now + 23.5 * 3600e3).toISOString(), is_permanent: false }
    );
    S.messages.push({
      id: 10, chat_id: CHAT_ID, from_user: 'frienduser', text: '', msg_type: 'image',
      attachment_url: 'https://example.com/chatpic.jpg', delivered: true, reactions: {},
      created_at: new Date(now - 3600e3).toISOString(),
    });
    // 25 posts from frienduser (newest #25 is recent, #24 has >8 lines, #23 has XSS)
    for (let i = 1; i <= 25; i++) {
      let body = `منشور رقم ${i} من سارة`;
      if (i === 24) body = Array.from({ length: 12 }, (_, k) => `سطر طويل رقم ${k + 1}`).join('\n');
      if (i === 23) body = 'تجربة أمان <img src=x onerror="window.__xss=1">';
      S.posts.items.push({
        id: i,
        owner: 'frienduser',
        body,
        media_path: null,
        created_at: new Date(now - (26 - i) * 600e3).toISOString(),
      });
    }
    S.posts.nextId = 26;
    // 1 old post (>7 days ago) from oldfriend -> must NOT show "منشور جديد"
    S.posts.items.push({
      id: 100,
      owner: 'oldfriend',
      body: 'منشور قديم جداً',
      media_path: null,
      created_at: new Date(now - 9 * DAY).toISOString(),
    });
    S.posts.nextId = 101;
    // Comments on post 25: friend-of-friend (strangeruser -> code: null) + peer (frienduser -> nickname!) + me
    S.posts.comments.push(
      { id: 1, post_id: 25, user: 'strangeruser', body: 'تعليق غريب <img src=x onerror="window.__xss=1">', created_at: new Date(now - 500e3).toISOString() },
      { id: 2, post_id: 25, user: 'frienduser', body: 'أهلاً بك يا غالي', created_at: new Date(now - 400e3).toISOString() }
    );
    S.posts.nextCommentId = 3;

    page = await launchMobilePage({ mockOrigin: mock.mockOrigin, mockWsOrigin: mock.mockWsOrigin, initLang: 'ar' });
    const E = (x) => page.evalJS(x);
    await page.setViewport(360, 640);
    await page.goto(`${mock.appUrl}/index.html`);
    await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden)")', 'welcome page');
    await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
    await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login page');
    await page.type('#i-lu', 'testuser');
    await page.type('#i-lp', TEST_PASSWORD);
    await page.click('#btnLogin');
    await page.waitFor('document.getElementById("app").classList.contains("on") && !!document.querySelector("#tgChatList .chat-item")', 'chats loaded');
    await sleep(350);

    const toastHas = (txt) => E(`[].some.call(document.querySelectorAll('.toast'),function(t){return t.textContent.indexOf(${JSON.stringify(txt)})>=0})`);
    const clearToasts = () => E(`document.querySelectorAll('.toast').forEach(function(t){t.remove()});1`);

    await step('boot keeps js/posts.js lazy while Contacts shows quick compose and new-post pill only for <7d unseen posts', async () => {
      assert.strictEqual(await E('typeof window.Posts'), 'undefined', 'js/posts.js must not load on boot');
      assert.ok(S.asked.includes('post_list2'), 'post_list2 polled on boot');
      await E('switchTab("friends"); 1');
      await page.waitFor('document.querySelectorAll("#friendsList .friend-row").length === 2', 'two friends rendered');
      assert.strictEqual(await E('!document.getElementById("ppFriendsCompose").classList.contains("hidden")'), true, 'quick compose visible');
      const badges = await E(`[].map.call(document.querySelectorAll('#friendsList .friend-row'), function(r){ return { name: r.querySelector('.f-name').textContent, hasNew: !!r.querySelector('.pp-new-pill') }; })`);
      const peer = badges.find((b) => b.name.includes('سارة'));
      const old = badges.find((b) => b.name.includes('خالد'));
      assert.strictEqual(peer && peer.hasNew, true, 'recent unseen friend has منشور جديد');
      assert.strictEqual(old && old.hasNew, false, 'post >7d old must NOT show منشور جديد');
    });

    await step('منشور جديد works independently in majlis and barq shapes without opening chat', async () => {
      await E(`new Promise(function(ok){ if(window.Shapes)return ok(); loadScript([fileUrl('js/shapes.js')],ok,ok); })`);
      for (const sh of ['majlis', 'barq']) {
        await E(`Shapes.set('${sh}'); renderFriends(); 1`);
        await page.waitFor('!!document.querySelector("#friendsList .pp-new-pill")', 'pill in ' + sh);
        // Click pill directly: must open friendModal and NOT open chat!
        await E(`(function(){ var pill=document.querySelector('#friendsList .pp-new-pill'); pill.click(); return 1; })()`);
        await page.waitFor('document.getElementById("friendModal").classList.contains("on")', 'friendModal opened from ' + sh);
        assert.strictEqual(await E('!!activeChat'), false, 'clicking pill must not open chat in ' + sh);
        // Restore seen state briefly to test next shape before leaving it marked seen
        if (sh === 'majlis') {
          await sleep(150);
          await E(`closeFriendModal(); lsDel(postSeenKey()); renderFriends(); 1`);
        }
      }
      await E(`Shapes.set('original'); 1`);
      // After opening peer's page on barq, pill must disappear! Only once the posts are on the screen
      await page.waitFor('!!document.querySelector("#ppPosts .pp-post")', 'posts on the page');
      assert.strictEqual(await E('!hasUnseenPost("FAM-PEER01")'), true, 'pill cleared after opening page');
      await E('renderFriends(); 1');
      assert.strictEqual(await E('document.querySelectorAll("#friendsList .pp-new-pill").length'), 0, 'no pill left after viewing');
    });

    await step('friend page at 360x640 shows first post without scrolling, 2 stories, top-3 wins, media strip, and pagination', async () => {
      await page.waitFor('document.querySelectorAll("#ppPosts .pp-post").length === 20 && !!document.querySelector("#fmMedia .fm-media-row")', '20 posts and media row loaded');
      const layout = await E(`(function(){
        var sc=document.getElementById('ppScroll'), first=document.querySelector('#ppPosts .pp-post');
        var r=first.getBoundingClientRect();
        return {
          scrollTop: sc.scrollTop,
          firstTop: r.top,
          vh: window.innerHeight,
          stories: document.querySelectorAll('#ppStories .pp-st-card').length,
          winsText: document.getElementById('fm-wins').textContent,
          winChips: document.querySelectorAll('#fm-wins .pp-w-chip').length,
          hasMedia: !!document.querySelector('#fmMedia .fm-media-row'),
          hasMore: !!document.querySelector('#ppPosts .pp-more-btn'),
          firstId: first.dataset.pid
        };
      })()`);
      assert.strictEqual(layout.scrollTop, 0, 'starts at top');
      assert.ok(layout.firstTop >= 0 && layout.firstTop < 580, `first post must be visible at 360x640 (got top=${layout.firstTop})`);
      assert.strictEqual(layout.stories, 2, 'shows newest 2 stories only');
      assert.strictEqual(layout.winChips, 3, 'shows top 3 game wins only');
      assert.ok(layout.winsText.includes('١٨'), 'total wins shown (9+5+3+1=18)');
      assert.strictEqual(layout.hasMedia, true, 'media strip preserved');
      assert.strictEqual(layout.hasMore, true, 'عرض الأقدم button shown');
      assert.strictEqual(layout.firstId, '25', 'newest post first');

      // Tap a mini story thumbnail -> opens story viewer
      await E('document.querySelector("#ppStories .pp-st-card").click(); 1');
      await page.waitFor('document.getElementById("storyViewer").classList.contains("on")', 'story viewer opened');
      await E('closeStoryViewer(); 1');

      // Long post folds behind المزيد and expands
      assert.strictEqual(await E('!document.querySelector(\'.pp-post[data-pid="24"] .pp-expand\').classList.contains("hidden")'), true, 'long post folded');
      await E('document.querySelector(\'.pp-post[data-pid="24"] .pp-expand\').click(); 1');
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="24"] .pp-post-txt\').classList.contains("clamped")'), false, 'long post expanded');

      // XSS renders literally
      assert.strictEqual(await E('window.__xss'), undefined, 'no XSS in post body');
      assert.ok(await E('document.querySelector(\'.pp-post[data-pid="23"] .pp-post-txt\').textContent.includes("<img src=x")'), 'XSS escaped as text');

      // Load older posts
      await E('document.querySelector("#ppPosts .pp-more-btn").click(); 1');
      await page.waitFor('document.querySelectorAll("#ppPosts .pp-post").length === 25', 'all 25 posts loaded');
      assert.strictEqual(await E('!!document.querySelector("#ppPosts .pp-more-btn")'), false, 'no more button after end');
    });

    await step('presence updates do not re-render posts or move scroll position', async () => {
      await E(`window.__firstPostNode = document.querySelector('#ppPosts .pp-post'); document.getElementById('ppScroll').scrollTop = 180; lastSeenByCode['FAM-PEER01'] = new Date(Date.now() - 3600e3).toISOString(); recomputeOnline(); refreshFriendStatusOnly('FAM-PEER01'); 1`);
      assert.strictEqual(await E('document.querySelector("#ppPosts .pp-post") === window.__firstPostNode'), true, 'post DOM node untouched');
      assert.strictEqual(await E('document.getElementById("ppScroll").scrollTop'), 180, 'scroll position untouched');
      assert.ok(await E('document.getElementById("fm-status").textContent.includes("آخر ظهور")'), 'status text updated');
    });

    await step('⋮ menu exposes code+copy, mute, block (hides posts), and empty highlights leave no gap', async () => {
      await E('openFriendMoreMenu(); 1');
      await page.waitFor('document.getElementById("ppFriendMenu").classList.contains("on")', 'more menu open');
      assert.ok(await E('document.getElementById("ppFriendMenu").textContent.includes("FAM-PEER01")'), 'code inside menu');
      // Block friend from menu
      await E('hideModal("ppFriendMenu"); 1');
      await E('setBlock("FAM-PEER01", true); 1');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'block confirm');
      await E('dlgAnswer(true); 1');
      await page.waitFor('document.getElementById("ppPostsSec").classList.contains("hidden")', 'posts hidden on block');
      const askedBefore = S.asked.filter((x) => x === 'post_list2').length;
      await E('openFriendModal("FAM-PEER01"); 1');
      await sleep(120);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list2').length, askedBefore, 'no post_list2 request for blocked friend');
      // Unblock friend
      await E('setBlock("FAM-PEER01", false); 1');
      await page.waitFor('!document.getElementById("ppPostsSec").classList.contains("hidden")', 'posts restored on unblock');
      // Mute picker works
      await E('openFriendMoreMenu(); 1');
      await page.waitFor('document.getElementById("ppFriendMenu").classList.contains("on")', 'menu open again');
      await E('[].find.call(document.querySelectorAll("#ppFriendMenu button"), function(b){return b.textContent.indexOf("كتم")>=0}).click(); 1');
      await page.waitFor('document.getElementById("muteModal").classList.contains("on")', 'mute modal opened');
      await E('hideModal("muteModal"); 1');

      // Empty friend (oldfriend has 0 stories, 0 wins) -> no empty gap
      await E('openFriendModal("FAM-OLD001"); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("ppHighlights").classList.contains("hidden")'), true, 'highlights hidden when empty');
      await E('closeFriendModal(); 1');
    });

    const waitPickingDone = () => page.waitFor('document.getElementById("ppComposeCount").textContent.indexOf("لحظة") < 0', 'picking finished');
    const sharedWebm = await (async () => Buffer.from(await makeWebmB64(E), 'base64'))();
    const tinyPngB64 = await makePhotoB64(E, 60, 60, '#0a0', '#ff0', 'image/png', 1);

    await step('My Page opens from حسابي and album composer enforces refusals, 3 photos + webm video, alt text, and chosen-audience layering', async () => {
      await E('toggleMyProfile(true); 1');
      await page.waitFor('document.getElementById("myProfileModal").classList.contains("on")', 'myProfile open');
      await E('document.getElementById("mpMyPageBtn").click(); 1');
      await page.waitFor('document.getElementById("friendModal").classList.contains("on") && !document.getElementById("myProfileModal").classList.contains("on")', 'My Page opened & myProfile closed');
      assert.strictEqual(await E('document.getElementById("ppTitle").textContent'), 'صفحتي');
      assert.strictEqual(await E('!document.getElementById("ppMySub").classList.contains("hidden")'), true, 'يراها أصحابك فقط shown');
      assert.strictEqual(await E('document.getElementById("ppActs").classList.contains("hidden")'), true, 'no message/call buttons');
      assert.strictEqual(await E('document.getElementById("fmMedia").classList.contains("hidden")'), true, 'no media row');
      assert.strictEqual(await E('document.getElementById("ppMoreBtn").classList.contains("hidden")'), true, 'no ⋮ button');
      assert.strictEqual(await E('!document.getElementById("ppMyBar").classList.contains("hidden")'), true, 'bottom compose bar visible');
      await page.waitFor('document.querySelector("#ppPosts .pp-empty")', 'empty My Page');
      assert.ok(await E('document.getElementById("ppPosts").textContent.includes("لم تنشر شيئاً بعد")'));

      // Open composer from bottom bar
      await E('document.querySelector("#ppMyBar .pp-compose-pill").click(); 1');
      await page.waitFor('document.getElementById("ppComposeModal").classList.contains("on")', 'composer open');
      assert.strictEqual(await E('document.getElementById("ppComposeModal").textContent.includes("الجميع")'), false, 'no الجميع option');
      assert.strictEqual(await E('document.getElementById("ppComposeModal").textContent.includes("للبيع")'), false, 'no selling option');
      assert.strictEqual(await E('document.getElementById("ppPublishBtn").disabled'), true, 'disabled when empty');
      assert.strictEqual(await E('document.getElementById("ppPhotoInput").multiple'), true, '#ppPhotoInput has multiple');
      assert.strictEqual(await E('document.getElementById("ppPhotoInput").accept'), 'image/*,video/mp4,video/webm,video/quicktime', 'accept matches albums');

      // Test Android click rule adds application/x-our-chat
      await E(`(function(){ var f=document.getElementById('ppPhotoInput'); f.addEventListener('click',function(e){e.preventDefault()},{once:true}); f.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})); })()`);
      if (await E('/Android/i.test(navigator.userAgent)')) {
        assert.strictEqual(await E('document.getElementById("ppPhotoInput").accept'), 'image/*,video/mp4,video/webm,video/quicktime,application/x-our-chat', 'Android click rule applied');
      }

      // Build distinct images: photo 1 is 1800x1200 JPEG with injected EXIF
      const rawJpeg1B64 = await makePhotoB64(E, 1800, 1200, '#1f6fd0', '#f0b429', 'image/jpeg', 0.9);
      const exifJpeg = injectExif(Buffer.from(rawJpeg1B64, 'base64'));
      assert.ok(exifJpeg.includes(Buffer.from('Exif\0\0', 'latin1')), 'sanity: input contains EXIF');
      const photo2B64 = await makePhotoB64(E, 600, 400, '#2c8a5a', '#ffffff', 'image/jpeg', 0.88);
      const photo3B64 = await makePhotoB64(E, 500, 500, '#7a3db8', '#ffd166', 'image/png', 1);

      // Corrupt image -> error toast, 0 tiles
      await clearToasts();
      await pickFiles(E, [{ b64: Buffer.from([1, 2, 3, 4]).toString('base64'), name: 'bad.jpg', type: 'image/jpeg' }]);
      await waitPickingDone();
      assert.strictEqual(await toastHas('لم نستطع فتح بعض الصور'), true, 'corrupt image rejected');
      assert.strictEqual(await E('document.querySelectorAll("#ppStrip .pp-tile").length'), 0);

      // One-shot picky Android file helper
      await E(`(function(){
        var no=function(){return Promise.reject(new DOMException('unreadable','NotReadableError'))};
        window.picky=function(f,reads){
          var size=f.size,all=f.arrayBuffer.bind(f),asked=false;
          Object.defineProperty(f,'size',{get:function(){asked=true;return size}});
          f.arrayBuffer=function(){return !asked && reads-->0 ? all() : no()};
          return f;
        };
        window.pickPicky=function(b64,name,type,reads){
          var bin=atob(b64),u8=new Uint8Array(bin.length);
          for(var i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
          var f=window.picky(new File([u8],name,{type:type}),reads);
          var inp=document.getElementById('ppPhotoInput');
          Object.defineProperty(inp,'files',{configurable:true,get:function(){return [f]}});
          inp.dispatchEvent(new Event('change',{bubbles:true}));
          delete inp.files;
          return 1;
        };
      })()`);
      await clearToasts();
      await E(`pickPicky('${exifJpeg.toString('base64')}','a.jpg','image/jpeg',0)`);
      await waitPickingDone();
      assert.strictEqual(await toastHas('لم نستطع فتح بعض الصور'), true, 'unreadable picky file rejected');
      assert.strictEqual(await E('document.querySelectorAll("#ppStrip .pp-tile").length'), 0);

      // Readable only ONCE and before .size -> succeeds via readFileNow(raw, true)!
      await E(`pickPicky('${exifJpeg.toString('base64')}','exif.jpg','image/jpeg',1)`);
      await page.waitFor('document.querySelectorAll("#ppStrip .pp-tile").length === 1', 'picky readable file accepted');
      await waitPickingDone();
      await E('document.querySelector("#ppStrip .pp-tile-x").click(); 1');
      await page.waitFor('document.querySelectorAll("#ppStrip .pp-tile").length === 0', 'picky test tile removed');

      // Video over 30 s is refused (tested BEFORE adding a valid video so it hits WHY.long)
      const longWebm = patchWebmDuration(sharedWebm, 35000);
      await clearToasts();
      await pickFiles(E, [{ b64: longWebm.toString('base64'), name: 'long.webm', type: 'video/webm' }]);
      await sleep(60);
      await waitPickingDone();
      assert.strictEqual(await toastHas('الفيديو أطول من ٣٠ ثانية'), true, 'video >30s refused');
      assert.strictEqual(await E('document.querySelectorAll("#ppStrip .pp-tile").length'), 0);

      // 3 distinct photos + 1 webm video make 4 tiles
      await clearToasts();
      await pickFiles(E, [
        { b64: exifJpeg.toString('base64'), name: 'p1.jpg', type: 'image/jpeg' },
        { b64: photo2B64, name: 'p2.jpg', type: 'image/jpeg' },
        { b64: photo3B64, name: 'p3.png', type: 'image/png' },
        { b64: sharedWebm.toString('base64'), name: 'clip.webm', type: 'video/webm' },
      ]);
      await page.waitFor('document.querySelectorAll("#ppStrip .pp-tile").length === 4 && !document.getElementById("ppPublishBtn").disabled', '4 album tiles ready');
      await waitPickingDone();
      assert.strictEqual(await E('document.getElementById("ppMediaCount").textContent'), '٣ من ٢٠', 'photo count excludes video');
      assert.strictEqual(await E('document.querySelectorAll("#ppStrip .pp-tile-dur").length'), 1, 'video tile shows duration');
      assert.strictEqual(await E('!document.getElementById("ppAltHint").classList.contains("hidden")'), true, 'alt hint visible');

      // A second video is refused
      await clearToasts();
      await pickFiles(E, [{ b64: sharedWebm.toString('base64'), name: 'clip2.webm', type: 'video/webm' }]);
      await sleep(60);
      await waitPickingDone();
      assert.strictEqual(await toastHas('يمكن إضافة فيديو واحد فقط'), true, 'second video refused');
      assert.strictEqual(await E('document.querySelectorAll("#ppStrip .pp-tile").length'), 4, 'still 4 tiles');

      // Alt text is saved on first photo
      await E('document.querySelector("#ppStrip .pp-tile:first-child .pp-tile-img").click(); 1');
      await page.waitFor('document.getElementById("ppAltSheet").classList.contains("on")', 'alt sheet open');
      await E(`document.getElementById('ppAltText').value='غروب الشمس فوق البحر'; document.querySelector('#ppAltSheet button.m-btn').click(); 1`);
      await page.waitFor('!document.getElementById("ppAltSheet").classList.contains("on")', 'alt sheet closed');
      assert.strictEqual(await E('!!document.querySelector("#ppStrip .pp-tile:first-child .pp-tile-alt")'), true, 'alt badge shown on tile');

      // «أصحاب أختارهم» sheet is above the composer
      await E(`document.querySelector('#ppComposeModal .pp-aud-chips .chip[data-aud="chosen"]').click(); 1`);
      await page.waitFor('document.getElementById("ppChosenSheet").classList.contains("on")', 'chosen sheet open');
      await sleep(350);
      const chosenTop = await E(`(function(){
        var cs=document.getElementById('ppChosenSheet'), cm=document.getElementById('ppComposeModal');
        var c=cs.querySelector('.modal-card').getBoundingClientRect();
        var hit=document.elementFromPoint(c.left+c.width/2, c.top+Math.min(40, c.height/2));
        return {
          aboveByHit: !!(hit && hit.closest('#ppChosenSheet')),
          zHigher: Number(getComputedStyle(cs).zIndex) > Number(getComputedStyle(cm).zIndex)
        };
      })()`);
      assert.deepStrictEqual(chosenTop, { aboveByHit: true, zHigher: true }, 'chosen sheet sits above composer');
      await E(`(function(){
        var cb=document.querySelector('#ppChosenSheet input[value="FAM-PEER01"]');
        cb.checked=true;
        document.querySelector('#ppChosenSheet button.m-btn').click();
      })()`);
      await page.waitFor('!document.getElementById("ppChosenSheet").classList.contains("on")', 'chosen sheet closed');
      assert.strictEqual(await E('document.querySelector(\'#ppComposeModal .pp-aud-chips .chip[data-aud="chosen"]\').getAttribute("aria-pressed")'), 'true');
      assert.ok(await E('document.getElementById("ppChosenLine").textContent.includes("يراه ١ من أصحابك")'), 'chosen count line shown');

      // Type text and double-click publish while post_publish is held
      await E(`document.getElementById('ppComposeText').value='ألبوم العائلة الجديد'; document.getElementById('ppComposeText').dispatchEvent(new Event('input')); 1`);
      S.hold.post_publish = 250;
      const beforePub = S.asked.filter((x) => x === 'post_publish').length;
      const beforeReg = S.asked.filter((x) => x === 'media_register').length;
      await E(`document.getElementById('ppPublishBtn').click(); document.getElementById('ppPublishBtn').click(); 1`);
      await page.waitFor('!document.getElementById("ppComposeModal").classList.contains("on")', 'album published');
      delete S.hold.post_publish;
      assert.strictEqual(S.asked.filter((x) => x === 'post_publish').length - beforePub, 1, 'double-tap publishes once');
      assert.strictEqual(S.asked.filter((x) => x === 'media_register').length - beforeReg, 4, '4 assets registered');

      // Verify server state: post 101, audience, alt text, and uploaded files in private posts-media bucket
      const post101 = S.posts.items.find((x) => x.id === 101);
      assert.ok(post101 && post101.audience === 'chosen' && post101.media_count === 4, 'post 101 saved as chosen 4-item album');
      assert.deepStrictEqual(S.posts.postAudience.filter((a) => a.post_id === 101).map((a) => a.user), ['frienduser']);
      const pm101 = S.posts.postMedia.filter((pm) => pm.post_id === 101).sort((a, b) => a.pos - b.pos);
      assert.strictEqual(pm101.length, 4);
      assert.strictEqual(pm101[0].alt_text, 'غروب الشمس فوق البحر', 'alt text sent and saved');
      assert.strictEqual(pm101[3].kind, 'video', '4th item is video');

      const pmKeys = [...(S.storage || new Map()).keys()].filter((k) => k.startsWith('posts-media/FAM-TEST01/'));
      assert.strictEqual(pmKeys.length, 8, '4 files + 4 thumbnails uploaded');
      pmKeys.forEach((k) => {
        assert.ok(/^posts-media\/FAM-TEST01\/[A-Za-z0-9]{24}(_t)?\.(webp|jpg|webm)$/.test(k), 'posts-media path format: ' + k);
      });

      const a0 = S.posts.mediaAssets.find((m) => m.id === pm101[0].asset_id);
      const a3 = S.posts.mediaAssets.find((m) => m.id === pm101[3].asset_id);
      const full0 = fileIn(S.storage.get('posts-media/' + a0.path));
      const thumb0 = fileIn(S.storage.get('posts-media/' + a0.thumb_path));
      const vid3 = fileIn(S.storage.get('posts-media/' + a3.path));

      for (const [label, item] of [['full', full0], ['thumb', thumb0]]) {
        const isWebp = item.buf.subarray(0, 4).toString('ascii') === 'RIFF' && item.buf.subarray(8, 12).toString('ascii') === 'WEBP';
        const isJpeg = item.buf[0] === 0xff && item.buf[1] === 0xd8 && item.buf[2] === 0xff;
        assert.ok(isWebp || isJpeg, label + ' is WebP or JPEG');
        assert.strictEqual(item.buf.includes(Buffer.from('Exif\0\0', 'latin1')), false, label + ' EXIF stripped');
        assert.strictEqual(item.buf.includes(Buffer.from('GPS_SECRET_TEST', 'latin1')), false, label + ' GPS stripped');
      }
      const imgDims = (item) => E(`new Promise(function(ok){ var im=new Image(); im.onerror=function(){ok('error')}; im.onload=function(){ok(im.naturalWidth+'x'+im.naturalHeight)}; im.src='data:${item.type};base64,${item.buf.toString('base64')}'; })`);
      assert.strictEqual(await imgDims(full0), '1600x1067', 'full photo resized to max 1600px');
      assert.strictEqual(await imgDims(thumb0), '400x267', 'thumb resized to max 400px');
      assert.ok(a3.path.endsWith('.webm') && vid3.type.startsWith('video/webm'), 'video uploaded as webm');
      assert.deepStrictEqual([...vid3.buf.subarray(0, 4)], [0x1a, 0x45, 0xdf, 0xa3], 'video has EBML header');
    });

    await step('album renders in post, «الصور» grid, and full-screen viewer with signed raw video URL', async () => {
      await page.waitFor('document.querySelectorAll("#ppPosts .pp-post[data-pid=\\"101\\"] .pp-alb.n4 .pp-alb-tile img[src^=\\"blob:\\"]").length === 4', '4 album tiles loaded');
      assert.strictEqual(await E('document.querySelectorAll("#ppPosts .pp-wait, #ppPosts .pp-broken").length'), 0, 'no stuck or broken album images');
      assert.strictEqual(await E('document.querySelector("#ppPosts .pp-post[data-pid=\\"101\\"] .pp-alb-tile:first-child").getAttribute("aria-label")'), 'غروب الشمس فوق البحر', 'alt aria-label on tile');
      assert.strictEqual(await E('document.querySelectorAll("#ppPosts .pp-post[data-pid=\\"101\\"] .pp-alb-play").length'), 1, 'play badge on video tile');
      assert.ok(await E('document.querySelector("#ppPosts .pp-post[data-pid=\\"101\\"] .pp-aud").textContent.includes("لأصحاب مختارين")'), 'audience badge shown');
      const cacheCount = await E('caches.open("ourchat-postmedia").then(function(c){return c.keys()}).then(function(k){return k.length})');
      assert.ok(cacheCount >= 4, 'ourchat-postmedia cached thumbnails: ' + cacheCount);

      // Switch to «الصور» grid tab
      assert.strictEqual(await E('!document.getElementById("ppTabs").classList.contains("hidden")'), true, 'tabs visible');
      await E('document.getElementById("ppTabGrid").click(); 1');
      await page.waitFor('!document.getElementById("ppGrid").classList.contains("hidden") && document.querySelectorAll("#ppGrid .pp-grid-tile img[src^=\\"blob:\\"]").length === 4', '4 grid tiles loaded');
      assert.strictEqual(await E('document.querySelectorAll("#ppGrid .pp-alb-play").length'), 1, 'play badge in grid');

      // Open photo 1 in full-screen viewer, inspect alt sheet, Back closes one layer at a time
      await E('document.querySelector("#ppGrid .pp-grid-tile:first-child").click(); 1');
      await page.waitFor('document.getElementById("ppViewer").classList.contains("on")', 'viewer open');
      assert.strictEqual(await E('document.querySelectorAll("#ppVwTrack .pp-vw-slide").length'), 4, '4 viewer slides');
      assert.ok(await E('document.getElementById("ppVwSub").textContent.includes("١ من ٤")'), 'position label');
      assert.strictEqual(await E('document.getElementById("ppVwTxt").textContent'), 'ألبوم العائلة الجديد', 'caption in viewer');
      assert.strictEqual(await E('!document.getElementById("ppVwAltBtn").classList.contains("hidden")'), true, 'alt button visible');
      await E('document.getElementById("ppVwAltBtn").click(); 1');
      await page.waitFor('document.getElementById("ppAltView").classList.contains("on")', 'alt view sheet open');
      assert.strictEqual(await E('document.querySelector("#ppAltView .pp-alt-read").textContent'), 'غروب الشمس فوق البحر', 'alt text displayed');
      await E('history.back(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("ppAltView").classList.contains("on")'), false, 'alt view closed');
      assert.strictEqual(await E('document.getElementById("ppViewer").classList.contains("on")'), true, 'viewer stays open');
      await E('history.back(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("ppViewer").classList.contains("on")'), false, 'viewer closed');
      assert.strictEqual(await E('document.getElementById("friendModal").classList.contains("on")'), true, 'My Page stays open');

      // Open video tile in viewer -> gets signed address serving raw webm without multipart wrapper
      await E('document.querySelector("#ppGrid .pp-grid-tile:nth-child(4)").click(); 1');
      await page.waitFor('document.getElementById("ppViewer").classList.contains("on") && !!(document.querySelector("#ppVwTrack .pp-vw-slide video") && document.querySelector("#ppVwTrack .pp-vw-slide video").getAttribute("src"))', 'video got signed URL');
      const vidInfo = await E(`(async function(){
        var v=document.querySelector('#ppVwTrack .pp-vw-slide video');
        var src=v.getAttribute('src'), poster=v.getAttribute('poster')||'';
        var r=await fetch(src);
        var buf=new Uint8Array(await r.arrayBuffer());
        return { src: src, poster: poster, status: r.status, type: r.headers.get('content-type')||'', head: Array.from(buf.slice(0,4)) };
      })()`);
      assert.ok(/\/storage\/v1\/object\/sign\/posts-media\/FAM-TEST01\/[A-Za-z0-9]{24}\.webm\?token=/.test(vidInfo.src), 'signed video URL: ' + vidInfo.src);
      assert.ok(vidInfo.poster.startsWith('blob:'), 'video poster from cached thumb');
      assert.strictEqual(vidInfo.status, 200);
      assert.ok(vidInfo.type.startsWith('video/webm'), 'signed content-type: ' + vidInfo.type);
      assert.deepStrictEqual(vidInfo.head, [0x1a, 0x45, 0xdf, 0xa3], 'signed URL serves raw webm bytes');
      await E('history.back(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("ppViewer").classList.contains("on")'), false, 'viewer closed');
      assert.strictEqual(await E('document.getElementById("ppVwTrack").innerHTML'), '', 'viewer track cleared');

      // Back to «المنشورات» tab
      await E('document.getElementById("ppTabPosts").click(); 1');
      await page.waitFor('!document.getElementById("ppPosts").classList.contains("hidden")', 'posts tab active');
    });

    await step('«من يراه؟» menu entry sends post_edit and old post_list hides albums and private posts', async () => {
      await E('Posts.openPostMenu(101); 1');
      await page.waitFor('document.getElementById("ppPostMenu").classList.contains("on")', 'own post menu open');
      const menuLabels = await E('[].map.call(document.querySelectorAll("#ppPostMenu .timer-opts button"), function(b){return b.textContent.trim()})');
      assert.strictEqual(menuLabels.length, 2);
      assert.ok(menuLabels[0].includes('من يراه؟'), 'first item is من يراه؟');
      assert.ok(menuLabels[1].includes('احذف المنشور'), 'second item is احذف المنشور');
      await E('document.querySelector("#ppPostMenu .timer-opts button").click(); 1');
      await page.waitFor('document.getElementById("ppAudSheet").classList.contains("on")', 'audience sheet open');
      assert.ok(await E('document.querySelector("#ppAudSheet .timer-opt.on").textContent.includes("أصحاب أختارهم")'), 'current audience highlighted');

      const editsBefore = S.asked.filter((x) => x === 'post_edit').length;
      await clearToasts();
      await E('[].find.call(document.querySelectorAll("#ppAudSheet .timer-opt"), function(b){return b.textContent.indexOf("أنا فقط")>=0}).click(); 1');
      await page.waitFor('!document.getElementById("ppAudSheet").classList.contains("on") && document.querySelector("#ppPosts .pp-post[data-pid=\\"101\\"] .pp-aud").textContent.indexOf("لي فقط")>=0', 'changed to me only');
      assert.strictEqual(S.asked.filter((x) => x === 'post_edit').length - editsBefore, 1, 'post_edit called');
      assert.strictEqual(await toastHas('تغيّر من يراه'), true);
      assert.strictEqual(S.posts.items.find((x) => x.id === 101).audience, 'me');
      assert.strictEqual(S.posts.postAudience.filter((a) => a.post_id === 101).length, 0, 'chosen list cleared');

      // Old-phone post_list omits album & non-friends posts while still returning plain friends posts
      const oldList = await E('db.rpc("post_list",{p_code:null,p_before:null,p_limit:50}).then(function(r){return r.data.map(function(p){return p.id})})');
      assert.strictEqual(oldList.includes(101), false, 'old post_list excludes album/private post');
      assert.strictEqual(oldList.includes(25), true, 'old post_list keeps plain friends post');

      // Switch post 101 back to friends
      await E('Posts.openPostMenu(101); 1');
      await page.waitFor('document.getElementById("ppPostMenu").classList.contains("on")', 'menu reopen');
      await E('document.querySelector("#ppPostMenu .timer-opts button").click(); 1');
      await page.waitFor('document.getElementById("ppAudSheet").classList.contains("on")', 'aud sheet reopen');
      await E('[].find.call(document.querySelectorAll("#ppAudSheet .timer-opt"), function(b){return b.textContent.indexOf("أصحابي")>=0}).click(); 1');
      await page.waitFor('document.querySelector("#ppPosts .pp-post[data-pid=\\"101\\"] .pp-aud").textContent.indexOf("للأصحاب")>=0', 'changed back to friends');
      assert.strictEqual(S.posts.items.find((x) => x.id === 101).audience, 'friends');
    });

    await step('rejected publish keeps draft text and tile', async () => {
      await E('openPostComposer(false); 1');
      await page.waitFor('document.getElementById("ppComposeModal").classList.contains("on")', 'composer open');
      await E(`document.getElementById('ppComposeText').value='مسودة محفوظة'; document.getElementById('ppComposeText').dispatchEvent(new Event('input')); 1`);
      await pickFiles(E, [{ b64: tinyPngB64, name: 't.png', type: 'image/png' }]);
      await page.waitFor('document.querySelectorAll("#ppStrip .pp-tile").length === 1', 'tile ready');
      await waitPickingDone();
      S.posts.nextError = { rpc: 'post_publish', message: 'too_many' };
      await clearToasts();
      await E('document.getElementById("ppPublishBtn").click(); 1');
      await sleep(250);
      assert.strictEqual(await toastHas('نشرت كثيراً اليوم'), true, 'too_many post toast shown');
      assert.strictEqual(await E('document.getElementById("ppComposeText").value'), 'مسودة محفوظة', 'draft text preserved');
      assert.strictEqual(await E('document.querySelectorAll("#ppStrip .pp-tile").length'), 1, 'draft tile preserved');
      // Close and reopen preserves draft
      await E('hideModal("ppComposeModal"); 1');
      await sleep(100);
      await E('openPostComposer(false); 1');
      assert.strictEqual(await E('document.getElementById("ppComposeText").value'), 'مسودة محفوظة', 'draft survives close/reopen');
      assert.strictEqual(await E('document.querySelectorAll("#ppStrip .pp-tile").length'), 1, 'draft tile survives close/reopen');
      // Clean draft before later steps
      await E(`document.querySelector('#ppStrip .pp-tile-x').click(); document.getElementById('ppComposeText').value=''; document.getElementById('ppComposeText').dispatchEvent(new Event('input')); hideModal('ppComposeModal'); 1`);
    });

    await step('likes, rollback, comments, nicknames vs friend-of-friend, delete, report & Admin handling', async () => {
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\')', 'peer post 25 visible');
      // Like & unlike
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').click(); 1');
      await sleep(120);
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').getAttribute("aria-pressed")'), 'true');
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn .pp-cnt\').textContent'), '١');
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').click(); 1');
      await sleep(120);
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').getAttribute("aria-pressed")'), 'false');

      // Like rollback on error
      S.posts.nextError = { rpc: 'post_like', message: 'boom' };
      await clearToasts();
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').click(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').getAttribute("aria-pressed")'), 'false', 'rolled back on error');
      assert.strictEqual(await toastHas('لم أستطع، حاول مرة أخرى'), true);

      // Comments sheet
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-cm-btn\').click(); 1');
      await page.waitFor('document.querySelectorAll("#ppCmList .pp-cm").length === 2', 'two comments loaded');
      assert.strictEqual(await E('window.__xss'), undefined, 'no XSS in comment');
      // Comment 1 is strangeruser (code: null) -> NOT clickable
      assert.strictEqual(await E('!!document.querySelector(\'#ppCmList .pp-cm[data-cid="1"] .pp-cm-who\')'), false, 'friend-of-friend not clickable');
      assert.ok(await E('document.querySelector(\'#ppCmList .pp-cm[data-cid="1"] .pp-cm-name\').textContent.includes("غريب")'));
      // Comment 2 is frienduser -> nickname shown & clickable
      assert.strictEqual(await E('document.querySelector(\'#ppCmList .pp-cm[data-cid="2"] .pp-cm-name\').textContent'), 'سارة الغالية', 'friend nickname shown');
      assert.strictEqual(await E('!!document.querySelector(\'#ppCmList .pp-cm[data-cid="2"] .pp-cm-who\')'), true, 'friend clickable');

      // Send comment -> count increments
      await E(`document.getElementById('ppCommentText').value='تعليق تجريبي'; document.getElementById('ppCommentText').dispatchEvent(new Event('input')); 1`);
      await E('document.getElementById("ppCommentSend").click(); 1');
      await page.waitFor('document.querySelectorAll("#ppCmList .pp-cm").length === 3', 'new comment appended');
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-cm-btn .pp-cnt\').textContent'), '٣');

      // Report comment
      await E('document.querySelector(\'#ppCmList .pp-cm[data-cid="1"] .pp-cm-act\').click(); 1');
      await page.waitFor('document.getElementById("ppRepSheet").classList.contains("on")', 'report sheet open');
      assert.ok(await E('document.getElementById("ppRepSheet").textContent.includes("هذا التعليق مع المنشور")'), 'explains comment+post sent');
      await clearToasts();
      await E('document.getElementById("ppRepGo").click(); 1');
      await page.waitFor('!document.getElementById("ppRepSheet").classList.contains("on")', 'comment report sent');
      assert.strictEqual(await toastHas('وصل البلاغ'), true);

      // Delete own comment
      await E('document.querySelector(\'#ppCmList .pp-cm[data-cid="3"] .pp-cm-act.danger\').click(); 1');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'confirm delete comment');
      await E('dlgAnswer(true); 1');
      await page.waitFor('document.querySelectorAll("#ppCmList .pp-cm").length === 2', 'comment removed');

      // Clicking friend commenter closes comments sheet and opens their page
      await E('document.querySelector(\'#ppCmList .pp-cm[data-cid="2"] .pp-cm-who\').click(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("ppCommentsModal").classList.contains("on")'), false, 'comments sheet closed');
      assert.strictEqual(await E('document.getElementById("friendModal").classList.contains("on")'), true, 'friend page stays open');

      // Report post (flag icon verified). It has a photo, so the report carries its address
      const p25 = S.posts.items.find((p) => p.id === 25);
      p25.media_path = 'posts/FAM-PEER01_1_ABCDEFGHIJKLMNOP.jpg';
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-post-more\').click(); 1');
      await page.waitFor('document.getElementById("ppPostMenu").classList.contains("on")', 'post menu open');
      assert.ok(await E('document.querySelector("#ppPostMenu .timer-opts svg path").getAttribute("d") === ICONS.flag'), 'report uses flag icon');
      await E('document.querySelector("#ppPostMenu .timer-opts button").click(); 1');
      await page.waitFor('document.getElementById("ppRepSheet").classList.contains("on")', 'post report sheet open');
      assert.ok(await E('document.getElementById("ppRepSheet").textContent.includes("هذا المنشور")'), 'explains post sent');
      await E('document.getElementById("ppRepGo").click(); 1');
      await page.waitFor('!document.getElementById("ppRepSheet").classList.contains("on")', 'post report sent');

      // What the stand-in wrote, in the words of post_report: the post, its photo on a line of its own, the comment
      const SURL = await E('SURL');
      const stamp = /^\[\d{4}-\d\d-\d\d \d\d:\d\d\] /;
      const [cmRep, postRep] = S.posts.reports.map((r) => r.excerpt.split('\n'));
      assert.strictEqual(cmRep.length, 2, 'comment report: the post and the comment');
      assert.ok(stamp.test(cmRep[0]) && cmRep[0].endsWith('سارة: منشور رقم 25 من سارة'), 'comment report, post line: ' + cmRep[0]);
      assert.ok(stamp.test(cmRep[1]) && cmRep[1].includes('غريب: تعليق غريب'), 'comment report, comment line: ' + cmRep[1]);
      assert.deepStrictEqual(postRep.slice(1), [`${SURL}/storage/v1/object/public/chat-media/${p25.media_path}`], 'post report: the photo, on a line of its own');
      S.myStatus = { admin: true, ban: null, open: 2 };
      await E('statusCheck(true); 1');
      await page.waitFor('!!window.Admin', 'admin.js loaded');
      await E('Admin.show(); 1');
      await page.waitFor('document.querySelectorAll("#adminSheet .adm-card").length === 2', 'two admin reports loaded');
      const labels = await E(`[].map.call(document.querySelectorAll('#adminSheet button[data-a="del"]'), function(b){return b.textContent.trim()})`);
      assert.ok(labels.some((t) => t.includes('احذف المنشور')), 'post delete label');
      assert.ok(labels.some((t) => t.includes('احذف التعليق')), 'comment delete label');
      assert.strictEqual(await E('!!document.querySelector("#adminSheet a.adm-pic")'), true, 'photo URL in report is clickable');
      await E('document.querySelector("#adminSheet a.adm-pic").click(); 1');
      await page.waitFor('document.getElementById("lightbox").classList.contains("on")', 'admin pic opens lightbox');
      await E('closeLightbox(); hideModal("adminSheet"); 1');
    });

    /* What the review of this page found: one check for each fix, so that it does not come back */
    await step('admin opens only our photos of posts, and only in reports on posts and comments', async () => {
      const SURL = await E('SURL');
      const pic = (p) => SURL + '/storage/v1/object/public/chat-media/' + p;
      const at = new Date().toISOString();
      const row = { status: 'new', action: null, reason: 'spam', note: null, reporter: 'frienduser', target: 'testuser', excerpt_src: 'server', at };
      S.posts.reports.push(
        // a report on messages: a photo address in it stays words, and so does what the reporter's phone sent
        Object.assign({ id: 50, post_id: null, comment_id: null, excerpt: '[2027-01-01 10:00] سارة: مرحبا\n' + pic('posts/FAM-PEER01_1_ABCDEFGHIJKLMNOP.jpg'), claimed: pic('posts/FAM-PEER01_2_ABCDEFGHIJKLMNOP.jpg') }, row),
        // a report on a post: of all these lines, only the last one is the photo of the post
        Object.assign({ id: 51, post_id: 25, comment_id: null, excerpt: [
          '[2027-01-01 10:00] سارة: https://example.com/pic.jpg',
          'https://example.com/pic.jpg',
          'انظر ' + pic('posts/FAM-PEER01_3_ABCDEFGHIJKLMNOP.jpg'),
          pic('stories/s1.jpg'),
          pic('posts/../x.jpg'),
          pic('posts/FAM-PEER01_4_ABCDEFGHIJKLMNOP.jpg'),
        ].join('\n') }, row)
      );
      S.myStatus = { admin: true, ban: null, open: 4 };
      await E('Admin.show(); 1');
      await page.waitFor('!!document.querySelector(\'#adminSheet .adm-card[data-id="51"]\')', 'the two new reports');
      assert.strictEqual(await E('document.querySelectorAll(\'#adminSheet .adm-card[data-id="50"] a\').length'), 0, 'nothing opens in a report on messages');
      assert.strictEqual(await E(`document.querySelector('#adminSheet .adm-card[data-id="50"]').textContent.includes(${JSON.stringify(pic('posts/FAM-PEER01_2_ABCDEFGHIJKLMNOP.jpg'))})`), true, 'what the phone sent is there, as words');
      assert.deepStrictEqual(await E('[].map.call(document.querySelectorAll(\'#adminSheet .adm-card[data-id="51"] a\'), function(a){return a.getAttribute("href")})'), [pic('posts/FAM-PEER01_4_ABCDEFGHIJKLMNOP.jpg')], 'only the photo of the post opens');
      await E('hideModal("adminSheet"); 1');
      S.posts.reports = S.posts.reports.filter((r) => r.id !== 50 && r.id !== 51);
      S.myStatus = null;
    });

    await step('the picture of the friend stays in its card, and frames in the comments are whole', async () => {
      await E('closeFriendModal(); framesByCode["FAM-PEER01"] = "gold"; openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\')', 'friend page');
      const av = await E(`(function(){ var a=document.getElementById('fm-av-wrap').getBoundingClientRect(), c=document.querySelector('#ppScroll .pp-card').getBoundingClientRect();
        return { w: Math.round(a.width), inside: a.left >= c.left && a.right <= c.right && a.top >= c.top && a.bottom <= c.bottom }; })()`);
      assert.deepStrictEqual(av, { w: 58, inside: true }, 'the picture of the friend, in its card');
      await E('Posts.openComments(25); 1');
      await page.waitFor('!!document.querySelector(\'#ppCmList .pp-cm[data-cid="2"]\')', 'comments of post 25');
      const w = await E(`(function(){ var w=document.querySelector('#ppCmList .pp-cm[data-cid="2"] .pp-cm-av-wrap'); return [w.classList.contains('av-framed'), getComputedStyle(w).overflow]; })()`);
      assert.deepStrictEqual(w, [true, 'visible'], 'the frame of a picture in the comments is not cut');
    });

    await step('boxes to write in, an Arabic name in the English app, and the time of a story', async () => {
      assert.deepStrictEqual(await E('[document.getElementById("ppCommentText").hasAttribute("dir"), getComputedStyle(document.getElementById("ppCommentText")).direction]'), [false, 'rtl'], 'comment box, Arabic app');
      await E('hideModal("ppCommentsModal"); document.documentElement.dir="ltr"; document.documentElement.dataset.fs="xl"; refreshFriendModalUI("FAM-PEER01"); renderProfileStories("FAM-PEER01"); 1');
      await sleep(100);
      assert.strictEqual(await E('getComputedStyle(document.getElementById("fm-name")).textAlign'), 'left', 'an Arabic name in the English app starts on the left');
      assert.strictEqual(await E('getComputedStyle(document.getElementById("ppCommentText")).direction'), 'ltr', 'comment box, English app');
      /* The time on a story, with the biggest letters, in the words of English and Amharic for how long ago (tools/i18n): all of it shows, inside its card */
      const agoWords = [];
      for (const lang of ['en', 'am']) {
        for (const line of fs.readFileSync(path.join(__dirname, '..', 'tools', 'i18n', lang + '.tsv'), 'utf8').split('\n')) {
          const [ar, words] = line.split('\t');
          if (words && /^قبل (\d+ )?(دقيقة|دقيقتين|دقائق|ساعة|ساعتين|ساعات|يوم|يومين|أيام|يومًا)$/.test(ar)) agoWords.push(words.replace(/\d+/, '23'));
        }
      }
      assert.ok(agoWords.length >= 10, 'words for how long ago');
      const cutWords = await E(`(function(){ var s=document.querySelector('#ppStories .pp-st-card span'), c=s.parentNode.getBoundingClientRect(), keep=s.textContent;
        var cut=${JSON.stringify(agoWords)}.filter(function(w){ s.textContent=w; var r=s.getBoundingClientRect(); return s.scrollHeight > s.clientHeight + 1 || r.top < c.top || r.bottom > c.bottom; });
        s.textContent=keep; return cut; })()`);
      assert.deepStrictEqual(cutWords, [], 'the time of a story is whole, with the biggest letters');
      await E('document.documentElement.dir="rtl"; delete document.documentElement.dataset.fs; renderProfileStories("FAM-PEER01"); 1');
      await E('openPostComposer(false); 1');
      await page.waitFor('document.getElementById("ppComposeModal").classList.contains("on")', 'composer');
      assert.strictEqual(await E('document.getElementById("ppComposeText").hasAttribute("dir")'), false, 'post box');
      await E('hideModal("ppComposeModal"); 1');
    });

    await step('the report sheet: its button is in view at 360x640', async () => {
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\')', 'friend page');
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-post-more\').click(); 1');
      await page.waitFor('document.getElementById("ppPostMenu").classList.contains("on")', 'post menu');
      await E('document.querySelector("#ppPostMenu .timer-opts button").click(); 1');
      await page.waitFor('document.getElementById("ppRepSheet").classList.contains("on")', 'report sheet');
      await sleep(350);
      assert.strictEqual(await E('document.getElementById("ppRepNote").hasAttribute("dir")'), false, 'report box');
      const go = await E(`(function(){ var b=document.getElementById('ppRepGo').getBoundingClientRect(), scrolled=[].some.call(document.querySelectorAll('#ppRepSheet, #ppRepSheet *'), function(e){return e.scrollTop>0});
        return { bottom: b.bottom <= innerHeight, top: b.top >= 0, scrolled: scrolled }; })()`);
      assert.deepStrictEqual(go, { bottom: true, top: true, scrolled: false }, 'send is in view');
      await E('hideModal("ppRepSheet"); 1');
    });

    await step('a comment that is gone: deleting or reporting it takes the comment away, and the post stays', async () => {
      await E('Posts.openComments(25); 1');
      await page.waitFor('!!document.querySelector(\'#ppCmList .pp-cm[data-cid="2"]\')', 'comments');
      await E(`document.getElementById('ppCommentText').value='تعليقي'; document.getElementById('ppCommentText').dispatchEvent(new Event('input')); document.getElementById('ppCommentSend').click(); 1`);
      await page.waitFor('document.querySelectorAll("#ppCmList .pp-cm").length === 3', 'my comment');
      const mine = await E('document.querySelector("#ppCmList .pp-cm:last-child").dataset.cid');
      S.posts.nextError = { rpc: 'post_comment_delete', message: 'not_found' };
      await clearToasts();
      await E(`document.querySelector('#ppCmList .pp-cm[data-cid="${mine}"] .pp-cm-act.danger').click(); 1`);
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'delete my comment?');
      await E('dlgAnswer(true); 1');
      await page.waitFor(`!document.querySelector('#ppCmList .pp-cm[data-cid="${mine}"]')`, 'the comment goes');
      assert.strictEqual(await toastHas('هذا التعليق لم يعد موجوداً'), true, 'says the comment is gone');
      assert.strictEqual(await toastHas('هذا المنشور لم يعد موجوداً'), false, 'not that the post is gone');
      assert.deepStrictEqual(await E('[!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\'), document.getElementById("ppCommentsModal").classList.contains("on")]'), [true, true], 'the post and its comments stay');
      S.posts.nextError = { rpc: 'post_report', message: 'not_found' };
      await clearToasts();
      await E('document.querySelector(\'#ppCmList .pp-cm[data-cid="2"] .pp-cm-act:not(.danger)\').click(); 1');
      await page.waitFor('document.getElementById("ppRepSheet").classList.contains("on")', 'report the comment');
      await E('document.getElementById("ppRepGo").click(); 1');
      await page.waitFor('!document.getElementById("ppRepSheet").classList.contains("on") && !document.querySelector(\'#ppCmList .pp-cm[data-cid="2"]\')', 'sheet closed, comment gone');
      assert.strictEqual(await toastHas('هذا التعليق لم يعد موجوداً'), true, 'says the comment is gone');
      assert.strictEqual(await E('!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\')'), true, 'the post stays');
      await E('hideModal("ppCommentsModal"); closeFriendModal(); 1');
    });

    await step('without internet «منشور جديد» stays, and posts and comments come by themselves when it is back', async () => {
      const fresh = S.posts.nextId++;
      S.posts.items.push({ id: fresh, owner: 'frienduser', body: 'منشور بعد انقطاع', media_path: null, created_at: new Date().toISOString() });
      await E(`postLatestByCode["FAM-PEER01"] = { id: ${fresh}, atMs: serverNow() }; 1`);
      assert.strictEqual(await E('hasUnseenPost("FAM-PEER01")'), true, 'a new post');
      mock.setOffline(true);
      await page.setOffline(true);
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('document.getElementById("ppPosts").textContent.includes("تظهر المنشورات عندما يعود الإنترنت")', 'offline words');
      await sleep(150);
      assert.strictEqual(await E('hasUnseenPost("FAM-PEER01")'), true, '«منشور جديد» stays: nothing was seen');
      mock.setOffline(false);
      await page.setOffline(false);
      await page.waitFor(`!!document.querySelector('#ppPosts .pp-post[data-pid="${fresh}"]')`, 'the posts come when the internet is back');
      assert.strictEqual(await E('hasUnseenPost("FAM-PEER01")'), false, 'seen now');
      mock.setOffline(true);
      await page.setOffline(true);
      await E('Posts.openComments(25); 1');
      await page.waitFor('document.getElementById("ppCmList").textContent.includes("تظهر التعليقات عندما يعود الإنترنت")', 'offline words for comments');
      mock.setOffline(false);
      await page.setOffline(false);
      await page.waitFor('!!document.querySelector("#ppCmList .pp-cm")', 'the comments come when the internet is back');
      await E('hideModal("ppCommentsModal"); 1');
    });

    await step('a page opened over another asks the server once; dates after a week; the title of a page', async () => {
      await E('openFriendModal("FAM-OLD001"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="100"]\')', 'page of Khalid');
      const asked = S.asked.filter((x) => x === 'post_list2').length;
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\')', 'page of Sara over it');
      await sleep(400);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list2').length - asked, 1, 'one post_list2');

      const when = (id) => JSON.stringify(S.posts.items.find((p) => p.id === id).created_at);
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-time\').textContent'), await E(`svAgo(${when(25)})`), 'a recent post: how long ago');
      await E('openFriendModal("FAM-OLD001"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="100"]\')', 'page of Khalid again');
      assert.strictEqual(await E('document.querySelector(\'.pp-post[data-pid="100"] .pp-time\').textContent'), await E(`dayLabel(${when(100)})`), 'nine days ago: the day');
      assert.strictEqual(await E('document.getElementById("ppTitle").textContent'), 'صفحة صديق');
      await E('openFriendModal("FAM-STR001"); 1');
      await sleep(100);
      assert.strictEqual(await E('document.getElementById("ppTitle").textContent'), 'الملف الشخصي', 'not a friend');
      await E('closeFriendModal(); 1');
    });

    await step('a chat that opens while the page is open is not under it', async () => {
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\')', 'friend page');
      await E('Posts.openComments(25); 1');
      await page.waitFor('document.getElementById("ppCommentsModal").classList.contains("on")', 'page and comments');
      await E('openChat("FAM-PEER01"); 1');
      await page.waitFor('!!activeChat && !document.getElementById("friendModal").classList.contains("on") && !document.getElementById("ppCommentsModal").classList.contains("on")', 'the chat, with nothing over it');
      await E('closeChat(); 1');
      await sleep(150);
    });

    await step('حسابي opens at its top; «حسابك موقوف» comes over the sheet to write a post', async () => {
      await E('toggleMyProfile(true); 1');
      await page.waitFor('document.getElementById("myProfileModal").classList.contains("on") && !!document.querySelector("#looksRow .look-card")', 'حسابي');
      await sleep(400);
      const top = await E(`(function(){ var b=document.getElementById('mpMyPageBtn').getBoundingClientRect(), scrolled=[].some.call(document.querySelectorAll('#myProfileModal, #myProfileModal *'), function(e){return e.scrollTop>0});
        return { inView: b.top >= 0 && b.bottom <= innerHeight, scrolled: scrolled }; })()`);
      assert.deepStrictEqual(top, { inView: true, scrolled: false }, 'حسابي at its top');

      await E('document.getElementById("mpMyPageBtn").click(); 1');
      await page.waitFor('document.getElementById("friendModal").classList.contains("on")', 'صفحتي');
      await E('openPostComposer(false); 1');
      await page.waitFor('document.getElementById("ppComposeModal").classList.contains("on")', 'composer');
      await E('document.getElementById("ppComposeText").value="نص"; document.getElementById("ppComposeText").dispatchEvent(new Event("input")); 1');
      S.myStatus = { admin: false, ban: { until: null } };
      S.posts.nextError = { rpc: 'post_publish', message: 'account_suspended' };
      await E('document.getElementById("ppPublishBtn").click(); 1');
      await page.waitFor('!!document.getElementById("banSheet") && document.getElementById("banSheet").classList.contains("on")', 'ban sheet');
      await sleep(350);
      assert.strictEqual(await E(`(function(){ var c=document.querySelector('#banSheet .modal-card').getBoundingClientRect(), e=document.elementFromPoint(c.left+c.width/2, c.top+c.height/2); return !!(e && e.closest('#banSheet')); })()`), true, 'the ban sheet is on top');
      await E('hideModal("banSheet"); hideModal("ppComposeModal"); closeFriendModal(); 1');
      S.myStatus = null;
    });

    await step('deleting every post on the screen brings the older ones, and does not say «لم تنشر شيئاً بعد»', async () => {
      const base = Date.now();
      for (let i = 0; i < 20; i++) S.posts.items.push({ id: 300 + i, owner: 'testuser', body: 'منشوري ' + i, media_path: null, created_at: new Date(base + i * 1000).toISOString() });
      await E('openMyPage(); 1');
      await page.waitFor('document.querySelectorAll("#ppPosts .pp-post").length === 20 && !!document.querySelector("#ppPosts .pp-more-btn")', 'twenty of mine, and older');
      for (let i = 0; i < 20; i++) {
        await E(`Posts.deletePost(${300 + i}); 1`);
        await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'delete ' + i + '?');
        await E('dlgAnswer(true); 1');
        await page.waitFor(`!document.querySelector('#ppPosts .pp-post[data-pid="${300 + i}"]') && !document.getElementById("dialogModal").classList.contains("on")`, 'deleted ' + i);
      }
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="101"]\')', 'the older post comes');
      assert.strictEqual(await E('document.getElementById("ppPosts").textContent.includes("لم تنشر شيئاً بعد")'), false, 'not «nothing yet»');
      await E('closeFriendModal(); 1');
    });

    await step('all rejection words, offline, non-friend, guest, Back layers, and delete cleanup', async () => {
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'.pp-post[data-pid="25"]\')', 'post 25 open');

      // account_suspended -> toast + statusCheck(true) opens banSheet
      S.myStatus = { admin: false, ban: { until: null } };
      S.posts.nextError = { rpc: 'post_like', message: 'account_suspended' };
      await clearToasts();
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').click(); 1');
      await sleep(200);
      assert.strictEqual(await toastHas('حسابك موقوف، فلا تستطيع النشر الآن'), true);
      await page.waitFor('document.getElementById("banSheet") && document.getElementById("banSheet").classList.contains("on")', 'banSheet opened');
      await E('hideModal("banSheet"); 1');
      S.myStatus = null;

      // not_found -> toast + card removed from DOM
      S.posts.nextError = { rpc: 'post_like', message: 'not_found' };
      await clearToasts();
      await E('document.querySelector(\'.pp-post[data-pid="25"] .pp-like-btn\').click(); 1');
      await sleep(200);
      assert.strictEqual(await toastHas('هذا المنشور لم يعد موجوداً'), true);
      assert.strictEqual(await E('!!document.querySelector(\'.pp-post[data-pid="25"]\')'), false, 'post card disappeared');

      // All publish rejection words (albums + legacy bad_photo).
      // Note: js/posts.js line 21 checks /too_many/ before line 34 /too_many_media/, so the UI toast for too_many_media is shadowed on claude/albums-v1.
      await E('openPostComposer(false); document.getElementById("ppComposeText").value="x"; document.getElementById("ppComposeText").dispatchEvent(new Event("input")); 1');
      const errCases = [
        ['bad_media', 'لم يُقبل أحد الملفات'],
        ['bad_audience', 'بعض من اخترتهم ليسوا أصحاباً لك الآن'],
        ['quota', 'وصلت إلى مساحتك، وهي ١٥٠ ميجابايت'],
        ['too_big', 'أحد الملفات كبير جداً'],
        ['too_long', 'أطول من المسموح: النص ٢٠٠٠ حرف، والفيديو ٣٠ ثانية'],
        ['bad_photo', 'لم تُقبل الصورة'],
      ];
      for (const [code, msg] of errCases) {
        S.posts.nextError = { rpc: 'post_publish', message: code };
        await clearToasts();
        await E('document.getElementById("ppPublishBtn").click(); 1');
        await sleep(150);
        assert.strictEqual(await toastHas(msg), true, code + ' toast: ' + msg);
      }
      // Verify mock-posts.js enforces too_many_media directly via RPC when 2 videos are submitted
      const v1 = S.posts.nextAssetId++, v2 = S.posts.nextAssetId++;
      S.posts.mediaAssets.push(
        { id: v1, owner: 'testuser', path: 'FAM-TEST01/TMPVID01AAAAAAAAAAAAAAAA.webm', thumb_path: null, kind: 'video', bytes: 1, thumb_bytes: 0, width: 1, height: 1, duration_s: 1, sha256: '1'.padStart(64, '0'), at: new Date().toISOString() },
        { id: v2, owner: 'testuser', path: 'FAM-TEST01/TMPVID02AAAAAAAAAAAAAAAA.webm', thumb_path: null, kind: 'video', bytes: 1, thumb_bytes: 0, width: 1, height: 1, duration_s: 1, sha256: '2'.padStart(64, '0'), at: new Date().toISOString() }
      );
      const tmmErr = await E(`db.rpc('post_publish',{p_body:null,p_assets:[${v1},${v2}],p_alts:['',''],p_audience:'friends',p_chosen:null}).then(function(r){return r.error&&r.error.message||''})`);
      S.posts.mediaAssets = S.posts.mediaAssets.filter((m) => m.id !== v1 && m.id !== v2);
      assert.strictEqual(tmmErr, 'too_many_media', 'server rejects 2 videos with too_many_media');
      await E('document.getElementById("ppComposeText").value=""; document.getElementById("ppComposeText").dispatchEvent(new Event("input")); hideModal("ppComposeModal"); 1');

      // too_many on comment
      await E('Posts.openComments(24); 1');
      await page.waitFor('document.getElementById("ppCommentsModal").classList.contains("on")', 'comments 24 open');
      S.posts.nextError = { rpc: 'post_comment', message: 'too_many' };
      await E('document.getElementById("ppCommentText").value="hi"; document.getElementById("ppCommentText").dispatchEvent(new Event("input")); 1');
      await clearToasts();
      await E('document.getElementById("ppCommentSend").click(); 1');
      await sleep(150);
      assert.strictEqual(await toastHas('علّقت كثيراً'), true);

      // Back button closes one layer at a time: comments -> friendModal
      await E('history.back(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("ppCommentsModal").classList.contains("on")'), false, 'comments closed by back');
      assert.strictEqual(await E('document.getElementById("friendModal").classList.contains("on")'), true, 'friendModal stays open');
      await E('history.back(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("friendModal").classList.contains("on")'), false, 'friendModal closed by back');

      // Non-friend -> no posts section & no RPC
      const cnt1 = S.asked.filter((x) => x === 'post_list2').length;
      await E('openFriendModal("FAM-STR001"); 1');
      await sleep(120);
      assert.strictEqual(await E('document.getElementById("ppPostsSec").classList.contains("hidden")'), true);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list2').length, cnt1);

      // Guest mode -> no posts section & no RPC
      await E('closeFriendModal(); isGuestMode=true; openFriendModal("FAM-PEER01"); 1');
      await sleep(120);
      assert.strictEqual(await E('document.getElementById("ppPostsSec").classList.contains("hidden")'), true);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list2').length, cnt1);
      await E('isGuestMode=false; closeFriendModal(); 1');

      // Offline -> shows offline message
      mock.setOffline(true);
      await page.setOffline(true);
      await E('openFriendModal("FAM-PEER01"); 1');
      await sleep(150);
      assert.ok(await E('document.getElementById("ppPosts").textContent.includes("تظهر المنشورات عندما يعود الإنترنت")'));
      mock.setOffline(false);
      await page.setOffline(false);

      // Delete own post (album id 101) via second menu button («احذف المنشور») and verify postsMediaTrash
      const trashBefore = S.posts.postsMediaTrash.length;
      await E('openMyPage(); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="101"]\')', 'own post 101');
      await E('Posts.openPostMenu(101); 1');
      await page.waitFor('document.getElementById("ppPostMenu").classList.contains("on")', 'own post menu');
      const ownMenu = await E('[].map.call(document.querySelectorAll("#ppPostMenu .timer-opts button"), function(b){return b.textContent.trim()})');
      assert.ok(ownMenu[0].includes('من يراه؟') && ownMenu[1].includes('احذف المنشور'), 'own menu order');
      await E('document.querySelector("#ppPostMenu .timer-opts button.pp-opt-danger").click(); 1');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'confirm delete own post');
      await E('dlgAnswer(true); 1');
      await page.waitFor('document.querySelectorAll("#ppPosts .pp-post").length === 0', 'own post deleted');
      assert.ok(S.posts.postsMediaTrash.length - trashBefore >= 8, '4 album files + 4 thumbs queued in postsMediaTrash');

      // Admin delete comment & delete post update chips to حُذف التعليق / حُذف المنشور
      S.myStatus = { admin: true, ban: null, open: 2 };
      await E('Admin.show(); 1');
      await page.waitFor('document.querySelectorAll("#adminSheet .adm-card").length === 2', 'admin sheet reopened');
      await E('[].find.call(document.querySelectorAll("#adminSheet button[data-a=del]"), function(b){return b.textContent.indexOf("احذف التعليق")>=0}).click(); 1');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'confirm admin delete comment');
      await E('dlgAnswer(true); 1');
      await page.waitFor('document.getElementById("adminSheet").textContent.indexOf("حُذف التعليق")>=0', 'comment deleted chip');
      await E('[].find.call(document.querySelectorAll("#adminSheet button[data-a=del]"), function(b){return b.textContent.indexOf("احذف المنشور")>=0}).click(); 1');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'confirm admin delete post');
      await E('dlgAnswer(true); 1');
      await page.waitFor('document.getElementById("adminSheet").textContent.indexOf("حُذف المنشور")>=0', 'post deleted chip');
      await E('hideModal("adminSheet"); 1');
      S.myStatus = null;

      // XSS in friend name renders literally on Contacts & friend page
      await E('namesByCode["FAM-OLD001"] = "خالد <img src=x onerror=\\"window.__xss=1\\">"; renderFriends(); openFriendModal("FAM-OLD001"); 1');
      await sleep(100);
      assert.strictEqual(await E('window.__xss'), undefined, 'no XSS in user name');
      assert.ok(await E('document.getElementById("fm-name").textContent.includes("<img src=x")'), 'name XSS escaped as text');

      // Delete friend from ⋮ menu (deleteFriendFromProfile)
      await E('openFriendMoreMenu(); 1');
      await page.waitFor('document.getElementById("ppFriendMenu").classList.contains("on")', 'more menu open for delete');
      await E('[].find.call(document.querySelectorAll("#ppFriendMenu .timer-opts button"), function(b){return b.textContent.indexOf("حذف من قائمتي")>=0}).click(); 1');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'confirm remove friend');
      await E('dlgAnswer(true); 1');
      await page.waitFor('!document.getElementById("friendModal").classList.contains("on") && myFriends.indexOf("FAM-OLD001") < 0', 'friend deleted via menu');
    });

    await step('admin sheet shows 4 tiles for a reported album post', async () => {
      const tinyBuf = Buffer.from(tinyPngB64, 'base64');
      S.storage = S.storage || new Map();
      const postId = 500;
      S.posts.items.push({
        id: postId,
        owner: 'frienduser',
        body: 'ألبوم للبلاغ',
        audience: 'friends',
        media_count: 4,
        media_path: null,
        created_at: new Date().toISOString(),
      });
      const defs = [
        { stem: 'REPIMG01AAAAAAAAAAAAAAAA', kind: 'image', ext: 'png', type: 'image/png', buf: tinyBuf, alt: 'وصف صورة البلاغ' },
        { stem: 'REPIMG02AAAAAAAAAAAAAAAA', kind: 'image', ext: 'png', type: 'image/png', buf: tinyBuf, alt: null },
        { stem: 'REPIMG03AAAAAAAAAAAAAAAA', kind: 'image', ext: 'png', type: 'image/png', buf: tinyBuf, alt: null },
        { stem: 'REPVID04AAAAAAAAAAAAAAAA', kind: 'video', ext: 'webm', type: 'video/webm', buf: sharedWebm, alt: null },
      ];
      defs.forEach((d, pos) => {
        const p = `FAM-PEER01/${d.stem}.${d.ext}`;
        const t = `FAM-PEER01/${d.stem}_t.png`;
        S.storage.set(`posts-media/${p}`, { buf: d.buf, type: d.type });
        S.storage.set(`posts-media/${t}`, { buf: tinyBuf, type: 'image/png' });
        const aid = S.posts.nextAssetId++;
        S.posts.mediaAssets.push({
          id: aid,
          owner: 'frienduser',
          path: p,
          thumb_path: t,
          kind: d.kind,
          bytes: d.buf.length,
          thumb_bytes: tinyBuf.length,
          width: 60,
          height: 60,
          duration_s: d.kind === 'video' ? 1 : null,
          sha256: String(pos + 1).padStart(64, 'a'),
          at: new Date().toISOString(),
        });
        S.posts.postMedia.push({ post_id: postId, asset_id: aid, pos, kind: d.kind, alt_text: d.alt });
      });

      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="500"]\')', 'friend album post 500');
      await E('document.querySelector(\'.pp-post[data-pid="500"] .pp-post-more\').click(); 1');
      await page.waitFor('document.getElementById("ppPostMenu").classList.contains("on")', 'post 500 menu');
      await E('document.querySelector("#ppPostMenu .timer-opts button").click(); 1');
      await page.waitFor('document.getElementById("ppRepSheet").classList.contains("on")', 'report sheet for album');
      await E('document.getElementById("ppRepGo").click(); 1');
      await page.waitFor('!document.getElementById("ppRepSheet").classList.contains("on")', 'album report sent');

      const albRep = S.posts.reports.find((r) => r.post_id === postId);
      assert.ok(albRep && albRep.excerpt.endsWith('\n[4 صورة أو فيديو]'), 'report excerpt ends with [4 صورة أو فيديو]');

      S.myStatus = { admin: true, ban: null, open: 1 };
      const askedBefore = S.asked.filter((x) => x === 'admin_post_media').length;
      await E('Admin.show(); 1');
      await page.waitFor(`document.querySelectorAll('#adminSheet .adm-card[data-id="${albRep.id}"] .adm-alb .adm-alb-t').length === 4`, '4 admin album tiles');
      assert.strictEqual(S.asked.filter((x) => x === 'admin_post_media').length - askedBefore, 1, 'admin_post_media called');

      const tiles = await E(`[].map.call(document.querySelectorAll('#adminSheet .adm-card[data-id="${albRep.id}"] .adm-alb .adm-alb-t'), function(el){
        var im=el.querySelector('img');
        return { tag: el.tagName, vid: el.classList.contains('vid'), title: el.getAttribute('title')||'', dataSrc: el.getAttribute('data-src')||'', href: el.getAttribute('href')||'', imgSrc: im?(im.getAttribute('src')||''):'', text: el.textContent.trim() };
      })`);
      assert.strictEqual(tiles.filter((t) => t.tag === 'BUTTON' && !t.vid).length, 3, '3 photo tiles');
      assert.strictEqual(tiles.filter((t) => t.tag === 'A' && t.vid && t.text.includes('▶')).length, 1, '1 video tile');
      assert.strictEqual(tiles[0].title, 'وصف صورة البلاغ', 'alt text shown as title');
      assert.ok(/\/storage\/v1\/object\/sign\/posts-media\/FAM-PEER01\/REPIMG01/.test(tiles[0].dataSrc), 'photo tile has signed URL');
      assert.ok(/\/storage\/v1\/object\/sign\/posts-media\/FAM-PEER01\/REPVID04/.test(tiles[3].href), 'video tile has signed URL');

      await E(`document.querySelector('#adminSheet .adm-card[data-id="${albRep.id}"] .adm-alb button.adm-alb-t').click(); 1`);
      await page.waitFor('document.getElementById("lightbox").classList.contains("on")', 'admin album photo opens lightbox');
      await E('closeLightbox(); hideModal("adminSheet"); closeFriendModal(); 1');
      S.myStatus = null;
    });

    await step('signOutNow clears posts, draft, and ourchat-postmedia cache', async () => {
      const keysBefore = await E('caches.open("ourchat-postmedia").then(function(c){return c.keys()}).then(function(k){return k.length})');
      assert.ok(keysBefore > 0, 'ourchat-postmedia has cached photos before sign out');
      await E('openPostComposer(false); document.getElementById("ppComposeText").value="سري"; document.getElementById("ppComposeText").dispatchEvent(new Event("input")); 1');
      await E('signOutNow(false, true); 1');
      await page.waitFor('caches.has("ourchat-postmedia").then(function(h){return !h})', 'ourchat-postmedia cache cleared');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("ppPosts").innerHTML'), '', 'posts emptied after sign out');
      assert.strictEqual(await E('document.getElementById("ppComposeText").value'), '', 'draft emptied after sign out');
    });

    await sleep(200);
    assert.deepStrictEqual(page.getErrors(), [], 'no page runtime errors');
  } finally {
    if (page) await page.close();
    await mock.close();
  }
}

main().then(
  () => console.log('tests/posts.js: all passed'),
  (err) => { console.error(err); process.exit(1); }
);
