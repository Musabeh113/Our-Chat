-- Follow-up to 20261220120000_security_scan_dec20.
-- In that migration the column-level REVOKE of INSERT on messages.pinned /
-- messages.edited_at was a no-op: INSERT is granted at the table level, and a
-- column-level REVOKE cannot subtract from a table-level grant. So a sent
-- message could still carry pinned=true or a fake edited_at.
-- This enforces the intended invariant with a BEFORE INSERT trigger: messages
-- sent by the app roles always start unpinned and unedited. Pinning and
-- editing continue to happen only through msg_pin() / msg_edit().
create or replace function public.msg_guard_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if current_user in ('anon','authenticated') then
    new.pinned := false;
    new.edited_at := null;
  end if;
  return new;
end
$function$;

drop trigger if exists msg_guard_insert_trg on public.messages;
create trigger msg_guard_insert_trg
  before insert on public.messages
  for each row execute function public.msg_guard_insert();
