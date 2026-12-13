-- حذف رسائل محادثة المساعد/الرسائل المحفوظة نهائيًا (التحديث ٥٤)
-- محادثة المساعد خاصة بصاحبها وحده (معرّفها 'saved_' + user)، فلا طرف آخر فيها.
-- تحذف كل رسائل هذه المحادثة من الخادم، فتختفي من كل أجهزة المستخدم. لا يمكن إرجاعها.
create or replace function public.clear_saved_chat()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_user text; v_chat text; v_n integer;
begin
  v_user := public.my_user();
  if v_user is null then raise exception 'not_allowed'; end if;
  v_chat := 'saved_' || v_user;
  delete from public.messages where chat_id = v_chat;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.clear_saved_chat() from public, anon;
grant execute on function public.clear_saved_chat() to authenticated;
