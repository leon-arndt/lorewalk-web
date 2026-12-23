-- ─── Block list and reports ──────────────────────────────────────────────────
-- A player blocks another player: the friendship ends, the open invites
-- between them go, and neither can add the other by friend code again. A
-- player can also report a friend, or a player they blocked. Only the service
-- role reads the reports, in the Supabase dashboard. src/lib/safety.ts holds
-- the client side.

create table if not exists public.player_blocks (
  blocker      uuid        not null,
  blocked      uuid        not null,
  blocked_name text        not null,
  created_at   timestamptz not null default now(),
  primary key (blocker, blocked)
);

create index if not exists player_blocks_blocked on public.player_blocks (blocked);

alter table public.player_blocks enable row level security;

-- A player reads only their own block list. The blocked player cannot see it.
create policy "read own blocks" on public.player_blocks
  for select to authenticated
  using (blocker = auth.uid());

create table if not exists public.player_reports (
  id            bigint      generated always as identity primary key,
  reporter      uuid        not null,
  reported      uuid        not null,
  reported_name text        not null,
  reason        text        not null check (reason in ('name', 'harassment', 'cheating', 'other')),
  note          text        not null default '',
  status        text        not null default 'open' check (status in ('open', 'done')),
  created_at    timestamptz not null default now()
);

create index if not exists player_reports_reporter on public.player_reports (reporter, created_at);
create index if not exists player_reports_reported on public.player_reports (reported, created_at);

-- RLS with no policy: no client reads or writes a report directly.
alter table public.player_reports enable row level security;

-- True when either player blocks the other.
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.player_blocks b
    where (b.blocker = p_a and b.blocked = p_b) or (b.blocker = p_b and b.blocked = p_a)
  );
$$;

revoke all on function public.is_blocked_pair(uuid, uuid) from public, anon, authenticated;

create or replace function public.remove_friend(p_player uuid)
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
  delete from public.friendships
  where player_a = least(v_me, p_player) and player_b = greatest(v_me, p_player);
end;
$$;

revoke all on function public.remove_friend(uuid) from public, anon;
grant execute on function public.remove_friend(uuid) to authenticated;

create or replace function public.block_player(p_player uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;
  if p_player is null or p_player = v_me then
    return;
  end if;

  -- The name as the blocker knew it, for their block list.
  select case when f.player_a = v_me then f.name_b else f.name_a end into v_name
  from public.friendships f
  where f.player_a = least(v_me, p_player) and f.player_b = greatest(v_me, p_player);
  if v_name is null then
    select i.from_name into v_name from public.place_invites i
    where i.from_player = p_player and i.to_player = v_me
    order by i.created_at desc limit 1;
  end if;
  if v_name is null then
    select m.name into v_name from public.walk_party_members m
    where m.player_id = p_player
      and m.party_id in (select m2.party_id from public.walk_party_members m2 where m2.player_id = v_me)
    order by m.updated_at desc limit 1;
  end if;

  insert into public.player_blocks (blocker, blocked, blocked_name)
  values (v_me, p_player, coalesce(v_name, 'Explorer'))
  on conflict (blocker, blocked) do nothing;

  delete from public.friendships
  where player_a = least(v_me, p_player) and player_b = greatest(v_me, p_player);

  delete from public.place_invites
  where met_at is null
    and ((from_player = v_me and to_player = p_player) or (from_player = p_player and to_player = v_me));

  -- Open party invites that would put the two players in one party.
  delete from public.walk_party_members m
  where m.joined_at is null
    and (
      (m.player_id = v_me and m.party_id in (
        select x.party_id from public.walk_party_members x where x.player_id = p_player and x.joined_at is not null))
      or
      (m.player_id = p_player and m.party_id in (
        select x.party_id from public.walk_party_members x where x.player_id = v_me and x.joined_at is not null))
    );
end;
$$;

revoke all on function public.block_player(uuid) from public, anon;
grant execute on function public.block_player(uuid) to authenticated;

-- The friendship does not come back. The two players can add each other again.
create or replace function public.unblock_player(p_player uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from public.player_blocks where blocker = auth.uid() and blocked = p_player;
end;
$$;

revoke all on function public.unblock_player(uuid) from public, anon;
grant execute on function public.unblock_player(uuid) to authenticated;

-- Returns 'sent', 'not_allowed', 'already', or 'limit'. A player reports a
-- friend or a player they blocked, one time a day for each player, and at
-- most 10 reports a day.
create or replace function public.report_player(p_player uuid, p_reason text, p_note text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;
  if p_reason not in ('name', 'harassment', 'cheating', 'other') then
    raise exception 'bad reason';
  end if;

  select case when f.player_a = v_me then f.name_b else f.name_a end into v_name
  from public.friendships f
  where f.player_a = least(v_me, p_player) and f.player_b = greatest(v_me, p_player);
  if v_name is null then
    select b.blocked_name into v_name from public.player_blocks b
    where b.blocker = v_me and b.blocked = p_player;
  end if;
  if v_name is null then
    return 'not_allowed';
  end if;

  if exists (
    select 1 from public.player_reports r
    where r.reporter = v_me and r.reported = p_player and r.created_at > now() - interval '1 day'
  ) then
    return 'already';
  end if;
  if (select count(*) from public.player_reports r
      where r.reporter = v_me and r.created_at > now() - interval '1 day') >= 10 then
    return 'limit';
  end if;

  insert into public.player_reports (reporter, reported, reported_name, reason, note)
  values (v_me, p_player, v_name, p_reason, left(trim(coalesce(p_note, '')), 500));
  return 'sent';
end;
$$;

revoke all on function public.report_player(uuid, text, text) from public, anon;
grant execute on function public.report_player(uuid, text, text) to authenticated;

-- The same function as in 20261115000000_auth_rls.sql, plus the block check.
-- A blocked pair gets 'not_found', so the code owner does not learn of a block.
create or replace function public.add_friend_by_code(p_code text, p_display_name text)
returns table (status text, friend_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  v_friend uuid;
  v_name   text;
  v_mine   text := left(coalesce(nullif(trim(p_display_name), ''), 'Explorer'), 40);
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;

  select fc.player_id, fc.display_name into v_friend, v_name
  from public.friend_codes fc
  where fc.code = p_code and fc.expires_at > now()
  limit 1;

  if v_friend is null or public.is_blocked_pair(v_me, v_friend) then
    return query select 'not_found'::text, null::text;
    return;
  end if;
  if v_friend = v_me then
    return query select 'own_code'::text, null::text;
    return;
  end if;

  insert into public.friendships (player_a, player_b, name_a, name_b)
  values (
    least(v_me, v_friend),
    greatest(v_me, v_friend),
    case when v_me < v_friend then v_mine else v_name end,
    case when v_me < v_friend then v_name else v_mine end
  )
  on conflict (player_a, player_b) do nothing;

  if not found then
    return query select 'already'::text, v_name;
    return;
  end if;
  return query select 'added'::text, v_name;
end;
$$;

revoke all on function public.add_friend_by_code(text, text) from public, anon;
grant execute on function public.add_friend_by_code(text, text) to authenticated;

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
  delete from public.player_blocks where blocker = v_me or blocked = v_me;
  delete from public.player_reports where reporter = v_me or reported = v_me;

  delete from auth.users where id = v_me;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
