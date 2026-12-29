# Roadmap

## Design philosophy: Spotify's retrieval + Netflix's curation

Two reference products, two different problems, both partially relevant here:

- **Spotify** solves "find a known or half-remembered item, instantly, out of an
  enormous catalog." Its unit is a track; its trick is aggressive lexical retrieval
  (prefix/typo tolerance, aliases) plus popularity signal.
- **Netflix** solves "decide which of a much smaller, richly-related catalog a
  specific viewer actually wants." Its search is explicitly framed as a
  personalization problem, not just keyword lookup, over titles with deep metadata
  (cast, credits, genre, availability).

Latino Canon's actual goal is a blend: **Spotify's "type anything and find it"
responsiveness** (including in Spanish, including half-remembered plot descriptions)
**over Netflix's kind of richly-related, curated catalog** (taxonomy, credits,
editorial "why it matters" context) — without either the personalization Netflix
needs (no accounts, no behavior signal) or the massive-scale ingest Spotify needs
(a curated canon, not the entire music industry).

What's already built genuinely earns both halves of that comparison:

| Capability | Spotify-like | Netflix-like |
|---|---|---|
| Hybrid BM25 + `bge-m3` multilingual semantic search, fused with RRF (`apps/api/src/search/hybrid.ts`) | ✅ fast known-item + fuzzy-meaning retrieval | |
| Alternate-title/alias layer (`title_aliases`, indexed into `titles_fts`) | ✅ finds a title by a name TMDB's own metadata never captured | |
| `inclusion_type`/theme taxonomy, `editor > seed > model` tag precedence (`packages/core/src/taxonomy.ts`) | | ✅ curation beats raw signal; guards against AI over-claiming identity |
| Editorial "why it matters" blurbs, grounded with cited sources shown in the UI | | ✅ |
| Curated + smart (filter-driven) collections (`apps/api/src/routes/collections.ts`) | | ✅ |
| Confidence-based human review queue (`ingest_jobs.status = 'needs_review'`, `GET /jobs`) | | ✅ |
| Curation agent (`POST /agents/curate`, `apps/api/src/agents/`) — transparent, step-by-step reasoning trail over the same hybrid search | ✅ multi-signal query (theme/decade/director gender/tone) | ✅ shows its work instead of hiding the algorithm |

What's missing before it *feels* like that blend to an actual user, honestly assessed
against that same framework, is the rest of this document.

---

## Presentation Readiness (Latino AI Summit 2026)

**Context:** Comprehensive codebase audit (2026-09-18) identified portfolio-polish items + robustness gaps. Summit talk scheduled; project live in production. Three-week plan to presentation-grade maturity.

### Week 1: Portfolio Polish (3.5 hours) — START HERE

These unlock presentation credibility and OSS legitimacy. **All done** — the
checkboxes below just hadn't been updated when the work landed:

- [x] **Add LICENSE file** — **Done.** MIT, repo root.

- [x] **Archive tactical phase documentation** — **Done.**
  `docs/archive/phases/` holds all 8 tactical docs; permanent docs (README,
  ROADMAP, CRITERIA, INGEST, infra/README) stayed at their normal paths.

- [x] **Add .dev.vars.example files** — **Done.** All three apps
  (`api`/`web`/`ingest`) have one.

