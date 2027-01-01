-- Albums on a person's page (release 1): a post with up to 20 photos and one video of 30 seconds at most,
-- who sees each post (all my friends, the friends I choose, or only me), and a short description of each photo.
--
-- The files of these posts are kept in their own bucket, posts-media, which is not public: the app asks for a link
-- that works for one hour, and the bucket gives it only to somebody who may see the post (_media_for_me).
-- A file is kept once (media_assets) and can stand in more than one post (post_media). It goes when no post has it.
--
-- Phones with the version before this go on as they were: post_new and post_list stay. post_list leaves out
-- the posts that they could not show (an album, or a post for chosen friends or for me only).
-- Nobody reads or writes the tables themselves. Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. The bucket. Its policies come after the functions that they use (part 4)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts-media', 'posts-media', false, 26214400,
        array['image/webp', 'image/jpeg', 'image/png', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- 2. What is kept
-- ---------------------------------------------------------------------------
alter table public.posts add column if not exists audience text not null default 'friends';
alter table public.posts add column if not exists media_count smallint not null default 0;

-- A post now has words, the one photo of before, or files of its own
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.posts'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%media_path IS NOT NULL%'
              and pg_get_constraintdef(oid) not ilike '%media_count%' loop
    execute format('alter table public.posts drop constraint %I', c);
  end loop;
end $$;
do $$ begin
  alter table public.posts add constraint posts_has_content check (body is not null or media_path is not null or media_count > 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.posts add constraint posts_audience_ok check (audience in ('friends', 'chosen', 'me'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.posts add constraint posts_media_count_ok check (media_count between 0 and 21);
exception when duplicate_object then null; end $$;

-- A file, once. thumb_path: its small picture (the first frame of a video)
create table if not exists public.media_assets (
  id          bigint generated always as identity primary key,
  owner       text not null references public.accounts("user") on delete cascade,
  path        text not null unique,
  thumb_path  text unique,
  kind        text not null check (kind in ('image', 'video')),
  bytes       integer not null check (bytes > 0),
  thumb_bytes integer not null default 0 check (thumb_bytes >= 0),
  width       smallint check (width > 0),
  height      smallint check (height > 0),
  duration_s  smallint check (duration_s between 0 and 30),
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  at          timestamptz not null default now(),
  unique (owner, sha256)
);
create index if not exists media_assets_owner on public.media_assets (owner, at desc);

-- Where a file stands. pos 0 to 20: 21 places at most, and one of them a video at most
create table if not exists public.post_media (
  post_id  bigint not null references public.posts(id) on delete cascade,
  asset_id bigint not null references public.media_assets(id),
  pos      smallint not null check (pos between 0 and 20),
  kind     text not null check (kind in ('image', 'video')),
  alt_text text check (char_length(alt_text) between 1 and 300),
  primary key (post_id, pos),
  unique (post_id, asset_id)
);
create unique index if not exists post_media_one_video on public.post_media (post_id) where kind = 'video';
create index if not exists post_media_asset on public.post_media (asset_id);

-- The friends who see a post that is for chosen friends
create table if not exists public.post_audience (
  post_id bigint not null references public.posts(id) on delete cascade,
  "user"  text not null references public.accounts("user") on delete cascade,
  primary key (post_id, "user")
);
create index if not exists post_audience_user on public.post_audience ("user");

-- Files of posts-media to take out of the bucket. "cleanup" does it (media_trash is for chat-media only)
create table if not exists public.posts_media_trash (
  path text primary key,
  at   timestamptz not null default now()
);

alter table public.media_assets enable row level security;
alter table public.post_media enable row level security;
alter table public.post_audience enable row level security;
alter table public.posts_media_trash enable row level security;
revoke all on public.media_assets, public.post_media, public.post_audience, public.posts_media_trash
  from public, anon, authenticated;

-- When a post lets go of a file that no other post has, the file goes. When a file goes, it leaves the bucket
create or replace function public._post_media_gone()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  delete from public.media_assets m
   where m.id = old.asset_id
     and not exists (select 1 from public.post_media pm where pm.asset_id = old.asset_id);
  return null;
end $function$;
drop trigger if exists post_media_gone on public.post_media;
create trigger post_media_gone after delete on public.post_media
  for each row execute function public._post_media_gone();

create or replace function public._media_asset_gone()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  insert into public.posts_media_trash (path)
  select x from unnest(array[old.path, old.thumb_path]) x where x is not null
  on conflict (path) do nothing;
  return null;
end $function$;
drop trigger if exists media_asset_gone on public.media_assets;
create trigger media_asset_gone after delete on public.media_assets
  for each row execute function public._media_asset_gone();

-- ---------------------------------------------------------------------------
-- 3. Who sees what. For the functions and policies below only
-- ---------------------------------------------------------------------------
-- A name in posts-media that is <code>/<8 to 64 letters>.<kind>
create or replace function public._posts_media_name_ok(p_name text, p_code text)
returns boolean
language sql immutable set search_path to 'public'
as $function$
  select p_code is not null and p_name is not null
     and starts_with(p_name, p_code || '/')
     and substr(p_name, char_length(p_code) + 2) ~ '^[A-Za-z0-9_-]{8,64}\.(webp|jpg|jpeg|png|mp4|webm|mov)$'
$function$;

-- A post that I may see: my own, or a friend's that is for all friends, or for chosen friends and I am one of them.
-- Nothing otherwise, and it does not say why. Liking, comments and reports go through this too.
create or replace function public._post_for_me(p_id bigint)
returns setof public.posts
language sql stable security definer set search_path to 'public'
as $function$
  select p.* from public.posts p join public.accounts o on o."user" = p.owner
   where p.id = p_id and public.story_visible(o.code)
     and (p.owner = public.my_user()
          or p.audience = 'friends'
          or (p.audience = 'chosen'
              and exists (select 1 from public.post_audience a where a.post_id = p.id and a."user" = public.my_user())))
$function$;

-- A file of posts-media that I may open: one of mine, one in a post that I may see,
-- or, for an admin, one in a post that somebody reported
create or replace function public._media_for_me(p_name text)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select public._posts_media_name_ok(p_name, public.my_code())
      or exists (select 1 from public.media_assets m join public.post_media pm on pm.asset_id = m.id
                  where (m.path = p_name or m.thumb_path = p_name)
                    and (exists (select 1 from public._post_for_me(pm.post_id))
                         or (public.is_admin() and exists (select 1 from public.reports r where r.post_id = pm.post_id))))
$function$;

-- The posts with these numbers, as the app shows them. It does not look who may see them: the callers do
create or replace function public._posts_out(p_ids bigint[])
returns table (id bigint, at timestamptz, code text, mine boolean, body text, audience text, chosen text[],
               media_path text, media jsonb, likes bigint, liked boolean, comments bigint)
language sql stable security definer set search_path to 'public'
as $function$
  with me as (select public.my_user() as u, public._blocked_with(public.my_code()) as hide)
  select p.id, p.at, o.code, p.owner = me.u, p.body,
         case when p.owner = me.u then p.audience end,
         case when p.owner = me.u and p.audience = 'chosen' then
           (select array_agg(a.code order by a.code) from public.post_audience pa
              join public.accounts a on a."user" = pa."user" where pa.post_id = p.id) end,
         p.media_path,
         coalesce((select jsonb_agg(jsonb_build_object('kind', pm.kind, 'path', m.path, 'thumb', m.thumb_path,
                                                       'w', m.width, 'h', m.height, 'dur', m.duration_s, 'alt', pm.alt_text)
                                    order by pm.pos)
                     from public.post_media pm join public.media_assets m on m.id = pm.asset_id
                    where pm.post_id = p.id), '[]'::jsonb),
         (select count(*) from public.post_likes l where l.post_id = p.id),
         exists (select 1 from public.post_likes l where l.post_id = p.id and l."user" = me.u),
         (select count(*) from public.post_comments k where k.post_id = p.id and not (k."user" = any (me.hide)))
    from me, public.posts p join public.accounts o on o."user" = p.owner
   where p.id = any (p_ids)
   order by p.id desc
$function$;

-- ---------------------------------------------------------------------------
-- 4. The bucket's policies. Only the files of posts-media; chat-media stays as it is
-- ---------------------------------------------------------------------------
drop policy if exists posts_media_insert on storage.objects;
create policy posts_media_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'posts-media' and public._posts_media_name_ok(name, public.my_code()));
drop policy if exists posts_media_read on storage.objects;
create policy posts_media_read on storage.objects
  for select to authenticated
  using (bucket_id = 'posts-media' and public._media_for_me(name));

-- ---------------------------------------------------------------------------
-- 5. Files. Upload first (posts-media/<your code>/<name>), then say what it is
-- ---------------------------------------------------------------------------
-- Answers with the number of the file. The same file again (the same sha256) answers with the one that is kept,
-- and the new copy is taken out later (posts_media_sweep). 150 MB for each person, files and small pictures together.
create or replace function public.media_register(p_path text, p_thumb text, p_kind text, p_bytes integer,
                                                 p_w integer, p_h integer, p_dur integer, p_sha text)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_code text := public.my_code(); v_id bigint;
        v_size bigint; v_type text; v_tsize bigint := 0; v_ttype text; v_used bigint;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me) then raise exception 'account_suspended'; end if;
  if (p_kind in ('image', 'video')) is not true or (coalesce(p_sha, '') ~ '^[0-9a-f]{64}$') is not true
     or not public._posts_media_name_ok(p_path, v_code)
     or (p_kind = 'image') <> (p_path ~ '\.(webp|jpg|jpeg|png)$')
     or (p_thumb is not null and (not public._posts_media_name_ok(p_thumb, v_code) or p_thumb = p_path
                                  or p_thumb !~ '\.(webp|jpg|jpeg|png)$'))
     or (p_kind = 'video' and (p_thumb is null or p_dur is null))
     or p_w not between 1 and 10000 or p_h not between 1 and 10000 or p_dur < 0 then
    raise exception 'bad_media';
  end if;
  select m.id into v_id from public.media_assets m where m.owner = v_me and (m.sha256 = p_sha or m.path = p_path) limit 1;
  if found then return v_id; end if;

  select (o.metadata->>'size')::bigint, o.metadata->>'mimetype' into v_size, v_type
    from storage.objects o where o.bucket_id = 'posts-media' and o.name = p_path;
  if v_size is null or v_size <> p_bytes or (coalesce(v_type, '') like p_kind || '/%') is not true then
    raise exception 'bad_media';
  end if;
  if p_thumb is not null then
    select (o.metadata->>'size')::bigint, o.metadata->>'mimetype' into v_tsize, v_ttype
      from storage.objects o where o.bucket_id = 'posts-media' and o.name = p_thumb;
    if v_tsize is null or v_tsize > 400000 or (coalesce(v_ttype, '') like 'image/%') is not true then
      raise exception 'bad_media';
    end if;
  end if;
  if p_kind = 'video' and p_dur > 30 then raise exception 'too_long'; end if;
  if v_size > (case p_kind when 'image' then 6291456 else 26214400 end) then raise exception 'too_big'; end if;
  if (select count(*) from public.media_assets m where m.owner = v_me and m.at > now() - interval '1 day') >= 200 then
    raise exception 'too_many';
  end if;
  select coalesce(sum(m.bytes::bigint + m.thumb_bytes), 0) into v_used from public.media_assets m where m.owner = v_me;
  if v_used + v_size + v_tsize > 157286400 then raise exception 'quota'; end if;

  insert into public.media_assets (owner, path, thumb_path, kind, bytes, thumb_bytes, width, height, duration_s, sha256)
  values (v_me, p_path, p_thumb, p_kind, v_size, v_tsize, p_w, p_h, case when p_kind = 'video' then p_dur end, p_sha)
  returning id into v_id;
  return v_id;
end $function$;

-- How much of the 150 MB is used, in bytes
create or replace function public.media_used()
returns bigint
language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(sum(m.bytes::bigint + m.thumb_bytes), 0) from public.media_assets m where m.owner = public.my_user()
$function$;

-- For "cleanup" (service role): files that reached no post within a day go. Answers with how many
create or replace function public.posts_media_sweep()
returns integer
language plpgsql security definer set search_path to 'public'
as $function$
declare n integer; k integer;
begin
  delete from public.media_assets m
   where m.at < now() - interval '1 day'
     and not exists (select 1 from public.post_media pm where pm.asset_id = m.id);
  get diagnostics n = row_count;
  insert into public.posts_media_trash (path)
  select o.name from storage.objects o
   where o.bucket_id = 'posts-media' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.media_assets m where m.path = o.name or m.thumb_path = o.name)
  on conflict (path) do nothing;
  get diagnostics k = row_count;
  return n + k;
end $function$;

-- ---------------------------------------------------------------------------
-- 6. Posts
-- ---------------------------------------------------------------------------
-- p_assets: the numbers of the files, in their order. p_alts: the description of each, in the same order.
-- p_audience: friends, chosen (p_chosen: the codes of the friends) or me. Answers with the number of the post.
create or replace function public.post_publish(p_body text, p_assets bigint[] default null, p_alts text[] default null,
                                               p_audience text default 'friends', p_chosen text[] default null)
returns bigint
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_code text := public.my_code();
        v_body text := nullif(btrim(p_body, E' \t\r\n'), ''); v_aud text := coalesce(p_audience, 'friends');
        v_assets bigint[] := coalesce(p_assets, '{}'); v_n integer; v_img integer; v_vid integer;
        v_users text[]; v_id bigint;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me) then raise exception 'account_suspended'; end if;
  v_n := coalesce(array_length(v_assets, 1), 0);
  if v_body is null and v_n = 0 then raise exception 'empty'; end if;
  if char_length(v_body) > 2000 then raise exception 'too_long'; end if;
  if array_position(v_assets, null) is not null
     or (select count(distinct a) from unnest(v_assets) a) <> v_n then raise exception 'bad_media'; end if;
  select count(*) filter (where m.kind = 'image'), count(*) filter (where m.kind = 'video') into v_img, v_vid
    from public.media_assets m where m.id = any (v_assets) and m.owner = v_me;
  if v_img + v_vid <> v_n then raise exception 'bad_media'; end if;
  if v_img > 20 or v_vid > 1 then raise exception 'too_many_media'; end if;
  if coalesce(array_length(p_alts, 1), 0) > v_n
     or exists (select 1 from unnest(p_alts) t where char_length(btrim(t)) > 300) then raise exception 'too_long'; end if;
  if v_aud not in ('friends', 'chosen', 'me') then raise exception 'bad_audience'; end if;
  if v_aud = 'chosen' then
    select coalesce(array_agg(distinct a."user"), '{}') into v_users from public.accounts a
     where a.code = any (coalesce(p_chosen, '{}')) and a.code <> v_code and public.story_visible(a.code);
    if cardinality(v_users) = 0 or cardinality(v_users) > 300
       or cardinality(v_users) <> (select count(distinct c) from unnest(p_chosen) c) then raise exception 'bad_audience'; end if;
  end if;
  if (select count(*) from public.posts p where p.owner = v_me and p.at > now() - interval '1 day') >= 30 then
    raise exception 'too_many';
  end if;

  insert into public.posts (owner, body, audience, media_count) values (v_me, v_body, v_aud, v_n) returning id into v_id;
  insert into public.post_media (post_id, asset_id, pos, kind, alt_text)
  select v_id, a.id, a.ord - 1, m.kind, nullif(btrim(p_alts[a.ord]), '')
    from unnest(v_assets) with ordinality a(id, ord) join public.media_assets m on m.id = a.id;
  if v_aud = 'chosen' then
    insert into public.post_audience (post_id, "user") select v_id, u from unnest(v_users) u;
  end if;
  return v_id;
