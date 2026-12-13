-- Disappearing messages, Dec 13 2026.
-- Each chat can choose: messages disappear after a day, after a week, or never (the default).
-- Expired messages are hidden at once, and a small cleanup removes them and their files
-- from the server every half hour. Expired story files are removed the same way.

-- 1) The chosen time for each chat. No row = messages stay.
create table if not exists public.chat_timers (
  chat_id text primary key,
  seconds int  not null check (seconds in (86400, 604800)),
  set_by  text,
  set_at  timestamptz not null default now()
);
alter table public.chat_timers enable row level security;
revoke all on public.chat_timers from anon, authenticated;
grant select on public.chat_timers to authenticated;
drop policy if exists chat_timers_read on public.chat_timers;
create policy chat_timers_read on public.chat_timers for select to authenticated
  using (public.chat_allowed(chat_id, (select public.my_user()), (select public.my_code())));

-- 2) Each message gets its end time when it is sent, from the chat's choice.
alter table public.messages add column if not exists expires_at timestamptz;
create index if not exists messages_expires_idx on public.messages (expires_at) where expires_at is not null;

create or replace function public.messages_set_expiry()
returns trigger
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  select t.seconds into v from public.chat_timers t where t.chat_id = new.chat_id;
  new.expires_at := case when v is null then null else now() + make_interval(secs => v) end;
  return new;
end $$;
revoke all on function public.messages_set_expiry() from public, anon, authenticated;
drop trigger if exists messages_set_expiry on public.messages;
create trigger messages_set_expiry before insert on public.messages
  for each row execute function public.messages_set_expiry();

-- Nobody can change a message's end time from the app.
create or replace function public.messages_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() in ('anon', 'authenticated') and new.text is distinct from old.text then
    if old.chat_id like 'group\_%' then
      if old.from_user is distinct from public.group_member_name(substring(old.chat_id from 7)) then
        raise exception 'not_allowed';
      end if;
    elsif old.from_user is distinct from public.my_user() then
      raise exception 'not_allowed';
    end if;
  end if;
  if auth.role() in ('anon', 'authenticated') and new.expires_at is distinct from old.expires_at then
    raise exception 'not_allowed';
  end if;
  if auth.role() in ('anon', 'authenticated')
     and new.reactions is distinct from old.reactions
     and coalesce(current_setting('ourchat.reacting', true), '') <> '1' then
    raise exception 'not_allowed';
  end if;
  return new;
end $$;

-- Expired messages disappear from the app at once, even before the cleanup removes them.
drop policy if exists messages_not_expired on public.messages;
create policy messages_not_expired on public.messages as restrictive for select to anon, authenticated
  using (expires_at is null or expires_at > now());

-- 3) Changing the choice. In a private chat either person can; in a group, whoever manages it.
--    A small note appears in the chat so everyone knows.
create or replace function public.set_chat_timer(p_chat text, p_seconds int)
returns int
language plpgsql security definer set search_path = public as $$
declare v_from text; v_me text; v_other text; v_old int; v_gid text;
begin
  if p_seconds is null or p_seconds = 0 then p_seconds := null;
  elsif p_seconds not in (86400, 604800) then raise exception 'bad_timer';
  end if;
  if p_chat like 'group\_%' then
    v_gid := substring(p_chat from 7);
    v_from := public.group_member_name(v_gid);
    if v_from is null or not public.group_can_manage(v_gid) then raise exception 'not_allowed'; end if;
  elsif p_chat like 'saved\_%' then
    v_from := public.my_user();
    if v_from is null or p_chat <> 'saved_' || v_from then raise exception 'not_allowed'; end if;
  else
    v_me := public.my_code(); v_from := public.my_user();
    if v_me is null or split_part(p_chat, '_', 3) <> '' then raise exception 'not_allowed'; end if;
    if split_part(p_chat, '_', 1) = v_me then v_other := split_part(p_chat, '_', 2);
    elsif split_part(p_chat, '_', 2) = v_me then v_other := split_part(p_chat, '_', 1);
    else raise exception 'not_allowed';
    end if;
    if not public.can_ring(v_other) then raise exception 'not_friends'; end if;
  end if;

  select t.seconds into v_old from public.chat_timers t where t.chat_id = p_chat;
  if v_old is not distinct from p_seconds then return coalesce(p_seconds, 0); end if;

  if (select count(*) from public.lookup_log l where l.auth_id = auth.uid() and l.kind = 'timer'
        and l.at > now() - interval '1 hour') >= 20 then
    raise exception 'too_many';
  end if;
  insert into public.lookup_log (auth_id, kind, ok) values (auth.uid(), 'timer', true);

  if p_seconds is null then
    delete from public.chat_timers where chat_id = p_chat;
  else
    insert into public.chat_timers (chat_id, seconds, set_by, set_at) values (p_chat, p_seconds, v_from, now())
      on conflict (chat_id) do update set seconds = excluded.seconds, set_by = excluded.set_by, set_at = now();
  end if;
  insert into public.messages (chat_id, from_user, text, delivered, msg_type)
    values (p_chat, v_from, coalesce(p_seconds, 0)::text, false, 'timer');
  return coalesce(p_seconds, 0);
end $$;
revoke all on function public.set_chat_timer(text, int) from public, anon;
grant execute on function public.set_chat_timer(text, int) to authenticated;

-- 4) The cleanup runs every half hour. It is a small server function that only removes what has
--    already expired, and it does nothing if it already ran in the last few minutes.
create table if not exists public.cleanup_runs (
  id int primary key,
  at timestamptz not null
);
alter table public.cleanup_runs enable row level security;
revoke all on public.cleanup_runs from anon, authenticated;
insert into public.cleanup_runs (id, at) values (1, now() - interval '1 day') on conflict (id) do nothing;

create extension if not exists pg_net;
create extension if not exists pg_cron;
do $$ begin
  perform cron.unschedule('ourchat-cleanup');
exception when others then null;
end $$;
select cron.schedule('ourchat-cleanup', '*/30 * * * *', $job$
  select net.http_post(
    url := 'https://ssernjzfqktyeatnwvwa.supabase.co/functions/v1/cleanup',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
$job$);
