-- Message editing: the sender can change a text message's content. Clients have no UPDATE
-- grant on messages, so edits go through this SECURITY DEFINER RPC, which checks the caller
-- owns the message. edited_at marks it so both sides can show «معدّلة». The body the client
-- sends is already sealed (E2EE for 1:1), so plaintext never reaches the server.
alter table public.messages add column if not exists edited_at timestamptz;

create or replace function public.msg_edit(p_id bigint, p_text text)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_user text; v_at timestamptz;
begin
  v_user := my_user();
  if v_user is null then raise exception 'not_authed'; end if;
  update public.messages
     set text = p_text, edited_at = now()
   where id = p_id and from_user = v_user and msg_type in ('text','story_reply')
   returning edited_at into v_at;
  if v_at is null then raise exception 'not_allowed'; end if;
  return v_at;
end $$;

revoke all on function public.msg_edit(bigint, text) from public, anon;
grant execute on function public.msg_edit(bigint, text) to authenticated;
