-- «أجهزتك» في قسم الأمان: يرى المستخدم جلساته فقط، ويُخرج أي جلسة غير جلسته الحالية.
-- لا نعرض عنوان IP. حذف الجلسة يحذف رموز التجديد معها (ON DELETE CASCADE)،
-- فيخرج الجهاز عند انتهاء رمز الدخول الحالي (ساعة على الأكثر).
create or replace function public.my_sessions()
returns table(id uuid, created_at timestamptz, last_seen timestamptz, user_agent text, is_current boolean)
language sql
stable
security definer
set search_path = public, auth
as $$
  select s.id, s.created_at, coalesce(s.updated_at, s.created_at) as last_seen,
         left(coalesce(s.user_agent, ''), 300),
         s.id::text = coalesce(auth.jwt() ->> 'session_id', '')
  from auth.sessions s
  where auth.uid() is not null and s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
  order by 3 desc nulls last
  limit 30
$$;

create or replace function public.end_my_session(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_n integer;
begin
  if auth.uid() is null or p_id is null then raise exception 'not_allowed'; end if;
  if p_id::text = coalesce(auth.jwt() ->> 'session_id', '') then raise exception 'current_session'; end if;
  delete from auth.sessions where id = p_id and user_id = auth.uid();
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

revoke all on function public.my_sessions() from public, anon;
revoke all on function public.end_my_session(uuid) from public, anon;
grant execute on function public.my_sessions() to authenticated;
grant execute on function public.end_my_session(uuid) to authenticated;
