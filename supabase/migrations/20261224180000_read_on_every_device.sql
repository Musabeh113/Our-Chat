-- One person, several devices: what was read or answered on one of them is known to the others.
--
-- 1. Until now each device wrote «read up to here» in its own memory only, so a message that was read on the phone was
--    still announced as new on the computer. Now the account keeps one line for each chat: the time of the newest message
--    that was on this person's screen. Every device of theirs reads it (js/reads.js).
--    Nobody else sees these lines, so nobody learns from them when a group was read. The two ticks work as before.
-- 2. A phone whose app is closed kept its alert until the app was opened. Now the server remembers which alerts a device
--    may still show, and takes one away once it was read or answered elsewhere («notify», and «clear» in sw.js).
-- Apply first, then the function «notify», then the new version of the app. Older versions of both go on working with it.
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. What was read
-- ---------------------------------------------------------------------------
create table if not exists public.chat_reads (
  auth_id uuid        not null references auth.users(id) on delete cascade,
  chat_id text        not null,
  read_at timestamptz not null,
  primary key (auth_id, chat_id)
);
create index if not exists chat_reads_chat on public.chat_reads (chat_id);   -- for chat_reads_tidy
alter table public.chat_reads enable row level security;
revoke all on public.chat_reads from anon, authenticated;
grant select on public.chat_reads to authenticated;                          -- writing only through mark_read
drop policy if exists chat_reads_own on public.chat_reads;
create policy chat_reads_own on public.chat_reads for select to authenticated
  using (auth_id = (select public.tfa_uid()));
drop policy if exists tfa_gate on public.chat_reads;
create policy tfa_gate on public.chat_reads as restrictive for all to authenticated
  using ((select public.tfa_ok())) with check ((select public.tfa_ok()));

