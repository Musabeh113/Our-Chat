-- Our Chat: allow each newly uploaded status image to be permanent or expire after 24 hours.
-- The database remains authoritative for owner identity and expiry time.

alter table public.stories
  alter column expires_at drop not null;

alter table public.stories
  add column if not exists is_permanent boolean not null default false;

create index if not exists stories_expiry_cleanup_idx
  on public.stories (expires_at)
  where expires_at is not null;

alter table public.stories
  drop constraint if exists stories_lifetime_consistent;

alter table public.stories
  add constraint stories_lifetime_consistent
  check (
    (is_permanent = true and expires_at is null)
    or
    (is_permanent = false and expires_at is not null)
  );

create or replace function public.stories_stamp() returns trigger
language plpgsql set search_path = public as $$
declare
  v_user text;
  v_code text;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  v_user := public.my_user();
  v_code := public.my_code();
  if v_code is null or v_user is null then
    raise exception 'not_signed_in';
  end if;

  -- Keep the existing concurrent story limit, counting all still-active stories.
  if (
    select count(*)
    from public.stories s
    where s.owner_code = v_code
      and (s.expires_at is null or s.expires_at > now())
  ) >= 30 then
    raise exception 'too_many_stories';
  end if;

  new.owner_user := v_user;
  new.owner_code := v_code;
  new.created_at := now();
  new.is_permanent := coalesce(new.is_permanent, false);

  if new.is_permanent then
    new.expires_at := null;
  else
    new.expires_at := now() + interval '24 hours';
  end if;

  return new;
end
$$;

-- Friends can only read non-expired stories; owners can read their own rows
-- so their client can clean up expired rows if the scheduled cleaner has not run.
drop policy if exists stories_read on public.stories;
create policy stories_read on public.stories
  for select to authenticated
  using (
    owner_code = (select public.my_code())
    or (
      (expires_at is null or expires_at > now())
      and public.story_visible(owner_code)
    )
  );

-- Keep deletion limited to the owner of the story.
drop policy if exists stories_delete on public.stories;
create policy stories_delete on public.stories
  for delete to authenticated
  using (owner_code = (select public.my_code()));

-- Record a view only while the story is still available to that mutual friend.
create or replace function public.mark_story_seen(p_id bigint) returns void
language sql security definer set search_path = public as $$
  insert into public.story_views (story_id, viewer_code)
  select s.id, public.my_code()
  from public.stories s
  where s.id = p_id
    and (s.expires_at is null or s.expires_at > now())
    and public.my_code() is not null
    and s.owner_code <> public.my_code()
    and public.story_visible(s.owner_code)
  on conflict do nothing
$$;

revoke all on function public.mark_story_seen(bigint) from public, anon;
grant execute on function public.mark_story_seen(bigint) to authenticated;
