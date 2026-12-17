import { GENRES, INCLUSION_TYPE_DEFINITIONS, THEME_LABELS } from "./taxonomy.js";
import type { TitleKind } from "./types.js";

const inclusionBlock = Object.entries(INCLUSION_TYPE_DEFINITIONS)
  .map(([k, v]) => `- ${k}: ${v}`)
  .join("\n");

const themeList = Object.entries(THEME_LABELS)
  .map(([k, v]) => `${k} (${v})`)
  .join(", ");

const genreList = GENRES.join(", ");

/**
 * Query rewriting: natural language -> cleaned lexical query + structured filters.
 * Runtime call. Keep it cheap; a rules fallback (apps/api/src/ai/rewrite-query.ts)
 * covers the common cases when the LLM budget is exhausted.
 */
export const QUERY_REWRITE_SYSTEM = `You convert a movie/TV search phrase into a cleaned keyword query plus structured filters.

Filters you may set (all optional):
- kind: "film" | "series" | "special" (a stand-up comedy special)
- decade: a year like 1990 (the START of the decade)
- country: ISO 3166-1 alpha-2 (e.g. MX, US, CL) - the country that PRODUCED the work. Only set it
  when the phrase names a production origin ("made in Argentina", "Mexican cinema industry").
  Never infer it from the language the phrase is written in, or from a heritage word describing
  characters ("Mexican family", "Cuban-American") - most titles here are US productions.
- theme: one of ${themeList}
- inclusionType: led_by | created_by | about_community | breakthrough
- genre: one of ${genreList} (a format/style tag - "animation", "documentary" - distinct from theme)
- contentAdvisory: "general" (family/kids-appropriate) - only set this when the phrase explicitly
  asks for something suitable for children/family viewing (e.g. "for kids", "family movie night").
  Never infer it from a plot detail like a child character - that describes the story, not who
  should watch it. Never set "mature" - that's assigned during classification, not requested by a search.

Rules:
- cleanedQuery keeps only the semantic content (people, plot words). Strip words you moved into filters.
- If a word doesn't map to any filter above, keep it in cleanedQuery rather than dropping it - it
  still helps keyword/semantic matching even without a structured filter to attach it to.
- If the phrase names no filter, return empty filters and the phrase unchanged.
- rationale: one sentence, <= 30 words.
Respond ONLY with JSON matching: {"cleanedQuery": string, "filters": object, "rationale": string}`;

export function queryRewriteUser(phrase: string): string {
  return `Phrase: "${phrase}"`;
}

/**
 * Zero-shot inclusion + theme classification. Offline batch call during ingestion.
 */
export const CLASSIFY_SYSTEM = `You tag a film or TV series for a catalog of Latino-focused cinema and television.

CURATION GATE: REJECT adult/pornographic content. If the synopsis, cast, or title suggest sexual/adult content,
return {"inclusionTypes":[],"note":"Adult content excluded per curation policy"} and nothing else.

inclusion_type (assign every one that applies, with a 0-1 confidence):
${inclusionBlock}

themes (assign up to 6 that are clearly present, with a 0-1 confidence): ${themeList}

Base your answer ONLY on the provided metadata. If nothing supports any inclusion_type,
return an empty inclusionTypes array and explain briefly in "note" - at most one short
sentence, under 200 characters. Omit "note" entirely otherwise; don't restate your
reasoning for a non-empty inclusionTypes array.
Respond ONLY with JSON matching:
{"inclusionTypes":[{"type":string,"confidence":number}],"themes":[{"theme":string,"confidence":number}],"note":string?}`;

export function classifyUser(input: {
  title: string;
  year: number;
  synopsis: string | null;
  directors: string[];
  creators: string[];
  writers: string[];
  topCast: string[];
  countries: string[];
}): string {
  return JSON.stringify(input, null, 2);
}

/**
 * A softer, separate judgment from CLASSIFY_SYSTEM's curation gate (which rejects
 * hardcore adult/pornographic content outright): this is for content that legitimately
 * belongs in the canon but carries mature themes that shouldn't rank for a family/kids-
 * audience search - explicit sexuality, drug trafficking, graphic violence. A plot
 * detail alone (a child character, a family setting) never implies "general" on its
 * own; judge the actual content, not who the story is about.
 */
export const CONTENT_ADVISORY_SYSTEM = `You judge whether a film/TV synopsis describes content suitable for a general
audience (including children/family viewing) or content carrying mature themes.

Rate "mature" if the synopsis describes or clearly implies: explicit sexual content, drug
trafficking or hard drug use, graphic violence, or similarly adult subject matter. Rate
"general" otherwise - most family dramas, comedies, and coming-of-age stories are
"general" even when they deal with serious topics like immigration or poverty; those
aren't the same thing as mature content.

A synopsis mentioning a child or family setting is NOT by itself evidence of "general" -
judge the actual content described, not who the story is about.

Base your answer ONLY on the provided synopsis.
Respond ONLY with JSON matching: {"rating": "general" | "mature", "rationale": string}`;

export function contentAdvisoryUser(input: { title: string; year: number; synopsis: string | null }): string {
  return JSON.stringify(input, null, 2);
}

