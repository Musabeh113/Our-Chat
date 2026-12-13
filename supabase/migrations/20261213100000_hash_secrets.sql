-- Our chat: stronger storage for old passwords and reset codes (PR 40)
--
-- 1) Accounts made before the move to Supabase Auth still keep their old
--    password check: an unsalted SHA-256. Each one is wrapped now in bcrypt
--    (salted and slow), so the stored value no longer gives the SHA-256 away.
--    The owner signs in as before: the account function sends the SHA-256 of
--    what they typed and the database checks it against the bcrypt value.
-- 2) Reset codes are stored as a keyed hash by the account function from now
--    on (no change needed here; the table is server-only already).

create extension if not exists pgcrypto with schema extensions;

update public.account_private
   set legacy_pass = extensions.crypt(legacy_pass, extensions.gen_salt('bf', 10))
 where legacy_pass is not null
   and legacy_pass !~ '^\$2[aby]\$';

-- Is one of these SHA-256 values the old password of this account?
-- Returns the one that matched, or null. Only the server (service role) may call it.
create or replace function public.legacy_pass_match(p_user text, p_hashes text[])
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_stored text;
  h text;
begin
  select legacy_pass into v_stored from public.account_private where "user" = p_user;
  if v_stored is null or p_hashes is null then
    return null;
  end if;
  foreach h in array p_hashes[1:4] loop
    if h is null or h !~ '^[0-9a-f]{64}$' then
      continue;
    end if;
    if v_stored ~ '^\$2[aby]\$' then
      if extensions.crypt(h, v_stored) = v_stored then
        return h;
      end if;
    elsif v_stored = h then
      return h;
    end if;
  end loop;
  return null;
end;
$$;

revoke all on function public.legacy_pass_match(text, text[]) from public, anon, authenticated;
grant execute on function public.legacy_pass_match(text, text[]) to service_role;
