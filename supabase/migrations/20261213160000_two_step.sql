-- التحقق بخطوتين: كلمة مرور إضافية (مثل تيليجرام) تُطلب عند الدخول من جهاز جديد.
-- البرنامج لا يرسل كلمة المرور نفسها: يرسل بصمتها (PBKDF2 في الجهاز)، ونحفظ هنا bcrypt لتلك البصمة.
-- الجلسة التي لم تُدخل كلمة المرور لا ترى أي بيانات: my_user() و my_code() ترجعان فارغًا،
-- والدوال التي تستعمل auth.uid() مباشرة تستعمل الآن tfa_uid()، وكل جدول عليه شرط إضافي (restrictive).

create table if not exists public.account_tfa (
  auth_id uuid primary key references auth.users(id) on delete cascade,
  pass_hash text not null,
  hint text,
  fails integer not null default 0,
  locked_until timestamptz,
  reset_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.account_tfa enable row level security;
revoke all on public.account_tfa from anon, authenticated;

create table if not exists public.tfa_sessions (
  session_id uuid primary key,
  auth_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists tfa_sessions_auth on public.tfa_sessions(auth_id);
alter table public.tfa_sessions enable row level security;
revoke all on public.tfa_sessions from anon, authenticated;

create or replace function public._jwt_sid() returns uuid
language sql stable set search_path = public as $$
  select case when coalesce(auth.jwt() ->> 'session_id','') ~* '^[0-9a-f-]{36}$'
              then (auth.jwt() ->> 'session_id')::uuid end
$$;

-- صحيح إذا لم يفعّل صاحب الحساب التحقق بخطوتين، أو أدخل كلمة المرور في هذه الجلسة
create or replace function public.tfa_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is null
      or not exists (select 1 from public.account_tfa t where t.auth_id = auth.uid())
      or exists (select 1 from public.tfa_sessions s
                 where s.auth_id = auth.uid() and s.session_id = public._jwt_sid())
$$;
create or replace function public.tfa_uid() returns uuid
language sql stable security definer set search_path = public as $$
  select case when public.tfa_ok() then auth.uid() end
$$;

create or replace function public.my_user() returns text
language sql stable security definer set search_path = public as $$
  select "user"::text from public.accounts where auth_id = public.tfa_uid() limit 1
$$;
create or replace function public.my_code() returns text
language sql stable security definer set search_path = public as $$
  select code::text from public.accounts where auth_id = public.tfa_uid() limit 1
$$;

-- الدوال التي تستعمل auth.uid() مباشرة: نجعلها تستعمل tfa_uid()
do $$
declare r record; d text;
begin
  for r in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and p.proname in ('account_visible','add_friend','can_notify','can_ring','drop_e2e_link','end_my_session',
        'init_e2e_pub','my_account','my_friends','my_guest_name','my_sessions','put_e2e_box','remove_friend',
        'set_e2e_pub','story_visible','find_account_by_email','group_member_name','join_group_by_code',
        'leave_group','rt_topic_allowed','set_chat_timer','can_use_turn','get_bb_leaderboard')
  loop
    d := pg_get_functiondef(r.oid);
    if position('auth.uid()' in d) > 0 then
      execute replace(d, 'auth.uid()', 'public.tfa_uid()');
    end if;
  end loop;
end $$;

-- شرط إضافي على كل جدول محمي: لا قراءة ولا كتابة قبل كلمة المرور الإضافية
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('account_tfa','tfa_sessions')
  loop
    execute format('drop policy if exists tfa_gate on public.%I', r.relname);
    execute format('create policy tfa_gate on public.%I as restrictive for all to authenticated using ((select public.tfa_ok())) with check ((select public.tfa_ok()))', r.relname);
  end loop;
end $$;

-- ملفات الصور والصوت: نفس الشرط
drop policy if exists tfa_gate on storage.objects;
create policy tfa_gate on storage.objects as restrictive for all to authenticated
  using ((select public.tfa_ok())) with check ((select public.tfa_ok()));

-- حالة التحقق بخطوتين لهذه الجلسة
create or replace function public.tfa_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then jsonb_build_object('on', false, 'ok', true)
  else coalesce((
    select jsonb_build_object(
      'on', true,
      'ok', public.tfa_ok(),
      'hint', t.hint,
      'reset_at', t.reset_at,
      'wait', greatest(0, ceil(extract(epoch from (t.locked_until - now()))))::int)
    from public.account_tfa t where t.auth_id = auth.uid()),
    jsonb_build_object('on', false, 'ok', true)) end
$$;

-- إدخال كلمة المرور الإضافية: ٥ محاولات خاطئة ثم انتظار يتضاعف (حتى يوم)
create or replace function public.tfa_verify(p_pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t public.account_tfa; v_sid uuid := public._jwt_sid(); v_wait int;
begin
  if auth.uid() is null or v_sid is null then return jsonb_build_object('ok', false, 'err', 'no_session'); end if;
  select * into t from public.account_tfa where auth_id = auth.uid() for update;
  if not found then return jsonb_build_object('ok', true); end if;
  if t.locked_until is not null and t.locked_until > now() then
    return jsonb_build_object('ok', false, 'err', 'wait', 'wait', ceil(extract(epoch from (t.locked_until - now())))::int);
  end if;
  if p_pass is not null and length(p_pass) between 20 and 100 and crypt(p_pass, t.pass_hash) = t.pass_hash then
    update public.account_tfa set fails = 0, locked_until = null, reset_at = null, updated_at = now() where auth_id = auth.uid();
    delete from public.tfa_sessions where auth_id = auth.uid() and session_id not in (select id from auth.sessions where user_id = auth.uid());
    insert into public.tfa_sessions(session_id, auth_id) values (v_sid, auth.uid()) on conflict (session_id) do nothing;
    return jsonb_build_object('ok', true);
  end if;
  t.fails := t.fails + 1;
  if t.fails % 5 = 0 then
    v_wait := least(86400, 60 * power(2, least(10, t.fails / 5 - 1))::int);
    update public.account_tfa set fails = t.fails, locked_until = now() + make_interval(secs => v_wait), updated_at = now() where auth_id = auth.uid();
    return jsonb_build_object('ok', false, 'err', 'wait', 'wait', v_wait);
  end if;
  update public.account_tfa set fails = t.fails, updated_at = now() where auth_id = auth.uid();
  return jsonb_build_object('ok', false, 'err', 'wrong', 'left', 5 - t.fails % 5);
end $$;

-- تفعيلها أو تغييرها (من جلسة أدخلت كلمة المرور؛ والتغيير يحتاج كلمة المرور الحالية)
create or replace function public.tfa_set(p_new text, p_hint text, p_old text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t public.account_tfa; v_sid uuid := public._jwt_sid();
begin
  if auth.uid() is null or v_sid is null or not public.tfa_ok() then return jsonb_build_object('ok', false, 'err', 'no_session'); end if;
  if p_new is null or length(p_new) not between 20 and 100 then return jsonb_build_object('ok', false, 'err', 'bad'); end if;
  if exists (select 1 from auth.users u where u.id = auth.uid() and coalesce(u.is_anonymous, false)) then
    return jsonb_build_object('ok', false, 'err', 'guest');
  end if;
  select * into t from public.account_tfa where auth_id = auth.uid() for update;
  if found then
    if t.locked_until is not null and t.locked_until > now() then
      return jsonb_build_object('ok', false, 'err', 'wait', 'wait', ceil(extract(epoch from (t.locked_until - now())))::int);
    end if;
    if p_old is null or crypt(p_old, t.pass_hash) <> t.pass_hash then
      update public.account_tfa set fails = fails + 1,
        locked_until = case when (fails + 1) % 5 = 0 then now() + interval '1 minute' * power(2, least(10, (fails + 1) / 5 - 1)) else locked_until end
      where auth_id = auth.uid();
      return jsonb_build_object('ok', false, 'err', 'wrong');
    end if;
    update public.account_tfa set pass_hash = crypt(p_new, gen_salt('bf', 10)), hint = nullif(left(btrim(coalesce(p_hint,'')), 40), ''),
      fails = 0, locked_until = null, reset_at = null, updated_at = now() where auth_id = auth.uid();
  else
    insert into public.account_tfa(auth_id, pass_hash, hint)
    values (auth.uid(), crypt(p_new, gen_salt('bf', 10)), nullif(left(btrim(coalesce(p_hint,'')), 40), ''));
    delete from public.tfa_sessions where auth_id = auth.uid();
    -- عنوان التنبيهات المحفوظ قد يكون لجهاز آخر لم يُدخل كلمة المرور الإضافية؛ هذا الجهاز يسجّل نفسه من جديد
    update public.accounts set push_sub = null where auth_id = auth.uid();
  end if;
  insert into public.tfa_sessions(session_id, auth_id) values (v_sid, auth.uid()) on conflict (session_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- إيقافها: من جلسة أدخلت كلمة المرور، ومع كلمة المرور الحالية
create or replace function public.tfa_off(p_old text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t public.account_tfa;
begin
  if auth.uid() is null or not public.tfa_ok() then return jsonb_build_object('ok', false, 'err', 'no_session'); end if;
  select * into t from public.account_tfa where auth_id = auth.uid() for update;
  if not found then return jsonb_build_object('ok', true); end if;
  if t.locked_until is not null and t.locked_until > now() then
    return jsonb_build_object('ok', false, 'err', 'wait', 'wait', ceil(extract(epoch from (t.locked_until - now())))::int);
  end if;
  if p_old is null or crypt(p_old, t.pass_hash) <> t.pass_hash then
    update public.account_tfa set fails = fails + 1,
      locked_until = case when (fails + 1) % 5 = 0 then now() + interval '1 minute' * power(2, least(10, (fails + 1) / 5 - 1)) else locked_until end
    where auth_id = auth.uid();
    return jsonb_build_object('ok', false, 'err', 'wrong');
  end if;
  delete from public.account_tfa where auth_id = auth.uid();
  delete from public.tfa_sessions where auth_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- نسيت كلمة المرور الإضافية: تُلغى بعد ٧ أيام، وأي جهاز أدخلها يستطيع إيقاف الطلب
create or replace function public.tfa_reset_request() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'err', 'no_session'); end if;
  update public.account_tfa set reset_at = coalesce(reset_at, now() + interval '7 days'), updated_at = now()
    where auth_id = auth.uid() returning reset_at into v;
  return jsonb_build_object('ok', v is not null, 'reset_at', v);
end $$;
create or replace function public.tfa_reset_cancel() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.tfa_ok() then return jsonb_build_object('ok', false, 'err', 'no_session'); end if;
  update public.account_tfa set reset_at = null, updated_at = now() where auth_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.tfa_reset_finish() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'err', 'no_session'); end if;
  select reset_at into v from public.account_tfa where auth_id = auth.uid() for update;
  if v is null then return jsonb_build_object('ok', false, 'err', 'no_request'); end if;
  if v > now() then return jsonb_build_object('ok', false, 'err', 'not_yet', 'reset_at', v); end if;
  delete from public.account_tfa where auth_id = auth.uid() and reset_at is not null and reset_at <= now();
  if not found then return jsonb_build_object('ok', false, 'err', 'no_request'); end if;
  delete from public.tfa_sessions where auth_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._jwt_sid(), public.tfa_status(), public.tfa_verify(text), public.tfa_set(text,text,text),
  public.tfa_off(text), public.tfa_reset_request(), public.tfa_reset_cancel(), public.tfa_reset_finish() from public, anon;
grant execute on function public.tfa_status(), public.tfa_verify(text), public.tfa_set(text,text,text), public.tfa_off(text),
  public.tfa_reset_request(), public.tfa_reset_cancel(), public.tfa_reset_finish() to authenticated;
-- tfa_ok و tfa_uid تُستعملان داخل شروط الجداول، فيجب أن يقدر الجميع على تشغيلهما
grant execute on function public.tfa_ok(), public.tfa_uid(), public._jwt_sid() to anon, authenticated;

-- استرجاع كلمة المرور بالإيميل (من دالة الخادم فقط): يلغي كلمة المرور الإضافية ويُخرج كل الأجهزة،
-- حتى لا يستطيع من عرف كلمة المرور الأولى أن يقفل صاحب الحساب خارج حسابه.
create or replace function public.tfa_admin_email_reset(p_uid uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare had boolean;
begin
  if p_uid is null then return false; end if;
  delete from public.account_tfa where auth_id = p_uid;
  had := found;
  delete from public.tfa_sessions where auth_id = p_uid;
  delete from auth.sessions where user_id = p_uid;
  return had;
end $$;
revoke all on function public.tfa_admin_email_reset(uuid) from public, anon, authenticated;
grant execute on function public.tfa_admin_email_reset(uuid) to service_role;
