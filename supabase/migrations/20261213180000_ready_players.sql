-- «🎯 جاهز للعب»: people who switch it on show up, for a short time, to the friends
-- of their friends, with their name, the game and a level from their wins. No chat,
-- no photo. Game invites and moves between two people who are not friends go through
-- a separate inbox (inbox_play_<code>) that only carries game signals, never calls.

create table if not exists public.play_ready (
  owner_code text primary key,
  game       text not null,
  until      timestamptz not null,
  at         timestamptz not null default now()
);
alter table public.play_ready enable row level security;
revoke all on public.play_ready from anon, authenticated;

-- Two people who added each other and did not block each other
create or replace function public._mutual_friends(a text, b text)
returns boolean language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and a <> b and exists (
    select 1 from public.accounts x join public.accounts y on y.code::text = b
     where x.code::text = a and public._has(x.friends, b) and public._has(y.friends, a))
    and not public.is_blocked_pair(a, b)
$$;

-- b is a friend of a friend of a (a mutual friend m in the middle), and the two did not block each other
create or replace function public._friend_of_friend(a text, b text)
returns boolean language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and a <> b
    and not public.is_blocked_pair(a, b)
    and exists (
      select 1 from public.accounts x
        cross join lateral jsonb_array_elements_text(coalesce(x.friends, '[]'::jsonb)) as m(c)
       where x.code::text = a
         and public._mutual_friends(a, m.c)
         and public._mutual_friends(m.c, b))
$$;

-- Switch «جاهز للعب» on for 15, 30 or 60 minutes, or off with 0. Returns the end time (null when off).
create or replace function public.set_play_ready(p_game text, p_minutes integer)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_code text; v_until timestamptz;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  if coalesce(p_minutes, 0) = 0 then
    -- off: gone from the list at once; a game already started can still finish
    update public.play_ready set until = least(until, now()) where owner_code = v_code;
    return null;
  end if;
  if p_minutes not in (15, 30, 60) then raise exception 'bad_minutes'; end if;
  if p_game is null or p_game not in ('any','xo','uno','snakes','chess','blockblast','memory') then
    raise exception 'bad_game';
  end if;
  delete from public.play_ready where until < now() - interval '1 day';
  v_until := now() + make_interval(mins => p_minutes);
  insert into public.play_ready (owner_code, game, until, at) values (v_code, p_game, v_until, now())
  on conflict (owner_code) do update set game = excluded.game, until = excluded.until, at = now();
  return v_until;
end $$;

-- Your own setting
create or replace function public.my_play_ready()
returns table (game text, until timestamptz)
language sql stable security definer set search_path = public as $$
  select r.game, r.until from public.play_ready r
   where r.owner_code = public.my_code() and r.until > now()
$$;

-- People ready to play now: your mutual friends and the friends of your friends.
-- via_name is a mutual friend you share (you already know that name).
-- wins is null when the person hides their wins.
create or replace function public.ready_players()
returns table (code text, name text, game text, until timestamptz, wins integer, is_friend boolean, via_name text)
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  v_code := public.my_code();
  if v_code is null then return; end if;
  return query
    select r.owner_code,
           left(coalesce(nullif(a.name, ''), a."user"::text), 40),
           r.game, r.until,
           case when coalesce(s.show_wins, true) then
             (select count(*)::int from public.game_wins w
               where w.winner_code = r.owner_code and (r.game = 'any' or w.game = r.game))
           end,
           public._mutual_friends(v_code, r.owner_code),
           (select left(coalesce(nullif(mm.name, ''), mm."user"::text), 40)
              from public.accounts x
              cross join lateral jsonb_array_elements_text(coalesce(x.friends, '[]'::jsonb)) as m(c)
              join public.accounts mm on mm.code::text = m.c
             where x.code::text = v_code
               and public._mutual_friends(v_code, m.c)
               and public._mutual_friends(m.c, r.owner_code)
             limit 1)
      from public.play_ready r
      join public.accounts a on a.code::text = r.owner_code
      left join public.game_stats_settings s on s.owner_code = r.owner_code
     where r.until > now()
       and r.owner_code <> v_code
       and (public._mutual_friends(v_code, r.owner_code) or public._friend_of_friend(v_code, r.owner_code))
     order by r.at desc
     limit 50;
end $$;

-- May I send game signals to this person? Friends of friends only, while one of the
-- two switched «جاهز للعب» on in the last two hours (so a game can finish).
create or replace function public.can_play_with(p_target text)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  v_code := public.my_code();
  if v_code is null or p_target is null or p_target = v_code then return false; end if;
  if public.is_blocked_pair(v_code, p_target) then return false; end if;
  if not exists (select 1 from public.play_ready r
                  where r.owner_code in (v_code, p_target) and r.until > now() - interval '2 hours') then
    return false;
  end if;
  return public._mutual_friends(v_code, p_target) or public._friend_of_friend(v_code, p_target);
end $$;

revoke all on function public._mutual_friends(text, text) from public, anon, authenticated;
revoke all on function public._friend_of_friend(text, text) from public, anon, authenticated;
revoke all on function public.set_play_ready(text, integer) from public, anon;
revoke all on function public.my_play_ready() from public, anon;
revoke all on function public.ready_players() from public, anon;
revoke all on function public.can_play_with(text) from public, anon;
grant execute on function public.set_play_ready(text, integer) to authenticated;
grant execute on function public.my_play_ready() to authenticated;
grant execute on function public.ready_players() to authenticated;
grant execute on function public.can_play_with(text) to authenticated;

-- Realtime doors: same as before, plus inbox_play_<code> (read your own; send while can_play_with)
create or replace function public.rt_topic_allowed(p_topic text, p_write boolean)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_user text;
  v_code text;
  v_gid  text;
  v_exp  timestamptz;
begin
  if public.tfa_uid() is null or p_topic is null then return false; end if;
  v_user := public.my_user();
  v_code := public.my_code();

  if p_topic in ('acc_all_seen', 'grps_all') then return true; end if;
  if p_topic = 'global_online_room' then return false; end if;

  if starts_with(p_topic, 'acc_') then
    return v_user is not null and p_topic = 'acc_' || v_user;
  end if;
  if starts_with(p_topic, 'global_unread_') then
    return v_user is not null and p_topic = 'global_unread_' || v_user;
  end if;
  if starts_with(p_topic, 'msgs_') then
    return coalesce(public.chat_allowed(substr(p_topic, 6), v_user, v_code), false);
  end if;
  if starts_with(p_topic, 'inbox_call_') then
    if v_code is null then return false; end if;
    if substr(p_topic, 12) = v_code then return true; end if;
    return p_write and public.can_ring(substr(p_topic, 12));
  end if;
  if starts_with(p_topic, 'inbox_play_') then
    if v_code is null then return false; end if;
    if substr(p_topic, 12) = v_code then return true; end if;
    return p_write and public.can_play_with(substr(p_topic, 12));
  end if;
  if starts_with(p_topic, 'room_av_') then
    select g.id::text into v_gid from public.groups g where g.code::text = substr(p_topic, 9) limit 1;
    return v_gid is not null and public.group_member_name(v_gid) is not null;
  end if;
  if starts_with(p_topic, 'temp_room_') then
    select g.id::text, g.expires_at into v_gid, v_exp from public.groups g
     where g.code::text = substr(p_topic, 11) limit 1;
    return v_gid is not null and (v_exp is null or v_exp > now());
  end if;
  if starts_with(p_topic, 'guest_grp_watch_') then
    return public.group_member_name(substr(p_topic, 17)) is not null;
  end if;
  if starts_with(p_topic, 'game_') then return true; end if;
  return false;
end $function$;
