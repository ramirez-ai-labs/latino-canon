import type { SearchFilters } from "@latino-canon/core";

/**
 * Words that say "a title" without saying anything about which one. Once the rewrite
 * moves "animation" into genre=Animation, "animation films" leaves just "films" as the
 * text to search - and nearly every title is a film, so that text ranks the catalog
 * essentially at random. Semantic search then post-filters genre over only its top-100
 * nearest neighbours of "films", which is how The Book of Life (Animation, in the index)
 * went missing from "animation films" while Coco and Vivo happened to survive. Accents
 * are stripped before matching, so "películas" hits "peliculas".
 */
const FILLER_WORDS = new Set([
  // "a title", EN + ES
  "film", "films", "movie", "movies", "cinema", "cine", "pelicula", "peliculas", "peli", "pelis",
  "series", "serie", "show", "shows", "tv", "title", "titles", "program", "programs", "programa", "programas",
  // connectors the rewrite commonly leaves behind
  "a", "an", "the", "of", "and", "some", "any", "de", "del", "el", "la", "los", "las", "y", "unas", "unos",
]);

/**
 * Genre words that are the whole ask on their own, matched after accents are stripped.
 * Only these two genres: a word like "music" or "crime" is as often a plot ("a boy who
 * wants to be a musician" is Coco, which isn't genre=Music), so those stay searchable text.
 *
 * Found live 2026-12-19: the rewrite read "cartoons" as genre=Animation but left the word
 * in its cleaned text, so the query wasn't filter-only, the genre only boosted, and 8 of the
 * 16 animated titles never surfaced behind Nine Queens and Monos.
 */
const GENRE_ONLY_WORDS: Partial<Record<string, RegExp>> = {
  Animation: /\b(animated|animations?|cartoons?|caricatur(a|e)s?|monitos|dibujitos|dibujos( animados)?|anime|animad[oa]s?|animacion)\b/g,
  Documentary: /\b(documentar(y|ies)|documentales?|docs?)\b/g,
};

/**
 * True when the text left after filter extraction names no title, person, or plot.
 * Pass the query's genre so a word that only restates it ("cartoons" with
 * genre=Animation) counts as filler too.
 */
export function isFillerQuery(query: string, genre?: string): boolean {
  let text = query.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const genreWords = genre ? GENRE_ONLY_WORDS[genre] : undefined;
  if (genreWords) text = text.replace(genreWords, " ");
  const tokens = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return tokens.every((t) => FILLER_WORDS.has(t));
}

/**
 * Least trustworthy inference first. `country` is dropped first: the rewrite has
 * inferred MX from nothing but a Spanish-language phrase ("películas animadas"), and
 * this catalog's production country rarely matches its characters' heritage. `decade`
 * next: a decade in the phrase is often the story's setting, not its release (ROADMAP
 * #16, Zoot Suit). `genre` last - when someone types "animation", that's the ask.
 */
const RELAX_ORDER: (keyof SearchFilters)[] = [
  "country",
  "decade",
  "theme",
  "inclusionType",
  "contentAdvisory",
  "kind",
  "genre",
];

/**
 * The filter sets to retry, in order, when the full set matched nothing: each drops one
 * more *inferred* filter. Filters the caller chose explicitly (UI facets) are never
 * dropped - an explicit facet that matches nothing should return nothing. This replaces
 * dropping every inferred filter at once, which turned "películas animadas" (a bad
 * country=MX next to a good genre=Animation) into an unfiltered, mostly live-action list.
 */
export function relaxedFilterSets(filters: SearchFilters, explicit: SearchFilters): SearchFilters[] {
  const sets: SearchFilters[] = [];
  let current: SearchFilters = { ...filters };
  for (const key of RELAX_ORDER) {
    if (current[key] === undefined || key in explicit) continue;
    current = { ...current };
    delete current[key];
    sets.push(current);
  }
  return sets;
}

/** What a title carries, for checking it against inferred filters. */
export interface TitleFacets {
  kind: string;
  yearStart: number;
  countries: string[];
  genres: string[];
  contentAdvisory: string | null;
  /** "theme:slug" / "inclusion_type:slug", confidence-gated like the visibility gate. */
  tags: string[];
}

/**
 * Words that support each inferred filter value, EN + ES, matched accent-stripped and
 * lowercased. A filter the query's own words don't support is a guess about the answer,
 * not part of the ask, so it shouldn't boost anything.
 *
 * Found live 2026-12-17 on the conversational golden queries (#389): "the maid for a
 * family in mexico city in the 70s" got kind=series, decade=1970, genre=Drama and buried
 * Roma (a 2018 film); "a boy who wants to be a musician but his family bans music" got
 * genre=Drama, theme=family, inclusionType=about_community and lifted Selena and Filly
 * Brown over Coco (Animation); "road trip with gael garcia bernal" got
 * inclusionType=led_by and genre=Comedy. Each matched guess is worth ~8 ranks.
 *
 * Nationality words are deliberately not evidence for `country` (only country names
 * are): see rulesRewrite - "Mexican family" describes the characters of a US-produced
 * title more often than not.
 */
