-- «أضف اللي جنبي»: two people standing together add each other with a short 4-digit number.
-- Each one opens the screen and gets a number for 5 minutes. One types the other's number,
-- sees their name and picture, and the other says yes. Both must agree, so nobody is added
-- by a stranger. Nothing about where people are is asked for or kept.

create table if not exists public.nearby_waits (
  code        text primary key,           -- my account code
  pin         text not null,              -- my 4-digit number
  created_at  timestamptz not null default now(),
  target      text,                       -- the code of the person whose number I typed
  state       text not null default 'wait' check (state in ('wait','done','declined')),
  tries       int not null default 0,     -- wrong numbers typed
  tries_since timestamptz not null default now()
);
create index if not exists nearby_waits_pin_idx on public.nearby_waits (pin, created_at desc);
create index if not exists nearby_waits_target_idx on public.nearby_waits (target);

alter table public.nearby_waits enable row level security;
-- Only the functions below touch this table
revoke all on public.nearby_waits from anon, authenticated;

create or replace function public._nearby_card(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('code', a.code::text, 'name', coalesce(a.name::text, a."user"::text),
                            'avatar_url', a.avatar_url::text, 'frame_style', a.frame_style::text)
    from public.accounts a where a.code::text = p_code limit 1
$$;
revoke all on function public._nearby_card(text) from public, anon, authenticated;

-- Get a fresh number (the old request, if any, is dropped)
create or replace function public.nearby_start()
returns text
language plpgsql security definer set search_path = public as $$
declare v_code text; v_pin text; i int := 0;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  delete from public.nearby_waits where created_at < now() - interval '30 minutes';
  loop
    v_pin := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.nearby_waits w
                           where w.pin = v_pin and w.code <> v_code
                             and w.created_at > now() - interval '5 minutes');
    i := i + 1;
    if i > 40 then raise exception 'busy'; end if;
  end loop;
  insert into public.nearby_waits as w (code, pin, created_at, target, state)
  values (v_code, v_pin, now(), null, 'wait')
  on conflict (code) do update
    set pin = excluded.pin, created_at = now(), target = null, state = 'wait',
        tries = case when w.tries_since < now() - interval '10 minutes' then 0 else w.tries end,
        tries_since = case when w.tries_since < now() - interval '10 minutes' then now() else w.tries_since end;
  return v_pin;
end $$;

-- Type the other person's number. Returns {state:'wait'|'done'|'none'|'self'|'too_many', person}
create or replace function public.nearby_pick(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_mine public.nearby_waits; v_them public.nearby_waits;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  select * into v_mine from public.nearby_waits where code = v_code;
  if not found or v_mine.created_at < now() - interval '5 minutes' then
    return jsonb_build_object('state', 'expired');
  end if;
  if v_mine.tries >= 8 then return jsonb_build_object('state', 'too_many'); end if;
  if p_pin = v_mine.pin then return jsonb_build_object('state', 'self'); end if;

  select * into v_them from public.nearby_waits
   where pin = p_pin and code <> v_code and created_at > now() - interval '5 minutes'
   order by created_at desc limit 1;
  if not found then
    update public.nearby_waits set tries = tries + 1 where code = v_code;
    return jsonb_build_object('state', 'none');
  end if;

  -- They already typed my number too: both agreed, so add each other now
  if v_them.target = v_code and v_them.state = 'wait' then
    update public.accounts set friends = public._fr_add(friends, v_them.code) where code::text = v_code;
    update public.accounts set friends = public._fr_add(friends, v_code) where code::text = v_them.code;
    update public.nearby_waits set target = v_code, state = 'done' where code = v_them.code;
    update public.nearby_waits set target = v_them.code, state = 'done' where code = v_code;
    return jsonb_build_object('state', 'done', 'person', public._nearby_card(v_them.code));
  end if;

  update public.nearby_waits set target = v_them.code, state = 'wait' where code = v_code;
  return jsonb_build_object('state', 'wait', 'person', public._nearby_card(v_them.code));
end $$;

-- What is happening on my screen: my number, who asked to add me, and my own request
create or replace function public.nearby_status()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_mine public.nearby_waits; v_in jsonb;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  select * into v_mine from public.nearby_waits where code = v_code;
  if not found then return jsonb_build_object('pin', null); end if;
  select coalesce(jsonb_agg(public._nearby_card(w.code) order by w.created_at), '[]'::jsonb) into v_in
    from public.nearby_waits w
   where w.target = v_code and w.state = 'wait' and w.created_at > now() - interval '5 minutes';
  return jsonb_build_object(
    'pin', v_mine.pin,
    'left', greatest(0, 300 - extract(epoch from (now() - v_mine.created_at))::int),
    'incoming', v_in,
    'out', case when v_mine.target is null then null
                else public._nearby_card(v_mine.target) || jsonb_build_object('state', v_mine.state) end);
end $$;

-- Say yes or no to someone who typed my number
create or replace function public.nearby_answer(p_code text, p_yes boolean)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_them public.nearby_waits;
begin
  v_code := public.my_code();
  if v_code is null then raise exception 'not_signed_in'; end if;
  select * into v_them from public.nearby_waits
   where code = p_code and target = v_code and state = 'wait' and created_at > now() - interval '5 minutes';
  if not found then return jsonb_build_object('state', 'gone'); end if;
  if not coalesce(p_yes, false) then
    update public.nearby_waits set state = 'declined' where code = p_code;
    return jsonb_build_object('state', 'declined');
  end if;
  update public.accounts set friends = public._fr_add(friends, p_code) where code::text = v_code;
  update public.accounts set friends = public._fr_add(friends, v_code) where code::text = p_code;
  update public.nearby_waits set state = 'done' where code = p_code;
  return jsonb_build_object('state', 'done', 'person', public._nearby_card(p_code));
end $$;

-- Close the screen: my number stops working
create or replace function public.nearby_stop()
returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.nearby_waits where code = public.my_code() and tries = 0;
  update public.nearby_waits set pin = '----', target = null, state = 'wait'
   where code = public.my_code();
end $$;

revoke all on function public.nearby_start(), public.nearby_pick(text), public.nearby_status(),
  public.nearby_answer(text, boolean), public.nearby_stop() from public, anon;
grant execute on function public.nearby_start(), public.nearby_pick(text), public.nearby_status(),
  public.nearby_answer(text, boolean), public.nearby_stop() to authenticated;
