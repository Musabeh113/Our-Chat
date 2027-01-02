-- رسالة ترحيب في المجموعة.
-- يكتبها مدير، وتظهر في المجموعة كلما دخل أحد: «أهلًا {الاسم}…». {الاسم} أو {name} يصير اسم من دخل.
-- الرسالة من صاحب المجموعة ونوعها gwelcome: لا تنبيه للهواتف (messages_push لا يعرف هذا النوع)، والنسخ القديمة تعرضها كلامًا عاديًّا.
-- لا يكتب هذا النوع أحد من التطبيق (messages_extras_guard)، إلا هذا الترحيب من الخادم.
-- الشخص نفسه لا يُرحَّب به في المجموعة نفسها أكثر من مرة في اليوم، حتى لو خرج ودخل. ولا ترحيب في مكالمات الرابط.

create table if not exists public.group_welcome (
  group_id bigint primary key references public.groups(id) on delete cascade,
  on_     boolean not null default true,
  text    text not null default '' check (char_length(text) <= 300),
  by_user text,
  at      timestamptz not null default now()
);
alter table public.group_welcome enable row level security;
revoke all on public.group_welcome from anon, authenticated;

create table if not exists public.group_welcome_log (
  group_id bigint not null references public.groups(id) on delete cascade,
  member   text not null,
  at       timestamptz not null default now(),
  primary key (group_id, member)
);
alter table public.group_welcome_log enable row level security;
revoke all on public.group_welcome_log from anon, authenticated;

-- ما كتبه المدير، لأعضاء المجموعة
create or replace function public.group_welcome_get(p_gid text)
returns jsonb
language plpgsql stable security definer
set search_path to 'public'
as $function$
declare g public.groups; w public.group_welcome; v_me text := public.my_user();
begin
  select * into g from public.groups x where x.id::text = p_gid;
  if not found or v_me is null or not (public._has(g.members, v_me) or g.owner::text = v_me) then raise exception 'not_allowed'; end if;
  select * into w from public.group_welcome x where x.group_id = g.id;
  if not found then return jsonb_build_object('on', false, 'text', ''); end if;
  return jsonb_build_object('on', w.on_, 'text', w.text);
end $function$;

create or replace function public.group_welcome_set(p_gid text, p_on boolean, p_text text)
returns jsonb
language plpgsql security definer
set search_path to 'public'
as $function$
declare g public.groups; v text := btrim(regexp_replace(coalesce(p_text, ''), '[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g'));
begin
  g := public._grp_hold(p_gid, false);      -- a manager of this group, or an error
  if g.code like 'CALL-%' then raise exception 'not_allowed'; end if;
  if char_length(v) > 300 then raise exception 'too_long'; end if;
  if coalesce(p_on, false) and v = '' then raise exception 'empty'; end if;
  insert into public.group_welcome as x (group_id, on_, text, by_user, at)
  values (g.id, coalesce(p_on, false), v, public.my_user(), now())
  on conflict (group_id) do update set on_ = excluded.on_, text = excluded.text, by_user = excluded.by_user, at = now();
  return jsonb_build_object('on', coalesce(p_on, false), 'text', v);
end $function$;
revoke all on function public.group_welcome_get(text), public.group_welcome_set(text, boolean, text) from public, anon;
grant execute on function public.group_welcome_get(text), public.group_welcome_set(text, boolean, text) to authenticated;

-- من دخل الآن: الأسماء الجديدة في members
create or replace function public.groups_welcome()
returns trigger
language plpgsql security definer
set search_path to 'public'
as $function$
declare w public.group_welcome; v_new text[]; v_names text; v_text text;
begin
  if new.code like 'CALL-%' or (new.expires_at is not null and new.expires_at <= now()) then return null; end if;
  select * into w from public.group_welcome x where x.group_id = new.id;
  if not found or not w.on_ or btrim(w.text) = '' then return null; end if;
  select array_agg(t.m order by t.i) into v_new
    from unnest(coalesce(new.members, '{}'::text[])) with ordinality t(m, i)
   where t.m is not null and t.m is distinct from new.owner::text
     and not (t.m = any (coalesce(old.members, '{}'::text[])))
     and not exists (select 1 from public.group_welcome_log l where l.group_id = new.id and l.member = t.m and l.at > now() - interval '1 day');
  if v_new is null then return null; end if;
  insert into public.group_welcome_log (group_id, member, at) select new.id, m, now() from unnest(v_new) m
    on conflict (group_id, member) do update set at = now();
  select string_agg(coalesce(nullif(btrim(a.name), ''), public._guest_shown(new, t.m)), '، ' order by t.i) into v_names
    from unnest(v_new[1:5]) with ordinality t(m, i) left join public.accounts a on a."user"::text = t.m;
  if cardinality(v_new) > 5 then v_names := v_names || ' …'; end if;
  v_text := replace(replace(w.text, '{الاسم}', v_names), '{name}', v_names);
  if v_text = w.text then v_text := v_names || '، ' || w.text; end if;     -- no place for the name: it goes first
  perform set_config('ourchat.welcome', '1', true);
  insert into public.messages (chat_id, from_user, text, msg_type, delivered)
  values ('group_' || new.id, new.owner::text, left(v_text, 600), 'gwelcome', false);
  perform set_config('ourchat.welcome', '', true);
  return null;
exception when others then
  return null;   -- a welcome must never stop anybody from coming in
end $function$;
drop trigger if exists groups_welcome on public.groups;
create trigger groups_welcome after update of members on public.groups
  for each row execute function public.groups_welcome();

-- gwelcome: from the server only
create or replace function public.messages_extras_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_g public.groups; v_out text[];
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') then return new; end if;
  if new.msg_type in ('auto', 'evrem') then raise exception 'not_allowed'; end if;
  if new.msg_type = 'gwelcome' and coalesce(current_setting('ourchat.welcome', true), '') <> '1' then raise exception 'not_allowed'; end if;
  if new.mentions is null then return new; end if;
  if new.chat_id not like 'group\_%' then new.mentions := null; return new; end if;
  select * into v_g from public.groups g where g.id::text = substring(new.chat_id from 7);
  if not found then new.mentions := null; return new; end if;
  select array_agg(distinct u) into v_out
    from (select btrim(x) as u from unnest(new.mentions) as x limit 40) s
   where u <> '' and u is distinct from new.from_user
     and (public._has(v_g.members, u) or v_g.owner::text = u);
  new.mentions := case when v_out is null or cardinality(v_out) = 0 then null else v_out[1:20] end;
  return new;
end $function$;