-- «I read these chats up to these messages»: {chat: the message's created_at, ...}
-- A line only moves forward, so two devices never undo each other, and never past the server's own clock, whatever date a
-- message claims. A chat that is not theirs is left out without a word. The answer says where the lines are now.
create or replace function public.mark_read(p_reads jsonb)
returns table (chat_id text, read_at timestamptz)
language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_uid     uuid  := public.tfa_uid();
  v_user    text  := public.my_user();
  v_code    text  := public.my_code();
  v_friends jsonb := public.my_friends();
begin
  if v_uid is null or v_user is null or v_code is null then raise exception 'not_allowed'; end if;
  if p_reads is null or jsonb_typeof(p_reads) <> 'object' or length(p_reads::text) > 60000 then raise exception 'bad_reads'; end if;
  return query
    insert into public.chat_reads as r (auth_id, chat_id, read_at)
    select v_uid, x.key, least(x.value::timestamptz, now())
      from jsonb_each_text(p_reads) x
     where case
             when x.key like 'group\_%' then public.group_member_name(substring(x.key from 7)) is not null
             when x.key like 'saved\_%' then x.key = 'saved_' || v_user
             else split_part(x.key, '_', 3) = ''
              and (split_part(x.key, '_', 1) = v_code and v_friends ? split_part(x.key, '_', 2)
                or split_part(x.key, '_', 2) = v_code and v_friends ? split_part(x.key, '_', 1))
           end
     order by x.key                                    -- always the same order, so two devices never wait for each other
    on conflict (auth_id, chat_id) do update set read_at = greatest(r.read_at, excluded.read_at)
    returning r.chat_id, r.read_at;
  perform public._alerts_out(v_uid, v_user);
end $function$;
revoke execute on function public.mark_read(jsonb) from public, anon;
grant execute on function public.mark_read(jsonb) to authenticated;

-- Lines about a group or a person that is gone leave with them. (Someone's own lines leave with their sign-in.)
create or replace function public.chat_reads_tidy()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if tg_table_name = 'groups' then
    delete from public.chat_reads where chat_id = 'group_' || old.id;
  elsif old.code is not null then
    delete from public.chat_reads
     where chat_id like public._like_esc(old.code) || '\_%' or chat_id like '%\_' || public._like_esc(old.code);
  end if;
  return null;
end $function$;
revoke execute on function public.chat_reads_tidy() from public, anon, authenticated;
drop trigger if exists chat_reads_tidy on public.groups;
create trigger chat_reads_tidy after delete on public.groups for each row execute function public.chat_reads_tidy();
drop trigger if exists chat_reads_tidy on public.accounts;
create trigger chat_reads_tidy after delete on public.accounts for each row execute function public.chat_reads_tidy();

-- ---------------------------------------------------------------------------
-- 2. The alerts of a device
-- ---------------------------------------------------------------------------
create index if not exists messages_chat_time on public.messages (chat_id, created_at);
alter table public.push_devices
  add column if not exists clears boolean not null default false,        -- its app can take an alert away. Never an iPhone: Apple wants a new alert for every push
  add column if not exists told   jsonb   not null default '{}'::jsonb;  -- the alerts it may still show: {their tag on the device (sw.js: pushTag): when, in ms}

-- What was read or answered, and has to leave the other devices. «notify» gets only the number of the line, and each line works once.
create table if not exists public.push_clear (
  id         uuid primary key default gen_random_uuid(),
  auth_id    uuid not null references auth.users(id) on delete cascade,
  session_id uuid,                                   -- the device where it happened
  tags       text[] not null default '{}',           -- calls that were answered there. What was read is seen from chat_reads
  at         timestamptz not null default now(),
  sent_at    timestamptz
);
create index if not exists push_clear_auth on public.push_clear (auth_id, at);
alter table public.push_clear enable row level security;
revoke all on public.push_clear from anon, authenticated;

-- Is there anything in this chat that this person has not read? (Calls, a cleared chat and the timer never have an alert, see messages_push.)
create or replace function public._chat_waits(p_uid uuid, p_user text, p_chat text)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select exists (
    select 1 from public.messages m
     where m.chat_id = p_chat and m.from_user is distinct from p_user and (m.expires_at is null or m.expires_at > now())
       and coalesce(m.msg_type, 'text') not in ('call', 'clear', 'timer')
       and m.created_at > coalesce((select r.read_at from public.chat_reads r where r.auth_id = p_uid and r.chat_id = p_chat), '-infinity'))
$function$;

create or replace function public._push_clear(p_uid uuid, p_tags text[])
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  delete from public.push_clear where auth_id = p_uid and at < now() - interval '1 hour';
  if (select count(*) from public.push_clear where auth_id = p_uid and at > now() - interval '1 minute') >= 30 then return; end if;
  insert into public.push_clear (auth_id, session_id, tags) values (p_uid, public._jwt_sid(), p_tags) returning id into v_id;
  perform net.http_post(
    url := 'https://ssernjzfqktyeatnwvwa.supabase.co/functions/v1/notify',
    body := jsonb_build_object('clear', v_id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000);
end $function$;

-- After reading: does another device of this person still show an alert for a chat in which nothing waits any more?
create or replace function public._alerts_out(p_uid uuid, p_user text)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if exists (select 1 from public.push_devices d cross join lateral jsonb_object_keys(d.told) t
              where d.auth_id = p_uid and d.session_id is distinct from public._jwt_sid()
                and t like 'chat-%' and not public._chat_waits(p_uid, p_user, substring(t from 6))) then
    perform public._push_clear(p_uid, '{}');
  end if;
exception when others then
  null;   -- an alert must never stop the reading
end $function$;

-- A call or an invitation was answered or declined on this device: its alert leaves the others.
create or replace function public.ring_taken(p_tags text[])
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_uid uuid := public.tfa_uid();
begin
  if v_uid is null or coalesce(cardinality(p_tags), 0) not between 1 and 4
     or exists (select 1 from unnest(p_tags) t where t is null or t !~ '^(call|gcall|ginv|game)-[A-Za-z0-9-]{1,40}$') then return; end if;
  if exists (select 1 from public.push_devices d where d.auth_id = v_uid and d.session_id is distinct from public._jwt_sid() and d.clears) then
    perform public._push_clear(v_uid, p_tags);
  end if;
exception when others then
  null;
end $function$;

-- The app was opened on this device, so it took all its alerts down by itself.
create or replace function public.push_opened(p_clears boolean)
returns void
language sql security definer set search_path to 'public'
as $function$
  update public.push_devices d
     set told = '{}', clears = coalesce(p_clears, false) and d.endpoint !~ '^https://[a-z0-9.-]*apple[.]com/'
   where d.auth_id = public.tfa_uid() and d.session_id = public._jwt_sid()
     and (d.told <> '{}' or d.clears is distinct from (coalesce(p_clears, false) and d.endpoint !~ '^https://[a-z0-9.-]*apple[.]com/'))
$function$;

-- The app is open on this device behind something else, and took these alerts down by itself.
create or replace function public.push_took(p_tags text[])
returns void
language sql security definer set search_path to 'public'
as $function$
  update public.push_devices d set told = d.told - p_tags
   where d.auth_id = public.tfa_uid() and d.session_id = public._jwt_sid() and d.told ?| p_tags
$function$;
revoke execute on function public.ring_taken(text[]), public.push_opened(boolean), public.push_took(text[]) from public, anon;
grant execute on function public.ring_taken(text[]), public.push_opened(boolean), public.push_took(text[]) to authenticated;

-- «notify» asks just before it sends the alert of a message: to whom, of those devices? Not to someone who has read it already. And
-- someone who has the app open in front of them now may be reading it this very moment: they come back as «later», and are asked about
-- once more after a few seconds (p_late). By then the messages of the same breath are in, which have no alert of their own (messages_push).
create or replace function public.push_tell(p_mid bigint, p_endpoints text[], p_late boolean)
returns table (endpoint text, later boolean)
language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare v_chat text;
begin
  select l.chat_id into v_chat from public.push_log l where l.mid = p_mid;
  if v_chat is null then return; end if;
  return query
    with w as (
      select d.endpoint, not p_late and coalesce(a.last_seen > now() - interval '40 seconds', false) as later
        from public.push_devices d join public.accounts a on a.auth_id = d.auth_id
       where d.endpoint = any (p_endpoints) and public._chat_waits(a.auth_id, a."user", v_chat)
    ), t as (
      update public.push_devices x
         set told = x.told || jsonb_build_object('chat-' || v_chat, floor(extract(epoch from now()) * 1000))
        from w where x.endpoint = w.endpoint and x.clears and not w.later
    )
    select w.endpoint, w.later from w;
end $function$;

-- The same note for a call or an invitation. That one always goes out at once.
create or replace function public.push_rang(p_endpoints text[], p_tag text)
returns void
language sql security definer set search_path to 'public'
as $function$
  update public.push_devices x
     set told = x.told || jsonb_build_object(p_tag, floor(extract(epoch from now()) * 1000))
   where x.endpoint = any (p_endpoints) and x.clears
$function$;

-- Which alerts have to leave which devices, for the line p_id of push_clear. It answers once. Of the calls only those that rang before
-- this one was answered: someone may call again right after that. (Two seconds more, because the note of push_rang may come late.)
create or replace function public.push_clear_targets(p_id uuid, p_key text)
returns table (endpoint text, sub jsonb, sender text, tags text[])
language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare c public.push_clear;
begin
  update public.push_clear x set sent_at = now()
   where x.id = p_id and x.sent_at is null and x.at > now() - interval '10 minutes' returning x.* into c;
  if not found then return; end if;
  return query
    with g as (
      select d.endpoint, array_agg(t) as tags
        from public.push_devices d
        join public.accounts a on a.auth_id = d.auth_id
        cross join lateral jsonb_object_keys(d.told) t
       where d.auth_id = c.auth_id and d.session_id is distinct from c.session_id
         and (t = any (c.tags) and (d.told ->> t)::numeric < extract(epoch from c.at) * 1000 + 2000
           or t like 'chat-%' and not public._chat_waits(a.auth_id, a."user", substring(t from 6)))
       group by d.endpoint
    )
    update public.push_devices x set told = x.told - g.tags
      from g where x.endpoint = g.endpoint and public._push_ready(x, p_key)
    returning x.endpoint, x.sub, ''::text, g.tags;
end $function$;

revoke execute on function public._chat_waits(uuid, text, text), public._push_clear(uuid, text[]), public._alerts_out(uuid, text),
  public.push_tell(bigint, text[], boolean), public.push_rang(text[], text), public.push_clear_targets(uuid, text) from public, anon, authenticated;
grant execute on function public.push_tell(bigint, text[], boolean), public.push_rang(text[], text), public.push_clear_targets(uuid, text) to service_role;
