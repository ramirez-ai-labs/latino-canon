import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";
import {
  INCLUSION_TYPE_LABELS,
  THEME_LABELS,
  type InclusionType,
  type SearchFilters,
  type SearchResponse,
  type Theme,
} from "@latino-canon/core";
import { RowCard } from "@/components/RowCard";
import { ActorChip } from "./actors";
import { cn } from "@/lib/utils";

/**
 * The live search demo's queries. Each was run against live search on 2026-12-17 and put
 * the right titles in its top 4; half-remembered plots in Spanish ("la familia con
 * poderes mágicos…") and several English plot queries (Roma, Coco) did not, so they're
 * not here (ROADMAP 5/5b). A demo query that stops working shows it live, on purpose -
 * but check these before a talk, and only swap in a query you've run.
 */
export const DEMO_QUERIES = [
  {
    key: "plot",
    label: "Describe the plot",
    q: "the family with magic powers hidden in the mountains of colombia",
    point: "None of these words is the film's title. Search matched the meaning of the description.",
  },
  {
    key: "ask",
    label: "Ask like you'd ask a friend",
    q: "horror movies from argentina",
    point:
      "The AI guessed what you're after and moved those titles up - but it hid nothing. A guess that's wrong can't hide the film you meant.",
  },
] as const;

export type DemoKey = (typeof DEMO_QUERIES)[number]["key"];

const regionName = (() => {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return (code: string) => names.of(code) ?? code;
  } catch {
    return (code: string) => code;
  }
})();

/** The AI's guessed filters, in words a reader knows. */
function guesses(f: SearchFilters): string[] {
  const out: string[] = [];
  if (f.kind) out.push(f.kind === "film" ? "a film" : f.kind === "series" ? "a series" : "a comedy special");
  if (f.genre) out.push(f.genre.toLowerCase());
  if (f.country) out.push(`from ${regionName(f.country)}`);
  if (f.decade) out.push(`from the ${f.decade}s`);
  if (f.yearFrom || f.yearTo) out.push(`released ${f.yearFrom ?? "…"}-${f.yearTo ?? "…"}`);
  if (f.theme) out.push(`about ${(THEME_LABELS[f.theme as Theme] ?? f.theme).toLowerCase()}`);
  if (f.inclusionType) out.push(INCLUSION_TYPE_LABELS[f.inclusionType as InclusionType] ?? f.inclusionType);
  return out;
}

export function SearchDemo({ active, res }: { active: DemoKey; res: SearchResponse | null }) {
  const demo = DEMO_QUERIES.find((d) => d.key === active) ?? DEMO_QUERIES[0];
  const interp = res?.interpretation;
  const guessed = interp ? guesses(interp.filters) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Example searches">
        {DEMO_QUERIES.map((d) => (
          <Link
            key={d.key}
            href={`/how-ai-works?demo=${d.key}#search-demo`}
            scroll={false}
            role="tab"
            aria-selected={d.key === demo.key}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm transition-colors",
              d.key === demo.key ? "border-accent bg-accent text-on-accent" : "border-border text-text/80 hover:border-accent",
            )}
          >
            {d.label}
          </Link>
        ))}
      </div>

      <div className="grid items-stretch gap-3 lg:grid-cols-[1fr_auto_1.3fr]">
        <div className="rounded-lg border border-border bg-surface p-5">
          <ActorChip actor="person">You type</ActorChip>
          <p className="mt-3 font-display text-2xl leading-snug">
            <Quote className="mr-1 inline size-5 -translate-y-1 text-text/30" aria-hidden />
            {demo.q}
          </p>
        </div>
        <ArrowRight className="hidden size-6 self-center text-text/30 lg:block" aria-hidden />
        <div className="rounded-lg border-2 border-accent/50 bg-accent/5 p-5">
          <ActorChip actor="ai">The AI reads it</ActorChip>
          {interp && (interp.cleanedQuery || guessed.length > 0) ? (
            <div className="mt-3 space-y-3 text-[0.95rem]">
              {interp.cleanedQuery && (
                <p>
                  <span className="text-muted">Key words: </span>
                  <strong>{interp.cleanedQuery}</strong>
                </p>
              )}
              {guessed.length > 0 && (
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="text-muted">Its guess: you want</span>
                  {guessed.map((g) => (
                    <span key={g} className="rounded-full bg-accent/15 px-2.5 py-0.5 text-sm font-semibold text-accent">
                      {g}
                    </span>
                  ))}
                </p>
              )}
              {interp.rationale && (
                <p className="border-l-2 border-accent/40 pl-3 text-sm italic text-text/75">
                  In its own words: &ldquo;{interp.rationale}&rdquo;
                </p>
              )}
              {interp.filterMode === "boost" && guessed.length > 0 && (
                <p className="text-sm font-semibold">Guesses move titles up. They never hide one.</p>
              )}
            </div>
          ) : (
            <p className="mt-3 text-[0.95rem] text-text/80">
              No filters to guess here, so search goes straight to meaning: it compares what you described with what
              every film is about.
            </p>
          )}
        </div>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">What came back, live</h3>
          <Link href={`/search?q=${encodeURIComponent(demo.q)}`} className="text-sm text-accent hover:underline">
            Run it on the search page →
          </Link>
        </div>
        {res && res.results.length > 0 ? (
          <ol className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {res.results.slice(0, 4).map((t) => (
              <li key={t.id}>
                <RowCard title={t} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-lg border border-border p-4 text-sm text-muted">
            Search didn&apos;t answer just now. Try it on the search page.
          </p>
        )}
        <p className="mt-3 text-sm text-text/80">{demo.point}</p>
        {res?.degraded && (
          <p className="mt-2 text-sm text-muted">
            The AI is resting right now (today&apos;s free budget ran out), so these are keyword results only - search
            still works without it.
          </p>
        )}
      </div>
    </div>
  );
}
