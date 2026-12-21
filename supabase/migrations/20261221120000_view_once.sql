-- View-once messages («العرض مرة واحدة»).
-- A 1:1 text message the receiver can open ONCE; opening consumes it on the
-- server for both sides (text cleared, row kept as an "opened once" marker so
-- both bubbles update via realtime).

alter table public.messages add column if not exists view_once boolean not null default false;
alter table public.messages add column if not exists vo_seen   boolean not null default false;

-- The sender sets view_once at insert. (INSERT on messages is table-wide, but grant
-- the column explicitly too so this works regardless of how grants are scoped.)
grant insert (view_once) on public.messages to anon, authenticated;

-- The receiver calls this to consume the message. SECURITY DEFINER so it can clear
-- the text (the msg_guard_text trigger only blocks the app roles, not the definer).
-- Only a chat member who is NOT the sender can consume; one-shot (view_once && !vo_seen).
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
  if v_user is not null and m.from_user = v_user then return false; end if; -- sender can't consume own
  update public.messages
     set vo_seen = true, text = null, attachment_url = null
   where id = p_id;
  return true;
end
$function$;

grant execute on function public.msg_vo_consume(bigint) to anon, authenticated;
