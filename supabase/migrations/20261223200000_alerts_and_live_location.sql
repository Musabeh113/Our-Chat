-- Alerts that reach a phone while the app is closed, and the live location's own channel.
--
-- Before this, every alert failed: the function "notify" had no key to sign with. Now the server makes
-- its own key once and keeps it in the vault; nobody has to copy a secret anywhere.
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. A live location travels on llv_<chat>. Only the people of that chat may listen or send,
--    the same rule as msgs_<chat>. (The rest of this function is as it was.)
-- ---------------------------------------------------------------------------
create or replace function public.rt_topic_allowed(p_topic text, p_write boolean)
returns boolean
language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  v_user text;
  v_code text;
  v_gid  text;
  v_exp  timestamptz;
begin
  if public.tfa_uid() is null or p_topic is null then return false; end if;
  v_user := public.my_user();
  v_code := public.my_code();

  if p_topic in ('acc_all_seen', 'grps_all') then return true; end if;
  if p_topic = 'global_online_room' then return false; end if;

  if starts_with(p_topic, 'acc_') then
    return v_user is not null and p_topic = 'acc_' || v_user;
  end if;
  if starts_with(p_topic, 'global_unread_') then
    return v_user is not null and p_topic = 'global_unread_' || v_user;
  end if;
  if starts_with(p_topic, 'msgs_') then
    return coalesce(public.chat_allowed(substr(p_topic, 6), v_user, v_code), false);
  end if;
  if starts_with(p_topic, 'llv_') then
    return coalesce(public.chat_allowed(substr(p_topic, 5), v_user, v_code), false);
  end if;
  if starts_with(p_topic, 'inbox_call_') then
    if v_code is null then return false; end if;
    if substr(p_topic, 12) = v_code then return true; end if;
    return p_write and public.can_ring(substr(p_topic, 12));
  end if;
  if starts_with(p_topic, 'inbox_play_') then
    if v_code is null then return false; end if;
    if substr(p_topic, 12) = v_code then return true; end if;
    return p_write and public.can_play_with(substr(p_topic, 12));
  end if;
  if starts_with(p_topic, 'room_av_') then
    select g.id::text into v_gid from public.groups g where g.code::text = substr(p_topic, 9) limit 1;
    return v_gid is not null and public.group_member_name(v_gid) is not null;
  end if;
  if starts_with(p_topic, 'temp_room_') then
    select g.id::text, g.expires_at into v_gid, v_exp from public.groups g
     where g.code::text = substr(p_topic, 11) limit 1;
    return v_gid is not null and (v_exp is null or v_exp > now());
  end if;
  if starts_with(p_topic, 'guest_grp_watch_') then
    return public.group_member_name(substr(p_topic, 17)) is not null;
  end if;
  if starts_with(p_topic, 'game_') then return true; end if;
  return false;
