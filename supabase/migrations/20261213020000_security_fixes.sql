-- Security review, Dec 13 2026. Closes the holes found when trying to break into the app.

-- 1) In groups, a member could change the text of other people's messages.
--    Now only the person who sent a message can change its text, in groups too.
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
  if auth.role() in ('anon', 'authenticated')
     and new.reactions is distinct from old.reactions
     and coalesce(current_setting('ourchat.reacting', true), '') <> '1' then
    raise exception 'not_allowed';
  end if;
  return new;
end $$;

-- 2) Anyone who knew a friend code could send that person messages, even without being
--    friends. Private messages now need the other person to be your friend or to share a group.
create or replace function public.messages_insert_guard()
returns trigger
language plpgsql set search_path = public as $$
declare v_me text; v_other text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if new.chat_id like 'group\_%' or new.chat_id like 'saved\_%' then return new; end if;
  v_me := public.my_code();
  if v_me is null or split_part(new.chat_id, '_', 3) <> '' then raise exception 'not_allowed'; end if;
  v_other := case when split_part(new.chat_id, '_', 1) = v_me then split_part(new.chat_id, '_', 2)
                  else split_part(new.chat_id, '_', 1) end;
  if not public.can_ring(v_other) then raise exception 'not_friends'; end if;
  return new;
end $$;
drop trigger if exists messages_insert_guard on public.messages;
create trigger messages_insert_guard before insert on public.messages
  for each row execute function public.messages_insert_guard();

-- 3) A message's file link or a profile picture could point anywhere, including links
--    that run code when tapped, or outside pictures that reveal who opened them.
--    Now they must be files in the app's own storage. Very long messages and names are refused too.
alter table public.messages drop constraint if exists messages_attachment_ours;
alter table public.messages add constraint messages_attachment_ours check (
  attachment_url is null or attachment_url = ''
  or starts_with(attachment_url, 'https://ssernjzfqktyeatnwvwa.supabase.co/storage/v1/object/public/chat-media/'));
alter table public.messages drop constraint if exists messages_text_len;
alter table public.messages add constraint messages_text_len check (text is null or char_length(text) <= 6000);
alter table public.accounts drop constraint if exists accounts_avatar_ours;
alter table public.accounts add constraint accounts_avatar_ours check (
  avatar_url is null or avatar_url = ''
  or starts_with(avatar_url, 'https://ssernjzfqktyeatnwvwa.supabase.co/storage/v1/object/public/chat-media/'));
alter table public.accounts drop constraint if exists accounts_name_len;
alter table public.accounts add constraint accounts_name_len check (name is null or char_length(name) <= 40);
alter table public.groups drop constraint if exists groups_name_len;
alter table public.groups add constraint groups_name_len check (name is null or char_length(name) <= 80);

-- 4) Adding a friend by code, or finding someone by email, had no limit, so a program could
--    try codes one after another and become "friends" with everyone. Now there is a limit.
create table if not exists public.lookup_log (
  auth_id uuid not null,
  kind    text not null,
  ok      boolean not null default false,
  at      timestamptz not null default now()
);
create index if not exists lookup_log_idx on public.lookup_log (auth_id, kind, at desc);
alter table public.lookup_log enable row level security;
revoke all on public.lookup_log from anon, authenticated;

