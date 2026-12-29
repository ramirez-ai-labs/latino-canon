# latino-canon — CLAUDE.md

## What Is This?

A search and curation product for Latino-led films and series: "type anything and find it"
retrieval (including Spanish and half-remembered plots) over a small, editorially curated
catalog with context on why each title matters. Live, with ~495 titles in production.

Four Cloudflare Workers plus shared packages, all on the **free tier**:

- `apps/web`: Next.js 15 on OpenNext. It calls `api` over a service binding.
- `apps/api`: Hono. `/search` (hybrid / lexical / semantic), `/titles`, `/titles/:id/similar`,
  `/collections`, `/agents/curate`, `/eval-runs`, and Swagger at `/docs`.
- `apps/mcp`: remote MCP server (Streamable HTTP at `/mcp`, stateless, authless). Four
  read-only tools that call `api` over a service binding; it makes no LLM calls itself
  - the client brings the model. See `docs/MCP.md`.
- `apps/ingest`: Workflow + cron. Seed → TMDB/OMDb → D1 → classify → embed → blurb →
  review queue. Also hosts every admin endpoint, behind `INGEST_ADMIN_TOKEN`.
- `packages/core`: types, zod schemas, taxonomy, RRF, prompts, the embedding contract
  and the LLM client.
- `packages/eval`: retrieval metrics, groundedness judge, golden query set.

`docs/ARCHITECTURE.md` is the architecture reference (the README is now a short front door with a
reader-by-reader index in `docs/README.md`). `docs/ROADMAP.md` is the prioritized backlog;
read the relevant section before starting feature work.

## Why It Exists

A portfolio piece for AI platform / forward-deployed roles: a production RAG-style
system where every AI component is **observable, evaluated, and costed**. The
differentiators are the evals that gate deploys, the incident history
(`docs/operations/monitoring.md`), and an explicit, defensible operationalization of
"Latino-focused". It's also a community project, tied to the AI Builders: LatinX
Edition podcast and Latino AI Summit talks.

## Architecture Decisions

### 1. Free tier only, no closed-model dependency

Everything runs on Workers AI, D1, Vectorize, KV and R2. Runtime cost target: **$0**.
Workflows are used instead of Queues because Queues require Workers Paid. A decision
that adds a paid dependency must be made explicitly, never backed into.

### 2. The Workers AI neuron budget is the binding constraint

The budget is 10k neurons/day, **account-wide** (shared with other projects), and resets
at 00:00 UTC. Running out breaks live search, not just ingest. Measured costs:

| Job | Neurons |
| --- | --- |
| Live search | ~0.5–0.7k/day |
| Ingest queue, classify+blurb+judge (70B), 15 titles/day | ~3.2k (~200/title + ~13 judge) |
| Groundedness judge run | ~2.8k |
| Retrieval eval | ~0.15k hybrid, ~0.4k all modes |
| MCP tool-selection eval (41 cases, 70B) | ~1.9k (30 cases measured 1,408 on 2026-09-29) |
| Curation eval (10 requests) | v1: a few (8B); v2: ~1.8k (70B, design estimate) |

Rules:

- Never run production evals or backfills ad hoc to "check" something. Use targeted
  `curl` queries against the live api instead.
- On top of the daily ingest queue (~3.2k), run at most one other 70B job a day, capped
  at ~2k (e.g. ~20 blurb regenerations). That keeps the planned day near 6k with ~4k of
  headroom for spikes and the account's other projects. A full groundedness run (~2.8k)
  waits for a day with no queue run. Validate on a ~30-title sample first, then roll out
  in daily batches. (The old rule, "never on an ingest day", blocked everything once the
  queue made every day an ingest day.)
- **This is enforced, not just written down** (`apps/ingest/src/budget.ts`, D1
  `ai_budget_claims`). The queue and manual ingests record the day; blurb regeneration
  and the groundedness and MCP evals claim it first (the evals via `POST /budget/claim`
  from their workflows) and are refused (409) when the rule says no. Overriding takes a
  written reason (`override_reason` input, `--override "<why>"`), recorded with the claim.
  `GET /budget` shows today's claims. A new 70B job must claim a kind too.
- Add a handful of titles per day, not dozens.
- Anything public that calls Workers AI needs a cache and a per-client limit in front of
  it (the Rate Limiting binding). Don't add per-request KV writes: the free tier allows
  1,000 per day, and the search cache already uses them.

