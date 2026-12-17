# Development: setup, tests, deploys

*For contributors.* Local setup, running the evals, CI and deploys, and adding a title.
The architecture is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Getting started

```bash
pnpm install
cp apps/ingest/.dev.vars.example apps/ingest/.dev.vars   # fill TMDB_API_KEY, OMDB_API_KEY
cp apps/api/.dev.vars.example apps/api/.dev.vars         # optional: local development overrides
cp apps/web/.dev.vars.example apps/web/.dev.vars         # optional: local development overrides
```

`TMDB_API_KEY` (free, [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api)) and
`OMDB_API_KEY` (free tier, [omdbapi.com/apikey.aspx](https://www.omdbapi.com/apikey.aspx)) are
only used by `apps/ingest`, in the resolve/fetch step of the Workflow. `wrangler dev` loads
`.dev.vars` automatically; for a deployed worker, set the same keys with
`wrangler secret put TMDB_API_KEY` (see [infra/README.md](../infra/README.md)) instead:
`.dev.vars` is gitignored and never used in production.

Create the Cloudflare resources (see [infra/README.md](../infra/README.md)):

```bash
pnpm infra:create        # d1 + vectorize + kv + r2 + ai-gateway, writes ids into wrangler.jsonc
pnpm --filter api db:migrate:local
pnpm --filter ingest seed        # loads apps/ingest/src/seed/canon.seed.json through the Workflow
```

Run everything locally:

```bash
pnpm dev                 # web :3000, api :8787, ingest :8788 (wrangler dev --remote for Workers AI)
```

Evaluate:

```bash
pnpm eval:retrieval      # Recall@k / MRR / nDCG@10 vs packages/eval/src/datasets/queries.jsonl,
                         # overall and per query type (known-item, person, plot, facet, spanish).
                         # Needs a running api with real data. MODES=hybrid runs one mode.
pnpm eval:groundedness   # 70B LLM judge checks each blurb's claims against its sources
                         # (needs CF_ACCOUNT_ID, CLOUDFLARE_API_TOKEN; ~2.8k neurons per run)
```

In CI, `.github/workflows/eval-retrieval.yml` runs the retrieval eval against the live api
after every api deploy (hybrid) and weekly (all modes), records it to `eval_runs`, and fails
when hybrid recall@5 drops more than 0.03 against the last passing run on the same golden
set. Each run records the catalog size. When a drop comes from new titles rather than a code
change - the ingest queue grows the catalog daily - re-run it from **Actions** with the
`rebaseline` input and a reason; that run becomes the new baseline, with the reason recorded. Groundedness runs are triggered by hand (`eval-groundedness.yml`), since each costs
about a quarter of the daily Workers AI allocation. Both histories are on the site's Eval page.

A narrower, CI-enforced version of the retrieval eval runs on every PR with zero setup:
`apps/api/src/search/lexical.eval.test.ts` seeds a small hand-authored fixture into a
local D1 instance and asserts recall@5 / MRR against it using the same
`packages/eval` metrics functions. It only proves the BM25 path (tokenizer, FTS query,
ranking) hasn't regressed, not retrieval quality against the real corpus, which needs
`pnpm eval:retrieval` against a deployed worker with real data.

Deploy:

```bash
pnpm --filter api deploy
pnpm --filter ingest deploy
pnpm --filter web deploy
pnpm --filter mcp deploy
```

All changes should go through a branch and pull request targeting `main`.
`.github/workflows/validate-pr.yml` runs the web build, typechecks every workspace
package, lints all code via ESLint (with environment-specific rule strictness), and runs
their test suites on every pull request, including a fixture-backed BM25 retrieval
regression test (`apps/api/src/search/lexical.eval.test.ts`) that exercises the real
`lexicalSearch` → `titles_fts` path and the same `packages/eval` metrics (recall@k, MRR)
used by `pnpm eval:retrieval`, entirely locally via `@cloudflare/vitest-pool-workers`:
no Cloudflare account or deployed data needed. Protect `main` in GitHub and require this
workflow to pass before merging.

After a pull request is merged, `.github/workflows/deploy-web.yml`,
`deploy-api.yml`, `deploy-ingest.yml` and `deploy-mcp.yml` each deploy their Worker from
Ubuntu. Each is scoped by `paths:` to its own `apps/<name>/**`, so only the Worker(s)
whose code actually changed redeploy; a change under `packages/core/**` (shared by all
four) redeploys all of them. `deploy-ingest.yml` waits for the same commit's api deploy
when the push adds a migration, and `deploy-mcp.yml` smoke-tests the live MCP server
(initialize, tools/list, two zero-neuron tool calls). `security-audit.yml` audits
production dependencies weekly and on lockfile PRs. `deploy-api.yml` also applies any pending D1
migrations (`wrangler d1 migrations apply --remote`, idempotent; already-applied
ones are skipped) before deploying, so a migration added under
`apps/api/migrations/` takes effect automatically on merge rather than needing a
manual follow-up step. That step runs with `continue-on-error`: a migration
failure still shows up as a failed job (so it doesn't go unnoticed), but can no
longer block the Worker from deploying, the way it did the first time this ran.
A successful api deploy then triggers the retrieval eval above, as a post-deploy
regression check (it can't block the deploy that triggered it). Each workflow can also
be started manually from **Actions**. Add these repository secrets in GitHub:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
```

`CLOUDFLARE_API_TOKEN` needs, at minimum: **Workers Scripts:Edit**, **D1:Edit**,
**Workers KV Storage:Edit**, **Workers R2 Storage:Edit**, and **Account
Settings:Read**. Cloudflare's built-in "Edit Cloudflare Workers" token template
covers the first and last by default but not D1; add D1:Edit explicitly, or the
migration step above will fail with a `7403` even though deploys still succeed
(exactly what happened when this was first set up).

Then merge a passing pull request, or run **Deploy web Worker** / **Deploy api
Worker** / **Deploy ingest Worker** manually.

Pull requests are labeled automatically by changed area and conventional title
prefix. Releases are created manually from **Actions -> Release** using the next
semantic version (current: `1.8.0`); the workflow creates a tag like
`latino-canon-v1.8.0`, generates release notes from merged PRs since the last tag,
and supports prereleases.

Adding a title to the canon is a normal PR: edit
`apps/ingest/src/seed/canon.seed.json` (see
[`apps/ingest/src/seed/CRITERIA.md`](../apps/ingest/src/seed/CRITERIA.md) for the
inclusion-type verification checklist first), open a PR, get it reviewed. Merging
doesn't ingest anything by itself: the ingest worker's daily cron (08:00 UTC) runs an
**ingest queue** (`apps/ingest/src/ingest-queue.ts`) that takes the next
`INGEST_QUEUE_PER_DAY` (15) pinned seed entries not yet live and starts their
Workflows, so ingest volume stays inside the neuron budget however many content PRs
merge in a day. A re-pinned entry counts as not live, so corrections drain the same way.
`GET /queue` on the ingest worker shows what's next and anything held (an entry whose
current pin already failed, which needs a human). `ingest-new-titles.yml` remains as a
manual override for ingesting new entries immediately.
