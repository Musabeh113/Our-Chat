------------------------------------------------------------------------------------------------
-- صفحة البلاغات للمشرف (v140)
--   1. admins: من هو المشرف. الخادم وحده يقرر، ولا يكفي أن يقول البرنامج ذلك.
--   2. account_bans: إيقاف حساب مؤقتًا أو نهائيًا. الموقوف لا يرسل رسائل، ولا ينشر حالة، ولا ينشئ مجموعة.
--   3. my_status(): سؤال صغير واحد عند فتح البرنامج: هل أنا مشرف؟ هل حسابي موقوف؟
--   4. دوال المشرف: قائمة البلاغات، تمت المراجعة، حذف الرسالة المبلَّغ عنها، الإيقاف ورفعه.
--      كلها تتحقق من is_admin() في الخادم. المشرف لا يرى إلا المقتطف الذي أرسله المبلِّغ.
--   5. تنبيه للمشرف عند كل بلاغ جديد (supabase/functions/notify: { report }).
-- المشرف نفسه لا يُكتب هنا (المشروع عام): يُضاف بسطر في قاعدة البيانات.
-- البرامج القديمة تبقى تعمل: report_abuse لم يتغير، والأعمدة الجديدة لها قيم تلقائية.
------------------------------------------------------------------------------------------------

create table if not exists public.admins (
  "user" text primary key,
  at     timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create table if not exists public.account_bans (
  "user"  text primary key,
  until   timestamptz,                -- null = نهائي
  reason  text,
  by_user text,
  at      timestamptz not null default now()
);
alter table public.account_bans enable row level security;
revoke all on public.account_bans from anon, authenticated;

alter table public.reports add column if not exists handled_at timestamptz;
alter table public.reports add column if not exists handled_by text;
alter table public.reports add column if not exists action     text;
alter table public.reports add column if not exists alerted_at timestamptz;
create index if not exists reports_status_at on public.reports (status, at desc);
create index if not exists reports_target on public.reports (target_user);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select exists (select 1 from public.admins a where a."user" = public.my_user())
$function$;

create or replace function public.is_banned(p_user text)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select p_user is not null and exists (
    select 1 from public.account_bans b where b."user" = p_user and (b.until is null or b.until > now()))
$function$;

-- للسياسات: هل الداخل الآن موقوف؟ (لا يكشف حال غيره)
create or replace function public.me_banned()
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select public.is_banned(public.my_user())
$function$;

-- سؤال واحد صغير لكل حساب عند فتح البرنامج
create or replace function public.my_status()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); b public.account_bans; v_admin boolean;
begin
  if v_me is null then return jsonb_build_object('admin', false); end if;
  v_admin := exists (select 1 from public.admins a where a."user" = v_me);
  select * into b from public.account_bans x where x."user" = v_me and (x.until is null or x.until > now());
  return jsonb_build_object(
    'admin', v_admin,
    'open', case when v_admin then (select count(*) from public.reports r where r.status = 'new') end,
    'ban', case when b."user" is not null then jsonb_build_object('until', b.until) end);
end $function$;

-- الموقوف لا يرسل. يعمل في كل طريق: البرنامج، والرسائل المجدولة، والرد الآلي.
-- تذكير موعد المجموعة يبقى (هو للمجموعة)، وكذلك ملاحظات الشخص لنفسه.
create or replace function public.messages_ban_guard()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if coalesce(new.msg_type, 'text') = 'evrem' or new.chat_id like 'saved\_%' then return new; end if;
  if new.chat_id like 'group\_%' and exists (select 1 from public.group_guests gg
       where gg.group_id = substring(new.chat_id from 7) and gg.name = new.from_user) then
    return new;     -- ضيف المجموعة ليس حسابًا
  end if;
  if public.is_banned(new.from_user) then raise exception 'account_suspended'; end if;
  return new;
end $function$;
drop trigger if exists messages_ban_guard on public.messages;
create trigger messages_ban_guard before insert on public.messages
  for each row execute function public.messages_ban_guard();

drop policy if exists not_banned on public.stories;
create policy not_banned on public.stories as restrictive for insert to authenticated
  with check (not (select public.me_banned()));
drop policy if exists not_banned on public.groups;
create policy not_banned on public.groups as restrictive for insert to authenticated
  with check (not (select public.me_banned()));

-- قائمة البلاغات: الجديدة أولًا
create or replace function public.admin_reports(p_limit int default 100)
returns table (id bigint, at timestamptz, status text, reason text, note text, excerpt text, chat_id text, message_id bigint,
               msg_exists boolean, action text, handled_at timestamptz,
               reporter text, reporter_name text, reporter_code text,
               target text, target_name text, target_code text, target_reports bigint, target_ban_until timestamptz, target_banned boolean)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  return query
    select r.id, r.at, r.status, r.reason, r.note, r.excerpt, r.chat_id, r.message_id,
           (r.message_id is not null and exists (select 1 from public.messages m where m.id = r.message_id and m.chat_id = r.chat_id)),
           r.action, r.handled_at,
           r.reporter, ra.name::text, ra.code::text,
           r.target_user, ta.name::text, ta.code::text,
           (select count(*) from public.reports x where x.target_user = r.target_user),
           b.until, (b."user" is not null)
      from public.reports r
      left join public.accounts ra on ra."user" = r.reporter
      left join public.accounts ta on ta."user" = r.target_user
      left join public.account_bans b on b."user" = r.target_user and (b.until is null or b.until > now())
     order by (r.status = 'new') desc, r.at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 300);
