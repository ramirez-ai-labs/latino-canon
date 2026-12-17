# Latino Canon API Documentation

The Latino Canon API provides hybrid semantic + lexical search, in English and Spanish, over a curated catalog of Latino films and series (264 live, growing daily).

## Interactive Documentation

**🚀 [Open Swagger UI →](https://latino-canon-api.ai-builders-studio-latinx.workers.dev/docs)**

Self-hosted, interactive API explorer with request/response examples, filters, and live testing.

---

## OpenAPI Specification

The API is documented via **OpenAPI 3.0**:

**Live spec:** `https://latino-canon-api.ai-builders-studio-latinx.workers.dev/openapi.json`

**Health check:**
```bash
curl https://latino-canon-api.ai-builders-studio-latinx.workers.dev/healthz
```

### Alternative Documentation Viewers

**View in external Swagger UI:**
```
https://swagger.io/tools/swagger-ui/
```
Then paste: `https://latino-canon-api.ai-builders-studio-latinx.workers.dev/openapi.json`

**View in ReDoc:**
```
https://redoc.ly/
```
Paste the OpenAPI URL to view a beautiful API reference.

**Generate Client Code:**
Use [OpenAPI Generator](https://openapi-generator.tech/) to generate SDKs in TypeScript, Python, Go, etc.:

```bash
npx @openapitools/openapi-generator-cli generate \
  -i https://latino-canon-api.ai-builders-studio-latinx.workers.dev/openapi.json \
  -g typescript-fetch \
  -o ./generated-client
```

---

## Core Endpoints

### `GET /search`

**Hybrid search: BM25 keyword retrieval + `bge-m3` semantic retrieval, fused with Reciprocal Rank Fusion.**

**Parameters:**
- `q` (optional): free-text query, up to 200 characters, English or Spanish. Empty `q` lists titles in `sort` order (browse).
- `mode` (optional): `hybrid` (default), `lexical`, or `semantic`
- `limit` (optional): 1–51, default 50
- `offset` (optional): pagination offset
- `sort` (optional, browse only): `popular` (default; TMDB popularity, refreshed daily, so the order shifts), `added` (newest to the canon), `year` (release year, newest first), or `title` (A-Z). Ignored when `q` is set. Every order breaks ties by id, so pages never overlap. The site defaults to `added`.
- Filters (optional): `kind` (`film` | `series` | `special`), `decade` (e.g. `1990`), `yearFrom` / `yearTo` (release years, inclusive, either end open), `country` (ISO 3166-1 alpha-2), `theme`, `inclusionType`, `genre` (e.g. `Animation`, `Documentary`), `contentAdvisory` (`general`)

**How filters apply:**
- **Filters you pass as parameters always exclude** titles that don't match.
- A natural-language `q` is also read by an LLM that may **infer** filters ("animation films" → `genre=Animation`, `kind=film`). Inferred filters are applied according to what's left of the query:
  - **Only filters, no real content** ("animation films", "películas animadas"): the inferred filters exclude, and matching titles are listed by popularity. If that matches nothing, inferred filters are dropped one at a time (country and decade first, genre last).
  - **Real content** ("Lin-Manuel Miranda musical Washington Heights"): inferred filters only **boost** matching titles. A wrong guess can't exclude the right answer.
- `interpretation` in the response shows what the rewrite understood, which filters were applied, and `filterMode`: `"strict"` (excluded) or `"boost"` (re-ranked only).

**Example:**
```bash
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/search?q=animation+films&limit=10"
```

**Response (abridged):**
```json
{
  "query": "animation films",
  "mode": "hybrid",
  "interpretation": {
    "cleanedQuery": "films",
    "filters": { "kind": "film", "genre": "Animation" },
    "rationale": "The phrase specifies animation films...",
    "source": "llm",
    "filterMode": "strict"
  },
  "results": [
    {
      "id": "coco-2017",
      "kind": "film",
      "title": "Coco",
      "yearStart": 2017,
      "director": "Lee Unkrich",
      "blurbTeaser": "Coco is a film about a boy who dreams of becoming a musician...",
      "inclusionTypes": ["about_community", "breakthrough", "starring"],
      "themes": ["family", "identity"],
      "genres": ["Family", "Animation", "Music", "Adventure"],
      "contentAdvisory": "general",
      "score": 10.2
    }
  ],
  "tookMs": 145
}
```

Results are cached per deployed version of the API (a new deploy never serves results computed by the previous code).

In `hybrid` mode, a query that is a title's exact name - its title, original title or an
alias, ignoring case, accents and punctuation, optionally followed by the year
(`gloria 2013`) - returns that title first, and `interpretation` is `null` because the
query rewrite is skipped. Not applied in `lexical`/`semantic` modes or with explicit
filters.

If semantic retrieval is unavailable - most often because the account's daily Workers AI
budget has run out - search returns keyword-only results with `"degraded": true` instead of
failing. Degraded responses are never cached.

---

### `GET /titles/{id}`

**Full title: metadata, credits, tags with confidence, and the "why it matters" blurb with its sources.**

Each blurb source carries the `id` the blurb cites inline (`[s1]` = synopsis, `[d0]` = first director credit) and the `text` the blurb model was given, so every claim can be traced to its evidence.

`watch` says whether TMDB's watch-provider data (from JustWatch) lists any offer (stream, free, ads, rent or buy) in the US and in any country, and when that was checked. It's `null` until the title is first checked, which means unknown, not "nowhere". The site uses it to decide whether to link to TMDB's watch page (`https://www.themoviedb.org/{movie|tv}/{tmdbId}/watch?locale=US`); see `docs/design/WHERE_TO_WATCH.md`.

```json
"watch": { "us": false, "anywhere": true, "checkedAt": "2026-10-15T08:00:00.000Z" }
```

```bash
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/titles/coco-2017"
```

---

### `GET /titles/facets`

Every production country, decade and release year that at least one canon title has, with how many titles list each.
This returns every country TMDB lists, co-producers included; the site's country filter offers only the
canon's scope, the US, Spain and Latin America (`CANON_COUNTRIES` in `packages/core/src/facets.ts`).
The site builds its country filter (English names, A-Z) and "Released" filter from this: release ranges
newest first, a decade per option unless its newest years each hold 25+ titles, which get their own option
("2026", "2025", "2020–2024"; `releaseOptions` in `facets.ts`). That way
new titles from the ingest queue appear in the filters without a code change. It uses the same visibility
gate as search, so every option returns results. No Workers AI call; each isolate reuses the result for
5 minutes.

```json
{
  "countries": [{ "code": "BO", "count": 5 }, { "code": "MX", "count": 58 }],
  "decades": [{ "decade": 1930, "count": 1 }, { "decade": 2010, "count": 96 }],
  "years": [{ "year": 1931, "count": 1 }, { "year": 2026, "count": 56 }]
}
```

---

### `GET /titles/{id}/similar`

**Titles like this one, as search-result cards, most similar first.**

Queries Vectorize with the title's own stored vector (the bge-m3 embedding hybrid search uses), so no model call is made and it costs no Workers AI neurons. Neighbors scoring below 0.5 are dropped: title-to-title scores sit around 0.59–0.80 (*Coco* → *Encanto* 0.70), so the floor only removes genuine outliers. A title can therefore return fewer than `limit`, and one still being ingested returns none.

**Parameters:**
- `limit`: 1–12, default 6

```bash
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/titles/coco-2017/similar?limit=4"
```

Returns `{ "titleId": "coco-2017", "results": [TitleCard, ...] }`, or 404 for a title outside the canon.

---

### `GET /titles`

**List title ids.**

**Parameters:**
- `limit`: up to 10000, default 1000
- `hasBlurb=1`: only titles with an approved blurb (used by the groundedness eval)
- `recent=1`: most recently added titles

---

### `GET /collections` and `GET /collections/{slug}`

**Curated and smart collections.** Current slugs: `core-canon`, `border-stories`, `latina-directors`, `breakthrough-firsts`.

```bash
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/collections/core-canon"
```

---

### `POST /agents/curate`

**Curation agent: a multi-step search with a visible reasoning trail.** Handles signals plain `/search` can't: director gender, lead-actor gender, and tone ("lighter", "heavier").

```bash
curl -X POST "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/agents/curate" \
  -H "content-type: application/json" \
  -d '{"query": "films directed by women with a female lead", "limit": 5}'
```

Returns `topResults`, the `extractedIntent`, and a step-by-step `reasoning` array, plus `agentVersion` (`v1`
or `v2`). Two agents answer this endpoint, switched by the api's `CURATE_AGENT` variable (`v1` until the
curation eval's ship gate passes):

- **v1**, a fixed pipeline: rules and an 8B rewrite extract filters, one hybrid search, 8B tone scoring.
- **v2**, a model choosing tools ([design](design/AGENTIC_CURATION_V2.md)): Llama 3.3 70B calls `search_titles`,
  `get_title` and `similar_titles` (the MCP server's definitions), reads the results, and finishes with
  `recommend`. Every pick is a title a tool returned; `matchedCriteria` come from the searches' filters. Its tool
  calls are in `steps`. On any failure, or past v2's cap of 10 uncached requests a day, v1 answers and
  `fallbackReason` says why.

---

### `GET /eval-runs`

**Recorded eval runs, newest first** (retrieval and groundedness). Parameters: `type` (`retrieval` | `groundedness`), `limit` (up to 100). Written only by CI.

### `GET /eval-runs/blurb-gate`

**The ingest blurb gate, one row per UTC day, oldest first.** Every new blurb is judged at ingest by the v3 groundedness judge, so this is a daily groundedness signal at no extra neuron cost. Each day has `judged`, `approved` (by the judge), `held` (left for an editor), `meanScore`, and the rewrite backlog's progress: `rewritesAttempted` and `rewritesReplaced` (`POST /regenerate-blurbs` on the ingest worker). A held rewrite keeps its old blurb, so it counts only in `rewritesAttempted`. Parameter: `days` (1–90, default 14).

---

## Search Modes

| Mode | Algorithm | Strengths | Weaknesses |
|------|-----------|-----------|-----------|
| `hybrid` (default) | BM25 + embeddings (RRF) | Accurate, balanced | Slightly slower |
| `lexical` | BM25 keyword search | Fast, exact matches | Misses synonyms |
| `semantic` | Dense embeddings (bge-m3) | Finds thematic matches | Can be fuzzy |

**Recommendation:** Use `hybrid` for discovery; use `lexical` for fast exact matches; use `semantic` for thematic exploration.

---

## Retrieval Quality

**Golden Query Set:** 97 curated queries in five categories (28 in Spanish), 337 titles (hybrid mode, 2026-09-30)
- **Recall@5:** 0.829 (83% of correct answers in the top 5 results)
- **Recall@10:** 0.905 (90% in the top 10)
- **MRR (Mean Reciprocal Rank):** 0.725 (how high the first correct result ranks, on average); 1.000 on known-item queries
- Runs after every api deploy and weekly; per-category scores are on the site's Eval page.

**Blurb Groundedness:** Mean 0.685 (205 blurbs, judge v3, 2026-09-27)
- Share of each blurb's claims supported by the sources it was written from (synopsis, credits)
- Earlier published scores (e.g. 0.486) were invalid: the judge never saw the source text before #216

---

## Rate Limits

No API key required. Two endpoints spend Workers AI neurons from the same account-wide daily budget, so both are limited per client:

- **`GET /search`** - **30 uncached queries per minute**. Cached results and browsing without a `q` don't count. Over the limit it returns `429` with `Retry-After: 60`.
- **`POST /agents/curate`** - **10 requests per minute**, plus a site-wide daily cap (each request can make up to two Workers AI calls).

Other endpoints have no per-client limit.

---

## Error Codes

| Code | Meaning |
|------|---------|
| 200 | Success |
| 400 | Invalid query parameters |
| 404 | Not found (e.g., collection doesn't exist) |
| 429 | Rate limit exceeded |
| 500 | Server error |

---

## Caching

- **Search results** are cached in KV for **1 hour**, keyed by the deployed API version plus the query as sent (case and spacing normalized), explicit filters, mode, limit and offset. The cache is checked before the query rewrite, so a repeated query costs no Workers AI calls. A new deploy starts with an empty cache.
- **Similar titles** are cached the same way (1 hour, keyed by deployed version, title and limit). `POST /rebuild-search-cache` clears them too, so a vector rebuild never leaves stale neighbors.
- **Posters** are served with `Cache-Control: public, max-age=86400`.
- Other responses aren't cached.

---

## Admin Endpoints

The public API has no admin routes. Index maintenance - re-embedding the catalog into
Vectorize, clearing the search cache, backfills - lives on the ingest worker behind
`Authorization: Bearer <INGEST_ADMIN_TOKEN>`, because each of those calls spends Workers AI
neurons from the same account-wide daily budget live search depends on:

- **`POST /rebuild-vectors`** (ingest) - re-embed one page of titles with the shared
  embedding contract (`packages/core/src/embedding.ts`). Run the whole catalog with
  `pnpm --filter @latino-canon/ingest rebuild:vectors`.
- **`POST /rebuild-search-cache`** (ingest) - clear cached search results after a rebuild.

See [INGEST_API.md](INGEST_API.md) for the full list.

---

## MCP access

The same catalog is available to AI assistants (Claude, ChatGPT, Cursor) as a remote MCP
server at `https://latino-canon-mcp.ai-builders-studio-latinx.workers.dev/mcp`, with four
read-only tools over these endpoints. See [MCP.md](MCP.md).

---

## Useful Links

- **GitHub:** https://github.com/ramirez-ai-labs/latino-canon
- **Live Demo:** https://latino-canon-web.ai-builders-studio-latinx.workers.dev
- **Evaluation:** the site's `/eval` page (retrieval by query type, groundedness history)
- **Architecture:** See [ARCHITECTURE.md](ARCHITECTURE.md) for system design
- **Ingest Pipeline:** See [INGEST.md](INGEST.md) for data ingestion
- **Admin APIs:** See [INGEST_API.md](INGEST_API.md) for backfill + rebuild endpoints

---

## Example Workflows

### Discover Films by Theme
```bash
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/search?q=identity+and+coming+of+age&limit=10"
```

### Find Films by Country
```bash
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/search?q=films&country=MX&limit=20"
```

### Browse a Decade
```bash
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/search?q=films&decade=1980&limit=50"
```

### Compare Lexical vs Semantic
```bash
# What lexical search finds:
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/search?q=amor&mode=lexical"

# What semantic search finds:
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/search?q=amor&mode=semantic"

# Hybrid combination:
curl "https://latino-canon-api.ai-builders-studio-latinx.workers.dev/search?q=amor&mode=hybrid"
```

---

## Questions?

For issues or feature requests, open an issue on [GitHub](https://github.com/ramirez-ai-labs/latino-canon/issues).
