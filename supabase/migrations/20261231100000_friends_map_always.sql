-- خريطة الأصحاب: «موقعي على الخريطة», a place that stays for the friends you choose.
--
-- Off for everyone until a person turns it on. They choose which friends see them; a friend counts only while each has the
-- other in their list and neither blocked the other. The place is locked on the phone for each friend, like a message of
-- that chat: the server keeps the locked text and the time, never where. A place older than a day is not given out.
-- «وضع الشبح» (an empty list) takes away every place of theirs at once. Safe to run again.

create table if not exists public.loc_prefs (
  owner_code text primary key,
  viewers    jsonb not null default '[]'::jsonb,     -- the codes of the friends who see me
  updated_at timestamptz not null default now()
);
create table if not exists public.loc_seen (
  owner_code  text not null,
  viewer_code text not null,
  box         text not null,                       -- locked on the owner's phone for the chat of the two
  at          timestamptz not null default now(),
  primary key (owner_code, viewer_code)
);
create index if not exists loc_seen_viewer on public.loc_seen (viewer_code);
alter table public.loc_prefs enable row level security;
alter table public.loc_seen enable row level security;
revoke all on public.loc_prefs from public, anon, authenticated;
revoke all on public.loc_seen from public, anon, authenticated;

-- Each has the other, and neither blocked the other
create or replace function public._loc_pair(a text, b text)
returns boolean
language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and a <> b
     and exists (select 1 from public.accounts x where x.code::text = a and public._has(x.friends, b))
     and exists (select 1 from public.accounts y where y.code::text = b and public._has(y.friends, a))
     and not public.is_blocked_pair(a, b)
$$;
revoke execute on function public._loc_pair(text, text) from public, anon, authenticated;

-- Who sees me now (my own list), for every phone of mine
create or replace function public.loc_prefs_get()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_authed'; end if;
  return coalesce((select viewers from public.loc_prefs where owner_code = v_code), '[]'::jsonb);
end $$;

-- A new list. An empty one is «وضع الشبح»: my places go from everyone at once
create or replace function public.loc_prefs_set(p_viewers jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_list jsonb;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_authed'; end if;
  if jsonb_typeof(coalesce(p_viewers, '[]'::jsonb)) <> 'array' then raise exception 'bad_list'; end if;
  select coalesce(jsonb_agg(distinct v), '[]'::jsonb) into v_list
    from jsonb_array_elements_text(coalesce(p_viewers, '[]'::jsonb)) as v
   where public._loc_pair(v_code, v);
  if jsonb_array_length(v_list) > 200 then raise exception 'too_many'; end if;
  insert into public.loc_prefs (owner_code, viewers, updated_at) values (v_code, v_list, now())
    on conflict (owner_code) do update set viewers = excluded.viewers, updated_at = now();
  delete from public.loc_seen s
   where s.owner_code = v_code and not (v_list ? s.viewer_code);
  return v_list;
end $$;

-- My place, locked once for each friend who sees me: [{"v": code, "b": locked text}]
create or replace function public.loc_put(p_items jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare v_code text; v_list jsonb; n integer := 0; it jsonb;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_authed'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(p_items) > 200 then raise exception 'bad_items'; end if;
  v_list := coalesce((select viewers from public.loc_prefs where owner_code = v_code), '[]'::jsonb);
  for it in select * from jsonb_array_elements(p_items) loop
    if (it->>'v') is null or (it->>'b') is null or length(it->>'b') > 2000 then continue; end if;
    if not (v_list ? (it->>'v')) or not public._loc_pair(v_code, it->>'v') then continue; end if;
    -- a locked text only: never a place in the open (e2e1.<fp>.<fp>.<data>)
    if (it->>'b') !~ '^e2e1\.[A-Za-z0-9_-]{11}\.[A-Za-z0-9_-]{11}\.[A-Za-z0-9_-]{38,}$' then continue; end if;
    insert into public.loc_seen (owner_code, viewer_code, box, at) values (v_code, it->>'v', it->>'b', now())
      on conflict (owner_code, viewer_code) do update set box = excluded.box, at = now()
      where public.loc_seen.at < now() - interval '15 seconds';
    n := n + 1;
  end loop;
  return n;
end $$;

-- The places that my friends keep for me: only of the last day, only while they still choose me
create or replace function public.loc_get()
returns table (owner_code text, owner_user text, box text, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_authed'; end if;
  return query
    select s.owner_code, a."user"::text, s.box, s.at
      from public.loc_seen s
      join public.loc_prefs p on p.owner_code = s.owner_code and p.viewers ? v_code
      join public.accounts a on a.code::text = s.owner_code
     where s.viewer_code = v_code
       and s.at > now() - interval '24 hours'
       and public._loc_pair(s.owner_code, v_code);
end $$;

revoke all on function public.loc_prefs_get() from public, anon;
revoke all on function public.loc_prefs_set(jsonb) from public, anon;
revoke all on function public.loc_put(jsonb) from public, anon;
revoke all on function public.loc_get() from public, anon;
grant execute on function public.loc_prefs_get() to authenticated;
grant execute on function public.loc_prefs_set(jsonb) to authenticated;
grant execute on function public.loc_put(jsonb) to authenticated;
grant execute on function public.loc_get() to authenticated;

-- An account that goes takes its places, and the places kept for it, with it
create or replace function public._loc_forget()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.loc_seen where owner_code = old.code::text or viewer_code = old.code::text;
  delete from public.loc_prefs where owner_code = old.code::text;
  return old;
end $$;
revoke execute on function public._loc_forget() from public, anon, authenticated;
drop trigger if exists loc_forget on public.accounts;
create trigger loc_forget after delete on public.accounts for each row execute function public._loc_forget();
