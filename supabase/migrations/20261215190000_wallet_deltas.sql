-- محفظة النجوم: الخادم هو المرجع (المرحلة الثانية)
-- في المرحلة الأولى كان كل جهاز يرفع "رصيده الكامل" ويأخذ الخادم الأكبر،
-- فيرجع رصيد مصروف من جهاز آخر، أو يمسح جهازٌ فشل تحميله الرصيدَ الحقيقي.
-- الآن: كل كسب أو صرف يُرسَل كفرق (+/-) إلى wallet_add، ويطبّقه الخادم ذرّيًا
-- ويرفض الصرف إن لم يكفِ الرصيد. لكل عملية معرّف (op) فلا تُحسب مرّتين عند
-- إعادة الإرسال، ومعرّف المهمة يمنع استلام جائزة المهمة نفسها من جهازين.
-- wallet_put لم يعد يغيّر النجوم أبدًا، ويدمج الإطارات والمهام بدل الكتابة فوقها.

-- الجداول موجودة على الخادم من المرحلة الأولى؛ نكتبها هنا كي تكون في المستودع.
create table if not exists public.user_wallet(
  u text primary key,
  stars integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.user_wallet_ledger(
  id bigint generated always as identity primary key,
  u text not null,
  delta integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists user_wallet_ledger_u_idx on public.user_wallet_ledger(u, created_at);
alter table public.user_wallet enable row level security;
alter table public.user_wallet_ledger enable row level security;

-- معرّف العملية: فريد لكل مستخدم، فإعادة إرسال العملية نفسها لا تُحسب مرّتين
alter table public.user_wallet_ledger add column if not exists op text;
create unique index if not exists user_wallet_ledger_u_op_idx
  on public.user_wallet_ledger(u, op) where op is not null;

-- يدمج بيانات المقتنيات: اتحاد للإطارات والمهام، والأكبر لعدّاد المشتريات
create or replace function public._wallet_merge_data(a jsonb, b jsonb)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'frames',    coalesce(case when jsonb_typeof(a->'frames')   = 'object' then a->'frames'   end, '{}'::jsonb)
              || coalesce(case when jsonb_typeof(b->'frames')   = 'object' then b->'frames'   end, '{}'::jsonb),
    'missions',  coalesce(case when jsonb_typeof(a->'missions') = 'object' then a->'missions' end, '{}'::jsonb)
              || coalesce(case when jsonb_typeof(b->'missions') = 'object' then b->'missions' end, '{}'::jsonb),
    'purchases', greatest(
                   case when jsonb_typeof(a->'purchases') = 'number' then (a->>'purchases')::numeric else 0 end,
                   case when jsonb_typeof(b->'purchases') = 'number' then (b->>'purchases')::numeric else 0 end)
  );
$$;

-- كسب أو صرف: p_delta موجب للكسب وسالب للصرف
-- يرجع: ok، stars (الرصيد بعد العملية)، dup (عملية سبق تسجيلها)، short (رصيد غير كافٍ)
create or replace function public.wallet_add(p_delta integer, p_reason text, p_op text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare v_user text := public.my_user(); v_stars integer; v_reason text; v_op text;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 100000 then raise exception 'bad_delta'; end if;
  v_reason := left(coalesce(nullif(trim(p_reason), ''), 'other'), 40);
  v_op := nullif(left(coalesce(p_op, ''), 80), '');
  if v_op is null then raise exception 'bad_op'; end if;

  insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
  select stars into v_stars from public.user_wallet where u = v_user for update;

  if exists(select 1 from public.user_wallet_ledger where u = v_user and op = v_op) then
    return json_build_object('ok', false, 'dup', true, 'stars', v_stars);
  end if;
  if v_stars + p_delta < 0 then
    return json_build_object('ok', false, 'short', true, 'stars', v_stars);
  end if;

  v_stars := least(v_stars + p_delta, 1000000000);
  update public.user_wallet set stars = v_stars, updated_at = now() where u = v_user;
  insert into public.user_wallet_ledger(u, delta, reason, op) values (v_user, p_delta, v_reason, v_op);
  return json_build_object('ok', true, 'stars', v_stars);
end $$;

-- رصيد جهاز قديم من قبل الخادم: يُرسله كل جهاز مرّة واحدة فقط (أوّل مرّة بعد
-- هذا التحديث)، ويرفع رصيد الخادم إليه إن كان أعلى. جهاز جديد فارغ يرسل صفرًا
-- فلا يغيّر شيئًا.
create or replace function public.wallet_seed(p_stars integer)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare v_user text := public.my_user(); v_old integer; v_new integer;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  v_new := least(greatest(coalesce(p_stars, 0), 0), 1000000000);
  insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
  select stars into v_old from public.user_wallet where u = v_user for update;
  if v_new > v_old then
    update public.user_wallet set stars = v_new, updated_at = now() where u = v_user;
    insert into public.user_wallet_ledger(u, delta, reason) values (v_user, v_new - v_old, 'seed');
    return json_build_object('stars', v_new);
  end if;
  return json_build_object('stars', v_old);
end $$;

-- المقتنيات فقط: يدمج ولا يكتب فوق. يتجاهل p_stars (تبقى المعاملة لأجل
-- النسخ القديمة من التطبيق التي ما زالت ترسله).
create or replace function public.wallet_put(p_stars integer, p_data jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare v_user text := public.my_user(); v_data jsonb; r public.user_wallet;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  v_data := coalesce(p_data, '{}'::jsonb);
  if jsonb_typeof(v_data) <> 'object' then raise exception 'bad_data'; end if;
  if length(v_data::text) > 40000 then raise exception 'data_too_big'; end if;
  insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
  select * into r from public.user_wallet where u = v_user for update;
  v_data := public._wallet_merge_data(r.data, v_data);
  if length(v_data::text) > 40000 then raise exception 'data_too_big'; end if;
  update public.user_wallet set data = v_data, updated_at = now() where u = v_user;
  return json_build_object('stars', r.stars, 'data', v_data);
end $$;

create or replace function public.wallet_get()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare v_user text := public.my_user(); r public.user_wallet;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
  select * into r from public.user_wallet where u = v_user;
  return json_build_object('stars', r.stars, 'data', r.data);
end $$;

revoke all on function public._wallet_merge_data(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.wallet_add(integer, text, text) from public, anon;
revoke all on function public.wallet_seed(integer) from public, anon;
revoke all on function public.wallet_put(integer, jsonb) from public, anon;
revoke all on function public.wallet_get() from public, anon;
grant execute on function public.wallet_add(integer, text, text) to authenticated;
grant execute on function public.wallet_seed(integer) to authenticated;
grant execute on function public.wallet_put(integer, jsonb) to authenticated;
grant execute on function public.wallet_get() to authenticated;
