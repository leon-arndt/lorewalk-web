-- ─── Party walk ──────────────────────────────────────────────────────────────
-- Up to 4 friends walk 60,000 steps together in one week. Each row is one
-- player in one party: invited while joined_at is null, then a member. Each
-- member reports their own steps since the join, and every member reads the
-- rows of the party, so each app adds up the total. src/lib/walkParty.ts holds
-- the client side.
--
-- The server cannot see steps: the client reports them, as it reports
-- check-ins. A report never lowers a count, and a count stops at the goal.
-- A week runs from Monday 00:00 UTC, as weekStart() in src/lib/profile.ts.
create table if not exists public.walk_party_members (
  party_id        uuid        not null,
  player_id       uuid        not null,
  week_start      date        not null,
  name            text        not null,
  invited_by_name text,
  joined_at       timestamptz,
  steps           int         not null default 0,
  updated_at      timestamptz not null default now(),
  primary key (party_id, player_id)
);

create index if not exists walk_party_members_player on public.walk_party_members (player_id, week_start);

alter table public.walk_party_members enable row level security;

-- The parties of the caller, as a member or as an invitee. A policy that
-- reads its own table directly would call itself, so this function reads it
-- without RLS.
create or replace function public.my_walk_party_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.party_id from public.walk_party_members m where m.player_id = auth.uid();
$$;

revoke all on function public.my_walk_party_ids() from public, anon;
grant execute on function public.my_walk_party_ids() to authenticated;

-- A player reads every row of a party that they are in or invited to. Only
-- the functions below write.
create policy "read own parties" on public.walk_party_members
  for select to authenticated
  using (party_id in (select public.my_walk_party_ids()));

create or replace function public.walk_week_start()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', now() at time zone 'utc')::date;
$$;

-- Starts a party with the caller as the first member. A caller who is already
-- in a party this week gets that party back, so a retry makes no second one.
create or replace function public.create_walk_party(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_week date := public.walk_week_start();
  v_id   uuid;
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;

  select m.party_id into v_id from public.walk_party_members m
  where m.player_id = v_me and m.week_start = v_week and m.joined_at is not null
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  v_id := gen_random_uuid();
  insert into public.walk_party_members (party_id, player_id, week_start, name, joined_at)
  values (v_id, v_me, v_week, left(coalesce(nullif(trim(p_name), ''), 'Explorer'), 40), now());
  return v_id;
end;
$$;

revoke all on function public.create_walk_party(text) from public, anon;
grant execute on function public.create_walk_party(text) to authenticated;

-- Returns 'sent', 'not_member', 'not_friend', 'full', or 'already'. An invite
-- takes a place in the party until the friend declines it. PARTY_MAX in
-- src/lib/walkParty.ts holds the same limit of 4.
create or replace function public.invite_to_walk_party(p_party uuid, p_friend uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  v_week   date := public.walk_week_start();
  v_from   text;
  v_friend text;
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;

  -- Two invites at the same moment must not both take the last place.
  perform pg_advisory_xact_lock(hashtext(p_party::text));

  select m.name into v_from from public.walk_party_members m
  where m.party_id = p_party and m.player_id = v_me and m.week_start = v_week and m.joined_at is not null;
  if v_from is null then
    return 'not_member';
  end if;

  select case when f.player_a = v_me then f.name_b else f.name_a end into v_friend
  from public.friendships f
  where f.player_a = least(v_me, p_friend) and f.player_b = greatest(v_me, p_friend);
  if v_friend is null then
    return 'not_friend';
  end if;

  if exists (select 1 from public.walk_party_members m where m.party_id = p_party and m.player_id = p_friend) then
    return 'already';
  end if;

  if (select count(*) from public.walk_party_members m where m.party_id = p_party) >= 4 then
    return 'full';
  end if;

  insert into public.walk_party_members (party_id, player_id, week_start, name, invited_by_name)
  values (p_party, p_friend, v_week, v_friend, v_from);
  return 'sent';
end;
$$;

revoke all on function public.invite_to_walk_party(uuid, uuid) from public, anon;
grant execute on function public.invite_to_walk_party(uuid, uuid) to authenticated;

-- Returns 'joined', 'no_invite', or 'busy' (already in a party this week).
create or replace function public.join_walk_party(p_party uuid, p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_week date := public.walk_week_start();
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;

  if exists (
    select 1 from public.walk_party_members m
    where m.player_id = v_me and m.week_start = v_week and m.joined_at is not null and m.party_id <> p_party
  ) then
    return 'busy';
  end if;

  update public.walk_party_members
  set joined_at = coalesce(joined_at, now()),
      name = left(coalesce(nullif(trim(p_name), ''), name), 40),
      updated_at = now()
  where party_id = p_party and player_id = v_me and week_start = v_week;
  if not found then
    return 'no_invite';
  end if;
  return 'joined';
end;
$$;

revoke all on function public.join_walk_party(uuid, text) from public, anon;
grant execute on function public.join_walk_party(uuid, text) to authenticated;

-- The invitee says no. A member cannot leave this way.
create or replace function public.decline_walk_party(p_party uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from public.walk_party_members
  where party_id = p_party and player_id = auth.uid() and joined_at is null;
end;
$$;

revoke all on function public.decline_walk_party(uuid) from public, anon;
grant execute on function public.decline_walk_party(uuid) to authenticated;

-- A member reports their steps since the join. The count only goes up, and it
-- stops at the goal of the party. A report after the week changes nothing.
create or replace function public.report_walk_steps(p_party uuid, p_steps int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  update public.walk_party_members
  set steps = greatest(steps, least(greatest(p_steps, 0), 60000)),
      updated_at = now()
  where party_id = p_party and player_id = auth.uid()
    and joined_at is not null and week_start = public.walk_week_start();
end;
$$;

revoke all on function public.report_walk_steps(uuid, int) from public, anon;
grant execute on function public.report_walk_steps(uuid, int) to authenticated;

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
  delete from public.walk_party_members where player_id = v_me;

  delete from auth.users where id = v_me;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
