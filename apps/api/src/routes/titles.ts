import { Hono } from "hono";
import {
  MODEL_TAG_DISPLAY_THRESHOLD,
  resolveBlurbSources,
  type BlurbSource,
  type CatalogFacets,
  type ContentAdvisory,
  type ContextNote,
  type ContextNoteCategory,
  type CreditRole,
  type InclusionType,
  type PersonGender,
  type RepresentationHandling,
  type TagSource,
  type Theme,
  type Title,
  type TitleCard,
  type TitleKind,
} from "@latino-canon/core";
import type { Env } from "../bindings.js";
import { hydrateCards } from "../db/cards.js";
import { visibilityGateSql } from "../search/filters.js";
import { MAX_SIMILAR, similarTitleHits } from "../search/similar.js";

export const titlesRoute = new Hono<{ Bindings: Env }>();

/** GET /titles?hasBlurb=1&recent=1 — enumerate title IDs, optionally filtered by blurb presence or recency. */
titlesRoute.get("/", async (c) => {
  const hasBlurb = c.req.query("hasBlurb") === "1";
  const recent = c.req.query("recent") === "1";
  const limit = Math.min(Number(c.req.query("limit") || "1000"), 10000);

  // Found live (500 on both `?recent=1` and the plain no-params call: "no such
  // column: t.title"/"t.created_at") - misdiagnosed on the first pass as a genuinely
  // missing `created_at` column (fixed to order by updated_at instead), but CI's own
  // migration-driven D1 disproved that: updated_at produced the identical error, and a
  // direct `wrangler d1 execute` against the live table confirmed created_at genuinely
  // exists. The real bug: the `!hasBlurb` branch below selected `FROM titles` with no
  // `t` alias, so every `t.`-qualified ORDER BY column - including the plain default
  // `t.title ASC`, not just the recent=1 case - never resolved to anything.
  // `hasBlurb=1` was never affected (its branch already aliases `titles t`), which is
  // why the groundedness eval's `GET /titles?hasBlurb=1` always worked fine.
  const orderBy = recent ? "t.created_at DESC" : "t.title ASC";
  const sql = hasBlurb
    ? `SELECT DISTINCT t.id FROM titles t INNER JOIN blurbs b ON t.id = b.title_id WHERE b.approved = 1 ORDER BY ${orderBy} LIMIT ?`
    : `SELECT id FROM titles t ORDER BY ${orderBy} LIMIT ?`;

  const { results } = await c.env.DB.prepare(sql).bind(limit).all<{ id: string }>();
  return c.json({
    titleIds: results.map((r) => r.id),
    count: results.length,
    limited: results.length === limit,
  });
});

/**
 * Production countries, decades and release years the canon holds, with title counts, for the site's
 * filter dropdowns (see packages/core facets.ts for why they're derived, not hard-coded).
 * Behind the same visibility gate as search, so every option leads to at least one result.
 */
export async function catalogFacets(env: Env): Promise<CatalogFacets> {
  const gate = visibilityGateSql("t");
  const [countries, years] = await Promise.all([
    env.DB.prepare(
      `SELECT c.value AS code, COUNT(*) AS count
       FROM titles t, json_each(t.countries) c
       WHERE length(c.value) = 2 AND ${gate.clause}
       GROUP BY c.value`,
    )
      .bind(...gate.params)
      .all<{ code: string; count: number }>(),
    env.DB.prepare(
      `SELECT t.year_start AS year, COUNT(*) AS count
       FROM titles t
       WHERE t.year_start IS NOT NULL AND ${gate.clause}
       GROUP BY 1`,
    )
      .bind(...gate.params)
      .all<{ year: number; count: number }>(),
  ]);
  // Decades are the years rolled up - one query, not two.
  const decades = new Map<number, number>();
  for (const { year, count } of years.results) {
    const decade = Math.floor(year / 10) * 10;
    decades.set(decade, (decades.get(decade) ?? 0) + count);
  }
  return {
    countries: countries.results,
    decades: [...decades].map(([decade, count]) => ({ decade, count })),
    years: years.results,
  };
}

// One D1 read per isolate every few minutes, not per page view, and no KV write: the free
// tier's 1,000 KV writes a day already go to the search cache. Keyed by deployed version
// so a deploy never serves the previous build's facets.
const FACETS_TTL_MS = 5 * 60 * 1000;
let facetsMemo: { key: string; at: number; body: CatalogFacets } | null = null;

// Registered before "/:id", which would otherwise read "facets" as a title id.
titlesRoute.get("/facets", async (c) => {
  const key = c.env.CF_VERSION_METADATA?.id ?? "local";
  if (facetsMemo && facetsMemo.key === key && Date.now() - facetsMemo.at < FACETS_TTL_MS) {
    return c.json(facetsMemo.body);
  }
  const body = await catalogFacets(c.env);
  facetsMemo = { key, at: Date.now(), body };
  return c.json(body);
});