end $function$;

-- Words, descriptions and who sees it. p_body is the new words (empty: none). p_alts and p_audience: null leaves them as they are
create or replace function public.post_edit(p_id bigint, p_body text, p_alts text[] default null,
                                            p_audience text default null, p_chosen text[] default null)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_code text := public.my_code(); v_post public.posts;
        v_body text := nullif(btrim(p_body, E' \t\r\n'), ''); v_users text[];
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me) then raise exception 'account_suspended'; end if;
  select * into v_post from public.posts p where p.id = p_id and p.owner = v_me for update;
  if not found then raise exception 'not_found'; end if;
  if char_length(v_body) > 2000 then raise exception 'too_long'; end if;
  if v_body is null and v_post.media_path is null and v_post.media_count = 0 then raise exception 'empty'; end if;
  if p_alts is not null and (coalesce(array_length(p_alts, 1), 0) > v_post.media_count
     or exists (select 1 from unnest(p_alts) t where char_length(btrim(t)) > 300)) then raise exception 'too_long'; end if;
  if p_audience is not null then
    if p_audience not in ('friends', 'chosen', 'me') then raise exception 'bad_audience'; end if;
    if p_audience = 'chosen' then
      select coalesce(array_agg(distinct a."user"), '{}') into v_users from public.accounts a
       where a.code = any (coalesce(p_chosen, '{}')) and a.code <> v_code and public.story_visible(a.code);
      if cardinality(v_users) = 0 or cardinality(v_users) > 300
         or cardinality(v_users) <> (select count(distinct c) from unnest(p_chosen) c) then raise exception 'bad_audience'; end if;
    end if;
  end if;

  update public.posts p set body = v_body, audience = coalesce(p_audience, p.audience) where p.id = p_id;
  if p_alts is not null then
    update public.post_media pm set alt_text = nullif(btrim(p_alts[pm.pos + 1]), '') where pm.post_id = p_id;
  end if;
  if p_audience is not null then
    delete from public.post_audience a where a.post_id = p_id;
    if p_audience = 'chosen' then
      insert into public.post_audience (post_id, "user") select p_id, u from unnest(v_users) u;
    end if;
  end if;
