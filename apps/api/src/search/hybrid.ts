import {
  reciprocalRankFusion,
  type RankedHit,
  type SearchFilters,
  type SearchMode,
} from "@latino-canon/core";
import type { Env } from "../bindings.js";
import { keywordCoverage, lexicalSearch } from "./lexical.js";
import { semanticSearch } from "./semantic.js";

const CANDIDATE_POOL = 40; // fetch this many from each retriever before fusing

/**
 * When no title matches more than this share of the query's words, keyword results are
 * mostly coincidence, and their fusion weight is multiplied by WEAK_LEXICAL_FACTOR: level
 * with semantic search instead of double. Found live: "super heroes" matches super* OR
 * heroes*, and titles that had only one of the two filled the top results.
 *
 * Measured 2026-12-18 by offline replay of the 104-query golden set: recall@5 0.791 ->
 * 0.820, Spanish 0.788 -> 0.853, no query lost recall@5. A factor of 0.25 scored higher still
 * (0.839) but hands over more of the ranking on the strength of two or three queries.
 */
const WEAK_COVERAGE = 0.5;
const WEAK_LEXICAL_FACTOR = 0.5;

/**
 * The retrieval core. `hybrid` runs BM25 + dense in parallel and fuses with RRF;
 * `lexical` / `semantic` expose the individual retrievers (used by the eval harness
 * and the search-mode toggle in the UI).
 *
 * Dense retrieval needs a Workers AI embedding per query. When that fails - most often
 * the account's daily neuron budget running out, which until 00:00 UTC used to 500 every
 * search - it falls back to keyword results and reports it through `onDegraded`, so the
 * caller can flag the response and keep it out of the cache. Lexical errors (D1) still
 * throw: there's nothing cheaper left to fall back to.
 */
export async function retrieve(
  env: Env,
  opts: {
    query: string;
    /**
     * Hybrid only: the query rewrite's cleaned text, searched by keyword alongside the
     * user's own words (see the fusion below). Ignored when absent or the same words.
     */
    focusQuery?: string;
    mode: SearchMode;
    filters: SearchFilters;
    limit: number;
    onDegraded?: (err: unknown) => void;
  },
): Promise<RankedHit[]> {
  const { query, mode, filters, limit } = opts;
  const focus = opts.focusQuery?.trim();
  const hasFocus = !!focus && focus.toLowerCase() !== query.trim().toLowerCase();
  const semanticOrNull = (k: number): Promise<RankedHit[] | null> =>
    semanticSearch(env, query, filters, k).catch((err: unknown) => {
      opts.onDegraded?.(err);
      return null;
    });

  if (mode === "lexical") return lexicalSearch(env, query, filters, limit);
  if (mode === "semantic") return (await semanticOrNull(limit)) ?? lexicalSearch(env, query, filters, limit);

  const [lexical, semantic, lexicalFocus, coverage] = await Promise.all([
    lexicalSearch(env, query, filters, CANDIDATE_POOL),
    semanticOrNull(CANDIDATE_POOL),
    hasFocus ? lexicalSearch(env, focus, filters, CANDIDATE_POOL) : Promise.resolve(null),
    keywordCoverage(env, query, filters),
  ]);
  if (!semantic) {
    return lexicalFocus
      ? reciprocalRankFusion([lexical, lexicalFocus], { k: 60, limit })
      : lexical.slice(0, limit);
  }

  // Empty query = browse: fall back to whichever retriever produced anything,
  // else let the route layer do a popularity sort.
  if (lexical.length === 0 && semantic.length === 0 && !lexicalFocus?.length) return [];

  const trust = coverage <= WEAK_COVERAGE ? WEAK_LEXICAL_FACTOR : 1;

  // Keyword search on both texts, splitting lexical's weight 2 between them so the tuned
  // 2:1 keyword:semantic balance holds. Measured (2026-09-27, 97 queries): the user's own
  // words alone lifted genre/era/kind queries 0.564 -> 0.764 - the rewrite had dropped
  // "telenovela" from "telenovela parody series" - but cost native Spanish plot queries
  // rank, where the rewrite's condensed keywords ("chamán amazónico científicos") beat
  // the full sentence ("... último de su pueblo ..." matching El pueblo vencerá).
  if (lexicalFocus) {
    return reciprocalRankFusion([lexical, lexicalFocus, semantic], { k: 60, weights: [trust, trust, 1], limit });
  }

  return reciprocalRankFusion([lexical, semantic], {
    k: 60,
    // Tuned against the 62-query golden set (packages/eval/src/datasets/queries.jsonl)
    // once it grew past the original 15 queries / 16-title catalog: offline replay of
    // [1,1] vs [2,1] (RRF only depends on rank order, so this needed no redeploy) showed
    // [2,1] improves recall@5 (0.799→0.816), MRR, and nDCG@10 with recall@10 unchanged
    // and zero newly-broken queries - a clean win, not a trade-off. Re-tune again once
    // the query set grows further; [3,1] measured marginally better still but starts
    // looking like overfitting to this specific 62-query sample.
    // That holds when keywords match well; `trust` halves it when they don't.
    weights: [2 * trust, 1],
    limit,
  });
}
