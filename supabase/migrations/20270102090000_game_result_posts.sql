-- Game results on a person's page: «فزت على سارة في الشطرنج», a loss, or a new record, as a post.
--
-- A result is posted by hand (a button when a round ends) or by itself, when the person turned that on
-- (off at first). Who sees it: all my friends, or only me.
--
-- The other player is named only when the server can see the round: a win against a friend is a row that the
-- winner's phone wrote in game_wins (record_game_win), and a loss is the row that the other player's phone wrote.
-- The name is shown while that person is still a friend of the one who posted, has not blocked them, and has not
-- turned off «اسمي في نتائج أصحابي». Otherwise the post says «صديق». The name is read when the post is shown,
-- so a new name or a new choice reaches the posts that are already there.
--
-- Phones with the version before this see the words of the post (body), which the server writes in Arabic.
-- Nobody reads or writes the tables themselves. Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. What is kept
-- ---------------------------------------------------------------------------
-- g: game, r: win | loss | record, vs: friend | bot | solo, lvl: easy | medium | hard, sc: a score or seconds,
-- n: how many rounds the post holds, oc: the other player's code (never sent to the phones), auto: posted by itself
alter table public.posts add column if not exists game jsonb;

alter table public.game_stats_settings add column if not exists auto_post text not null default 'off';
alter table public.game_stats_settings add column if not exists post_audience text not null default 'friends';
alter table public.game_stats_settings add column if not exists mention_ok boolean not null default true;
do $$ begin
  alter table public.game_stats_settings add constraint game_stats_auto_ok check (auto_post in ('off', 'wins', 'all', 'records'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.game_stats_settings add constraint game_stats_aud_ok check (post_audience in ('friends', 'me'));
exception when duplicate_object then null; end $$;

-- A round is posted once by each of its two players
create table if not exists public.game_post_wins (
  win_id  bigint not null references public.game_wins (id) on delete cascade,
  side    text not null check (side in ('w', 'l')),
  post_id bigint not null references public.posts (id) on delete cascade,
  primary key (win_id, side)
);
create index if not exists game_post_wins_post_idx on public.game_post_wins (post_id);
alter table public.game_post_wins enable row level security;
revoke all on public.game_post_wins from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. The words, for the phones with the version before this
-- ---------------------------------------------------------------------------
create or replace function public._game_post_body(p_game jsonb, p_name text)
returns text
language plpgsql immutable set search_path to 'public'
as $function$
declare g text; lvl text; n int := coalesce((p_game->>'n')::int, 1); sc text; times text; who text;
begin
  g := case p_game->>'g' when 'xo' then 'إكس أو' when 'uno' then 'أونو' when 'snakes' then 'السلم والثعبان'
         when 'chess' then 'الشطرنج' when 'sudoku' then 'سودوكو' when 'blockblast' then 'بلوك بلاست'
         when 'memory' then 'الذاكرة' when 'numtrack' then 'تتبّع الأرقام' else 'لعبة' end;
  lvl := case p_game->>'lvl' when 'hard' then ' (صعب)' when 'medium' then ' (متوسط)' when 'easy' then ' (سهل)' else '' end;
  sc := translate(coalesce(p_game->>'sc', ''), '0123456789', '٠١٢٣٤٥٦٧٨٩');
  times := case when n > 1 then ' ' || translate(n::text, '0123456789', '٠١٢٣٤٥٦٧٨٩') || ' مرات' else '' end;
  who := case p_game->>'vs' when 'bot' then 'الروبوت' || lvl else coalesce(nullif(p_name, ''), 'صديق') end;
  if p_game->>'r' = 'record' then
    return '🎉 رقم قياسي جديد في ' || g || lvl || ': ' || sc
           || case when p_game->>'g' in ('sudoku', 'numtrack') then ' ث' else '' end;
  elsif p_game->>'r' = 'loss' then
    return '💪 خسرت أمام ' || who || ' في ' || g || times || '، والجولة القادمة لي';
  elsif p_game->>'vs' = 'solo' then
    return '🏆 أنهيت ' || g || lvl || times || case when sc <> '' then ' في ' || sc || ' ث' else '' end;
  end if;
  return '🏆 فزت على ' || who || ' في ' || g || times
         || case when sc <> '' and p_game->>'g' = 'blockblast' then ' (' || sc || ' نقطة)' else '' end;
end $function$;

-- May the other player of this post be named? (see the top of this file)
create or replace function public._game_post_name(p_owner text, p_game jsonb)
returns text
language sql stable security definer set search_path to 'public'
as $function$
  select o.name from public.accounts o join public.accounts w on w."user" = p_owner
    left join public.game_stats_settings s on s.owner_code = o.code
   where p_game ? 'oc' and o.code = p_game->>'oc'
     and public._has(w.friends, o.code) and public._has(o.friends, w.code)
     and not public.is_blocked_pair(w.code, o.code)
     and coalesce(s.mention_ok, true)
     and (p_game->>'r' <> 'loss' or coalesce(s.show_wins, true))
$function$;

-- ---------------------------------------------------------------------------
-- 3. Posting a result. Answers {id, merged, named}, or {skipped: off | cap} for one that posts by itself.
--    p_opponent: the code of the friend who played (vs friend). p_final: a loss that the other phone has not
--    written yet waits (not_yet); the phone asks again, and the last time with p_final, which posts without the name.
-- ---------------------------------------------------------------------------
create or replace function public.post_game_result(p_game text, p_result text, p_vs text, p_opponent text default null,
                                                   p_level text default null, p_score integer default null,
                                                   p_auto boolean default false, p_audience text default null,
                                                   p_final boolean default true)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_me text := public.my_user(); v_code text := public.my_code(); v_set public.game_stats_settings;
        v_aud text; v_win bigint; v_side text; v_oc text; v_game jsonb; v_last public.posts; v_id bigint; v_name text;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if public.is_banned(v_me) then raise exception 'account_suspended'; end if;
  if (p_game in ('xo', 'uno', 'snakes', 'chess', 'sudoku', 'blockblast', 'memory', 'numtrack')) is not true
     or (p_result in ('win', 'loss', 'record')) is not true or (p_vs in ('friend', 'bot', 'solo')) is not true
     or (p_level is not null and p_level not in ('easy', 'medium', 'hard'))
     or (p_score is not null and p_score not between 0 and 200000)
     or (p_result = 'record' and (p_vs <> 'solo' or p_score is null or p_game not in ('blockblast', 'sudoku', 'numtrack')))
     or (p_result = 'loss' and p_vs = 'solo') then
    raise exception 'bad_result';
  end if;
  select * into v_set from public.game_stats_settings s where s.owner_code = v_code;
  if coalesce(p_auto, false) then
    if coalesce(v_set.auto_post, 'off') = 'off'
       or (v_set.auto_post = 'records' and p_result <> 'record')
       or (v_set.auto_post = 'wins' and p_result = 'loss') then
      return jsonb_build_object('skipped', 'off');
    end if;
    v_aud := coalesce(v_set.post_audience, 'friends');
  else
    v_aud := coalesce(p_audience, v_set.post_audience, 'friends');
    if v_aud not in ('friends', 'me') then raise exception 'bad_audience'; end if;
  end if;

  -- A round with a friend: the row that the winner's phone wrote, not posted yet by this side
  if p_vs = 'friend' and p_opponent is not null and p_opponent <> v_code and public.story_visible(p_opponent) then
    v_side := case when p_result = 'win' then 'w' else 'l' end;
    select w.id into v_win from public.game_wins w
     where w.game = p_game and w.at > now() - interval '10 minutes'
       and ((p_result = 'win' and w.winner_code = v_code and w.opponent_code = p_opponent)
         or (p_result = 'loss' and w.winner_code = p_opponent and w.opponent_code = v_code))
       and not exists (select 1 from public.game_post_wins x where x.win_id = w.id and x.side = v_side)
     order by w.at desc limit 1;
    if v_win is not null then v_oc := p_opponent;
    elsif p_result = 'loss' and not coalesce(p_final, true) then raise exception 'not_yet';
    end if;
  end if;
  -- A record of Block Blast: the server kept a score at least as high, today or yesterday (submit_bb_score)
  if p_result = 'record' and p_game = 'blockblast'
     and not exists (select 1 from public.bb_best b where b.owner_code = v_code and b.score >= p_score
                                                       and b.day >= current_date - 1) then
    raise exception 'bad_result';
  end if;

  v_game := jsonb_strip_nulls(jsonb_build_object('g', p_game, 'r', p_result, 'vs', p_vs, 'lvl', p_level, 'sc', p_score,
                                                 'oc', v_oc, 'n', 1, 'auto', case when p_auto then true end));

  -- The same result again within three hours, and nothing posted since: the post that is there counts it
  select * into v_last from public.posts p where p.owner = v_me order by p.id desc limit 1 for update;
  if found and v_last.game is not null and v_last.at > now() - interval '3 hours' and v_last.audience = v_aud
     and v_last.game->>'g' = p_game and v_last.game->>'r' = p_result and v_last.game->>'vs' = p_vs
     and coalesce(v_last.game->>'lvl', '') = coalesce(p_level, '') and coalesce(v_last.game->>'oc', '') = coalesce(v_oc, '') then
    v_id := v_last.id;
    v_game := v_last.game || case when p_result = 'record' then jsonb_build_object('sc', p_score)
                                  else jsonb_build_object('n', coalesce((v_last.game->>'n')::int, 1) + 1)
                                       || case when p_score is not null then jsonb_build_object('sc', p_score) else '{}' end end;
    v_name := public._game_post_name(v_me, v_game);
    update public.posts p set game = v_game, body = public._game_post_body(v_game, v_name) where p.id = v_id;
    if v_win is not null then insert into public.game_post_wins (win_id, side, post_id) values (v_win, v_side, v_id); end if;
    return jsonb_build_object('id', v_id, 'merged', true, 'named', v_name is not null);
  end if;

  if (select count(*) from public.posts p where p.owner = v_me and p.at > now() - interval '1 day') >= 30 then
    if coalesce(p_auto, false) then return jsonb_build_object('skipped', 'cap'); end if;
    raise exception 'too_many';
  end if;
  -- Three a day by themselves at most
  if coalesce(p_auto, false) and (select count(*) from public.posts p where p.owner = v_me and p.at > now() - interval '1 day'
                                     and (p.game->>'auto')::boolean) >= 3 then
    return jsonb_build_object('skipped', 'cap');
  end if;
  v_name := public._game_post_name(v_me, v_game);
  insert into public.posts (owner, body, audience, media_count, game)
  values (v_me, public._game_post_body(v_game, v_name), v_aud, 0, v_game) returning id into v_id;
  if v_win is not null then insert into public.game_post_wins (win_id, side, post_id) values (v_win, v_side, v_id); end if;
  return jsonb_build_object('id', v_id, 'merged', false, 'named', v_name is not null);
end $function$;

-- ---------------------------------------------------------------------------
-- 4. The choices: {auto: off | wins | all | records, audience: friends | me, mention: true | false}
-- ---------------------------------------------------------------------------
create or replace function public.game_post_settings()
returns jsonb
language sql stable security definer set search_path to 'public'
as $function$
  select jsonb_build_object('auto', coalesce(s.auto_post, 'off'), 'audience', coalesce(s.post_audience, 'friends'),
                            'mention', coalesce(s.mention_ok, true))
    from (select public.my_code() as code) m left join public.game_stats_settings s on s.owner_code = m.code
   where m.code is not null
$function$;

-- null leaves a choice as it is
create or replace function public.set_game_post_settings(p_auto text default null, p_audience text default null,
                                                        p_mention boolean default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_code text := public.my_code(); v_was boolean;
begin
  if v_code is null then raise exception 'not_signed_in'; end if;
  if (p_auto is not null and p_auto not in ('off', 'wins', 'all', 'records'))
     or (p_audience is not null and p_audience not in ('friends', 'me')) then raise exception 'bad_setting'; end if;
  select s.mention_ok into v_was from public.game_stats_settings s where s.owner_code = v_code;
  insert into public.game_stats_settings (owner_code, auto_post, post_audience, mention_ok)
  values (v_code, coalesce(p_auto, 'off'), coalesce(p_audience, 'friends'), coalesce(p_mention, true))
  on conflict (owner_code) do update
    set auto_post = coalesce(p_auto, game_stats_settings.auto_post),
        post_audience = coalesce(p_audience, game_stats_settings.post_audience),
        mention_ok = coalesce(p_mention, game_stats_settings.mention_ok);
  -- The words that older phones show follow the new choice too
  if p_mention is not null and p_mention is distinct from coalesce(v_was, true) then
    update public.posts p set body = public._game_post_body(p.game, public._game_post_name(p.owner, p.game))
     where p.game->>'oc' = v_code;
  end if;
  return public.game_post_settings();
end $function$;

-- ---------------------------------------------------------------------------
-- 5. The lists give the result too (game). Same columns as before, and game at the end
-- ---------------------------------------------------------------------------
drop function if exists public.post_list2(text, bigint, integer);
drop function if exists public.post_get(bigint);
drop function if exists public._posts_out(bigint[]);

create function public._posts_out(p_ids bigint[])
returns table (id bigint, at timestamptz, code text, mine boolean, body text, audience text, chosen text[],
               media_path text, media jsonb, likes bigint, liked boolean, comments bigint, game jsonb)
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
         (select count(*) from public.post_comments k where k.post_id = p.id and not (k."user" = any (me.hide))),
         case when p.game is not null then
           (p.game - 'oc' - 'auto') || coalesce(jsonb_build_object('on', public._game_post_name(p.owner, p.game)), '{}') end
    from me, public.posts p join public.accounts o on o."user" = p.owner
   where p.id = any (p_ids)
   order by p.id desc
$function$;

create function public.post_list2(p_code text default null, p_before bigint default null, p_limit integer default 20)
returns table (id bigint, at timestamptz, code text, mine boolean, body text, audience text, chosen text[],
               media_path text, media jsonb, likes bigint, liked boolean, comments bigint, game jsonb)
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

create function public.post_get(p_id bigint)
returns table (id bigint, at timestamptz, code text, mine boolean, body text, audience text, chosen text[],
               media_path text, media jsonb, likes bigint, liked boolean, comments bigint, game jsonb)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if public.my_user() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public._post_for_me(p_id)) then raise exception 'not_found'; end if;
  return query select * from public._posts_out(array[p_id]);
end $function$;

-- ---------------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------------
revoke all on function public._posts_out(bigint[]), public._game_post_name(text, jsonb), public._game_post_body(jsonb, text)
  from public, anon, authenticated;
revoke all on function public.post_list2(text, bigint, integer), public.post_get(bigint),
  public.post_game_result(text, text, text, text, text, integer, boolean, text, boolean),
  public.game_post_settings(), public.set_game_post_settings(text, text, boolean) from public, anon;
grant execute on function public.post_list2(text, bigint, integer), public.post_get(bigint),
  public.post_game_result(text, text, text, text, text, integer, boolean, text, boolean),
  public.game_post_settings(), public.set_game_post_settings(text, text, boolean) to authenticated;