create or replace function public.add_friend(p_code text)
returns table ("user" text, name text, code text, avatar_url text, frame_style text, last_seen timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_me public.accounts; v_t public.accounts; v_fail int; v_ok int;
begin
  select * into v_me from public.accounts a where a.auth_id = auth.uid();
  if not found then raise exception 'not_signed_in'; end if;
  select count(*) filter (where not l.ok and l.at > now() - interval '1 hour'),
         count(*) filter (where l.ok)
    into v_fail, v_ok
    from public.lookup_log l
   where l.auth_id = auth.uid() and l.kind = 'friend' and l.at > now() - interval '1 day';
  if v_fail >= 15 or v_ok >= 40 then raise exception 'too_many'; end if;
  select * into v_t from public.accounts a where a.code = p_code;
  if not found then
    insert into public.lookup_log (auth_id, kind, ok) values (auth.uid(), 'friend', false);
    delete from public.lookup_log where at < now() - interval '2 days';
    return;
  end if;
  if v_t.code = v_me.code then return; end if;
  if not public._has(v_me.friends, v_t.code::text) then
    insert into public.lookup_log (auth_id, kind, ok) values (auth.uid(), 'friend', true);
  end if;
  update public.accounts a set friends = public._fr_add(a.friends, v_t.code::text) where a."user" = v_me."user";
  update public.accounts a set friends = public._fr_add(a.friends, v_me.code::text) where a."user" = v_t."user";
  return query select v_t."user"::text, v_t.name::text, v_t.code::text, v_t.avatar_url::text,
                      v_t.frame_style::text, v_t.last_seen;
end $$;

-- Find by email: only people with an account (not visitors), 20 searches an hour, and only
-- when exactly one account has that email (so nobody can pretend to be you with your email).
create or replace function public.find_account_by_email(p_email text)
returns table ("user" text, name text, code text, avatar_url text, frame_style text, last_seen timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if public.my_code() is null then return; end if;
  if (select count(*) from public.lookup_log l where l.auth_id = auth.uid() and l.kind = 'email'
        and l.at > now() - interval '1 hour') >= 20 then
    raise exception 'too_many';
  end if;
  insert into public.lookup_log (auth_id, kind) values (auth.uid(), 'email');
  delete from public.lookup_log where at < now() - interval '2 days';
  select count(*) into v_n from public.account_private p
   where p.email is not null and lower(p.email) = lower(trim(p_email));
  if v_n <> 1 then return; end if;
  return query
    select a."user"::text, a.name::text, a.code::text, a.avatar_url::text, a.frame_style::text, a.last_seen
      from public.accounts a join public.account_private p on p."user" = a."user"::text
     where lower(p.email) = lower(trim(p_email))
     limit 1;
end $$;

-- 5) Sign-up limit (used by the "account" function): a few new accounts an hour per network.
create table if not exists public.signup_log (
  ip_hash text not null,
  at      timestamptz not null default now()
);
create index if not exists signup_log_idx on public.signup_log (ip_hash, at desc);
alter table public.signup_log enable row level security;
revoke all on public.signup_log from anon, authenticated;

-- 6) An old table (join requests) could be read, changed and emptied by anyone, even without
--    signing in. The app no longer uses it, so it is closed.
drop policy if exists allow_all on public.join_requests;
revoke all on public.join_requests from anon, authenticated;

-- 7) Housekeeping: rights nobody needs, and fixed search paths for small helpers.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
revoke all on function public.group_by_code(text) from public, anon;
grant execute on function public.group_by_code(text) to authenticated;
revoke all on function public.find_account_by_email(text) from public, anon;
grant execute on function public.find_account_by_email(text) to authenticated;
revoke all on function public.add_friend(text) from public, anon;
grant execute on function public.add_friend(text) to authenticated;
alter function public._fr_add(json, text) set search_path = public, pg_temp;
alter function public._fr_add(text[], text) set search_path = public, pg_temp;
alter function public._fr_add(jsonb, text) set search_path = public, pg_temp;
alter function public._fr_del(json, text) set search_path = public, pg_temp;
alter function public._fr_del(text[], text) set search_path = public, pg_temp;
alter function public._fr_del(jsonb, text) set search_path = public, pg_temp;
alter function public._has(anyelement, text) set search_path = public, pg_temp;
alter function public._like_esc(text) set search_path = public, pg_temp;

-- 8) Uploads had no size limit, so someone could fill the storage. 50 MB, like the app says.
update storage.buckets set file_size_limit = 52428800 where id = 'chat-media';
