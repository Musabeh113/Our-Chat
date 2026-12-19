-- Pinned message: anyone in a chat can pin one message so both sides see it in a banner at
-- the top of the chat. Clients have no UPDATE on messages, so pinning goes through this
-- SECURITY DEFINER RPC, gated by chat_allowed. One pinned message per chat (pinning a new
-- one clears the previous). The message body stays sealed; only the pinned flag changes.
alter table public.messages add column if not exists pinned boolean not null default false;
create index if not exists messages_pinned_idx on public.messages(chat_id) where pinned;

create or replace function public.msg_pin(p_id bigint, p_on boolean)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_chat text;
begin
  select m.chat_id into v_chat from public.messages m where m.id = p_id;
  if v_chat is null then raise exception 'not_found'; end if;
  if not public.chat_allowed(v_chat, public.my_user(), public.my_code()) then raise exception 'not_allowed'; end if;
  if p_on then
    update public.messages set pinned = false where chat_id = v_chat and pinned and id <> p_id;
    update public.messages set pinned = true  where id = p_id;
    return p_id;
  else
    update public.messages set pinned = false where id = p_id;
    return null;
  end if;
end $$;

revoke all on function public.msg_pin(bigint, boolean) from public, anon;
grant execute on function public.msg_pin(bigint, boolean) to authenticated;
