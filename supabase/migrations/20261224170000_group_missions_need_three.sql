-- مهام «انضم إلى مجموعات» تحسب المجموعة التي فيها ثلاثة حسابات على الأقل
--
-- قبلها كانت تُحسب أي مجموعة، حتى التي فيها صاحبها وحده. الضيوف لا يُحسبون لأنهم بلا حساب.
-- الذي تغيّر في _mission_done هو سطر groups وحده. والعدد نفسه في البرنامج: groupsCnt في getStoreMissionsList في theme.js.
-- المهام المستلمة سابقًا تبقى. إعادة هذا الملف آمنة.

create or replace function public._mission_done(p_user text, p_id text, p_kind text)
returns integer
language sql stable set search_path = public as $$
  select (case p_kind
      when 'avatar'  then (coalesce(a.avatar_url, '') <> '')::integer
      when 'friends' then case when jsonb_typeof(a.friends) = 'array' then jsonb_array_length(a.friends) else 0 end
      when 'groups'  then (select count(*) from public.groups g
                            where a."user" = any (g.members) and coalesce(g.code, '') not like 'CALL-%'
                              and (select count(*) from public.accounts x where x."user" = any (g.members)) >= 3)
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
