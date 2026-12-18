# Post-Week 3 Major Features

> **Archived 2026-12-17.** Superseded: see [docs/README.md](../README.md) for current docs.

All features listed below have been implemented, tested, and deployed to production (v1.0.0 through v1.9.0).

## Feature Inventory

### 1. Alias/Alternate-Title Layer (#154)
**PR:** [feat: add an alias/alternate-title layer](https://github.com/ramirez-ai-labs/latino-canon/pull/154)  
**Capability:** Fuzzy matching for misspellings, nicknames, Spanish variants  
**Impact:** Users can now find titles by:
- Common misspellings (e.g., "El Chavo" → "El Chavo del 8")
- Spanish titles searching in English (e.g., "La Bamba" → "La Bamba")
- Character names or alternate names
- Nicknames and informal references

**Status:** ✅ Merged, live in production

---

### 2. Country Filter (#150)
**PR:** [feat: surface a country filter](https://github.com/ramirez-ai-labs/latino-canon/pull/150)  
**Capability:** Distinguish Spain from Latin America in catalog  
**Impact:** Users can now:
- Filter results by country (Spain, Mexico, Argentina, etc.)
- Separate Spanish cinema from Latin American cinema
- Browse by regional origin
- Build curated regional collections

**Status:** ✅ Merged, live in production

---

### 3. UI Redesign (#147)
**PR:** [feat: redesign web UI with Tailwind CSS + shadcn-style components](https://github.com/ramirez-ai-labs/latino-canon/pull/147)  
**Capability:** Professional UI with Tailwind + component library  
**Changes:**
- Tailwind CSS for styling consistency
- shadcn-style component patterns (button, badge, skeleton, rail)
- Modern, responsive design
- Dark mode support
- Improved accessibility

**Status:** ✅ Merged, live in production

---

### 4. Homepage Explanation (#148)
**PR:** [feat: explain the site's purpose on the homepage](https://github.com/ramirez-ai-labs/latino-canon/pull/148)  
**Capability:** Clear value proposition on landing  
**Changes:**
- Replaced generic landing with mission statement
- Explains what Latino Canon is and why it exists
- Clarifies curation philosophy (not raw TMDB)
- Call-to-action to explore or contribute

**Status:** ✅ Merged, live in production

---

### 5. Validation Gates (#143, #144)
**PRs:**
- [fix: seed-sourced inclusion types should satisfy the review gate](https://github.com/ramirez-ai-labs/latino-canon/pull/143)
- [fix: El Chavo del 8's seed tmdbId pointed at Firefly (2002)](https://github.com/ramirez-ai-labs/latino-canon/pull/144)

**Capability:** Seed-sourced tags require review, TMDB ID verification  
**Changes:**
- Added validation gates for seed-sourced inclusion types
- TMDB ID verification to prevent mismatches
- Manual review requirement before approval
- Audit trail for all seeded additions

**Status:** ✅ Merged, live in production

---

### 6. OpenAPI Specification (#170)
**PR:** [feat: add OpenAPI 3.0 specification and documentation](https://github.com/ramirez-ai-labs/latino-canon/pull/170)  
**Capability:** Machine-readable API contract for integrators  
**Changes:**
- Complete OpenAPI 3.0 spec covering all endpoints
- Served at `GET /openapi.json` (zero runtime overhead)
- Swagger UI and ReDoc integration instructions
- Full API documentation with examples

**Status:** ✅ Merged, live in production

---

### 7. ESLint v9 Wiring (#169)
**PR:** [chore: wire ESLint to CI/CD pipeline](https://github.com/ramirez-ai-labs/latino-canon/pull/169)  
**Capability:** Type-aware linting across all workspaces  
**Changes:**
- ESLint v9 flat config with environment-specific rule strictness
- React/Next.js (web): relaxed rules for JSX and browser globals
- Cloudflare Workers (api/ingest): moderate strictness with Worker globals
- Core packages: strict TypeScript enforcement
- Integrated into CI/CD pipeline (`validate-pr.yml`)
- All workspace lint scripts active and enforced

**Status:** ✅ Merged, live in production

---

### 8. Curation Agent in the search UI (#178, #188)
Multi-step search with a visible reasoning trail, for signals plain search can't act on:
director gender, lead-actor gender ("female lead", #199), and tone. Rate-limited (10/min/IP).

### 9. Genre and content-advisory facets (#206, #207)
TMDB genres backfilled onto every title; a `general`/`mature` content advisory classified by
the 8B model. Both are search filters and keyword-searchable.

### 10. UI redesign, phases 1–3 (#195, #196, #202)
Design system and home page; search animations and agent reasoning; title detail, collections
and catalog pages. See [DESIGN_SYSTEM_ROADMAP.md](DESIGN_SYSTEM_ROADMAP.md).

### 11. Search integrity and filter semantics (#213, #214, #215)
One embedding contract for every Vectorize writer; a keyword index that never keeps stale
text; filter-only queries list what matches; inferred filters re-rank instead of excluding.

### 12. Evals that measure something (#216, #217, #219)
Groundedness judge that sees each source's real text (v3, 70B); blurb citations as footnotes;
retrieval eval after every api deploy with per-category scores on the Eval page.

---

## Summary

| Feature | PR | Status | Deployment |
|---------|----|---------|----|
| Alias layer | #154 | ✅ Complete | v1.0.0 |
| Country filter | #150 | ✅ Complete | v1.0.0 |
| UI Redesign | #147 | ✅ Complete | v1.0.0 |
| Homepage | #148 | ✅ Complete | v1.0.0 |
| Validation gates | #143, #144 | ✅ Complete | v1.0.0 |
| OpenAPI spec | #170 | ✅ Complete | v1.0.0 |
| ESLint wiring | #169 | ✅ Complete | v1.0.0 |
| Curation agent in UI | #178, #188, #199 | ✅ Complete | v1.2.0 |
| Genre + content advisory | #206, #207 | ✅ Complete | v1.2.0 |
| UI redesign phases 1–3 | #195, #196, #202 | ✅ Complete | v1.2.0 |
| Search integrity + filter semantics | #213–#215 | ✅ Complete | v1.2.0 |
| Valid groundedness eval | #216, #217 | ✅ Complete | v1.2.0 |
| Retrieval eval after every deploy | #219 | ✅ Complete | v1.2.0 |
| ~~Admin rebuild-vectorize endpoint~~ | #222 | Removed - unauthenticated duplicate of the ingest worker's `POST /rebuild-vectors` | - |
| Search budget guards: cache-first, 30/min per-client rate limit, `degraded` keyword fallback; admin route removed | #236 | ✅ Complete | v1.3.0 |
| Error and not-found pages, 429 handling, per-title metadata (web) | #239 | ✅ Complete | v1.3.0 |
| Ingest guards: ±2-year and title-resemblance checks on every TMDB match | #238, #243 | ✅ Complete | v1.3.0 |
| Seed validation in CI: duplicates, missing pins, silently dropped entries | #238, #241 | ✅ Complete | v1.3.0 |
| Wrong-film cleanup: 28 re-pins, 14 production deletions | #244, #245 | ✅ Complete | v1.3.0 |
| Daily ingest queue (`GET /queue`, 15/day); nightly retry skips re-pinned jobs | #249, #256 | ✅ Complete | v1.3.0 |
| Re-baselinable retrieval gate (`rebaseline` input, catalog size recorded) | #256 | ✅ Complete | v1.3.0 |
| Title ids capped at Vectorize's 64-byte limit | #257 | ✅ Complete | v1.3.0 |
| Exact-title rule: a query naming a title ranks it first | #258 | ✅ Complete | v1.3.0 |
| Blurb gate: sourced-facts prompt, OMDb awards source, v3 judge auto-approval, citation-style checks | #261–#263 | ✅ Complete | v1.3.0 |
| SDLC hardening: weekly dependency audit, migration-aware ingest deploys, lint warning caps | #264 | ✅ Complete | v1.3.0 |
| `GET /titles/:id/similar` (Vectorize query-by-id, no neurons) and "More like this" on title pages | #266 | ✅ Complete | v1.4.0 |
| Remote MCP server (`apps/mcp`): search, get title, similar, curate for any MCP client; structured output, DNS-rebinding host check, live smoke test on deploy | #267, #269 | ✅ Complete | v1.4.0 |
| Eval page leads with findings: headline tiles, retrieval trend with the deploy gate, weakest query types, why blurbs fail, titles to fix | #271, #272 | ✅ Complete | v1.5.0 |
| Spanish golden set 8 → 28 queries, tagged by failure mode (original titles, native plots, people) | #274 | ✅ Complete | v1.5.0 |
| Blurb regeneration (`POST /regenerate-blurbs`): rewrites replace old blurbs only when they pass the gate | #275 | ✅ Complete | v1.5.0 |
| Cartelera identity: festival-program design, paper and ink by default, Filmoteca dark mode on a toggle | #273, #276 | ✅ Complete (step 1 of 4) | v1.5.0 |
| About page colophon: release edition, live catalog and eval numbers, MCP link; About copy corrected (6 inclusion types, judge approval) | #278 | ✅ Complete | v1.5.1 |
| Daily blurb-gate record (`GET /eval-runs/blurb-gate`, chart), golden-set-aware search trend, duplicate-migration guard | #280 | ✅ Complete | v1.6.0 |
| Web smoke test after every deploy: pages, 404, About edition, both themes | #281 | ✅ Complete | v1.6.0 |
| Evals page in plain language: metric explanations, plain search-type names, glossary | #282, #283 | ✅ Complete | v1.6.0 |
| Search on the user's own words, EN/ES stopwords, dual keyword lists (genre/era/kind 0.564 → 0.764) | #284 | ✅ Complete | v1.6.0 |
| MCP server answers GET/DELETE with 405 (spec), so Claude Code and Desktop connect | #285 | ✅ Complete | v1.6.0 |
| README: what this project demonstrates (AI, ML, data science, architecture, DevOps) | #286 | ✅ Complete | v1.6.0 |
| LLM JSON replies with unescaped quotes repaired before parsing (a quoted nickname had left a title without a blurb) | #296 | ✅ Complete | v1.7.0 |
| MCP tool-selection eval: 30 requests scored on the tool and arguments a model picks from the live server's instructions (30/30 on the first run) | #299 | ✅ Complete | v1.7.0 |
| Search filters built from the catalog (`GET /titles/facets`): every canon country and decade, A-Z; country options scoped to the US, Spain and Latin America | #300, #301 | ✅ Complete | v1.7.0 |
| Workers AI budget rule enforced in code (`ai_budget_claims`, `GET /budget`, `POST /budget/claim`); overrides need a written reason | #303 | ✅ Complete | v1.7.0 |
| Evals page as a summary strip and four tabs, an intro, and tiles that say whether each number meets its target | #305–#307 | ✅ Complete | v1.7.0 |
| MCP tools accept numbers sent as text and a filter without a query; off-topic rule in the server instructions | #308 | ✅ Complete | v1.7.0 |
| Security upgrade: vitest 4, vite 7, vitest-pool-workers 0.22, workers-types 5, brace-expansion overrides; all 49 open Dependabot alerts closed | #310 | ✅ Complete | v1.7.0 |
| Daily blurb regeneration (`regenerate-blurbs.yml`): 20 a day, dry run first, skips when nothing is due | #312 | ✅ Complete | v1.7.0 |
| Cron heartbeat: `Promise.allSettled`, a `cron_runs` row per run, `GET /cron` | #313 | ✅ Complete | v1.7.0 |
| MCP tool-selection eval with 11 hard cases written to fail a careless model, and a second model scored on the same set | #315 | ✅ Complete | v1.8.0 |
| Curation eval: the agent's picks checked against each request's hard constraints from catalog metadata, no judge (v1 baseline precision@5 0.52) | #319 | ✅ Complete | v1.8.0 |
| Agentic curation v2, a model that chooses its tools, behind `CURATE_AGENT` (default `v1`) until the curation eval's gate passes | #318, #320 | ✅ Built, not live | v1.8.0 |
| Every cited source links to where it came from; TMDB credited | #328 | ✅ Complete | v1.8.0 |
| Production countries named on title pages, with what they mean (financing, not heritage) | #329 | ✅ Complete | v1.8.0 |
| Where to watch: a link to TMDB's watch page, or a note that it isn't available | #334 | ✅ Complete | v1.8.0 |
| Short films labeled in search results, title pages and MCP output | #338 | ✅ Complete | v1.8.0 |
| Browse sort options and a release-year filter | #342, #344 | ✅ Complete | v1.8.0 |
| Every approved blurb passes the gate's checks: editor rewrites for held, uncited and series-called-film blurbs; the blurb prompt names the work's kind, and the gate holds a series or special called a film | #345, #346, #369, #371, #372 | ✅ Complete | v1.8.0 |
| Catalog growth: 337 → 493 live titles, including 11 restored after incident 9 | #321–#362 | ✅ Complete | v1.8.0 |
| README and runbook ready for the Latino AI Summit talk: Try it section, Suggest a title issue template, incidents 9 and 10 | #367, #370, #373 | ✅ Complete | v1.8.0 |
| Streaming-style site: poster-first cards, TMDB backdrops, billboard, numbered Core Canon row, landscape rows, Papel Picado identity | #377–#383, #392 | ✅ Complete | v1.9.0 |
| How AI works page: every AI job, live search and fact-check demos, three real incidents, the 10-minute audit | #385, #388, #399 | ✅ Complete | v1.9.0 |
| Home rows lead with editors' picks and rotate daily; model tags below the display threshold leave collections | #398 | ✅ Complete | v1.9.0 |
| D1 row-read outage fixed: credit and created_at indexes, per-isolate collection and title caches | #394, #398 | ✅ Complete | v1.9.0 |
| 104-query golden set with conversational searches; unsupported inferred filters at half weight | #389, #396 | ✅ Complete | v1.9.0 |
| Latin American cinema expansion: 219 → 331 seed titles | #226–#253 | ✅ Merged; ingesting via the queue (279 live at release) | v1.3.0 |

**All features including the two v1.0.0 nice-to-haves (OpenAPI + ESLint) are production-ready and live.**

## Testing

Each feature has been:
- ✅ Implemented end-to-end
- ✅ Tested against production data (219 titles at v1.2.0; 279 at v1.3.0)
- ✅ Reviewed in PR
- ✅ Deployed to production
- ✅ Verified live at [latino-canon-web.ai-builders-studio-latinx.workers.dev](https://latino-canon-web.ai-builders-studio-latinx.workers.dev)

---

**As of v1.0.0 (September 21, 2026):** All major features including post-Week 3 items and v1.0.0 nice-to-haves
(OpenAPI specification + ESLint integration) are complete, tested, and live in production.
