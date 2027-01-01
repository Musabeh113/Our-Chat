-- إخفاء آخر ظهور.
-- accounts.last_seen هو ما يراه الآخرون، وتقرؤه النسخ القديمة من التطبيق كما هي. يبقى عمودًا عاديًّا لكي لا تتعطل.
-- الوقت الحقيقي يُحفظ في seen_at، ولا يقرؤه أحد غير الخادم (لا صلاحية قراءة له). hide_seen لا يُغيَّر إلا بـ seen_hide_set.
-- من يخفي آخر ظهوره: last_seen عنده فارغ دائمًا، فلا يرى أحد «متصل الآن» ولا «آخر ظهور». والتطبيق الجديد لا يريه آخر ظهور غيره
-- (مثل واتساب). هذا الجزء الأخير في التطبيق فقط، لأن النسخ القديمة تقرأ last_seen مباشرة.
-- التنبيهات (push_tell) تعرف هل التطبيق مفتوح من seen_at، فلا يتغير شيء فيها لمن أخفى.

alter table public.accounts add column if not exists seen_at timestamptz;
alter table public.accounts add column if not exists hide_seen boolean not null default false;
update public.accounts set seen_at = last_seen where seen_at is null and last_seen is not null;
revoke select (seen_at, hide_seen), update (seen_at, hide_seen), insert (seen_at, hide_seen) on public.accounts from anon, authenticated;

-- كل «أنا هنا» من التطبيق يكتب last_seen؛ الخادم يضع الوقت الحقيقي في seen_at، ويضع في last_seen ما يجوز أن يُرى
create or replace function public.accounts_stamp_seen()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.last_seen is distinct from old.last_seen or new.hide_seen is distinct from old.hide_seen then
    new.seen_at := now();
    new.last_seen := case when new.hide_seen then null else now() end;
  end if;
  return new;
end $function$;
drop trigger if exists accounts_stamp_seen on public.accounts;
create trigger accounts_stamp_seen before update of last_seen, hide_seen on public.accounts
  for each row execute function public.accounts_stamp_seen();

create or replace function public.seen_hide_set(p_hide boolean)
returns boolean
language plpgsql security definer
set search_path to 'public'
as $function$
declare v_id uuid := public.tfa_uid(); v_hide boolean := coalesce(p_hide, false);
begin
  if v_id is null then raise exception 'not_allowed'; end if;
  update public.accounts set hide_seen = v_hide where auth_id = v_id;
  if not found then raise exception 'not_allowed'; end if;
  return v_hide;
end $function$;
revoke all on function public.seen_hide_set(boolean) from public, anon;
grant execute on function public.seen_hide_set(boolean) to authenticated;

-- هل التطبيق مفتوح الآن؟ من seen_at، لكي يبقى هذا صحيحًا لمن أخفى آخر ظهوره
create or replace function public.push_tell(p_mid bigint, p_endpoints text[], p_late boolean)
 returns table(endpoint text, later boolean)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
#variable_conflict use_column
declare v_chat text;
begin
  select l.chat_id into v_chat from public.push_log l where l.mid = p_mid;
  if v_chat is null then return; end if;
  return query
    with w as (
      select d.endpoint, not p_late and coalesce(coalesce(a.seen_at, a.last_seen) > now() - interval '40 seconds', false) as later
        from public.push_devices d join public.accounts a on a.auth_id = d.auth_id
       where d.endpoint = any (p_endpoints) and public._chat_waits(a.auth_id, a."user", v_chat)
    ), t as (
      update public.push_devices x
         set told = x.told || jsonb_build_object('chat-' || v_chat, floor(extract(epoch from now()) * 1000))
        from w where x.endpoint = w.endpoint and x.clears and not w.later
    )
    select w.endpoint, w.later from w;
end $function$;
