-- Nobody is added any more without saying yes: adding by a code, an e-mail, the square (QR) or a link sends a request, as a phone number
-- already does (20261230200000). The person who is asked sees a card with «اقبل» / «لا، شكرًا» / «احظره», and an alert if the app is
-- closed (supabase/functions/notify, «fask»). Asked for by the owner on Dec 31.
--
-- «بجانبي» (nearby_*) does not change: both are there, and the other already says yes on their own phone.
--
-- Phones with the version before this one call add_friend. It now sends the same request, and answers with the person only when the two
-- are friends (already, or because the other had asked first). Otherwise nothing comes back, and those phones say that they did not find
-- anybody: they take the new version the next time the app opens.
-- Needs 20261230200000_phone_numbers.sql and 20261230210000_phone_without_code.sql first. Safe to run again.

-- How the request came: by a phone number, or by a code (also an e-mail, the square, a link: they all end in the code)
alter table public.friend_requests add column if not exists how text not null default 'phone';
do $do$
begin
  if not exists (select 1 from pg_constraint where conname = 'friend_requests_how' and conrelid = 'public.friend_requests'::regclass) then
    alter table public.friend_requests add constraint friend_requests_how check (how in ('phone', 'code'));
  end if;
end $do$;

-- none: there is no such code. me, friend: nothing to ask. done: they had asked me first, so now we are friends.
-- sent: the request is there. Also when they said no before (they are not asked again for a month), or when one of the two blocked the
-- other: whoever asks is not told. person: who it is, as the code shows it anyway.
create or replace function public.friend_ask_code(p_code text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_uid uuid := public.tfa_uid(); v_me public.accounts; t public.accounts; v_fail int; v_ok int;
begin
  select * into v_me from public.accounts a where a.auth_id = v_uid;
  if not found then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me."user") then raise exception 'not_allowed'; end if;
  select count(*) filter (where not l.ok and l.at > now() - interval '1 hour'), count(*) filter (where l.ok)
    into v_fail, v_ok
    from public.lookup_log l
   where l.auth_id = v_uid and l.kind = 'friend' and l.at > now() - interval '1 day';
  if v_fail >= 15 or v_ok >= 40 then raise exception 'too_many'; end if;
  select * into t from public.accounts a where a.code = upper(btrim(coalesce(p_code, '')));
  if not found then
    insert into public.lookup_log (auth_id, kind, ok) values (v_uid, 'friend', false);
    return jsonb_build_object('state', 'none');
  end if;
  if t.code = v_me.code then return jsonb_build_object('state', 'me'); end if;
  if public._has(v_me.friends, t.code) then
    return jsonb_build_object('state', 'friend', 'person', public._nearby_card(t.code));
  end if;
  insert into public.lookup_log (auth_id, kind, ok) values (v_uid, 'friend', true);
  if public.is_blocked_pair(t.code, v_me.code) or public.is_banned(t."user") then
    return jsonb_build_object('state', 'sent', 'person', public._nearby_card(t.code));
  end if;
  if exists (select 1 from public.friend_requests r where r.from_code = t.code and r.to_code = v_me.code) then
    perform public._befriend(v_me.code, t.code);
    return jsonb_build_object('state', 'done', 'person', public._nearby_card(t.code));
  end if;
  insert into public.friend_requests as r (from_code, to_code, how) values (v_me.code, t.code, 'code')
  on conflict (from_code, to_code) do update set state = 'wait', at = now(), told_at = null, how = 'code'
    where r.state = 'no' and r.at < now() - interval '30 days';
  return jsonb_build_object('state', 'sent', 'person', public._nearby_card(t.code));
end $function$;

-- For the phones that have the version before this one: the same request
create or replace function public.add_friend(p_code text)
returns table ("user" text, name text, code text, avatar_url text, frame_style text, last_seen timestamptz)
language plpgsql security definer set search_path to 'public'
as $function$
declare r jsonb := public.friend_ask_code(p_code);
begin
  if r->>'state' in ('friend', 'done') then
    return query select a."user"::text, a.name::text, a.code::text, a.avatar_url::text, a.frame_style::text, a.last_seen
                   from public.accounts a where a.code = r->'person'->>'code';
    return;
  end if;
  -- sent: nothing comes back. (Not an error: that would take the request back with it.)
end $function$;

-- As before (20261230210000), and each request says how it came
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
  return jsonb_build_object('open', public._phone_open(v_uid), 'nocode', public._phone_nocode(), 'tail', p.tail, 'findable', p.findable,
    'checked', p.checked, 'asks', coalesce((
    select jsonb_agg(public._nearby_card(r.from_code) || jsonb_build_object('id', r.id, 'at', r.at, 'how', r.how) order by r.at desc)
      from (select q.* from public.friend_requests q join public.accounts a on a.code = q.from_code
             where q.to_code = v_code and q.state = 'wait' and not public.is_blocked_pair(q.from_code, v_code) and not public.is_banned(a."user")
             order by q.at desc limit 50) r), '[]'::jsonb));
end $function$;

revoke execute on function public.friend_ask_code(text), public.add_friend(text), public.friend_door() from public, anon, authenticated;
grant execute on function public.friend_ask_code(text), public.add_friend(text), public.friend_door() to authenticated;
