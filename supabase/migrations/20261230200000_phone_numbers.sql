-- Adding people by phone number. Someone who has your number can find you and ask to add you. Nobody is added before you say yes.
--
-- A number is kept only after its owner typed the code that came to it (supabase/functions/phone), and never as it is: only a fingerprint
-- of it, made with a key that stays in the vault, and its last three digits, so its owner knows which one it is.
-- The numbers that somebody looks for are compared, and not kept.
--
-- It opens in two steps: first for the admins, who try it with a real phone (_phone_open), and then for everybody.
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. What is kept
-- ---------------------------------------------------------------------------
create table if not exists public.phones (
  auth_id    uuid primary key references auth.users(id) on delete cascade,
  phone_hash text not null unique,
  tail       text not null,
  findable   boolean not null default true,
  at         timestamptz not null default now()
);

-- A code that was sent and not typed yet. session: what Google wants to see together with the code.
create table if not exists public.phone_codes (
  auth_id uuid primary key references auth.users(id) on delete cascade,
  session text not null,
  tries   integer not null default 0,
  at      timestamptz not null default now()
);

-- Every message that was sent, for the limits. It stays for two days, also when the account is deleted.
create table if not exists public.phone_sends (
  id         bigint generated always as identity primary key,
  auth_id    uuid not null,
  phone_hash text not null,
  at         timestamptz not null default now()
);
create index if not exists phone_sends_at on public.phone_sends (at);

create table if not exists public.friend_requests (
  id        bigint generated always as identity primary key,
  from_code text not null,
  to_code   text not null,
  state     text not null default 'wait' check (state in ('wait', 'no')),
  at        timestamptz not null default now(),
  told_at   timestamptz,
  unique (from_code, to_code)
);
create index if not exists friend_requests_to on public.friend_requests (to_code) where state = 'wait';

