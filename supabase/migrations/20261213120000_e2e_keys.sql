-- End-to-end encryption for private chats (and "my saved messages").
--
-- Each account publishes one public key (accounts.e2e_pub). The matching private key is made
-- on the person's own phone and never leaves it, so the server (and whoever runs it) only
-- ever stores locked text for these chats.
--
-- Two optional ways to carry the private key to another phone, both locked on the phone
-- before upload, so the server can't open them:
--   kind 'backup': locked with a password the person picks (kept until they turn it off).
--   kind 'link'  : locked with a one-time code shown on the old phone (gone after 10 minutes).

-- 1) Public key on the account. Anyone signed in can read it (it is public by design).
alter table public.accounts add column if not exists e2e_pub text;
alter table public.accounts drop constraint if exists accounts_e2e_pub_fmt;
alter table public.accounts add constraint accounts_e2e_pub_fmt
  check (e2e_pub is null or e2e_pub ~ '^[A-Za-z0-9_-]{87}$');
grant select (e2e_pub) on public.accounts to authenticated;

-- Only through this function, and only on your own account.
create or replace function public.set_e2e_pub(p_pub text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_pub is null or p_pub !~ '^[A-Za-z0-9_-]{87}$' then raise exception 'bad_key'; end if;
  update public.accounts set e2e_pub = p_pub where auth_id = auth.uid();
  if not found then raise exception 'no_account'; end if;
end $$;
revoke all on function public.set_e2e_pub(text) from public, anon;
grant execute on function public.set_e2e_pub(text) to authenticated;

-- The first key of an account: kept only if the account has none yet. If two phones race,
-- the first one wins and both get its key back, so the other one asks to be linked.
create or replace function public.init_e2e_pub(p_pub text)
returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_pub is null or p_pub !~ '^[A-Za-z0-9_-]{87}$' then raise exception 'bad_key'; end if;
  update public.accounts set e2e_pub = p_pub where auth_id = auth.uid() and e2e_pub is null;
  select e2e_pub into v from public.accounts where auth_id = auth.uid();
  if not found then raise exception 'no_account'; end if;
  return v;
end $$;
revoke all on function public.init_e2e_pub(text) from public, anon;
grant execute on function public.init_e2e_pub(text) to authenticated;

-- 2) Locked key boxes (see the top of this file). Each person sees and changes only their own.
create table if not exists public.e2e_keybox (
  auth_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('backup', 'link')),
  box        text not null check (char_length(box) <= 30000),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  primary key (auth_id, kind)
);
alter table public.e2e_keybox enable row level security;
revoke all on public.e2e_keybox from anon, authenticated;
-- Read and delete directly; save only through put_e2e_box below.
grant select, delete on public.e2e_keybox to authenticated;

drop policy if exists e2e_keybox_read on public.e2e_keybox;
create policy e2e_keybox_read on public.e2e_keybox for select to authenticated
  using (auth_id = auth.uid() and (expires_at is null or expires_at > now()));
drop policy if exists e2e_keybox_add on public.e2e_keybox;
drop policy if exists e2e_keybox_change on public.e2e_keybox;
drop policy if exists e2e_keybox_remove on public.e2e_keybox;
create policy e2e_keybox_remove on public.e2e_keybox for delete to authenticated
  using (auth_id = auth.uid());

-- Save a box for yourself. Replaces your old one, even a run-out link code still waiting for
-- cleanup. With p_expect, it only overwrites if the saved box is still that version ("r"),
-- so an old phone can't overwrite a newer backup. Returns whether it was saved.
create or replace function public.put_e2e_box(p_kind text, p_box text,
  p_expires timestamptz default null, p_expect text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_kind is null or p_kind not in ('backup', 'link') then raise exception 'bad_kind'; end if;
  if p_box is null or char_length(p_box) > 30000 then raise exception 'bad_box'; end if;
  if p_kind = 'backup' and p_expires is not null then raise exception 'bad_expiry'; end if;
  if p_kind = 'link' and (p_expires is null or p_expires <= now()
      or p_expires > now() + interval '11 minutes') then raise exception 'bad_expiry'; end if;
  if p_expect is not null then
    update public.e2e_keybox set box = p_box, created_at = now(), expires_at = p_expires
      where auth_id = uid and kind = p_kind and (box::jsonb ->> 'r') = p_expect;
    get diagnostics n = row_count;
    return n = 1;
  end if;
  insert into public.e2e_keybox (auth_id, kind, box, expires_at)
    values (uid, p_kind, p_box, p_expires)
    on conflict (auth_id, kind) do update
      set box = excluded.box, created_at = now(), expires_at = excluded.expires_at;
  return true;
end $$;
revoke all on function public.put_e2e_box(text, text, timestamptz, text) from public, anon;
grant execute on function public.put_e2e_box(text, text, timestamptz, text) to authenticated;

-- Remove exactly the link code that was used (not a newer one made since).
create or replace function public.drop_e2e_link(p_rev text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from public.e2e_keybox
    where auth_id = auth.uid() and kind = 'link' and (box::jsonb ->> 'r') = p_rev;
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke all on function public.drop_e2e_link(text) from public, anon;
grant execute on function public.drop_e2e_link(text) to authenticated;

-- One-time link codes are cleared every 15 minutes once they run out.
create extension if not exists pg_cron;
do $$ begin
  perform cron.unschedule('ourchat-e2e-links');
exception when others then null;
end $$;
select cron.schedule('ourchat-e2e-links', '*/15 * * * *', $job$
  delete from public.e2e_keybox where kind = 'link' and expires_at < now();
$job$);

-- 3) A locked message is longer than the words in it, so locked messages may be longer.
--    The 6000-letter limit for what a person types stays the same (checked in the app).
alter table public.messages drop constraint if exists messages_text_len;
alter table public.messages add constraint messages_text_len check (
  text is null or char_length(text) <= 6000
  or (starts_with(text, 'e2e1.') and char_length(text) <= 26000));