end $function$;

create or replace function public.admin_report_done(p_id bigint, p_open boolean default false)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  update public.reports r
     set status = case when p_open then 'new' else 'reviewed' end,
         handled_at = case when p_open then null else now() end,
         handled_by = case when p_open then null else public.my_user() end,
         action = case when p_open then null else coalesce(r.action, 'reviewed') end
   where r.id = p_id;
  if not found then raise exception 'not_found'; end if;
end $function$;

-- حذف الرسالة التي في البلاغ فقط، لا أي رسالة أخرى
create or replace function public.admin_delete_reported(p_id bigint)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare r public.reports;
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  select * into r from public.reports x where x.id = p_id;
  if not found or r.message_id is null then raise exception 'not_found'; end if;
  delete from public.messages m where m.id = r.message_id and m.chat_id = r.chat_id;
  update public.reports x set status = 'reviewed', handled_at = now(), handled_by = public.my_user(), action = 'deleted'
   where x.message_id = r.message_id and x.chat_id is not distinct from r.chat_id;
end $function$;

-- p_days: 1 أو 7 أو 30، أو null للإيقاف النهائي
create or replace function public.admin_ban(p_id bigint, p_days int)
returns timestamptz
language plpgsql security definer set search_path to 'public'
as $function$
declare r public.reports; v_until timestamptz;
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  if p_days is not null and p_days not in (1, 7, 30) then raise exception 'bad_request'; end if;
  select * into r from public.reports x where x.id = p_id;
  if not found or r.target_user is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.admins a where a."user" = r.target_user) then raise exception 'not_allowed'; end if;
  v_until := case when p_days is null then null else now() + make_interval(days => p_days) end;
  insert into public.account_bans ("user", until, reason, by_user)
  values (r.target_user, v_until, r.reason, public.my_user())
  on conflict ("user") do update set until = excluded.until, reason = excluded.reason, by_user = excluded.by_user, at = now();
  update public.reports x set status = 'reviewed', handled_at = now(), handled_by = public.my_user(),
         action = case when p_days is null then 'banned' else 'suspended_' || p_days end
   where x.id = p_id;
  return v_until;
end $function$;

create or replace function public.admin_unban(p_id bigint)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare r public.reports;
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  select * into r from public.reports x where x.id = p_id;
  if not found or r.target_user is null then raise exception 'not_found'; end if;
  delete from public.account_bans b where b."user" = r.target_user;
  update public.reports x set action = 'unbanned', handled_at = now(), handled_by = public.my_user() where x.id = p_id;
end $function$;

-- تنبيه للمشرف عند بلاغ جديد
create or replace function public.reports_push()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not exists (select 1 from public.admins) then return null; end if;
  perform net.http_post(
    url := 'https://ssernjzfqktyeatnwvwa.supabase.co/functions/v1/notify',
    body := jsonb_build_object('report', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000);
  return null;
exception when others then
  return null;
end $function$;
drop trigger if exists reports_push on public.reports;
create trigger reports_push after insert on public.reports
  for each row execute function public.reports_push();

-- لمن يذهب التنبيه: أجهزة المشرفين، مرة واحدة لكل بلاغ
create or replace function public.push_report_targets(p_id bigint, p_key text)
returns table (endpoint text, sub jsonb, open bigint)
language plpgsql security definer set search_path to 'public'
as $function$
begin
  update public.reports r set alerted_at = now()
   where r.id = p_id and r.alerted_at is null and r.at > now() - interval '10 minutes';
  if not found then return; end if;
  return query
    select d.endpoint, d.sub, (select count(*) from public.reports x where x.status = 'new')
      from public.admins a
      join public.accounts t on t."user" = a."user"
      join public.push_devices d on d.auth_id = t.auth_id
     where public._push_ready(d, p_key);
end $function$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_banned(text) from public, anon, authenticated;
revoke all on function public.my_status() from public, anon;
revoke all on function public.me_banned() from public, anon;
revoke all on function public.messages_ban_guard() from public, anon, authenticated;
revoke all on function public.admin_reports(int) from public, anon;
revoke all on function public.admin_report_done(bigint, boolean) from public, anon;
revoke all on function public.admin_delete_reported(bigint) from public, anon;
revoke all on function public.admin_ban(bigint, int) from public, anon;
revoke all on function public.admin_unban(bigint) from public, anon;
revoke all on function public.reports_push() from public, anon, authenticated;
revoke all on function public.push_report_targets(bigint, text) from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_status() to authenticated;
grant execute on function public.me_banned() to authenticated;
grant execute on function public.admin_reports(int) to authenticated;
grant execute on function public.admin_report_done(bigint, boolean) to authenticated;
grant execute on function public.admin_delete_reported(bigint) to authenticated;
grant execute on function public.admin_ban(bigint, int) to authenticated;
grant execute on function public.admin_unban(bigint) to authenticated;
grant execute on function public.push_report_targets(bigint, text) to service_role;
