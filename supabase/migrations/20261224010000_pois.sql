-- ─── Landmarks ───────────────────────────────────────────────────────────────
-- The tables and the RPC behind usePois. Before 2026-12-24 they lived only in
-- supabase/seed.sql, and that file read a temporary_pois table that nothing
-- created. The tables can stay empty: get_pois_near then returns no rows, and
-- the app shows the bundled list in src/data/singapore-pois.ts. Run seed.sql
-- to fill permanent_pois.
create extension if not exists postgis with schema extensions;

create table if not exists public.permanent_pois (
  id                 text primary key,
  name               text not null,
  description        text,
  geom               extensions.geography(point, 4326) not null,
  category           text,
  points             int default 5,
  learn_more_url     text,
  premium_only       boolean default false,
  creature_reward_id text
);

create index if not exists permanent_pois_geom_idx on public.permanent_pois using gist (geom);

create table if not exists public.temporary_pois (
  id                 text primary key,
  name               text not null,
  description        text,
  geom               extensions.geography(point, 4326) not null,
  bonus_points       int default 5,
  active_from        timestamptz not null default now(),
  active_until       timestamptz not null,
  creature_reward_id text
);

create index if not exists temporary_pois_geom_idx on public.temporary_pois using gist (geom);

-- Every player reads every landmark. Only the service role writes.
alter table public.permanent_pois enable row level security;
alter table public.temporary_pois enable row level security;

drop policy if exists "read all" on public.permanent_pois;
create policy "read all" on public.permanent_pois for select to anon, authenticated using (true);
drop policy if exists "read all" on public.temporary_pois;
create policy "read all" on public.temporary_pois for select to anon, authenticated using (true);

create or replace function public.get_pois_near(p_lat float8, p_lon float8, p_radius_m float8)
returns setof json
language sql
stable
set search_path = public, extensions
as $$
  select json_build_object(
    'id', id, 'name', name, 'description', description,
    'lat', ST_Y(geom::geometry), 'lon', ST_X(geom::geometry),
    'kind', 'permanent', 'category', category, 'points', points,
    'learn_more_url', learn_more_url, 'premium_only', premium_only,
    'creature_reward_id', creature_reward_id
  )
  from public.permanent_pois
  where ST_DWithin(geom, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography, p_radius_m)
  union all
  select json_build_object(
    'id', id, 'name', name, 'description', description,
    'lat', ST_Y(geom::geometry), 'lon', ST_X(geom::geometry),
    'kind', 'temporary', 'points', bonus_points, 'active_until', active_until,
    'creature_reward_id', creature_reward_id
  )
  from public.temporary_pois
  where ST_DWithin(geom, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography, p_radius_m)
    and now() between active_from and active_until;
$$;

grant execute on function public.get_pois_near(float8, float8, float8) to anon, authenticated;
