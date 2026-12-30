'use strict';
/* Browser end-to-end test for the 4 group screens:
   1. js/group-make.js   (create group type picker)
   2. js/group-door.js   (join ask + manager door bar & sheet)
   3. js/group-people.js (members window, person card, group rules)
   4. js/group-quiet.js  (quiet row, no-write line, call turn card, call count) */
const assert = require('assert');
const { startMockServers, TEST_PASSWORD } = require('./mock-server');
const { launchMobilePage } = require('./cdp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`  PASS ${name} (${Date.now() - t}ms)`);
}

async function signIn(page, appUrl) {
  await page.goto(`${appUrl}/index.html`);
  await page.waitFor('!!document.querySelector("#pg-welcome:not(.hidden)")', 'welcome visible');
  await page.click('#pg-welcome button[onclick*="pg(\'login\')"]');
  await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'login visible');
  await page.type('#i-lu', 'testuser');
  await page.type('#i-lp', TEST_PASSWORD);
  await page.click('#btnLogin');
  await page.waitFor('document.getElementById("app").classList.contains("on") && !!window.me', 'signed in');
}

async function main() {
  const mock = await startMockServers();
  let page = null;
  try {
    page = await launchMobilePage({
      mockOrigin: mock.mockOrigin,
      mockWsOrigin: mock.mockWsOrigin,
      initLang: 'ar',
    });

    await step('sign_in', () => signIn(page, mock.appUrl));

    // ---------- Screen 1: js/group-make.js ----------
    let classGid = null;
    let friendsGid = null;
    await step('screen1_create_group', async () => {
      await page.evalJS('openCreateGrpModal("perm"); 1');
      await page.waitFor('document.getElementById("createGrpModal").classList.contains("on")', 'create modal open');
      const init = await page.evalJS(`({
        opts: [...document.querySelectorAll('#gmTypeWrap .gm-opt')].map(b => b.getAttribute('data-type')),
        checked: document.querySelector('#gmTypeWrap .gm-opt.on')?.getAttribute('data-type'),
        note: document.getElementById('gmTypeNote')?.textContent.trim(),
        rules: window.groupMakeRules()
      })`);
      assert.deepStrictEqual(init.opts, ['friends', 'class', 'lecture', 'meeting']);
      assert.strictEqual(init.checked, 'friends');
      assert.strictEqual(init.rules, null, 'friends sends no rules');
      assert.ok(init.note.includes('الكل يكتب ويتكلم'), 'friends note');

      // Create an old-style "friends" group -> no rules sent
      await page.type('#i-gname', 'أصدقاء قدماء');
      await page.click('#btnCreateGrp');
      await page.waitFor('!document.getElementById("createGrpModal").classList.contains("on")', 'modal closed');
      await page.waitFor('myGroups.some(g => g.name === "أصدقاء قدماء")', 'friends group created');
      const friendsRules = await page.evalJS('myGroups.find(g => g.name === "أصدقاء قدماء").rules');
      assert.ok(!friendsRules || Object.keys(friendsRules).length === 0, 'friends group has no rules');
      await page.waitFor('document.getElementById("grpMembersModal").classList.contains("on")', 'members modal auto-opened');
      await page.evalJS('hideModal("grpMembersModal"); 1');
      friendsGid = await page.evalJS('myGroups.find(g => g.name === "أصدقاء قدماء").id');

      // Create a "class" group -> rules persisted and picker resets
      await page.evalJS('openCreateGrpModal("perm"); 1');
      await page.click('#gmTypeWrap .gm-opt[data-type="class"]');
      const clsNote = await page.evalJS('document.getElementById("gmTypeNote").textContent.trim()');
      assert.ok(clsNote.includes('يتكلم المتحدث فقط'), 'class note');
      await page.type('#i-gname', 'الصف الرابع أ');
      await page.click('#btnCreateGrp');
      await page.waitFor('myGroups.some(g => g.name === "الصف الرابع أ")', 'class group created');
      const clsGrp = await page.evalJS('myGroups.find(g => g.name === "الصف الرابع أ")');
      assert.deepStrictEqual(clsGrp.rules, { type: 'class', join: 'ask', write: 'all', speak: 'stage' });
      await page.waitFor('document.getElementById("grpMembersModal").classList.contains("on")', 'class members modal auto-opened');
      await page.evalJS('hideModal("grpMembersModal"); 1');
      classGid = clsGrp.id;

      // Verify picker reset to friends
      await page.evalJS('openCreateGrpModal("perm"); 1');
      assert.strictEqual(await page.evalJS('document.querySelector("#gmTypeWrap .gm-opt.on").getAttribute("data-type")'), 'friends');
      await page.evalJS('hideModal("createGrpModal"); 1');
    });

    // Seed members into the class group on the mock server
    await step('seed_members', async () => {
      await page.evalJS(`(async () => {
        const mems = ['testuser', 'fatima', 'sara', 'ali', 'Guest 1'];
        await db.from('groups').update({ members: mems }).eq('id', ${JSON.stringify(classGid)});
        namesByUser['fatima'] = 'فاطمة بنت عبدالرحمن المنصور';
        namesByUser['sara'] = 'سارة خالد';
        namesByUser['ali'] = 'علي محمد';
        await loadGroups();
        openGroup(${JSON.stringify(classGid)});
      })()`);
      await page.waitFor(`activeIsGroup && sameId(activeGrpId, ${JSON.stringify(classGid)})`, 'class group opened');
    });

    // ---------- Screen 4 (manager quiet row & old group unchanged) ----------
    await step('screen4_quiet_row_and_old_group', async () => {
      // Old group without rules: no quiet row, no no-write line
      await page.evalJS(`openGroup(${JSON.stringify(friendsGid)}); 1`);
      await page.waitFor(`sameId(activeGrpId, ${JSON.stringify(friendsGid)})`, 'old group opened');
      const oldUi = await page.evalJS(`({
        bar: document.getElementById('grpQuietRow') && !document.getElementById('grpQuietRow').classList.contains('hidden'),
        lock: document.getElementById('activeChatBox').classList.contains('gq-no-write')
      })`);
      assert.ok(!oldUi.bar && !oldUi.lock, 'old group without rules unchanged');

      // Back to class group: quiet row visible for manager
      await page.evalJS(`openGroup(${JSON.stringify(classGid)}); 1`);
      await page.waitFor('!!document.querySelector("#grpQuietRow:not(.hidden)")', 'quiet row visible');
      const before = await page.evalJS('document.getElementById("grpQuietRow").textContent');
      assert.ok(before.includes('الكل يكتب') && before.includes('المتحدث فقط'), 'class initial buttons');

      // Click write toggle -> admins only (saffron) + undo toast
      await page.click('#grpQuietRow button[data-kind="write"]');
      await page.waitFor('grpRules(myGroups.find(g => sameId(g.id, activeGrpId))).write === "admins"', 'write switched to admins');
      const after = await page.evalJS('document.getElementById("grpQuietRow").textContent');
      assert.ok(after.includes('المدراء فقط') && after.includes('اضغط ليكتب الكل'), 'saffron write state');
      assert.ok(await page.evalJS('document.querySelector("#grpQuietRow button[data-kind=write]").classList.contains("on")'), 'saffron class set');
      // Restore write to all
      await page.click('#grpQuietRow button[data-kind="write"]');
      await page.waitFor('grpRules(myGroups.find(g => sameId(g.id, activeGrpId))).write === "all"', 'write restored to all');
    });

    // ---------- Screen 3 (members, person card, rules, chat menu) ----------
    await step('screen3_members_person_rules', async () => {
      // Chat menu shows "إدارة المجموعة" for manager
      await page.evalJS('openChatMenu(); 1');
      await page.waitFor('document.getElementById("chatMenuModal").classList.contains("on")', 'menu open');
      const menuText = await page.evalJS('document.getElementById("chatMenuModal").textContent');
      assert.ok(menuText.includes('إدارة المجموعة'), 'manager sees إدارة المجموعة');
      await page.evalJS('hideModal("chatMenuModal"); 1');

      // Open members window
      await page.evalJS(`openGrpMembersModal(${JSON.stringify(classGid)}); 1`);
      await page.waitFor('document.getElementById("grpMembersModal").classList.contains("on")', 'members open');
      const memText = await page.evalJS('document.getElementById("grpMembersModal").textContent');
      assert.ok(memText.includes('فصل') && memText.includes('فاطمة بنت عبدالرحمن المنصور') && memText.includes('قواعد المجموعة'), 'members content');

      // Tap fatima -> person card opens
      await page.evalJS('window.grpPersonCard(myGroups.find(g => sameId(g.id, activeGrpId)), "fatima"); 1');
      await page.waitFor('document.getElementById("gpP").classList.contains("on")', 'person card open');
      const cardText = await page.evalJS('document.getElementById("gpP").textContent');
      assert.ok(cardText.includes('أعطِه الكلمة') && cardText.includes('إسكات (لا يكتب ولا يتكلم)') && cardText.includes('اجعله مديرًا') && cardText.includes('إخراج من المجموعة'), 'person card actions');

      // Silence fatima for 10 min
      await page.click('#gpP button[data-a="mut"][data-m="10"]');
      await page.waitFor('grpSilentUntil(myGroups.find(g => sameId(g.id, activeGrpId)), "fatima") > Date.now()', 'fatima silenced');
      assert.ok(await page.evalJS('document.getElementById("gpP").textContent.includes("ارفع الإسكات")'), 'lift silence button shown');

      // Lift silence
      await page.click('#gpP button[data-a="mut"][data-m="0"]');
      await page.waitFor('grpSilentUntil(myGroups.find(g => sameId(g.id, activeGrpId)), "fatima") === 0', 'silence lifted');

      // Promote sara with uiConfirm
      await page.evalJS('window.grpPersonCard(myGroups.find(g => sameId(g.id, activeGrpId)), "sara"); 1');
      await page.click('#gpP button[data-a="adm"]');
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'confirm open');
      assert.ok(await page.evalJS('document.getElementById("dialogModal").textContent.includes("يستطيع أن يقبل ويُسكت ويُخرج")'), 'promote confirm copy');
      await page.click('#dlgOk');
      await page.waitFor('(myGroups.find(g => sameId(g.id, activeGrpId)).admins || []).includes("sara")', 'sara promoted');
      await page.evalJS('hideModal("gpP"); 1');

      // Open rules sheet and toggle write -> admins
      await page.click('#gpRb');
      await page.waitFor('document.getElementById("gpR").classList.contains("on")', 'rules modal open');
      await page.click('#gpR button[data-k="write"][data-v="admins"]');
      await page.waitFor('grpRules(myGroups.find(g => sameId(g.id, activeGrpId))).write === "admins"', 'rules write updated');
      await page.click('#gpR button[data-k="write"][data-v="all"]');
      await page.waitFor('grpRules(myGroups.find(g => sameId(g.id, activeGrpId))).write === "all"', 'rules write restored');
      await page.evalJS('hideModal("gpR"); hideModal("grpMembersModal"); 1');
    });

    // ---------- Screen 2 (door: requester ask + manager bar & sheet) ----------
    await step('screen2_door_requester_and_manager', async () => {
      // Create another group owned by someone else so testuser can ask to join via real group_ask
      const extCode = await page.evalJS(`(async () => {
        const ins = await db.from('groups').insert({
          name: 'مجموعة خارجية', code: 'EXT99', owner: 'other_mgr', members: ['other_mgr'],
          is_temp: false, rules: { type: 'class', join: 'ask', write: 'all', speak: 'stage' }
        }).select().single();
        return ins.data.code;
      })()`);
      // Ask as member
      await page.evalJS(`memberKnockFlow({ id: 999999, code: ${JSON.stringify(extCode)}, name: 'مجموعة خارجية' }); 1`);
      await page.waitFor('document.getElementById("guestWaitScreen").classList.contains("on") && document.getElementById("gwTitle").textContent.includes("وصل طلبك")', 'member ask waiting');
      assert.ok(await page.evalJS('document.getElementById("gwSub").textContent.includes("تستطيع أن تغلق البرنامج")'), 'member can close app hint');
      // Says who they are; the phone goes on asking by itself, and that does not wipe it out
      await page.type('#gdIn', 'ولي أمر خالد');
      await page.click('#gdBt');
      await page.waitFor('document.getElementById("gdM").textContent.includes("تم الحفظ")', 'words saved');
      await page.evalJS(`db.rpc('group_ask', { p_code: ${JSON.stringify(extCode)}, p_words: null }).then(() => 1)`);
      assert.deepStrictEqual(mock.state.group_asks.map((a) => a.words), ['ولي أمر خالد']);
      await page.evalJS('stopMemberKnock(); 1');

      // Now test manager side with the real ask pushed above
      await page.evalJS(`(async () => {
        const res = await db.from('groups').select('*').eq('code', ${JSON.stringify(extCode)});
        const eg = res.data[0];
        await db.from('groups').update({ owner: 'testuser', members: ['testuser', 'other_mgr'] }).eq('id', eg.id);
        await loadGroups();
        openGroup(eg.id);
        window.groupDoorOnKnock(eg.id, 'k_test_1');
      })()`);
      await page.waitFor('!!document.querySelector("#grpDoorBar:not(.hidden)")', 'door bar visible');
      assert.ok(await page.evalJS('document.getElementById("grpDoorBar").textContent.includes("يطلب الدخول")'), 'door bar text');

      // Open door sheet, toggle door closed & open, then accept
      await page.click('#grpDoorBar');
      await page.waitFor('document.getElementById("grpDoorModal").classList.contains("on")', 'door modal open');
      assert.ok(await page.evalJS('document.getElementById("grpDoorModal").textContent.includes("عند الباب")'), 'door title');
      // Toggle close door -> open door
      await page.click('#gdTg');
      await page.waitFor('grpRules(myGroups.find(g => sameId(g.id, activeGrpId))).join === "closed"', 'door closed');
      await page.click('#gdTg');
      await page.waitFor('grpRules(myGroups.find(g => sameId(g.id, activeGrpId))).join === "ask"', 'door opened');
      // Accept the waiting request
      await page.click('#gdL button.gdok');
      await page.waitFor('document.getElementById("gdL").textContent.includes("لا أحد عند الباب الآن")', 'empty door state');
      await page.evalJS('hideModal("grpDoorModal"); 1');
    });

    // ---------- Screen 4 (member no-write line preserving draft + call turn card + call_count) ----------
    await step('screen4_member_nowrite_and_call_turn', async () => {
      // Switch class group to owned by someone else with write: admins, testuser as ordinary member
      await page.evalJS(`(async () => {
        await db.from('groups').update({
          owner: 'fatima', admins: [], rules: { type: 'class', join: 'ask', write: 'admins', speak: 'stage' },
          muted: { ali: new Date(Date.now() + 600000).toISOString() }
        }).eq('id', ${JSON.stringify(classGid)});
        await loadGroups();
        openGroup(${JSON.stringify(classGid)});
        document.getElementById('i-msg').value = 'مسودة محفوظة';
        if (typeof window.groupUi === 'function') window.groupUi();
      })()`);
      await page.waitFor('document.getElementById("activeChatBox").classList.contains("gq-no-write")', 'no-write class active');
      const memberCheck = await page.evalJS(`({
        barHiddenAttr: document.getElementById('chatbar').classList.contains('hidden'),
        line: document.getElementById('grpNoWriteBar')?.textContent.trim(),
        draft: document.getElementById('i-msg').value,
        quietRowVisible: !!(document.getElementById('grpQuietRow') && !document.getElementById('grpQuietRow').classList.contains('hidden'))
      })`);
      assert.strictEqual(memberCheck.barHiddenAttr, false, 'chatbar must not get hidden class');
      assert.ok(memberCheck.line.includes('المدراء فقط يكتبون الآن'), 'admins only line');
      assert.strictEqual(memberCheck.draft, 'مسودة محفوظة', 'unsent draft preserved');
      assert.strictEqual(memberCheck.quietRowVisible, false, 'member does not see quiet row');

      // Silence privacy: ordinary member must not see ali's silence in members modal, and rules button is hidden
      await page.evalJS(`openGrpMembersModal(${JSON.stringify(classGid)}); 1`);
      await page.waitFor('document.getElementById("grpMembersModal").classList.contains("on")', 'members open as member');
      const mPriv = await page.evalJS(`({
        listTxt: (document.getElementById("gmMembersList") || document.getElementById("grpMembersModal")).textContent,
        rulesHidden: !document.getElementById("gpRb") || document.getElementById("gpRb").classList.contains("hidden")
      })`);
      assert.ok(!mPriv.listTxt.includes('مُسكَت'), 'other member silence is private');
      assert.ok(mPriv.rulesHidden, 'rules button hidden for ordinary member');
      await page.evalJS('hideModal("grpMembersModal"); 1');

      // Restore ownership and check call_count ("ادخل · N") and groupTurn (floor card never auto-opens mic)
      await page.evalJS(`(async () => {
        await db.rpc('call_enter', { p_gid: String(${JSON.stringify(classGid)}), p_peer: 'p_other_1', p_on: true });
        await db.from('groups').update({
          owner: 'fatima', speakers: ['testuser'], rules: { type: 'class', join: 'ask', write: 'all', speak: 'stage' }
        }).eq('id', ${JSON.stringify(classGid)});
        await loadGroups();
        await closeChat();
        openGroup(${JSON.stringify(classGid)});
      })()`);
      await sleep(300);
      assert.strictEqual(await page.evalJS('document.getElementById("activeChatBox").classList.contains("gq-no-write")'), false, 'chatbar restored');
      assert.strictEqual(await page.evalJS('document.getElementById("grpJoinCallBtn").innerText.trim()'), 'ادخل · ١', 'who comes late sees that the call is on');
      await page.evalJS('document.getElementById("grpJoinCallBtn").classList.add("sh-off"); 1');
      assert.ok(await page.evalJS('!!document.getElementById("grpJoinCallBtn").offsetParent'), 'also in a shape of the app that keeps the button elsewhere');
      await page.evalJS('document.getElementById("grpJoinCallBtn").classList.remove("sh-off"); 1');
      assert.strictEqual(await page.evalJS('document.getElementById("i-msg").value'), 'مسودة محفوظة', 'draft still there');

      // Test groupTurn when user has the floor: mic stays muted
      const turnFloor = await page.evalJS(`(() => {
        inRoomCall = true;
        roomMicMuted = true;
        const box = document.createElement('div');
        const handled = window.groupTurn(box, []);
        inRoomCall = false;
        return { handled, text: box.textContent, micMuted: roomMicMuted };
      })()`);
      assert.strictEqual(turnFloor.handled, true, 'groupTurn handled floor');
      assert.ok(turnFloor.text.includes('لك الكلمة الآن') && turnFloor.text.includes('افتح المايك'), 'floor card text');
      assert.strictEqual(turnFloor.micMuted, true, 'mic never auto-opens');

      // Test groupTurn for manager with 2 raised hands
      const turnMgr = await page.evalJS(`(async () => {
        await db.from('groups').update({ owner: 'testuser', speakers: [] }).eq('id', ${JSON.stringify(classGid)});
        await loadGroups();
        inRoomCall = true;
        const box = document.createElement('div');
        const hands = [
          { id: 'acc_fatima', user: 'fatima', name: 'فاطمة بنت عبدالرحمن المنصور', mine: false },
          { id: 'acc_ali', user: 'ali', name: 'علي محمد', mine: false }
        ];
        const handled = window.groupTurn(box, hands);
        inRoomCall = false;
        return { handled, text: box.textContent };
      })()`);
      assert.strictEqual(turnMgr.handled, true, 'groupTurn handled manager');
      assert.ok(turnMgr.text.includes('فاطمة بنت عبدالرحمن المنصور') && turnMgr.text.includes('أعطِه الكلمة') && turnMgr.text.includes('التالي'), 'manager turn card');
    });

    // ---------- What a second look found ----------
    const G = `myGroups.find((g) => sameId(g.id, ${JSON.stringify(classGid)}))`;
    const set = (row) => page.evalJS(`db.from('groups').update(${JSON.stringify(row)}).eq('id', ${JSON.stringify(classGid)}).then(loadGroups).then(() => 1)`);
    const shown = (q) => page.evalJS(`!!(document.querySelector(${JSON.stringify(q)}) || {}).offsetParent`);
    /* the card of the call, as this phone draws it. The call itself is played (tests/rooms.js has real ones) */
    const turn = (hands) => page.evalJS(`(() => {
      inRoomCall = true; activeCallRoomId = ${JSON.stringify(classGid)}; window._roomPeerUserKeys = { p1: 'acc_sara', p2: 'guest_x' }; roomPeerNames = { p2: 'Guest 1' };
      const box = document.createElement('div'), own = groupTurn(box, ${JSON.stringify(hands || [])});
      groupUi(); const tool = !document.getElementById('grpSpeakBtn').classList.contains('hidden');
      openGrpMembersModal(activeCallRoomId);
      const here = [...document.querySelectorAll('#gm-current-members .member-row')].filter((r) => r.querySelector('.gpH')).map((r) => r.querySelector('.gpN').textContent);
      hideModal('grpMembersModal'); inRoomCall = false; activeCallRoomId = null; groupUi();
      return { own, tool, here, text: [...box.querySelectorAll('b, small, .gq-n, button.gq-p')].map((e) => e.textContent) };
    })()`);

    await step('member_is_not_offered_what_is_refused', async () => {
      await set({ owner: 'fatima', admins: [], speakers: [], muted: {}, rules: { type: 'lecture', join: 'ask', write: 'admins', speak: 'stage' } });
      await page.evalJS('openChatMenu(); 1');
      const menu = await page.evalJS('document.getElementById("chatMenuOpts").textContent');
      assert.ok(menu.includes('أعضاء المجموعة') && !/تصويت|موعد|مجدولة/.test(menu), 'menu of a quiet group: ' + menu);
      await page.evalJS('hideModal("chatMenuModal"); 1');
      assert.ok(await shown('#msgs .ce-none') && !(await shown('#msgs .quick-chips')), 'an empty quiet group offers no greeting to send');
      assert.deepStrictEqual(await page.evalJS('[mayWriteHere(), mayDeleteOf("ali")]'), [false, false]);
      await set({ rules: { type: 'class', join: 'ask', write: 'all', speak: 'stage' } });
      assert.ok(!(await shown('#msgs .ce-none')) && await shown('#msgs .quick-chips'), 'and does again when all may write');
    });

    await step('call_card_of_who_listens', async () => {
      assert.deepStrictEqual(await turn(), { own: true, tool: false, here: ['أنت', 'سارة خالد', 'Guest 1'], text: ['المتحدث فقط يتكلم الآن', '✋ ارفع يدك'] });
      await set({ speakers: ['sara', 'ali'] });      // ali has the floor and is not in the call
      assert.deepStrictEqual((await turn()).text, ['الكلمة الآن: سارة خالد', '✋ ارفع يدك']);
      assert.deepStrictEqual((await turn([{ id: 'p1', user: 'sara', name: 'س' }, { id: 'me', user: 'testuser', name: 'أ', mine: true }])).text, ['✋ رفعت يدك. أمامك ١', 'الكلمة الآن: سارة خالد', 'أنزلها']);
    });

    await step('new_manager', async () => {
      await set({ admins: ['sara', 'testuser'], speakers: [] });
      await page.waitFor('document.body.textContent.includes("أصبحت مديرًا في مجموعة")', 'told of it');
      assert.deepStrictEqual(await page.evalJS('[mayWriteHere(), mayDeleteOf("ali"), mayDeleteOf("sara"), mayDeleteOf("fatima")]'), [true, true, false, false]);
      mock.state.group_asks.push({ id: 900, group_id: String(classGid), who: null, name: null, words: 'أبو خالد', at: new Date().toISOString() });
      await page.evalJS('groupDoorRefresh().then(() => 1)');
      const mgr = await turn();
      assert.deepStrictEqual([mgr.tool, mgr.text], [true, ['🚪 ١ يطلب الدخول', 'عرض']]);
    });

    await step('guest_by_the_name_he_wrote', async () => {
      // two groups with a "Guest 1" each: he is somebody else in the other
      await page.evalJS(`db.from('groups').insert({ name: 'اجتماع', code: 'MEET1', owner: 'testuser', members: ['testuser'], is_temp: false, rules: { type: 'meeting', join: 'ask' } }).then(loadGroups).then(() => 1)`);
      const other = await page.evalJS('myGroups.find((g) => g.code === "MEET1").id');
      const ask = (id, gid, words) => ({ id, group_id: String(gid), who: null, name: null, words, at: new Date().toISOString() });
      await set({ owner: 'testuser', members: ['testuser', 'sara', 'ali'], admins: [] });
      mock.state.group_asks.splice(0, 9, ask(901, classGid, 'أبو خالد'), ask(902, other, 'أم سعيد'));
      await page.evalJS('document.querySelectorAll(".toast").forEach((t) => t.remove()); groupDoorRefresh().then(() => 1)');
      await page.click('#grpDoorBar');
      await page.waitFor('document.getElementById("grpDoorModal").classList.contains("on")', 'the door');
      assert.deepStrictEqual(await page.evalJS('[document.querySelector("#gdL .gdn").textContent, document.querySelector("#gdL .gds span").textContent]'), ['أبو خالد', 'ضيف بلا حساب']);
      await page.click('#gdL .gdok');
      await page.waitFor(`guestSays('Guest 1', ${G}) === 'أبو خالد'`, 'let in with his name');
      await page.evalJS(`hideModal('grpDoorModal'); db.rpc('group_answer', { p_gid: '${other}', p_ids: [902], p_ok: true }).then(loadGroups).then(() => 1)`);
      assert.deepStrictEqual(await page.evalJS(`[previewOf({ chat_id: 'group_${classGid}', from_user: 'Guest 1', text: 'سلام' }, true), previewOf({ chat_id: 'group_${other}', from_user: 'Guest 1', text: 'سلام' }, true),
        previewOf({ chat_id: 'group_${other}', from_user: 'Guest 2', text: 'سلام' }, true), callInfo({ chat_id: 'group_${other}', from_user: 'Guest 1', text: 'مكالمة جماعية' }).short]`),
        ['أبو خالد (ضيف): سلام', 'أم سعيد (ضيف): سلام', 'Guest 2: سلام', 'أم سعيد (ضيف) بدأ مكالمة جماعية']);
      assert.ok(await page.evalJS(`msgHTML({ id: 1, chat_id: activeChat, from_user: 'Guest 1', text: 'سلام', created_at: new Date().toISOString() }).includes('>أبو خالد (ضيف)<')`), 'over his message');
      assert.ok(await page.evalJS('updateActiveChatStatus(), document.getElementById("chat-status").textContent.includes("أبو خالد (ضيف)")'), 'in the head of the chat');
      await page.evalJS(`openGrpMembersModal(${JSON.stringify(classGid)}); 1`);
      assert.deepStrictEqual(await page.evalJS(`[...document.querySelector('.gpT[data-u="Guest 1"]').querySelectorAll('.gpN, .gpM')].map((e) => e.textContent)`), ['أبو خالد', 'ضيف']);
      await page.evalJS('hideModal("grpMembersModal"); 1');
      assert.deepStrictEqual((await turn([{ id: 'p2', user: 'Guest 1', name: 'Guest 1' }])).text, ['أبو خالد', 'أعطِه الكلمة']);
      assert.deepStrictEqual(await page.evalJS(`[mentionsFor('group_${classGid}', '@أبو_خالد نعم'), mentionsFor('group_${other}', '@أبو_خالد نعم')]`), [['Guest 1'], null]);
    });

    await step('leaving_names_the_next_owner', async () => {
      await set({ owner: 'testuser', members: ['testuser', 'fatima', 'sara', 'Guest 1'], admins: ['sara'] });
      await page.evalJS(`document.getElementById('btnLeaveOrDelGrp').dataset.gid = ${JSON.stringify(String(classGid))}; leaveGroup(); 1`);
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'asked');
      assert.ok(await page.evalJS('document.getElementById("dialogModal").textContent.includes("يصبح سارة خالد مالك المجموعة")'), 'a manager comes before who is here longer');
      await page.evalJS('dlgAnswer(false); 1');
    });

    await step('an_event_is_not_called_a_poll', async () => {
      const at = new Date(Date.now() + 36e5).toISOString();
      assert.strictEqual(await page.evalJS(`previewOf(${JSON.stringify({ chat_id: 'group_1', from_user: 'testuser', msg_type: 'evrem', text: `⏰ عشاء العائلة\n${at}\n51` })}, true)`), 'أنت: ⏰ تذكير: عشاء العائلة');
      await page.evalJS(`msgRows.ev = ${JSON.stringify({ id: 'ev', from_user: 'testuser', poll: { q: 'عشاء العائلة', o: ['أ', 'ب', 'ج'], ev: { at } } })}; pollClose('ev'); 1`);
      await page.waitFor('document.getElementById("dialogModal").classList.contains("on")', 'asked');
      const words = await page.evalJS('document.getElementById("dialogModal").textContent');
      assert.ok(words.includes('هل تغلق الموعد؟') && !words.includes('تصويت'), words);
      await page.evalJS('dlgAnswer(false); delete msgRows.ev; 1');
    });

    await step('small_window_of_a_call', async () => {
      await page.waitFor('!!document.getElementById("xoPlayModal")', 'games.js loaded');
      const low = (todo) => page.evalJS(`${todo}; document.getElementById("floatingCallPip").classList.contains("low")`);
      assert.deepStrictEqual([await low('showModal("grpMembersModal")'), await low('hideModal("grpMembersModal")')], [true, false], 'under the members');
      assert.deepStrictEqual([await low('showModal("xoPlayModal")'), await low('showModal("dialogModal")'), await low('hideModal("dialogModal")'), await low('hideModal("xoPlayModal")')], [false, true, false, false], 'over a game');
      await page.waitFor('!dropTimer && !onTheWayBack', 'closed');
    });

    await step('keyboard_and_quiet_row', async () => {
      await page.setViewport(390, 844);
      await page.evalJS('groupUi(); document.getElementById("i-msg").focus(); 1');
      assert.ok(await shown('#grpQuietRow'), 'the cursor alone does not hide it');
      await page.setViewport(390, 500);
      await page.waitFor('document.getElementById("grpQuietRow").classList.contains("hidden")', 'the keyboard is up');
      await page.setViewport(390, 844);
      await page.waitFor('!document.getElementById("grpQuietRow").classList.contains("hidden")', 'closed with Back: there again, with the cursor still in the box');
    });

    /* The link of a closed group on a phone where nobody is signed in: a new account opens nothing there, but its own members come in */
    await step('closed_door_lets_a_member_sign_in', async () => {
      await set({ owner: 'fatima', members: ['fatima', 'testuser'], admins: [], rules: { type: 'class', join: 'closed' } });
      const g = JSON.parse(await page.evalJS(`JSON.stringify(${G})`));
      await page.evalJS('db.auth.signOut({ scope: "local" }).then(() => { localStorage.clear(); return 1; })');
      await page.goto(`${mock.appUrl}/index.html?join=${g.code}`);
      const seen = '[...document.querySelectorAll("#guestWaitScreen button")].filter((b) => b.getClientRects().length).map((b) => b.textContent)';
      await page.waitFor(`${seen}.length > 0`, 'the door');
      assert.deepStrictEqual(await page.evalJS(`[document.querySelector('#gwSub b').textContent].concat(${seen})`), [g.name, 'دخول بحسابي', 'رجوع']);
      await page.click('#gwIn');
      await page.waitFor('!!document.querySelector("#pg-login:not(.hidden)")', 'sign in');
      await page.type('#i-lu', 'testuser');
      await page.type('#i-lp', TEST_PASSWORD);
      await page.click('#btnLogin');
      await page.waitFor(`typeof activeGrpId !== 'undefined' && activeIsGroup && sameId(activeGrpId, ${JSON.stringify(classGid)}) && !isGuestMode && !location.search`, 'the group of the link');
      assert.ok(!(await shown('#gwTitle')), 'the door is gone');
    });

    // ---------- Errors & overflow check ----------
    const errors = page.getErrors();
    assert.strictEqual(errors.length, 0, 'page errors: ' + errors.join('\n'));
    const ov = await page.evalJS('({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })');
    assert.ok(ov.sw <= ov.iw + 2, `overflow: ${ov.sw} > ${ov.iw}`);

    console.log('\ntests/groups.js: good');
  } finally {
    if (page) await page.close();
    await mock.close();
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
