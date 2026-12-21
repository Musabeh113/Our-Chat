-- Fix: «العرض مرة واحدة» (view-once) never actually locked, because the server
-- consume was being blocked by the message text-tamper guard.
--
-- msg_vo_consume clears the message text (text = null) to destroy a view-once
-- message after its single viewing. But the OPENER is the RECIPIENT, not the
-- message author, so the BEFORE UPDATE trigger messages_guard() (which uses
-- auth.role(), so it fires even inside a SECURITY DEFINER function) raised
-- 'not_allowed' on that text change. The consume therefore failed every time,
-- the row stayed un-consumed in the DB, and the message re-appeared as openable
-- on reload / realtime, defeating "view once".
--
-- Fix (mirrors the existing ourchat.reacting pattern): msg_vo_consume sets a
-- transaction-local flag ourchat.vo_consume='1' around its UPDATE, and the text
-- guards skip the author check while that flag is set. Only msg_vo_consume sets
-- the flag (clients cannot set GUCs through PostgREST), and it only ever clears
-- text on a verified view-once message the caller is a non-sender member of, so
-- a direct client text-change can never bypass the guard.

create or replace function public.msg_vo_consume(p_id bigint)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare m public.messages; v_user text := public.my_user(); v_code text := public.my_code();
begin
  select * into m from public.messages where id = p_id;
  if not found then return false; end if;
  if not m.view_once or m.vo_seen then return false; end if;
  if not public.chat_allowed(m.chat_id, v_user, v_code) then raise exception 'not_allowed'; end if;
  if v_user is not null and m.from_user = v_user then return false; end if;
  -- Authorize the text-clearing UPDATE below past the text-tamper guards.
  perform set_config('ourchat.vo_consume', '1', true);
  update public.messages
     set vo_seen = true, text = null, attachment_url = null
   where id = p_id;
  perform set_config('ourchat.vo_consume', '', true);
  return true;
end
$function$;

create or replace function public.messages_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if auth.role() in ('anon', 'authenticated')
     and new.text is distinct from old.text
     and coalesce(current_setting('ourchat.vo_consume', true), '') <> '1' then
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
end
$function$;

create or replace function public.msg_guard_text()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if current_user in ('anon','authenticated')
     and new.text is distinct from old.text
     and old.from_user is distinct from public.my_user()
     and coalesce(current_setting('ourchat.vo_consume', true), '') <> '1' then
    raise exception 'not_allowed';
  end if;
  return new;
end
$function$;