end $function$;

-- As post_list, with the files, and with who sees it when it is mine. The newest first.
-- p_code: the posts of one person. Without it: mine and those of all my friends. p_before: the last number that came.
create or replace function public.post_list2(p_code text default null, p_before bigint default null, p_limit integer default 20)
returns table (id bigint, at timestamptz, code text, mine boolean, body text, audience text, chosen text[],
               media_path text, media jsonb, likes bigint, liked boolean, comments bigint)
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_me public.accounts; v_codes text[]; v_ids bigint[]; v_max int := least(greatest(coalesce(p_limit, 20), 1), 50);
begin
  select * into v_me from public.accounts a where a."user" = public.my_user();
  if not found then raise exception 'not_signed_in'; end if;
  v_codes := case when p_code is not null then array[p_code]
                  else array(select jsonb_array_elements_text(coalesce(to_jsonb(v_me.friends), '[]'::jsonb))) || v_me.code end;
  v_ids := array(
    select p.id from public.accounts o
     cross join lateral (select x.id from public.posts x
                          where x.owner = o."user" and (p_before is null or x.id < p_before)
                            and (x.owner = v_me."user" or x.audience = 'friends'
                                 or (x.audience = 'chosen'
                                     and exists (select 1 from public.post_audience a where a.post_id = x.id and a."user" = v_me."user")))
                          order by x.id desc limit v_max) p
     where o.code = any (v_codes) and public.story_visible(o.code)
     order by p.id desc limit v_max);
  return query select * from public._posts_out(v_ids);
