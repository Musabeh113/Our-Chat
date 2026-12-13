-- «📊 تصويت» in groups: a poll is a group message (msg_type 'poll') whose text is a
-- plain summary (so older app copies still show it) and whose "poll" column holds
-- {q: question, o: [options], m: more than one answer allowed}. Each member's choice
-- is kept in poll_votes as {member name: [option numbers]}, changed only by vote_poll.
-- The person who made the poll (or a group manager) can end it with close_poll.

alter table public.messages add column if not exists poll jsonb;
alter table public.messages add column if not exists poll_votes jsonb;

-- A poll as people may send it: a question, 2 to 10 different answers, and the "more than one" switch
create or replace function public._poll_clean(p jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare v_q text; v_o jsonb := '[]'::jsonb; v_t text; v_seen text[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'o') is distinct from 'array'
     or jsonb_typeof(p->'q') is distinct from 'string' then return null; end if;
  v_q := btrim(p->>'q');
  if char_length(v_q) < 1 or char_length(v_q) > 200 then return null; end if;
  for v_t in select btrim(x) from jsonb_array_elements_text(p->'o') as e(x) loop
    if char_length(v_t) < 1 or char_length(v_t) > 100 or lower(v_t) = any(v_seen) then return null; end if;
    v_seen := v_seen || lower(v_t);
    v_o := v_o || to_jsonb(v_t);
  end loop;
  if jsonb_array_length(v_o) < 2 or jsonb_array_length(v_o) > 10 then return null; end if;
  return jsonb_build_object('q', v_q, 'o', v_o, 'm', coalesce((p->>'m')::boolean, false));
exception when others then return null;
end $$;

-- New messages: a poll only in a group and only in its clean form; nobody sends votes with it
create or replace function public.messages_poll_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') then return new; end if;
  new.poll_votes := null;
  if new.msg_type = 'poll' or new.poll is not null then
    if new.msg_type is distinct from 'poll' or new.chat_id not like 'group\_%' then raise exception 'not_allowed'; end if;
    new.poll := public._poll_clean(new.poll);
    if new.poll is null then raise exception 'bad_poll'; end if;
  end if;
  return new;
end $$;
drop trigger if exists messages_poll_guard on public.messages;
create trigger messages_poll_guard before insert on public.messages
  for each row execute function public.messages_poll_guard();

-- Vote: p_choices are option numbers from 0; an empty list takes your vote back.
create or replace function public.vote_poll(p_id bigint, p_choices integer[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_chat text; v_poll jsonb; v_key text; v_n int; v_c int[]; v_out jsonb;
begin
  select m.chat_id, m.poll into v_chat, v_poll from public.messages m
   where m.id = p_id and m.msg_type = 'poll' and (m.expires_at is null or m.expires_at > now());
  if v_chat is null or v_poll is null or v_chat not like 'group\_%' then raise exception 'not_found'; end if;
  if not public.chat_allowed(v_chat, public.my_user(), public.my_code()) then raise exception 'not_allowed'; end if;
  v_key := public.group_member_name(substring(v_chat from 7));
  if v_key is null then raise exception 'not_allowed'; end if;
  if coalesce((v_poll->>'closed')::boolean, false) then raise exception 'poll_closed'; end if;
  v_n := jsonb_array_length(v_poll->'o');
  select coalesce(array_agg(distinct c order by c), '{}') into v_c from unnest(coalesce(p_choices, '{}')) as c;
  if exists (select 1 from unnest(v_c) as c where c is null or c < 0 or c >= v_n) then raise exception 'bad_choice'; end if;
  if cardinality(v_c) > 1 and not coalesce((v_poll->>'m')::boolean, false) then raise exception 'one_choice'; end if;
  update public.messages m
     set poll_votes = case when cardinality(v_c) = 0 then coalesce(m.poll_votes, '{}'::jsonb) - v_key
                           else coalesce(m.poll_votes, '{}'::jsonb) || jsonb_build_object(v_key, to_jsonb(v_c)) end
   where m.id = p_id
   returning m.poll_votes into v_out;
  return coalesce(v_out, '{}'::jsonb);
end $$;

-- End the poll: its maker or a group manager. Votes stay; nobody can vote after.
create or replace function public.close_poll(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_chat text; v_from text; v_gid text; v_out jsonb;
begin
  select m.chat_id, m.from_user into v_chat, v_from from public.messages m
   where m.id = p_id and m.msg_type = 'poll' and m.poll is not null;
  if v_chat is null or v_chat not like 'group\_%' then raise exception 'not_found'; end if;
  if not public.chat_allowed(v_chat, public.my_user(), public.my_code()) then raise exception 'not_allowed'; end if;
  v_gid := substring(v_chat from 7);
  if v_from is distinct from public.group_member_name(v_gid) and not public.group_can_manage(v_gid) then
    raise exception 'not_allowed';
  end if;
  update public.messages m set poll = m.poll || '{"closed":true}'::jsonb
   where m.id = p_id returning m.poll into v_out;
  return v_out;
end $$;

revoke all on function public._poll_clean(jsonb) from public, anon, authenticated;
revoke all on function public.messages_poll_guard() from public, anon, authenticated;
revoke all on function public.vote_poll(bigint, integer[]) from public, anon;
revoke all on function public.close_poll(bigint) from public, anon;
grant execute on function public.vote_poll(bigint, integer[]) to authenticated;
grant execute on function public.close_poll(bigint) to authenticated;
