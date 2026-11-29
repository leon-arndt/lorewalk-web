-- The look of a player's avatar, so a friend sees the face the player designed
-- and not a random one. The same JSON as PlayerProfile.appearance. The
-- existing policies cover it: a player writes only their own row, and reads
-- their own row and the rows of their friends.
alter table public.player_public_stats
  add column if not exists appearance jsonb;
