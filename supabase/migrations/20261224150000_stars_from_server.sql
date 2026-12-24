-- النجوم: الخادم وحده يزيد الرصيد (الملاحظة رقم 1 في فحص 20 ديسمبر)
--
-- كان الهاتف يرسل عدد النجوم التي كسبها. الآن يرسل اسم المهمة فقط، والخادم يعرف جائزتها
-- ويتأكد من شرطها ويدفعها مرة واحدة. الصرف لم يتغير.
-- يُطبَّق قبل نشر النسخة الجديدة من البرنامج. النسخ الأقدم تبقى تعمل معه، وإعادته آمنة.

-- ---------------------------------------------------------------------------
-- 1. شرط كل مهمة وجائزتها. مهمة غير معروفة أو فات وقتها ترجع بلا جائزة.
--    القائمة نفسها معروضة في البرنامج: getStoreMissionsList في theme.js
--    و bbDailyMissions في games.js، فإن تغيّر رقم هنا يُغيَّر هناك.
-- ---------------------------------------------------------------------------
create or replace function public._mission_rule(p_id text, out kind text, out need integer, out stars integer)
language plpgsql stable set search_path = public as $$
declare m text[]; c record; v_day date; v_last integer; v_step integer;
begin
  if p_id = 'set_av' then
    kind := 'avatar'; need := 1; stars := 10;
    return;
  end if;

  -- مهام اليوم. التاريخ من ساعة الهاتف، ويُقبل حتى ثلاثة أيام بعده لمن استلمها دون إنترنت
  m := regexp_match(p_id, '^(daily|bbd_r3|bbd_c5|bbd_w1)_(\d{4}-\d{2}-\d{2})$');
  if m is not null then
    begin
      v_day := m[2]::date;
    exception when others then
      return;
    end;
    if v_day between public._uae_today() - 3 and public._uae_today() + 1 then
      kind := m[1]; need := 1;
      stars := case m[1] when 'bbd_w1' then 25 when 'bbd_c5' then 20 else 10 end;
    end if;
    return;
  end if;

  -- السلاسل: درجاتها الأولى مكتوبة، وبعدها كل درجة أبعد بخطوة ثابتة، حتى 60 درجة
  m := regexp_match(p_id, '^(add_f|win_|ch_win_|uno_win_|bb_win_|mem_win_|grp_|buy_)([1-9]\d{0,4})$');
  if m is null then return; end if;
  select * into c from (values
    ('add_f',    'friends',    array[1,3,5,10,15,20,30,50], array[5,15,25,50,65,85,120,200], 25, 80),
    ('win_',     'wins',       array[1,3,5,10,15,25,40],    array[15,30,45,75,100,150,220],  20, 80),
    ('ch_win_',  'chess',      array[1,3,5,10],             array[20,40,65,110],             10, 60),
    ('uno_win_', 'uno',        array[1,3,5,10],             array[15,35,55,100],             10, 55),
    ('bb_win_',  'blockblast', array[1,3,5,10],             array[20,40,65,110],             10, 60),
    ('mem_win_', 'memory',     array[1,3,5,10],             array[15,35,55,100],             10, 55),
    ('grp_',     'groups',     array[1,3,5,10],             array[15,30,50,90],               5, 40),
    ('buy_',     'buys',       array[1,3,5],                array[15,35,60],                  5, 45)
  ) v(prefix, kind, targets, prizes, step, more) where v.prefix = m[1];
  need := m[2]::integer;
  v_last := c.targets[cardinality(c.targets)];
  if need <= v_last then
    stars := c.prizes[array_position(c.targets, need)];
  elsif (need - v_last) % c.step = 0 and (need - v_last) / c.step <= 60 then
    v_step := (need - v_last) / c.step;
    stars := c.prizes[cardinality(c.prizes)] + v_step * c.more;
  end if;
  kind := c.kind;
end $$;

-- ---------------------------------------------------------------------------
-- 2. ما أنجزه صاحب الحساب فعلًا، من سجلات الخادم
--    الجولات والكومبو (bbd_r3 و bbd_c5) تحدث داخل الهاتف ولا سجل لها هنا، فيحدّها يومها فقط.
-- ---------------------------------------------------------------------------
create or replace function public._mission_done(p_user text, p_id text, p_kind text)
returns integer
language sql stable set search_path = public as $$
  select (case p_kind
      when 'avatar'  then (coalesce(a.avatar_url, '') <> '')::integer
      when 'friends' then case when jsonb_typeof(a.friends) = 'array' then jsonb_array_length(a.friends) else 0 end
      when 'groups'  then (select count(*) from public.groups g
                            where a."user" = any (g.members) and coalesce(g.code, '') not like 'CALL-%')
      when 'buys'    then (select (w.data ->> 'purchases')::numeric from public.user_wallet w where w.u = a."user")
      when 'wins'    then (select count(*) from public.game_wins g where g.winner_code = a.code)
      when 'bbd_w1'  then (select count(*) from public.game_wins g
                            where g.winner_code = a.code and g.game = 'blockblast'
                              and abs((g.at at time zone 'Asia/Dubai')::date - right(p_id, 10)::date) <= 1)
      when 'daily'   then 1
      when 'bbd_r3'  then 1
      when 'bbd_c5'  then 1
      else (select count(*) from public.game_wins g where g.winner_code = a.code and g.game = p_kind)
    end)::integer
    from public.accounts a where a."user" = p_user
$$;