-- Nobody reads these tables: the functions below answer.
alter table public.phones enable row level security;
alter table public.phone_codes enable row level security;
alter table public.phone_sends enable row level security;
alter table public.friend_requests enable row level security;
revoke all on public.phones, public.phone_codes, public.phone_sends, public.friend_requests from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. The fingerprint of a number
-- ---------------------------------------------------------------------------
do $do$
begin
  if not exists (select 1 from vault.secrets where name = 'phone_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'phone_key', 'Our chat: the fingerprints of phone numbers are made with this');
  end if;
end $do$;

-- Nothing for what is not a whole number (+971501234567), and nothing without the key
create or replace function public._phone_hash(p_phone text)
returns text
language sql stable security definer set search_path to 'public'
as $function$
  select encode(extensions.hmac(p_phone, (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'phone_key' limit 1), 'sha256'), 'hex')
   where p_phone ~ '^\+[1-9][0-9]{7,14}$'
$function$;

create or replace function public._phone_open(p_uid uuid)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select exists (select 1 from public.accounts a join public.admins m on m."user" = a."user" where a.auth_id = p_uid)
$function$;

-- ---------------------------------------------------------------------------
-- 3. My own number: for the server function "phone", which sends the code and checks it
-- ---------------------------------------------------------------------------
-- The first ten messages of a day are free, so no more than ten are sent in any 24 hours. Three to one person, and three to one number:
-- nobody can use this to bother somebody else's phone. An admin may use all ten, to try it out.
create or replace function public.phone_may_send(p_uid uuid, p_phone text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_hash text := public._phone_hash(p_phone); v_id bigint; v_me public.accounts; v_max int := 3;
begin
  select * into v_me from public.accounts a where a.auth_id = p_uid;
  if not found or public.is_banned(v_me."user") or not public._phone_open(p_uid) then return jsonb_build_object('why', 'closed'); end if;
  if v_hash is null then return jsonb_build_object('why', 'bad_phone'); end if;
  if exists (select 1 from public.admins m where m."user" = v_me."user") then v_max := 10; end if;
  perform pg_advisory_xact_lock(hashtext('phone_sends'));
  if exists (select 1 from public.phone_sends s where s.auth_id = p_uid and s.at > now() - interval '45 seconds') then
    return jsonb_build_object('why', 'soon');
  end if;
  if (select count(*) from public.phone_sends s where s.auth_id = p_uid and s.at > now() - interval '1 day') >= v_max
     or (select count(*) from public.phone_sends s where s.phone_hash = v_hash and s.at > now() - interval '1 day') >= v_max then
    return jsonb_build_object('why', 'day');
  end if;
  if (select count(*) from public.phone_sends s where s.at > now() - interval '1 day') >= 10 then return jsonb_build_object('why', 'full'); end if;
  insert into public.phone_sends (auth_id, phone_hash) values (p_uid, v_hash) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $function$;

-- p_session: it went out. Without it, it did not, and it does not count.
create or replace function public.phone_sent(p_uid uuid, p_id bigint, p_session text)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if p_session is null then
    delete from public.phone_sends s where s.id = p_id and s.auth_id = p_uid;
    return;
  end if;
  insert into public.phone_codes (auth_id, session) values (p_uid, p_session)
  on conflict (auth_id) do update set session = excluded.session, tries = 0, at = now();
end $function$;

-- One more try at the code: five in ten minutes. Nothing when there are none left.
create or replace function public.phone_try(p_uid uuid)
returns text
language sql security definer set search_path to 'public'
as $function$
  update public.phone_codes c set tries = c.tries + 1
   where c.auth_id = p_uid and c.tries < 5 and c.at > now() - interval '10 minutes'
  returning c.session
$function$;

-- The code was right. A number belongs to whoever has it now, so it leaves the account that had it before.
create or replace function public.phone_keep(p_uid uuid, p_phone text)
returns text
language plpgsql security definer set search_path to 'public'
as $function$
declare v_hash text := public._phone_hash(p_phone);
begin
  if v_hash is null or not exists (select 1 from public.accounts a where a.auth_id = p_uid) then raise exception 'not_allowed'; end if;
  delete from public.phones x where x.phone_hash = v_hash and x.auth_id <> p_uid;
  insert into public.phones (auth_id, phone_hash, tail) values (p_uid, v_hash, right(p_phone, 3))
  on conflict (auth_id) do update set phone_hash = excluded.phone_hash, tail = excluded.tail, at = now();
  delete from public.phone_codes c where c.auth_id = p_uid;
  return right(p_phone, 3);
end $function$;

-- ---------------------------------------------------------------------------
-- 4. My own number: for the app
-- ---------------------------------------------------------------------------
-- What the app asks when it opens: whether this is open to me, my number, and who is waiting for my answer
create or replace function public.friend_door()
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_uid uuid := public.tfa_uid(); v_code text := public.my_code(); p public.phones;
begin
  if v_code is null then return jsonb_build_object('open', false, 'asks', '[]'::jsonb); end if;
  -- somebody I added in another way meanwhile: nothing to answer any more
  delete from public.friend_requests r using public.accounts me
   where me.code = v_code and r.to_code = v_code and public._has(me.friends, r.from_code);
  select * into p from public.phones x where x.auth_id = v_uid;
  return jsonb_build_object('open', public._phone_open(v_uid), 'tail', p.tail, 'findable', p.findable, 'asks', coalesce((
    select jsonb_agg(public._nearby_card(r.from_code) || jsonb_build_object('id', r.id, 'at', r.at) order by r.at desc)
      from (select q.* from public.friend_requests q join public.accounts a on a.code = q.from_code
             where q.to_code = v_code and q.state = 'wait' and not public.is_blocked_pair(q.from_code, v_code) and not public.is_banned(a."user")
             order by q.at desc limit 50) r), '[]'::jsonb));
end $function$;

create or replace function public.phone_findable(p_on boolean)
returns boolean
language sql security definer set search_path to 'public'
as $function$
  update public.phones x set findable = coalesce(p_on, false) where x.auth_id = public.tfa_uid() returning x.findable
$function$;

create or replace function public.phone_forget()
returns void
language sql security definer set search_path to 'public'
as $function$
  delete from public.phones x where x.auth_id = public.tfa_uid()
$function$;

-- ---------------------------------------------------------------------------
-- 5. Finding somebody, and asking
-- ---------------------------------------------------------------------------
-- Which of these numbers are here: me, friend, here, or asked (I have asked them. It does not say whether they said no).
-- Only those whose owner wants to be found, and nothing about who it is: the app shows the name that is in the phone of the person who
-- looks. 400 numbers a day at most, so that nobody can go through all the numbers there are.
create or replace function public.phone_here(p_phones text[])
returns table (i integer, state text, code text)
language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare v_uid uuid := public.tfa_uid(); v_me public.accounts; v_n int := coalesce(cardinality(p_phones), 0);
begin
  select * into v_me from public.accounts a where a.auth_id = v_uid;
  if not found or public.is_banned(v_me."user") or not public._phone_open(v_uid) then raise exception 'not_allowed'; end if;
  if v_n = 0 then return; end if;
  if v_n > 200 or v_n + (select count(*) from public.lookup_log l where l.auth_id = v_uid and l.kind = 'phone' and l.at > now() - interval '1 day') > 400 then
    raise exception 'too_many';
  end if;
  insert into public.lookup_log (auth_id, kind, ok) select v_uid, 'phone', true from generate_series(1, v_n);
  return query
    select u.ord::int, case when a.code = v_me.code then 'me' when public._has(v_me.friends, a.code) then 'friend'
             when exists (select 1 from public.friend_requests r where r.from_code = v_me.code and r.to_code = a.code) then 'asked' else 'here' end,
           case when public._has(v_me.friends, a.code) then a.code end
      from unnest(p_phones) with ordinality u(p, ord)
      join public.phones x on x.phone_hash = public._phone_hash(u.p)
      join public.accounts a on a.auth_id = x.auth_id
     where a.code = v_me.code or x.findable and not public.is_blocked_pair(a.code, v_me.code) and not public.is_banned(a."user");
end $function$;

create or replace function public._befriend(a text, b text)
returns void
language sql security definer set search_path to 'public'
as $function$
  update public.accounts x set friends = public._fr_add(x.friends, b) where x.code = a;
  update public.accounts x set friends = public._fr_add(x.friends, a) where x.code = b;
  delete from public.friend_requests r where (r.from_code = a and r.to_code = b) or (r.from_code = b and r.to_code = a);
$function$;

-- none: not here, or does not want to be found. It does not say which.
-- sent: also when this person has said no before. They are not asked again for a month, and whoever asks is not told.
create or replace function public.friend_ask(p_phone text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_uid uuid := public.tfa_uid(); v_me public.accounts; t public.accounts;
begin
  select * into v_me from public.accounts a where a.auth_id = v_uid;
  if not found or public.is_banned(v_me."user") or not public._phone_open(v_uid) then raise exception 'not_allowed'; end if;
  if (select count(*) filter (where l.kind = 'phone') >= 400 or count(*) filter (where l.kind = 'fask') >= 20
        from public.lookup_log l where l.auth_id = v_uid and l.at > now() - interval '1 day') then
    raise exception 'too_many';
  end if;
  insert into public.lookup_log (auth_id, kind, ok) values (v_uid, 'phone', true);
  select a.* into t from public.phones x join public.accounts a on a.auth_id = x.auth_id where x.phone_hash = public._phone_hash(p_phone)
     and (a.code = v_me.code or x.findable and not public.is_blocked_pair(a.code, v_me.code) and not public.is_banned(a."user"));
  if not found then return jsonb_build_object('state', 'none'); end if;
  if t.code = v_me.code then return jsonb_build_object('state', 'me'); end if;
  if public._has(v_me.friends, t.code) then return jsonb_build_object('state', 'friend', 'code', t.code); end if;
  -- they have asked me before, so both want it. Also when I said no then
  if exists (select 1 from public.friend_requests r where r.from_code = t.code and r.to_code = v_me.code) then
    perform public._befriend(v_me.code, t.code);
    return jsonb_build_object('state', 'done', 'person', public._nearby_card(t.code));
  end if;
  insert into public.lookup_log (auth_id, kind, ok) values (v_uid, 'fask', true);
  insert into public.friend_requests as r (from_code, to_code) values (v_me.code, t.code)
  on conflict (from_code, to_code) do update set state = 'wait', at = now(), told_at = null
    where r.state = 'no' and r.at < now() - interval '30 days';
  return jsonb_build_object('state', 'sent');
end $function$;

create or replace function public.friend_answer(p_id bigint, p_yes boolean)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_code text := public.my_code(); r public.friend_requests;
begin
  if v_code is null then raise exception 'not_signed_in'; end if;
  select * into r from public.friend_requests q where q.id = p_id and q.to_code = v_code and q.state = 'wait' for update;
  if not found then return jsonb_build_object('state', 'gone'); end if;
  if not coalesce(p_yes, false) then
    update public.friend_requests q set state = 'no', at = now() where q.id = r.id;
    return jsonb_build_object('state', 'no');
  end if;
  if not exists (select 1 from public.accounts a where a.code = r.from_code) or public.is_blocked_pair(r.from_code, v_code) then
    return jsonb_build_object('state', 'gone');
  end if;
  perform public._befriend(v_code, r.from_code);
  return jsonb_build_object('state', 'done', 'person', public._nearby_card(r.from_code));
end $function$;

-- ---------------------------------------------------------------------------
-- 6. A request reaches a phone while the app is closed (supabase/functions/notify), and an app that is open, on the account's own
--    channel (startGlobalUnreadSub in js/app.js)
-- ---------------------------------------------------------------------------
create or replace function public.friend_requests_push()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin     -- whatever fails here, the request itself is there, and the app shows it when it opens
  begin
    perform net.http_post(
      url := 'https://ssernjzfqktyeatnwvwa.supabase.co/functions/v1/notify',
      body := jsonb_build_object('fask', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 10000);
  exception when others then null;
  end;
  begin
    perform realtime.send('{}'::jsonb, 'fask', 'global_unread_' || a."user", true) from public.accounts a where a.code = new.to_code;
  exception when others then null;
  end;
  return null;
end $function$;
drop trigger if exists friend_requests_push on public.friend_requests;
create trigger friend_requests_push after insert or update of state on public.friend_requests
  for each row when (new.state = 'wait') execute function public.friend_requests_push();

-- Once for each request
create or replace function public.push_ask_targets(p_id bigint, p_key text)
returns table (endpoint text, sub jsonb, sender text)
language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare r public.friend_requests;
begin
  update public.friend_requests x set told_at = now()
   where x.id = p_id and x.state = 'wait' and x.told_at is null and x.at > now() - interval '10 minutes' returning x.* into r;
  if not found then return; end if;
  return query
    select d.endpoint, d.sub, public._push_name(t."user", a, '')
      from public.accounts t
      join public.push_devices d on d.auth_id = t.auth_id
      join public.accounts a on a.code = r.from_code
     where t.code = r.to_code and public._push_ready(d, p_key);
end $function$;

-- ---------------------------------------------------------------------------
-- 7. What is no longer needed goes: a request after 90 days, a code after a day, what the limits are counted from after two
-- ---------------------------------------------------------------------------
select cron.schedule('ourchat-phones', '41 3 * * *', $cron$
  delete from public.friend_requests where at < now() - interval '90 days';
  delete from public.phone_codes where at < now() - interval '1 day';
  delete from public.phone_sends where at < now() - interval '2 days';
  delete from public.lookup_log where at < now() - interval '2 days';
$cron$);

-- An account that is deleted takes its number and its requests with it. (The rest of this function is as it was.)
create or replace function public.delete_account_data(p_uid uuid)
returns text
language plpgsql security definer set search_path to 'public'
as $function$
declare v_user text; v_code text; v_like text;
begin
  select a."user"::text, a.code::text into v_user, v_code from public.accounts a where a.auth_id = p_uid;
  if v_user is null then return null; end if;
  v_like := public._like_esc(v_code);

  delete from public.messages where chat_id in (select 'group_' || s from public._solo_groups(v_user) s);
  delete from public.join_requests where group_id in (select s from public._solo_groups(v_user) s);
  delete from public.group_guests where group_id in (select s::text from public._solo_groups(v_user) s);
  delete from public.groups where id in (select s from public._solo_groups(v_user) s);

  update public.groups g
     set owner = coalesce(public._grp_heir(g, v_user), (select x from jsonb_array_elements_text(to_jsonb(public._fr_del(g.members, v_user))) x limit 1))
   where g.owner::text = v_user;
  update public.groups g set members = public._fr_del(g.members, v_user)
   where public._has(g.members, v_user);
  update public.groups g set muted = g.muted - v_user where g.muted ? v_user;
  delete from public.call_peers where who = v_user;
  delete from public.join_requests where from_user = v_user or auth_id = p_uid;
  delete from public.group_guests where auth_id = p_uid;

  update public.accounts a set friends = public._fr_del(a.friends, v_code)
   where public._has(a.friends, v_code);
  delete from public.nicknames where owner_user = v_user or friend_code = v_code;
  delete from public.friend_requests where from_code = v_code or to_code = v_code;
  delete from public.phones where auth_id = p_uid;
  delete from public.phone_codes where auth_id = p_uid;

  delete from public.stories where owner_code = v_code;
  delete from public.story_views where viewer_code = v_code;

  delete from public.game_wins where winner_code = v_code;
  update public.game_wins set opponent_code = null where opponent_code = v_code;
  delete from public.game_stats_settings where owner_code = v_code;

  delete from public.bb_best where owner_code = v_code;
  delete from public.bb_challenge_scores where player_code = v_code;
  delete from public.nearby_waits where code = v_code or target = v_code;
  delete from public.chat_timers
   where chat_id = 'saved_' || v_user
      or chat_id like v_like || '\_%'
      or chat_id like '%\_' || v_like
      or chat_id in (select 'group_' || s from public._solo_groups(v_user) s);

  delete from public.messages
   where from_user = v_user
      or chat_id = 'saved_' || v_user
      or chat_id like v_like || '\_%'
      or chat_id like '%\_' || v_like;

  delete from public.notify_log where auth_id = p_uid;
  delete from public.reset_codes where username = v_user;
  delete from public.user_wallet_ledger where u = v_user;
  delete from public.user_wallet where u = v_user;
  delete from public.account_private where "user" = v_user;
  delete from public.accounts where "user" = v_user;
  return v_user;
end $function$;

-- ---------------------------------------------------------------------------
-- 8. Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public._phone_hash(text), public._phone_open(uuid), public._befriend(text, text), public.friend_requests_push(),
  public.phone_may_send(uuid, text), public.phone_sent(uuid, bigint, text), public.phone_try(uuid), public.phone_keep(uuid, text),
  public.push_ask_targets(bigint, text), public.delete_account_data(uuid),
  public.friend_door(), public.phone_findable(boolean), public.phone_forget(), public.phone_here(text[]), public.friend_ask(text),
  public.friend_answer(bigint, boolean) from public, anon, authenticated;
grant execute on function public.phone_may_send(uuid, text), public.phone_sent(uuid, bigint, text), public.phone_try(uuid),
  public.phone_keep(uuid, text), public.push_ask_targets(bigint, text), public.delete_account_data(uuid) to service_role;
grant execute on function public.friend_door(), public.phone_findable(boolean), public.phone_forget(), public.phone_here(text[]),
  public.friend_ask(text), public.friend_answer(bigint, boolean) to authenticated;
