-- تقييم ما في المتجر: من نجمة إلى خمس نجوم، تقييم واحد لكل حساب لكل عنصر، ويمكن تغييره أو سحبه.
-- العنصر: «a:» ومعرّف الإضافة في tools/addons.json، أو «g:» ومعرّف اللعبة في STORE_GAMES_LIST (games.js).
-- لا كتابة ولا تعليقات في هذه النسخة: نجوم فقط، فلا شيء يحتاج إلى مراجعة.
-- الجدول مقفل: لا يقرؤه التطبيق ولا يكتب فيه. يكتب store_rate، ويقرأ store_ratings_get المتوسط والعدد وتقييمي أنا فقط،
-- فلا أحد يعرف من قيّم ماذا.
-- «بعد أن أضافه أو جرّبه» يتحقق منه التطبيق، لأن الإضافة والألعاب محفوظة في الهاتف. الخادم يحدّ من العبث:
-- حساب حقيقي غير موقوف، عنصر باسم صحيح، ٣٠ تغييرًا في اليوم على الأكثر، و٢٠٠ عنصر لكل حساب.

create table if not exists public.store_ratings (
  item text not null check (item ~ '^[ag]:[a-z0-9][a-z0-9_-]{0,39}$'),
  "user" text not null references public.accounts("user") on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  at timestamptz not null default now(),
  primary key (item, "user")
);
create index if not exists store_ratings_user on public.store_ratings ("user");

-- المجموع والعدد لكل عنصر، يحدّثهما المشغّل، فلا يُحسب كل شيء عند كل فتح للمتجر
create table if not exists public.store_rating_stats (
  item text primary key,
  n integer not null default 0,
  total integer not null default 0
);

-- كم غيّر الحساب اليوم
create table if not exists public.store_rate_quota (
  "user" text not null references public.accounts("user") on delete cascade,
  day date not null,
  n integer not null default 0,
  primary key ("user", day)
);

alter table public.store_ratings enable row level security;
alter table public.store_rating_stats enable row level security;
alter table public.store_rate_quota enable row level security;
revoke all on public.store_ratings, public.store_rating_stats, public.store_rate_quota from public, anon, authenticated;

create or replace function public.store_ratings_count()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.store_rating_stats s set n = s.n - 1, total = s.total - old.stars where s.item = old.item;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    insert into public.store_rating_stats as s (item, n, total) values (new.item, 1, new.stars)
      on conflict (item) do update set n = s.n + 1, total = s.total + new.stars;
  end if;
  delete from public.store_rating_stats s where s.n <= 0;
  return null;
end $function$;
drop trigger if exists store_ratings_count on public.store_ratings;
create trigger store_ratings_count after insert or update of stars, item or delete on public.store_ratings
  for each row execute function public.store_ratings_count();

-- p_stars من ١ إلى ٥ يضع تقييمي أو يغيّره، و٠ أو null يسحبه. يرجع ما صار عليه العنصر.
create or replace function public.store_rate(p_item text, p_stars integer)
returns table(item text, n integer, avg numeric, mine smallint)
language plpgsql security definer
set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_user text := public.my_user();
  v_item text := lower(trim(coalesce(p_item, '')));
  v_stars integer := coalesce(p_stars, 0);
  v_old smallint;
  v_used integer;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  if public.is_banned(v_user) then raise exception 'account_suspended'; end if;
  if v_item !~ '^[ag]:[a-z0-9][a-z0-9_-]{0,39}$' then raise exception 'bad_item'; end if;
  if v_stars < 0 or v_stars > 5 then raise exception 'bad_stars'; end if;

  select r.stars into v_old from public.store_ratings r where r.item = v_item and r."user" = v_user;
  if (v_stars = 0 and v_old is null) or v_stars = v_old then
    null;   -- لا تغيير، فلا يُحسب من حصة اليوم
  else
    insert into public.store_rate_quota as q ("user", day, n) values (v_user, current_date, 1)
      on conflict ("user", day) do update set n = q.n + 1
      returning q.n into v_used;
    if v_used > 30 then raise exception 'too_many'; end if;
    if v_stars = 0 then
      delete from public.store_ratings r where r.item = v_item and r."user" = v_user;
    elsif v_old is null then
      if (select count(*) from public.store_ratings r where r."user" = v_user) >= 200 then raise exception 'too_many'; end if;
      insert into public.store_ratings (item, "user", stars) values (v_item, v_user, v_stars);
    else
      update public.store_ratings r set stars = v_stars, at = now() where r.item = v_item and r."user" = v_user;
    end if;
    delete from public.store_rate_quota q where q."user" = v_user and q.day < current_date - 2;
  end if;

  return query
    select v_item, coalesce(s.n, 0), case when coalesce(s.n, 0) > 0 then round(s.total::numeric / s.n, 1) end,
           (select r.stars from public.store_ratings r where r.item = v_item and r."user" = v_user)
      from (select 1) x left join public.store_rating_stats s on s.item = v_item;
end $function$;

-- كل ما قُيّم: العدد والمتوسط، وتقييمي أنا. المتجر صغير، فيأتي كله مرة واحدة.
create or replace function public.store_ratings_get()
returns table(item text, n integer, avg numeric, mine smallint)
language sql stable security definer
set search_path to 'public'
as $function$
  with me as (select public.my_user() as u)
  select coalesce(s.item, r.item), coalesce(s.n, 0),
         case when coalesce(s.n, 0) > 0 then round(s.total::numeric / s.n, 1) end, r.stars
    from public.store_rating_stats s
    full join (select r.item, r.stars from public.store_ratings r, me where r."user" = me.u) r on r.item = s.item
   where (select u from me) is not null
$function$;

revoke all on function public.store_ratings_count() from public, anon, authenticated;
revoke all on function public.store_rate(text, integer) from public, anon;
revoke all on function public.store_ratings_get() from public, anon;
grant execute on function public.store_rate(text, integer) to authenticated;
grant execute on function public.store_ratings_get() to authenticated;