end $function$;
revoke execute on function public.rt_topic_allowed(text, boolean) from public, anon;
grant execute on function public.rt_topic_allowed(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. The server's key for alerts: one pair, made by "notify" the first time it runs.
--    Only the server functions can read it. The app needs the public half, which is no secret.
-- ---------------------------------------------------------------------------
create or replace function public.push_key()
returns jsonb
language sql stable security definer set search_path to 'public'
as $function$
  select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'push_keys' limit 1
$function$;

create or replace function public.push_key_keep(p_public text, p_private text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('push_keys'));   -- two copies of the function may start at once
  v := public.push_key();
  if v is not null then return v; end if;
  if coalesce(length(p_public), 0) <> 87 or coalesce(length(p_private), 0) <> 43 then raise exception 'bad_key'; end if;
  perform vault.create_secret(jsonb_build_object('public', p_public, 'private', p_private)::text, 'push_keys',
                              'Signs the alerts sent to phones. Made by the function "notify".');
  return public.push_key();
end $function$;
revoke execute on function public.push_key(), public.push_key_keep(text, text) from public, anon, authenticated;
grant execute on function public.push_key(), public.push_key_keep(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. The devices that asked for alerts, one row for each signed-in device. (accounts.push_sub held only the last one.)
-- ---------------------------------------------------------------------------
create table if not exists public.push_devices (
  endpoint   text primary key,
  auth_id    uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  sub        jsonb not null,
  key_id     text not null,                       -- which server key it was made with
  mutes      jsonb not null default '{}'::jsonb,  -- the chats this device muted: {chat: 0 for ever, or the time it ends in ms}
  at         timestamptz not null default now()
);
create index if not exists push_devices_auth on public.push_devices (auth_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;

-- This device wants alerts. Gives back the server's public key, so a phone that holds an old one can put it right by itself.
create or replace function public.push_on(p_sub jsonb, p_key text, p_mutes jsonb default '{}'::jsonb)
returns text
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid uuid := public.tfa_uid();
  v_sid uuid := public._jwt_sid();
  v_ep  text := p_sub ->> 'endpoint';
  v_p   text := p_sub -> 'keys' ->> 'p256dh';
  v_a   text := p_sub -> 'keys' ->> 'auth';
begin
  if v_uid is null or v_sid is null or public.my_code() is null then raise exception 'not_allowed'; end if;
  -- only the browsers' own alert services: "notify" sends to this address, so it must not lead anywhere else
  if v_ep is null or length(v_ep) > 1000
     or v_ep !~ '^https://([a-z0-9-]+\.)+(googleapis\.com|google\.com|mozilla\.com|apple\.com|windows\.com)/'
     or coalesce(v_p, '') !~ '^[A-Za-z0-9_=-]{80,100}$' or coalesce(v_a, '') !~ '^[A-Za-z0-9_=-]{16,40}$'
     or coalesce(p_key, '') !~ '^[A-Za-z0-9_-]{87}$' then
    raise exception 'bad_sub';
  end if;
  if p_mutes is null or jsonb_typeof(p_mutes) <> 'object' or length(p_mutes::text) > 20000 then p_mutes := '{}'::jsonb; end if;

  insert into public.push_devices as d (endpoint, auth_id, session_id, sub, key_id, mutes)
  values (v_ep, v_uid, v_sid, jsonb_build_object('endpoint', v_ep, 'keys', jsonb_build_object('p256dh', v_p, 'auth', v_a)),
          left(p_key, 16), p_mutes)
  on conflict (endpoint) do update
     set auth_id = excluded.auth_id, session_id = excluded.session_id, sub = excluded.sub,
         key_id = excluded.key_id, mutes = excluded.mutes, at = now();
  delete from public.push_devices where auth_id = v_uid and session_id = v_sid and endpoint <> v_ep;
  delete from public.push_devices where auth_id = v_uid and endpoint not in
    (select endpoint from public.push_devices where auth_id = v_uid order by at desc limit 8);
  return coalesce(public.push_key() ->> 'public', '');
end $function$;

-- Signing out, or alerts turned off here.
create or replace function public.push_off()
returns void
language sql security definer set search_path to 'public'
as $function$
  delete from public.push_devices where auth_id = auth.uid() and session_id = public._jwt_sid()
$function$;
revoke execute on function public.push_on(jsonb, text, jsonb), public.push_off() from public, anon;
grant execute on function public.push_on(jsonb, text, jsonb), public.push_off() to authenticated;

-- A device gets an alert only while it is still signed in (and has passed the second step, where there is one),
-- and only if it was set up with today's key.
create or replace function public._push_ready(d public.push_devices, p_key text)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select d.key_id = left(p_key, 16)
     and exists (select 1 from auth.sessions s
                  where s.id = d.session_id and s.user_id = d.auth_id and (s.not_after is null or s.not_after > now()))
     and (not exists (select 1 from public.account_tfa t where t.auth_id = d.auth_id)
          or exists (select 1 from public.tfa_sessions t where t.auth_id = d.auth_id and t.session_id = d.session_id))
$function$;

-- ---------------------------------------------------------------------------
-- 4. A new message: a trigger wakes "notify" with the number of the message only, and "notify" asks here who to tell.
--    The words of the message never leave the table.
-- ---------------------------------------------------------------------------
create table if not exists public.push_log (
  mid       bigint primary key,
  chat_id   text not null,
  from_user text,
  at        timestamptz not null default now(),
  sent_at   timestamptz
);
create index if not exists push_log_at on public.push_log (at);
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;

create or replace function public.messages_push()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if coalesce(new.msg_type, 'text') not in ('text', 'story_reply', 'image', 'video', 'voice', 'file', 'location', 'checklist', 'poll')
     or new.chat_id like 'saved\_%'
     or not exists (select 1 from public.push_devices) then
    return null;
  end if;
  -- several messages in one breath are one alert
  if exists (select 1 from public.push_log l
              where l.at > now() - interval '3 seconds' and l.chat_id = new.chat_id and l.from_user = new.from_user) then
    return null;
  end if;
  insert into public.push_log (mid, chat_id, from_user) values (new.id, new.chat_id, new.from_user) on conflict (mid) do nothing;
  perform net.http_post(
    url := 'https://ssernjzfqktyeatnwvwa.supabase.co/functions/v1/notify',
    body := jsonb_build_object('mid', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000);
  return null;
exception when others then
  return null;   -- an alert must never stop a message
end $function$;
revoke execute on function public.messages_push() from public, anon, authenticated;

-- Who to tell about message p_mid. It answers once for each message, and only for one the trigger wrote down,
-- so calling "notify" from outside with a made-up number does nothing.
create or replace function public.push_targets(p_mid bigint, p_key text)
returns table (endpoint text, sub jsonb, chat text, sender text, group_name text)
language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  m   public.messages;
  a   public.accounts;
  v_g public.groups;
  v_b text;
begin
  update public.push_log l set sent_at = now()
   where l.mid = p_mid and l.sent_at is null and l.at > now() - interval '10 minutes';
  if not found then return; end if;
  delete from public.push_log l where l.at < now() - interval '1 day';

  select * into m from public.messages x where x.id = p_mid;
  if not found then return; end if;
  select * into a from public.accounts x where x."user" = m.from_user;

  if m.chat_id like 'group\_%' then
    select * into v_g from public.groups x where x.id::text = substring(m.chat_id from 7);
    if not found then return; end if;
    return query
      select d.endpoint, d.sub, m.chat_id::text, public._push_name(t."user"::text, a, m.from_user::text), v_g.name::text
        from public.accounts t join public.push_devices d on d.auth_id = t.auth_id
       where (public._has(v_g.members, t."user"::text) or v_g.owner = t."user")
         and t."user" is distinct from m.from_user
         and public._push_ready(d, p_key) and not public._push_muted(d.mutes, m.chat_id::text);
  else
    if a.code is null then return; end if;
    v_b := case when split_part(m.chat_id, '_', 1) = a.code then split_part(m.chat_id, '_', 2) else split_part(m.chat_id, '_', 1) end;
    if v_b = a.code or public.is_blocked_pair(a.code::text, v_b) then return; end if;
    return query
      select d.endpoint, d.sub, m.chat_id::text, public._push_name(t."user"::text, a, m.from_user::text), null::text
        from public.accounts t join public.push_devices d on d.auth_id = t.auth_id
       where t.code = v_b
         and public._push_ready(d, p_key) and not public._push_muted(d.mutes, m.chat_id::text);
  end if;
end $function$;

-- The name as this person knows them: the nickname they gave, or the name on the account.
create or replace function public._push_name(p_for text, a public.accounts, p_else text)
returns text
language sql stable security definer set search_path to 'public'
as $function$
  select left(coalesce(
    (select nullif(btrim(n.nickname), '') from public.nicknames n where n.owner_user = p_for and n.friend_code = a.code limit 1),
    nullif(btrim(a.name), ''), a."user", p_else, ''), 60)
$function$;

create or replace function public._push_muted(p_mutes jsonb, p_chat text)
returns boolean
language sql stable set search_path to 'public'
as $function$
  select case when jsonb_typeof(p_mutes -> p_chat) = 'number'
              then (p_mutes ->> p_chat)::numeric = 0 or (p_mutes ->> p_chat)::numeric > extract(epoch from now()) * 1000
              else false end
$function$;

-- ---------------------------------------------------------------------------
-- 5. A call or an invitation: "notify" first asks can_notify in the caller's own name, for everyone at once,
--    then takes the devices of those who may be told.
-- ---------------------------------------------------------------------------
create or replace function public.can_notify_all(p_codes text[])
returns table (code text, sender text, sender_code text)
language sql stable security definer set search_path to 'public'
as $function$
  select c.code, r.sender, r.sender_code
    from (select distinct x as code from unnest(p_codes[1:60]) x) c
    cross join lateral public.can_notify(c.code) r
   where r.ok
$function$;
revoke execute on function public.can_notify_all(text[]) from public, anon;
grant execute on function public.can_notify_all(text[]) to authenticated;

create or replace function public.push_people(p_codes text[], p_sender text, p_sender_code text, p_key text)
returns table (endpoint text, sub jsonb, sender text)
language sql stable security definer set search_path to 'public'
as $function$
  select d.endpoint, d.sub, public._push_name(t."user"::text, a, p_sender)
    from public.accounts t
    join public.push_devices d on d.auth_id = t.auth_id
    left join public.accounts a on a.code = p_sender_code
   where t.code = any (p_codes) and public._push_ready(d, p_key)
$function$;

create or replace function public.push_gone(p_endpoints text[])
returns void
language sql security definer set search_path to 'public'
as $function$
  delete from public.push_devices where endpoint = any (p_endpoints)
$function$;

revoke execute on function public._push_ready(public.push_devices, text), public._push_name(text, public.accounts, text),
  public._push_muted(jsonb, text), public.push_targets(bigint, text), public.push_people(text[], text, text, text),
  public.push_gone(text[]) from public, anon, authenticated;
grant execute on function public.push_targets(bigint, text), public.push_people(text[], text, text, text),
  public.push_gone(text[]) to service_role;

-- Last, so nothing above is missing when the first message comes.
drop trigger if exists messages_push on public.messages;
create trigger messages_push after insert on public.messages for each row execute function public.messages_push();