end $function$;

-- One post, as post_list2 gives it (the card of a post in a chat opens with this)
create or replace function public.post_get(p_id bigint)
returns table (id bigint, at timestamptz, code text, mine boolean, body text, audience text, chosen text[],
               media_path text, media jsonb, likes bigint, liked boolean, comments bigint)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if public.my_user() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public._post_for_me(p_id)) then raise exception 'not_found'; end if;
  return query select * from public._posts_out(array[p_id]);
end $function$;

-- The phones with the version before this: as it was, without the posts that they cannot show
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
                             and x.media_count = 0 and x.audience = 'friends'
                           order by x.id desc limit v_max) p
     where o.code = any (v_codes) and public.story_visible(o.code)
     order by p.id desc limit v_max;
end $function$;

-- ---------------------------------------------------------------------------
-- 7. Reports. The words as before, and how many photos or videos the post has.
--    An admin opens them with admin_post_media and a link for one hour
-- ---------------------------------------------------------------------------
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
    || coalesce(E'\nhttps://ssernjzfqktyeatnwvwa.supabase.co/storage/v1/object/public/chat-media/' || v_post.media_path, '')
    || case when v_post.media_count > 0 then E'\n[' || v_post.media_count || ' صورة أو فيديو]' else '' end;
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

-- The files of a reported post, in their order: [{kind, path, thumb, alt}]. Admins only
create or replace function public.admin_post_media(p_report bigint)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_post bigint;
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  select r.post_id into v_post from public.reports r where r.id = p_report;
  if v_post is null then raise exception 'not_found'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', pm.kind, 'path', m.path, 'thumb', m.thumb_path, 'alt', pm.alt_text)
                                    order by pm.pos)
                     from public.post_media pm join public.media_assets m on m.id = pm.asset_id
                    where pm.post_id = v_post), '[]'::jsonb);
