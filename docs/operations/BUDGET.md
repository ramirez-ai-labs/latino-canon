# Free-tier budget and the Workers AI neuron limit

*For anyone running a job that calls Workers AI.* The enforced daily rule lives in
`apps/ingest/src/budget.ts`; the incident runbook is [monitoring.md](monitoring.md).

## Free-tier budget (rough, verify against current docs)

| Resource | Free/day | This project's expected load |
|---|---|---|
| Workers requests | 100,000 | search + page views |
| Workers AI neurons | 10,000 | live search ~0.5–0.7k/day; ingest queue ~3k/day; evals below (measured 2026-09-24/25) |
| D1 rows read | 5,000,000 | every page view and search; ran out on 2026-12-17 (see below) |
| D1 rows written | 100,000 | ingestion + feedback |
| Vectorize queried dims | 30M/mo | 1024 dims × topK 20 × queries |
| KV reads | 100,000 | cache hits |

Runtime cost target: **$0**, including ingestion: no paid or closed-model dependency
anywhere in the stack.

### The Workers AI neuron budget is account-wide, and ingestion can blow it

This actually happened: growing the catalog from 16 to ~85 titles in one session (plus a
~60-title `force:true` re-ingest run to recover from an unrelated incident) burned
**11.18k of the account's 10k daily neuron cap** on `classify`/`blurb` alone; both run
on `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, the most expensive model this project
uses, twice per title. That one pipeline was ~98% of the day's entire usage.

Two things worth being deliberate about going forward:

1. **The cap is per Cloudflare *account*, not per Worker or per project.** If other
   Workers projects share this account (they do here: this account also runs
   unrelated projects with their own Workers AI usage), their usage counts against
   the same daily 10,000-neuron ceiling. `apps/ingest/scripts/lib/post-titles.ts`'s
   `BATCH = 4` with a 5s delay keeps any *single* ingest run from spiking neuron
   usage all at once, but it doesn't prevent the *cumulative* total across many
   batches in one day from crossing the account-wide cap, and nothing currently tracks
   that running total.
2. **Exhausting the cap doesn't just stall ingestion; it breaks live search.**
   `apps/api`'s hybrid/semantic search and query-rewrite both call Workers AI on
   every request. Once the account hits the cap, `GET /search` starts erroring for
   real users until the daily reset at **00:00 UTC**, not just new titles failing to
   classify.

Measured costs (2026-09-24, Workers AI analytics, `aiInferenceAdaptiveGroups`):

| Job | Model | Neurons |
|---|---|---|
| Live search (query rewrite + embedding) | 8B + bge-m3 | ~0.5–0.7k/day |
| Ingest classify + blurb + judge (daily queue, 15 titles) | 70B | ~3.2k/day (~200 per title + ~13 for the judge) |
| Groundedness eval, 212 blurbs | 70B | ~2.8k per run |
| Retrieval eval, 104 queries | 8B + bge-m3 | ~0.15k hybrid / ~0.4k all modes |
| MCP tool-selection eval, 41 cases | 70B | ~1.9k per run (30 cases measured 1,408 on 2026-09-29) |

Rules this project follows: besides the daily ingest queue, at most one 70B job
(blurb regeneration, a sampled judge run) per day, capped at ~2k, so the planned day stays
near 6k; a full groundedness run (~2.8k) waits for a day with no queue run; validate on a
sample before full runs; schedules are weekly, not nightly, unless a deploy triggers them.

Practical guidance: when growing the catalog by more than a handful of titles, spread
large batches across more than one day rather than running them all at once, and treat
"is there other Workers AI activity in this account today" as a real input before
running a big batch, not just this project's own ingest volume. If the catalog's
growth pace outgrows the free tier long-term, Workers AI's paid plan removes the daily
cap; that's a deliberate cost decision to make explicitly, not something to back into
by accident.

### D1 rows read is the second daily budget

D1's free tier allows 5M rows read a day, account-wide, reset at 00:00 UTC. On 2026-12-17
the site used it all and every catalog read failed until the reset
([monitoring.md, incident #11](monitoring.md#11-the-home-page-used-up-d1s-daily-row-reads-and-took-the-whole-site-down)).
Unlike neurons, it's spent by ordinary page views, not by AI jobs, and nothing in code
tracks it.

Measured on 2026-12-17, before the fix in #394 (`wrangler d1 insights --sort-by reads
--timePeriod 1d`):

| Query | Rows read that day | Runs | Rows per run |
|---|---|---|---|
| `hydrateCards` (title cards) | ~3.7M | ~1,300 | 3-6k |
| Lexical BM25 | 453k | 877 | ~520 |
| Country facets | 386k | 134 | ~2.9k |
| Recent titles (full scan, since indexed) | 206k | 253 | ~815 |

Added since: `keywordCoverage` runs once per uncached hybrid search and reads about 1.5k rows for
a six-word query (measured 2026-12-18). At a few hundred uncached searches a day that is under 10%
of the limit.

Rules: a page or query that reads the catalog on every view gets its rows per run checked
(`EXPLAIN QUERY PLAN` locally, `d1 insights` live) and a per-isolate cache before it ships.
Check `d1 insights` after any change to what the home page renders. Workers Paid ($5/mo)
lifts the limit; staying on the free tier was a deliberate choice on 2026-12-17.
