-- Song play counts for Infinite End radio and the IkoArtist playlist.
-- Created automatically by /api/ie-plays when the Neon URL is set (same as ie_flights).
CREATE TABLE IF NOT EXISTS ie_plays (
  id bigserial PRIMARY KEY,
  created timestamptz NOT NULL DEFAULT now(),
  song text NOT NULL,
  build text NOT NULL,
  host text NOT NULL
);
CREATE INDEX IF NOT EXISTS ie_plays_created ON ie_plays (created DESC);
CREATE INDEX IF NOT EXISTS ie_plays_song ON ie_plays (song);
CREATE TABLE IF NOT EXISTS ie_play_counts (
  song text NOT NULL,
  build text NOT NULL,
  host text NOT NULL,
  day date NOT NULL,
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (song, build, host, day)
);
