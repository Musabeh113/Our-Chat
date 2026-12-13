-- Our chat: حظر الأشخاص
-- المحظور ما يقدر يراسلك ولا يرن عليك ولا يشوف حالتك، وأنت بعد ما تراسله لين تشيل الحظر.
-- القائمة يشوفها صاحبها بس، وما ينعرف من الطرف الثاني مين حظره.
-- رسائل المجموعات تبقى مثل ما هي، بس المحظور ما يرن عليك ولا يدعوك حتى من مجموعة.

create table if not exists public.blocks (
  blocker_code text not null,
  blocked_code text not null,
  at timestamptz not null default now(),
  primary key (blocker_code, blocked_code),
  check (blocker_code <> blocked_code)
);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select on public.blocks to authenticated;
drop policy if exists blocks_read_own on public.blocks;
create policy blocks_read_own on public.blocks for select to authenticated
  using (blocker_code = (select public.my_code()));

-- Either side blocked the other. Only the database's own functions call it.
create or replace function public.is_blocked_pair(a text, b text)
returns boolean language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and exists (
    select 1 from public.blocks k
     where (k.blocker_code = a and k.blocked_code = b)
        or (k.blocker_code = b and k.blocked_code = a))
$$;
revoke execute on function public.is_blocked_pair(text, text) from public, anon, authenticated;

create or replace function public.set_block(p_code text, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_me text;
begin
  v_me := public.my_code();
  p_code := upper(trim(coalesce(p_code, '')));
  if v_me is null or p_code = '' or p_code = v_me or length(p_code) > 40 then raise exception 'not_allowed'; end if;
  if coalesce(p_on, false) then
    if (select count(*) from public.blocks where blocker_code = v_me) >= 500 then raise exception 'too_many'; end if;
    insert into public.blocks (blocker_code, blocked_code) values (v_me, p_code) on conflict do nothing;
  else
    delete from public.blocks where blocker_code = v_me and blocked_code = p_code;
  end if;
  return coalesce(p_on, false);
end $$;
revoke execute on function public.set_block(text, boolean) from public, anon;
grant execute on function public.set_block(text, boolean) to authenticated;

-- Messages and rings go through can_ring: a block on either side stops them.
-- On purpose this also covers rings sent while sharing a group (a group call or
-- a group invite from the blocked person): a block means they cannot ring you at
-- all. Group messages are not touched; group calls started by others still ring.
create or replace function public.can_ring(p_target_code text)
returns boolean language sql stable security definer set search_path = public as $$
  with me as (select a."user"::text as u, a.code::text as c, a.friends from public.accounts a
               where a.auth_id = auth.uid() limit 1),
       t as (select a."user"::text as u from public.accounts a where a.code::text = p_target_code limit 1)
  select (coalesce(
    (select me.c = p_target_code or public._has(me.friends, p_target_code) from me), false)
    or exists (
      select 1 from me, t, public.groups g
       where (public._has(g.members, me.u) or g.owner::text = me.u)
         and (public._has(g.members, t.u) or g.owner::text = t.u)))
    and not coalesce((select public.is_blocked_pair(me.c, p_target_code) from me), false)
$$;

-- Call and invite pushes
create or replace function public.can_notify(p_target_code text)
 returns table(ok boolean, sender text, sender_code text)
 language plpgsql stable security definer set search_path = public as $function$
declare v_me public.accounts; t public.accounts;
begin
  select * into t from public.accounts where code = p_target_code;
  if not found then return query select false, null::text, null::text; return; end if;
  select * into v_me from public.accounts where auth_id = auth.uid();
  if found then
    if public.is_blocked_pair(v_me.code::text, t.code::text) then
      return query select false, null::text, null::text; return;
    end if;
    if public._has(v_me.friends, t.code::text) or exists (
         select 1 from public.groups g
          where public._has(g.members, t."user"::text)
            and (public._has(g.members, v_me."user"::text) or g.owner::text = v_me."user"::text)) then
      return query select true, coalesce(v_me.name::text, v_me."user"::text), v_me.code::text; return;
    end if;
    return query select false, null::text, null::text; return;
  end if;
  return query
    select true, gg.name, null::text
      from public.group_guests gg join public.groups g on g.id::text = gg.group_id
     where gg.auth_id = auth.uid() and public._has(g.members, gg.name)
       and public._has(g.members, t."user"::text)
     limit 1;
  if not found then return query select false, null::text, null::text; end if;
end $function$;

-- Stories
create or replace function public.story_visible(p_owner_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts me
      join public.accounts o on o.code::text = p_owner_code
     where me.auth_id = auth.uid()
       and (me.code::text = p_owner_code
            or (public._has(me.friends, o.code::text) and public._has(o.friends, me.code::text)
                and not public.is_blocked_pair(me.code::text, p_owner_code))))
$$;
