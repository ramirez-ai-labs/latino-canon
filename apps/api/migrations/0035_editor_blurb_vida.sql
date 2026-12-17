-- Editor rewrite of Vida's blurb (2026-12-16). The text, approved before the judge gate
-- existed (approved_by NULL, never judged), called it a "Film": Vida is a series
-- (2018-2020), and the line dropped the synopsis's substance.
-- Its only stored source is the synopsis, s1, so every claim comes from it. There's no
-- creator source (blurbSources reads director credits, and a series has none), so
-- Tanya Saracho isn't named here. The page shows her from credits.
-- Judge columns stay as they are (empty: the earlier text was never judged).

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'A series about two Mexican-American sisters from the Eastside of Los Angeles, as different and distant from each other as they could be, who are forced back to their old neighborhood, where they confront the past and a surprising truth about their mother''s identity [s1].'
WHERE title_id = 'vida-2018';
