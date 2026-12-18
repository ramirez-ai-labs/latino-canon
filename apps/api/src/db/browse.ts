import { MODEL_TAG_DISPLAY_THRESHOLD, type BrowseSort, type RankedHit, type SearchFilters } from "@latino-canon/core";
import type { Env } from "../bindings.js";
import { filterToSql, visibilityGateSql } from "../search/filters.js";

/**
 * Every order ends on t.id: without a tiebreaker SQLite may return tied rows in any
 * order, so with OFFSET paging a tied title could show on two pages or on neither.
 */
const ORDER_BY: Record<BrowseSort, string> = {
  popular: "t.popularity DESC, t.id",
  added: "t.created_at DESC, t.id",
  year: "t.year_start DESC, t.popularity DESC, t.id",
  title: "t.title COLLATE NOCASE, t.id",
};

/** Empty-query browse: the structured filters, in the requested order (see BrowseSort). */
export async function browseTitles(
  env: Env,
  filters: SearchFilters,
  limit: number,
  offset: number = 0,
  sort: BrowseSort = "popular",
): Promise<RankedHit[]> {
  const { where, params } = filterToSql(filters, "t");
  const gate = visibilityGateSql("t", params.length);
  const sql = `
    SELECT t.id AS titleId, t.popularity AS score
    FROM titles t
    WHERE ${where ? `${where} AND ` : ""}${gate.clause}
    ORDER BY ${ORDER_BY[sort]}
    LIMIT ?
    OFFSET ?
  `;
  const { results } = await env.DB.prepare(sql)
    .bind(...params, ...gate.params, limit, offset)
    .all<{ titleId: string; score: number }>();
  return results;
}

/**
 * A smart collection's titles in a daily rotation, editors' picks first (2026-12-18).
 *
 * Collections listed by TMDB popularity, so the home page's rows always opened on the same
 * famous titles - Border Stories on Desperado and Once Upon a Time in Mexico, ahead of El
 * Norte. The canon exists so less-seen titles get seen, and popularity repeats what's
 * already seen. Now titles whose matching tag came from an editor or the seed list lead,
 * and the rest rotate by UTC day: stable all day (no reshuffle between page loads), and
 * every title reaches the front over time. Model tags count only at or above the display
 * threshold, the same bar as showing the tag at all.
 */
export async function smartCollectionHits(env: Env, filters: SearchFilters, limit: number, day: number): Promise<RankedHit[]> {
  const { where, params } = filterToSql(filters, "t", 0, MODEL_TAG_DISPLAY_THRESHOLD);
  const gate = visibilityGateSql("t", params.length);
  // Which tag the collection is about: an editor or seed tag on it puts the title first.
  const tag = filters.theme ? { kind: "theme", slug: filters.theme } : filters.inclusionType ? { kind: "inclusion_type", slug: filters.inclusionType } : null;
  const curated = tag
    ? `EXISTS (SELECT 1 FROM title_tags tt JOIN tags g ON g.id = tt.tag_id
         WHERE tt.title_id = t.id AND g.kind = '${tag.kind}' AND g.slug = ?${params.length + gate.params.length + 1} AND tt.source != 'model')`
    : "0";
  const sql = `
    SELECT t.id AS titleId, ${curated} AS curated
    FROM titles t
    WHERE ${where ? `${where} AND ` : ""}${gate.clause}
  `;
  const { results } = await env.DB.prepare(sql)
    .bind(...params, ...gate.params, ...(tag ? [tag.slug] : []))
    .all<{ titleId: string; curated: number }>();
  return results
    .map((r) => ({ titleId: r.titleId, curated: r.curated, rank: rotation(`${day}:${r.titleId}`) }))
    .sort((a, b) => b.curated - a.curated || a.rank - b.rank)
    .slice(0, limit)
    .map((r, i) => ({ titleId: r.titleId, score: limit - i }));
}

/** FNV-1a: a cheap, stable hash, so a day's order is the same on every isolate. */
function rotation(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
