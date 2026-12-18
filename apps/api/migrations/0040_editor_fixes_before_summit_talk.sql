-- Editor fixes found reviewing the site before the Latino AI Summit talk (2026-12-18).
-- Brainstorm: the approved blurb said "Neto is a film about a teenager sent to a mental
-- institution". Neto is the protagonist, not the film. Approved by an editor before the gate
-- existed. The groundedness run of 2026-12-17 scored it 0.5.
-- Wild Tales: the judge approved "It was directed by Damián Szifron and won 50 awards [a1]",
-- which cites the director to the OMDb awards line. The credit is [d0].
-- Both rewrites use only that title's stored sources, cite every claim inline and credit the
-- director source. Judge columns stay as the record of what the judge said.

UPDATE blurbs SET approved_by = 'editor',
  text = 'Neto, a middle-class teenager, is sent to a mental institution after his father finds a marijuana cigarette in his pocket [s1]. Inside, he finds an absurd and inhumane reality in which people are devoured by a corrupt and cruel system [s1]. Directed by Laís Bodanzky [d0].'
WHERE title_id = 'brainstorm-2001' AND approved = 1;

UPDATE blurbs SET approved_by = 'editor',
  text = 'Injustice and the demands of the world push ordinary people until some of them explode: a waitress serving a grouchy loan shark, two motorists in an altercation, an ill-fated wedding reception and a wealthy businessman trying to buy his family out of trouble [s1]. Directed by Damián Szifron [d0]. It was nominated for 1 Oscar, and won 50 awards and received 58 nominations [a1].'
WHERE title_id = 'wild-tales-2014' AND approved = 1;

-- One Day at a Time: cards name a series by its first-ordered creator, and TMDB lists Mike
-- Royce first, so the card read "Mike Royce" beside "Latino-directed". The led_by tag (an
-- editor's) rests on Gloria Calderón Kellett, the co-creator and co-showrunner. An editor's
-- call, as in CRITERIA.md: she is listed first. A re-ingest rewrites credits from TMDB and
-- would undo this. The general fix (a byline that names the person who earned the tag) is
-- in ROADMAP.md.
UPDATE credits SET ord = 0 WHERE title_id = 'one-day-at-a-time-2017' AND role = 'creator' AND person_id = 'p180328';
UPDATE credits SET ord = 1 WHERE title_id = 'one-day-at-a-time-2017' AND role = 'creator' AND person_id = 'p1229494';
