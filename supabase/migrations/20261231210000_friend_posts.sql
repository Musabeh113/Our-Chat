-- Posts for friends: what a person writes or shows on their own page. Words, a photo, or both. Friends like it and write under it.
--
-- Only friends see a post: both have each other, and neither blocked the other. It is the rule of the stories (story_visible).
-- When two are no longer friends, neither sees the posts of the other any more.
-- Like stories, posts are not locked end to end: the server can read them, and an admin sees one that was reported.
--
-- Nobody reads or writes the tables themselves. The functions below do it, and look every time at who is asking.
-- The app does not use any of this yet, and phones with the version before it go on as they were. Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. What is kept. When an account is deleted, its posts, likes and comments go with it
-- ---------------------------------------------------------------------------
create table if not exists public.posts (
  id         bigint generated always as identity primary key,
  owner      text not null references public.accounts("user") on delete cascade,
  body       text check (char_length(body) between 1 and 2000),
  media_path text unique,
  at         timestamptz not null default now(),
  check (body is not null or media_path is not null)
);
create index if not exists posts_owner on public.posts (owner, id desc);

create table if not exists public.post_likes (
  post_id bigint not null references public.posts(id) on delete cascade,
  "user"  text not null references public.accounts("user") on delete cascade,
  at      timestamptz not null default now(),
  primary key (post_id, "user")
);
create index if not exists post_likes_user on public.post_likes ("user");

create table if not exists public.post_comments (
  id      bigint generated always as identity primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  "user"  text not null references public.accounts("user") on delete cascade,
  body    text not null check (char_length(body) between 1 and 500),
  at      timestamptz not null default now()
);
create index if not exists post_comments_post on public.post_comments (post_id, id);
create index if not exists post_comments_user on public.post_comments ("user", at desc);

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
revoke all on public.posts, public.post_likes, public.post_comments from public, anon, authenticated;

-- The photo of a post that is gone: "cleanup" takes the file out of the storage within half an hour
create or replace function public._post_photo_gone()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  insert into public.media_trash (path) values (old.media_path) on conflict (path) do nothing;
  return null;
end $function$;
drop trigger if exists post_photo_gone on public.posts;
create trigger post_photo_gone after delete on public.posts
  for each row when (old.media_path is not null) execute function public._post_photo_gone();

-- Photos: posts/<your code>_... is yours to upload, as with stories. The rest is as it was
create or replace function public.media_path_allowed(p_name text)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select case split_part(p_name, '/', 1)
    when 'avatars' then public.my_code() is not null
                        and starts_with(split_part(p_name, '/', 2), public.my_code() || '_')
    when 'custom-avatars' then public.my_code() is not null
                        and starts_with(split_part(p_name, '/', 2), public.my_code() || '_')
    when 'stories' then public.my_code() is not null
                        and starts_with(split_part(p_name, '/', 2), public.my_code() || '_')
    when 'posts' then public.my_code() is not null
                        and starts_with(split_part(p_name, '/', 2), public.my_code() || '_')
    else public.chat_allowed(split_part(p_name, '/', 1), public.my_user(), public.my_code())
  end
$function$;

-- ---------------------------------------------------------------------------
-- 2. For the functions below only
-- ---------------------------------------------------------------------------
-- A post that I may see: my own, or a friend's. Nothing otherwise, and it does not say why
create or replace function public._post_for_me(p_id bigint)
returns setof public.posts
language sql stable security definer set search_path to 'public'
as $function$
  select p.* from public.posts p join public.accounts o on o."user" = p.owner
   where p.id = p_id and public.story_visible(o.code)
$function$;

-- Everybody with whom there is a block, whoever made it. Their comments are not shown to me, and mine not to them
create or replace function public._blocked_with(p_code text)
returns text[]
language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(array_agg(a."user"), '{}') from public.blocks k
    join public.accounts a on a.code = case when k.blocker_code = p_code then k.blocked_code else k.blocker_code end
   where p_code in (k.blocker_code, k.blocked_code)
