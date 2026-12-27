-- صورة «العرض مرة واحدة»: يُحذف ملفها من المخزن بعد أن تُفتح.
-- قبل: كان الخادم يمحو رابط الصورة من الرسالة بعد فتحها، ويبقى الملف نفسه في المخزن (مقفلًا بالتشفير في المحادثة المشفرة).
-- بعد: msg_vo_consume يضع مسار الملف في media_trash، ووظيفة cleanup (كل نصف ساعة) تحذفه من المخزن.
-- لا يتغير شيء على الهواتف القديمة.

create table if not exists public.media_trash (
  path text primary key,
  at   timestamptz not null default now()
);
alter table public.media_trash enable row level security;
revoke all on public.media_trash from anon, authenticated;

-- مسار الملف داخل chat-media إن كان في مجلد المحادثة نفسها، وإلا null
create or replace function public._chat_media_path(p_chat text, p_url text)
returns text
language sql immutable
set search_path to 'public'
as $function$
  select case when p is not null and left(p, length(p_chat) + 1) = p_chat || '/' and p !~ '\.\.' and p ~ '^[A-Za-z0-9_./-]+$' then p end
    from (select substring(coalesce(p_url, '') from '/storage/v1/object/public/chat-media/([^#?]+)') as p) x
$function$;
revoke all on function public._chat_media_path(text, text) from public, anon, authenticated;

create or replace function public.msg_vo_consume(p_id bigint)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare m public.messages; v_user text := public.my_user(); v_code text := public.my_code(); v_path text;
begin
  select * into m from public.messages where id = p_id;
  if not found then return false; end if;
  if not m.view_once or m.vo_seen then return false; end if;
  if not public.chat_allowed(m.chat_id, v_user, v_code) then raise exception 'not_allowed'; end if;
  if v_user is not null and m.from_user = v_user then return false; end if;
  v_path := public._chat_media_path(m.chat_id, m.attachment_url);
  if v_path is not null then
    insert into public.media_trash(path) values (v_path) on conflict (path) do nothing;
  end if;
  perform set_config('ourchat.vo_consume', '1', true);
  update public.messages
     set vo_seen = true, text = null, attachment_url = null
   where id = p_id;
  perform set_config('ourchat.vo_consume', '', true);
  return true;
end
$function$;

-- ملفات صور «العرض مرة واحدة» التي فُتحت قبل هذا التغيير: ملف في مجلد المحادثة رُفع خلال دقيقتين من الرسالة،
-- ولا تشير إليه أي رسالة.
insert into public.media_trash(path)
select distinct o.name
  from public.messages m
  join storage.objects o
    on o.bucket_id = 'chat-media' and left(o.name, length(m.chat_id) + 1) = m.chat_id || '/'
   and abs(extract(epoch from o.created_at - m.created_at)) < 120
 where m.view_once and m.vo_seen and m.msg_type <> 'text'
   and not exists (select 1 from public.messages x where x.attachment_url like '%' || o.name || '%')
on conflict (path) do nothing;
