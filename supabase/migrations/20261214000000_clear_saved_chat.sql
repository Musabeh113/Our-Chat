-- حذف رسائل محادثة المساعد/الرسائل المحفوظة نهائيًا (التحديث ٥٤)
-- محادثة المساعد خاصة بصاحبها وحده (معرّفها 'saved_' + user)، فلا طرف آخر فيها.
-- "حذف الكل": تحذف كل رسائل هذه المحادثة من الخادم، فتختفي من كل أجهزة المستخدم. لا يمكن إرجاعها.
-- يمرّر العميل معرّف المحادثة المؤكَّد، ويتحقق الخادم أنه يطابق محادثة المستخدم الحالي
-- قبل أي حذف، كي لا يُحذف حساب آخر بالخطأ لو بدّل المستخدم حسابه أثناء فتح نافذة التأكيد.
-- الحذف غير محدود بزمن عمدًا: المطلوب حذف كل رسائل محادثة المستخدم مع المساعد،
-- فلا يعتمد على ساعة الجهاز ولا تبقى رسالة حفظها جهاز آخر ولم تصل هذا الجهاز بعد.
create or replace function public.clear_saved_chat(p_chat text)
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
  if p_chat is distinct from v_chat then raise exception 'chat_mismatch'; end if;
  delete from public.messages where chat_id = v_chat;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.clear_saved_chat(text) from public, anon;
grant execute on function public.clear_saved_chat(text) to authenticated;
