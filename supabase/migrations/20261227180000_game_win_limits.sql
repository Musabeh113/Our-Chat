-- عدّ الفوز في ألعاب الأصدقاء بحدود أضيق.
-- الخادم لا يرى اللعبة نفسها، فهو يعدّ الفوز الذي يبلّغ عنه الهاتف. هذه الحدود تجعل العدّ أقرب إلى ما يمكن لعبه فعلًا:
--   * فوز واحد كل 45 ثانية على الأقل (كانت 15)
--   * 20 فوزًا في اليوم على الأكثر (كانت 60)
--   * 8 مرات في اليوم أمام الصديق نفسه (كانت 25)
-- ما بعد الحد لا يُحفظ، كما كان من قبل، والهواتف القديمة تعمل كما هي.
create or replace function public.record_game_win(p_game text, p_opponent text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_code text; v_last timestamptz; v_day int; v_pair int;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  if p_game is null or p_game not in ('xo','uno','snakes','chess','blockblast','memory') then return 0; end if;
  if p_opponent is null or p_opponent = v_code or not public.story_visible(p_opponent) then return 0; end if;
  select max(at) into v_last from public.game_wins where winner_code = v_code;
  if v_last is not null and v_last > now() - interval '45 seconds' then return 0; end if;
  select count(*) into v_day from public.game_wins where winner_code = v_code and at > now() - interval '1 day';
  if v_day >= 20 then return 0; end if;
  select count(*) into v_pair from public.game_wins
   where winner_code = v_code and opponent_code = p_opponent and at > now() - interval '1 day';
  if v_pair >= 8 then return 0; end if;
  insert into public.game_wins (winner_code, opponent_code, game) values (v_code, p_opponent, p_game);
  return (select count(*) from public.game_wins where winner_code = v_code)::int;
end $function$;
