-- Editor fix for 32 series and specials whose blurbs called them a film (2026-12-17).
-- Found reviewing the site for the Latino AI Summit talk. Vida was fixed first (0035),
-- and 33 of the 37 series and specials had it: "The film is about three Latinx cousins"
-- (Gentefied), "La Reina del Sur is a series… The film won 7 awards". The blurb prompt
-- offered "the film" / "the series" but never said which the work was, and the v3 judge
-- passed it. The same PR tells the model the kind and holds a blurb that still says film.
-- 29 judge-approved blurbs change only that noun. Every claim and citation is the judge's
-- as approved. They move to approved_by = 'editor' because the text shown is no longer
-- exactly what the judge passed. The Eval page's blurb-gate chart counts judge approvals
-- by judge date, so those days now show up to 29 fewer approvals in all, with the same
-- judged counts.
-- Fantasmas, One Day at a Time and With Love were approved before the gate, with uncited
-- sentences. They are rewritten from their only source, the synopsis s1, like Vida.
-- Judge columns are left as the record of what the judge said about the earlier text.

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is set at Acapulco''s hottest resort, Las Colinas [s1]. It won 17 awards and had 43 nominations [a1].'
WHERE title_id = 'acapulco-2021';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is set in 1920s Madrid [s1]. It won 5 awards [a1].'
WHERE title_id = 'cable-girls-2017';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series tells the story of one of the legends of Latin music''s most internationally known: Celia Cruz [s1]. It won 1 award and had 1 nomination [a1].'
WHERE title_id = 'celia-2015';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a law student on the brink of landing an internship [s1]. It received 6 nominations [a1].'
WHERE title_id = 'cristela-2014';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Cristela Alonzo: Lower Classy is a comedy special [s1]. The special is directed by Marcus Raboy [d0].'
WHERE title_id = 'cristela-alonzo-lower-classy-2017';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Cristela Alonzo: Upper Classy is a special where Cristela seeks joy through various experiences [s1]. The special is directed by Page Hurwitz [d0].'
WHERE title_id = 'cristela-alonzo-upper-classy-2025';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about the mishaps of an 8-year-old Mestizo-Latino American orphan boy [s1]. It was directed by Enrique Segoviano and won 1 award with 5 nominations [a1].'
WHERE title_id = 'el-chavo-del-ocho-1973';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about Tomas and Julia trying to recover and change their lives after the apocalypse doesn''t happen [s1]. It won 5 awards and had 3 nominations [a1].'
WHERE title_id = 'en-fin-2024';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'In the series, Julio Torres searches for a lost gold oyster earring and reflects on the offbeat characters he meets, in comedic, often eerie vignettes set in a dreamy, alternate version of New York City [s1].'
WHERE title_id = 'fantasmas-2024';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about three Latinx cousins navigating their differences as they work to keep their grandfather''s taco shop afloat in their rapidly gentrifying L.A. neighborhood [s1]. It received 13 nominations [a1].'
WHERE title_id = 'gentefied-2020';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about George raising his children after surviving a dysfunctional childhood [s1]. It won 1 Primetime Emmy [a1].'
WHERE title_id = 'george-lopez-2002';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is a fictional dramatization of Griselda Blanco''s journey from Medellín [s1]. It was nominated for 3 Primetime Emmys [a1].'
WHERE title_id = 'griselda-2024';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'I Would Rather Die is directed by Sebastián Sariñana [d0]. The series is about a protagonist who is bitten by a zombie and finds himself at the center of a mission to save the city [s1].'
WHERE title_id = 'i-would-rather-die-2026';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is a comedy-drama following a chaste young woman [s1]. It was nominated for 2 Primetime Emmys [a1].'
WHERE title_id = 'jane-the-virgin-2014';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'La Reina del Sur is a series about a woman who becomes a drug trafficking legend [s1]. The series won 7 awards [a1].'
WHERE title_id = 'la-reina-del-sur-2011';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a working-class father and his Gen Z daughter rebuilding their relationship [s1]. It won 2 awards and received 11 nominations [a1].'
WHERE title_id = 'lopez-vs-lopez-2022';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'Marcello Hernández: American Boy (2026) is directed by Nicholaus Goossen [d0]. The special is set in Miami and features his comedic take on his first-generation American upbringing [s1].'
WHERE title_id = 'marcello-hernandez-american-boy-2026';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about Ana María returning to Mexico to control her family''s tequila empire [s1]. It won 1 award and had 1 nomination [a1].'
WHERE title_id = 'monarca-2019';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a band of eight robbers [s1]. It won 38 awards [a1].'
WHERE title_id = 'money-heist-2017';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is set in a rough Los Angeles neighborhood [s1]. It won 1 award and had 8 nominations [a1].'
WHERE title_id = 'on-my-block-2018';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series reimagines the TV classic: a newly single Latina mother raises her teen daughter and tween son with the "help" of her old-school mom [s1].'
WHERE title_id = 'one-day-at-a-time-2017';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a proud East Los Angeles Latino family [s1]. It won 10 awards [a1].'
WHERE title_id = 'resurrection-blvd-2000';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a Mexican-American Tejano singer coming of age [s1]. It won 2 awards and had 15 nominations [a1].'
WHERE title_id = 'selena-the-series-2020';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a battle for human survival after a US military experiment creates a new zombie species [s1]. It was directed by Rigoberto Castañeda [d0].'
WHERE title_id = 'soz-soldiers-or-zombies-2021';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is a food adventure [s1]. It explores popular taco styles'' histories [s1].'
WHERE title_id = 'taco-chronicles-2019';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about the Baladro sisters [s1]. The series is set in 1960s Mexico [s1].'
WHERE title_id = 'the-dead-girls-2025';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The Eternaut is a series about survivors in Buenos Aires [s1]. It was directed by Bruno Stagnaro and won 18 awards [a1].'
WHERE title_id = 'the-eternaut-2025';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a top Mexican police unit hunting down fleeing U.S. fugitives [s1]. It won 1 award and had 4 nominations [a1].'
WHERE title_id = 'the-gringo-hunters-2025';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The Ministry of Time is a series about a secret department within the Spanish government that can travel through time [s1]. The series won 30 awards and had 28 nominations [a1].'
WHERE title_id = 'the-ministry-of-time-2015';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is about a wannabe writer from Queens [s1]. It won 3 Primetime Emmys [a1].'
WHERE title_id = 'ugly-betty-2006';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series is based on the novels by Elisabet Benavent [s1]. It won 1 award [a1].'
WHERE title_id = 'valeria-2020';

UPDATE blurbs SET approved = 1, approved_by = 'editor',
  text = 'The series follows the Diaz siblings, Lily and Jorge, on a mission to find love and purpose, as they cross paths with seemingly unrelated residents during the holidays [s1].'
WHERE title_id = 'with-love-2021';
