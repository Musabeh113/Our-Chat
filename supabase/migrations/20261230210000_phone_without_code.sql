-- For now a number is kept without the code that comes in a message: the numbers are open only to the admins (_phone_open), who are
-- known people trying it out. Asked for by the owner on Dec 30.
--
-- Without the code anybody could say that a number is theirs. So, while it lasts:
--   - a number that is kept without its code is marked (checked = false), and the app says so;
--   - it never takes a number that another account has, with or without its code;
--   - a number confirmed later with its code (phone_keep) takes it from an account that only typed it;
--   - five changes a day.
-- To go back to the code: _phone_nocode returns false, and phone_claim refuses. Nothing else changes.
-- Needs 20261230200000_phone_numbers.sql first. Safe to run again.

alter table public.phones add column if not exists checked boolean not null default true;

create or replace function public._phone_nocode()
returns boolean
language sql immutable security definer set search_path to 'public'
as $function$ select true $function$;

-- With the code: as before, and now it says that it was checked
create or replace function public.phone_keep(p_uid uuid, p_phone text)
returns text
language plpgsql security definer set search_path to 'public'
as $function$
declare v_hash text := public._phone_hash(p_phone);
begin
  if v_hash is null or not exists (select 1 from public.accounts a where a.auth_id = p_uid) then raise exception 'not_allowed'; end if;
  delete from public.phones x where x.phone_hash = v_hash and x.auth_id <> p_uid;
  insert into public.phones (auth_id, phone_hash, tail, checked) values (p_uid, v_hash, right(p_phone, 3), true)
  on conflict (auth_id) do update set phone_hash = excluded.phone_hash, tail = excluded.tail, checked = true, at = now();
  delete from public.phone_codes c where c.auth_id = p_uid;
  return right(p_phone, 3);
end $function$;

-- Without the code: tail, or why not (closed, bad_phone, taken, day)
create or replace function public.phone_claim(p_phone text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_uid uuid := public.tfa_uid(); v_me public.accounts; v_hash text := public._phone_hash(p_phone);
begin
  select * into v_me from public.accounts a where a.auth_id = v_uid;
  if not found or public.is_banned(v_me."user") or not public._phone_open(v_uid) or not public._phone_nocode() then
    return jsonb_build_object('why', 'closed');
  end if;
  if v_hash is null then return jsonb_build_object('why', 'bad_phone'); end if;
  if exists (select 1 from public.phones x where x.auth_id = v_uid and x.phone_hash = v_hash) then
    return jsonb_build_object('tail', right(p_phone, 3));
  end if;
  if exists (select 1 from public.phones x where x.phone_hash = v_hash and x.auth_id <> v_uid) then
    return jsonb_build_object('why', 'taken');
  end if;
  if (select count(*) from public.lookup_log l where l.auth_id = v_uid and l.kind = 'pclaim' and l.at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('why', 'day');
  end if;
  insert into public.lookup_log (auth_id, kind, ok) values (v_uid, 'pclaim', true);
  insert into public.phones (auth_id, phone_hash, tail, checked) values (v_uid, v_hash, right(p_phone, 3), false)
  on conflict (auth_id) do update set phone_hash = excluded.phone_hash, tail = excluded.tail, checked = false, findable = true, at = now();
  return jsonb_build_object('tail', right(p_phone, 3));
exception when unique_violation then
  return jsonb_build_object('why', 'taken');     -- somebody else kept it at the same moment
end $function$;

-- As before, and two more: nocode (a number is kept without its code now), checked (mine came with its code)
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
    select jsonb_agg(public._nearby_card(r.from_code) || jsonb_build_object('id', r.id, 'at', r.at) order by r.at desc)
      from (select q.* from public.friend_requests q join public.accounts a on a.code = q.from_code
             where q.to_code = v_code and q.state = 'wait' and not public.is_blocked_pair(q.from_code, v_code) and not public.is_banned(a."user")
             order by q.at desc limit 50) r), '[]'::jsonb));
end $function$;

revoke execute on function public._phone_nocode(), public.phone_keep(uuid, text), public.phone_claim(text), public.friend_door()
  from public, anon, authenticated;
grant execute on function public.phone_keep(uuid, text) to service_role;
grant execute on function public.phone_claim(text), public.friend_door() to authenticated;
