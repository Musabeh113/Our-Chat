-- مسح المحادثة الخاصة عند الطرفين (التحديث ٤٦)
-- يحذف رسائل المحادثة الخاصة حتى وقت آخر رسالة رآها من طلب المسح، ثم يضيف سطرًا
-- «مسح المحادثة عند الطرفين» يراه الطرفان. المجموعات والرسائل المحفوظة غير مسموحة.
create or replace function public.clear_chat_both(p_chat text, p_before timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_me text; v_user text; v_n integer;
begin
  if p_chat is null or p_before is null then raise exception 'not_allowed'; end if;
  if p_chat like 'group\_%' or p_chat like 'saved\_%' then raise exception 'not_allowed'; end if;
  v_me := public.my_code();
  v_user := public.my_user();
  if v_me is null or v_user is null or split_part(p_chat, '_', 3) <> ''
     or not (split_part(p_chat, '_', 1) = v_me or split_part(p_chat, '_', 2) = v_me) then
    raise exception 'not_allowed';
  end if;
  -- لا نحذف رسالة وصلت بعد ما ضغط المسح
  if p_before > now() then p_before := now(); end if;
  delete from public.messages where chat_id = p_chat and created_at <= p_before;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    insert into public.messages (chat_id, from_user, text, delivered, msg_type)
    values (p_chat, v_user, '🧹 مسح المحادثة عند الطرفين', true, 'clear');
  end if;
  return v_n;
end $$;
revoke all on function public.clear_chat_both(text, timestamptz) from public, anon;
grant execute on function public.clear_chat_both(text, timestamptz) to authenticated;
