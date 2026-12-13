-- «تحدياتي» + Block Blast on the server:
-- Part 1 (this file's end): your results against friends in every game, from game_wins.
-- Block Blast on the server: best scores for the friends' leaderboard, and the results
-- of each 2-minute friend challenge for «تحدياتي».
-- Scores are reported by each player's phone, so the database checks what it can:
-- a sane score, a known kind, friends only, and a cap on how fast results come in.

-- Best score per person, per kind, per day (UAE date). Weekly = best of the week's days.
create table if not exists public.bb_best (
  owner_code text not null,
  kind       text not null check (kind in ('solo','daily')),
  day        date not null,
  score      integer not null check (score >= 0),
  at         timestamptz not null default now(),
  primary key (owner_code, kind, day)
);
create index if not exists bb_best_day_idx on public.bb_best (kind, day);

-- One row per player per challenge: the score that player's phone reported.
create table if not exists public.bb_challenge_scores (
  session_id  text not null,
  player_code text not null,
  roster      jsonb not null default '[]'::jsonb,  -- [{code,name}] as the phone saw it
  score       integer not null check (score >= 0),
  at          timestamptz not null default now(),
  primary key (session_id, player_code)
);
create index if not exists bb_ch_player_idx on public.bb_challenge_scores (player_code, at desc);

alter table public.bb_best enable row level security;
alter table public.bb_challenge_scores enable row level security;
-- Only the functions below touch these tables
revoke all on public.bb_best from anon, authenticated;
revoke all on public.bb_challenge_scores from anon, authenticated;

create or replace function public._uae_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Dubai')::date $$;

-- Save a finished game. Returns your best for that kind today, or -1 if it was not counted.
create or replace function public.submit_bb_score(p_kind text, p_score integer)
returns integer
language plpgsql security definer set search_path = public as $$
declare v_code text; v_day date; v_best int; v_last timestamptz;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  if p_kind is null or p_kind not in ('solo','daily') then return -1; end if;
  if p_score is null or p_score < 0 or p_score > 200000 then return -1; end if;
  v_day := public._uae_today();
  -- one result every 8 seconds at most
  select max(at) into v_last from public.bb_best where owner_code = v_code;
  if v_last is not null and v_last > now() - interval '8 seconds' then
    select score into v_best from public.bb_best where owner_code = v_code and kind = p_kind and day = v_day;
    return coalesce(v_best, -1);
  end if;
  insert into public.bb_best (owner_code, kind, day, score) values (v_code, p_kind, v_day, p_score)
  on conflict (owner_code, kind, day) do update
     set score = greatest(public.bb_best.score, excluded.score),
         at = case when excluded.score > public.bb_best.score then now() else public.bb_best.at end;
  select score into v_best from public.bb_best where owner_code = v_code and kind = p_kind and day = v_day;
  return v_best;
end $$;

-- Leaderboard: you and your mutual friends who show their game results.
-- p_kind 'solo' or 'daily'; p_period 'day' or 'week' (week starts Monday, UAE date).
create or replace function public.get_bb_leaderboard(p_kind text, p_period text)
returns table (code text, score integer, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_code text; v_from date; v_today date;
begin
  v_code := public.my_code();
  if v_code is null then return; end if;
  if p_kind not in ('solo','daily') then return; end if;
  v_today := public._uae_today();
  v_from := case when p_period = 'week' then date_trunc('week', v_today)::date else v_today end;
  return query
    with circle as (
      select v_code as c
      union
      select f.c from public.accounts me
        cross join lateral jsonb_array_elements_text(coalesce(to_jsonb(me.friends), '[]'::jsonb)) as f(c)
       where me.auth_id = auth.uid()
    )
    select b.owner_code, max(b.score)::int, b.owner_code = v_code
      from public.bb_best b
      join circle on circle.c = b.owner_code
      left join public.game_stats_settings s on s.owner_code = b.owner_code
     where b.kind = p_kind and b.day between v_from and v_today
       and (b.owner_code = v_code
            or (public.story_visible(b.owner_code) and coalesce(s.show_wins, true)))
     group by b.owner_code
     order by 2 desc
     limit 50;
end $$;

-- Save your score in a finished friend challenge. Returns true if it was saved.
create or replace function public.record_bb_challenge(p_session text, p_roster jsonb, p_score integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_code text; v_n int; v_friend boolean; v_last timestamptz; v_day int;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  if p_session is null or p_session !~ '^blockblast_[A-Za-z0-9_]{4,60}$' then return false; end if;
  if p_score is null or p_score < 0 or p_score > 100000 then return false; end if;
  if p_roster is null or jsonb_typeof(p_roster) <> 'array' then return false; end if;
  v_n := jsonb_array_length(p_roster);
  if v_n < 2 or v_n > 4 or length(p_roster::text) > 1200 then return false; end if;
  -- you must be in it, and at least one other player must be your mutual friend
  if not exists (select 1 from jsonb_array_elements(p_roster) r where r->>'code' = v_code) then return false; end if;
  select bool_or(public.story_visible(r->>'code')) into v_friend
    from jsonb_array_elements(p_roster) r where r->>'code' <> v_code;
  if not coalesce(v_friend, false) then return false; end if;
  select max(at) into v_last from public.bb_challenge_scores where player_code = v_code;
  if v_last is not null and v_last > now() - interval '30 seconds' then return false; end if;
  select count(*) into v_day from public.bb_challenge_scores where player_code = v_code and at > now() - interval '1 day';
  if v_day >= 80 then return false; end if;
  insert into public.bb_challenge_scores (session_id, player_code, roster, score)
  values (p_session, v_code,
          (select coalesce(jsonb_agg(jsonb_build_object('code', left(r->>'code', 40), 'name', left(coalesce(r->>'name',''), 40))), '[]'::jsonb)
             from jsonb_array_elements(p_roster) r),
          p_score)
  on conflict (session_id, player_code) do nothing;
  return found;
end $$;

-- «تحدياتي»: your last challenges, with every score the players saved.
create or replace function public.get_my_bb_challenges(p_limit integer default 20)
returns table (session_id text, at timestamptz, roster jsonb, scores jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  v_code := public.my_code();
  if v_code is null then return; end if;
  return query
    select m.session_id, m.at, m.roster,
           (select jsonb_object_agg(o.player_code, o.score) from public.bb_challenge_scores o where o.session_id = m.session_id)
      from public.bb_challenge_scores m
     where m.player_code = v_code
     order by m.at desc
     limit greatest(1, least(coalesce(p_limit, 20), 50));
end $$;

revoke all on function public._uae_today() from public, anon;
revoke all on function public.submit_bb_score(text, integer) from public, anon;
revoke all on function public.get_bb_leaderboard(text, text) from public, anon;
revoke all on function public.record_bb_challenge(text, jsonb, integer) from public, anon;
revoke all on function public.get_my_bb_challenges(integer) from public, anon;
grant execute on function public._uae_today() to authenticated;
grant execute on function public.submit_bb_score(text, integer) to authenticated;
grant execute on function public.get_bb_leaderboard(text, text) to authenticated;
grant execute on function public.record_bb_challenge(text, jsonb, integer) to authenticated;
grant execute on function public.get_my_bb_challenges(integer) to authenticated;

-- Deleting an account also removes its Block Blast scores (and any «أضف اللي جنبي» request)
create or replace function public.delete_account_data(p_uid uuid)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_user text; v_code text; v_like text;
begin
  select a."user"::text, a.code::text into v_user, v_code from public.accounts a where a.auth_id = p_uid;
  if v_user is null then return null; end if;
  v_like := public._like_esc(v_code);

  delete from public.messages where chat_id in (select 'group_' || s from public._solo_groups(v_user) s);
  delete from public.join_requests where group_id in (select s from public._solo_groups(v_user) s);
  delete from public.group_guests where group_id in (select s::text from public._solo_groups(v_user) s);
  delete from public.groups where id in (select s from public._solo_groups(v_user) s);

  update public.groups g
     set owner = (select x from jsonb_array_elements_text(to_jsonb(public._fr_del(g.members, v_user))) x limit 1)
   where g.owner::text = v_user;
  update public.groups g set members = public._fr_del(g.members, v_user)
   where public._has(g.members, v_user);
  delete from public.join_requests where from_user = v_user;
  delete from public.group_guests where auth_id = p_uid;

  update public.accounts a set friends = public._fr_del(a.friends, v_code)
   where public._has(a.friends, v_code);
  delete from public.nicknames where owner_user = v_user or friend_code = v_code;

  delete from public.stories where owner_code = v_code;
  delete from public.story_views where viewer_code = v_code;

  delete from public.game_wins where winner_code = v_code;
  update public.game_wins set opponent_code = null where opponent_code = v_code;
  delete from public.game_stats_settings where owner_code = v_code;

  delete from public.bb_best where owner_code = v_code;
  delete from public.bb_challenge_scores where player_code = v_code;
  delete from public.nearby_waits where code = v_code or target = v_code;
  delete from public.chat_timers
   where chat_id = 'saved_' || v_user
      or chat_id like v_like || '\_%'
      or chat_id like '%\_' || v_like
      or chat_id in (select 'group_' || s from public._solo_groups(v_user) s);

  delete from public.messages
   where from_user = v_user
      or chat_id = 'saved_' || v_user
      or chat_id like v_like || '\_%'
      or chat_id like '%\_' || v_like;

  delete from public.notify_log where auth_id = p_uid;
  delete from public.reset_codes where username = v_user;
  delete from public.account_private where "user" = v_user;
  delete from public.accounts where "user" = v_user;
  return v_user;
end $function$;
revoke all on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;

-- «تحدياتي»: your games against friends (all games), newest first.
create index if not exists game_wins_opp_idx on public.game_wins (opponent_code, at desc);
create index if not exists game_wins_win_idx on public.game_wins (winner_code, at desc);

create or replace function public.get_my_matches(p_limit integer default 40)
returns table (game text, won boolean, other_code text, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  v_code := public.my_code();
  if v_code is null then return; end if;
  return query
    select w.game, (w.winner_code = v_code),
           case when w.winner_code = v_code then w.opponent_code else w.winner_code end,
           w.at
      from public.game_wins w
     where (w.winner_code = v_code and w.opponent_code is not null)
        or w.opponent_code = v_code
     order by w.at desc
     limit greatest(1, least(coalesce(p_limit, 40), 100));
end $$;

-- «تحدياتي»: head to head with each friend you played (wins each way, last game).
create or replace function public.get_my_rivals()
returns table (other_code text, my_wins integer, their_wins integer, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  v_code := public.my_code();
  if v_code is null then return; end if;
  return query
    select x.o, (count(*) filter (where x.won))::int, (count(*) filter (where not x.won))::int, max(x.at)
      from (
        select case when w.winner_code = v_code then w.opponent_code else w.winner_code end as o,
               (w.winner_code = v_code) as won, w.at
          from public.game_wins w
         where (w.winner_code = v_code and w.opponent_code is not null)
            or w.opponent_code = v_code
      ) x
     where x.o is not null
     group by x.o
     order by max(x.at) desc
     limit 30;
end $$;

revoke all on function public.get_my_matches(integer) from public, anon;
revoke all on function public.get_my_rivals() from public, anon;
grant execute on function public.get_my_matches(integer) to authenticated;
grant execute on function public.get_my_rivals() to authenticated;
