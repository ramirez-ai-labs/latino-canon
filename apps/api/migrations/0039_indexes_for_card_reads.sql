-- Found live 2026-12-17: the account hit D1's free-tier limit of 5M rows read a day and
-- every page that reads the catalog returned 500 until midnight UTC. wrangler d1 insights
-- put about 3.7M of it on hydrateCards (db/cards.ts). Its four credit subqueries filter on
-- title_id plus role and take the lowest ord, and idx_credits_title alone made each one
-- read every credit of the title, cast included. With role and ord in the index each reads
-- one or two rows. Measured on a 500-title copy, 48 cards dropped from 78,853 to 20,147
-- SQLite VM steps.
CREATE INDEX IF NOT EXISTS idx_credits_title_role_ord ON credits (title_id, role, ord);

-- GET /titles?recent=1 ordered by created_at with no index, a full scan of titles on every
-- home page view (206k rows over 253 runs in the same 24 hours).
CREATE INDEX IF NOT EXISTS idx_titles_created_at ON titles (created_at DESC);
