'use strict';
/* End-to-end tests for Phase 1 of Person Page & Friends' Posts:
   boot lazy-loading, Contacts quick compose & new-post badge (including majlis/barq),
   360x640 first-post-visible layout, stories/wins/media/menu, My Page, publish sheet
   (readFileNow one-shot file, EXIF-free JPEG <=1280px, double-tap, draft & storage cleanup),
   pagination, folding >8 lines, likes & rollback, comments & nickname/friend-of-friend rules,
   delete, report & Admin post/comment handling, XSS, guest/blocked/non-friend/offline/empty,
   every rejection word, Back button single-layer close, and signOutNow cleanup. */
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
  const b = /boundary=(.+)$/.exec(sent.type);
  if (!b) return { type: sent.type, buf: sent.buf };
  const to = sent.buf.indexOf('\r\n--' + b[1], from);
  return { type: /Content-Type: (\S+)/i.exec(sent.buf.toString('latin1', at, from))[1], buf: sent.buf.subarray(from, to) };
}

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
      assert.ok(S.asked.includes('post_list'), 'post_list polled on boot');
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
      const askedBefore = S.asked.filter((x) => x === 'post_list').length;
      await E('openFriendModal("FAM-PEER01"); 1');
      await sleep(120);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list').length, askedBefore, 'no post_list request for blocked friend');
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

    await step('My Page opens from حسابي (closing myProfileModal first), hides friend-only UI, and publishes text + EXIF-free JPEG', async () => {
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
      assert.strictEqual(await E('document.getElementById("ppPhotoInput").accept'), 'image/*', 'accept="image/*" only');

      // Test Android click rule adds application/x-our-chat
      await E(`(function(){ var f=document.getElementById('ppPhotoInput'); var origClick=f.click; f.addEventListener('click',function(e){e.preventDefault()},{once:true}); f.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})); })()`);
      if (await E('/Android/i.test(navigator.userAgent)')) {
        assert.strictEqual(await E('document.getElementById("ppPhotoInput").accept'), 'image/*,application/x-our-chat', 'Android click rule applied');
      }

      // Build 1800x1200 JPEG with injected EXIF
      const rawJpegB64 = await E(`(function(){
        var c=document.createElement('canvas'); c.width=1800; c.height=1200;
        var g=c.getContext('2d'); g.fillStyle='#1f6fd0'; g.fillRect(0,0,1800,1200);
        g.fillStyle='#f0b429'; g.beginPath(); g.arc(900,600,320,0,7); g.fill();
        return c.toDataURL('image/jpeg',0.9).split(',')[1];
      })()`);
      const exifJpeg = injectExif(Buffer.from(rawJpegB64, 'base64'));
      assert.ok(exifJpeg.includes(Buffer.from('Exif\0\0', 'latin1')), 'sanity: input contains EXIF');

      // Corrupt image -> error toast, no preview
      await clearToasts();
      await E(`Posts.onPhotoPicked({ target: { files: [new File([new Uint8Array([1,2,3,4])], 'bad.jpg', { type: 'image/jpeg' })], value: '' } })`);
      await sleep(120);
      assert.strictEqual(await toastHas('لم نستطع فتح هذه الصورة'), true, 'corrupt image rejected');

      // One-shot picky Android file helpers
      await E(`(function(){
        var no=function(){return Promise.reject(new DOMException('unreadable','NotReadableError'))};
        window.picky=function(f,reads){
          var size=f.size,all=f.arrayBuffer.bind(f),asked=false;
          Object.defineProperty(f,'size',{get:function(){asked=true;return size}});
          f.arrayBuffer=function(){return !asked && reads-->0 ? all() : no()};
          return f;
        };
      })()`);
      await clearToasts();
      await E(`Posts.onPhotoPicked({ target: { files: [picky(new File([Uint8Array.from(atob('${exifJpeg.toString('base64')}'),function(c){return c.charCodeAt(0)})],'a.jpg',{type:'image/jpeg'}), 0)], value: '' } })`);
      await sleep(100);
      assert.strictEqual(await toastHas('تعذّرت قراءة هذا الملف من جهازك'), true, 'unreadableToast on null readFileNow');

      // Readable only ONCE and before .size -> succeeds via readFileNow(raw, true)!
      await E(`Posts.onPhotoPicked({ target: { files: [picky(new File([Uint8Array.from(atob('${exifJpeg.toString('base64')}'),function(c){return c.charCodeAt(0)})],'exif.jpg',{type:'image/jpeg'}), 1)], value: '' } })`);
      await page.waitFor('!document.getElementById("ppPreviewBox").classList.contains("hidden")', 'photo preview shown');

      // Type text and double-click publish while post_new is held
      await E(`document.getElementById('ppComposeText').value='منشور بصورة جديدة'; document.getElementById('ppComposeText').dispatchEvent(new Event('input')); 1`);
      S.hold.post_new = 250;
      const beforeNew = S.asked.filter((x) => x === 'post_new').length;
      await E(`document.getElementById('ppPublishBtn').click(); document.getElementById('ppPublishBtn').click(); 1`);
      await page.waitFor('!document.getElementById("ppComposeModal").classList.contains("on")', 'post published');
      delete S.hold.post_new;
      assert.strictEqual(S.asked.filter((x) => x === 'post_new').length - beforeNew, 1, 'double-tap publishes once');

      // Inspect uploaded photo in storage
      const key = [...(S.storage || new Map()).keys()].find((k) => k.startsWith('chat-media/posts/'));
      assert.ok(key && /^chat-media\/posts\/FAM-TEST01_\d+_[A-Za-z0-9]{16}\.jpg$/.test(key), 'storage path format valid: ' + key);
      const uploaded = fileIn(S.storage.get(key));
      assert.strictEqual(uploaded.buf[0], 0xff);
      assert.strictEqual(uploaded.buf[1], 0xd8);
      assert.strictEqual(uploaded.buf[2], 0xff, 'uploaded bytes are JPEG');
      assert.strictEqual(uploaded.buf.includes(Buffer.from('Exif\0\0', 'latin1')), false, 'EXIF stripped');
      assert.strictEqual(uploaded.buf.includes(Buffer.from('GPS_SECRET_TEST', 'latin1')), false, 'GPS metadata stripped');
      await page.waitFor('!!document.querySelector("#ppPosts .pp-img-btn img")', 'post image rendered');
      const imgSrc = await E(`document.querySelector('#ppPosts .pp-img-btn img').src`);
      assert.ok(imgSrc.endsWith('/storage/v1/object/public/' + key), 'post img src matches storage path');
      const dims = await E(`new Promise(function(ok){ var im=new Image(); im.onerror=function(){ok('error')}; im.onload=function(){ok(im.naturalWidth+'x'+im.naturalHeight)}; im.src='data:image/jpeg;base64,${uploaded.buf.toString('base64')}'; })`);
      assert.strictEqual(dims, '1280x853', 'resized longest side to 1280');

      // Clicking photo opens lightbox; Back closes only lightbox
      await E('document.querySelector("#ppPosts .pp-img-btn").click(); 1');
      await page.waitFor('document.getElementById("lightbox").classList.contains("on")', 'lightbox opened');
      await E('history.back(); 1');
      await sleep(150);
      assert.strictEqual(await E('document.getElementById("lightbox").classList.contains("on")'), false, 'lightbox closed');
      assert.strictEqual(await E('document.getElementById("friendModal").classList.contains("on")'), true, 'My Page stays open');
    });

    await step('rejected publish keeps draft text and deletes uploaded photo from storage', async () => {
      const tinyPngB64 = await E(`(function(){ var c=document.createElement('canvas'); c.width=c.height=40; var g=c.getContext('2d'); g.fillStyle='#0a0'; g.fillRect(0,0,40,40); return c.toDataURL('image/png').split(',')[1]; })()`);
      await E('openPostComposer(false); 1');
      await page.waitFor('document.getElementById("ppComposeModal").classList.contains("on")', 'composer open');
      await E(`document.getElementById('ppComposeText').value='مسودة محفوظة'; document.getElementById('ppComposeText').dispatchEvent(new Event('input')); 1`);
      await E(`Posts.onPhotoPicked({ target: { files: [new File([Uint8Array.from(atob('${tinyPngB64}'),function(c){return c.charCodeAt(0)})],'t.png',{type:'image/png'})], value: '' } })`);
      await page.waitFor('!document.getElementById("ppPreviewBox").classList.contains("hidden")', 'preview ready');
      S.posts.nextError = { rpc: 'post_new', message: 'too_many' };
      const removedBefore = S.posts.removedMedia.length;
      await clearToasts();
      await E('document.getElementById("ppPublishBtn").click(); 1');
      await sleep(250);
      assert.strictEqual(await toastHas('نشرت ٣٠ منشوراً اليوم'), true, 'too_many post toast shown');
      assert.ok(S.posts.removedMedia.length > removedBefore, 'orphan photo deleted from storage');
      assert.strictEqual(await E('document.getElementById("ppComposeText").value'), 'مسودة محفوظة', 'draft text preserved');
      // Close and reopen preserves draft
      await E('hideModal("ppComposeModal"); 1');
      await sleep(100);
      await E('openPostComposer(false); 1');
      assert.strictEqual(await E('document.getElementById("ppComposeText").value'), 'مسودة محفوظة', 'draft survives close/reopen');
      await E('hideModal("ppComposeModal"); 1');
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
      const asked = S.asked.filter((x) => x === 'post_list').length;
      await E('openFriendModal("FAM-PEER01"); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="25"]\')', 'page of Sara over it');
      await sleep(400);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list').length - asked, 1, 'one post_list');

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
      S.posts.nextError = { rpc: 'post_new', message: 'account_suspended' };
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

    await step('all rejection words, offline, non-friend, guest, Back layers, and signOutNow cleanup', async () => {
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

      // bad_photo -> toast
      S.posts.nextError = { rpc: 'post_new', message: 'bad_photo' };
      await E('openPostComposer(false); document.getElementById("ppComposeText").value="x"; document.getElementById("ppComposeText").dispatchEvent(new Event("input")); 1');
      await clearToasts();
      await E('document.getElementById("ppPublishBtn").click(); 1');
      await sleep(150);
      assert.strictEqual(await toastHas('لم تُقبل الصورة'), true);
      await E('hideModal("ppComposeModal"); 1');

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
      const cnt1 = S.asked.filter((x) => x === 'post_list').length;
      await E('openFriendModal("FAM-STR001"); 1');
      await sleep(120);
      assert.strictEqual(await E('document.getElementById("ppPostsSec").classList.contains("hidden")'), true);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list').length, cnt1);

      // Guest mode -> no posts section & no RPC
      await E('closeFriendModal(); isGuestMode=true; openFriendModal("FAM-PEER01"); 1');
      await sleep(120);
      assert.strictEqual(await E('document.getElementById("ppPostsSec").classList.contains("hidden")'), true);
      assert.strictEqual(S.asked.filter((x) => x === 'post_list').length, cnt1);
      await E('isGuestMode=false; closeFriendModal(); 1');

      // Offline -> shows offline message
      mock.setOffline(true);
      await page.setOffline(true);
      await E('openFriendModal("FAM-PEER01"); 1');
      await sleep(150);
      assert.ok(await E('document.getElementById("ppPosts").textContent.includes("تظهر المنشورات عندما يعود الإنترنت")'));
      mock.setOffline(false);
      await page.setOffline(false);

      // Delete own post (created earlier -> id 101)
      await E('openMyPage(); 1');
      await page.waitFor('!!document.querySelector(\'#ppPosts .pp-post[data-pid="101"]\')', 'own post 101');
      await E('Posts.openPostMenu(101); 1');
      await page.waitFor('document.getElementById("ppPostMenu").classList.contains("on")', 'own post menu');
      await E('document.querySelector("#ppPostMenu .timer-opts button").click(); 1');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'confirm delete own post');
      await E('dlgAnswer(true); 1');
      await page.waitFor('document.querySelectorAll("#ppPosts .pp-post").length === 0', 'own post deleted');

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

      // signOutNow clears posts and unsent composer draft
      await E('openPostComposer(false); document.getElementById("ppComposeText").value="سري"; document.getElementById("ppComposeText").dispatchEvent(new Event("input")); 1');
      await E('signOutNow(false, true); 1');
      await sleep(250);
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
