'use strict';
/* The managers' part of the stand-in server: what supabase/migrations/20261227130000_group_managers.sql does, for one signed-in
   person. An error has the same name as on the real server, so that a test can look at what the app says about it. */
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const ME = 'testuser';
const FNS = ['group_admin', 'group_rules', 'group_speaker', 'group_mute', 'group_remove', 'group_ask', 'group_asks', 'group_answer', 'call_enter', 'call_people', 'call_count'];
const KNOWN = { type: ['friends', 'class', 'lecture', 'meeting'], join: ['members', 'ask', 'closed'], write: ['all', 'admins'], speak: ['all', 'stage'], tools: ['all', 'admins'] };

/* The app's own answers: js/group-rules.js */
let box = null;
function rulesOf(root) {
  if (!box) {
    box = { Date, Infinity };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'js/group-rules.js'), 'utf8'), box);
  }
  return box;
}

module.exports = function mockGroups(state, root) {
  const R = rulesOf(root);
  const asks = state.group_asks;      // { id, group_id, who, name, words, at }: a test puts people at the door here
  const peers = state.call_peers;     // { group_id, peer, who, at }
  const fail = (message) => { const e = new Error(message); e.pg = message; throw e; };
  const find = (gid) => state.groups.find((g) => String(g.id) === String(gid));
  const add = (list, v) => (list || []).includes(v) ? list : (list || []).concat(v);
  const del = (list, v) => (list || []).filter((x) => x !== v);
  const here = (gid) => new Set(peers.filter((x) => x.group_id === String(gid)).map((x) => x.who)).size;
  const hold = (gid, owner) => {
    const g = find(gid);
    if (!g) fail('not_found');
    const c = R.grpCan(g, ME);
    if (!(owner ? c.own : c.manage)) fail('not_allowed');
    return g;
  };

  const rpc = {
    group_admin({ p_gid, p_user, p_on }) {
      const g = hold(p_gid, true);
      if (p_user === g.owner || !g.members.includes(p_user) || /^Guest \d+$/.test(p_user)) fail('bad_member');
      g.admins = p_on ? add(g.admins, p_user) : del(g.admins, p_user);
      g.speakers = del(g.speakers, p_user);
      if (p_on) delete g.muted[p_user];
      return g.admins;
    },
    group_rules({ p_gid, p_rules }) {
      const g = hold(p_gid, false);
      if (!p_rules || typeof p_rules !== 'object' || Array.isArray(p_rules)
        || Object.keys(p_rules).some((k) => !KNOWN[k] || !KNOWN[k].includes(p_rules[k]))) fail('bad_rules');
      if ((g.rules || {}).speak === 'stage' && p_rules.speak === 'all' && here(p_gid) > 16) fail('too_many_here');
      g.rules = Object.assign({}, g.rules, p_rules);
      if (g.rules.speak !== 'stage') g.speakers = [];
      return g.rules;
    },
    group_speaker({ p_gid, p_user, p_on }) {
      const g = hold(p_gid, false);
      if (!g.members.includes(p_user)) fail('bad_member');
      g.speakers = p_on && !R.grpAdmin(g, p_user) ? add(g.speakers, p_user) : del(g.speakers, p_user);
      if (p_on) delete g.muted[p_user];
      return g.speakers;
    },
    group_mute({ p_gid, p_user, p_minutes }) {
      const g = hold(p_gid, false);
      if (!g.members.includes(p_user) && !(p_minutes === 0 && p_user in g.muted)) fail('bad_member');
      if (R.grpAdmin(g, p_user)) fail('is_admin');
      if (p_minutes < 0 || p_minutes > 43200) fail('bad_time');
      delete g.muted[p_user];
      if (p_minutes !== 0) {
        g.muted[p_user] = p_minutes == null ? null : new Date(Date.now() + p_minutes * 60000).toISOString();
        g.speakers = del(g.speakers, p_user);
      }
      return g.muted;
    },
    group_remove({ p_gid, p_user }) {
      const g = hold(p_gid, false);
      if (p_user === ME || p_user === g.owner) fail('bad_member');
      if (!R.grpMay(g, ME, p_user).remove) fail('is_admin');
      g.members = del(g.members, p_user);
      g.admins = del(g.admins, p_user);
      g.speakers = del(g.speakers, p_user);
      return g.members;
    },
    group_ask({ p_code, p_words }) {
      const g = state.groups.find((x) => x.code === p_code);
      if (!g) return 'none';
      if (g.members.includes(ME)) return 'in';
      if (R.grpRules(g).join === 'closed') return 'closed';
      const mine = asks.find((a) => a.group_id === String(g.id) && a.who === ME);
      const words = String(p_words || '').trim().slice(0, 80);
      if (!mine) asks.push({ id: asks.reduce((m, a) => Math.max(m, a.id), 0) + 1, group_id: String(g.id), who: ME, name: 'أحمد', words: words || null, at: new Date().toISOString() });
      else if (p_words != null) mine.words = words || null;
      return 'waiting';
    },
    group_asks({ p_gid }) {
      return asks.filter((a) => (p_gid == null || a.group_id === String(p_gid)) && R.grpAdmin(find(a.group_id), ME));
    },
    group_answer({ p_gid, p_ids, p_ok }) {
      const g = hold(p_gid, false);
      let n = 0;
      (p_ids || []).forEach((id) => {
        const i = asks.findIndex((a) => a.id === id && a.group_id === String(g.id));
        if (i < 0) return;
        const a = asks.splice(i, 1)[0];
        n++;
        if (!p_ok) return;
        const last = Math.max(g.guest_counter || 0, ...g.members.map((m) => Number((/^Guest (\d+)$/.exec(m) || [0, 0])[1])));
        const who = a.who || 'Guest ' + (g.guest_counter = last + 1);
        g.members = add(g.members, who);
        if (!a.who && a.words) g.guest_names = Object.assign({}, g.guest_names, { [who]: a.words.slice(0, 40) });
      });
      return n;
    },
    call_enter({ p_gid, p_peer, p_on }) {
      const g = find(p_gid);
      if (!g || !g.members.includes(ME)) fail('not_allowed');
      const mine = peers.filter((x) => x.group_id === String(p_gid) && x.who === ME);
      if (p_on !== false && !mine.length && !R.grpAdmin(g, ME) && here(p_gid) >= (R.grpRules(g).speak === 'stage' ? 30 : 16)) fail('full');
      const was = mine.find((x) => x.peer === p_peer);
      mine.forEach((x) => peers.splice(peers.indexOf(x), 1));
      if (p_on !== false) peers.push({ group_id: String(p_gid), peer: p_peer, who: ME, at: was ? was.at : new Date().toISOString() });
      return ME;
    },
    call_people({ p_gid }) {
      return peers.filter((x) => x.group_id === String(p_gid)).map((x) => ({ peer: x.peer, who: x.who, at: x.at }));
    },
    call_count({ p_gid }) {
      return here(p_gid);
    },
  };

  return {
    /* the row of a new group, as the real table gives it back */
    fresh(row) {
      const rules = {};
      Object.keys(row.rules || {}).forEach((k) => { if (KNOWN[k] && KNOWN[k].includes(row.rules[k])) rules[k] = row.rules[k]; });
      if (row.id == null) row.id = state.groups.reduce((m, g) => Math.max(m, Number(g.id) || 0), 0) + 1;
      return Object.assign(row, { admins: [], speakers: [], muted: {}, guest_names: {}, rules });
    },
    /* undefined: not one of ours */
    call(name, args) {
      if (!FNS.includes(name)) return undefined;
      try { return { status: 200, body: rpc[name](args || {}) }; } catch (e) {
        if (!e.pg) throw e;
        return { status: 400, body: { code: 'P0001', message: e.pg, details: null, hint: null } };
      }
    },
    /* why a message does not go into its group, or null */
    refuses(row) {
      if (!String(row.chat_id || '').startsWith('group_')) return null;
      const g = find(String(row.chat_id).slice(6));
      if (!g) return null;
      const c = R.grpCan(g, row.from_user);
      return c.write ? null : c.silent ? 'muted' : 'admins_only';
    },
  };
};