$function$;

-- ---------------------------------------------------------------------------
-- 3. Posts
-- ---------------------------------------------------------------------------
-- p_media: the path of a photo that was uploaded first (posts/<your code>_<anything>.jpg). Answers with the number of the post.
create or replace function public.post_new(p_body text, p_media text default null)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_body text := nullif(btrim(p_body, E' \t\r\n'), ''); v_media text := nullif(p_media, ''); v_id bigint;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me) then raise exception 'account_suspended'; end if;
  if v_body is null and v_media is null then raise exception 'empty'; end if;
  if char_length(v_body) > 2000 then raise exception 'too_long'; end if;
  if v_media is not null and (v_media ~ '^posts/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp|gif)$'
                              and starts_with(v_media, 'posts/' || public.my_code() || '_')) is not true then
    raise exception 'bad_photo';
  end if;
  if (select count(*) from public.posts p where p.owner = v_me and p.at > now() - interval '1 day') >= 30 then raise exception 'too_many'; end if;
  insert into public.posts (owner, body, media_path) values (v_me, v_body, v_media)
  on conflict (media_path) do nothing returning id into v_id;
  if v_id is null then raise exception 'bad_photo'; end if;     -- another post has this photo
  return v_id;
end $function$;

create or replace function public.post_delete(p_id bigint)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
begin
  delete from public.posts p where p.id = p_id and p.owner = public.my_user();
  if not found then raise exception 'not_found'; end if;
end $function$;

-- The newest first. p_code: the posts of one person. Without it: mine and those of all my friends.
-- For the next ones: p_before is the last number that came.
create or replace function public.post_list(p_code text default null, p_before bigint default null, p_limit integer default 20)
returns table (id bigint, at timestamptz, code text, mine boolean, body text, media_path text, likes bigint, liked boolean, comments bigint)
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_me public.accounts; v_codes text[]; v_hide text[]; v_max int := least(greatest(coalesce(p_limit, 20), 1), 50);
begin
  select * into v_me from public.accounts a where a."user" = public.my_user();
  if not found then raise exception 'not_signed_in'; end if;
  v_codes := case when p_code is not null then array[p_code]
                  else array(select jsonb_array_elements_text(coalesce(to_jsonb(v_me.friends), '[]'::jsonb))) || v_me.code end;
  v_hide := public._blocked_with(v_me.code);
  return query
    select p.id, p.at, o.code, p.owner = v_me."user", p.body, p.media_path,
           (select count(*) from public.post_likes l where l.post_id = p.id),
           exists (select 1 from public.post_likes l where l.post_id = p.id and l."user" = v_me."user"),
           (select count(*) from public.post_comments k where k.post_id = p.id and not (k."user" = any (v_hide)))
      from public.accounts o
      cross join lateral (select x.* from public.posts x
                           where x.owner = o."user" and (p_before is null or x.id < p_before)
                           order by x.id desc limit v_max) p
     where o.code = any (v_codes) and public.story_visible(o.code)
     order by p.id desc limit v_max;
end $function$;

-- Answers with how many like it now
create or replace function public.post_like(p_id bigint, p_on boolean)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user();
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me) then raise exception 'account_suspended'; end if;
  if not exists (select 1 from public._post_for_me(p_id)) then raise exception 'not_found'; end if;
  if coalesce(p_on, false) then
    insert into public.post_likes (post_id, "user") values (p_id, v_me) on conflict do nothing;
  else
    delete from public.post_likes l where l.post_id = p_id and l."user" = v_me;
  end if;
  return (select count(*) from public.post_likes l where l.post_id = p_id);
end $function$;