interface TitleRow {
  id: string;
  tmdb_id: number | null;
  imdb_id: string | null;
  kind: TitleKind;
  title: string;
  original_title: string | null;
  year_start: number;
  year_end: number | null;
  countries: string;
  languages: string;
  synopsis: string | null;
  poster_key: string | null;
  backdrop_key: string | null;
  popularity: number;
  runtime: number | null;
  representation_handling: RepresentationHandling | null;
  oscar_win: string | null;
  genres: string;
  content_advisory: ContentAdvisory | null;
  watch_us: number | null;
  watch_anywhere: number | null;
  watch_checked_at: string | null;
}
interface CreditRow {
  person_id: string;
  tmdb_id: number | null;
  name: string;
  known_for_department: string | null;
  gender: PersonGender | null;
  role: CreditRole;
  character: string | null;
  ord: number;
}
interface TagRow {
  kind: "inclusion_type" | "theme";
  slug: string;
  label: string;
  confidence: number;
  source: TagSource;
}
interface BlurbRow {
  text: string;
  sources: string;
  model: string;
  approved: number;
}
interface ContextNoteRow {
  category: ContextNoteCategory;
  status: "confirmed" | "review_required";
  summary: string;
  sources: string;
}

/**
 * GET /titles/:id — full Title (metadata + credits + tags + approved blurb with sources).
 *
 * Four small parallel queries rather than one join: title/credits/tags/blurb are each a
 * different fan-out shape (1:1, 1:many, 1:many, 0:1) - one mega-query would need
 * app-side de-duplication across the joins anyway, so separate queries are simpler and
 * no slower for a single-title read.
 */
// Each title read is five queries, ~50-80 rows (every credit, tag and note). Every page
// that shows a title pays it, the home page's billboard on every view, and a talk audience
// opening the same few titles at once pays it hundreds of times (incident 11: D1's 5M
// rows/day is a hard daily budget). A title changes only at ingest or by an editor's
// migration, so each isolate keeps one for a few minutes, keyed by deployed version so a
// migration's deploy is seen at once - the same memo as /collections/:slug. Off without a
// deployed version (tests, local dev), where a read must see the row just written.
const TITLE_TTL_MS = 5 * 60 * 1000;
const titleMemo = new Map<string, { at: number; body: Title }>();
let titleMemoVersion: string | undefined;

