-- TMDB's keywords for a title ("superhero", "lucha libre", "military dictatorship"), so
-- search can match what a film is about when its synopsis never uses the word.
-- Found live: no indexed text called Blue Beetle a superhero film, so "super heroes"
-- returned Luis Miguel and Giant.
-- A JSON array. NULL means not fetched yet, and '[]' means TMDB lists none.
-- Indexed and embedded only, never shown: TMDB keywords are user-contributed.
ALTER TABLE titles ADD COLUMN keywords TEXT;
