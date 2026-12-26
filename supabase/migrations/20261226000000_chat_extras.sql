-- ست إضافات للمحادثات: الرد الآلي، الإبلاغ، الرسائل المجدولة، الإشارة @ في المجموعات، مواعيد المجموعة، وتذكير الموعد.
-- لا شيء هنا يغيّر رسالة قديمة. كل الجداول الجديدة مقفلة، ولا يصل إليها التطبيق إلا عبر الدوال.
-- النسخ القديمة من التطبيق تبقى تعمل: الأعمدة الجديدة اختيارية، والأنواع الجديدة تظهر عندها ككلام عادي.

------------------------------------------------------------------------------------------------
-- 1. الإشارة @ في المجموعات: قائمة بمن أُشير إليهم، تُنظَّف عند الحفظ.
------------------------------------------------------------------------------------------------
alter table public.messages add column if not exists mentions text[];

-- قبل حفظ أي رسالة من التطبيق: الإشارة في المجموعات فقط ولأعضائها فقط، وعشرون على الأكثر.
-- والأنواع التي يكتبها الخادم وحده (auto و evrem) لا يرسلها أحد بنفسه.
create or replace function public.messages_extras_guard()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare v_g public.groups; v_out text[];
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') then return new; end if;
  if new.msg_type in ('auto', 'evrem') then raise exception 'not_allowed'; end if;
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
drop trigger if exists messages_extras_guard on public.messages;
create trigger messages_extras_guard before insert on public.messages
  for each row execute function public.messages_extras_guard();

-- من أُشير إليه يصله التنبيه حتى لو كتم المجموعة. (العمود mention جديد، والدالة notify القديمة تتجاهله.)
drop function if exists public.push_targets(bigint, text);
create function public.push_targets(p_mid bigint, p_key text)
returns table(endpoint text, sub jsonb, chat text, sender text, group_name text, mention boolean)
language plpgsql security definer set search_path to 'public'
as $function$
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
      select d.endpoint, d.sub, m.chat_id::text, public._push_name(t."user"::text, a, m.from_user::text), v_g.name::text,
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
revoke all on function public.push_targets(bigint, text) from public, anon, authenticated;

