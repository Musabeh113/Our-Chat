-- البلاغ: الخادم ينسخ الرسائل بنفسه.
-- قبل: كان هاتف المُبلِّغ يرسل نص الرسائل، ويُحفظ كما جاء.
-- بعد: الخادم يأخذ الرسالة المُبلَّغ عنها وأربع رسائل قبلها من جدول الرسائل (أو آخر خمس رسائل للشخص في المحادثة)،
--      مع وقت كل رسالة واسم مُرسلها. الرسالة المقفلة (التشفير من طرف إلى طرف) لا يقرؤها الخادم، فيكتب مكانها «رسالة مقفلة».
--      ما يرسله هاتف المُبلِّغ يُحفظ وحده في claimed، ويظهر للمشرف أنه نسخة المُبلِّغ ولم يتحقق منها الخادم.
-- الهواتف القديمة ترسل الطلب نفسه ولا يتغير عليها شيء.

alter table public.reports add column if not exists claimed text;
alter table public.reports add column if not exists excerpt_src text not null default 'reporter';

create or replace function public._report_lines(p_chat text, p_mid bigint, p_target text)
returns table(lines text, locked int)
language sql stable
set search_path to 'public'
as $function$
  with pick as (
    select m.* from public.messages m
     where p_mid is not null and m.chat_id = p_chat
       and m.id <= p_mid
     order by m.id desc limit 5
  ), pick2 as (
    select m.* from public.messages m
     where p_mid is null and p_chat is not null and m.chat_id = p_chat and m.from_user = p_target
     order by m.id desc limit 5
  ), allm as (select * from pick union all select * from pick2)
  select string_agg(
           '[' || to_char(a.created_at at time zone 'Asia/Dubai', 'YYYY-MM-DD HH24:MI') || '] '
           || coalesce(ac.name::text, a.from_user) || ': '
           || case
                when coalesce(a.text, '') ~ '^e2e1\.' then '🔒 رسالة مقفلة'
                when a.view_once then '👁 عرض مرة واحدة'
                when coalesce(a.msg_type, 'text') = 'text' then left(coalesce(a.text, ''), 500)
                else '[' || a.msg_type || '] ' || left(coalesce(a.text, ''), 300)
              end,
           E'\n' order by a.id),
         count(*) filter (where coalesce(a.text, '') ~ '^e2e1\.')::int
    from allm a left join public.accounts ac on ac."user" = a.from_user
$function$;
revoke all on function public._report_lines(text, bigint, text) from public, anon, authenticated;

create or replace function public.report_abuse(p_chat text, p_mid bigint, p_target_code text, p_reason text, p_note text, p_excerpt text)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_code text := public.my_code(); v_target text; v_id bigint; m public.messages;
        v_lines text; v_locked int; v_claimed text;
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

  select l.lines, l.locked into v_lines, v_locked from public._report_lines(p_chat, p_mid, v_target) l;
  -- نسخة المُبلِّغ تُحفظ فقط حين لا يستطيع الخادم قراءة كل شيء بنفسه
  if v_lines is null or coalesce(v_locked, 0) > 0 then
    v_claimed := nullif(left(coalesce(p_excerpt, ''), 3000), '');
  end if;

  insert into public.reports (reporter, target_user, chat_id, message_id, reason, note, excerpt, claimed, excerpt_src)
  values (v_me, v_target, p_chat, p_mid, p_reason, left(btrim(coalesce(p_note, '')), 500),
          left(coalesce(v_lines, ''), 3000), v_claimed, 'server')
  returning id into v_id;
  return v_id;
end $function$;

-- صفحة المشرف: عمودان جديدان في آخر الجدول. صفحة المشرف القديمة تتجاهلهما.
drop function if exists public.admin_reports(int);
create function public.admin_reports(p_limit integer default 100)
returns table(id bigint, at timestamptz, status text, reason text, note text, excerpt text, chat_id text, message_id bigint,
              msg_exists boolean, action text, handled_at timestamptz, reporter text, reporter_name text, reporter_code text,
              target text, target_name text, target_code text, target_reports bigint, target_ban_until timestamptz,
              target_banned boolean, claimed text, excerpt_src text)
language plpgsql stable security definer
set search_path to 'public'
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
           b.until, (b."user" is not null),
           r.claimed, r.excerpt_src
      from public.reports r
      left join public.accounts ra on ra."user" = r.reporter
      left join public.accounts ta on ta."user" = r.target_user
      left join public.account_bans b on b."user" = r.target_user and (b.until is null or b.until > now())
     order by (r.status = 'new') desc, r.at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 300);
end $function$;
revoke all on function public.admin_reports(int) from public, anon;
grant execute on function public.admin_reports(int) to authenticated;
