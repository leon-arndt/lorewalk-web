-- ─── "Meet me there" ─────────────────────────────────────────────────────────
-- A player asks a friend to a place that the player visited. When the friend
-- comes within 50 m before the invite expires, both get a reward on their own
-- device. src/lib/invites.ts holds the client side.
--
-- The client makes the id, so the row and the copy in each profile match.
-- The server checks the friendship, the limits, and the expiry. It cannot see
-- the position of the friend: the client reports the meeting, as it reports
-- steps and check-ins.
create table if not exists public.place_invites (
  id           uuid        primary key,
  from_player  uuid        not null,
  to_player    uuid        not null,
  from_name    text        not null,
  poi_id       text        not null,
  poi_name     text        not null,
  poi_category text        not null,
  lat          float8      not null,
  lon          float8      not null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '7 days'),
  met_at       timestamptz,
  check (from_player <> to_player)
);

create index if not exists place_invites_to_player on public.place_invites (to_player);
create index if not exists place_invites_from_player on public.place_invites (from_player);

alter table public.place_invites enable row level security;

-- The sender and the receiver read the row. Only the functions below write.
create policy "read own" on public.place_invites
  for select to authenticated
  using ((select auth.uid()) in (from_player, to_player));

-- Returns 'sent', 'not_friend', 'too_many', or 'already'. INVITE_MAX_OPEN in
-- src/lib/invites.ts holds the same limit of 3 open invites.
create or replace function public.send_place_invite(
  p_id uuid, p_to uuid, p_from_name text,
  p_poi_id text, p_poi_name text, p_poi_category text, p_lat float8, p_lon float8
)
returns text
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

  if not exists (
    select 1 from public.friendships f
    where f.player_a = least(v_me, p_to) and f.player_b = greatest(v_me, p_to)
  ) then
    return 'not_friend';
  end if;

  if exists (
    select 1 from public.place_invites i
    where i.from_player = v_me and i.to_player = p_to and i.poi_id = p_poi_id
      and i.met_at is null and i.expires_at > now()
  ) then
    return 'already';
  end if;

  if (
    select count(*) from public.place_invites i
    where i.from_player = v_me and i.met_at is null and i.expires_at > now()
  ) >= 3 then
    return 'too_many';
  end if;

  insert into public.place_invites (id, from_player, to_player, from_name, poi_id, poi_name, poi_category, lat, lon)
  values (
    p_id, v_me, p_to,
    left(coalesce(nullif(trim(p_from_name), ''), 'Explorer'), 40),
    left(p_poi_id, 80), left(p_poi_name, 120), left(p_poi_category, 20),
    p_lat, p_lon
  );
  return 'sent';
end;
$$;

revoke all on function public.send_place_invite(uuid, uuid, text, text, text, text, float8, float8) from public, anon;
grant execute on function public.send_place_invite(uuid, uuid, text, text, text, text, float8, float8) to authenticated;

-- The receiver reports the meeting. A late or a second report changes nothing.
create or replace function public.meet_place_invite(p_id uuid)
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

  update public.place_invites
  set met_at = now()
  where id = p_id and to_player = v_me and met_at is null and expires_at > now();
end;
$$;

revoke all on function public.meet_place_invite(uuid) from public, anon;
grant execute on function public.meet_place_invite(uuid) to authenticated;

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
  delete from public.premium_entitlements where player_id = v_me::text;
  delete from public.coin_grants where player_id = v_me;
  delete from public.player_saves where player_id = v_me;
  delete from public.place_invites where from_player = v_me or to_player = v_me;

  delete from auth.users where id = v_me;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
