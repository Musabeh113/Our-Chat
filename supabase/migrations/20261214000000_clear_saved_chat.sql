-- حذف رسائل محادثة المساعد/الرسائل المحفوظة نهائيًا (التحديث ٥٤)
-- محادثة المساعد خاصة بصاحبها وحده (معرّفها 'saved_' + user)، فلا طرف آخر فيها.
-- تحذف رسائل هذه المحادثة من الخادم، فتختفي من كل أجهزة المستخدم. لا يمكن إرجاعها.
-- يمرّر العميل معرّف المحادثة المؤكَّد، ويتحقق الخادم أنه يطابق محادثة المستخدم الحالي
-- قبل أي حذف، كي لا يُحذف حساب آخر بالخطأ لو بدّل المستخدم حسابه أثناء فتح نافذة التأكيد.
-- ويمرّر حدًّا زمنيًا (p_before) فلا يُحذف إلا ما كان موجودًا حتى لحظة التأكيد، مثل clear_chat_both،
-- كيلا تمسح إعادةُ المحاولة بعد انقطاع الرد رسائلَ وصلت بعد الحذف الأول.
create or replace function public.clear_saved_chat(p_chat text, p_before timestamptz default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_user text; v_chat text; v_cut timestamptz; v_n integer;
begin
  v_user := public.my_user();
  if v_user is null then raise exception 'not_allowed'; end if;
  v_chat := 'saved_' || v_user;
  if p_chat is distinct from v_chat then raise exception 'chat_mismatch'; end if;
  -- لا نحذف رسالة وصلت بعد لحظة التأكيد
  v_cut := coalesce(p_before, now());
  if v_cut > now() then v_cut := now(); end if;
  delete from public.messages where chat_id = v_chat and created_at <= v_cut;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.clear_saved_chat(text, timestamptz) from public, anon;
grant execute on function public.clear_saved_chat(text, timestamptz) to authenticated;
