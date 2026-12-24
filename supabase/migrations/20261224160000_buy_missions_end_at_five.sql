-- مهام «اشترِ» ثلاث درجات فقط: 1 و3 و5 مشتريات
--
-- كانت تستمر بعد الخامسة بجائزة أكبر كل خمس مشتريات. ما استُلم منها سابقًا يبقى في الرصيد وفي قائمة المستلمة.
-- الذي تغيّر في _mission_rule هو العمود الأخير (extra) وحده، وقيمته صفر لسلسلة «اشترِ» و60 لغيرها كما كان.
-- العرض في البرنامج: closed في getStoreMissionsList في theme.js. إعادة هذا الملف آمنة.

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

  -- السلاسل: درجاتها الأولى مكتوبة، وبعدها كل درجة أبعد بخطوة ثابتة. الرقم الأخير عدد الدرجات بعدها
  m := regexp_match(p_id, '^(add_f|win_|ch_win_|uno_win_|bb_win_|mem_win_|grp_|buy_)([1-9]\d{0,4})$');
  if m is null then return; end if;
  select * into c from (values
    ('add_f',    'friends',    array[1,3,5,10,15,20,30,50], array[5,15,25,50,65,85,120,200], 25, 80, 60),
    ('win_',     'wins',       array[1,3,5,10,15,25,40],    array[15,30,45,75,100,150,220],  20, 80, 60),
    ('ch_win_',  'chess',      array[1,3,5,10],             array[20,40,65,110],             10, 60, 60),
    ('uno_win_', 'uno',        array[1,3,5,10],             array[15,35,55,100],             10, 55, 60),
    ('bb_win_',  'blockblast', array[1,3,5,10],             array[20,40,65,110],             10, 60, 60),
    ('mem_win_', 'memory',     array[1,3,5,10],             array[15,35,55,100],             10, 55, 60),
    ('grp_',     'groups',     array[1,3,5,10],             array[15,30,50,90],               5, 40, 60),
    ('buy_',     'buys',       array[1,3,5],                array[15,35,60],                  5, 45,  0)
  ) v(prefix, kind, targets, prizes, step, more, extra) where v.prefix = m[1];
  need := m[2]::integer;
  v_last := c.targets[cardinality(c.targets)];
  if need <= v_last then
    stars := c.prizes[array_position(c.targets, need)];
  elsif (need - v_last) % c.step = 0 and (need - v_last) / c.step <= c.extra then
    v_step := (need - v_last) / c.step;
    stars := c.prizes[cardinality(c.prizes)] + v_step * c.more;
  end if;
  kind := c.kind;
end $$;