const FILTER_EVIDENCE: { [K in keyof SearchFilters]-?: Partial<Record<string, RegExp>> } = {
  kind: {
    film: /\b(films?|movies?|peliculas?|pelis?|cine|feature)\b/,
    series: /\b(series|serie|shows?|tv|telenovelas?|sitcoms?|miniseries|docuseries|seasons?|temporadas?|episodes?|episodios?|network)\b/,
    special: /\b(specials?|especial(es)?|stand ?up)\b/,
  },
  // Handled by decadeEvidence (a decade can be the setting, not the release).
  decade: {},
  yearFrom: {},
  yearTo: {},
  country: {
    MX: /\bmexico\b/, CU: /\bcuba\b/, PR: /\bpuerto rico\b/, DO: /\b(dominican republic|republica dominicana)\b/,
    CO: /\bcolombia\b/, AR: /\bargentina\b/, BR: /\b(brazil|brasil)\b/, CL: /\bchile\b/, PE: /\bperu\b/,
    VE: /\bvenezuela\b/, GT: /\bguatemala\b/, SV: /\bel salvador\b/, HN: /\bhonduras\b/, NI: /\bnicaragua\b/,
    CR: /\bcosta rica\b/, PA: /\bpanama\b/, EC: /\becuador\b/, BO: /\bbolivia\b/, PY: /\bparaguay\b/,
    UY: /\buruguay\b/, ES: /\b(spain|espana)\b/, US: /\b(united states|usa|estados unidos)\b/,
  },
  genre: {
    Animation: /\b(animated|animations?|cartoons?|caricaturas?|monitos|dibujitos|anime|animad[oa]s?|animacion|dibujos)\b/,
    Family: /\b(kids|children|family friendly|ninos|infantil(es)?|for the whole family)\b/,
    Comedy: /\b(comed(y|ies)|comedias?|funny|sitcoms?|parod(y|ies)|parodias?|stand ?up|humou?r|comic[ao]?)\b/,
    Drama: /\b(dramas?|dramatic[ao]?)\b/,
    Documentary: /\b(documentar(y|ies)|docs?|documentales?|docuseries)\b/,
    Music: /\b(musicals?|musicales?|music|musica|musicians?|musicos?|singers?|cantantes?|concerts?|conciertos?)\b/,
    Romance: /\b(romance|romantic[ao]?|love stor(y|ies)|amor)\b/,
    Crime: /\b(crime|crimen|narco\w*|cartels?|gangs?|pandillas?|mafia|police|policia|detectives?|heist)\b/,
    Thriller: /\b(thrillers?|suspense|suspenso)\b/,
    Action: /\b(action|accion)\b/,
    Horror: /\b(horror|terror|scary|miedo|ghosts?|fantasmas?)\b/,
    War: /\b(war|wars|guerras?)\b/,
    // Not "historia": in Spanish it means story.
    History: /\b(history|historical|historic[ao]|period piece)\b/,
  },
  contentAdvisory: {
    general: /\b(kids|children|family friendly|ninos|infantil(es)?|all ages)\b/,
    mature: /\b(mature|adults?|adultos|violent|violence|violencia|explicit[ao]?|r rated)\b/,
  },
  theme: {
    immigration: /\b(\w*migra\w*|undocumented|indocumentad\w*|deport\w*|refugees?|refugiad\w*)\b/,
    family: /\bfamil\w*/,
    identity: /\b(identit\w*|identidad)\b/,
    labor: /\b(labou?r|workers?|farmworkers?|unions?|strikes?|trabajador\w*|huelgas?|campesin\w*|sindicat\w*)\b/,
    diaspora: /\b(diaspora|exiles?|exilio|emigr\w*)\b/,
    coming_of_age: /\b(coming of age|teens?|teenagers?|adolescen\w*|growing up|quincea\w*|youth|juventud)\b/,
    borderlands: /\b(borders?|borderlands?|fronteras?)\b/,
    class: /\b(class|poverty|poor|wealth\w*|pobreza|clase)\b/,
    faith: /\b(faith|religio\w*|church|iglesia|catholic|catolic\w*|santeria|curander\w*)\b/,
    music: /\b(music|musica|musicians?|musicos?|singers?|cantantes?|songs?|canciones|mariachi|salsa|reggaeton|cumbia|banda)\b/,
    activism: /\b(activis\w*|protests?|protestas?|movement|movimiento|civil rights|organiz\w*|strikes?|huelgas?)\b/,
    queer_latino: /\b(queer|gay|lesbian\w*|transgender|trans|lgbt\w*|drag)\b/,
    indigenous: /\b(indigen\w*|native|nativ[ao]s?|mayan?s?|quechua|mapuche|zapotec\w*|mixtec\w*|aymara|wayuu|guarani)\b/,
    afro_latino: /\b(afro\w*|black)\b/,
  },
  inclusionType: {
    led_by: /\b(direct\w*|dirig\w*|showrunners?|filmmakers?|cineastas?)\b/,
    created_by: /\b(written|writers?|wrote|created|creators?|escrit\w*|guion\w*|cread[oa]s?)\b/,
    starring: /\b(starring|stars?|actors?|actress\w*|actriz|lead|leads|protagon\w*)\b/,
    about_community: /\b(communit(y|ies)|comunidad\w*|neighbou?rhoods?|barrios?)\b/,
    breakthrough: /\b(breakthrough|first|primer[oa]?|pioneer\w*|groundbreaking)\b/,
    produced_by: /\bproduc\w*/,
  },
};

