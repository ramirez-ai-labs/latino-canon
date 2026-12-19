import type {
  ContentAdvisory,
  ContextNoteCategory,
  Genre,
  InclusionType,
  PersonGender,
  RepresentationHandling,
  Theme,
  TagSource,
} from "./taxonomy.js";

export type TitleKind = "film" | "series" | "special";
export type CreditRole = "director" | "writer" | "creator" | "cast";
export type SearchMode = "hybrid" | "lexical" | "semantic";

export interface Person {
  id: string;
  tmdbId: number | null;
  name: string;
  knownForDepartment: string | null;
  /** null = not specified/unset on TMDB, or not yet backfilled. */
  gender: PersonGender | null;
}

export interface Credit {
  person: Person;
  role: CreditRole;
  character: string | null;
  order: number;
}

/**
 * The person who gets shown as a title's "director" byline and drives led_by's
 * gendered label. led_by's own definition (taxonomy.ts) is "a Latino director OR
 * SHOWRUNNER held primary creative control" - a TV series credited only with
 * creators, never a formal director role, still earns led_by, so it must fall back
 * to the first-ordered creator credit rather than showing nothing. Found live: "The
 * Ministry of Time" (creator-only credits) displayed "-" for its byline and would
 * have defaulted to "Latino-directed" over "Latina-directed" for a female showrunner
 * with no director-role credit, since a null directorGender silently reads as male.
 */
export function primaryCreativeLead(credits: Credit[]): Credit | null {
  return credits.find((c) => c.role === "director") ?? credits.find((c) => c.role === "creator") ?? null;
}

export interface Tag {
  kind: "inclusion_type" | "theme";
  slug: InclusionType | Theme;
  label: string;
  confidence: number;
  source: TagSource;
}

export interface Blurb {
  text: string;
  /** Grounding used to generate the blurb — shown as citations in the UI. */
  sources: BlurbSource[];
  model: string;
  approved: boolean;
}

export interface BlurbSource {
  kind: "synopsis" | "loc_filmography" | "ucla_guide" | "credit" | "award" | "criticism" | "news";
  ref: string;
  quote: string | null;
  /** The id the blurb cites inline ("s1", "d0"). Absent on rows written before it was stored. */
  id?: string;
  /** The exact text the blurb model was given for this source. Absent on older rows -
   * see resolveBlurbSources, which rebuilds both. */
  text?: string;
}

/**
 * A sourced caveat about how a title represents Latino people or communities.
 * Deliberately reuses BlurbSource's shape for sources rather than a parallel type —
 * same "cite what backs this" discipline that grounds the blurb pipeline.
 */
export interface ContextNote {
  category: ContextNoteCategory;
  /** "review_required" notes exist for editorial tracking but shouldn't read as settled. */
  status: "confirmed" | "review_required";
  summary: string;
  sources: BlurbSource[];
  /** curator_only notes are never returned by the public title endpoint. */
  displayPolicy: "public" | "curator_only";
}

export interface Title {
  id: string;
  tmdbId: number | null;
  imdbId: string | null;
  kind: TitleKind;
  title: string;
  originalTitle: string | null;
  yearStart: number;
  yearEnd: number | null;
  country: string[];
  language: string[];
  synopsis: string | null;
  posterKey: string | null;
  /** TMDB's wide still, cached in R2 (`backdrops/<id>.jpg`); null when there's none or it isn't cached yet. */
  backdropKey: string | null;
  popularity: number;
  runtime: number | null;
  credits: Credit[];
  tags: Tag[];
  blurb: Blurb | null;
  /** null = standard entry, no known representation concern. */
  representationHandling: RepresentationHandling | null;
  contextNotes: ContextNote[];
  /** e.g. "Best International Feature (2019)". null = no Oscar win on record. */
  oscarWin: string | null;
  /** TMDB genre names (e.g. "Animation"). Empty until backfilled/ingested with it. */
  genres: string[];
  /** TMDB keywords ("superhero"). Ingest indexes and embeds them; the api doesn't serve them,
   *  so it's absent there. null = not fetched yet. */
  keywords?: string[] | null;
  /** null = not yet classified - unknown, not "general". See taxonomy.ts. */
  contentAdvisory: ContentAdvisory | null;
  /** null = not checked against TMDB yet - unknown, not "nowhere". */
  watch: WatchAvailability | null;
}

/**
 * Whether TMDB's watch/providers data (from JustWatch) lists any offer - stream, free,
 * ads, rent or buy - for a title. The site shows a link to TMDB's watch page rather than
 * the offers themselves (docs/design/WHERE_TO_WATCH.md); these flags only decide whether
 * that link leads anywhere.
 */
