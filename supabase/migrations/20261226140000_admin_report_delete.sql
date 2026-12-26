------------------------------------------------------------------------------------------------
-- حذف بلاغ من صفحة البلاغات (v141). للمشرف وحده، ويتحقق الخادم من ذلك.
-- يُحذف البلاغ نفسه فقط: لا تتغير الرسالة ولا الإيقاف.
------------------------------------------------------------------------------------------------
create or replace function public.admin_report_delete(p_id bigint)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  delete from public.reports r where r.id = p_id;
  if not found then raise exception 'not_found'; end if;
end $function$;

revoke all on function public.admin_report_delete(bigint) from public, anon;
grant execute on function public.admin_report_delete(bigint) to authenticated;