const DECADE_MENTION = /\b(?:(?:19|20)?\d0 ?s|anos (?:19|20)?\d0|sixties|seventies|eighties|nineties|sesentas?|setentas?|ochentas?|noventas?)\b/g;
/** "in the 70s", "set in the 1980s", "durante los 80": the story's setting, not its release. */
const SETTING_BEFORE = /\b(in|during|set in|en|durante)\s+(the\s+|los\s+|las\s+)?(early\s+|late\s+|mid\s+)?$/;

/** A decade the query names as a release era ("90s sitcoms"), not as a setting. */
function decadeEvidence(text: string): boolean {
  for (const m of text.matchAll(DECADE_MENTION)) {
    if (!SETTING_BEFORE.test(text.slice(0, m.index))) return true;
  }
  return false;
}

function normalizeForEvidence(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/(\d)'s\b/g, "$1s")
    .replace(/[^\p{L}\p{N}]+/gu, " ");
}

/**
 * What an inferred filter the query's words don't support counts for, against 1 for one
 * they do. Not 0: the rewrite's habitual guesses (kind=film, about_community, Drama) are
 * a fair prior for a typical canon title, and dropping them entirely cost more queries
 * than it fixed (2026-12-18, 104 queries: Coco and Gael Garcia Bernal fixed, Real Women
 * Have Curves and Like Water for Chocolate lost).
 */
export const UNSUPPORTED_GUESS_WEIGHT = 0.5;

/**
 * The inferred filters the user's own words support. These boost in full; the rest are
 * the rewrite's guesses about the answer (see FILTER_EVIDENCE, UNSUPPORTED_GUESS_WEIGHT).
 */
export function supportedInferredFilters(query: string, inferred: SearchFilters): SearchFilters {
  const text = normalizeForEvidence(query);
  const kept: SearchFilters = {};
  for (const [key, value] of Object.entries(inferred) as [keyof SearchFilters, string | number | undefined][]) {
    if (value === undefined) continue;
    const supported =
      key === "decade" ? decadeEvidence(text) : (FILTER_EVIDENCE[key][String(value)]?.test(text) ?? false);
    if (supported) (kept as Record<string, unknown>)[key] = value;
  }
  return kept;
}

/** How many of the inferred filters a title satisfies. */
export function countFacetMatches(facets: TitleFacets, inferred: SearchFilters): number {
  let n = 0;
  if (inferred.kind && facets.kind === inferred.kind) n++;
  if (inferred.decade && Math.floor(facets.yearStart / 10) * 10 === inferred.decade) n++;
  if (inferred.country && facets.countries.includes(inferred.country)) n++;
  if (inferred.genre && facets.genres.includes(inferred.genre)) n++;
  if (inferred.contentAdvisory && facets.contentAdvisory === inferred.contentAdvisory) n++;
  if (inferred.theme && facets.tags.includes(`theme:${inferred.theme}`)) n++;
  if (inferred.inclusionType && facets.tags.includes(`inclusion_type:${inferred.inclusionType}`)) n++;
  return n;
}

/**
 * Per matched inferred filter, in reciprocal-rank units (1/(60+rank)): 0.002 is worth
 * roughly 8 rank positions near the top of the list. Enough to lift a title that matches
 * what the rewrite understood above one that doesn't, not enough for a pile of wrong
 * guesses (the rewrite often emits 4-5 filters) to bury the text's best match.
 */
export const BOOST_PER_MATCH = 0.002;

/**
 * Re-rank retrieval hits so inferred filters count as evidence rather than requirements.
 * Uses rank, not the retriever's raw score, so the same boost means the same thing for
 * BM25, cosine, and RRF-fused lists alike.
 */
export function rerankWithBoosts<T extends { titleId: string }>(
  hits: T[],
  matchesFor: (titleId: string) => number,
): (T & { score: number })[] {
  return hits
    .map((h, rank) => ({ ...h, score: 1 / (60 + rank + 1) + BOOST_PER_MATCH * matchesFor(h.titleId) }))
    .sort((a, b) => b.score - a.score);
}