-- التنبيه: الرد الآلي وتذكير الموعد لهما تنبيه أيضًا، والرسالة التي فيها إشارة لا تُدمج مع ما قبلها.
create or replace function public.messages_push()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if coalesce(new.msg_type, 'text') not in ('text', 'story_reply', 'image', 'video', 'voice', 'file', 'location', 'checklist', 'poll', 'ax', 'auto', 'evrem')
     or new.chat_id like 'saved\_%'
     or not exists (select 1 from public.push_devices) then
    return null;
  end if;
  -- several messages in one breath are one alert
  if new.mentions is null and exists (select 1 from public.push_log l
              where l.at > now() - interval '3 seconds' and l.chat_id = new.chat_id and l.from_user = new.from_user) then
    return null;
  end if;
  insert into public.push_log (mid, chat_id, from_user) values (new.id, new.chat_id, new.from_user) on conflict (mid) do nothing;
  perform net.http_post(
    url := 'https://ssernjzfqktyeatnwvwa.supabase.co/functions/v1/notify',
    body := jsonb_build_object('mid', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000);
  return null;
exception when others then
  return null;   -- an alert must never stop a message
end $function$;

------------------------------------------------------------------------------------------------
-- 2. الرد الآلي: رسالة غياب، وترحيب بمن يراسلك أول مرة. في المحادثات الثنائية فقط.
--    الخادم يكتبه بنفسه لأن التطبيق قد يكون مغلقًا، لذلك لا يُشفَّر، ويظهر عليه «رد آلي».
------------------------------------------------------------------------------------------------
create table if not exists public.auto_replies (
  owner      text primary key,
  away_on    boolean not null default false,
  away_text  text not null default '',
  away_from  smallint,            -- دقائق من بداية اليوم، أو null = طوال الوقت
  away_to    smallint,
  away_until timestamptz,         -- يتوقف وحده بعد هذا الوقت
  tz         text not null default 'Asia/Dubai',
  greet_on   boolean not null default false,
  greet_text text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.auto_replies enable row level security;
revoke all on public.auto_replies from anon, authenticated;

create table if not exists public.auto_reply_log (
  owner   text not null,
  chat_id text not null,
  kind    text not null,           -- away | greet
  at      timestamptz not null default now(),
  primary key (owner, chat_id, kind)
);
alter table public.auto_reply_log enable row level security;
revoke all on public.auto_reply_log from anon, authenticated;

create or replace function public.auto_reply_get()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); r public.auto_replies;
begin
  if v_me is null then raise exception 'not_allowed'; end if;
  select * into r from public.auto_replies x where x.owner = v_me;
  if not found then return jsonb_build_object('away_on', false, 'greet_on', false, 'away_text', '', 'greet_text', ''); end if;
  return jsonb_build_object('away_on', r.away_on, 'away_text', r.away_text, 'away_from', r.away_from, 'away_to', r.away_to,
    'away_until', r.away_until, 'tz', r.tz, 'greet_on', r.greet_on, 'greet_text', r.greet_text);
end $function$;

create or replace function public.auto_reply_set(p_away_on boolean, p_away_text text, p_away_from int, p_away_to int,
  p_away_until timestamptz, p_tz text, p_greet_on boolean, p_greet_text text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_away text := btrim(coalesce(p_away_text, '')); v_greet text := btrim(coalesce(p_greet_text, ''));
        v_tz text := coalesce(nullif(btrim(p_tz), ''), 'Asia/Dubai');
begin
  if v_me is null then raise exception 'not_allowed'; end if;
  if char_length(v_away) > 500 or char_length(v_greet) > 500 then raise exception 'too_long'; end if;
  if coalesce(p_away_on, false) and v_away = '' then raise exception 'empty'; end if;
  if coalesce(p_greet_on, false) and v_greet = '' then raise exception 'empty'; end if;
  if (p_away_from is null) <> (p_away_to is null) or p_away_from not between 0 and 1439 or p_away_to not between 0 and 1439 then raise exception 'bad_time'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'Asia/Dubai'; end if;
  insert into public.auto_replies as x (owner, away_on, away_text, away_from, away_to, away_until, tz, greet_on, greet_text, updated_at)
  values (v_me, coalesce(p_away_on, false), v_away, p_away_from, p_away_to, p_away_until, v_tz, coalesce(p_greet_on, false), v_greet, now())
  on conflict (owner) do update set away_on = excluded.away_on, away_text = excluded.away_text, away_from = excluded.away_from,
    away_to = excluded.away_to, away_until = excluded.away_until, tz = excluded.tz, greet_on = excluded.greet_on,
    greet_text = excluded.greet_text, updated_at = now();
  -- a new away message is said again to everyone
  delete from public.auto_reply_log l where l.owner = v_me and l.kind = 'away';
  return public.auto_reply_get();
end $function$;

-- هل وقت الغياب الآن؟
create or replace function public._away_now(r public.auto_replies)
returns boolean
language plpgsql stable set search_path to 'public'
as $function$
declare v_min int;
begin
  if not r.away_on or r.away_text = '' then return false; end if;
  if r.away_until is not null and r.away_until < now() then return false; end if;
  if r.away_from is null then return true; end if;
  v_min := extract(hour from (now() at time zone r.tz))::int * 60 + extract(minute from (now() at time zone r.tz))::int;
  if r.away_from <= r.away_to then return v_min >= r.away_from and v_min < r.away_to; end if;
  return v_min >= r.away_from or v_min < r.away_to;     -- across midnight, like 23:00 to 07:00
exception when others then return false;
end $function$;

create or replace function public.messages_auto_reply()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare a public.accounts; t public.accounts; r public.auto_replies; v_other text; v_kind text; v_text text;
begin
  if coalesce(new.msg_type, 'text') not in ('text', 'story_reply', 'image', 'video', 'voice', 'file', 'location', 'checklist', 'ax')
     or new.chat_id like 'group\_%' or new.chat_id like 'saved\_%' then return null; end if;
  if not exists (select 1 from public.auto_replies x where x.away_on or x.greet_on) then return null; end if;
  select * into a from public.accounts x where x."user" = new.from_user;
  if not found or a.code is null then return null; end if;
  v_other := case when split_part(new.chat_id, '_', 1) = a.code then split_part(new.chat_id, '_', 2) else split_part(new.chat_id, '_', 1) end;
  if v_other = a.code or v_other = '' then return null; end if;
  select * into t from public.accounts x where x.code = v_other;
  if not found then return null; end if;
  select * into r from public.auto_replies x where x.owner = t."user"::text;
  if not found or public.is_blocked_pair(a.code::text, v_other) then return null; end if;

  if r.greet_on and r.greet_text <> ''
     and not exists (select 1 from public.auto_reply_log l where l.owner = r.owner and l.chat_id = new.chat_id and l.kind = 'greet')
     and not exists (select 1 from public.messages m where m.chat_id = new.chat_id and m.from_user = new.from_user and m.id <> new.id) then
    v_kind := 'greet'; v_text := r.greet_text;
  elsif public._away_now(r)
     and not exists (select 1 from public.auto_reply_log l where l.owner = r.owner and l.chat_id = new.chat_id
                      and l.kind = 'away' and l.at > now() - interval '6 hours') then
    v_kind := 'away'; v_text := r.away_text;
  else
    return null;
  end if;
  -- they answered by hand a moment ago: no need for the machine
  if exists (select 1 from public.messages m where m.chat_id = new.chat_id and m.from_user = r.owner
              and m.msg_type is distinct from 'auto' and m.created_at > now() - interval '5 minutes') then return null; end if;

  insert into public.auto_reply_log (owner, chat_id, kind, at) values (r.owner, new.chat_id, v_kind, now())
    on conflict (owner, chat_id, kind) do update set at = now();
  if v_kind = 'greet' then
    insert into public.auto_reply_log (owner, chat_id, kind, at) values (r.owner, new.chat_id, 'away', now())
      on conflict (owner, chat_id, kind) do update set at = now();
  end if;
  insert into public.messages (chat_id, from_user, text, msg_type, delivered)
  values (new.chat_id, r.owner, v_text, 'auto', false);
  return null;
exception when others then
  return null;   -- a reply must never stop the message it answers
end $function$;
drop trigger if exists messages_auto_reply on public.messages;
create trigger messages_auto_reply after insert on public.messages
  for each row execute function public.messages_auto_reply();

------------------------------------------------------------------------------------------------
-- 3. الإبلاغ عن رسالة أو شخص. يراه صاحب التطبيق في جدول reports.
--    في المحادثة المشفرة يرسل جهاز المبلِّغ نص الرسالة بنفسه (excerpt)، ويُقال له ذلك قبل الإرسال.
------------------------------------------------------------------------------------------------
create table if not exists public.reports (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  reporter    text not null,
  target_user text,
  chat_id     text,
  message_id  bigint,
  reason      text not null,
  note        text,
  excerpt     text,
  status      text not null default 'new'
);
create index if not exists reports_reporter_at on public.reports (reporter, at desc);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

create or replace function public.report_abuse(p_chat text, p_mid bigint, p_target_code text, p_reason text, p_note text, p_excerpt text)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_code text := public.my_code(); v_target text; v_id bigint; m public.messages;
begin
  if v_me is null then raise exception 'not_allowed'; end if;
  if p_reason not in ('spam', 'abuse', 'sexual', 'danger', 'scam', 'other') then raise exception 'bad_reason'; end if;
  if (select count(*) from public.reports r where r.reporter = v_me and r.at > now() - interval '1 day') >= 20 then
    raise exception 'too_many';
  end if;
  if p_chat is not null and not public.chat_allowed(p_chat, v_me, v_code) then raise exception 'not_allowed'; end if;
  if p_mid is not null then
    select * into m from public.messages x where x.id = p_mid and x.chat_id = p_chat;
    if not found then raise exception 'not_found'; end if;
    v_target := m.from_user;
  elsif p_target_code is not null then
    select x."user" into v_target from public.accounts x where x.code = p_target_code;
    if v_target is null then raise exception 'not_found'; end if;
  else
    raise exception 'bad_request';
  end if;
  if v_target = v_me then raise exception 'not_allowed'; end if;
  insert into public.reports (reporter, target_user, chat_id, message_id, reason, note, excerpt)
  values (v_me, v_target, p_chat, p_mid, p_reason, left(btrim(coalesce(p_note, '')), 500), left(coalesce(p_excerpt, ''), 3000))
  returning id into v_id;
  return v_id;
end $function$;

------------------------------------------------------------------------------------------------
-- 4. الرسائل المجدولة: تُكتب الآن وتُرسَل في وقتها، ويمكن أن تتكرر.
--    في المحادثة المشفرة يُقفل الجهاز الكلام قبل حفظه هنا، فالخادم لا يقرؤه.
------------------------------------------------------------------------------------------------
create table if not exists public.scheduled_msgs (
  id         bigserial primary key,
  owner      text not null,
  chat_id    text not null,
  text       text not null,
  preview    text,                  -- كلمات قليلة يراها صاحبها فقط في قائمته، مقفلة مثل الرسالة إن كانت مقفلة
  send_at    timestamptz not null,
  repeat     text not null default 'none' check (repeat in ('none', 'daily', 'weekly')),
  mentions   text[],
  created_at timestamptz not null default now()
);
create index if not exists scheduled_msgs_due on public.scheduled_msgs (send_at);
create index if not exists scheduled_msgs_owner on public.scheduled_msgs (owner, chat_id);
alter table public.scheduled_msgs enable row level security;
revoke all on public.scheduled_msgs from anon, authenticated;

create or replace function public.sched_add(p_chat text, p_text text, p_preview text, p_at timestamptz, p_repeat text, p_mentions text[])
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_id bigint;
begin
  if v_me is null or not public.chat_allowed(p_chat, v_me, public.my_code()) or p_chat like 'saved\_%' then raise exception 'not_allowed'; end if;
  if p_chat not like 'group\_%' and split_part(p_chat, '_', 3) <> '' then raise exception 'not_allowed'; end if;
  if coalesce(btrim(p_text), '') = '' or char_length(p_text) > 12000 or char_length(coalesce(p_preview, '')) > 2000 then raise exception 'bad_text'; end if;
  if p_at is null or p_at < now() + interval '30 seconds' or p_at > now() + interval '366 days' then raise exception 'bad_time'; end if;
  if coalesce(p_repeat, 'none') not in ('none', 'daily', 'weekly') then raise exception 'bad_repeat'; end if;
  if (select count(*) from public.scheduled_msgs s where s.owner = v_me) >= 50 then raise exception 'too_many'; end if;
  insert into public.scheduled_msgs (owner, chat_id, text, preview, send_at, repeat, mentions)
  values (v_me, p_chat, p_text, p_preview, p_at, coalesce(p_repeat, 'none'), case when p_chat like 'group\_%' then p_mentions end)
  returning id into v_id;
  return v_id;
end $function$;

create or replace function public.sched_list(p_chat text)
returns table(id bigint, chat_id text, text text, preview text, send_at timestamptz, repeat text)
language sql stable security definer set search_path to 'public'
as $function$
  select s.id, s.chat_id, s.text, s.preview, s.send_at, s.repeat from public.scheduled_msgs s
   where s.owner = public.my_user() and (p_chat is null or s.chat_id = p_chat)
   order by s.send_at limit 100
$function$;

create or replace function public.sched_del(p_id bigint)
returns boolean
language plpgsql security definer set search_path to 'public'
as $function$
begin
  delete from public.scheduled_msgs s where s.id = p_id and s.owner = public.my_user();
  return found;
end $function$;

-- يعمل كل دقيقة: يرسل ما حان وقته، ويذكّر بالمواعيد التي تبدأ بعد ساعة.
create table if not exists public.event_reminded (mid bigint primary key, at timestamptz not null default now());
alter table public.event_reminded enable row level security;
revoke all on public.event_reminded from anon, authenticated;

create or replace function public.sched_run()
returns int
language plpgsql security definer set search_path to 'public'
as $function$
declare s public.scheduled_msgs; a public.accounts; v_g public.groups; v_other text; v_ok boolean; n int := 0; e record;
begin
  for s in select * from public.scheduled_msgs x where x.send_at <= now() order by x.send_at limit 200 for update skip locked loop
    v_ok := false;
    select * into a from public.accounts x where x."user" = s.owner;
    if found then
      if s.chat_id like 'group\_%' then
        select * into v_g from public.groups g where g.id::text = substring(s.chat_id from 7);
        v_ok := found and (public._has(v_g.members, s.owner) or v_g.owner::text = s.owner);
      elsif a.code is not null and (split_part(s.chat_id, '_', 1) = a.code or split_part(s.chat_id, '_', 2) = a.code) then
        v_other := case when split_part(s.chat_id, '_', 1) = a.code then split_part(s.chat_id, '_', 2) else split_part(s.chat_id, '_', 1) end;
        v_ok := v_other <> '' and not public.is_blocked_pair(a.code::text, v_other)
          and (public._has(a.friends, v_other) or exists (
                select 1 from public.accounts t, public.groups g where t.code = v_other
                   and (public._has(g.members, a."user"::text) or g.owner::text = a."user"::text)
                   and (public._has(g.members, t."user"::text) or g.owner::text = t."user"::text)));
      end if;
    end if;
    if v_ok and s.send_at > now() - interval '1 day' then
      begin
        insert into public.messages (chat_id, from_user, text, msg_type, delivered, mentions)
        values (s.chat_id, s.owner, s.text, 'text', false, s.mentions);
        n := n + 1;
      exception when others then v_ok := false;
      end;
    end if;
    if v_ok and s.repeat <> 'none' then
      update public.scheduled_msgs x set send_at = s.send_at
        + (case when s.repeat = 'daily' then interval '1 day' else interval '7 days' end)
          * greatest(1, ceil(extract(epoch from (now() - s.send_at)) / extract(epoch from case when s.repeat = 'daily' then interval '1 day' else interval '7 days' end)))
       where x.id = s.id;
    else
      delete from public.scheduled_msgs x where x.id = s.id;
    end if;
  end loop;

  -- مواعيد المجموعة: تذكير قبل ساعة تقريبًا، مرة واحدة، لمن يبدأ موعده بعد أكثر من ساعة من إنشائه
  for e in select m.id, m.chat_id, m.from_user, m.poll from public.messages m
            where m.msg_type = 'poll' and m.poll ? 'ev' and m.chat_id like 'group\_%'
              and not coalesce((m.poll->>'closed')::boolean, false)
              and (m.expires_at is null or m.expires_at > now())
              and (m.poll->'ev'->>'at')::timestamptz between now() and now() + interval '60 minutes'
              and (m.poll->'ev'->>'at')::timestamptz > m.created_at + interval '70 minutes'
              and m.created_at > now() - interval '400 days'
              and not exists (select 1 from public.event_reminded r where r.mid = m.id)
            limit 100 loop
    insert into public.event_reminded (mid) values (e.id) on conflict do nothing;
    begin
      insert into public.messages (chat_id, from_user, text, msg_type, delivered)
      values (e.chat_id, e.from_user, '⏰ ' || (e.poll->>'q') || E'\n' || (e.poll->'ev'->>'at') || E'\n' || e.id::text, 'evrem', false);
    exception when others then null;
    end;
  end loop;
  delete from public.event_reminded r where r.at < now() - interval '30 days';
  return n;
end $function$;
revoke all on function public.sched_run() from public, anon, authenticated;

------------------------------------------------------------------------------------------------
-- 5. مواعيد المجموعة: تصويت فيه موعد (ev). النسخ القديمة من التطبيق تراه تصويتًا عاديًا.
------------------------------------------------------------------------------------------------
create or replace function public._poll_clean(p jsonb)
returns jsonb
language plpgsql immutable set search_path to 'public'
as $function$
declare v_q text; v_o jsonb := '[]'::jsonb; v_t text; v_seen text[] := '{}'; v_ev jsonb; v_at timestamptz; v_end timestamptz; v_out jsonb;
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
  v_out := jsonb_build_object('q', v_q, 'o', v_o, 'm', coalesce((p->>'m')::boolean, false));
  if jsonb_typeof(p->'ev') = 'object' then
    v_at := (p->'ev'->>'at')::timestamptz;
    if v_at is null then return null; end if;
    v_ev := jsonb_build_object('at', to_char(v_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
    if coalesce(p->'ev'->>'end', '') <> '' then
      v_end := (p->'ev'->>'end')::timestamptz;
      if v_end > v_at then v_ev := v_ev || jsonb_build_object('end', to_char(v_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')); end if;
    end if;
    if char_length(btrim(coalesce(p->'ev'->>'place', ''))) between 1 and 150 then
      v_ev := v_ev || jsonb_build_object('place', btrim(p->'ev'->>'place'));
    end if;
    if char_length(btrim(coalesce(p->'ev'->>'note', ''))) between 1 and 500 then
      v_ev := v_ev || jsonb_build_object('note', btrim(p->'ev'->>'note'));
    end if;
    v_out := v_out || jsonb_build_object('ev', v_ev);
  end if;
  return v_out;
exception when others then return null;
end $function$;

------------------------------------------------------------------------------------------------
-- الصلاحيات والجدولة
------------------------------------------------------------------------------------------------
revoke all on function public.auto_reply_get() from public, anon;
revoke all on function public.auto_reply_set(boolean, text, int, int, timestamptz, text, boolean, text) from public, anon;
revoke all on function public.report_abuse(text, bigint, text, text, text, text) from public, anon;
revoke all on function public.sched_add(text, text, text, timestamptz, text, text[]) from public, anon;
revoke all on function public.sched_list(text) from public, anon;
revoke all on function public.sched_del(bigint) from public, anon;
grant execute on function public.auto_reply_get() to authenticated;
grant execute on function public.auto_reply_set(boolean, text, int, int, timestamptz, text, boolean, text) to authenticated;
grant execute on function public.report_abuse(text, bigint, text, text, text, text) to authenticated;
grant execute on function public.sched_add(text, text, text, timestamptz, text, text[]) to authenticated;
grant execute on function public.sched_list(text) to authenticated;
grant execute on function public.sched_del(bigint) to authenticated;
revoke all on function public.messages_extras_guard() from public, anon, authenticated;
revoke all on function public.messages_auto_reply() from public, anon, authenticated;
revoke all on function public._away_now(public.auto_replies) from public, anon, authenticated;

select cron.unschedule('ourchat-sched') where exists (select 1 from cron.job where jobname = 'ourchat-sched');
select cron.schedule('ourchat-sched', '* * * * *', 'select public.sched_run()');
