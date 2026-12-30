-- خريطة الأصحاب: a live location that its sender stopped ends on every phone, not only on the phones that were listening.
--
-- Until now «إيقاف» told the other side only through the chat's live channel. A friend whose app was closed then, or who opens
-- the friends map later, still saw the share as running until its time was up. The time stays locked inside the message, so
-- the server cannot read it: it only keeps when the sender stopped. Old phones do not read the new column and go on as before.
-- Safe to run again.

alter table public.messages add column if not exists live_end timestamptz;

create or replace function public.live_loc_end(p_id bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare v_user text;
begin
  v_user := public.my_user();
  if v_user is null then raise exception 'not_authed'; end if;
  update public.messages
     set live_end = now()
   where id = p_id and from_user = v_user and msg_type = 'location' and live_end is null;
end $$;

revoke all on function public.live_loc_end(bigint) from public, anon;
grant execute on function public.live_loc_end(bigint) to authenticated;