-- ---------------------------------------------------------------------------
-- 3. استلام جائزة مهمة
--    يرجع: ok، و stars (الرصيد بعدها)، و dup (سبق استلامها)، و early (شرطها لم يكتمل بعد)
-- ---------------------------------------------------------------------------
create or replace function public.mission_claim(p_mission text)
returns json
language plpgsql security definer set search_path = public as $$
declare v_user text := public.my_user(); v_id text := left(coalesce(p_mission, ''), 40); r record; w public.user_wallet; v_got jsonb;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  select * into r from public._mission_rule(v_id);
  if r.stars is null then raise exception 'bad_op'; end if;

  insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
  select * into w from public.user_wallet where u = v_user for update;
  v_got := case when jsonb_typeof(w.data -> 'missions') = 'object' then w.data -> 'missions' else '{}'::jsonb end;

  if v_got ? v_id or exists (select 1 from public.user_wallet_ledger l where l.u = v_user and l.op = 'mission:' || v_id) then
    return json_build_object('ok', false, 'dup', true, 'stars', w.stars);
  end if;
  if coalesce(public._mission_done(v_user, v_id, r.kind), 0) < r.need then
    return json_build_object('ok', false, 'early', true, 'stars', w.stars);
  end if;

  update public.user_wallet
     set stars = least(w.stars + r.stars, 1000000000),
         data = jsonb_set(w.data, '{missions}', v_got || jsonb_build_object(v_id, true)),
         updated_at = now()
   where u = v_user returning * into w;
  insert into public.user_wallet_ledger(u, delta, reason, op) values (v_user, r.stars, 'mission', 'mission:' || v_id);
  return json_build_object('ok', true, 'stars', w.stars);
end $$;

-- ---------------------------------------------------------------------------
-- 4. wallet_add للصرف فقط
--    النسخ الأقدم ترسل جائزة المهمة من هنا، فتُحوَّل إلى mission_claim ولا يُنظر إلى العدد الذي أرسلته.
-- ---------------------------------------------------------------------------
create or replace function public.wallet_add(p_delta integer, p_reason text, p_op text)
returns json
language plpgsql security definer set search_path = public as $$
declare v_user text := public.my_user(); v_stars integer; v_reason text; v_op text;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 100000 then raise exception 'bad_delta'; end if;
  if p_delta > 0 then
    if p_reason = 'mission' and p_op like 'mission:%' then return public.mission_claim(substr(p_op, 9)); end if;
    raise exception 'bad_delta';
  end if;
  v_reason := left(coalesce(nullif(trim(p_reason), ''), 'other'), 40);
  v_op := nullif(left(coalesce(p_op, ''), 80), '');
  if v_op is null then raise exception 'bad_op'; end if;

  insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
  select stars into v_stars from public.user_wallet where u = v_user for update;

  if exists(select 1 from public.user_wallet_ledger where u = v_user and op = v_op) then
    return json_build_object('ok', false, 'dup', true, 'stars', v_stars);
  end if;
  if v_stars + p_delta < 0 then
    return json_build_object('ok', false, 'short', true, 'stars', v_stars);
  end if;

  v_stars := v_stars + p_delta;
  -- عدد المشتريات لمهام «اشترِ»: كل صرف لا يقل عن 20 نجمة، وهو أرخص سعر في المتجر
  update public.user_wallet
     set stars = v_stars, updated_at = now(),
         data = case when p_delta <= -20
                     then jsonb_set(data, '{purchases}', to_jsonb(coalesce((data ->> 'purchases')::numeric, 0) + 1))
                     else data end
   where u = v_user;
  insert into public.user_wallet_ledger(u, delta, reason, op) values (v_user, p_delta, v_reason, v_op);
  return json_build_object('ok', true, 'stars', v_stars);
end $$;

-- ---------------------------------------------------------------------------
-- 5. المهام المستلمة وعدد المشتريات يكتبهما الخادم وحده. الهاتف يرسل الإطارات فقط.
-- ---------------------------------------------------------------------------
create or replace function public._wallet_merge_data(a jsonb, b jsonb)
returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'frames',    coalesce(case when jsonb_typeof(a->'frames')    = 'object' then a->'frames'    end, '{}'::jsonb)
              || coalesce(case when jsonb_typeof(b->'frames')    = 'object' then b->'frames'    end, '{}'::jsonb),
    'missions',  coalesce(case when jsonb_typeof(a->'missions')  = 'object' then a->'missions'  end, '{}'::jsonb),
    'purchases', coalesce(case when jsonb_typeof(a->'purchases') = 'number' then a->'purchases' end, '0'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- 6. رصيد هاتف قديم لا يرفع رصيد الخادم بعد الآن.
--    تبقى الدالة لأن النسخ الأقدم تناديها عند أول دخول، وترجع لها الرصيد كما هو.
-- ---------------------------------------------------------------------------
create or replace function public.wallet_seed(p_stars integer)
returns json
language sql security definer set search_path = public as $$
  select public.wallet_get()
$$;

-- ---------------------------------------------------------------------------
-- 7. مع الرصيد: عدد الفوز في كل لعبة، فيعرض جدول المهام ما يعرفه الخادم
-- ---------------------------------------------------------------------------
create or replace function public.wallet_get()
returns json
language plpgsql security definer set search_path = public as $$
declare v_user text := public.my_user(); r public.user_wallet;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
  select * into r from public.user_wallet where u = v_user;
  return json_build_object('stars', r.stars, 'data', r.data, 'wins', (
    select coalesce(json_object_agg(x.game, x.n), '{}'::json)
      from (select g.game, count(*) as n from public.game_wins g where g.winner_code = public.my_code() group by g.game) x));
end $$;

revoke all on function public._mission_rule(text), public._mission_done(text, text, text) from public, anon, authenticated;
revoke all on function public.mission_claim(text) from public, anon;
grant execute on function public.mission_claim(text) to authenticated;
