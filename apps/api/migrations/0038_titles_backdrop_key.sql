-- Backdrops: TMDB's wide still for each title, cached in R2 like posters, for the home
-- hero and the title-page header (IDENTITY_DIRECTIONS.md, revision 2026-12-17).
-- NULL means not checked yet. An empty string means TMDB has no backdrop for the title,
-- so the backfill doesn't ask again.
ALTER TABLE titles ADD COLUMN backdrop_key TEXT;
