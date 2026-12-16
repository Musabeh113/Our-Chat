-- Clear a deleted account's wallet so a new account reusing the same username
-- cannot inherit its stars / frames / missions. Also pin search_path on two
-- SECURITY/helper functions flagged by the Supabase linter.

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
  delete from public.user_wallet_ledger where u = v_user;
  delete from public.user_wallet where u = v_user;
  delete from public.account_private where "user" = v_user;
  delete from public.accounts where "user" = v_user;
  return v_user;
end $function$;

alter function public._wallet_merge_data(jsonb, jsonb) set search_path = public;
alter function public._uae_today() set search_path = public;
