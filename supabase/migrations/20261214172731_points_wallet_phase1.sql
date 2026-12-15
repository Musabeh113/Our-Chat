-- Phase 1: server-side points wallet (balance + owned items/frames + claimed missions), with audit ledger.
-- Tables locked (RLS on, no policies); access only via SECURITY DEFINER functions, matching the app architecture.
--
-- Already applied on the server on 2026-12-14 (PR #65) as migration 20261214172731 "points_wallet_phase1".
-- This file is a verbatim copy of what ran there, so the repo matches the live database.
-- Every statement is safe to run again (if not exists / create or replace).

create table if not exists public.user_wallet (
  u          text primary key,
  stars      integer not null default 0 check (stars >= 0),
  data       jsonb   not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_wallet enable row level security;

create table if not exists public.user_wallet_ledger (
  id         bigint generated always as identity primary key,
  u          text not null,
  delta      integer not null,
  reason     text not null,
  created_at timestamptz not null default now()
);
alter table public.user_wallet_ledger enable row level security;
create index if not exists user_wallet_ledger_u_idx on public.user_wallet_ledger(u, created_at);

-- Read the caller's wallet (creates an empty row on first use).
create or replace function public.wallet_get()
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_user text := public.my_user(); r public.user_wallet;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  select * into r from public.user_wallet where u = v_user;
  if not found then
    insert into public.user_wallet(u) values (v_user) on conflict (u) do nothing;
    select * into r from public.user_wallet where u = v_user;
  end if;
  return json_build_object('stars', r.stars, 'data', r.data);
end $$;

-- Persist the caller's wallet. Phase 1 is client-authoritative (same trust level as today's
-- localStorage); the ledger records every balance change for the later server-verified hardening.
create or replace function public.wallet_put(p_stars integer, p_data jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_user text := public.my_user(); v_old integer; v_new integer; v_data jsonb;
begin
  if v_user is null then raise exception 'not_allowed'; end if;
  v_new := least(greatest(coalesce(p_stars, 0), 0), 1000000000);
  v_data := coalesce(p_data, '{}'::jsonb);
  if jsonb_typeof(v_data) <> 'object' then raise exception 'bad_data'; end if;
  if length(v_data::text) > 40000 then raise exception 'data_too_big'; end if;
  select stars into v_old from public.user_wallet where u = v_user;
  if v_old is null then
    insert into public.user_wallet(u, stars, data, updated_at) values (v_user, v_new, v_data, now());
    v_old := 0;
  else
    update public.user_wallet set stars = v_new, data = v_data, updated_at = now() where u = v_user;
  end if;
  if v_new <> v_old then
    insert into public.user_wallet_ledger(u, delta, reason) values (v_user, v_new - v_old, 'sync');
  end if;
  return json_build_object('stars', v_new);
end $$;

revoke all on function public.wallet_get() from public;
revoke all on function public.wallet_put(integer, jsonb) from public;
grant execute on function public.wallet_get() to authenticated, service_role;
grant execute on function public.wallet_put(integer, jsonb) to authenticated, service_role;
