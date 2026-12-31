'use strict';
/* The part of the stand-in server for adding people: by a code, an e-mail, or a phone number
   (supabase/migrations/20261230200000_phone_numbers.sql and supabase/functions/phone).
   state.phones holds: open (are the numbers open to this account), mine (its own), findable, book (who is here, by number or e-mail),
   asks (who waits for an answer), asked (whom this account asked), sms (the codes that went out), full and many (no more today) */
module.exports = function mockPhone(state) {
  const P = state.phones;
  const me = state.accounts[0];
  const card = (a) => ({ code: a.code, name: a.name, avatar_url: a.avatar_url || null, frame_style: a.frame_style || 'none' });
  const befriend = (a) => {
    if (!me.friends.includes(a.code)) me.friends = me.friends.concat([a.code]);
    if (!state.accounts.some((x) => x.code === a.code)) state.accounts.push(Object.assign({ user: a.code.toLowerCase(), friends: [me.code], last_seen: null, e2e_pub: null }, card(a)));
    P.asks = P.asks.filter((x) => x.code !== a.code);
    P.asked = P.asked.filter((c) => c !== a.code);
    return card(a);
  };

  const row = (a) => (a ? [Object.assign({ user: a.code.toLowerCase(), last_seen: null }, card(a))] : []);
  const rpc = {
    add_friend: ({ p_code: code }) => {
      const a = Object.values(P.book).find((x) => x.code === code);
      if (a) befriend(a);
      return row(a);
    },
    find_account_by_email: ({ p_email: mail }) => row(P.book[mail]),
    /* by a code (also an e-mail, the square, a link): a request, as by a number (20261231100000_ask_to_add.sql) */
    friend_ask_code: ({ p_code: raw }) => {
      const c = String(raw || '').trim().toUpperCase();
      const a = Object.values(P.book).find((x) => x.code === c);
      if (c === me.code) return { state: 'me' };
      if (!a) return { state: 'none' };
      if (me.friends.includes(c)) return { state: 'friend', person: card(a) };
      if (P.asks.some((x) => x.code === c)) return { state: 'done', person: befriend(a) };
      if (!P.asked.includes(c)) P.asked.push(c);
      return { state: 'sent', person: card(a) };
    },
    friend_door: () => {
      P.asks = P.asks.filter((a) => !me.friends.includes(a.code));
      return { open: P.open, nocode: !!P.nocode, checked: P.mine ? !P.typed : null, tail: P.mine ? P.mine.slice(-3) : null, findable: P.mine ? P.findable : null, asks: P.asks.map((a) => Object.assign(card(a), { id: a.id, at: a.at, how: a.how || 'phone' })) };
    },
    phone_here: ({ p_phones: list }) => list.map((n, k) => {
      const a = P.book[n];
      const friend = !!a && me.friends.includes(a.code);
      if (n === P.mine) return { i: k + 1, state: 'me', code: null };
      return a && { i: k + 1, state: friend ? 'friend' : P.asked.includes(a.code) ? 'asked' : 'here', code: friend ? a.code : null };
    }).filter(Boolean),
    friend_ask: ({ p_phone: n }) => {
      const a = P.book[n];
      if (n === P.mine) return { state: 'me' };
      if (!a) return { state: 'none' };
      if (me.friends.includes(a.code)) return { state: 'friend', code: a.code };
      if (P.asks.some((x) => x.code === a.code)) return { state: 'done', person: befriend(a) };
      if (!P.asked.includes(a.code)) P.asked.push(a.code);
      return { state: 'sent' };
    },
    friend_answer: ({ p_id: id, p_yes: yes }) => {
      const a = P.asks.find((x) => x.id === id);
      if (!a) return { state: 'gone' };
      if (yes) return { state: 'done', person: befriend(a) };
      P.asks = P.asks.filter((x) => x !== a);
      return { state: 'no' };
    },
    phone_findable: ({ p_on: on }) => (P.findable = !!on),
    phone_forget: () => { P.mine = ''; return null; },
    /* while it is tried out: kept without its code (20261230210000_phone_without_code.sql) */
    phone_claim: ({ p_phone: n }) => {
      if (!P.open || !P.nocode) return { why: 'closed' };
      if (!/^\+[1-9]\d{7,14}$/.test(n)) return { why: 'bad_phone' };
      if (P.book[n]) return { why: 'taken' };
      P.mine = n; P.typed = true; P.findable = true;
      return { tail: n.slice(-3) };
    },
  };

  const no = (error, detail) => (detail ? { ok: false, error, detail } : { ok: false, error });
  const fn = {
    captcha: () => (P.key ? Object.assign({ ok: true, key: P.key }, P.strict ? { strict: true } : {}) : no('google', 'NO_KEY')),
    send: (b) => {
      if (!/^\+[1-9]\d{7,14}$/.test(b.phone) || (/^\+971/.test(b.phone) && !/^\+9715\d{8}$/.test(b.phone))) return no('bad_phone');
      if (b.token !== 'human' || !!b.strict !== !!P.strict) return no('captcha', 'CAPTCHA_CHECK_FAILED');
      if (P.full) return no('full');
      P.sms.push({ to: b.phone, code: '123456', tries: 0, lang: b.lang });
      return { ok: true };
    },
    check: (b) => {
      const s = P.sms[P.sms.length - 1];
      if (!s || s.used || ++s.tries > 5) return no('expired');
      if (b.code !== s.code) return no('bad_code');
      s.used = true;
      P.mine = s.to;
      P.typed = false;
      return { ok: true, tail: s.to.slice(-3) };
    },
  };

  return {
    call: (name, args) => {
      if (!rpc[name]) return null;
      if (P.many && /^(friend_ask|phone_here)$/.test(name)) return { status: 400, body: { code: 'P0001', message: 'too_many', details: null, hint: null } };
      return { status: 200, body: rpc[name](args) };
    },
    fn: (b) => (b && fn[b.action] ? fn[b.action](b) : no('bad_request')),
  };
};
module.exports.empty = () => ({ open: false, nocode: false, typed: false, mine: '', findable: true, book: {}, asks: [], asked: [], sms: [], key: 'SITE', full: false, many: false });
