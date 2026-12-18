# Evaluation results: the written record

*For readers who want the story behind the numbers.* The live, always-current results are on the
site's [Evals page](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/eval); this file
records how each number got where it is, with dates. Numbers here are as of the date in each section.

## Evaluation results

*(Retrieval last refreshed 2026-12-18, against the live catalog of ~470 titles; the other
sections as of 2026-09-30, against 337. Both evals now run
from CI and record to `eval_runs`; the live history is on the site's Eval page.)*

### Retrieval

`pnpm eval:retrieval` runs the golden query set (`packages/eval/src/datasets/queries.jsonl`,
104 queries) against the deployed `api` worker, after every api deploy (hybrid mode) and
weekly (all modes). A run fails when hybrid recall@5 drops more than 0.03 against the last
passing run on the same golden set. Latest run (2026-12-18, after the #394 deploy), hybrid,
by query type, with the 2026-09-30 run on the 97-query set for comparison:

| query type | n | recall@5 | MRR | 2026-09-30 (n, recall@5) |
|---|---|---|---|---|
| known-item (exact titles, typos, aliases) | 7 | 1.000 | 1.000 | 7, 1.000 |
| person (director/actor named) | 11 | 0.773 | 0.642 | 10, 0.800 |
| plot (half-remembered descriptions) | 47 | 0.848 | 0.722 | 44, 0.822 |
| facet (genre, kind, decade asks) | 8 | 0.621 | 0.601 | 8, 0.639 |
| spanish (original titles, native plots, people) | 31 | 0.777 | 0.594 | 28, 0.861 |
| **all** | 104 | **0.812** | 0.685 | 97, 0.829 |

The two runs aren't on the same set, so the gate doesn't compare them: the 2026-12-18 run
is the baseline for the 104-query set. [#389](https://github.com/ramirez-ai-labs/latino-canon/pull/389)
added seven conversational queries (three plot, three Spanish, one person), written the way
people type ("a boy who wants to be a musician but his family bans music") rather than
as keyword lists, and six of the seven missed the top 4 on live search when they were added.
The drop in Spanish (0.861 to 0.777) is mostly those additions. The catalog also grew from
337 titles to ~470 between the runs, which gives wrong answers more room to outrank right ones.

Read the small categories with care. The query rewrite is an LLM call, so runs differ, and in
an 8- or 10-query category one query moves recall@5 by 0.1 or more: between the 2026-09-29
and 2026-09-30 runs, with nothing in ranking changed, person went 0.700 → 0.800 and facet
0.764 → 0.639. The overall number moved 0.003, well inside the 0.03 gate.

The Spanish set grew from 8 queries, mostly translations of English plot queries (0.453),
to 28 that include original Spanish titles, native Spanish plot descriptions and people
([#274](https://github.com/ramirez-ai-labs/latino-canon/pull/274)). Every original-title and
person query passes. Search now runs on the user's own words as well as the LLM rewrite's
condensed keywords, and keyword search drops English and Spanish stopwords
([#284](https://github.com/ramirez-ai-labs/latino-canon/pull/284)): the rewrite had been
dropping the words that found the answer ("telenovela parody series" lost *Jane the Virgin*),
and genre, era and kind queries rose from 0.564 to 0.764. The change was measured on a non-live
version before merge; the one trade-off is Spanish rank quality (MRR 0.732 -> 0.687). Facet
is the weakest type in this run, and the inferred-genre boost is the next fix on
the [roadmap](ROADMAP.md). Exact titles now always rank first: a query that names a
title pins it to the top ([#258](https://github.com/ramirez-ai-labs/latino-canon/pull/258)),
which took known-item MRR from 0.833 to 1.000.

How the number got here is part of the story. Hybrid recall@5 was 0.889 on the original
16-title catalog and 15 queries; the same queries against the 219-title catalog drop to
0.744, because there's now real room for a plausible-but-wrong title to outrank the true
match. Tuning RRF weights to `[2, 1]` (favor lexical) brought the 62-query set to 0.832.
Adding genre inference then silently dropped it to 0.680: the query rewrite routinely
guessed 4-5 filters and each was enforced as a hard requirement, so one wrong guess
(genre=Music for *In the Heights*, tagged Drama/Romance) excluded the answer before
ranking ran. Making inferred filters a ranking boost instead restored 0.806
([#215](https://github.com/ramirez-ai-labs/latino-canon/pull/215)) - and that regression,
found by hand, is why the eval now runs on every deploy.

### Groundedness

`pnpm eval:groundedness` has an LLM judge (70B) check each approved blurb's claims against
the sources it was written from. **Current baseline: 0.685** (205 blurbs scored,
judge v3, 2026-09-27; the first valid run scored 0.682). About 120 of the ~140 flagged blurbs fail on a single "It matters…" sentence
that no source supports. New blurbs are written without it (sourced facts only, with
OMDb's awards line as a source), and ingest now runs the same v3 judge on each one:
a blurb with every claim supported is approved automatically (`approved_by = 'judge'`),
anything less waits for an editor. The eval and the gate share one judge input format
(`packages/core/src/groundedness.ts`), so a gate verdict and an eval score measure the
same thing.

Earlier published numbers (0.486 and similar) were invalid: until
[#216](https://github.com/ramirez-ai-labs/latino-canon/pull/216) the judge was given each
source's reference (a title slug, a director's name) instead of its text, so it never saw
the synopsis it was checking against. Those runs are kept, labeled invalid, on the Eval
page. Scores are only comparable within the same judge version.

Getting any groundedness number at all first required fixing a separate bug: a
`writeBlurb` upsert reset every blurb's approval on *any* re-ingest of its title, so the
live site was showing zero editorial blurbs. Approval now only resets when the blurb's text
or sources actually change.
