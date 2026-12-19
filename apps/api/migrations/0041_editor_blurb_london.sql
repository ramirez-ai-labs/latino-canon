-- Editor rewrite for London (2026), held since its ingest weeks ago (2026-12-18).
-- The held text credited only one of its two co-directors, Márcio Picoli [d1], and not
-- Victor Di Marco [d0], so it read as a single-director film. Daily regeneration kept
-- producing the same omission.
-- It also opened "London is a film about a disabled young adult", but London is the
-- protagonist, not the film (the same mistake as Brainstorm in 0040).
-- Every claim is from the title's stored sources and cited inline. The text passes
-- blurbTextProblems. Judge columns stay as the record of what the judge said.
-- Guarded on approved = 0 so a regeneration approved before this deploys is left alone.

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'London, a disabled young adult working in a fetish house, is offered the chance to understand his body through a medical exam [s1]. Directed by Victor Di Marco [d0] and Márcio Picoli [d1], it received 2 nominations [a1].'
WHERE title_id = 'london-2026' AND approved = 0;
