-- ─── Monthly Step Tokens ─────────────────────────────────────────────────────
-- Each goal month earns the token of that month, with its own design. A player
-- picks the token up at the Community Walk in one of the 3 months after the
-- goal month. tokenState() in src/lib/stepTokens.ts uses the same window.
--
-- This replaces the ladder of 20261128000000_step_tokens.sql (a token at 1, 3,
-- 6, and 12 goal months). step_goal_months and record_step_goal stay as they
-- are. step_token_claims, claim_step_token, and redeem_step_token stay in the
-- project, but nothing calls them, as with medal_claims.

create table if not exists public.monthly_token_claims (
  player_id   uuid        not null,
  month_key   text        not null check (month_key ~ '^\d{4}-\d{2}$'),
  claim_code  text        not null unique default replace(gen_random_uuid()::text, '-', ''),
  claimed_at  timestamptz not null default now(),
  redeemed_at timestamptz,
  primary key (player_id, month_key)
);

alter table public.monthly_token_claims enable row level security;

create policy "read own" on public.monthly_token_claims
  for select to authenticated
  using (player_id = (select auth.uid()));

-- The count of months from p_month_key to the current month in Singapore.
create or replace function public.months_since(p_month_key text)
returns int
language sql
stable
set search_path = ''
as $$
  select (extract(year from now() at time zone 'Asia/Singapore')::int * 12
        + extract(month from now() at time zone 'Asia/Singapore')::int)
       - (split_part(p_month_key, '-', 1)::int * 12 + split_part(p_month_key, '-', 2)::int);
$$;

revoke all on function public.months_since(text) from public, anon;

-- Issues the pickup code of the token of one goal month. The goal month must be
-- in step_goal_months, which record_step_goal fills only with Premium, so the
-- claim itself needs no entitlement: a player who stops Premium keeps the
-- tokens of the months that they paid for.
create or replace function public.claim_monthly_token(p_month_key text)
returns table (month_key text, claim_code text, claimed_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me  uuid := auth.uid();
  v_age int;
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;
  if p_month_key !~ '^\d{4}-\d{2}$' then
    raise exception 'bad month';
  end if;

  -- A claim that exists comes back as it is, so a client that lost the answer
  -- can ask again.
  if not exists (
    select 1 from public.monthly_token_claims c
    where c.player_id = v_me and c.month_key = p_month_key
  ) then
    if not exists (
      select 1 from public.step_goal_months g
      where g.player_id = v_me and g.month_key = p_month_key
    ) then
      raise exception 'not a goal month';
    end if;

    v_age := public.months_since(p_month_key);
    if v_age < 1 then
      raise exception 'month is still open';
    end if;
    if v_age > 3 then
      raise exception 'pickup time ended';
    end if;

    insert into public.monthly_token_claims (player_id, month_key)
    values (v_me, p_month_key)
    on conflict do nothing;
  end if;

  return query
    select c.month_key, c.claim_code, c.claimed_at
    from public.monthly_token_claims c
    where c.player_id = v_me and c.month_key = p_month_key;
end;
$$;

revoke all on function public.claim_monthly_token(text) from public, anon;
grant execute on function public.claim_monthly_token(text) to authenticated;

-- Staff scan a pickup code at the Community Walk. The answer names the month,
-- so staff hand over the token with the right design. A code after its pickup
-- time returns no row.
create or replace function public.redeem_monthly_token(p_code text)
returns table (player_id uuid, month_key text, redeemed_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  update public.monthly_token_claims c
  set redeemed_at = now()
  where c.claim_code = p_code
    and c.redeemed_at is null
    and public.months_since(c.month_key) between 1 and 3
  returning c.player_id, c.month_key, c.redeemed_at;
$$;

revoke all on function public.redeem_monthly_token(text) from public, anon, authenticated;
grant execute on function public.redeem_monthly_token(text) to service_role;

-- delete_account must clear every table that keys on the player id.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;

  -- These tables carry no foreign key to auth.users, so nothing cascades.
  delete from public.friendships where player_a = v_me or player_b = v_me;
  delete from public.friend_codes where player_id = v_me;
  delete from public.player_public_stats where player_id = v_me::text;
  delete from public.medal_claims where player_id = v_me;
  delete from public.step_goal_months where player_id = v_me;
  delete from public.step_token_claims where player_id = v_me;
  delete from public.monthly_token_claims where player_id = v_me;
  delete from public.premium_entitlements where player_id = v_me::text;
  delete from public.coin_grants where player_id = v_me;
  delete from public.player_saves where player_id = v_me;
  delete from public.place_invites where from_player = v_me or to_player = v_me;

  delete from auth.users where id = v_me;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
