-- Play-invite tokens: a "share to play" link used to carry the sender's code forever
-- (?add=FAM-...&play=...), so it never expired and could be reused as spam. Instead the
-- link now carries an opaque token that the opener resolves to the sender + game, and the
-- token expires 24 hours after it was created.
create table if not exists public.play_invites(
  token      uuid primary key default gen_random_uuid(),
  from_code  text not null,
  game       text not null,
  created_at timestamptz not null default now()
);
-- No direct table access from clients; everything goes through the two RPCs below.
alter table public.play_invites enable row level security;

-- Issuer: the signed-in user mints a token for a game, tied to their own code.
create or replace function public.play_invite_new(p_game text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_code text; v_token uuid;
begin
  v_code := my_code();
  if v_code is null then raise exception 'not_authed'; end if;
  if coalesce(p_game,'') = '' then raise exception 'no_game'; end if;
  insert into public.play_invites(from_code, game)
    values (v_code, left(p_game, 32))
    returning token into v_token;
  -- keep the table small: drop this user's own tokens older than a day
  delete from public.play_invites where from_code = v_code and created_at < now() - interval '24 hours';
  return v_token;
end $$;

-- Opener: resolve a token to its sender + game, only while it is younger than 24 hours.
create or replace function public.play_invite_get(p_token uuid)
returns table(from_code text, game text)
language sql security definer set search_path = public as $$
  select from_code, game
    from public.play_invites
   where token = p_token
     and created_at > now() - interval '24 hours';
$$;

revoke all on function public.play_invite_new(text) from public, anon;
revoke all on function public.play_invite_get(uuid) from public, anon;
grant execute on function public.play_invite_new(text) to authenticated;
grant execute on function public.play_invite_get(uuid) to authenticated;