-- ---------------------------------------------------------------------------
-- 4. Comments. All the friends of the one who wrote the post see them
-- ---------------------------------------------------------------------------
create or replace function public.post_comment(p_post bigint, p_body text)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_body text := nullif(btrim(p_body, E' \t\r\n'), ''); v_id bigint;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me) then raise exception 'account_suspended'; end if;
  if v_body is null then raise exception 'empty'; end if;
  if char_length(v_body) > 500 then raise exception 'too_long'; end if;
  if not exists (select 1 from public._post_for_me(p_post)) then raise exception 'not_found'; end if;
  if (select count(*) from public.post_comments k where k."user" = v_me and k.at > now() - interval '1 hour') >= 60 then raise exception 'too_many'; end if;
  insert into public.post_comments (post_id, "user", body) values (p_post, v_me, v_body) returning id into v_id;
  return v_id;
end $function$;

-- The oldest first, a hundred at a time. p_after: the last number that came.
-- The code, the picture and the frame come only for somebody whom I may see anyway (account_visible). Of a friend's friend: the name alone.
create or replace function public.post_comments_list(p_post bigint, p_after bigint default null)
returns table (id bigint, at timestamptz, body text, name text, mine boolean, can_delete boolean, code text, avatar_url text, frame_style text)
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_post public.posts; v_hide text[];
begin
  select * into v_post from public._post_for_me(p_post);
  if not found then raise exception 'not_found'; end if;
  v_hide := public._blocked_with(public.my_code());
  return query
    select k.id, k.at, k.body, a.name, k."user" = v_me, (k."user" = v_me or v_post.owner = v_me),
           case when s.known then a.code end, case when s.known then a.avatar_url end, case when s.known then a.frame_style end
      from public.post_comments k
      join public.accounts a on a."user" = k."user"
      cross join lateral (select public.account_visible(a."user", a.code) as known) s
     where k.post_id = p_post and k.id > coalesce(p_after, 0) and not (k."user" = any (v_hide))
     order by k.id limit 100;
end $function$;

-- By the one who wrote it, or by the one whose post it is
create or replace function public.post_comment_delete(p_id bigint)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user();
begin
  delete from public.post_comments k using public.posts p
   where k.id = p_id and p.id = k.post_id and (k."user" = v_me or p.owner = v_me);
  if not found then raise exception 'not_found'; end if;
end $function$;

-- ---------------------------------------------------------------------------
-- 5. Reports. They come to the same page of the admins, with the words as the server has them
-- ---------------------------------------------------------------------------
alter table public.reports add column if not exists post_id bigint;
alter table public.reports add column if not exists comment_id bigint;

-- p_comment: a comment under this post. Without it, the post itself
create or replace function public.post_report(p_post bigint, p_comment bigint, p_reason text, p_note text)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_post public.posts; v_com public.post_comments; v_target text; v_text text; v_id bigint;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if (p_reason in ('spam', 'abuse', 'sexual', 'danger', 'scam', 'other')) is not true then raise exception 'bad_reason'; end if;
  if (select count(*) from public.reports r where r.reporter = v_me and r.at > now() - interval '1 day') >= 20 then raise exception 'too_many'; end if;
  select * into v_post from public._post_for_me(p_post);
  if not found then raise exception 'not_found'; end if;
  v_target := v_post.owner;
  v_text := '[' || to_char(v_post.at at time zone 'Asia/Dubai', 'YYYY-MM-DD HH24:MI') || '] '
    || coalesce((select a.name from public.accounts a where a."user" = v_post.owner), v_post.owner) || ': ' || coalesce(v_post.body, '')
    || coalesce(E'\nhttps://ssernjzfqktyeatnwvwa.supabase.co/storage/v1/object/public/chat-media/' || v_post.media_path, '');
  if p_comment is not null then
    select * into v_com from public.post_comments k where k.id = p_comment and k.post_id = v_post.id;
    if not found then raise exception 'not_found'; end if;
    v_target := v_com."user";
    v_text := v_text || E'\n[' || to_char(v_com.at at time zone 'Asia/Dubai', 'YYYY-MM-DD HH24:MI') || '] '
      || coalesce((select a.name from public.accounts a where a."user" = v_com."user"), v_com."user") || ': ' || v_com.body;
  end if;
  if v_target = v_me then raise exception 'not_allowed'; end if;
  insert into public.reports (reporter, target_user, reason, note, excerpt, excerpt_src, post_id, comment_id)
  values (v_me, v_target, p_reason, left(btrim(coalesce(p_note, '')), 500), left(v_text, 3000), 'server', v_post.id, p_comment)
  returning id into v_id;
  return v_id;
