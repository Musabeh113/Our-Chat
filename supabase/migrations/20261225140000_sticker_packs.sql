-- حزم الملصقات التي يصنعها المستخدمون، وتُشارك برابط (?sp=<code>).
-- الملصق الذي يُرسل في محادثة لا يمرّ من هنا: يُرفع مشفرًا كأي صورة (chat-media).
-- هنا فقط الحزم التي يختار صاحبها نشرها برابط، فهي غير مشفرة، ويراها كل من يملك الرابط.
--
-- الحدود في مكان واحد (sticker_limit) ليسهل تغييرها:
--   packs     حزم لكل مستخدم              10
--   per_pack  ملصقات في الحزمة             30
--   files     ملفات في مجلد الحزمة          40  (ما يُرفع ولم يُحفظ بعد)
--   bytes     حجم الملف                    512 ك.ب (والدلو يرفض ما هو أكبر)
--   hide_at   عدد المبلغين لإخفاء الحزمة     3
-- إعادة تشغيل هذا الملف آمنة.

create or replace function public.sticker_limit(p_key text) returns int
language sql immutable set search_path = public as $$
  select case p_key
    when 'packs' then 10
    when 'per_pack' then 30
    when 'files' then 40
    when 'bytes' then 524288
    when 'hide_at' then 3
  end
$$;

