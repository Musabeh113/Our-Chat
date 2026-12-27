'use strict';
/* Who may do what in a group: js/group-rules.js, and the managers' part of the stand-in server, without a browser. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mockGroups = require('./mock-groups');

const ROOT = path.resolve(__dirname, '..');
const R = { Date, Infinity };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/group-rules.js'), 'utf8'), R);
const later = new Date(Date.now() + 600000).toISOString();
const before = new Date(Date.now() - 1000).toISOString();
const members = ['omar', 'sara', 'ali', 'Guest 1'];
const can = (g, n) => { const c = R.grpCan(g, n); return Object.keys(c).filter((k) => c[k]).join(' '); };

// A group from before, that has no rules: everybody writes, speaks, brings friends in and starts a call
const plain = { owner: 'omar', members };
assert.strictEqual(can(plain, 'ali'), 'write speak add ring');
assert.strictEqual(can(plain, 'omar'), 'own manage write speak add ring');
assert.strictEqual(can(null, 'ali'), 'write speak add ring', 'a group that has not come yet does not lock anybody out');

const cls = { owner: 'omar', members, admins: ['sara', 'gone'], speakers: ['ali'], muted: {}, rules: { type: 'class', join: 'ask', write: 'admins', speak: 'stage' } };
assert.strictEqual(can(cls, 'sara'), 'manage write speak add ring');
assert.strictEqual(can(cls, 'ali'), 'speak', 'has the floor');
assert.strictEqual(can(cls, 'Guest 1'), '');
assert.strictEqual(can(cls, 'gone'), '', 'somebody who left does not manage any more');

const quiet = { owner: 'omar', members, admins: ['sara'], rules: {}, muted: { ali: null, 'Guest 1': later, sara: null, omar: later } };
assert.strictEqual(can(quiet, 'ali'), 'silent add');
assert.strictEqual(R.grpSilentUntil(quiet, 'ali'), Infinity);
assert.strictEqual(R.grpSilentUntil(quiet, 'Guest 1'), Date.parse(later));
assert.ok(R.grpCan(quiet, 'sara').write && R.grpCan(quiet, 'omar').write, 'nobody silences those who manage');
assert.ok(R.grpCan({ owner: 'omar', members, muted: { ali: before } }, 'ali').write, 'its time is over');

const may = (a, b) => { const m = R.grpMay(quiet, a, b); return Object.keys(m).filter((k) => m[k]).join(' '); };
assert.strictEqual(may('omar', 'ali'), 'silence remove promote');
assert.strictEqual(may('omar', 'sara'), 'remove promote');
assert.strictEqual(may('omar', 'Guest 1'), 'silence remove');
assert.strictEqual(may('sara', 'ali'), 'silence remove');
for (const [a, b] of [['sara', 'omar'], ['ali', 'Guest 1'], ['omar', 'omar'], ['sara', 'sara']]) assert.strictEqual(may(a, b), '', a + ' to ' + b);

// The stand-in server
const state = { groups: [], group_asks: [], call_peers: [] };
const S = mockGroups(state, ROOT);
const rpc = (name, args) => { const r = S.call(name, args); return r.status === 200 ? r.body : r.body.message; };
const g = S.fresh({ id: 7, code: 'CLS', owner: 'testuser', members: ['testuser', 'sara', 'ali'], rules: { type: 'class', colour: 'red' } });
state.groups.push(g);
assert.deepStrictEqual(g.rules, { type: 'class' });
assert.deepStrictEqual(rpc('group_admin', { p_gid: '7', p_user: 'sara', p_on: true }), ['sara']);
assert.strictEqual(rpc('group_mute', { p_gid: '7', p_user: 'sara', p_minutes: 5 }), 'is_admin');
rpc('group_mute', { p_gid: '7', p_user: 'ali', p_minutes: null });
assert.strictEqual(S.refuses({ chat_id: 'group_7', from_user: 'ali' }), 'muted');
rpc('group_mute', { p_gid: '7', p_user: 'ali', p_minutes: 0 });
rpc('group_rules', { p_gid: '7', p_rules: { write: 'admins', speak: 'stage' } });
assert.strictEqual(S.refuses({ chat_id: 'group_7', from_user: 'ali' }), 'admins_only');
assert.strictEqual(S.refuses({ chat_id: 'group_7', from_user: 'sara' }), null);
assert.strictEqual(rpc('group_rules', { p_gid: '7', p_rules: { write: 'nobody' } }), 'bad_rules');
state.group_asks.push({ id: 1, group_id: '7', who: 'noor', name: 'نور' }, { id: 2, group_id: '7', who: null, name: null, words: 'خالد' });
assert.strictEqual(rpc('group_answer', { p_gid: '7', p_ids: [1, 2], p_ok: true }), 2);
assert.deepStrictEqual(g.members, ['testuser', 'sara', 'ali', 'noor', 'Guest 1']);
assert.strictEqual(S.call('login_lookup', {}), undefined);

console.log('tests/group-rules.js: good');