end $function$;

-- ---------------------------------------------------------------------------
-- 8. Who may call what
-- ---------------------------------------------------------------------------
revoke all on function public._post_media_gone(), public._media_asset_gone(), public._posts_out(bigint[]),
  public.posts_media_sweep(), public._post_for_me(bigint) from public, anon, authenticated;
grant execute on function public.posts_media_sweep() to service_role;
-- The two that the bucket's policies use, for signed-in people only
revoke all on function public._posts_media_name_ok(text, text), public._media_for_me(text) from public, anon;
grant execute on function public._posts_media_name_ok(text, text), public._media_for_me(text) to authenticated;
revoke all on function public.media_register(text, text, text, integer, integer, integer, integer, text), public.media_used(),
  public.post_publish(text, bigint[], text[], text, text[]), public.post_edit(bigint, text, text[], text, text[]),
  public.post_list2(text, bigint, integer), public.post_get(bigint), public.post_list(text, bigint, integer),
  public.post_report(bigint, bigint, text, text), public.admin_post_media(bigint) from public, anon;
grant execute on function public.media_register(text, text, text, integer, integer, integer, integer, text), public.media_used(),
  public.post_publish(text, bigint[], text[], text, text[]), public.post_edit(bigint, text, text[], text, text[]),
  public.post_list2(text, bigint, integer), public.post_get(bigint), public.post_list(text, bigint, integer),
  public.post_report(bigint, bigint, text, text), public.admin_post_media(bigint) to authenticated;
