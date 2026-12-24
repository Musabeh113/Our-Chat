-- رسائل الإضافات (النوع ax، مثل الملصقات) يصل لها تنبيه كبقية الرسائل.
-- الدالة كما هي في 20261223200000، وأُضيف النوع إلى القائمة. إعادتها آمنة.
create or replace function public.messages_push()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if coalesce(new.msg_type, 'text') not in ('text', 'story_reply', 'image', 'video', 'voice', 'file', 'location', 'checklist', 'poll', 'ax')
     or new.chat_id like 'saved\_%'
     or not exists (select 1 from public.push_devices) then
    return null;
  end if;
  -- several messages in one breath are one alert
  if exists (select 1 from public.push_log l
              where l.at > now() - interval '3 seconds' and l.chat_id = new.chat_id and l.from_user = new.from_user) then
    return null;
  end if;
  insert into public.push_log (mid, chat_id, from_user) values (new.id, new.chat_id, new.from_user) on conflict (mid) do nothing;
  perform net.http_post(
    url := 'https://ssernjzfqktyeatnwvwa.supabase.co/functions/v1/notify',
    body := jsonb_build_object('mid', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 10000);
  return null;
exception when others then
  return null;   -- an alert must never stop a message
end $function$;
