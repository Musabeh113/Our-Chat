-- جرس الدخول والهاتف مقفل: من يدخل مكالمة المجموعة يطلب من الخادم أن يُعلِم من يدير المجموعة وهو فيها الآن (supabase/functions/notify).
-- A phone that is locked may stop the app, so the bell of the app (js/joinbell.js) cannot ring there. An alert from the server can.
--
-- Only the notify function calls this, with the sign-in of whoever came in: their name in the group, and the codes of the managers
-- who are in this call now (call_peers, seen in the last minutes), not counting the one who came. Nothing here reaches a phone.

create or replace function public.call_join_targets(p_gid text, p_auth uuid)
returns table (code text, sender text, sender_code text, gname text)
language plpgsql stable security definer set search_path to 'public' as $function$
declare g public.groups; v_who text; v_code text;
begin
  select * into g from public.groups x where x.id::text = p_gid;
  if not found or p_auth is null or (g.expires_at is not null and g.expires_at <= now()) then return; end if;
  select a."user"::text, a.code::text into v_who, v_code from public.accounts a
   where a.auth_id = p_auth and (public._has(g.members, a."user"::text) or g.owner::text = a."user"::text) limit 1;
  if v_who is null then
    select gg.name into v_who from public.group_guests gg
     where gg.group_id = p_gid and gg.auth_id = p_auth and public._has(g.members, gg.name) limit 1;
    v_code := null;
  end if;
  if v_who is null then return; end if;
  return query
    select distinct a.code::text, public._guest_shown(g, v_who), v_code, case when g.code like 'CALL-%' then null else g.name::text end
      from public.call_peers c join public.accounts a on a."user"::text = c.who
     where c.group_id = g.id and c.seen > now() - interval '10 minutes' and c.who <> v_who and public._grp_admin(g, c.who);
end $function$;
revoke all on function public.call_join_targets(text, uuid) from public, anon, authenticated;
grant execute on function public.call_join_targets(text, uuid) to service_role;
