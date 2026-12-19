-- Shared checklist ticks: a checklist is a message (msg_type 'checklist') whose sealed
-- text holds {t: title, items: [...]}. Each person's ticked item indexes live in cl_ticks
-- as {user id: [indexes]}, changed only through cl_set — so both sides see what the other
-- ticked. Works in 1:1 and group chats; gated by chat_allowed exactly like vote_poll.
-- The ticks are indexes only (no item text), so they add nothing readable for the server.

alter table public.messages add column if not exists cl_ticks jsonb;

-- Nobody may seed ticks when sending a checklist; cl_ticks starts empty.
create or replace function public.messages_clticks_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') then return new; end if;
  new.cl_ticks := null;
  return new;
end $$;
drop trigger if exists messages_clticks_guard on public.messages;
create trigger messages_clticks_guard before insert on public.messages
  for each row execute function public.messages_clticks_guard();

-- Tick / untick: p_checked are item indexes from 0; an empty list clears your ticks.
create or replace function public.cl_set(p_id bigint, p_checked integer[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_chat text; v_type text; v_key text; v_c int[]; v_out jsonb;
begin
  select m.chat_id, m.msg_type into v_chat, v_type from public.messages m
   where m.id = p_id and (m.expires_at is null or m.expires_at > now());
  if v_chat is null or v_type is distinct from 'checklist' then raise exception 'not_found'; end if;
  if not public.chat_allowed(v_chat, public.my_user(), public.my_code()) then raise exception 'not_allowed'; end if;
  v_key := public.my_user();
  if v_key is null then raise exception 'not_allowed'; end if;
  select coalesce(array_agg(distinct c order by c), '{}') into v_c
    from unnest(coalesce(p_checked, '{}')) as c
   where c is not null and c >= 0 and c < 64;
  update public.messages m
     set cl_ticks = case when cardinality(v_c) = 0 then coalesce(m.cl_ticks, '{}'::jsonb) - v_key
                         else coalesce(m.cl_ticks, '{}'::jsonb) || jsonb_build_object(v_key, to_jsonb(v_c)) end
   where m.id = p_id
   returning m.cl_ticks into v_out;
  return coalesce(v_out, '{}'::jsonb);
end $$;

revoke all on function public.messages_clticks_guard() from public, anon, authenticated;
revoke all on function public.cl_set(bigint, integer[]) from public, anon;
grant execute on function public.cl_set(bigint, integer[]) to authenticated;