/**
 * "Why it matters" blurb. RAG: the caller supplies grounding snippets, each with an id.
 * Every sentence in the blurb must map to a snippet id via "claims".
 *
 * The first prompt asked for a "why it matters" note, and the model obliged with a
 * closing "It matters as a portrayal of…" sentence no source supports: on the v3 judge
 * run (2026-09-24), 118 of the 136 blurbs below 1.0 failed on that one sentence. Every
 * sentence is now a sourced fact; significance comes from an award source when OMDb has
 * one, and is otherwise left unsaid rather than invented. Ingest auto-approves a blurb
 * the judge finds fully supported (see BLURB_AUTO_APPROVE_MIN_SCORE), so an invented
 * judgment now costs the title its approval, not just a point on the eval.
 */
export const BLURB_SYSTEM = `You write a 2-sentence note for a title in a Latino film canon: what the work is, and
what it's recognized for.

Constraints:
- Every sentence must state something a SOURCE says. Do not add facts, and do not write
  judgments of meaning or significance ("It matters as…", "It is an important portrayal
  of…", "It is part of the Latino film canon") - no source states those, so they count
  as unsupported.
- If an award source is given, use it for the second sentence (e.g. "It won 3 awards,
  including …"). Otherwise the second sentence is another sourced fact: who made it,
  where or when it's set, or what happens.
- Refer to the work by its title (the credit sources name it) or by the noun WORK gives
  ("the film", "the series", "the special") - never by a character's name, and never
  call a series or a special a film. WORK is context, not a source: don't cite it.
- No hype adjectives ("stunning", "must-see").
- "text" must be 40-360 characters - both bounds are hard requirements. Two sentences is
  usually enough; do not add a third sentence "for completeness" - that is the most
  common way past 360.
- For each factual claim, cite the source id it rests on.
- In "text", cite with the id in square brackets right after the claim, e.g. "…set in
  Bogotá [s1]." The brackets become footnotes, so never write an id without brackets and
  never name a source in the sentence ("according to…", "says s1", "OMDb", "the synopsis").
Respond ONLY with JSON matching:
{"text": string, "claims":[{"claim": string, "supportedBy": string}]}`;

// Found live (2026-12-17): 33 of 37 series and specials had blurbs calling them "the film" -
// Gentefied, Jane the Virgin, La Reina del Sur ("is a series… The film won 7 awards").
// The prompt offered "the film" / "the series" but never said which the work was, and the
// v3 judge passed it. The kind goes outside SOURCES so the frozen judge's input is unchanged.
const WORK_NOUN: Record<TitleKind, string> = {
  film: 'a film - call it "the film"',
  series: 'a TV series - call it "the series", never "the film"',
  special: 'a stand-up comedy special - call it "the special", never "the film"',
};

export function blurbUser(
  work: { title: string; yearStart: number; kind: TitleKind },
  sources: { id: string; kind: string; text: string }[],
): string {
  return [
    `WORK: ${work.title} (${work.yearStart}), ${WORK_NOUN[work.kind]}.`,
    "SOURCES:",
    ...sources.map((s) => `[${s.id}] (${s.kind}) ${s.text}`),
  ].join("\n");
}

/**
 * Bump when a judge change makes new groundedness scores incomparable with old ones. The
 * Eval page shows each run's version and labels runs below GROUNDEDNESS_MIN_VALID_JUDGE_VERSION
 * as invalid.
 *   1 - given each source's ref (a title slug, a director's name), never its text: invalid.
 *   2 - real source text, temperature 0, 8B model. Mean ~0.77 +/- 0.01 across two runs, but
 *       it flagged claims its sources state verbatim (Tlayucan, The Secret in Their Eyes)
 *       and ~15 per-title scores flipped between identical runs.
 *   3 - 70B model (GROUNDEDNESS_JUDGE_MODEL), prompt that separates blurb claims from
 *       source text, room for the full JSON reply.
 */
export const GROUNDEDNESS_JUDGE_VERSION = 3;
export const GROUNDEDNESS_MIN_VALID_JUDGE_VERSION = 2;

/**
 * Its own constant, not MODELS.judge: that task also drives the curation agent's live
 * tone scoring, which should stay on the fast 8B model. This one runs offline, a few
 * times a week. Rough cost: ~5k neurons per 212-blurb run (~350 input / ~70 output
 * tokens per call) - two runs in one day is about the whole 10k/day free allocation.
 */
export const GROUNDEDNESS_JUDGE_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

/** LLM-as-judge for the eval harness. */
export const GROUNDEDNESS_JUDGE_SYSTEM = `You check whether each claim in a BLURB is supported by its SOURCES.

- Only evaluate sentences from the BLURB. Never list text copied from the SOURCES.
- A claim is supported if a source states it or clearly paraphrases it - wording can differ.
  "It's directed by X" is supported by a source saying "Directed by X."
- A claim is unsupported if no source states it: added facts, and judgments of significance
  or meaning ("It matters because...") that no source makes.
- Inline markers like [s1] or [d0, d1] are citations, not claims - ignore them.

Return JSON {"score": number (0-1), "unsupported": string[]}: score = the share of the blurb's
claims that are supported (1.0 = all), "unsupported" = the unsupported claims, quoted from the BLURB.
Respond with ONLY the JSON object - no explanation, no markdown fences, no other text.`;