export interface WatchAvailability {
  /** At least one US offer. */
  us: boolean;
  /** Offers in at least one country. */
  anywhere: boolean;
  /** When the flags were last set from TMDB (ISO 8601). */
  checkedAt: string;
}

export interface TagWithConfidence {
  slug: InclusionType | Theme;
  confidence: number;
}

/** Compact shape returned by /search — enough to render a card. */
export interface TitleCard {
  id: string;
  kind: TitleKind;
  title: string;
  yearStart: number;
  yearEnd: number | null;
  director: string | null;
  /** Gender of the primary (first-ordered) credited director, if known - drives led_by's label. */
  directorGender: PersonGender | null;
  /** Top-billed (lowest `ord`) cast credit, if any - a title's "lead" actor. */
  leadActor: string | null;
  leadActorGender: PersonGender | null;
  posterKey: string | null;
  /** R2 key of the TMDB backdrop: the landscape art of the home page's rows. Optional because
   *  search responses cached before it was added don't carry it - a card without one falls
   *  back to its poster. */
  backdropKey?: string | null;
  blurbTeaser: string | null;
  inclusionTypes: InclusionType[];
  inclusionTypesWithConfidence: TagWithConfidence[];
  themes: Theme[];
  score: number;
  representationHandling: RepresentationHandling | null;
  runtime: number | null;
  oscarWin: string | null;
  genres: string[];
  /** null = not yet classified - unknown, not "general". See taxonomy.ts. */
  contentAdvisory: ContentAdvisory | null;
}

export interface SearchFilters {
  kind?: TitleKind;
  decade?: number; // e.g. 1990
  /**
   * Release-year range, inclusive; either end may be open. Explicit only (a UI facet or
   * query param) - the query rewrite never infers it. Added once the catalog passed 450
   * titles and "2020s" alone matched a third of it (2025-26 festival titles: 95).
   */
  yearFrom?: number;
  yearTo?: number;
  country?: string; // ISO 3166-1 alpha-2
  theme?: Theme;
  inclusionType?: InclusionType;
  genre?: Genre;
  contentAdvisory?: ContentAdvisory;
}

/**
 * Order for an empty-query browse (a query is ranked by relevance instead).
 * - popular: TMDB popularity. It moves daily (the ingest cron refreshes 25 titles a day),
 *   so a page's order shifts between visits - the api default, for existing callers.
 * - added: newest to the canon first - the site default.
 * - year: release year, newest first.
 * - title: A-Z.
 */
export type BrowseSort = "popular" | "added" | "year" | "title";

export interface SearchRequest {
  q: string;
  mode: SearchMode;
  filters: SearchFilters;
  limit: number;
}

export interface SearchResponse {
  query: string;
  mode: SearchMode;
  /** Non-null when the LLM rewrote a natural-language query into structured filters. */
  interpretation: QueryInterpretation | null;
  results: TitleCard[];
  tookMs: number;
  /**
   * True when semantic retrieval was unavailable (e.g. the Workers AI daily budget ran
   * out) and these are keyword-only results. Degraded responses are never cached.
   */
  degraded?: boolean;
}

export interface QueryInterpretation {
  cleanedQuery: string;
  filters: SearchFilters;
  rationale: string;
  source: "llm" | "rules";
  /** Set by /search: "strict" = these filters excluded titles; "boost" = they only
   * re-ranked (a query with real content - see apps/api run-search.ts). */
  filterMode?: "strict" | "boost";
}

export interface Collection {
  id: string;
  slug: string;
  title: string;
  description: string;
  kind: "curated" | "smart";
  items: TitleCard[];
}

export interface RankedHit {
  titleId: string;
  score: number;
}

export type EvalType = "groundedness" | "retrieval" | "mcp-tools" | "curation";

/**
 * One UTC day of the ingest blurb gate (GET /eval-runs/blurb-gate): every verdict the v3
 * judge recorded that day - new ingests and rewrites that passed - plus how many old
 * blurbs /regenerate-blurbs attempted. A held rewrite keeps its old blurb and verdict, so
 * it shows only in rewritesAttempted.
 */
export interface BlurbGateDay {
  date: string;
  judged: number;
  approved: number;
  held: number;
  meanScore: number | null;
  rewritesAttempted: number;
  rewritesReplaced: number;
}

export interface EvalRun {
  id: number;
  evalType: EvalType;
  runAt: string;
  n: number;
  failed: number;
  meanScore: number | null;
  metrics: Record<string, number>;
  details: unknown;
}
