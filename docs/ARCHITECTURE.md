# Architecture

*For developers.* How the four Workers fit together, why each piece of the stack was chosen, how
"Latino-focused" is modeled, and where things live in the repo. Setup and deploys are in
[DEVELOPMENT.md](DEVELOPMENT.md); the AI budget in [operations/BUDGET.md](operations/BUDGET.md).

## Why this stack

| Concern | Choice | Why it's the right default (and free-tier safe) |
|---|---|---|
| Compute | **Cloudflare Workers** | 100k req/day free. One runtime for app, API, and pipelines, with no cold-start tax, no separate Python host. |
| Frontend | **Next.js 15 (App Router) on Workers via [OpenNext](https://opennext.js.org/cloudflare)**, React 19, Tailwind 4 | Server components for SEO on title pages; Cloudflare's currently-recommended Next path (not `next-on-pages`). UI primitives are CVA + lucide icons, no component-library dependency. |
| API | **Hono on Workers** | Tiny, typed, fast router. Kept as its own worker so "AI services" is a real boundary: independently deployable and observable. `web` calls it over a **service binding** (no public round-trip). |
| Relational data | **D1 (SQLite)** | 500 MB / 5M row-reads per day free. Holds titles, people, credits, tags, blurbs, collections. |
| Lexical search | **D1 FTS5** | BM25 full-text ranking built into D1, so there's no separate Meilisearch/Elastic host to pay for. |
| Semantic search | **Vectorize** | Managed vector DB, free tier covers this corpus size. `bge-m3` embeddings (1024-dim, **multilingual**: EN + ES synopses). |
| Hybrid ranking | **Reciprocal Rank Fusion in the Worker** | Combine BM25 + cosine lists deterministically. No reranker service. |
| LLM inference | **Workers AI** | Runtime path (query rewriting) and offline path (classification, blurb generation) both run on Workers AI (10k neurons/day free). No closed-model provider; the deployed app costs $0. |
| LLM observability | **AI Gateway** | Free. Caching, logging, and per-request metadata in front of Workers AI. |
| Async pipelines | **Workflows + Cron Triggers** | Queues require Workers Paid; Workflows are free-tier eligible and give durable, retriable multi-step ingestion. |
| Object storage | **R2** | 10 GB free, zero egress. Ingest caches posters there and the api serves them from `/posters`, so we don't hot-link TMDB. |
| Cache | **KV** | Search and curation-agent result caches (checked before any AI call), plus the agent's per-client and daily call counters. |
| Abuse / cost control | **Rate Limiting binding** | 30 requests/min per client on `/search`, in front of every AI call. No KV writes per request (the free tier allows 1,000/day). |
| Agent | **Curation agent (`/agents/curate`)** | A fixed 4-step pipeline - extract intent, one hybrid search, score a small pool by tone (the one LLM step), re-rank - with a visible reasoning trail. |
| Agent access | **Remote MCP server (`apps/mcp`)** | Four read-only tools (search, get title, similar, curate) any MCP client can call - claude.ai, Claude Code, ChatGPT, Cursor. Stateless and authless; the client brings the model, so no API key and no closed-model dependency. |
| Eval | **`packages/eval`** | Recall@k / MRR / nDCG@10 for retrieval; LLM-as-judge groundedness for blurbs. Runs in CI; the retrieval eval gates every api deploy. |
| Tooling | **pnpm 10 + Turborepo, TypeScript 5.9, Vitest** | Workers suites run on real local D1/KV/R2 via `@cloudflare/vitest-pool-workers`. Node ≥ 22. |

**Everything above is Cloudflare free tier, with no paid or closed-model dependency.**

## Architecture

```
                        ┌─────────────────────────────────────────────┐
   Browser ──────────►  │  apps/web   Next.js 15 / OpenNext (Workers) │
                        │  - landing / browse / search / title pages  │
                        └───────────────┬─────────────────────────────┘
   MCP clients ──► apps/mcp (Workers) ──┤ service binding (env.API)
                        ┌───────────────▼─────────────────────────────┐
                        │  apps/api   Hono (Workers)                  │
                        │  GET /search   hybrid | lexical | semantic  │
                        │    cache → rate limit → exact-title pin →   │
                        │    rewrite → BM25 + vector → RRF            │
                        │  POST /agents/curate   (curation agent)     │
                        │  GET /titles/:id   GET /collections/:slug   │
                        │  GET /posters   GET /eval-runs   GET /docs  │
                        │  POST /feedback                             │
                        └──┬─────────┬──────────┬─────────┬───────────┘
                           │         │          │         │
                     ┌─────▼──┐ ┌────▼────┐ ┌───▼───┐ ┌───▼────────┐
                     │  D1    │ │Vectorize│ │  KV   │ │ Workers AI │
                     │ +FTS5  │ │ bge-m3  │ │ cache │ │  / AI GW   │
                     └────────┘ └─────────┘ └───────┘ └────────────┘
                                  R2 (posters) · Rate Limiting binding
                           ▲
                           │ writes
                ┌──────────┴───────────────────────────────────────┐
                │  apps/ingest   Workflow + Cron (Workers)         │
                │  cron 08:00 UTC: daily queue, 15 seed entries    │
                │  resolve (TMDB) → fetch (TMDB/OMDb) → normalize  │
                │  → D1 → classify (inclusion_type + themes)       │
                │  → embed → Vectorize → blurb                     │
                │  → human-review queue (ingest_jobs)              │
                │  admin endpoints behind INGEST_ADMIN_TOKEN       │
                └──────────────────────────────────────────────────┘

   packages/core   types · zod schemas · taxonomy · RRF · prompts · LLM provider
   packages/eval   retrieval metrics · groundedness judge · golden query set
```

### Use it from an AI assistant (MCP)

The canon is also a remote MCP server, so Claude, ChatGPT or Cursor can search it and quote its sourced
notes inside a conversation:

```
https://latino-canon-mcp.ai-builders-studio-latinx.workers.dev/mcp
```

In claude.ai: Settings → Connectors → **Add custom connector**, paste the URL, no authentication. In Claude
Code: `claude mcp add --transport http latino-canon <url>`. Tools, design and costs are in
[docs/MCP.md](MCP.md).

## The core modeling problem

"Latino-focused" is not a genre tag; it needs an explicit, defensible operationalization.
`packages/core/src/taxonomy.ts` defines it:

| `inclusion_type` | Meaning | Example |
|---|---|---|
| `led_by` | Latino director / showrunner in creative control | *Real Women Have Curves* (Patricia Cardoso) |
| `created_by` | Latino writer(s) / creator(s) of the work | *One Day at a Time* (Gloria Calderón Kellett) |
| `about_community` | Centers Latino characters / experience regardless of authorship | *Coco* |
| `breakthrough` | A "first": representation, award, box office milestone | *Selena* |
| `starring` | A Latino actor holds the lead or title role | *No Manches Frida* (Martha Higareda) |
| `produced_by` | A Latino producer held significant creative or executive control | *Suárez* (Wilmer Valderrama) |

The full policy, with edge cases and past rulings, is `apps/ingest/src/seed/CRITERIA.md`.
Every title carries ≥1 `inclusion_type` tag plus theme tags. The classifier produces
these with a confidence score (`source = 'model'`); an editor can override
(`source = 'editor'`); seed titles are trusted (`source = 'seed'`). The UI shows the tag
on the card, since it's the visible output of the model.

## Repo layout

```
apps/
  web/        Next.js 15 + OpenNext  → Workers
  api/        Hono API + search + AI services  → Workers
  ingest/     Workflow + Cron ingestion pipeline  → Workers
  mcp/        Remote MCP server: search, titles, similar, curate  → Workers
packages/
  core/       shared types, zod schemas, taxonomy, RRF, prompts, LLM provider abstraction
  eval/       retrieval + groundedness evaluation harness
infra/
  README.md   resource creation commands (D1, Vectorize, KV, R2, AI Gateway)
scripts/      infra-create.ts (creates the resources, writes ids into wrangler.jsonc)
docs/         API and ingest references, ROADMAP, operations/monitoring runbook
.github/workflows/   PR validation, per-worker deploys, evals, release
```

## Implementation notes

The ingest resolve → fetch → normalize → persist → classify → embed → blurb path
is implemented and has been run end-to-end against live TMDB/OMDb and a deployed
Workflow. 493 titles are live in production D1/Vectorize (2026-12-17) (ingested, classified,
embedded, blurbed), not just covered by fixture tests. The Latin American cinema backlog
drained on 2026-09-29; new seed entries go live at up to 15 a day, and `GET /queue` shows
anything held.

`GET /titles/:id` hydrates the full `Title` (metadata + credits + tags + approved
blurb, with each source's cited id and text) from D1 rather than returning a raw row, and poster images are served from R2
via a dedicated `/posters` route (`apps/api/src/routes/titles.ts`,
`apps/api/src/routes/posters.ts`).

Other open scaffold items: `semantic.ts`'s minimum score floor (`MIN_SEMANTIC_SCORE
= 0.35`) is still a hand-picked heuristic, tested at 0.45 against the 62-query
golden set and deliberately kept at 0.35 (a real recall@5-vs-recall@10 trade-off,
not a clean win). `/titles/:id/similar` queries Vectorize by the title's own stored
vector (no model call) and powers "More like this" on title pages. Classify and blurb calls live in `apps/ingest/src/ai.ts`, calling
Workers AI directly; the api's `LlmClient` abstraction serves the runtime calls (query
rewrite, the curation agent's tone scoring).

The nightly cron's retry/refresh logic (`apps/ingest/src/maintenance.ts`) is now
implemented for real: `retryErroredJobs` replays the exact `IngestParams` stored on
the job row at creation time (never guesses them from `title_ref`, which is
exactly what corrupted an unrelated title once; see
[monitoring.md](operations/monitoring.md#2-stuck-ingest-jobs-behind-a-retry-mechanism-that-doesnt-retry)),
and `refreshPopularity` re-fetches TMDB popularity for titles stale by 30+ days.
