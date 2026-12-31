'use strict';
/* The photo of a story, the picture of the account, and the one that somebody gives a friend: what goes up is the picture, drawn again, and
   nothing else of the file (compressImage in js/chat.js) */
const assert = require('assert');
const { startMockServers, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

/* A part of a JPEG that is not the picture, put in right after its first two bytes */
const part = (jpeg, kind, body) => Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, kind, (body.length + 2) >> 8, (body.length + 2) & 255]), body, jpeg.subarray(2)]);
/* The phone was turned when it took the photo: the first column of the file is the top of the picture */
const turned = Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0', 'latin1');
/* The file itself, out of the form that it is sent in */
function fileIn(sent) {
  const at = sent.buf.indexOf('filename='), from = sent.buf.indexOf('\r\n\r\n', at) + 4, to = sent.buf.indexOf('\r\n--' + /boundary=(.+)$/.exec(sent.type)[1], from);
  return { type: /Content-Type: (\S+)/i.exec(sent.buf.toString('latin1', at, from))[1], buf: sent.buf.subarray(from, to) };
}

async function main() {
  const mock = await startMockServers();
  const S = mock.state;
  let page = null;
  try {
    page = await launchMobilePage({ mockOrigin: mock.mockOrigin, mockWsOrigin: mock.mockWsOrigin, initLang: 'ar' });
    const E = (x) => page.evalJS(x);
    await page.goto(`${mock.appUrl}/index.html`);
    await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden)")', 'the sign-in page');
    await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
    await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login visible');
    await page.type('#i-lu', 'testuser');
    await page.type('#i-lp', TEST_PASSWORD);
    await page.click('#btnLogin');
    await page.waitFor('document.getElementById("app").classList.contains("on") && !!document.querySelector("#tgChatList .chat-item")', 'the chats');

    /* The first half red and the second blue, with grain in it, so that a small file would only grow when it is drawn again */
    const photo = async (w, h, q) => Buffer.from(await E(`(function(){
      var c=document.createElement('canvas');c.width=${w};c.height=${h};var g=c.getContext('2d'),r=7;
      g.fillStyle='#d02020';g.fillRect(0,0,${w / 2},${h});g.fillStyle='#2040d0';g.fillRect(${w / 2},0,${w / 2},${h});
      for(var i=0;i<${Math.min(w * h, 160000) / 12};i++){r=r*16807%2147483647;g.fillStyle='rgba(255,255,255,'+(r%30/100)+')';g.fillRect(r%${w},r%${h},2,2)}
      return c.toDataURL('image/jpeg',${q}).split(',')[1];
    })()`), 'base64');
    /* Sends it on its way, as a story if nothing else is said, and gives back what went up. f is the file */
    const STORY = 'postStory(f,false)', ACCOUNT = "uploadMyAvatar({files:[f],value:''})", FRIEND = "uploadCustomAvatarFileForFriend('FAM-PEER01',f)";
    const post = async (bytes, name, type, how = STORY) => {
      const before = new Set((S.storage || new Map()).keys());
      await E(`(function(f){return ${how}.then(function(r){window.__said=r&&r.error&&r.error.message||'';return 1})})(new File([Uint8Array.from(atob('${bytes.toString('base64')}'),function(c){return c.charCodeAt(0)})],'${name}',{type:'${type}'}))`);
      const key = [...(S.storage || new Map()).keys()].find((k) => !before.has(k));
      return key ? Object.assign({ key }, fileIn(S.storage.get(key))) : null;
    };
    /* The size of the picture, and the colours of its corners: the two above, then the two below */
    const look = (up) => E(`new Promise(function(ok){var im=new Image();im.onerror=function(){ok('no picture')};im.onload=function(){
      var c=document.createElement('canvas'),w=c.width=im.naturalWidth,h=c.height=im.naturalHeight,g=c.getContext('2d');g.drawImage(im,0,0);
      ok([w+'x'+h].concat([[.1,.1],[.9,.1],[.1,.9],[.9,.9]].map(function(p){var d=g.getImageData(p[0]*w|0,p[1]*h|0,1,1).data;return d[0]>d[2]?'red':'blue'})).join(' '))
      };im.src='data:${up.type};base64,${up.buf.toString('base64')}'})`);

    await step('a small photo of a story is drawn again: the picture goes up, and nothing else of the file', async () => {
      const file = part(await photo(300, 200, 0.3), 0xfe, Buffer.from('NOT-THE-PICTURE'));
      const up = await post(file, 'a.jpg', 'image/jpeg');
      assert.ok(up, 'it went up');
      assert.ok(/^chat-media\/stories\/FAM-TEST01_\d+_[a-z0-9]+\.jpg$/.test(up.key), up.key);
      assert.strictEqual(up.type, 'image/jpeg');
      assert.ok(file.includes('NOT-THE-PICTURE') && !up.buf.includes('NOT-THE-PICTURE'), 'only the picture');
      assert.strictEqual(await look(up), '300x200 red blue red blue');
      assert.strictEqual(S.stories.length, 1);
      assert.strictEqual(S.stories[0].media_path, up.key.slice('chat-media/'.length));
    });

    await step('so is a photo whose kind the phone does not say', async () => {
      const up = await post(part(await photo(300, 200, 0.3), 0xfe, Buffer.from('NOT-THE-PICTURE')), 'b.jpg', '');
      assert.ok(up && up.type === 'image/jpeg' && !up.buf.includes('NOT-THE-PICTURE'));
    });

    await step('a photo that was taken with the phone turned stays upright', async () => {
      const up = await post(part(await photo(300, 200, 0.3), 0xe1, turned), 'c.jpg', 'image/jpeg');
      assert.strictEqual(await look(up), '200x300 red red blue blue');
    });

    await step('a big photo is made smaller', async () => {
      const up = await post(await photo(3000, 2000, 0.9), 'd.jpg', 'image/jpeg');
      assert.strictEqual(await look(up), '1080x720 red blue red blue');
    });

    await step('a GIF is not touched: it goes on moving', async () => {
      const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
      const up = await post(gif, 'e.gif', 'image/gif');
      assert.ok(up.key.endsWith('.gif') && up.buf.equals(gif));
    });

    await step('what cannot be opened does not go up, and the next one can', async () => {
      const had = S.stories.length;
      assert.strictEqual(await post(Buffer.from('not a picture at all'), 'f.heic', 'image/heic'), null);
      assert.strictEqual(S.stories.length, had, 'no story of it');
      await page.waitFor('[].some.call(document.querySelectorAll(".toast"),function(t){return t.textContent.indexOf("لا نستطيع فتح هذه الصورة. جرّب صورة أخرى.")>=0})', 'the sentence');
      assert.strictEqual(await E('[].some.call(document.querySelectorAll(".toast"),function(t){return t.textContent.indexOf("جاري نشر حالتك")>=0&&!t.classList.contains("out")})'), false, 'it does not still say that it is on its way');
      assert.ok(await post(await photo(300, 200, 0.3), 'g.jpg', 'image/jpeg'), 'the next one');
    });

    await step('the picture of the account, and the one for a friend, go up in the same way', async () => {
      const file = part(await photo(300, 200, 0.3), 0xfe, Buffer.from('NOT-THE-PICTURE'));
      for (const [how, name] of [[ACCOUNT, /^chat-media\/avatars\/FAM-TEST01_\d+\.jpg$/], [FRIEND, /^chat-media\/custom-avatars\/FAM-TEST01_FAM-PEER01_\d+\.jpg$/]]) {
        const up = await post(file, 'h.jpg', 'image/jpeg', how);
        assert.ok(up && name.test(up.key), how);
        assert.ok(up.type === 'image/jpeg' && !up.buf.includes('NOT-THE-PICTURE'), how);
        assert.strictEqual(await look(up), '300x200 red blue red blue');
        assert.strictEqual(await look(await post(await photo(1200, 800, 0.9), 'i.jpg', 'image/jpeg', how)), '512x341 red blue red blue');
        await E('document.querySelectorAll(".toast").forEach(function(t){t.remove()}); 1');
        assert.strictEqual(await post(Buffer.from('not a picture at all'), 'j.heic', 'image/heic', how), null, how);
        assert.ok(await E('window.__said==="not-image"||[].some.call(document.querySelectorAll(".toast"),function(t){return t.textContent.indexOf("لا نستطيع فتح هذه الصورة. جرّب صورة أخرى.")>=0})'), how + ' says why');
      }
      assert.ok(/\/avatars\/FAM-TEST01_\d+\.jpg$/.test(S.accounts[0].avatar_url), 'the account has the new picture');
    });

    /* A phone that lets the page read a photo only so many times, and not at all once its size was asked for */
    await E(`(function(){
      var real=URL.createObjectURL.bind(URL),no=function(){return Promise.reject(new DOMException('The requested file could not be read','NotReadableError'))};
      URL.createObjectURL=function(x){return x&&x.__may&&!x.__may()?'blob:nothing':real(x)};
      window.picky=function(f,reads){
        var size=f.size,all=f.arrayBuffer.bind(f),cut=f.slice.bind(f),asked=false;
        f.__may=function(){return !asked&&reads-->0};
        Object.defineProperty(f,'size',{get:function(){asked=true;return size}});
        f.arrayBuffer=function(){return f.__may()?all():no()};
        f.slice=function(a,b){var s=cut(a,b);if(!f.__may()){s.text=no;s.arrayBuffer=no}return s};
        return f}})();1`);
    const STORE = "onShopPhotoSelected({files:[f]}).then(function(){return shopSelectedFile?uploadCustomAvatarFileForFriend('FAM-PEER01',shopSelectedFile):0})";
    const says = (words) => E(`[].some.call(document.querySelectorAll('.toast'),function(t){return t.textContent.indexOf('${words}')>=0})`);

    await step('a photo that the phone lets the page read only once, and before anything else, goes up', async () => {
      const file = await photo(300, 200, 0.3);
      for (const how of [STORY, ACCOUNT, STORE]) {
        const up = await post(file, 'k.jpg', 'image/jpeg', how.replace('[f]', '[picky(f,1)]').replace('(f,false)', '(picky(f,1),false)'));
        assert.ok(up, how);
        assert.strictEqual(await look(up), '300x200 red blue red blue');
      }
    });

    await step('one that it does not let the page read says so, and the next one can go', async () => {
      const file = await photo(300, 200, 0.3);
      for (const how of [STORY, ACCOUNT, STORE]) {
        await E('shopSelectedFile=null;document.querySelectorAll(".toast").forEach(function(t){t.remove()}); 1');
        assert.strictEqual(await post(file, 'l.jpg', 'image/jpeg', how.replace('[f]', '[picky(f,0)]').replace('(f,false)', '(picky(f,0),false)')), null, how);
        assert.strictEqual(await says('تعذّرت قراءة هذا الملف من جهازك'), true, how);
        assert.ok(await post(file, 'm.jpg', 'image/jpeg', how), how);
      }
    });

    await step('on Android a field for photos asks for one thing more, so that the photo window stays away', async () => {
      await E(`document.body.insertAdjacentHTML('beforeend','<div hidden><input type="file" id="tMedia" accept="image/*,video/*" multiple><input type="file" id="tCam" accept="image/*" capture="environment"><input type="file" id="tAny"></div>');
        pickStoryPhoto();dlgAnswer(true);1`);
      await page.waitFor('!!document.getElementById("storyInput")', 'the field of the story');
      const pressed = (id) => E(`(function(){var f=document.getElementById('${id}');f.click();f.click();return f.accept})()`);
      for (const id of ['storyInput', 'avInput', 'i-shop-photo', 'wallFile', 'qrImgInput']) assert.strictEqual(await pressed(id), 'image/*,application/x-our-chat', id);
      assert.strictEqual(await pressed('tMedia'), 'image/*,video/*,application/x-our-chat');
      assert.strictEqual(await pressed('tCam'), 'image/*', 'the one that opens the camera by itself');
      assert.strictEqual(await pressed('tAny'), '', 'the one for any file');
    });

    await sleep(200);
    assert.deepStrictEqual(page.getErrors(), []);
  } finally {
    if (page) await page.close();
    await mock.close();
  }
}

main().then(() => console.log('photos: all passed'), (e) => { console.error(e); process.exit(1); });
