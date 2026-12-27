-- المجموعات: أكثر من مدير، ودخول بموافقة أو إغلاق، وإسكات، و«المتحدث فقط».
--
-- Everything is kept in the group's own row, and the phones read it from there:
--   admins    who manages beside the owner
--   rules     {"type":"friends|class|lecture|meeting", "join":"members|ask|closed", "write":"all|admins", "speak":"all|stage"}
--   speakers  who has the floor while speak = stage
--   muted     {"a member":"until when", or null until it is lifted}
--   guest_names  {"Guest 3":"the name that he wrote at the door"}. People see that name, with the word guest beside it. Everything else
--             (messages, the floor, being silenced) goes by "Guest 3", which nobody chooses for himself.
-- js/group-rules.js answers the same questions for the screen. A change to a rule here goes there too.
-- A group that has no rules works as it did before, and so do the phones with an older version.

alter table public.groups
  add column if not exists admins   text[] not null default '{}',
  add column if not exists rules    jsonb  not null default '{}'::jsonb,
  add column if not exists speakers text[] not null default '{}',
  add column if not exists muted    jsonb  not null default '{}'::jsonb,
  add column if not exists guest_names jsonb not null default '{}'::jsonb;

-- ------------------------------------------------------------------ the questions
create or replace function public._grp_admin(g public.groups, v text) returns boolean
language sql immutable set search_path to 'public' as $function$
  select coalesce(v is not null and (g.owner::text = v or (public._has(g.admins, v) and public._has(g.members, v))), false)
$function$;

create or replace function public._grp_muted(g public.groups, v text) returns boolean
language sql stable set search_path to 'public' as $function$
  select coalesce(v is not null and g.muted ? v and not public._grp_admin(g, v)
                  and (g.muted ->> v is null or (g.muted ->> v)::timestamptz > now()), false)
$function$;

-- 'ok', or the reason why this member cannot write here now
create or replace function public._grp_write(g public.groups, v text) returns text
language sql stable set search_path to 'public' as $function$
  select case when public._grp_admin(g, v) then 'ok'
              when public._grp_muted(g, v) then 'muted'
              when g.rules ->> 'write' = 'admins' then 'admins_only'
              else 'ok' end
$function$;

-- only what we know, spelled as we know it
create or replace function public._grp_clean(r jsonb) returns jsonb
language sql immutable set search_path to 'public' as $function$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
    from jsonb_each(case when jsonb_typeof(r) = 'object' then r else '{}'::jsonb end) e
   where (e.key = 'type'  and e.value in ('"friends"'::jsonb, '"class"'::jsonb, '"lecture"'::jsonb, '"meeting"'::jsonb))
      or (e.key = 'join'  and e.value in ('"members"'::jsonb, '"ask"'::jsonb, '"closed"'::jsonb))
      or (e.key = 'write' and e.value in ('"all"'::jsonb, '"admins"'::jsonb))
      or (e.key = 'speak' and e.value in ('"all"'::jsonb, '"stage"'::jsonb))
$function$;

-- Who takes over when the owner goes: a manager first, then whoever has been here the longest. Never a guest.
create or replace function public._grp_heir(g public.groups, p_gone text) returns text
language sql stable security definer set search_path to 'public' as $function$
  select t.m from unnest(g.members) with ordinality t(m, i)
   where t.m is distinct from p_gone and exists (select 1 from public.accounts a where a."user"::text = t.m)
   order by public._has(g.admins, t.m) desc, t.i limit 1
$function$;

-- the owner's alone: to delete the group (or anybody's, once a temporary one has run out)
create or replace function public.group_can_end(p_gid text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.groups g
    where g.id::text = p_gid
      and ((public.my_user() is not null and g.owner::text = public.my_user())
        or (g.expires_at is not null and g.expires_at <= now() and public.group_member_name(p_gid) is not null)))
$function$;

create or replace function public.group_can_manage(p_gid text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.groups g
    where g.id::text = p_gid
      and (public._grp_admin(g, public.my_user())
        or (g.expires_at is not null and g.expires_at <= now() and public.group_member_name(p_gid) is not null)))
$function$;

