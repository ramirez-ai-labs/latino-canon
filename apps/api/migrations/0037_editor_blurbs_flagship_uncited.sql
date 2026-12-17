-- Editor rewrites for 11 approved blurbs that fail the gate's own text check (2026-12-17).
-- Found reviewing the site before the Latino AI Summit talk. These are some of the canon's
-- best-known titles (El Norte, Like Water for Chocolate, Central Station), so a visitor is
-- likely to open them.
-- - 8 were approved before the gate existed and have sentences with no citation. Three make
--   the significance claims the blurb prompt forbids: "It matters as a representation of
--   migration experiences" (El Norte), "It matters because it portrays…" (Like Water for
--   Chocolate), "It matters as a work directed by Walter Salles" (Behind the Sun).
-- - The Pope's Toilet, The House of Sand and Behavior are the uncited cases named in the
--   2026-09-26 comment in blurb-sources.ts. The judge approved them before the citation check.
-- Every claim comes from that title's own stored sources and is cited inline, and every
-- director source is credited. OMDb's "N wins & M nominations" reads as won N awards and
-- received M nominations.
-- Judge columns are left as the record of what the judge said about the earlier text.

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Brother and sister Enrique and Rosa flee persecution in Guatemala and journey north, through Mexico and on to the United States, to start a new life [s1]. Directed by Gregory Nava [d0].'
WHERE title_id = 'el-norte-1983';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Forbidden by her mother to marry Pedro, Tita throws herself into cooking when he marries her sister, and finds she can pass her heartbreak to everyone who eats her food [s1]. Directed by Alfonso Arau [d0].'
WHERE title_id = 'like-water-for-chocolate-1992';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Zé, a very poor man, promises Saint Bárbara to carry a cross to her church in the state capital if his donkey recovers, but when he arrives the priest refuses to accept it [s1]. Directed by Anselmo Duarte [d0].'
WHERE title_id = 'the-given-word-1962';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Desperate over his son''s illness, the peasant Eufemio steals a pearl from the image of Santa Lucía in the village church [s1]. Directed by Luis Alcoriza [d0].'
WHERE title_id = 'tlayucan-1962';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'A former school teacher who writes letters for people who can''t read and a young boy whose mother has just died search together for the father he never knew [s1]. Directed by Walter Salles [d0].'
WHERE title_id = 'central-station-1998';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Filmed during the Salvadoran civil war, the documentary follows the labor and trade union movement amid political violence, with close attention to the strike by water authority (ANDA) workers [s1]. Directed by María Pazos [d0], Manuel Sorto [d1] and Alberto Talamanca [d2].'
WHERE title_id = 'la-luz-que-te-decia-1986';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'In the Brazilian badlands in April 1910, Tonho is ordered by his father to avenge his older brother''s death, and is torn between that ancestral duty and rebelling against it [s1]. Directed by Walter Salles [d0].'
WHERE title_id = 'behind-the-sun-2001';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'In late-1960s Brazil, the journalist Fernando joins the MR8 group to fight the dictatorial regime and kidnaps the American ambassador to win the release of fifteen political prisoners [s1]. Directed by Bruno Barreto [d0].'
WHERE title_id = 'four-days-in-september-1997';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'In 1998, a small South American village prepares for the Pope''s visit, and a smuggler and family man decides to build a pay toilet [s1]. Directed by César Charlone [d0] and Enrique Fernández [d1], it won 12 awards and received 9 nominations [a1].'
WHERE title_id = 'the-popes-toilet-2007';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Taken with her mother to a far-away desert in 1910 by her husband, a woman spends the 59 years after his death trying to escape it [s1]. Directed by Andrucha Waddington [d0], it won 12 awards and received 43 nominations [a1].'
WHERE title_id = 'the-house-of-sand-2005';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Chala, an eleven-year-old boy with a hard life, forms a strong bond with Carmela, his sixth-grade teacher, until she suffers an accident [s1]. Directed by Ernesto Daranas [d0], it won 21 awards and received 12 nominations [a1].'
WHERE title_id = 'behavior-2014';
