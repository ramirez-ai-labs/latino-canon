# What Latino Canon demonstrates

*For hiring managers, recruiters and engineers sizing up the work.* Each row is a skill, where it
shows in the code, and the number it moved. Every claim links to the code or the PR behind it.
The live product is at [latino-canon-web.ai-builders-studio-latinx.workers.dev](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/),
its test results are on the [Evals page](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/eval),
and [How AI works here](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/how-ai-works)
shows each AI job running live.

A production system built end to end: a four-Worker architecture, a retrieval stack gated by
evals on every deploy, and an LLM pipeline whose output is judged before anyone sees it,
running at **$0/month** on a 10,000-neuron daily AI budget. Each claim below links to the code
or PR that shows it, with the number it moved.

## AI engineering

| Skill | Where it shows | Result |
|---|---|---|
| **Hybrid retrieval (RAG)** | BM25 over D1 FTS5 + `bge-m3` embeddings in Vectorize, fused with weighted reciprocal rank fusion ([hybrid.ts](../apps/api/src/search/hybrid.ts)) | recall@5 **0.867**, recall@10 **0.920** on a 104-query golden set (2026-12-19) |
| **LLM query understanding, with guardrails** | The LLM extracts filters only; inferred filters re-rank, explicit ones exclude ([run-search.ts](../apps/api/src/search/run-search.ts)); retrieval runs on the user's own words [#215](https://github.com/ramirez-ai-labs/latino-canon/pull/215), [#284](https://github.com/ramirez-ai-labs/latino-canon/pull/284) | recall@5 0.680 → **0.806** after one wrong filter guess stopped excluding answers; genre/era/kind queries **0.564 → 0.764** |
| **Grounded generation with citations** | "Why it matters" notes written only from supplied sources, citing them inline; OMDb awards as a source ([prompts.ts](../packages/core/src/prompts.ts), [blurb-sources.ts](../packages/core/src/blurb-sources.ts)) | Every note shows the sources behind its claims |
| **LLM-as-judge, versioned** | A 70B groundedness judge frozen at v3; runs from before it saw source text are kept and labeled invalid ([run-groundedness.ts](../packages/eval/src/run-groundedness.ts)) | Scores only compare within a judge version; the record is corrected, never deleted |
| **Eval-gated generation** | The same judge gates every new note at ingest, plus a deterministic citation check for what the judge misses ([groundedness.ts](../packages/core/src/groundedness.ts)) [#261](https://github.com/ramirez-ai-labs/latino-canon/pull/261)–[#263](https://github.com/ramirez-ai-labs/latino-canon/pull/263) | Daily auto-approval **33% → 87%** after the prompt and citation fixes |
| **Safe regeneration** | Old notes are rewritten, and a rewrite replaces one only if it passes the gate ([blurb-regen.ts](../apps/ingest/src/blurb-regen.ts)) [#275](https://github.com/ramirez-ai-labs/latino-canon/pull/275) | A visible note is never swapped for a worse one |
| **MCP server** | A remote, stateless Streamable HTTP server with four read-only tools, typed structured output, and DNS-rebinding protection ([apps/mcp](../apps/mcp)) [#267](https://github.com/ramirez-ai-labs/latino-canon/pull/267), [#285](https://github.com/ramirez-ai-labs/latino-canon/pull/285) | Works in Claude Desktop, Claude Code and the MCP Inspector; no model or API key on the server |
| **Tool-use eval for the MCP server** | A model gets only what the live server tells every assistant (instructions + `tools/list`) and must call the right tool with the right arguments, or none; 41 cases, 11 written to trip a model up (a film set in the 1940s is not a 1940s film), scored on tool, schema-valid arguments, and no filter nobody asked for ([mcp-tools.ts](../packages/eval/src/mcp-tools.ts)) | The first run scored 30/30, so it couldn't fail; the hard cases fix that, and a second model (Llama 4 Scout) is scored on the same set |
| **Agent with a visible reasoning trail** | The curation agent: intent → hybrid search → LLM tone scoring → re-rank ([curation-agent.ts](../apps/api/src/agents/curation-agent.ts)) | Every step logged and shown to the user |
| **Bilingual search** | Multilingual embeddings, English/Spanish stopwords in keyword search, a Spanish golden set tagged by failure mode [#274](https://github.com/ramirez-ai-labs/latino-canon/pull/274), [#284](https://github.com/ramirez-ai-labs/latino-canon/pull/284) | Spanish recall@5 measured on 28 queries, not 8 |
| **AI cost engineering** | Cache-first search, per-client rate limits, a keyword fallback when the AI budget runs out, and zero-neuron features by design (`/similar`, MCP reads) [#236](https://github.com/ramirez-ai-labs/latino-canon/pull/236), [#266](https://github.com/ramirez-ai-labs/latino-canon/pull/266) | **$0/month**; every AI call has a measured cost |

## Machine learning

| Skill | Where it shows | Result |
|---|---|---|
| **Embeddings and vector search** | 1024-dim `bge-m3` vectors with filterable metadata, and one shared embedding contract after three copies once drifted ([embedding.ts](../packages/core/src/embedding.ts)) | Filtered semantic search restored after a metadata wipe (incident 4) |
| **Zero-shot classification with human review** | A 70B classifier assigns six inclusion types and themes with confidences; low-confidence results go to a review queue; tag precedence is editor > seed > model | The classifier's output is visible, labeled and correctable |
| **Rank fusion tuning** | RRF weights tuned by offline replay against the golden set ([hybrid.ts](../apps/api/src/search/hybrid.ts)) | `[2,1]` lexical:semantic lifted recall@5 0.799 → 0.816 with no newly broken queries |
| **Threshold calibration from data** | The semantic score floor (a recall@10 trade-off), the `/similar` floor from live score distributions, and the judge's 1.0 bar from its coarse score steps | Each threshold's reasoning is documented in the code |
| **Model selection by task** | 8B for query rewriting, content advisory and tone; 70B for classification, notes and the judge. The judge moved to 70B when the 8B one flipped scores between identical runs | Cost spent where accuracy matters |

## Data science

| Skill | Where it shows | Result |
|---|---|---|
| **Metric design** | recall@k, precision@k, MRR and nDCG@10, overall and by query type ([metrics.ts](../packages/eval/src/metrics.ts)) | Every ranking change ships with before/after numbers |
| **Golden-set curation** | 104 queries with answers checked against the live catalog, grouped by type, the Spanish ones tagged by failure mode; stale answers audited ([queries.jsonl](../packages/eval/src/datasets/queries.jsonl)) | Two queries whose ceiling was capped by a deleted film, found and fixed |
| **Experiment design** | Variants measured on non-live preview deployments before merge, with trade-offs published and confounders recorded (catalog size per run) [#284](https://github.com/ramirez-ai-labs/latino-canon/pull/284) | Of three variants, the first scored *worse* (0.780); diagnosing why produced the one that shipped |
| **Error analysis** | Judge failures grouped by pattern; retrieval misses per query and type ([eval-insights.ts](../apps/web/src/lib/eval-insights.ts)) | Found that 115 of 131 failing notes shared one unsupported sentence, which pointed the fix at the prompt |
| **Data quality and entity resolution** | TMDB matches checked by year (±2) and title similarity (bigram Dice) [#238](https://github.com/ramirez-ai-labs/latino-canon/pull/238), [#243](https://github.com/ramirez-ai-labs/latino-canon/pull/243); a seed audit [#244](https://github.com/ramirez-ai-labs/latino-canon/pull/244), [#245](https://github.com/ramirez-ai-labs/latino-canon/pull/245) | 28 wrong matches re-pinned, 14 wrong films removed from production |
| **Operationalizing a fuzzy concept** | "Latino-focused" defined as six explicit inclusion types with written criteria and past rulings ([CRITERIA.md](../apps/ingest/src/seed/CRITERIA.md)) | A taxonomy people can read, apply and argue with |
| **Data visualization** | The Evals page: trend and stacked-bar charts with colors checked by a colorblind-safety validator, a table view for each chart, and plain-language explanations [#272](https://github.com/ramirez-ai-labs/latino-canon/pull/272), [#282](https://github.com/ramirez-ai-labs/latino-canon/pull/282) | Built for readers new to evals as well as experts |

## Software engineering and architecture

| Skill | Where it shows | Result |
|---|---|---|
| **Service architecture** | Four Cloudflare Workers (web, api, ingest, mcp) joined by private service bindings, with shared types, schemas and prompts in `packages/core` | Each deploys independently; one contract across all four |
| **Durable pipelines** | Ingest as a Cloudflare Workflow with retried, idempotent steps, fed by a daily queue ([workflow.ts](../apps/ingest/src/workflow.ts), [ingest-queue.ts](../apps/ingest/src/ingest-queue.ts)) [#249](https://github.com/ramirez-ai-labs/latino-canon/pull/249) | Ingest volume fixed at 15 titles a day, however many PRs merge |
| **Resilience** | A keyword fallback when embeddings fail, a cache keyed by deployed version, degraded results never cached | Search keeps working when the AI budget runs out |
| **Security** | Admin operations only on the ingest worker behind a token, with a test that fails if an admin route returns to the public API; per-client rate limits; MCP host validation | An unauthenticated admin route that shipped twice now can't ship again |
| **Testing** | Worker tests against real local D1/KV/R2, fakes for Workers AI and Vectorize, a red-then-green regression test for each incident | ~380 tests across api, ingest, mcp, core and eval |
| **API design** | A typed REST API with an OpenAPI spec and Swagger UI, zod validation, and structured MCP tool schemas | [Public API docs](https://latino-canon-api.ai-builders-studio-latinx.workers.dev/docs) |
| **Frontend and design systems** | Next.js 15 on Workers; the Cartelera identity with runtime light/dark tokens chosen from three documented directions ([IDENTITY_DIRECTIONS.md](design/IDENTITY_DIRECTIONS.md)) [#276](https://github.com/ramirez-ai-labs/latino-canon/pull/276) | WCAG AA contrast in both themes |

## DevOps and platform engineering

| Skill | Where it shows | Result |
|---|---|---|
| **CI** | Every PR: lint with warning caps, typecheck, tests, the web build, seed validation, and a dependency audit ([validate-pr.yml](../.github/workflows/validate-pr.yml)) | A merge that silently dropped seven titles is now caught in CI |
| **CD with verification** | Path-scoped deploys; migrations applied first, and the ingest deploy waits for them; every deploy checks itself live: a retrieval eval gate, an MCP client smoke test, a web smoke test [#264](https://github.com/ramirez-ai-labs/latino-canon/pull/264), [#281](https://github.com/ramirez-ai-labs/latino-canon/pull/281) | Each deploy proves it works, not just that it built |
| **Evaluate before merge** | Ranking changes measured on a non-live Worker version (`wrangler versions upload`) against the live baseline [#284](https://github.com/ramirez-ai-labs/latino-canon/pull/284) | Regressions found before users see them |
| **Release management** | Semver releases with written highlights; the version shown in the product and reported by the MCP server | v1.0.0 → v1.9.0 |
| **Observability and incident response** | Structured JSON logs, AI Gateway, a daily blurb-gate chart, and a runbook built from eleven real incidents ([monitoring.md](operations/monitoring.md)) | Every incident has a cause, a fix and a guard |
| **Cost management (FinOps)** | Measured cost per AI job, and a daily budget rule for the account-wide limit | $0/month runtime with 493 titles live (2026-12-17) |
| **Supply chain** | A weekly `pnpm audit` in CI with targeted overrides ([security-audit.yml](../.github/workflows/security-audit.yml)) | All 49 open Dependabot alerts (7 critical) closed by one coordinated vitest/vite/pool-workers upgrade ([#310](https://github.com/ramirez-ai-labs/latino-canon/pull/310)); a new advisory fails the next PR |

## Where it stands

**v1.9.0.** v1.8.0 was a bigger canon you can check. v1.9.0 makes it one people can use and
understand. The site is streaming-style: a featured title on its backdrop, a numbered Core
Canon row and landscape rows (#377-#383), in its own Papel Picado identity (#392). A How AI
works page shows every AI job with a live search, a live fact-check, three real incidents
and a 10-minute audit anyone can run (#385, #388, #399). Home rows lead with editors' picks
and rotate daily instead of following popularity (#398). The golden set grew to 104
queries, with conversational plot and Spanish searches (#389, #396), and the first full
groundedness run on the rewritten catalog scored 0.988. A D1 row-read outage (incident 11)
was fixed with indexes and per-isolate caches (#394, #398). See the
[release notes](https://github.com/ramirez-ai-labs/latino-canon/releases/tag/latino-canon-v1.9.0).

**v1.8.0.** v1.7.0 made the system hold itself to its own rules. v1.8.0 is a bigger canon
you can check. The catalog grew from 337 to 493 titles, through festival lineups
(Sundance, SXSW, Venice, the SF Latino Film Festival) and eleven films restored after
their removal in September, nine of which never had bad data (incident 9 in the runbook). Every cited source now
links to where it came from (#328), and title pages say where to watch (#334), which
countries produced a title and what that means (#329), and when a title is a short
(#338). Browse gained sort options and a release-year filter (#342). Every approved
blurb passes the gate's checks: the last held blurbs were approved by an editor (#345, #346), and 44 live blurbs that called a series a film or made uncited claims were fixed,
with a check that holds the next one (#369, #371, #372). On the agent side, the MCP
tool-selection eval gained 11 hard cases written to fail a careless model (#315), a
curation eval set the v1 baseline at precision@5 0.52 (#319), and agentic curation v2
is built behind a flag until it clears that gate (#320) (see the
[release notes](https://github.com/ramirez-ai-labs/latino-canon/releases/tag/latino-canon-v1.8.0)). See [docs/ROADMAP.md](ROADMAP.md) for the design philosophy behind
what's built vs. what's next, and a prioritized backlog. See [docs/operations/monitoring.md](operations/monitoring.md)
for how to operate this in production: resource names, AI Gateway/neuron-budget checks, and an
incident response runbook built around eleven real production incidents. See [archive/FEATURES_COMPLETED.md](archive/FEATURES_COMPLETED.md)
for a summary of all shipped features.
