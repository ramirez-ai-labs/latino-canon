import type { RankedHit, SearchFilters } from "@latino-canon/core";
import type { Env } from "../bindings.js";
import { filterToSql, visibilityGateSql } from "./filters.js";

/**
 * BM25 lexical search over the FTS5 index. Returns title ids ranked by relevance.
 * `bm25()` returns a negative number where lower = better, so we negate for RankedHit.
 */
export async function lexicalSearch(
  env: Env,
  query: string,
  filters: SearchFilters,
  limit: number,
): Promise<RankedHit[]> {
  const match = toFtsMatch(query);
  if (!match) return [];

  const { where, params } = filterToSql(filters, "t", 1); // ?1 is already MATCH below
  const gate = visibilityGateSql("t", 1 + params.length);

  // Weights, in titles_fts column order: title, original_title, synopsis, people,
  // tags, aliases. Aliases sit just under title itself (3.0 vs 4.0) - matching a
  // known alternate name is nearly as strong a signal as matching the display title,
  // stronger than matching original_title (which is often the same language as
  // title and adds less disambiguating value).
  const sql = `
    SELECT t.id AS titleId, -bm25(titles_fts, 4.0, 2.0, 1.0, 2.0, 1.5, 3.0) AS score
    FROM titles_fts
    JOIN titles t ON t.rowid = titles_fts.rowid
    WHERE titles_fts MATCH ?1
      ${where ? `AND ${where}` : ""}
      AND ${gate.clause}
    ORDER BY score DESC
    LIMIT ?${params.length + 3}
  `;

  const { results } = await env.DB.prepare(sql)
    .bind(match, ...params, ...gate.params, limit)
    .all<{ titleId: string; score: number }>();

  return results.map((r) => ({ titleId: r.titleId, score: r.score }));
}

/**
 * The largest share of the query's content words that any one title matches, 0 to 1. Terms
 * are ORed, so a title matching one word of six still ranks; this tells hybrid search how
 * much the keyword ranking is worth (see WEAK_COVERAGE in hybrid.ts). A one-word query is
 * always 1: whatever matched, matched all of it.
 *
 * Terms go in as JSON and join through json_each because D1 caps compound SELECTs at a
 * handful of terms, so a UNION ALL per word would fail on long queries. About 1.5k rows
 * read for a six-word query (measured 2026-12-18), on cache misses only.
 */
export async function keywordCoverage(env: Env, query: string, filters: SearchFilters): Promise<number> {
  const terms = ftsTerms(query);
  if (terms.length < 2) return 1;

  const { where, params } = filterToSql(filters, "t", 1); // ?1 is the terms
  const gate = visibilityGateSql("t", 1 + params.length);
  const row = await env.DB.prepare(
    `SELECT m.n AS n
     FROM (
       SELECT f.rowid AS rid, COUNT(*) AS n
       FROM json_each(?1) j CROSS JOIN titles_fts f
       WHERE f.titles_fts MATCH j.value
       GROUP BY f.rowid
     ) m
     JOIN titles t ON t.rowid = m.rid
     WHERE ${gate.clause}
       ${where ? `AND ${where}` : ""}
     ORDER BY m.n DESC
     LIMIT 1`,
  )
    .bind(JSON.stringify(terms), ...params, ...gate.params)
    .first<{ n: number }>();
  return (row?.n ?? 0) / terms.length;
}

/**
 * English and Spanish function words. Every token becomes a *prefix* term, so a stopword
 * doesn't just add noise - it matches unrelated titles: "un"* matches The Unscrupulous
 * Ones, "de"* Death of a Bureaucrat, "la"* every "Last" and "Latino". Until 2026-09-27 the
 * query rewrite happened to strip these ("dos estafadores venden ... a un coleccionista" ->
 * "estafadores venden estampillas falsas coleccionista"); once retrieval moved to the
 * user's own words, the eval showed Spanish recall@5 falling 0.835 -> 0.639 without this.
 * Content words only - a word that can carry meaning in a title stays.
 */
const STOPWORDS = new Set([
  // English
  "the", "an", "and", "or", "of", "in", "on", "at", "to", "for", "from", "with", "by", "about",
  "as", "is", "it", "its", "into", "that", "this", "who", "his", "her", "their", "they", "be",
  // Spanish
  "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al", "y", "o", "en", "con",
  "por", "para", "su", "sus", "que", "se", "es", "lo", "le", "les", "como", "sin", "sobre", "tras",
  "entre", "desde", "mientras", "hace",
]);

/**
 * A user string as safe FTS5 prefix terms. Drops FTS operator characters and stopwords
 * (see STOPWORDS).
 */
function ftsTerms(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/["()*:^,.;!?¿¡-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map((t) => `"${t}"*`);
}

/** The terms ORed into one FTS5 MATCH expression, or null when no content word is left. */
export function toFtsMatch(query: string): string | null {
  const terms = ftsTerms(query);
  return terms.length ? terms.join(" OR ") : null;
}
