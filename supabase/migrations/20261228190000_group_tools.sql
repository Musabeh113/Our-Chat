-- أدوات الصف في المكالمة الجماعية: من يستعملها، ومن يرسم على السبورة.
--
--   rules.tools  "all" (as before) | "admins": the others do not react, share the map or draw, unless a manager let them
--   tools_ok     the members whom a manager let use the tools and draw while tools = admins, one by one
--
-- The timer and the questions are always the managers' (js/roomtools.js), and so is opening the board: that needs no row.
-- js/group-rules.js answers the same question for the screen. A group without this key works as it did before, and so do older phones.

alter table public.groups add column if not exists tools_ok text[] not null default '{}';

create or replace function public._grp_clean(r jsonb) returns jsonb
language sql immutable set search_path to 'public' as $function$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
    from jsonb_each(case when jsonb_typeof(r) = 'object' then r else '{}'::jsonb end) e
   where (e.key = 'type'  and e.value in ('"friends"'::jsonb, '"class"'::jsonb, '"lecture"'::jsonb, '"meeting"'::jsonb))
      or (e.key = 'join'  and e.value in ('"members"'::jsonb, '"ask"'::jsonb, '"closed"'::jsonb))
      or (e.key = 'write' and e.value in ('"all"'::jsonb, '"admins"'::jsonb))
      or (e.key = 'speak' and e.value in ('"all"'::jsonb, '"stage"'::jsonb))
      or (e.key = 'tools' and e.value in ('"all"'::jsonb, '"admins"'::jsonb))
$function$;

create or replace function public.groups_tidy() returns trigger
language plpgsql set search_path to 'public' as $function$
begin
  if tg_op = 'INSERT' then
    new.admins := '{}'; new.speakers := '{}'; new.muted := '{}'::jsonb; new.guest_names := '{}'::jsonb; new.rules := public._grp_clean(new.rules);
    new.tools_ok := '{}';
    return new;
  end if;
  if new.members is distinct from old.members or new.owner is distinct from old.owner then
    new.admins := coalesce((select array_agg(x) from unnest(new.admins) x where x = any (new.members) and x is distinct from new.owner::text), '{}');
    new.speakers := coalesce((select array_agg(x) from unnest(new.speakers) x where x = any (new.members)), '{}');
    new.tools_ok := coalesce((select array_agg(x) from unnest(new.tools_ok) x where x = any (new.members)), '{}');
    if new.owner is not null then new.muted := new.muted - new.owner::text; end if;
  end if;
  -- the row goes to every phone after each change, so the names do not grow for ever: of those who are gone, the oldest go first
  if new.guest_names is distinct from old.guest_names and (select count(*) from jsonb_object_keys(new.guest_names)) > 200 then
    new.guest_names := (select jsonb_object_agg(t.key, t.value) from (select e.key, e.value from jsonb_each(new.guest_names) e
      order by public._has(new.members, e.key) desc, substring(e.key from '\d+')::int desc limit 200) t);
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.groups_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_me text; x text; v_friends jsonb;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  v_me := public.my_user();
  if new.id is distinct from old.id or new.code is distinct from old.code then
    raise exception 'not_allowed';
  end if;
  -- these change through the functions below, and in no other way
  if new.admins is distinct from old.admins or new.rules is distinct from old.rules
     or new.speakers is distinct from old.speakers or new.muted is distinct from old.muted or new.guest_names is distinct from old.guest_names
     or new.tools_ok is distinct from old.tools_ok then
    raise exception 'not_allowed';
  end if;
  if v_me is not null and old.owner::text = v_me then return new; end if;
  if old.expires_at is not null and old.expires_at <= now() then return new; end if;
  if v_me is null then raise exception 'not_allowed'; end if;
  if (to_jsonb(new) - 'members') is distinct from (to_jsonb(old) - 'members') then
    raise exception 'not_allowed';
  end if;
  for x in select jsonb_array_elements_text(coalesce(to_jsonb(old.members), '[]'::jsonb)) loop
    if not public._has(new.members, x) and x <> v_me then raise exception 'not_allowed'; end if;
  end loop;
  v_friends := public.my_friends();
  for x in select jsonb_array_elements_text(coalesce(to_jsonb(new.members), '[]'::jsonb)) loop
    if not public._has(old.members, x) and coalesce(old.rules ->> 'join', 'members') <> 'members' and not public._grp_admin(old, v_me) then
      raise exception 'join_closed';     -- only a manager brings people in
    end if;
    if not public._has(old.members, x) and not exists (
         select 1 from public.accounts a where a."user"::text = x and v_friends ? a.code::text) then
      raise exception 'not_allowed';
    end if;
  end loop;
  return new;
end $function$;

-- A manager lets one member use the tools and draw, or stops them. Managers always may, so they are not kept in the list.
create or replace function public.group_tools(p_gid text, p_user text, p_on boolean) returns text[]
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v_out text[];
begin
  g := public._grp_hold(p_gid, false);
  if p_user is null or not public._has(g.members, p_user) then raise exception 'bad_member'; end if;
  if p_on and not public._has(g.tools_ok, p_user) and cardinality(g.tools_ok) >= 60 then raise exception 'too_many'; end if;
  update public.groups x
     set tools_ok = case when p_on and not public._grp_admin(g, p_user) then public._fr_add(x.tools_ok, p_user) else public._fr_del(x.tools_ok, p_user) end
   where x.id = g.id returning x.tools_ok into v_out;
  return v_out;
end $function$;
revoke all on function public.group_tools(text, text, boolean) from public, anon;
grant execute on function public.group_tools(text, text, boolean) to authenticated;