-- my own message; as the owner, anybody's; as a manager, everybody's but those of the owner and the other managers
create or replace function public.group_may_delete(p_gid text, p_from text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(p_from = public.group_member_name(p_gid), false) or public.group_can_end(p_gid)
      or exists (select 1 from public.groups g where g.id::text = p_gid
                  and public._grp_admin(g, public.my_user()) and not public._grp_admin(g, p_from))
$function$;

drop policy if exists groups_delete on public.groups;
create policy groups_delete on public.groups for delete to authenticated using (public.group_can_end((id)::text));

drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages for delete to anon, authenticated
  using (public.chat_allowed(chat_id, (select public.my_user()), (select public.my_code())) and
    case when chat_id like 'group\_%' then public.group_may_delete(substring(chat_id from 7), from_user)
         when chat_id like 'saved\_%' then true
         else from_user = (select public.my_user()) end);

-- ------------------------------------------------------------------ the row itself
-- A new group starts with rules that we know and nothing else. When somebody goes, so do their rights.
-- Being silenced stays: leaving and coming back does not lift it. The name of a guest stays too: what he wrote is still there.
create or replace function public.groups_tidy() returns trigger
language plpgsql set search_path to 'public' as $function$
begin
  if tg_op = 'INSERT' then
    new.admins := '{}'; new.speakers := '{}'; new.muted := '{}'::jsonb; new.guest_names := '{}'::jsonb; new.rules := public._grp_clean(new.rules);
    return new;
  end if;
  if new.members is distinct from old.members or new.owner is distinct from old.owner then
    new.admins := coalesce((select array_agg(x) from unnest(new.admins) x where x = any (new.members) and x is distinct from new.owner::text), '{}');
    new.speakers := coalesce((select array_agg(x) from unnest(new.speakers) x where x = any (new.members)), '{}');
    if new.owner is not null then new.muted := new.muted - new.owner::text; end if;
  end if;
  -- the row goes to every phone after each change, so the names do not grow for ever: of those who are gone, the oldest go first
  if new.guest_names is distinct from old.guest_names and (select count(*) from jsonb_object_keys(new.guest_names)) > 200 then
    new.guest_names := (select jsonb_object_agg(t.key, t.value) from (select e.key, e.value from jsonb_each(new.guest_names) e
      order by public._has(new.members, e.key) desc, substring(e.key from '\d+')::int desc limit 200) t);
  end if;
  return new;
end $function$;
drop trigger if exists groups_tidy on public.groups;
create trigger groups_tidy before insert or update on public.groups for each row execute function public.groups_tidy();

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
     or new.speakers is distinct from old.speakers or new.muted is distinct from old.muted or new.guest_names is distinct from old.guest_names then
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

-- ------------------------------------------------------------------ who may write
-- Every way a message gets into a group ends here: typed, a file, a poll, or one that was scheduled last week.
create or replace function public.messages_group_rules() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v text;
begin
  if new.chat_id not like 'group\_%' or new.msg_type = 'evrem' then return new; end if;
  if tg_op = 'UPDATE' and new.edited_at is not distinct from old.edited_at then return new; end if;
  select * into g from public.groups x where x.id::text = substring(new.chat_id from 7);
  if not found then return new; end if;
  v := public._grp_write(g, new.from_user);
  if v <> 'ok' then raise exception '%', v; end if;
  return new;
end $function$;
drop trigger if exists messages_group_rules on public.messages;
create trigger messages_group_rules before insert or update of text, edited_at on public.messages
  for each row execute function public.messages_group_rules();

CREATE OR REPLACE FUNCTION public.msg_pin(p_id bigint, p_on boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_chat text;
begin
  select m.chat_id into v_chat from public.messages m where m.id = p_id;
  if v_chat is null then raise exception 'not_found'; end if;
  if not public.chat_allowed(v_chat, public.my_user(), public.my_code()) then raise exception 'not_allowed'; end if;
  if v_chat like 'group\_%' and exists (select 1 from public.groups g where g.id::text = substring(v_chat from 7)
       and public._grp_write(g, public.group_member_name(g.id::text)) <> 'ok') then raise exception 'not_allowed'; end if;
  if p_on then
    update public.messages set pinned = false where chat_id = v_chat and pinned and id <> p_id;
    update public.messages set pinned = true  where id = p_id;
    return p_id;
  else
    update public.messages set pinned = false where id = p_id;
    return null;
  end if;
end $function$;

-- ------------------------------------------------------------------ what a manager does
-- The group, held until the change is done, or an error: two managers at once wait for each other.
create or replace function public._grp_hold(p_gid text, p_owner boolean) returns public.groups
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v_me text := public.my_user();
begin
  if v_me is null or public.me_banned() then raise exception 'not_allowed'; end if;
  select * into g from public.groups x where x.id::text = p_gid for update;
  if not found or (g.expires_at is not null and g.expires_at <= now()) then raise exception 'not_found'; end if;
  if not (case when p_owner then g.owner::text = v_me else public._grp_admin(g, v_me) end) then raise exception 'not_allowed'; end if;
  return g;
end $function$;

create or replace function public.group_admin(p_gid text, p_user text, p_on boolean) returns text[]
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v_out text[];
begin
  g := public._grp_hold(p_gid, true);
  if p_user is null or p_user = g.owner::text or not public._has(g.members, p_user)
     or not exists (select 1 from public.accounts a where a."user"::text = p_user) then raise exception 'bad_member'; end if;
  if p_on and not public._has(g.admins, p_user) and cardinality(g.admins) >= 20 then raise exception 'too_many'; end if;
  update public.groups x
     set admins   = case when p_on then public._fr_add(x.admins, p_user) else public._fr_del(x.admins, p_user) end,
         speakers = public._fr_del(x.speakers, p_user),
         muted    = case when p_on then x.muted - p_user else x.muted end
   where x.id = g.id returning x.admins into v_out;
  return v_out;
end $function$;

create or replace function public.group_rules(p_gid text, p_rules jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v jsonb := public._grp_clean(p_rules);
begin
  g := public._grp_hold(p_gid, false);
  if p_rules is null or jsonb_typeof(p_rules) <> 'object' or v <> p_rules then raise exception 'bad_rules'; end if;
  v := g.rules || v;
  -- everybody at once only when their phones can carry it (call_enter)
  if g.rules ->> 'speak' = 'stage' and v ->> 'speak' <> 'stage' and public._call_here(g.id) > 16 then raise exception 'too_many_here'; end if;
  update public.groups x
     set rules = v, speakers = case when v ->> 'speak' = 'stage' then x.speakers else '{}' end
   where x.id = g.id;
  return v;
end $function$;

-- The floor. Whoever gets it is not silenced any more, but their microphone stays as it is: only they open it.
create or replace function public.group_speaker(p_gid text, p_user text, p_on boolean) returns text[]
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v_out text[];
begin
  g := public._grp_hold(p_gid, false);
  if p_user is null or not public._has(g.members, p_user) then raise exception 'bad_member'; end if;
  if p_on and not public._has(g.speakers, p_user) and cardinality(g.speakers) >= 12 then raise exception 'too_many'; end if;
  update public.groups x
     set speakers = case when p_on and not public._grp_admin(g, p_user) then public._fr_add(x.speakers, p_user) else public._fr_del(x.speakers, p_user) end,
         muted    = case when p_on then x.muted - p_user else x.muted end
   where x.id = g.id returning x.speakers into v_out;
  return v_out;
end $function$;

-- p_minutes: 0 lifts it, null keeps it until somebody lifts it
create or replace function public.group_mute(p_gid text, p_user text, p_minutes integer) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v jsonb;
begin
  g := public._grp_hold(p_gid, false);
  if p_user is null or not (public._has(g.members, p_user) or (p_minutes = 0 and g.muted ? p_user)) then raise exception 'bad_member'; end if;
  if public._grp_admin(g, p_user) then raise exception 'is_admin'; end if;
  if p_minutes < 0 or p_minutes > 43200 then raise exception 'bad_time'; end if;
  -- those whose time is over go on the way
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v
    from jsonb_each(g.muted) e
   where e.key <> p_user and (e.value = 'null'::jsonb or (e.value #>> '{}')::timestamptz > now());
  if p_minutes is distinct from 0 then
    v := v || jsonb_build_object(p_user, to_char((now() + make_interval(mins => p_minutes)) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  end if;
  update public.groups x
     set muted = v, speakers = case when p_minutes is distinct from 0 then public._fr_del(x.speakers, p_user) else x.speakers end
   where x.id = g.id;
  return v;
end $function$;

create or replace function public.group_remove(p_gid text, p_user text) returns text[]
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v_out text[];
begin
  g := public._grp_hold(p_gid, false);
  if p_user is null or p_user = public.my_user() or p_user = g.owner::text then raise exception 'bad_member'; end if;
  if public._grp_admin(g, p_user) and g.owner::text <> public.my_user() then raise exception 'is_admin'; end if;
  update public.groups x set members = public._fr_del(x.members, p_user) where x.id = g.id returning x.members into v_out;
  delete from public.call_peers c where c.group_id = g.id and c.who = p_user;
  return v_out;
end $function$;

-- ------------------------------------------------------------------ asking to come in
-- Kept until a manager answers, so that nobody has to have the app open at the same moment.
alter table public.join_requests
  add column if not exists auth_id uuid references auth.users (id) on delete cascade,
  add column if not exists words text;
alter table public.join_requests drop constraint if exists join_requests_group_id_fkey;
alter table public.join_requests add constraint join_requests_group_id_fkey foreign key (group_id) references public.groups (id) on delete cascade;
create unique index if not exists join_requests_one on public.join_requests (group_id, auth_id);

-- 'in' | 'waiting' | 'no' (said within the last hour) | 'closed' | 'none' (there is no such group)
create or replace function public.group_ask(p_code text, p_words text default null) returns text
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; v_me text := public.my_user(); v_uid uuid := public.tfa_uid(); v_old public.join_requests;
begin
  if v_uid is null or public.me_banned() then raise exception 'not_allowed'; end if;
  select * into g from public.groups x where x.code = p_code limit 1;
  if not found or (g.expires_at is not null and g.expires_at <= now()) then return 'none'; end if;
  if public.group_member_name(g.id::text) is not null then return 'in'; end if;
  if g.rules ->> 'join' = 'closed' then return 'closed'; end if;
  select * into v_old from public.join_requests j where j.group_id = g.id and j.auth_id = v_uid;
  if found then
    if v_old.status = 'no' and v_old.created_at > now() - interval '1 hour' then return 'no'; end if;
    -- a phone that waits asks again every few seconds: they keep their place, and what they said, unless they say something else now
    if v_old.status <> 'wait' then
      update public.join_requests j set status = 'wait', words = left(btrim(coalesce(p_words, '')), 80), created_at = now() where j.id = v_old.id;
    elsif left(btrim(p_words), 80) <> coalesce(v_old.words, '') then
      update public.join_requests j set words = left(btrim(p_words), 80) where j.id = v_old.id;
    end if;
    return 'waiting';
  end if;
  if (select count(*) from public.lookup_log l where l.auth_id = v_uid and l.kind = 'ask' and l.at > now() - interval '1 hour') >= 20
     or (select count(*) from public.join_requests j where j.group_id = g.id) >= 300 then raise exception 'too_many'; end if;
  insert into public.lookup_log (auth_id, kind, ok) values (v_uid, 'ask', true);
  -- somebody the owner has blocked is not told
  if v_me is not null and public.is_blocked_pair((select a.code::text from public.accounts a where a."user"::text = v_me),
                                                 (select a.code::text from public.accounts a where a."user"::text = g.owner::text)) then return 'waiting'; end if;
  insert into public.join_requests (group_id, from_user, status, created_at, auth_id, words)
  values (g.id, v_me, 'wait', now(), v_uid, left(btrim(coalesce(p_words, '')), 80));
  return 'waiting';
end $function$;

-- What a guest wrote as his name: one line, no signs that cannot be seen (they could turn the text around), 40 letters
create or replace function public._guest_says(p text) returns text
language sql immutable set search_path to 'public' as $function$
  select btrim(left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g'), '[[:space:][:cntrl:]]+', ' ', 'g')), 40))
$function$;

-- A guest comes into this row of a group: as the guest he was here before, or as the next one, and with the name that he wrote
create or replace function public._grp_let_in(g public.groups, p_auth uuid, p_says text) returns public.groups
language plpgsql security definer set search_path to 'public' as $function$
declare v_name text; n int;
begin
  select gg.name into v_name from public.group_guests gg where gg.group_id = g.id::text and gg.auth_id = p_auth;
  if v_name is null then
    select greatest(coalesce(g.guest_counter, 0), coalesce(max((regexp_match(t.m, '^Guest\s+(\d+)$', 'i'))[1]::int), 0)) + 1
      into n
      from jsonb_array_elements_text(coalesce(to_jsonb(g.members), '[]'::jsonb)) t(m);
    v_name := 'Guest ' || n;
    insert into public.group_guests (group_id, auth_id, name) values (g.id::text, p_auth, v_name);
    g.guest_counter := n;
  end if;
  g.members := public._fr_add(g.members, v_name);
  if public._guest_says(p_says) <> '' then g.guest_names := g.guest_names || jsonb_build_object(v_name, public._guest_says(p_says)); end if;
  return g;
end $function$;

-- Who waits at the door of this group, or (null) of all the groups that I manage. Whoever came in another way meanwhile does not wait any more.
create or replace function public.group_asks(p_gid text default null)
returns table (id bigint, group_id text, who text, name text, words text, at timestamptz)
language sql stable security definer set search_path to 'public' as $function$
  select j.id, g.id::text, j.from_user, a.name::text, nullif(j.words, ''), j.created_at
    from public.join_requests j join public.groups g on g.id = j.group_id
    left join public.accounts a on a."user"::text = j.from_user
   where j.status = 'wait' and (p_gid is null or g.id::text = p_gid)
     and public._grp_admin(g, public.my_user()) and (g.expires_at is null or g.expires_at > now())
     and not public._has(g.members, coalesce(j.from_user, (select gg.name from public.group_guests gg where gg.group_id = g.id::text and gg.auth_id = j.auth_id)))
   order by j.created_at limit 300
$function$;

create or replace function public.group_answer(p_gid text, p_ids bigint[], p_ok boolean) returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare g public.groups; j public.join_requests; v_n int := 0;
begin
  g := public._grp_hold(p_gid, false);
  for j in select * from public.join_requests x where x.group_id = g.id and x.id = any (coalesce(p_ids, '{}')) and x.status = 'wait' order by x.created_at loop
    if not p_ok then
      update public.join_requests x set status = 'no', words = null, created_at = now() where x.id = j.id;
    else
      if j.from_user is null then g := public._grp_let_in(g, j.auth_id, j.words);
      else g.members := public._fr_add(g.members, j.from_user); end if;
      delete from public.join_requests x where x.id = j.id;
    end if;
    v_n := v_n + 1;
  end loop;
  -- one change, however many came in: every phone in the group is told of each
  if p_ok and v_n > 0 then
    update public.groups x set members = g.members, guest_counter = g.guest_counter, guest_names = g.guest_names where x.id = g.id;
  end if;
  return v_n;
end $function$;

-- The same from a phone with an older version, which lets a guest in by who knocks
CREATE OR REPLACE FUNCTION public.approve_group_guest(p_gid text, p_auth uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g public.groups;
begin
  select * into g from public.groups where id::text = p_gid for update;
  if not found or not public._grp_admin(g, public.my_user()) then
    raise exception 'not_allowed';
  end if;
  if p_auth is null then raise exception 'bad_request'; end if;
  g := public._grp_let_in(g, p_auth, (select j.words from public.join_requests j where j.group_id = g.id and j.auth_id = p_auth and j.from_user is null));
  update public.groups x set members = g.members, guest_counter = g.guest_counter, guest_names = g.guest_names where x.id = g.id;
  delete from public.join_requests j where j.group_id = g.id and j.auth_id = p_auth;
  return (select gg.name from public.group_guests gg where gg.group_id = p_gid and gg.auth_id = p_auth);
end $function$;

CREATE OR REPLACE FUNCTION public.join_group_by_code(p_code text)
 RETURNS TABLE(group_id text, name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g public.groups; v_me text := public.my_user(); v_name text; n int;
begin
  if public.tfa_uid() is null then raise exception 'not_signed_in'; end if;
  select * into g from public.groups where code = p_code limit 1;
  if not found or (g.expires_at is not null and g.expires_at <= now()) then return; end if;
  -- a call by link lets people in at once, unless its manager wants to be asked: then it is group_ask, as for the others
  if coalesce(g.rules ->> 'join', 'members') <> 'members' and public.group_member_name(g.id::text) is null then return; end if;
  if v_me is not null then
    if public._has(g.members, v_me) or g.owner::text = v_me then
      return query select g.id::text, v_me; return;
    end if;
    if p_code like 'CALL-%' then
      update public.groups set members = public._fr_add(members, v_me) where id = g.id;
      return query select g.id::text, v_me;
    end if;
    return;
  end if;
  select gg.name into v_name from public.group_guests gg where gg.group_id = g.id::text and gg.auth_id = public.tfa_uid();
  if v_name is not null then
    if public._has(g.members, v_name) then return query select g.id::text, v_name; return; end if;
    if p_code like 'CALL-%' then
      update public.groups set members = public._fr_add(members, v_name) where id = g.id;
      return query select g.id::text, v_name;
    end if;
    return;
  end if;
  if p_code not like 'CALL-%' then return; end if;
  select greatest(coalesce(g.guest_counter, 0),
                  coalesce(max((regexp_match(m, '^Guest\s+(\d+)$', 'i'))[1]::int), 0)) + 1
    into n
    from jsonb_array_elements_text(coalesce(to_jsonb(g.members), '[]'::jsonb)) m;
  v_name := 'Guest ' || n;
  insert into public.group_guests (group_id, auth_id, name) values (g.id::text, public.tfa_uid(), v_name);
  update public.groups set members = public._fr_add(members, v_name), guest_counter = n where id = g.id;
  return query select g.id::text, v_name;
end $function$;

CREATE OR REPLACE FUNCTION public.group_by_code(p_code text)
 RETURNS SETOF groups
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g public.groups;
begin
  select * into g from public.groups where code = p_code limit 1;
  if not found then return; end if;
  if g.expires_at is not null and g.expires_at <= now() then
    delete from public.messages where chat_id = 'group_' || g.id::text;
    delete from public.group_guests where group_id = g.id::text;
    delete from public.groups where id = g.id;
    return;
  end if;
  -- who is silenced here, and the names of the guests, are not for somebody who only has the link
  if public.group_member_name(g.id::text) is null then g.muted := '{}'::jsonb; g.speakers := '{}'; g.guest_names := '{}'::jsonb; end if;
  return next g;
end $function$;

CREATE OR REPLACE FUNCTION public.leave_group(p_gid text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g public.groups; v_me text := public.my_user(); v_name text; v_next text;
begin
  select * into g from public.groups where id::text = p_gid for update;
  if not found then return; end if;
  v_name := public.group_member_name(p_gid);
  if v_name is null then raise exception 'not_allowed'; end if;
  if v_me is not null and g.owner::text = v_me then
    v_next := public._grp_heir(g, v_me);
    if v_next is null or (coalesce(g.is_temp, false) and coalesce(g.delete_on_leave, false)) then
      delete from public.messages where chat_id = 'group_' || g.id::text;
      delete from public.group_guests where group_id = g.id::text;
      delete from public.groups where id = g.id;
      return;
    end if;
    update public.groups set members = public._fr_del(members, v_me), owner = v_next where id = g.id;
  else
    update public.groups set members = public._fr_del(members, v_name) where id = g.id;
  end if;
  delete from public.call_peers c where c.group_id = g.id and c.who = v_name;
  -- a guest who was silenced keeps the same name here, so that coming back does not lift it
  if public._grp_muted(g, v_name) then return; end if;
  delete from public.group_guests where group_id = p_gid and auth_id = public.tfa_uid();
end $function$;

CREATE OR REPLACE FUNCTION public.delete_account_data(p_uid uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_user text; v_code text; v_like text;
begin
  select a."user"::text, a.code::text into v_user, v_code from public.accounts a where a.auth_id = p_uid;
  if v_user is null then return null; end if;
  v_like := public._like_esc(v_code);

  delete from public.messages where chat_id in (select 'group_' || s from public._solo_groups(v_user) s);
  delete from public.join_requests where group_id in (select s from public._solo_groups(v_user) s);
  delete from public.group_guests where group_id in (select s::text from public._solo_groups(v_user) s);
  delete from public.groups where id in (select s from public._solo_groups(v_user) s);

  update public.groups g
     set owner = coalesce(public._grp_heir(g, v_user), (select x from jsonb_array_elements_text(to_jsonb(public._fr_del(g.members, v_user))) x limit 1))
   where g.owner::text = v_user;
  update public.groups g set members = public._fr_del(g.members, v_user)
   where public._has(g.members, v_user);
  update public.groups g set muted = g.muted - v_user where g.muted ? v_user;
  delete from public.call_peers where who = v_user;
  delete from public.join_requests where from_user = v_user or auth_id = p_uid;
  delete from public.group_guests where auth_id = p_uid;

  update public.accounts a set friends = public._fr_del(a.friends, v_code)
   where public._has(a.friends, v_code);
  delete from public.nicknames where owner_user = v_user or friend_code = v_code;

  delete from public.stories where owner_code = v_code;
  delete from public.story_views where viewer_code = v_code;

  delete from public.game_wins where winner_code = v_code;
  update public.game_wins set opponent_code = null where opponent_code = v_code;
  delete from public.game_stats_settings where owner_code = v_code;

  delete from public.bb_best where owner_code = v_code;
  delete from public.bb_challenge_scores where player_code = v_code;
  delete from public.nearby_waits where code = v_code or target = v_code;
  delete from public.chat_timers
   where chat_id = 'saved_' || v_user
      or chat_id like v_like || '\_%'
      or chat_id like '%\_' || v_like
      or chat_id in (select 'group_' || s from public._solo_groups(v_user) s);

  delete from public.messages
   where from_user = v_user
      or chat_id = 'saved_' || v_user
      or chat_id like v_like || '\_%'
      or chat_id like '%\_' || v_like;

  delete from public.notify_log where auth_id = p_uid;
  delete from public.reset_codes where username = v_user;
  delete from public.user_wallet_ledger where u = v_user;
  delete from public.user_wallet where u = v_user;
  delete from public.account_private where "user" = v_user;
  delete from public.accounts where "user" = v_user;
  return v_user;
end $function$;

-- ------------------------------------------------------------------ who is who in a group call
-- A phone in a call goes by a name that it makes up. Here it says, signed in, which member that is, and once a minute that it is still there.
-- Kept while they are in the call, and for a day at most. Members of the group read it, and nobody else.
create table if not exists public.call_peers (
  group_id bigint not null references public.groups (id) on delete cascade,
  peer     text   not null check (char_length(peer) between 3 and 120),
  who      text   not null,
  at       timestamptz not null default now(),     -- came in
  seen     timestamptz not null default now(),     -- was there
  primary key (group_id, peer)
);
alter table public.call_peers enable row level security;
revoke all on public.call_peers from public, anon, authenticated;

create or replace function public._call_here(p_group bigint, p_but text default null) returns integer
language sql stable set search_path to 'public' as $function$
  select count(distinct c.who)::integer from public.call_peers c
   where c.group_id = p_group and c.who is distinct from p_but and c.seen > now() - interval '3 minutes'
$function$;

-- 'full': while everybody may speak, each phone has a line to every other one, and more than 16 of them cannot carry that. While only the speaker
-- does, they have a line to the teacher alone. Whoever manages always comes in.
create or replace function public.call_enter(p_gid text, p_peer text, p_on boolean default true) returns text
language plpgsql security definer set search_path to 'public' as $function$
declare v_who text := public.group_member_name(p_gid); g public.groups;
begin
  if v_who is null then raise exception 'not_allowed'; end if;
  select * into g from public.groups x where x.id::text = p_gid;
  if p_on and not public._grp_admin(g, v_who) and not exists (select 1 from public.call_peers c where c.group_id = g.id and c.who = v_who)
     and public._call_here(g.id) >= (case when g.rules ->> 'speak' = 'stage' then 30 else 16 end) then raise exception 'full'; end if;
  delete from public.call_peers c where c.group_id = g.id and ((c.who = v_who and (c.peer <> p_peer or not p_on)) or c.at < now() - interval '1 day');
  if p_on then
    insert into public.call_peers as c (group_id, peer, who) values (g.id, p_peer, v_who)
      on conflict (group_id, peer) do update set seen = now() where c.who = excluded.who;
    if not found then raise exception 'taken'; end if;
  end if;
  return v_who;
end $function$;

create or replace function public.call_people(p_gid text) returns table (peer text, who text, at timestamptz)
language sql stable security definer set search_path to 'public' as $function$
  select c.peer, c.who, c.at from public.call_peers c
   where c.group_id::text = p_gid and public.group_member_name(p_gid) is not null and c.at > now() - interval '1 day'
$function$;

-- How many are in the call now, for those who are not
create or replace function public.call_count(p_gid text) returns integer
language sql stable security definer set search_path to 'public' as $function$
  select case when public.group_member_name(p_gid) is null then 0 else public._call_here(p_gid::bigint) end
$function$;

-- ------------------------------------------------------------------ the alert of a message
-- From a guest it says the name that he gave, and which guest he is: "Abu Khalid (Guest 3)"
create or replace function public._guest_shown(g public.groups, v text) returns text
language sql immutable set search_path to 'public' as $function$
  select coalesce(nullif(g.guest_names ->> v, '') || ' (' || v || ')', v)
$function$;

CREATE OR REPLACE FUNCTION public.push_targets(p_mid bigint, p_key text)
 RETURNS TABLE(endpoint text, sub jsonb, chat text, sender text, group_name text, mention boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  m   public.messages;
  a   public.accounts;
  v_g public.groups;
  v_b text;
begin
  update public.push_log l set sent_at = now()
   where l.mid = p_mid and l.sent_at is null and l.at > now() - interval '10 minutes';
  if not found then return; end if;
  delete from public.push_log l where l.at < now() - interval '1 day';

  select * into m from public.messages x where x.id = p_mid;
  if not found then return; end if;
  select * into a from public.accounts x where x."user" = m.from_user;

  if m.chat_id like 'group\_%' then
    select * into v_g from public.groups x where x.id::text = substring(m.chat_id from 7);
    if not found then return; end if;
    return query
      select d.endpoint, d.sub, m.chat_id::text, public._push_name(t."user"::text, a, public._guest_shown(v_g, m.from_user::text)), v_g.name::text,
             (t."user"::text = any(coalesce(m.mentions, '{}'::text[])))
        from public.accounts t join public.push_devices d on d.auth_id = t.auth_id
       where (public._has(v_g.members, t."user"::text) or v_g.owner = t."user")
         and t."user" is distinct from m.from_user
         and public._push_ready(d, p_key)
         and (not public._push_muted(d.mutes, m.chat_id::text) or t."user"::text = any(coalesce(m.mentions, '{}'::text[])));
  else
    if a.code is null then return; end if;
    v_b := case when split_part(m.chat_id, '_', 1) = a.code then split_part(m.chat_id, '_', 2) else split_part(m.chat_id, '_', 1) end;
    if v_b = a.code or public.is_blocked_pair(a.code::text, v_b) then return; end if;
    return query
      select d.endpoint, d.sub, m.chat_id::text, public._push_name(t."user"::text, a, m.from_user::text), null::text, false
        from public.accounts t join public.push_devices d on d.auth_id = t.auth_id
       where t.code = v_b
         and public._push_ready(d, p_key) and not public._push_muted(d.mutes, m.chat_id::text);
  end if;
end $function$;

-- ------------------------------------------------------------------ nothing stays longer than it has to
create or replace function public.groups_sweep() returns void
language sql security definer set search_path to 'public' as $function$
  delete from public.join_requests j where (j.status = 'no' and j.created_at < now() - interval '1 day') or j.created_at < now() - interval '30 days';
  delete from public.call_peers c where c.at < now() - interval '1 day';
$function$;
select cron.unschedule('ourchat-groups') where exists (select 1 from cron.job where jobname = 'ourchat-groups');
select cron.schedule('ourchat-groups', '17 * * * *', 'select public.groups_sweep()');

-- ------------------------------------------------------------------ who may call what
revoke all on function public._grp_muted(public.groups, text), public._grp_write(public.groups, text), public._grp_heir(public.groups, text),
  public._grp_hold(text, boolean), public.messages_group_rules(), public.groups_sweep(), public._call_here(bigint, text),
  public._grp_let_in(public.groups, uuid, text), public._guest_says(text), public._guest_shown(public.groups, text), public.push_targets(bigint, text) from public, anon, authenticated;
revoke all on function public._grp_admin(public.groups, text), public._grp_clean(jsonb), public.group_can_end(text), public.group_may_delete(text, text) from public;
grant execute on function public._grp_admin(public.groups, text), public._grp_clean(jsonb) to authenticated;
grant execute on function public.group_can_end(text), public.group_may_delete(text, text) to anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['group_admin(text, text, boolean)', 'group_rules(text, jsonb)', 'group_speaker(text, text, boolean)', 'group_mute(text, text, integer)',
    'group_remove(text, text)', 'group_ask(text, text)', 'group_asks(text)', 'group_answer(text, bigint[], boolean)',
    'call_enter(text, text, boolean)', 'call_people(text)', 'call_count(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