end $function$;

-- As before, with two columns at the end. msg_exists: what was reported is still there, a message, a post or a comment,
-- so the button that deletes it works on the page as it is now.
drop function if exists public.admin_reports(int);
create function public.admin_reports(p_limit integer default 100)
returns table(id bigint, at timestamptz, status text, reason text, note text, excerpt text, chat_id text, message_id bigint,
              msg_exists boolean, action text, handled_at timestamptz, reporter text, reporter_name text, reporter_code text,
              target text, target_name text, target_code text, target_reports bigint, target_ban_until timestamptz,
              target_banned boolean, claimed text, excerpt_src text, post_id bigint, comment_id bigint)
language plpgsql stable security definer
set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  return query
    select r.id, r.at, r.status, r.reason, r.note, r.excerpt, r.chat_id, r.message_id,
           case when r.message_id is not null then exists (select 1 from public.messages m where m.id = r.message_id and m.chat_id = r.chat_id)
                when r.comment_id is not null then exists (select 1 from public.post_comments k where k.id = r.comment_id)
                else exists (select 1 from public.posts p where p.id = r.post_id) end,
           r.action, r.handled_at,
           r.reporter, ra.name::text, ra.code::text,
           r.target_user, ta.name::text, ta.code::text,
           (select count(*) from public.reports x where x.target_user = r.target_user),
           b.until, (b."user" is not null),
           r.claimed, r.excerpt_src, r.post_id, r.comment_id
      from public.reports r
      left join public.accounts ra on ra."user" = r.reporter
      left join public.accounts ta on ta."user" = r.target_user
      left join public.account_bans b on b."user" = r.target_user and (b.until is null or b.until > now())
     order by (r.status = 'new') desc, r.at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 300);
end $function$;

-- Deletes what is in the report, and nothing else
create or replace function public.admin_delete_reported(p_id bigint)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare r public.reports;
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  select * into r from public.reports x where x.id = p_id;
  if not found then raise exception 'not_found'; end if;
  if r.message_id is not null then
    delete from public.messages m where m.id = r.message_id and m.chat_id = r.chat_id;
  elsif r.comment_id is not null then
    delete from public.post_comments k where k.id = r.comment_id;
  elsif r.post_id is not null then
    delete from public.posts p where p.id = r.post_id;
  else
    raise exception 'not_found';
  end if;
  update public.reports x set status = 'reviewed', handled_at = now(), handled_by = public.my_user(), action = 'deleted'
   where (x.message_id, x.chat_id, x.post_id, x.comment_id) is not distinct from (r.message_id, r.chat_id, r.post_id, r.comment_id);
end $function$;

-- ---------------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------------
revoke all on function public._post_photo_gone(), public._post_for_me(bigint), public._blocked_with(text) from public, anon, authenticated;
revoke all on function public.post_new(text, text), public.post_delete(bigint), public.post_list(text, bigint, integer), public.post_like(bigint, boolean),
  public.post_comment(bigint, text), public.post_comments_list(bigint, bigint), public.post_comment_delete(bigint),
  public.post_report(bigint, bigint, text, text), public.admin_reports(int), public.admin_delete_reported(bigint) from public, anon;
grant execute on function public.post_new(text, text), public.post_delete(bigint), public.post_list(text, bigint, integer), public.post_like(bigint, boolean),
  public.post_comment(bigint, text), public.post_comments_list(bigint, bigint), public.post_comment_delete(bigint),
  public.post_report(bigint, bigint, text, text), public.admin_reports(int), public.admin_delete_reported(bigint) to authenticated;