**D1 rows read is the second daily budget**: 5M/day, account-wide, reset at 00:00 UTC.
Running out fails every catalog read, keyword search included (incident 11, 2026-12-17:
`hydrateCards` without a credits index, times four home rails per view). Any page or
query that reads the catalog on every view needs its rows per run checked (`EXPLAIN QUERY
PLAN`, `wrangler d1 insights latino-canon --sort-by reads --timePeriod 1d`) and a
per-isolate cache. A fix that needs a migration can't apply while reads are exhausted, so
merge it after the reset. See `docs/operations/BUDGET.md`.

### 3. Hybrid retrieval: BM25 + bge-m3, fused with weighted RRF

D1 FTS5 (BM25) and Vectorize (`bge-m3`, 1024-dim, multilingual) run in parallel and are
fused with RRF (`k=60`, weights `[2,1]` favoring lexical). The weights were tuned against
the golden set, so don't retune them without an eval run. Retrieval runs on the user's own
words; when the LLM rewrite produced cleaned text, hybrid search also runs it by keyword,
splitting lexical's weight into `[1,1,1]` (#284). When no title matches more than half
of the query's words, keyword weight is halved to level with semantic (`keywordCoverage`). Keyword search drops English and Spanish
stopwords, which would otherwise match as FTS prefixes ("un"* → *Unscrupulous*). `MIN_SEMANTIC_SCORE = 0.35` is
a deliberate recall@10 trade-off, documented in `semantic.ts`. TMDB keywords (#404) are
indexed and embedded but never shown: TMDB users write them.

A hybrid query that names a title (title, original title or alias after accent and case
folding, optionally with a trailing year) pins that title first on page 1, before the
rewrite runs (`apps/api/src/search/exact-title.ts`). An explicit filter turns the pin off.

### 4. Inferred filters re-rank; explicit filters exclude

The LLM query rewrite guesses filters (genre, decade, etc.), and one wrong guess used to
exclude the right answer (recall@5 fell from 0.83 to 0.68). Only explicit query-param
filters exclude. Inferred ones boost, unless the query is filter-only. See `runSearch` in
`apps/api/src/search/run-search.ts`, which `/search` and the curation agent share.

### 5. "Latino-focused" is an explicit taxonomy, not a genre tag

The six `inclusion_type` values are `led_by`, `created_by`, `about_community`,
`breakthrough`, `starring` and `produced_by` (`INCLUSION_TYPES` in
`packages/core/src/taxonomy.ts`). The policy itself lives in
`apps/ingest/src/seed/CRITERIA.md`. Tag precedence is **editor > seed > model**. Model
tags below `MODEL_TAG_DISPLAY_THRESHOLD` are never shown or embedded, and low-confidence
classifications go to the `needs_review` queue.

### 6. One embedding contract

Every Vectorize writer uses `titleEmbeddingText` / `titleVectorMetadata` from
`packages/core/src/embedding.ts`. Having three copies once wiped the `kind`/`decade`
metadata and broke every filtered semantic query (incident 4).

### 7. Evals are deploy gates, not demos

- The retrieval eval (104-query golden set, per-category scores) runs after every api
  deploy. It fails if hybrid recall@5 drops more than 0.03 against the last passing run
  on the same golden set.
- The groundedness judge is **frozen at v3** (`GROUNDEDNESS_JUDGE_VERSION` in
  `packages/core/src/prompts.ts`). Scores only compare within a judge version.
- The MCP tool-selection eval (`eval-mcp-tools.yml`, manual) gives Llama 3.3 70B the live
  server's instructions and `tools/list` and scores the tool and arguments it picks for 41
  requests, 11 of them written to fail a careless model (`hard`, with a `note` each). Run it
  after changing a tool's name, description or schema; it counts as the day's one extra 70B
  job. Its `model` input scores Llama 4 Scout or Mistral Small 3.1 on the same set - on
  another day, since two runs together are over the ~2k cap.
- The curation eval (`eval-curation.yml`, manual) checks the curation agent's picks against each
  request's hard constraints from catalog metadata (no judge): the ship gate for agentic
  curation v2. v1 baseline: precision@5 0.52. A run against v2 claims the day's 70B slot.
- Earlier invalid runs stay on the Eval page, labeled invalid. Correct the record; don't
  delete it.

### 8. Degrade, don't fail

If the embedding call fails (for example, neurons run out), search returns keyword
results flagged `degraded: true`. Those responses are never cached, and the eval refuses
to score them. The query-rewrite LLM falls back to a rules pass. The search cache is
checked before any AI call, keyed on the normalized raw query plus the deployed version.

### 9. No admin routes on the public api

Index maintenance spends the shared neuron budget, so it lives on the ingest worker
behind `INGEST_ADMIN_TOKEN`: `/rebuild-vectors`, `/rebuild-search-cache` and the
backfills. An unauthenticated `/admin/rebuild-vectorize` has shipped on the api
twice (#211, #222). `search.test.ts` now fails if it comes back.

## Extension Points

### Adding a title to the canon

1. Verify every credit independently against `apps/ingest/src/seed/CRITERIA.md`. Past
   mistakes include wrong directors, wrong years, duplicate entries, and wrong films.
2. Edit `apps/ingest/src/seed/canon.seed.json` with a verified, pinned `tmdbId`, and open
   a `content:` PR. CI (`scripts/validate-seed.ts`) rejects duplicates, unknown inclusion
   types, new entries without `tmdbId`, and titles that disappear without a `removed`
   ledger entry (a merge once silently dropped seven). After merging `main` into a seed
   branch, check that nothing from other PRs was lost. At ingest, a match more than 2 years from the
   seed year, or whose TMDB titles don't resemble the seed title or an alias, is rejected
   (`isYearMismatch`, `isTitleMismatch`). Open the TMDB page for every pin you add.
3. Merge any time: the ingest worker's daily queue ingests the next 15 pinned seed
   entries that aren't live (`ingest-queue.ts`, cron 08:00 UTC). `GET /queue` shows the
   order and anything held. `ingest-new-titles.yml` is a manual override only.

### Adding a migration

Add `apps/api/migrations/NNNN_*.sql`. It applies automatically on the api deploy. A
migration that tags or annotates a title added in the **same** PR will silently no-op:
the title isn't live until the daily queue ingests it (08:00 UTC, possibly days later if
the queue is long). Ship it as a follow-up PR once the title is live. Keep comments on
their own lines and free of semicolons - the runner splits on `;`, and a trailing
comment becomes an empty statement D1 rejects.

### Adding a search facet

Use #206 (genre + content advisory) as the template. It touched:

- `packages/core`: `types.ts`, `schema.ts`, `taxonomy.ts`, `prompts.ts`
- a migration
- `apps/ingest`: `normalize.ts`, `persist.ts`, `sources/tmdb.ts`
- `apps/api`: `search/filters.ts` (`filterToSql` / `filterToVectorize`), `db/cards.ts`,
  `routes/search.ts`
- `apps/web`: `lib/api.ts`, `SearchFilters`

A facet that Vectorize metadata carries also needs a vector rebuild.

### Changing what a vector is built from

1. Edit `packages/core/src/embedding.ts`.
2. After deploy, run `pnpm --filter @latino-canon/ingest rebuild:vectors` (needs
   `INGEST_URL` and `INGEST_ADMIN_TOKEN`).
3. Clear the search cache with `POST /rebuild-search-cache`.

### Adding a golden query

Append the query to `packages/eval/src/datasets/queries.jsonl`, after verifying the
answer against the live catalog. Changing the set changes its hash, so the next run
becomes the new gate baseline.

### Approving a held blurb

There's no approve endpoint or review screen. `GET /titles/:id` on the public api returns
an unapproved blurb with its sources (the site hides it), and the `regenerate-blurbs.yml`
logs say what the judge flagged. To approve one, write a migration that sets `text`,
`approved = 1, approved_by = 'editor'` (template: `0033_editor_blurbs_remaining_held.sql`).
Cite every claim inline against that title's stored sources, and credit every director
source: blurbs that named one of two co-directors read as single-director films. Run
the new text through `blurbTextProblems` (core) and dry-run the SQL in sqlite against
the live rows first. Leave the judge columns alone,
since they record what the judge said. Only `approved_by = 'judge'` counts on the Eval
page's blurb-gate chart.

### Adding a Workers AI call

Route it through `LlmClient` (`apps/api/src/llm/`), which goes through AI Gateway. Put a
cache and a rate limit in front of it, and add its measured cost to the budget table in
`docs/operations/BUDGET.md` and `monitoring.md`.

## Known Limitations

1. **No daily cap on `/search`.** The per-client limit (30/min) stops bursts, but many
   IPs or one sustained caller can still drain the budget. Nothing tracks cumulative
   neuron spend in code (ROADMAP #15).
2. **Spanish plot search lags where keywords collide.** On the 31-query Spanish set,
   recall@5 is 0.853 (2026-12-19), and every original-title and person query passes. The misses are
   translated queries whose English originals also miss, and Spanish words that
   keyword-match the wrong title ("casa mágica" → *Casa Grande*); lexical is weighted
   2:1 in RRF (ROADMAP 5b).
3. **The v3 judge holds blurbs whose sources support them, and misses some that are wrong.**
   The full run of 2026-12-17 scored 0.988 on 491 blurbs (was 0.685 on 2026-09-27, before
   the backlog rewrite). Its worst list is mostly false flags on word-for-word copies of
   the sources. It also missed real errors: it approved a Wild Tales blurb citing the
   director to the awards line, and Brainstorm's "Neto is a film" was editor-approved
   (both fixed by migration 0040). Every live blurb is approved as of 2026-10-25, but the last 24 took
   editor migrations (#345, #346), because the judge kept failing claims that copy or
   paraphrase their sources: director lines word for word from `[d0]`, synopsis
   paraphrases, award counts that restate OMDb. With the gate at 1.0, one wrong flag
   holds the whole blurb. Loosening the judge is a v4 bump (scores stop comparing), so
   it needs a labeled set from those cases first. Separately, a blurb is written only
   from the synopsis, director credits and the OMDb awards line (`blurbSources` in
   `apps/ingest/src/ai.ts`). Context notes never reach the model, so a title whose
   significance lives elsewhere can't get a grounded "why it matters".
4. **The live curation agent is still the fixed 4-step pipeline (v1).** v2, a model choosing
   tools, is built behind `CURATE_AGENT` (default `v1`) and ships only when the curation eval's
   gate passes: precision@5 >= 0.80 and +0.20 over v1's 0.52 (`docs/design/AGENTIC_CURATION_V2.md`).
5. **`apps/web` has no unit tests.** A post-deploy smoke test (`scripts/smoke-web.ts`, run by
   `deploy-web.yml`) checks that home, search, a title, Evals, About and a 404 render, that
   About names the release, and that both themes ship. It catches a broken page after
   deploy, not before.
6. **Seed titles go live a day or more after merge.** The queue ingests 15 a day, so a
   migration that touches a new title must wait for it (see "Adding a migration").
7. **Only fully supported, properly cited blurbs auto-approve.** Ingest runs the v3 judge
   on each new blurb and approves it at score 1.0 with clean citations - inline `[s1]`
   markers, no source ids or names in the prose (`blurbTextProblems`, #262/#263)
   (`approved_by = 'judge'`). Anything lower, blurbs from before the gate that no rewrite
   has replaced yet, and any blurb whose judge call failed wait for an editor (see
   "Approving a held blurb"). The Eval
   page's "New blurbs, checked daily" chart (`GET /eval-runs/blurb-gate`) is the gate's
   record.
8. **The retrieval gate compares against the last passing run.** A big catalog change
   can shift recall legitimately; re-run `eval-retrieval.yml` with a `rebaseline` reason
   rather than weakening the threshold.

## Future Work

See `docs/ROADMAP.md` for the authoritative list. Current order:

1. Blurbs (item 6): the full v3 run is done (0.988, 2026-12-17). Next, decide whether a
   v4 judge is worth the version break (Known Limitation 3), starting from a labeled set
   of its false flags and misses.
2. Facet and Spanish ranking: search on the user's original words and let the LLM
   extract filters only (item 5); Spanish keyword collisions (5b). Facet (0.734 on
   2026-12-19, after the TMDB keyword backfill) is the weakest query type; with 8-10 queries per category, one query moves
   a category's recall@5 by 0.1 or more between runs.
3. Design: the streaming layout (#377-#383) and Papel Picado (#392) shipped. Next, the
   card byline that names who earned `led_by` (ROADMAP Immediate 3), and title-page polish
   (`docs/design/IDENTITY_DIRECTIONS.md`).
4. Classifier eval (item 8), then an agentic curation v2 (design:
   `docs/design/AGENTIC_CURATION_V2.md`), gated by the MCP tool-selection eval. Its first run (2026-09-29) scored 30/30; 11 hard cases were added 2026-09-30, and
   the first run on them is the baseline the agent is measured against.

## Testing

```bash
pnpm typecheck && pnpm lint && pnpm test      # what validate-pr.yml runs, plus the web build
pnpm --filter @latino-canon/api test          # workerd suite (*.test.ts) + node suite (*.node.spec.ts)
pnpm --filter @latino-canon/ingest test       # unit + D1-backed suite (*.d1.spec.ts)
pnpm --filter @latino-canon/mcp test          # tools via the SDK's own Client, fake api (plain node)
```

- Suites that touch bindings run on real local D1/KV/R2 via
  `@cloudflare/vitest-pool-workers`. `wrangler.test.jsonc` binds no AI or Vectorize,
  which doubles as the "Workers AI unavailable" scenario.
- `lexical.eval.test.ts` is a fixture-backed BM25 regression test that uses the same
  metrics as `pnpm eval:retrieval`.
- **Local gotcha 1:** the repo path contains spaces (`Ramirez AI Labs`), which breaks
  every workerd suite locally ("No such module … threads.js"). Copying the repo to a
  space-free path used to work around it, but miniflare now refuses macOS < 13.5 too
  (gotcha 2), so the workerd and D1 suites run in CI only. The node suites
  (`vitest.unit.config.ts`, the mcp tests) still run locally.
- **Local gotcha 2:** this Mac runs macOS 12.6, below workerd's 13.5 minimum, so
  `wrangler dev` and the OpenNext web build can't run locally. `wrangler deploy
  --dry-run` still validates config.

## Deployment

- Everything goes through a branch and a PR to `main`. No direct pushes.
- Use conventional prefixes: `feat`, `fix`, `docs`, `content`, `design`, `chore`.
- Merging deploys only the Worker(s) whose `apps/<name>/**` changed. A change under
  `packages/core/**` redeploys all four. The MCP deploy smoke-tests the live server
  (`initialize` + `tools/list`) after deploying.
- The api deploy applies D1 migrations first, then triggers the retrieval eval.
- Groundedness runs are manual (`eval-groundedness.yml`). Blurb regeneration is scheduled
  daily at 10:00 UTC (`regenerate-blurbs.yml`), but GitHub's cron delay puts it near
  14:00 UTC in practice. It claims the day's 70B slot when it has work, so run another
  70B eval before it starts or with an override.
- Releases are cut from **Actions → Release** (semver; current `1.9.0`).
- CI secrets are `CLOUDFLARE_API_TOKEN` (needs D1:Edit) and `CLOUDFLARE_ACCOUNT_ID`.
  Worker secrets are `TMDB_API_KEY`, `OMDB_API_KEY` and `INGEST_ADMIN_TOKEN`, all on
  ingest. See `infra/README.md`.

## Conventions

- Comments explain *why*, usually citing the incident or PR behind them ("Found live:
  …"). Keep that style, and don't strip the history from existing comments.
- ESLint allows only `console.warn` / `console.error`. Log structured JSON lines
  (`console.warn(JSON.stringify({ event: "…" }))`), which Workers Logs indexes.
- New Workers ambient types (e.g. `RateLimit`) must be added to the `eslint.config.js`
  globals.
- D1 caps a statement at 100 bound params. Reserve room when building `IN (...)` lists.
- Ranking changes need a before/after eval number in the PR, not intuition. Measure
  before merging: `wrangler versions upload` from `apps/api` creates a **non-live** version
  with its own preview URL (no user traffic, its own search cache), then
  `API_URL=<preview url> MODES=hybrid pnpm --filter @latino-canon/eval exec tsx src/run-retrieval.ts`
  (~0.2k neurons). Compare with the live run on the Eval page.

## Related Reading

- `docs/README.md`: every doc, grouped by reader
- `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`: architecture; setup, CI and deploys
- `docs/operations/BUDGET.md`, `docs/EVALS.md`: free-tier budget; dated eval results
- `docs/PORTFOLIO.md`: what the project demonstrates, for hiring managers
- `docs/ROADMAP.md`: backlog and design philosophy (Spotify retrieval + Netflix curation)
- `docs/operations/monitoring.md`: incident runbook, neuron-budget checks
- `apps/ingest/src/seed/CRITERIA.md`: inclusion policy
- `docs/API.md`, `docs/INGEST_API.md`: endpoint references
- `.github/WORKFLOWS.md`: CI/CD triggers
