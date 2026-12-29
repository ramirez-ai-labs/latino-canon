import { MODEL_TAG_DISPLAY_THRESHOLD, type BrowseSort, type RankedHit, type SearchFilters, type SearchMode } from "@latino-canon/core";
import type { Env } from "../bindings.js";
import { browseTitles } from "../db/browse.js";
import { retrieve } from "./hybrid.js";
import {
  countFacetMatches,
  isFillerQuery,
  relaxedFilterSets,
  rerankWithBoosts,
  supportedInferredFilters,
  UNSUPPORTED_GUESS_WEIGHT,
  type TitleFacets,
} from "./query-plan.js";

/** Pool re-ranked by inferred-filter boosts - wider than a page so a boost has something to lift. */
const BOOST_POOL = 50;

export interface SearchPlanResult {
  hits: RankedHit[];
  /** Filters that constrained or boosted the results (explicit + surviving inferred). */
  applied: SearchFilters;
  /** Inferred filters dropped because they matched nothing (filter-only queries). */
  dropped: string[];
  /** strict = inferred filters excluded titles; boost = they only re-ranked. */
  filterMode: "strict" | "boost";
  /** Semantic retrieval failed and these are keyword-only results - see retrieve(). */
  degraded: boolean;
}

/**
 * The one rule for how structured filters meet free text, shared by /search and the
 * curation agent:
 *
 * - Explicit filters (UI facets, query params) always exclude.
 * - Filter-only query ("animation films" -> text "films"): the filters are the whole
 *   ask, so they exclude too - listed by popularity, relaxed one at a time if nothing
 *   matches (see isFillerQuery / relaxedFilterSets).
 * - Query with real content ("Lin-Manuel Miranda musical Washington Heights"): inferred
 *   filters only re-rank. Found by the retrieval eval: treating them as hard filters
 *   dropped hybrid recall@5 from 0.832 to 0.678. The rewrite routinely emits 4-5 guesses
 *   and one wrong one excludes the answer before ranking runs - genre=Music removed In
 *   the Heights (TMDB: Drama, Romance), kind=film removed Money Heist (a series).
 */
export async function runSearch(
  env: Env,
  opts: {
    /** The text retrieval runs on - for /search, the user's own words. */
    query: string;
    /**
     * The query rewrite's cleaned text. It tells a filter-only ask ("animation films" ->
     * "films") from one with real content, and hybrid search also runs it by keyword next
     * to `query` (see retrieve). Absent for the curation agent, which passes its own
     * cleaned text as `query`.
     */
    cleanedQuery?: string;
    mode: SearchMode;
    explicit: SearchFilters;
    inferred: SearchFilters;
    limit: number;
    offset: number;
    /** Order for an empty-query browse. A filter-only query lists by popularity. */
    sort?: BrowseSort;
  },
): Promise<SearchPlanResult> {
  const { query, mode, explicit, limit, offset } = opts;
  let degraded = false;
  const onDegraded = (err: unknown): void => {
    degraded = true;
    console.warn(JSON.stringify({ event: "search.degraded", reason: err instanceof Error ? err.message : String(err) }));
  };
  const definedInferred = Object.fromEntries(Object.entries(opts.inferred).filter(([, v]) => v !== undefined));
  const all: SearchFilters = { ...definedInferred, ...explicit };
  const inferred: SearchFilters = Object.fromEntries(Object.entries(definedInferred).filter(([k]) => !(k in explicit)));

  // Either the user's own words or the rewrite's cleaned text can show a genre-only ask.
  // Found live 2026-12-19: the rewrite translated "caricaturas" to "caricatures", a word
  // no list holds, so the cleaned text alone kept it a boosted search of mostly live action.
  const genreOnly = (text: string | undefined): boolean => text !== undefined && isFillerQuery(text, all.genre);
  if (!query || (Object.keys(all).length > 0 && (genreOnly(opts.cleanedQuery ?? query) || genreOnly(query)))) {
    const sort = query ? "popular" : (opts.sort ?? "popular");
    let hits = await browseTitles(env, all, limit, offset, sort);
    if (hits.length > 0) return { hits, applied: all, dropped: [], filterMode: "strict", degraded };
    for (const relaxed of relaxedFilterSets(all, explicit)) {
      hits = await browseTitles(env, relaxed, limit, offset, sort);
      if (hits.length > 0) {
        return {
          hits,
          applied: relaxed,
          dropped: Object.keys(all).filter((k) => !(k in relaxed)),
          filterMode: "strict",
          degraded,
        };
      }
    }
    return { hits: [], applied: all, dropped: [], filterMode: "strict", degraded };
  }

  const focusQuery = opts.cleanedQuery;
  if (Object.keys(inferred).length === 0) {
    const hits = await retrieve(env, { query, focusQuery, mode, filters: explicit, limit, onDegraded });
    return { hits, applied: explicit, dropped: [], filterMode: "strict", degraded };
  }

  // Inferred filters the query's own words support boost in full; the rest are the
  // rewrite's guesses about the answer and count at UNSUPPORTED_GUESS_WEIGHT (see
  // supportedInferredFilters).
  const supported = supportedInferredFilters(query, inferred);
  const guessed: SearchFilters = Object.fromEntries(Object.entries(inferred).filter(([k]) => !(k in supported)));
  const pool = await retrieve(env, { query, focusQuery, mode, filters: explicit, limit: Math.max(limit, BOOST_POOL), onDegraded });
  const facets = await loadFacets(env, pool.map((h) => h.titleId));
  const hits = rerankWithBoosts(pool, (id) => {
    const f = facets.get(id);
    return f ? countFacetMatches(f, supported) + UNSUPPORTED_GUESS_WEIGHT * countFacetMatches(f, guessed) : 0;
  }).slice(0, limit);
  return { hits, applied: all, dropped: [], filterMode: "boost", degraded };
}

async function loadFacets(env: Env, ids: string[]): Promise<Map<string, TitleFacets>> {
  if (ids.length === 0) return new Map();
  // ids <= BOOST_POOL (50) + 1 threshold param - well inside D1's 100-bound-param cap.
  const placeholders = ids.map((_, i) => `?${i + 2}`).join(",");
  const { results } = await env.DB.prepare(
    `SELECT t.id, t.kind, t.year_start, t.countries, t.genres, t.content_advisory,
       (SELECT json_group_array(g.kind || ':' || g.slug) FROM title_tags tt JOIN tags g ON g.id = tt.tag_id
        WHERE tt.title_id = t.id AND (tt.source != 'model' OR tt.confidence >= ?1)) AS tags
     FROM titles t WHERE t.id IN (${placeholders})`,
  )
    .bind(MODEL_TAG_DISPLAY_THRESHOLD, ...ids)
    .all<{
      id: string;
      kind: string;
      year_start: number;
      countries: string | null;
      genres: string | null;
      content_advisory: string | null;
      tags: string;
    }>();
  return new Map(
    results.map((r) => [
      r.id,
      {
        kind: r.kind,
        yearStart: r.year_start,
        countries: JSON.parse(r.countries ?? "[]") as string[],
        genres: JSON.parse(r.genres ?? "[]") as string[],
        contentAdvisory: r.content_advisory,
        tags: JSON.parse(r.tags) as string[],
      },
    ]),
  );
}