create table if not exists public.sticker_packs(
  id         bigint generated always as identity primary key,
  code       text not null unique,
  owner_user text not null,
  name       text not null,
  items      jsonb not null default '[]'::jsonb,
  hidden     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sticker_packs_owner_idx on public.sticker_packs(owner_user);

create table if not exists public.sticker_pack_reports(
  pack_id  bigint not null references public.sticker_packs(id) on delete cascade,
  reporter text not null,
  reason   text not null,
  at       timestamptz not null default now(),
  primary key (pack_id, reporter)
);

-- لا وصول مباشر للجداول: كل شيء عبر الدوال أدناه.
alter table public.sticker_packs enable row level security;
alter table public.sticker_pack_reports enable row level security;
revoke all on public.sticker_packs from anon, authenticated;
revoke all on public.sticker_pack_reports from anon, authenticated;

-- اسم ملف داخل الحزمة: حروف وأرقام ثم الامتداد
create or replace function public.sticker_file_ok(p_file text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_file ~ '^[a-z0-9]{8,40}\.(webp|png|gif)$', false)
$$;

-- قائمة الملصقات كما يرسلها التطبيق، بعد تنظيفها: [{f, a, m}]
create or replace function public.sticker_items_clean(p_items jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare v jsonb := '[]'::jsonb; x jsonb; f text; m text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then return v; end if;
  for x in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(x) <> 'object' then continue; end if;
    f := x->>'f';
    if not public.sticker_file_ok(f) then continue; end if;
    m := coalesce(x->>'m', '');
    if m not in ('', 'bounce', 'pulse', 'shake', 'spin', 'float', 'wiggle') then m := ''; end if;
    v := v || jsonb_build_array(jsonb_build_object('f', f, 'a', coalesce(x->>'a', '') = 'true', 'm', m));
    if jsonb_array_length(v) >= public.sticker_limit('per_pack') then exit; end if;
  end loop;
  return v;
end $$;

-- حزمة جديدة باسم، ويعود رمزها (16 حرفًا عشوائيًا)
create or replace function public.sticker_pack_new(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare v_user text := public.my_user(); v_code text; v_name text := btrim(coalesce(p_name, ''));
begin
  if v_user is null then raise exception 'not_authed'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then raise exception 'bad_name'; end if;
  if (select count(*) from public.sticker_packs where owner_user = v_user) >= public.sticker_limit('packs') then
    raise exception 'too_many_packs';
  end if;
  v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  insert into public.sticker_packs(code, owner_user, name) values (v_code, v_user, v_name);
  return v_code;
end $$;

-- صاحب الحزمة يحفظ اسمها وملصقاتها
create or replace function public.sticker_pack_save(p_code text, p_name text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user text := public.my_user(); v_name text := btrim(coalesce(p_name, '')); v_items jsonb;
begin
  if v_user is null then raise exception 'not_authed'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then raise exception 'bad_name'; end if;
  v_items := public.sticker_items_clean(p_items);
  update public.sticker_packs set name = v_name, items = v_items, updated_at = now()
   where code = p_code and owner_user = v_user;
  if not found then raise exception 'not_owner'; end if;
  return v_items;
end $$;

-- من يملك الرابط يرى الحزمة، ما لم تُخفَ بسبب البلاغات (صاحبها يراها دائمًا)
create or replace function public.sticker_pack_get(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('code', p.code, 'name', p.name, 'items', p.items,
                            'mine', p.owner_user = public.my_user(), 'hidden', p.hidden)
    from public.sticker_packs p
   where p.code = p_code and public.my_user() is not null
     and (not p.hidden or p.owner_user = public.my_user())
$$;

create or replace function public.sticker_pack_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'items', items, 'hidden', hidden)
                            order by created_at desc), '[]'::jsonb)
    from public.sticker_packs where owner_user = public.my_user()
$$;

create or replace function public.sticker_pack_delete(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from public.sticker_packs where code = p_code and owner_user = public.my_user();
  return found;
end $$;

-- بلاغ واحد من كل شخص. بعد بلاغات من hide_at أشخاص مختلفين تختفي الحزمة عن الجميع إلا صاحبها.
create or replace function public.sticker_pack_report(p_code text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare v_user text := public.my_user(); v_pack public.sticker_packs%rowtype; v_n int;
begin
  if v_user is null then raise exception 'not_authed'; end if;
  select * into v_pack from public.sticker_packs where code = p_code;
  if not found then return 'gone'; end if;
  if v_pack.owner_user = v_user then return 'own'; end if;
  insert into public.sticker_pack_reports(pack_id, reporter, reason)
    values (v_pack.id, v_user,
            case when p_reason in ('rude', 'scary', 'copyright', 'other') then p_reason else 'other' end)
    on conflict do nothing;
  select count(*) into v_n from public.sticker_pack_reports where pack_id = v_pack.id;
  if v_n >= public.sticker_limit('hide_at') and not v_pack.hidden then
    update public.sticker_packs set hidden = true where id = v_pack.id;
  end if;
  return 'ok';
end $$;

-- الرفع إلى الدلو: <code>/<file> لحزمة يملكها الرافع، وبعدد محدود من الملفات
create or replace function public.sticker_path_allowed(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
       array_length(string_to_array(p_name, '/'), 1) = 2
   and public.sticker_file_ok(split_part(p_name, '/', 2))
   and exists (select 1 from public.sticker_packs p
                where p.code = split_part(p_name, '/', 1) and p.owner_user = public.my_user())
   and (select count(*) from storage.objects o
         where o.bucket_id = 'sticker-packs' and o.name like split_part(p_name, '/', 1) || '/%')
       < public.sticker_limit('files'), false)
$$;

revoke all on function public.sticker_pack_new(text) from public, anon;
revoke all on function public.sticker_pack_save(text, text, jsonb) from public, anon;
revoke all on function public.sticker_pack_get(text) from public, anon;
revoke all on function public.sticker_pack_mine() from public, anon;
revoke all on function public.sticker_pack_delete(text) from public, anon;
revoke all on function public.sticker_pack_report(text, text) from public, anon;
revoke all on function public.sticker_path_allowed(text) from public, anon;
grant execute on function public.sticker_pack_new(text) to authenticated;
grant execute on function public.sticker_pack_save(text, text, jsonb) to authenticated;
grant execute on function public.sticker_pack_get(text) to authenticated;
grant execute on function public.sticker_pack_mine() to authenticated;
grant execute on function public.sticker_pack_delete(text) to authenticated;
grant execute on function public.sticker_pack_report(text, text) to authenticated;
grant execute on function public.sticker_path_allowed(text) to authenticated;

-- الدلو: عام للقراءة بالرابط، 512 ك.ب للملف، وصور فقط
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sticker-packs', 'sticker-packs', true, 524288, array['image/webp', 'image/png', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = 524288,
  allowed_mime_types = array['image/webp', 'image/png', 'image/gif'];

drop policy if exists sticker_packs_insert on storage.objects;
create policy sticker_packs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sticker-packs' and public.sticker_path_allowed(name));
drop policy if exists sticker_packs_owner_read on storage.objects;
create policy sticker_packs_owner_read on storage.objects for select to authenticated
  using (bucket_id = 'sticker-packs' and owner_id = (select auth.uid())::text);
drop policy if exists sticker_packs_delete on storage.objects;
create policy sticker_packs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sticker-packs' and owner_id = (select auth.uid())::text);