- [x] **Add .dependabot.yml** — **Done.** `.github/dependabot.yml` exists;
  the string of `deps(deps)`/`ci(deps)`/`devdeps(deps-dev)` PRs (#121–#130)
  are it working.

- [x] **Create docs/operations/monitoring.md** — **Done.** Built around three real
  incidents rather than written generically: the blurb-approval silent-reset bug
  (#138), the stuck-jobs-behind-a-non-functional-retry pattern (#143/#144), and the
  Sept 2026 neuron budget burn (11.18k/10k, already in README). Covers AI Gateway
  access, neuron budget tracking, an incident response runbook, and informal
  performance targets. Explicitly documents what's *not* there yet (no Analytics
  Engine, no real alerting, no uptime monitoring) rather than implying more
  observability exists than actually does.

### Week 2: Robustness (9 hours) — Recommended

Hardens untested critical paths (8 bugs caught in recent phases, all in untested areas):

- [x] **Add tests for workflow.ts, persist.ts, hybrid.ts** — **Done**
  ([PR #152](https://github.com/ramirez-ai-labs/latino-canon/pull/152)).
  `workflow-rules.ts` extracts the three decision points out of `workflow.ts`'s
  `run()` (`jobIdFor`, `isYearMismatch`, `needsHumanReview`) into pure,
  binding-free functions with direct regression tests for the two real incidents
  that motivated this item (the Firefly `tmdbId` mismatch, the seed-tag
  review-gate bug). `persist.ts` and `maintenance.ts` got real D1-backed test
  infra (`apps/ingest/vitest.d1.config.ts`, mirroring `apps/api`'s existing
  pattern), covering `persistTitle`'s upsert/credit-replace/FTS-rebuild
  behavior, `writeTags`'s editor > seed > model precedence, and `writeBlurb`'s
  approval-preserving logic (#138's exact regression case). `hybrid.ts` got
  RRF fusion/candidate-pool/mode-bypass tests — which surfaced a real,
  unrelated bug along the way: `vi.mock()` for local modules silently no-ops
  under `@cloudflare/vitest-pool-workers` (it only mocks outbound requests),
  so those tests had to move to a second, plain-Node vitest config
  (`apps/api/vitest.unit.config.ts`) to actually run.

- [x] **Implement maintenance.ts retry logic** — **Done**
  ([PR #152](https://github.com/ramirez-ai-labs/latino-canon/pull/152)).
  `retryErroredJobs()` replays the exact `IngestParams` stored on the job row
  at creation time (new `ingest_jobs.params` column, migration `0018`) — never
  reconstructs them from `title_ref` alone, since guessing those from scratch
  is exactly what corrupted Firefly earlier this session. Jobs from before the
  migration have no stored params and are deliberately left alone rather than
  guessed at. `refreshPopularity()` pages through titles stale by 30+ days,
  re-fetching TMDB popularity, with one bad lookup unable to abort the rest of
  the batch. See
  [monitoring.md](operations/monitoring.md#2-stuck-ingest-jobs-behind-a-retry-mechanism-that-doesnt-retry).

- [x] **Complete groundedness evaluation** — **Done.** `run-groundedness.ts`
  auto-enumerates via `GET /titles?hasBlurb=1`. A real run against the whole
  canon (216 titles, 0 failures) is published in README's evaluation section:
  mean score 0.486 — only reachable after fixing the blurb-approval-reset bug
  (#138) that had every blurb sitting unapproved; see
  [monitoring.md](operations/monitoring.md#1-blurb-approval-silently-reset-on-every-re-ingest).
  **Correction (2026-09-24):** that 0.486, and every groundedness run before
  [#216](https://github.com/ramirez-ai-labs/latino-canon/pull/216), measured nothing: the
  judge was given each source's `ref` (a title slug, a director's name), never the synopsis
  text. The first valid baseline is **0.682** (judge v3, see Week 4 below).

- [x] **Add ESLint configuration** — **Done** ([PR #169](https://github.com/ramirez-ai-labs/latino-canon/pull/169)).
  ESLint v9 flat config (`eslint.config.js`) wired across all workspaces with
  environment-specific rule strictness: React/Next.js (relaxed), Workers (moderate),
  core packages (strict). Linting integrated into CI (`validate-pr.yml`); all workspace
  `lint` scripts active and enforced.

### Week 3: Evaluation & Tuning (13 hours) — Optional but Recommended

Optimizes retrieval quality and tunes thresholds responsibly:

- [x] **Expand golden query set** — **Done**, see item #6 below (62 queries).

- [x] **Tune RRF weights + thresholds** — **Done**, see item #6 below
  (`[1,1]` → `[2,1]`, `MIN_SEMANTIC_SCORE` tested and deliberately left at 0.35).

- [x] **Generate OpenAPI spec** — **Done** ([PR #170](https://github.com/ramirez-ai-labs/latino-canon/pull/170)).
  OpenAPI 3.0 specification (`apps/api/src/openapi/spec.ts`) covers all endpoints
  with request/response schemas and error codes. Served at `GET /openapi.json`
  (zero runtime overhead — static JSON). Fully documented in [docs/API.md](../API.md)
  with Swagger UI and ReDoc integration instructions; spec verified against live
  catalog (219 titles).

### Week 4: Eval integrity & search quality (v1.2.0 → the talk) ✅ CORE WORK COMPLETE

**Context (2026-09-23/24):** a review of the ingest → embed → retrieve → rank pipeline
found that two production search regressions and an invalid groundedness metric had all
gone unnoticed, because no eval ran automatically and the judge never saw its evidence.
Order below: fix the measurements first, then what they measure.

**Deployed (v1.2.0):**
- [x] **Search index integrity** — [#213](https://github.com/ramirez-ai-labs/latino-canon/pull/213).
  An earlier Vectorize rebuild had wiped `kind`/`decade` metadata (every filtered semantic
  query returned 0); contentless FTS kept stale text searchable; the `tags` column was
  always empty. One embedding contract in `packages/core`.
- [x] **Filter-only queries + one-at-a-time relaxation** —
  [#214](https://github.com/ramirez-ai-labs/latino-canon/pull/214). "animation films" lists
  all 8 animated titles.
- [x] **Inferred filters re-rank instead of excluding** —
  [#215](https://github.com/ramirez-ai-labs/latino-canon/pull/215). Hybrid recall@5 on the
  original 62 queries 0.680 → 0.806 (baseline before genre inference: 0.832).
- [x] **1. Blurb integrity** — [#216](https://github.com/ramirez-ai-labs/latino-canon/pull/216).
  The groundedness judge now scores against real source text; citations render as
  footnotes; pre-fix runs are labeled invalid (kept) on the Eval page.
- [x] **1b. Judge accuracy (v3)** — [#217](https://github.com/ramirez-ai-labs/latino-canon/pull/217).
  70B judge, claim-focused prompt. **The judge is frozen from here** so blurb changes can
  be measured before/after.
- [x] **3. Retrieval eval as a deploy check** — [#219](https://github.com/ramirez-ai-labs/latino-canon/pull/219).
  Runs after every api deploy (hybrid) and weekly (all modes); golden set grown to 77 with
  per-category scores. Baseline 0.763; Spanish 0.453 vs plot 0.799.
- [x] **Release v1.2.0.**

**Completed (Sept 24, 2026):**
- [x] **2. Re-baseline v3 (run 1 complete)** — Baseline established: **0.682** (211/212 blurbs).
  Genre backfill 52% → 100%, content-advisory backfill 55% → 100%. Vectorize rebuilt with
  all 223 titles re-embedded. Run 2 (consistency check) TBD later UTC day.
- [x] **4. Exact-title match always wins.** A query that is a title's whole name - display
  title, original title or alias, ignoring case, accents and punctuation, optionally with
  a trailing year - ranks that title first in hybrid search and skips the LLM rewrite
  (`apps/api/src/search/exact-title.ts`). Simulated on the golden set: 7 of 77 queries
  pin a title (6 known-item, *Como agua para chocolate*), all 7 the expected answer; no
  plot/person/facet query pins. No neurons - it saves a rewrite call. Measured after
  deploy (2026-09-26): known-item MRR 0.833 → 1.000, overall MRR 0.703 → 0.718. *Keyword-only fallback is done:* a failed query embedding (e.g. neurons
  exhausted) now returns keyword results flagged `degraded` - never cached, and the
  retrieval eval refuses to score them - instead of a 500.
- [ ] **6. Better blurbs.** ~120 of ~140 blurbs the v3 judge flags fail on one "It
  matters…" sentence no source supports. *New blurbs done:* the prompt now asks for
  sourced facts only, OMDb's awards line is a source (`a1`), and credit sources name the
  work so the model stops calling a film by a character's name. The approval path is
  decided: ingest runs the v3 judge on each new blurb and auto-approves it at 1.0
  (`approved_by = 'judge'`, score in `blurbs.groundedness`); the rest wait for an editor.
  First gated batch (2026-09-26): the judge passed 12 of 15, but a UI spot check found 7
  of those naming their sources in the prose ("according to s1") or citing nothing, so
  approval now also requires clean inline citations (`blurbTextProblems`, #262, #263).
  *Regeneration tooling done:* `POST /regenerate-blurbs` (ingest) rewrites old blurbs and
  replaces one only when the rewrite passes the gate - a visible blurb is never swapped
  for a worse one; held titles wait 7 days. *Running daily (2026-09-30):* the gate
  passed 14 of 14 on 2026-09-29 under the citation checks. Sized from production D1 with the
  worker's own `pickCandidates`: 259 to rewrite - 78 with no approved note, 116 with the
  unsupported sentence, 65 with citation problems. `regenerate-blurbs.yml` rewrites 20 a day
  at 10:00 UTC (~2k neurons), about 13 days. The first ~4 days add notes to titles that have
  none, which the groundedness eval doesn't score (it judges approved notes), so the score
  moves from about day 5. **Still open:** a full groundedness run on a day with no queue
  work and no regeneration due, once the backlog is done.
- [ ] **5. Rewrite rework.** *Cache-first is done:* the cache is checked before the LLM
  call, keyed on the normalized raw query, and uncached queries are rate-limited per
  client (30/min, Rate Limiting binding). *Original words done (2026-09-27, #284):* retrieval
  runs on the user's own words; the rewrite's cleaned text is used for filters, for
  filter-only detection, and as a second keyword list (RRF `[1,1,1]`); keyword search
  drops EN/ES stopwords. Measured on a non-live preview version, 97 queries: recall@5
  0.825 -> 0.845, recall@10 0.860 -> 0.905, MRR 0.749 -> 0.768; genre/era/kind 0.564 ->
  0.764. Trade-offs: Spanish MRR 0.732 -> 0.686, one person query #5 -> #6. Still open:
  the inferred-filter boost over-rewards a wrong genre guess (genre=Music for "musical"
  keeps In the Heights at #5-6); lower the `tags` column's BM25 weight.
- [ ] **5b. Bilingual search.** Spanish recall@5 0.453 vs 0.845 for English plot queries
  (2026-09-26), measured on only 8 Spanish queries. *Golden set grown first (2026-09-27):* 28
  Spanish queries, each tagged in its note by what it tests - `[original-title]` (exact, partial,
  unaccented), `[plot]` (native Spanish, not translations), `[person]` - so the fix can be
  measured per failure mode. **Baseline (2026-09-27, 97 queries, 279 titles):** Spanish recall@5
  0.835. Every `[original-title]` and `[person]` query passes; the misses are translations whose
  English originals also miss (q72/q23, q74/q26, q76/q57) and one native plot (q87), with Spanish
  words keyword-matching the wrong title ("casa mágica" → *Casa Grande*). So the next lever is the
  lexical side - accent-aware Spanish stemming or stopwords in FTS, or the RRF weight on
  Spanish-language queries - measured against this set. Facet (0.627) is now the weakest type. The catalog expansion made it more visible: about 120 Latin American films are
  live under TMDB's English titles, and a search for the exact Spanish title ranks the film
  #2 or #3 (checked 2026-09-25: "Viaje" → #2 behind *The Wind Journeys*, "El silencio de
  Neto" → #3, "y tu mama tambien" → #3, down from #2). The exact-title rule (#258) now pins
  a title whose whole name is the query; the gap remains for partial and translated titles.

  *Diagnosis (2026-09-25, code review against a standard search pipeline):* query
  understanding → hybrid retrieval (BM25 + dense) → fusion (RRF) → rerank → business
  rules → LLM layer. Retrieval, fusion and the LLM layer are in place: bge-m3 is a
  multilingual bi-encoder, RRF is tuned, and the LLM stays out of plain search (the
  curation agent and ingest-time blurbs use it). Two stages are missing, rerank and an
  exact-title rule (#4), and five things work against Spanish:
  1. `toFtsMatch` ORs every token, stopwords included: "El silencio de Neto" becomes
     `el* OR silencio* OR de* OR neto*`, and `de*` also matches "del" and "Desperado". On a
     catalog this small, BM25's IDF can't down-weight them (`apps/api/src/search/lexical.ts`).
  2. Spanish titles get half weight: after ingest the English TMDB title fills `title`
     (4.0) and the Spanish name sits in `original_title` (2.0).
  3. Synopses and blurbs are English only, so a Spanish plot query gets nothing from BM25
     and relies on bge-m3 alone.
  4. The rewrite's `cleanedQuery` replaces the user's words for both retrievers (#5).
  5. FTS5's `unicode61` tokenizer has no Spanish stemming; prefix matching covers part of it.

  *Fixes, cheapest first; each PR reports English and Spanish recall from the retrieval eval:*
  1. **Exact-title rule** (#4, no neurons). *Done.*
  2. **Bilingual lexical fixes** (no neurons): an English + Spanish stopword list in
     `toFtsMatch`, `original_title` weighted equal to `title`, and a boost for a
     whole-phrase match.
  3. **Search on the user's own words**; the rewrite only extracts filters (#5).
  4. **Spanish synopses in the index.** TMDB serves them with `language=es`: no LLM, only a
     TMDB fetch and a bge-m3 re-embed (bge-m3 is about 56 neurons a day now).
  5. **A cross-encoder reranker, only if the eval calls for it.** It reorders candidates,
     it can't find missed ones, so compare recall@40 with recall@5 after steps 1–4. High
     @40 with low @5 means the right film is retrieved but ranked low: add a reranker.
     Both low means retrieval misses it, and a reranker can't help. It must be
     multilingual (`@cf/baai/bge-reranker-base` is English-focused and could hurt Spanish),
     and it costs neurons on every uncached search.
- [ ] **7. Embedding drift detection.** Store a hash of each title's embedding text; the
  nightly cron re-embeds titles whose hash changed.
- [ ] **8. Classifier eval.** Precision/recall per `inclusion_type` against seed labels.
  Seed tags overwrite the model's own output, so this re-classifies seed titles - on a
  sample.

**Workers AI budget** (10k neurons/day, resets 00:00 UTC; measured 2026-09-24 via the
`aiInferenceAdaptiveGroups` analytics dataset). Live search ~0.5–0.7k/day; the daily
ingest queue ~3.2k (15 titles × ~200, 70B, re-measured 2026-09-25, + ~13 each for the blurb judge); groundedness judge ~2.8k/run; retrieval eval ~0.15k (hybrid) /
~0.4k (all modes). Rules: besides the daily queue, at most one 70B job (judge, blurb
regeneration) per day, capped at ~2k; a full judge run waits for a day with no queue run;
sample before full runs; no ad-hoc production eval runs; weekly,
not nightly, schedules.

### Week 5: Latin American cinema expansion (in progress)

**Context (2026-09-24):** Phase 1 added 15 titles from Brazil, Mexico, Argentina, Chile
and Colombia, sourced from `docs/LATIN_AMERICAN_CINEMA_95_TITLES.csv`. A post-merge check
against the live API found only 8 of the 15 ingested correctly: 2 resolved to the wrong
film and 5 never ingested. The CSV itself is a generated list and had wrong director
credits and some non-Latino titles. Order below: stop wrong-film ingests, repair Phase 1,
then expand.

**Done:**
- [x] **Phase 1 seed entries** — [#226](https://github.com/ramirez-ai-labs/latino-canon/pull/226)
  (Brazil), [#227](https://github.com/ramirez-ai-labs/latino-canon/pull/227) (Mexico),
  [#229](https://github.com/ramirez-ai-labs/latino-canon/pull/229)/[#232](https://github.com/ramirez-ai-labs/latino-canon/pull/232)
  (Chile), [#231](https://github.com/ramirez-ai-labs/latino-canon/pull/231) (Argentina + Colombia).
- [x] **The Wolf House director corrected** (Cristóbal León & Joaquín Cociña, not the
  name the CSV gave) — [#233](https://github.com/ramirez-ai-labs/latino-canon/pull/233).
- [x] **Duplicate *The Maid* (2009) seed entry removed** — [#234](https://github.com/ramirez-ai-labs/latino-canon/pull/234).
  `/seed-load` skips existing slug ids, so no duplicate row reached production.

**Phase 1 live status** (checked 2026-09-24 against `/search` and `/titles/:id`):

| Status | Titles |
|---|---|
| Correct (8) | Limite, Pixote, The Exterminating Angel, Zama, The Wolf House, The Strategy of the Snail, Birds of Passage, Monos |
| Wrong film (2) | *Los olvidados* → `los-olvidados-2014` (a 2014 film, not Buñuel's 1950); *Manuel Rodríguez* → `manuel-rodriguez-1910` (a 1910 silent film) |
| Not ingested (5) | Terra em Transe, Canoa, Rojo amanecer, The Battle of Chile, La vendedora de rosas |

*Update (2026-09-25):* 12 of the 14 remaining Phase 1 titles are live, under TMDB's English
titles where they differ (`the-young-and-the-damned-1950`, `entranced-earth-1967`,
`canoa-a-shameful-memory-1975`, `red-dawn-1990`). *The Battle of Chile* and *La vendedora
de rosas* are in the ingest queue. *Manuel Rodríguez* was removed (#244).

**Second finding (2026-09-25): the Phase 1 PRs overwrote each other's seed entries.**
Each PR appended to the end of `canon.seed.json` from the same base, and each merge
replaced the previous PR's entries instead of keeping them: #227 dropped #226's Brazil
titles (*Limite*, *Terra em Transe*, *Pixote*), and #229 dropped #227's Mexico titles
(*Los olvidados*, *The Exterminating Angel*, *Canoa*, *Rojo amanecer*). *Limite*, *Pixote*,
*The Exterminating Angel* and the wrong *Los olvidados* are live but no longer in the seed
file; *Terra em Transe*, *Canoa* and *Rojo amanecer* never ingested and their entries are
gone. CI now rejects a PR that drops a seed entry unless it's listed in the file's
`removed` ledger with a reason - replaying #227 and #229 through it flags all seven.

**Root cause (wrong/missing ingests):** a seed entry without a `tmdbId` resolves through TMDB title search, which
requires an exact title match (`resolveTmdbId`, `apps/ingest/src/sources/tmdb.ts`).
TMDB returns English titles ("Entranced Earth", "The Rose Seller"), so Spanish and
Portuguese seed titles find no exact match and fail. When a *different* film shares the
exact title, it is accepted whatever its year: the ±2-year guard (`isYearMismatch`,
`apps/ingest/src/workflow-rules.ts`) only covers pinned ids.

**Next (in order):**
- [x] **1. Year guard on search matches.** Every TMDB match, pinned or searched, must be
  within 2 years of the seed year. Checked against the live catalog first: no correctly
  matched title is further than that, so the bar rejects only wrong films. CI now also
  validates seed PRs (`seed-validate.ts`): new entries must pin `tmdbId`, and duplicates
  or unknown inclusion types fail.
- [x] **1b. Seed removal guard.** A title can't leave `canon.seed.json` without a
  `removed` ledger entry and reason (`seed-validate.ts`).
- [x] **2a. Seven dropped entries restored** with pinned, TMDB-verified ids and tags
  re-checked against CRITERIA.md: `breakthrough` kept only where citable (*Los olvidados*:
  UNESCO Memory of the World, 2003; *Limite*: #1 in Abraccine's 2015 Top 100), and
  `about_community` dropped from *Limite* and *The Exterminating Angel*. The three already
  live are skipped at ingest; their live tags still carry the old `breakthrough` (#5).
- [x] **2. Phase 1 data repair (rest)** — [#242](https://github.com/ramirez-ai-labs/latino-canon/pull/242)
  (seven entries restored), [#244](https://github.com/ramirez-ai-labs/latino-canon/pull/244)
  (pins, *Manuel Rodríguez* removed). Original scope: restore the seven dropped entries (above) and pin verified
  `tmdbId`s for Los olvidados (1950), Terra em Transe, Canoa, Rojo amanecer, The Battle of
  Chile and La vendedora de rosas - plus Limite, Pixote and The Exterminating Angel, which
  are live but need their seed entries back.
  Remove *Manuel Rodríguez* (1977): the film's existence isn't confirmed (CRITERIA rule #6).
- [x] **3. Production cleanup** — [#245](https://github.com/ramirez-ai-labs/latino-canon/pull/245)
  (migration 0023, folded into #4c). Deleted `los-olvidados-2014` and `manuel-rodriguez-1910`;
  the pinned titles re-ingest through the daily queue (#4e).
- [x] **4. Catalog-wide year audit.** Fixed by #244 (pins) and #245 (deletions). *Report done (2026-09-25):* comparing the seed
  file with live D1 (by pinned id, else normalized title) found 7 wrong films live. Five
  have **wrong pinned `tmdbId`s** in the seed file, ingested on 2026-09-17 (#103), three
  days before pinned ids were year-checked (#152): *7 Boxes* (2012) →
  `no-hands-on-the-clock-1941`, *Paulina* (2015) →
  `national-geographic-meister-der-naturfotographie-2009`, *Casa Grande* (2014) →
  `walk-the-dark-street-1956`, *The Year My Parents Went on Vacation* (2006) →
  `cirque-du-soleil-la-magie-continue-1987`, *The Line* (2019) →
  `the-cornstarch-gizmo-2008`. Two came from search: *A Queda* (1978) → `a-queda-2025`,
  and *Manuel Rodríguez* (see #3). 20 seed entries match no live title by id or name (e.g.
  *Sin Nombre*, *Heli*, *The Heiresses*). Fix: correct the five pins, then fold these
  into #3's cleanup.
- [x] **4b. Name check at ingest.** A pinned-id audit by title (not just year) found
  **28 of 90 pinned `tmdbId`s point at unrelated works** - 11 live as wrong films
  (*Monarca* → a swamp reality show, *The Club* → a kids' series), 17 never ingested
  (*Heli* → a 1968 cartoon, *Sin Nombre* → *A.P.E.X.*). `isTitleMismatch` now rejects a
  TMDB match whose title and original title don't resemble the seed title or an alias;
  calibrated on the live catalog it catches all 28 and passes every correct title.
- [x] **4d. Wrong pins corrected in the seed file.** 28 pins re-pointed at the right
  films and 4 missing pins added (*A Queda*, *Martín (Hache)*, *The Battle of Chile* Part I,
  *La vendedora de rosas*), each checked against TMDB credits for the director.
  *Manuel Rodríguez* (1977) moved to `removed`. Re-ingest the 31 not yet live a few per
  day with `pnpm --filter @latino-canon/ingest ingest:refs "<ref>" ...`.
- [x] **4c. Delete the 14 wrong films** — [#245](https://github.com/ramirez-ai-labs/latino-canon/pull/245),
  migration 0023. The 11 from bad pins, plus `los-olvidados-2014`,
  `manuel-rodriguez-1910`, `a-queda-2025`), their vectors, and clear the search cache.
- [x] **4e. Daily ingest queue.** Merging a seed PR no longer ingests; the ingest worker's
  cron takes the next 5 pinned, not-live seed entries per day (`ingest-queue.ts`,
  `GET /queue`). Two content PRs merged on one UTC day (#240, #242) had doubled that
  day's 70B spend. Dry run against production: 35 eligible (the 31 re-pinned films plus
  four more), ~7 days to drain. Migration 0024 backfills three live titles loaded without
  a `tmdb_id`. *Colada* (2026) is live as a different TMDB film under the same slug; the
  queue will surface it as held - needs a force re-ingest with the right pin.
- [ ] **5. Phase 1 tag audit.** All 15 were tagged `breakthrough` without a citation;
  CRITERIA.md requires a documented, citable first. *Partly done:* #242 re-checked the
  seven restored entries (2a). Still open: *Limite*, *Pixote* and *The Exterminating
  Angel* are live with their old tags, since ingest skips existing titles. Fix them with a
  D1 tag migration (no neurons), not a force re-ingest; then audit the other Phase 1
  titles' `breakthrough` citations.
- [x] **5b. *Colada* (2026).** The live title (TMDB 1655192) is the right film; the seed's
  pin (1668285) was the wrong one. Re-pinned to 1655192, so the queue stops holding it.
- [x] **5c. *The Bronze Screen* (2002).** Its 71-byte id failed Vectorize's 64-byte limit at
  embed. `slugId` now caps ids at 64 bytes at a word boundary (no existing id changes);
  migration 0025 removes the broken row and failed job so the queue re-ingests it as
  `the-bronze-screen-100-years-of-the-latino-image-in-american-2002`.
- [x] **6. Phase 2** — [#247](https://github.com/ramirez-ai-labs/latino-canon/pull/247),
  [#250](https://github.com/ramirez-ai-labs/latino-canon/pull/250)–[#253](https://github.com/ramirez-ai-labs/latino-canon/pull/253),
  with every CSV row resolved in [#254](https://github.com/ramirez-ai-labs/latino-canon/pull/254)
  (102 in canon, 8 not on TMDB, 7 out of scope, 1 excluded, 1 removed).
  Original scope: the remaining CSV titles, each run through CRITERIA.md
  individually (rule #8: a generated list is a research source, not an import queue):
  director heritage confirmed from a source, only earned tags, a citable `breakthrough`,
  and a pinned `tmdbId`. Rows with an unconfirmable ("Unknown") director are dropped.
  Known CSV errors to correct on the way: *Embrace of the Serpent* is Ciro Guerra's (not
  Cary Joji Fukunaga's); *The Comedians* (Peter Glenville) and *Walker* (Alex Cox) have
  British directors; *Lumumba: Death of a Prophet* is about the Congo.

**Ingest backlog (2026-09-25, compared by `tmdbId` against the live catalog):** 265
titles live; **72 pinned seed entries not yet live**, 43 from the cinema list and 29
re-pinned or other entries (including *Colada*). The daily queue takes 15 a day (raised from 5 on 2026-09-26), about 5
days. Two manual runs on 2026-09-25 ingested 24 titles
(`gh workflow run ingest-new-titles.yml -f base_ref=<commit before a batch>`); titles
already live are skipped before any AI call, so only new ones cost neurons. Measured cost:
about 200 neurons per title (dashboard headline, 3.38k → 4.6k for 6 titles).

**Decided (2026-09-25): Haiti is out of scope** - recorded in CRITERIA.md's "Scope of
'Latino'". The CSV's 7 Haiti titles are marked `OUT_OF_SCOPE` and dropped from Phase 2.

---

### Week 6: hardening, v1.3.0, agent access, v1.4.0 (2026-09-26 → 27)

- [x] **Blurb gate at ingest** (#261–#263): sourced-facts prompt, OMDb awards source,
  v3 judge auto-approval, citation-style checks. See item 6.
- [x] **SDLC hardening** (#264): weekly dependency audit (`security-audit.yml`, postcss
  advisories cleared), ingest deploy waits for the api's migrations, lint warning caps.
- [x] **Release v1.3.0** (#265): search guards, match guards, the ingest queue, exact-title,
  the blurb gate.
- [x] **`GET /titles/:id/similar`** (#266): Vectorize query-by-id, zero neurons, cached;
  "More like this" on title pages. The last stub in the public API.
- [x] **Remote MCP server** (#267, #269): `apps/mcp`, four read-only tools for any MCP
  client, stateless and authless, structured output, DNS-rebinding host check, live
  smoke test on deploy. See `docs/MCP.md`.
- [x] **DevEx plan** (#268): Cloudflare's managed MCP servers for debugging, under
  "Long-term: developer experience".
- [x] **Release v1.4.0**: the remote MCP server and `/similar`.
- [x] **Eval page redesign** (#271, #272), **Spanish golden set 8 → 28** (#274), **blurb
  regeneration tooling** (#275), **Cartelera identity**: directions (#273) and step 1, tokens,
  type and a dark-mode toggle (#276).
- [x] **Release v1.5.0**, and **v1.5.1** for the About colophon (#278), which merged just after the v1.5.0 tag.
- [x] **Daily blurb-gate record** (#280), **web smoke test** (#281), **plain-language Evals** (#282, #283),
  **search on the user's own words** (#284), **MCP 405 fix** (#285), **README skills section** (#286).
- [x] **Release v1.6.0.**
- [x] **MCP tool-selection eval**: 30 requests scored on the tool and arguments a model picks
  from the live server's own instructions and tool list; manual workflow, results on the Eval
  page. *First run (2026-09-29, Llama 3.3 70B):* 30/30 on tool and arguments, 1,408 neurons.
  A perfect score means the set can't tell a good tool description from a worse one yet.
  *Harder (2026-09-30):* 11 hard cases (41 in all, ~1.9k neurons on the 70B): setting vs
  release decade, "Mexican-American" vs `country: MX`, a multi-step ask whose id can't be
  guessed, Spanish follow-ups for every tool, a genre lookup vs `curate`, off-topic questions
  naming a canon title. A `model` input scores Llama 4 Scout or Mistral Small 3.1 on the same
  set (the 8B Llama isn't marked for function calling in the Workers AI catalog).
  *First run on the 41 (2026-09-30, 70B, #315):* pass 95%, hard 82% (9 of 11), 1,934 neurons.
  Every filter trap, the multi-step ask and the Spanish follow-ups passed; both misses searched
  for an off-topic question that named a canon title or director (a translation, a
  pronunciation). The server's instructions now say that naming one doesn't make such a
  question about the canon. Agentic curation v2's design, gated by this eval and a new
  deterministic curation eval: [AGENTIC_CURATION_V2.md](design/AGENTIC_CURATION_V2.md). **Next:** measure that fix on the live server (the `none` and
  named-title search cases, ~0.5k), then Scout on another day - with the 70B run, the baseline
  agentic curation v2 is measured against.

- [x] **Search filters built from the catalog** (2026-09-29). The country and decade
  dropdowns were hard-coded before the Latin American expansion: 35 canon titles from
  Bolivia, Costa Rica, Ecuador, Honduras, Nicaragua, Panama and Paraguay couldn't be
  filtered, nothing before 1980 could (*Limite*, *Los olvidados*, *Araya*, *Lucía*), and
  countries weren't in A-Z order. `GET /titles/facets` returns the countries and decades
  the canon holds; the site names countries with `Intl.DisplayNames`, sorts them A-Z, and
  lists decades oldest first. The web smoke test checks that Bolivia and the 1930s appear.
  Follow-up: the country filter offers only the canon's scope (`CANON_COUNTRIES`: the US,
  Spain and Latin America). TMDB lists every co-producer, so the first version showed 42
  countries, France, Qatar and Hong Kong among them; titles aren't hidden by this, only the
  dropdown's options, and the api still returns every country.

- [x] **Security upgrade** ([#310](https://github.com/ramirez-ai-labs/latino-canon/pull/310),
  2026-09-30): vitest 2 → 4, vite 7, `@cloudflare/vitest-pool-workers` 0.22 and workers-types 5,
  moved together (Dependabot's single-package PR #304 couldn't), plus brace-expansion
  overrides for four advisories published mid-PR. All 49 open Dependabot alerts (7 critical)
  closed. Vitest 4 fails a run on an unhandled rejection, which surfaced a test fake whose
  async wrapper left a rejection briefly unhandled.

- [x] **Daily blurb regeneration** (#312) and the **cron heartbeat** (#313, ROADMAP #17).
- [x] **Release v1.7.0.**

**Next (2026-09-30):** old blurbs are being rewritten daily (#312, ~20/day under the 70B
budget rule); then the classifier eval; harder MCP tool-selection cases; then 5 and 5b,
facet queries first. A decision on `/feedback` is still open.

### October to December: a bigger canon you can check (v1.8.0)

- [x] **Harder MCP tool-selection cases** (#315) and the **curation eval** (#319, v1 baseline
  precision@5 0.52). **Agentic curation v2** is built behind `CURATE_AGENT` (#318, #320) and
  ships only when it clears that gate.
- [x] **Title pages you can check:** every cited source links to where it came from (#328),
  production countries are explained (#329), where to watch (#334), short-film labels (#338).
  Browse sort and a release-year filter (#342).
- [x] **Catalog 337 → 493**, from festival lineups and the tracking list. #326 restored eleven
  of the 13 titles removed in September, nine with the same TMDB IDs (runbook incident 9).
- [x] **Every approved blurb passes the gate's checks** (#345, #346, #369, #371, #372). 33 of
  37 series and specials had been called "the film". The prompt now names the kind, and the
  gate holds the next one (runbook incident 10).
- [x] **Talk readiness:** README Try it section, a Suggest a title issue template (#373).
- [x] **Release v1.8.0.**

**Next (2026-12-17):** a full v3 groundedness run to replace the 0.685 baseline from
2026-09-27 (~2.8k neurons, on a day with no ingest queue run). Facet queries are the
weakest type (recall@5 0.496 on 2026-12-17), so item 5 comes next, then 5b. Then run the
curation eval against v2.

### December: a streaming site you can check (v1.9.0)

- [x] **Streaming-style site:** dark default and poster-first cards (#377), TMDB backdrops in R2
  (#378, #379), a featured-title billboard, numbered Core Canon row and landscape rows
  (#380-#383), and the Papel Picado identity (#392).
- [x] **How AI works:** every AI job in plain language, a live search, a live fact-check (#385,
  #388), and the talk's story: three real incidents and the 10-minute audit (#399).
- [x] **Search:** 7 conversational golden queries, 104 in all (#389); unsupported inferred
  filters at half weight (#396). Recall@5 0.81.
- [x] **Groundedness:** first full v3 run on the rewritten catalog, 0.988 on 491 blurbs.
- [x] **Reliability:** the D1 row-read outage (incident 11) fixed with indexes and per-isolate
  caches (#394, #398). Home rows lead with editors' picks and rotate daily (#398).
- [x] **Release v1.9.0.**
- [x] **Search, after v1.9.0:** keyword weight halved when no title matches more than half the
  query (#405), and TMDB keywords indexed and embedded (#404). Recall@5 0.820 to 0.867, facet
  0.559 to 0.734; "telenovela parody series" finds Jane the Virgin again.

**Next (2026-12-19):** "Mexican family stories from the 90s" lost My Family and Selena after
the keyword backfill ("family" matches many titles' keywords). A card byline that names who
earned `led_by` (Immediate 3). Facet queries are still the weakest type, now at 0.734.

## Immediate (do first — small, high-visibility)

1. ~~**Fix the two empty homepage collections.**~~ **Done.** Core Canon populated
   with a curated 10-title "start here" shortlist; Border Stories tagged with a real
   `borderlands` theme (*El Norte*, *Under the Same Moon* — the only two titles in
   the catalog actually about crossing) instead of the looser `immigration` proxy
   first tried. A follow-up pass checking every title's tags against what's actually
   known about each work also found and fixed two representation gaps the classifier
   missed: `queer_latino` wasn't tagged on *Vida* or *One Day at a Time* despite both
   centering a queer Latina character's arc, and *One Day at a Time* / *Gentefied*'s
   showrunner-creators weren't tagged `led_by` (only `created_by`), despite the
   taxonomy's own definition of `led_by` covering showrunners, not just directors.
2. ~~**Verify `pnpm eval:groundedness`'s rewritten judge actually works.**~~ **Done.**
   Not only works — running it surfaced the blurb-approval-reset bug (#138) and,
   once fixed, produced a real full-catalog score (mean 0.486, n=216, 0 failures),
   now published in README.
   **Correction (2026-09-24):** the judge did run, but it never saw the source text, so
   0.486 wasn't a real score - see Week 4 item 1.

3. **A card byline that names the person who earned `led_by`.** Cards name a title by its
   first-ordered director, else its first-ordered creator, in TMDB's order. For a series
   with a non-Latino co-creator listed first, the card reads that person's name beside
   "Latino-directed": *One Day at a Time* showed "Mike Royce". Migration 0040 reorders that
   title's creators by hand, and a re-ingest would undo it. The fix: an editor-set lead
   (or a per-credit flag) that `hydrateCards` and the title page prefer.

~~D1 migrations were entirely manual.~~ **Done.** Every migration in this project had
to be applied to production by hand via `wrangler d1 migrations apply --remote`
after merge — including one (0004) that was simply forgotten about for a day.
`deploy-api.yml` now applies pending migrations automatically (`continue-on-error`,
so a migration failure can't take an otherwise-good deploy down with it — which is
exactly what happened the first time it ran, tracing back to the CI
`CLOUDFLARE_API_TOKEN` never having been granted D1 permissions). `v0.2.0` was cut
once this was confirmed working end-to-end.

## Near-term: closing the Spotify gap (obscure/half-remembered search)

3. ~~**Alias / alternate-title layer.**~~ **Done.** A real `title_aliases` table
   (migration `0019`), indexed as a 6th `titles_fts` column (weight `3.0`, just under
   `title`'s `4.0`). Verified live *before* building this that `title`/
   `original_title` already cover most language-swap cases on their own (TMDB's own
   `original_title` is already indexed — "como agua para chocolate" already found
   *Like Water for Chocolate*); the real, confirmed gap was names TMDB's own fields
   never capture at all — a market-specific marketing retitle distinct from both
   `title` and `original_title`. Seeded one verified, live-confirmed proof case
   rather than a batch import (same discipline as the contextual schema's Griselda
   proof title): *Y Tu Mamá También* → "And Your Mother Too", the film's real US
   theatrical release title. `writeAliases()` (`apps/ingest/src/persist.ts`) handles
   both new ingests (`IngestParams.aliases`) and backfilling a title already in
   production (`POST /aliases`, `scripts/set-aliases.ts`) without a risky
   `force: true` re-ingest. Broader alias curation across the catalog is a deliberate
   follow-up, not bundled in here.
4. Typo tolerance in lexical search is currently just FTS5 prefix matching
   (`toFtsMatch` in `apps/api/src/search/lexical.ts`) — no real fuzzy/edit-distance
   correction. Lower priority than #3; semantic search already covers most of what
   this would add.

## Near-term: closing the Netflix gap (curation-aware ranking)

5. **Fold a curation-score term into ranking.** `hybrid.ts`'s RRF only balances BM25
   vs. semantic relevance — weights are still fixed at `[1, 1]`, and there is no
   popularity/curation dimension anywhere in the ranking path. `titles.popularity`
   (from TMDB) already exists and is unused for ranking. This is the concrete version
   of "editorial significance should be able to outrank raw relevance, and an obscure
   title shouldn't disappear just because fewer people searched for it" — needs a
   larger golden query set first (see #6) to tune responsibly rather than guessing.
6. ~~**Grow the golden eval set past 15 queries** and re-tune `hybrid.ts`'s RRF weights
   and `semantic.ts`'s `MIN_SEMANTIC_SCORE` floor against it — both are currently
   hand-picked heuristics, explicitly commented as such in the code.~~ **Done.** Grown
   to 62 queries (`packages/eval/src/datasets/queries.jsonl`), each verified against
   the live catalog before writing. `hybrid.ts`'s RRF weights retuned `[1,1]` →
   `[2,1]` (favor lexical) — a clean win (better recall@5/MRR/nDCG@10, recall@10
   unchanged, zero newly-broken queries), found by replaying the golden set offline
   against the live API's raw per-retriever rank order rather than redeploying
   repeatedly to sweep. `MIN_SEMANTIC_SCORE` tested at 0.45 but left at 0.35 — a real
   recall@5-vs-recall@10 trade-off, not a clean win, documented in place. Still worth
   growing further as the catalog grows past 219 titles — re-running the *original*
   15 queries at current scale (recall@5 0.889→0.744) is what turned this from
   optional into urgent; see the README's evaluation results section.
7. ~~**Netflix-style hero + carousel layout for collection/title pages.**~~ **Done.**
   Homepage rebuilt (PR #147) with a hero banner (search front and center) followed
   by a labeled horizontal-scroll `Rail` per collection (native scroll-snap, no
   carousel library) instead of the old flat wrap-grid. `TitleCard` kept the buried
   tags on the card face deliberately — that's the actual differentiator this item's
   own reasoning argued for keeping, not a leftover to fix. `/collections/[slug]`
   itself is still a plain grid, not a hero+carousel page; only the homepage got the
   full treatment.
7b. **Where to watch.** Once a reader finds a title, the next question is where to watch
   it. The title page links to TMDB's watch page (opening on the US), where readers pick a country
   and their services; a title with no US offers says so instead of linking to a dead end. Two
   flags from TMDB's watch-provider data, on the TMDB call ingest already makes: no extra
   request, no neurons. Design and decisions: `docs/design/WHERE_TO_WATCH.md`.

## Near-term: a Spanish-language site

18. **Localize `apps/web` to Spanish.** Search already takes Spanish queries, but every
    page is English (`<html lang="en">` is hard-coded in `layout.tsx`, and there's no i18n
    library). For a catalog of Latino and Latin American film, a Spanish-speaking
    reader shouldn't have to read English to use it.

    **Decided up front:**
    - **Language in the URL**: `/es/title/coco-2017` next to `/title/coco-2017`, with
      [next-intl](https://next-intl.dev) for routing and message files. One URL per
      language means pages can be shared, cached and indexed; switching languages by
      cookie alone would serve different content at the same URL.
    - **A text switcher ("English · Español"), not flags.** A flag stands for a country,
      and Spanish is spoken in 20+ of them; any one flag would misrepresent a catalog
      that spans the Americas and Spain. Each option is written in its own language.
    - **`Accept-Language` picks the first visit's default only.** After that, the
      reader's choice lives in a cookie, and the site never redirects against it.
    - `<html lang>` follows the locale, and each page links its other language with
      `hreflang`.

    **Phase 1: site text and synopses (no neurons).**
    - Move the site text (nav, filters, empty states, About, the Eval page) into
      `messages/en.json` and `messages/es.json`, a few hundred strings. Translations are
      reviewed by a fluent editor before merge, not shipped unread.
    - Ingest fetches TMDB's Spanish overview (`language=es-MX`) on the call it already
      makes, stored next to the English synopsis; a backfill fills the live catalog.
      Titles with no Spanish overview fall back to English, labeled as such.
    - The api takes a `lang` parameter, and the search cache key includes it, so a
      Spanish page never gets an English response from the cache.
    - `scripts/smoke-web.ts` checks that `/es` renders and that the switcher round-trips.

    **Phase 2: Spanish "why it matters" blurbs (the costly part).**
    - Each blurb is translated once by the 70B model and then judged for groundedness
      on its own, against the same sources. A translation can drift from what the
      sources support, and the grounded-note claim has to hold in both languages.
    - That's the same budget slot as blurb regeneration (~100 neurons per blurb with
      its judge call, ~20 a day): about three weeks for the current catalog. Translate
      only *after* the pre-gate blurb rewrite (`/regenerate-blurbs`, 254 in the
      backlog) clears, so each blurb is translated once, in its final form.
    - New ingests then write both languages, and the ingest budget-table rows grow
      to match. Measure the added cost before turning it on.

    **Done when:** a reader can use the whole site in Spanish (search, title pages,
    collections, About), every Spanish blurb carries its own judge score, and the
    Eval page reports groundedness for each language.

    **Why phase 1 first:** it costs no neurons and covers most of what a reader sees.
    Phase 2 competes with the blurb rewrite for the daily 70B slot.

## Representation honesty: contextual/critical-archive schema

A title can earn a clean `inclusion_type` tag and still deserve scrutiny of *how* it
represents Latino people or communities (a narco-drama with a Latina star/EP; a
sitcom praised at the time whose humor reads as stereotyping in retrospect).
`packages/core`'s `RepresentationHandling`/`ContextNote` types + the
`title_context_notes` table (migrations `0008`/`0009`) add a structured, queryable
place for that instead of a PR description that disappears from discovery. Landed
deliberately scoped to schema + one proof title (*Griselda*, 2024) rather than a
batch import — see PR #40. Two things came out of that review and were deliberately
deferred rather than bundled in:

12. **Scale the contextual schema to more titles**, following the same
    verify-every-credit discipline as `CRITERIA.md` rather than trusting a source
    list. Candidates raised in review, not yet individually verified: *Narcos*,
    *Queen of the South*, *Chico and the Man*, *Spanglish* as likely
    contextual/critical-archive cases; a longer research queue (*The Brothers
    García*, *Taina*, *Raising Victor Vargas*, *West Side Story* (1961), *I Love
    Lucy*, and ~20 more) as standard-tag candidates needing full credit audits
    before any tag — none of these should be added from the review's own claims
    without independent verification first, the same lesson this project has hit
    more than once (Tortilla Soup's director, Mask of Zorro under the old Spain
    rule, Filly Brown's release year).
13. ~~**Scope-boundary question: does the canon include internationally-produced Latin
    American cinema whose story doesn't center U.S. Latino/diaspora experience?**~~
    **Decided: yes**, per `CRITERIA.md`'s "Scope of 'Latino'" section — rule #4's
    `about_community` test was never actually written as U.S.-only, and a title like
    *A Poet* (Simón Mesa Soto, Colombian, set entirely in Medellín's art scene) passes
    it as written. Raised concretely (not hypothetically) while researching a 2026
    festival-circuit batch — see the seed file's history around that PR. *Motorcycle
    Diaries*, *Babel*, *Pan's Labyrinth*, *Y Tu Mamá También*, *Desperado*, and *Once
    Upon a Time in Mexico* (the titles that originally raised this question) still
    need their own individual verification pass under the now-decided rule, not an
    automatic re-add — a broader scope doesn't relax rule #1's credit-checking bar.
    **Follow-up, partially built:** a plain production-`country` filter is now
    surfaced in `SearchFilters` (the API already supported it end-to-end; it was
    never wired up in the UI) — lets users filter to e.g. Spain specifically (8 of
    218 titles are Spain-only productions; another 28 are Latin American films with
    Spanish co-production financing, not "Spain shows") without inventing a new
    category. This is objective and country-based, not the fuller distinction this
    item originally asked for (U.S./diaspora vs. Latin American cinema vs. Latin
    American filmmakers working in Hollywood vs. Latino actors in non-Latino-centered
    stories) — that would need a real editorial judgment call per title on top of
    what `inclusion_type` already carries, and is still not built.
13b. **Co-production as a signal.** The country filter now offers only the canon's scope
    (#301), but the co-producer record it leaves out is information. Measured 2026-09-29
    over all 337 live titles (TMDB `production_countries`, no Workers AI):
    - **Half of the 245 Latin American titles (50%) list a co-producer from outside Latin
      America.** 38% have a European co-producer, 29% one other than Spain. **France is the
      most frequent (20%)**, ahead of Spain and the US (16% each).
    - **A modern pattern:** 0-18% of Latin American titles per decade before 1990, then
      **52% in the 2000s**, 44% in the 2010s and 38% so far in the 2020s.
    - **By country (titles listing it, n >= 5):** Paraguay 86%, Uruguay 79%, Chile 78%,
      Argentina 68%, Peru 55%, Colombia 53%, Brazil 40%, Mexico 28%, Cuba 22%,
      Costa Rica 14%, El Salvador 8%, Panama 0%.
    - **Caveats:** this is the curated canon, weighted toward festival and auteur
      cinema, not a sample of all Latin American film; and TMDB's country data is
      crowd-sourced. The co-producer countries are consistent with the international
      funds known to back Latin American cinema (the CNC's world-cinema aid, the
      Berlinale's World Cinema Fund, Rotterdam's Hubert Bals Fund, the Doha Film
      Institute, Ibermedia), but tying a *specific* title to a fund needs a source per
      title, the same bar as a director credit.
    - **Edge case:** *On Top of the Whale* (1982, Raúl Ruiz) lists only the Netherlands,
      so it matches no country option. It stays searchable; a title whose countries are
      all out of scope could fall back to its director's country, if it comes up again.

    Ideas, none built:
    - a "Co-produced with …" line on title pages (the data is already on `/titles/:id`);
    - an optional "International co-production" facet;
    - sourced context notes on co-financing where critics have documented its influence,
      under "Representation honesty" above - never a judgment the site or a model makes;
    - the analysis above as a data story (the Latino AI Summit talk, the podcast).

## Standing backlog (SDLC / completeness, unchanged priority)

8. ~~Wire up `apps/ingest/src/maintenance.ts` (`retryErroredJobs`/`refreshPopularity`)~~
   **Done**, see Week 2 above.
9. ~~Add tests for `workflow.ts`, `persist.ts`, `hybrid.ts`~~ **Done**, see Week 2
   above.
10. ~~Add real linting~~ **Done**, see Week 2 above ([PR #169](https://github.com/ramirez-ai-labs/latino-canon/pull/169)).
11. ~~Smaller: add a LICENSE, a Dependabot config, confirm branch protection is
    actually enabled on `main`~~ LICENSE and Dependabot: **done**, see Week 1 above
    — Dependabot was disabled on 2026-09-21 (its update PRs caused repeat
    breaking-change chaos: TypeScript 5→7 a second time, an untested zod 3→4 major
    bump) and re-enabled on 2026-09-28 with rules (`.github/dependabot.yml`): majors
    ignored, `@cloudflare/vitest-pool-workers` minors ignored, minor and patch
    updates grouped into one weekly PR. Security updates are on as well (2026-09-29). Branch protection: **done** — required
    status checks + 1 approving review + CODEOWNERS
    ([PR #166](https://github.com/ramirez-ai-labs/latino-canon/pull/166)). The
    review requirement has no second human to satisfy it on a solo-maintainer
    repo, so every PR since has needed an admin-override merge — worth deciding
    whether to relax back to 0 approvals or actually bring in a second reviewer.
    Still open: clean up the `"community" as never` type-cast hack in
    `apps/web/src/lib/local-data.ts`.
14. ~~**Process rule, found the hard way (PR #40/#41): `deploy-api.yml` (runs
    migrations) and `ingest-new-titles.yml` (POSTs new titles for async ingestion)
    both trigger off the same merge push and run in parallel, with no ordering
    guarantee between them.** An editor migration that targets a title seeded in that
    *same* PR will very likely run before the title's multi-step ingest Workflow
    finishes, silently no-op against a guarded `WHERE EXISTS`/`WHERE id = ...` that
    can't yet find the row (see `migrations/0011`, backfilling what `0009` should have
    done for *Griselda*). Until this has a real CI fix (making `deploy-api.yml` wait
    on ingestion, or moving migrations after it), the rule is: a migration that
    tags/annotates a title introduced in the same PR ships as a **follow-up** PR after
    ingestion is confirmed complete via the live API, not bundled into the title's own
    introducing PR.~~ *Superseded (#249):* merging no longer ingests anything - the daily
    queue (08:00 UTC) does, so there's no race left, just a delay. The follow-up-PR rule
    still holds: a migration can't touch a title until the queue has made it live.
15. **No tracking of cumulative Workers AI neuron usage across a day's ingest
    batches.** Found the hard way: growing the catalog by ~85 titles in one session
    (plus a ~60-title remediation re-ingest) burned 11.18k of the account's 10k daily
    neuron cap on `classify`/`blurb` alone, which also broke live search for the rest
    of the day (`GET /search` depends on the same account-wide budget). See the
    `docs/operations/BUDGET.md` for the full writeup. `post-titles.ts`'s
    `BATCH = 4` rate-limits a single run; nothing tracks the running total *across*
    runs in a day, and the cap is shared with any other Workers AI usage on the same
    Cloudflare account. Worth either a lightweight neuron-spend tracker before a large
    batch, or just a standing discipline of checking current usage first — the
    latter is now written down as a manual check in
    [monitoring.md](operations/monitoring.md#alert-neuron-budget-headroom), which
    closes the "at least document the discipline" half of this item. A real
    in-code tracker is still open. Measured per-job costs and a CLI usage query are now in
    monitoring.md's "Neuron budget" section (Week 4).
16. ~~**Decade filter matches release year, not story setting — found via the golden-set
    expansion above.**~~ **Done.** A query mentioning a decade the story is *set in*
    ("1940s Los Angeles pachuco riots stage musical" → *Zoot Suit*, released 1981) got
    that decade extracted as a hard filter on `yearStart`, zeroing every result before
    ranking ever ran. Rather than trying to reliably distinguish "story setting" from
    "release year" in free text, `apps/api/src/routes/search.ts` now retries without a
    filter if it came from free-text interpretation (not an explicit query param) and
    produced zero results — the same "return something over nothing" logic `hybrid.ts`
    already used for an empty browse query. Verified live: the query above now returns
    *Zoot Suit* at #1. Re-running the full 62-query eval after this fix improved every
    metric with zero new regressions (hybrid recall@5 0.816→0.832, recall@10
    0.856→0.872).
    **Superseded (2026-09-23):** dropping *every* inferred filter on zero results also
    dropped the correct ones ("películas animadas": a bad `country=MX` took the good
    `genre=Animation` down with it). Now filter-only queries relax one inferred filter at a
    time, least trustworthy first (#214), and inferred filters on queries with real
    content only re-rank (#215) - see Week 4.
17. **Cron observability: a quiet day looks like a failed one.** Checked 2026-09-29 after
    a report that the cron jobs weren't completing. The ingest worker's daily cron
    (`0 8 * * *`: the ingest queue, retrying errored jobs, refreshing popularity) did fire
    on Sep 26, 27 and 28 - 15 jobs each at 08:00-08:02, all done, none errored. On Sep 29 it
    left no trace, and there was nothing for it to do: the queue had drained, no job had
    errored, and popularity only refreshes titles untouched for 30+ days (the oldest are
    ~2 weeks old). D1 can't tell "ran with nothing to do" from "didn't run". Also found:
    - `scheduled()` runs the three tasks under `Promise.all` inside `waitUntil`, so a task
      that throws is never recorded anywhere a person would look.
    - GitHub scheduled workflows run, but hours late (retrieval eval +5h, security audit
      +6h): GitHub doesn't guarantee schedule times. Not a bug; worth knowing before
      relying on one for timing.
    - Dependabot's security-update jobs failed 3 times on 2026-09-29, so the 45 alerts
      didn't become fix PRs. *Fixed by #310:* all of them are closed.

    *Done (2026-09-30), one `fix(ingest)` PR:*
    - [x] **Heartbeat:** every cron run writes a `cron_runs` row (migration 0030: start time,
      duration, titles the queue started, jobs retried, titles refreshed, each task's error).
    - [x] **`Promise.allSettled`** (`apps/ingest/src/cron.ts`) so one failing task can't hide
      the others; each failure logs `{"event":"cron.task","task":…,"outcome":"error"}`.
    - [x] **`GET /cron`** (admin, next to `GET /budget`): the last 14 runs. Runbook entry
      "Alert: cron heartbeat" in `docs/operations/monitoring.md`.
    - [ ] **Optional:** a daily GitHub check that fails when no heartbeat is newer than 26h,
      so a stopped cron is noticed the same day.

## Long-term: developer experience

- [ ] **Cloudflare's managed MCP servers as the debugging and troubleshooting tool.**
  Operating this project today means `wrangler` commands, a hand-written GraphQL query for
  neuron usage, `wrangler d1 execute` for data checks, and remembering which dashboard
  holds which log (`docs/operations/monitoring.md`). Cloudflare runs managed remote MCP
  servers (catalog: [cloudflare/mcp-server-cloudflare](https://github.com/cloudflare/mcp-server-cloudflare))
  that Claude Code can connect to over OAuth, turning those checks into plain questions
  asked in the same session as the code:
  - *Observability*: "show today's `ingest.blurb_judge` logs where outcome was held",
    "did the 08:00 cron fail, and on which title?", "which requests to `/search` 429'd?"
  - *Cloudflare API* (`search()` / `execute()` over the whole API): "neurons used
    yesterday, by model", "rows in `blurbs` by `approved_by`", "is the latest
    `latino-canon-mcp` deployment the one CI just shipped?"
  - *Documentation*: Workers, Vectorize and D1 limits answered from Cloudflare's docs
    instead of from memory.

  **Guardrails, decided up front:**
  - Authenticate with a **read-only** API token (Workers/D1/AI/Logs read). `execute()` can
    call any endpoint, including deletes, so the token is the boundary, not the prompt.
  - Production changes still go through a PR (migrations, seed edits) or the
    authenticated ingest endpoints. MCP is for looking, not changing.
  - Connect per developer in Claude Code (`claude mcp add`, user scope). No committed
    `.mcp.json`: every contributor would be prompted to OAuth into an account they may
    not have.

  **Done when:**
  - Each monitoring.md manual check ("alert") has an "ask Claude" line next to its
    command.
  - One incident drill has been run end to end through MCP: find a held blurb, trace its
    job, and read the judge's unsupported claims, without a dashboard.
  - Costs are measured: analytics and log reads, no Workers AI.

  **Why it's long-term, not now:** the manual checks work, and the queue, blurb gate and
  MCP server come first. It pairs with the public MCP server (`apps/mcp`): *serving* MCP
  to users, and *operating* the system through MCP. It's also a talk and interview point
  for platform and DevEx roles.

## Post-v1.0.0 Nice-to-Haves (Completed)

- [x] **Self-hosted Swagger UI for both workers** — **Done** ([PR #174](https://github.com/ramirez-ai-labs/latino-canon/pull/174), fixed in [PR #175](https://github.com/ramirez-ai-labs/latino-canon/pull/175)).
  - 🚀 [Public API `/docs`](https://latino-canon-api.ai-builders-studio-latinx.workers.dev/docs) — Interactive search documentation
  - 🔐 [Admin Ingest `/docs`](https://latino-canon-ingest.ai-builders-studio-latinx.workers.dev/docs) — Authenticated API explorer with token management
  - Zero external documentation dependencies; jsDelivr-hosted Swagger UI
  - Browser-based token storage (localStorage) for seamless admin access
  - Full OpenAPI specs auto-generated for both workers

---

## Deliberately deferred (Netflix's Stage 4, not needed yet)

Personalization — accounts, saved titles, watch/click history, per-viewer reranking
— is the last piece of the Netflix comparison and is intentionally out of scope for
now: there are no user accounts in this project at all, and at a curated
catalog of this size, editorial curation is a better signal than a cold-start
behavioral model would be. Revisit once the catalog and a real user base exist.