titlesRoute.get("/:id", async (c) => {
  const id = c.req.param("id");
  const version = c.env.CF_VERSION_METADATA?.id;
  const memo = version ? titleMemo.get(`${version}:${id}`) : undefined;
  if (memo && Date.now() - memo.at < TITLE_TTL_MS) return c.json(memo.body);

  const [title, credits, tags, blurb, contextNotes] = await Promise.all([
    // Same public-visibility gate as hydrateCards (db/cards.ts): a title with no
    // qualifying inclusion_type tag isn't part of the canon yet, so it 404s here too -
    // not just missing from listings while still reachable by direct URL.
    c.env.DB.prepare(
      `SELECT t.* FROM titles t WHERE t.id = ?1
       AND EXISTS (
         SELECT 1 FROM title_tags tt JOIN tags g ON g.id = tt.tag_id
         WHERE tt.title_id = t.id AND g.kind = 'inclusion_type'
           AND (tt.source != 'model' OR tt.confidence >= ?2)
       )`,
    )
      .bind(id, MODEL_TAG_DISPLAY_THRESHOLD)
      .first<TitleRow>(),
    c.env.DB.prepare(
      `SELECT p.id AS person_id, p.tmdb_id, p.name, p.known_for_department, p.gender, c.role, c.character, c.ord
       FROM credits c JOIN people p ON p.id = c.person_id
       WHERE c.title_id = ?1 ORDER BY c.role, c.ord`,
    )
      .bind(id)
      .all<CreditRow>(),
    c.env.DB.prepare(
      `SELECT g.kind, g.slug, g.label, tt.confidence, tt.source
       FROM title_tags tt JOIN tags g ON g.id = tt.tag_id
       WHERE tt.title_id = ?1`,
    )
      .bind(id)
      .all<TagRow>(),
    c.env.DB.prepare("SELECT text, sources, model, approved FROM blurbs WHERE title_id = ?1 ORDER BY approved DESC LIMIT 1")
      .bind(id)
      .first<BlurbRow>(),
    // display_policy = 'curator_only' notes exist for editorial tracking and are never
    // returned by this public endpoint.
    c.env.DB.prepare(
      `SELECT category, status, summary, sources FROM title_context_notes
       WHERE title_id = ?1 AND display_policy = 'public'`,
    )
      .bind(id)
      .all<ContextNoteRow>(),
  ]);

  if (!title) return c.json({ error: "not found" }, 404);

  const body: Title = {
    id: title.id,
    tmdbId: title.tmdb_id,
    imdbId: title.imdb_id,
    kind: title.kind,
    title: title.title,
    originalTitle: title.original_title,
    yearStart: title.year_start,
    yearEnd: title.year_end,
    country: JSON.parse(title.countries) as string[],
    language: JSON.parse(title.languages) as string[],
    synopsis: title.synopsis,
    posterKey: title.poster_key,
    // '' means TMDB had none (see migration 0038); readers only need present or absent.
    backdropKey: title.backdrop_key || null,
    popularity: title.popularity,
    runtime: title.runtime,
    credits: credits.results.map((r) => ({
      person: {
        id: r.person_id,
        tmdbId: r.tmdb_id,
        name: r.name,
        knownForDepartment: r.known_for_department,
        gender: r.gender,
      },
      role: r.role,
      character: r.character,
      order: r.ord,
    })),
    tags: tags.results.map((t) => ({
      kind: t.kind,
      slug: t.slug as InclusionType | Theme,
      label: t.label,
      confidence: t.confidence,
      source: t.source,
    })),
    blurb: blurb
      ? {
          text: blurb.text,
          // Every source gets the id the blurb cites and the text the model saw -
          // rebuilt for rows stored before ingest kept them (see resolveBlurbSources).
          sources: resolveBlurbSources(JSON.parse(blurb.sources) as BlurbSource[], title),
          model: blurb.model,
          approved: Boolean(blurb.approved),
        }
      : null,
    representationHandling: title.representation_handling,
    oscarWin: title.oscar_win,
    genres: JSON.parse(title.genres) as string[],
    contentAdvisory: title.content_advisory,
    // null until ingest or the popularity refresh first checks TMDB - the web page links
    // to TMDB's watch page in that case, since TMDB answers either way.
    watch:
      !title.watch_checked_at
        ? null
        : { us: title.watch_us === 1, anywhere: title.watch_anywhere === 1, checkedAt: title.watch_checked_at },
    contextNotes: contextNotes.results.map(
      (n): ContextNote => ({
        category: n.category,
        status: n.status,
        summary: n.summary,
        sources: JSON.parse(n.sources),
        displayPolicy: "public",
      }),
    ),
  };

  if (version) {
    // A new deploy's isolate starts empty, but one that outlives it must drop the old entries.
    if (titleMemoVersion !== version) {
      titleMemo.clear();
      titleMemoVersion = version;
    }
    titleMemo.set(`${version}:${id}`, { at: Date.now(), body });
  }
  return c.json(body);
});

export interface SimilarResponse {
  titleId: string;
  results: TitleCard[];
}

/**
 * GET /titles/:id/similar?limit=6 — the titles nearest this one in embedding space, as
 * cards. No Workers AI call (see similarTitleHits), but each lookup is a Vectorize query
 * against the free tier's monthly queried-dimensions allowance, and title pages ask on
 * every view - so results are cached like search's. The key sits under "search:" so
 * POST /rebuild-search-cache clears it after a vector rebuild, and the deployed version
 * is in it so a deploy never serves neighbors the previous code chose.
 */
titlesRoute.get("/:id/similar", async (c) => {
  const id = c.req.param("id");
  const requested = Number(c.req.query("limit") ?? "6");
  const limit = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), MAX_SIMILAR) : 6;

  const version = c.env.CF_VERSION_METADATA?.id ?? "local";
  const cacheKey = `search:similar:${version}:${id}:${limit}`;
  const cached = await c.env.CACHE.get<SimilarResponse>(cacheKey, "json");
  if (cached) return c.json(cached);

  // Same visibility gate as GET /titles/:id: a title outside the canon has no page, so
  // it has no neighbors either.
  const gate = visibilityGateSql("t", 1);
  const visible = await c.env.DB.prepare(`SELECT 1 FROM titles t WHERE t.id = ?1 AND ${gate.clause}`)
    .bind(id, ...gate.params)
    .first();
  if (!visible) return c.json({ error: "not found" }, 404);

  const hits = await similarTitleHits(c.env, id, limit);
  const body: SimilarResponse = { titleId: id, results: (await hydrateCards(c.env, hits)).slice(0, limit) };
  c.executionCtx.waitUntil(
    c.env.CACHE.put(cacheKey, JSON.stringify(body), { expirationTtl: Number(c.env.SEARCH_CACHE_TTL_SECONDS) }),
  );
  return c.json(body);
});
