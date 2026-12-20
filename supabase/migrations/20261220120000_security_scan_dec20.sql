-- Weekly security scan (Sun 2026-12-20) — findings #3 and #4.
-- Findings #1 (wallet server-authoritative) and #2 (game_ realtime topics
-- scoped to participants) are intentionally NOT in this migration: each is a
-- larger change discussed separately with the user.

-- ---------------------------------------------------------------------------
-- Finding #3: pinned / edited_at could be set on a freshly-sent message.
-- They must only ever change through msg_pin() / msg_edit() (SECURITY DEFINER).
-- The client never inserts these columns (defaults: pinned=false, edited_at=null),
-- so revoking INSERT on them is transparent to the app.
-- ---------------------------------------------------------------------------
revoke insert (pinned)    on public.messages from anon, authenticated;
revoke insert (edited_at) on public.messages from anon, authenticated;

-- Deeper form of #3: the messages UPDATE policy is chat-wide (needed so a
-- recipient can flip the `delivered` flag on the sender's message), and the
-- client holds an UPDATE grant on `text`. Together that let any chat member
-- rewrite another member's message text directly, bypassing msg_edit's
-- owner check and without the "edited" marker.
-- This trigger blocks a text change made by the app roles on a message the
-- caller does not own. It does NOT touch:
--   * msg_edit (runs as definer -> current_user = postgres, skipped; it already
--     checks ownership and sets edited_at),
--   * the call-log update in calls.js (raw UPDATE by the owner of that message),
--   * delivered-flag / cl_ticks / pinned updates (text unchanged),
--   * server-side / dashboard maintenance (service_role, skipped).
create or replace function public.msg_guard_text()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if current_user in ('anon','authenticated')
     and new.text is distinct from old.text
     and old.from_user is distinct from public.my_user() then
    raise exception 'not_allowed';
  end if;
  return new;
end
$function$;

drop trigger if exists msg_guard_text_trg on public.messages;
create trigger msg_guard_text_trg
  before update on public.messages
  for each row execute function public.msg_guard_text();

-- ---------------------------------------------------------------------------
-- Finding #4: play_invite_new had no rate limit. Cap at 30 new links / hour
-- per user (generous for real use, blocks token flooding). Everything else is
-- unchanged from the live definition.
-- ---------------------------------------------------------------------------
create or replace function public.play_invite_new(p_game text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_code text; v_token uuid;
begin
  v_code := my_code();
  if v_code is null then raise exception 'not_authed'; end if;
  if coalesce(p_game,'') = '' then raise exception 'no_game'; end if;
  if (select count(*) from public.play_invites
        where from_code = v_code
          and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited';
  end if;
  insert into public.play_invites(from_code, game)
    values (v_code, left(p_game, 32))
    returning token into v_token;
  -- keep the table small: drop this user's own tokens older than a day
  delete from public.play_invites where from_code = v_code and created_at < now() - interval '24 hours';
  return v_token;
end
$function$;
