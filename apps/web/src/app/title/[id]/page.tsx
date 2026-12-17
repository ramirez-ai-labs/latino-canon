import { cache } from "react";
import { Backdrop } from "@/components/Backdrop";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { Theme } from "@latino-canon/core";
import {
  CONTEXT_NOTE_CATEGORY_LABELS,
  INCLUSION_TYPE_LABELS,
  isShortFilm,
  ledByLabel,
  primaryCreativeLead,
  REPRESENTATION_HANDLING_DEFINITIONS,
  REPRESENTATION_HANDLING_LABELS,
  splitCitations,
  THEME_LABELS,
  watchState,
  type WatchState,
} from "@latino-canon/core";
import { backdropUrl, ApiError, getSimilarTitles, getTitle, posterUrl, search } from "@/lib/api";
import { formatCountries } from "@/lib/countries";
import { sourceLink, type SourceLink } from "@/lib/source-links";
import { Badge, inclusionTone } from "@/components/ui/Badge";
import { TitleCard } from "@/components/TitleCard";
import { Rail, RailItem } from "@/components/ui/Rail";

export const dynamic = "force-dynamic";

/**
 * Only a 404 means the title doesn't exist. Any other failure (api down, rate-limited)
 * used to render "not found" too - an outage passed off as a missing title - and now
 * reaches app/error.tsx. cache() shares one api call between generateMetadata and the page.
 */
const loadTitle = cache(async (id: string) => {
  try {
    return await getTitle(id);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
});

/** Per-title <title>/description/Open Graph - these pages are the ones worth sharing and indexing. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const title = await loadTitle((await params).id);
  if (!title) return { title: "Not found" };

  const blurb = title.blurb
    ? splitCitations(title.blurb.text)
        .map((part) => ("text" in part ? part.text : ""))
        .join("")
    : null;
  const text = (blurb ?? title.synopsis ?? "").replace(/\s+/g, " ").trim();
  const description = text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text || undefined;
  const poster = posterUrl(title.posterKey);
  const name = `${title.title} (${title.yearStart})`;

  return {
    title: name,
    description,
    openGraph: {
      title: name,
      description,
      type: title.kind === "series" ? "video.tv_show" : "video.movie",
      // Only an absolute URL is usable by a link-preview crawler; the placeholder isn't.
      ...(poster.startsWith("http") ? { images: [poster] } : {}),
    },
  };
}

export default async function TitlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const title = await loadTitle(id);
  if (!title) notFound();

  // Director if credited, else the first-ordered creator - same fallback db/cards.ts's
  // hydrateCards uses for TitleCard.directorGender - drives led_by's gendered label.
  const directorGender = primaryCreativeLead(title.credits)?.person.gender ?? null;
  const countries = formatCountries(title.country);

  // "More like this": the title's nearest neighbors in embedding space (GET
  // /titles/:id/similar - no model call). This rail used to be every title sharing one
  // theme tag, which ranked Coco's neighbors by a single label rather than by story. The
  // theme list stays as the fallback for a title that has no vector yet (mid-ingest) or
  // when the call fails, so the rail never disappears for a reason the reader can't see.
  const similar = await getSimilarTitles(title.id).catch(() => ({ results: [] }));
  const primaryTheme = title.tags.find((t) => t.kind === "theme")?.slug as Theme | undefined;
  // Found 2026-12-17: Gentefied's page said "the companies made the film" (see #371 for the
  // same mistake in 32 blurbs).
  const workNoun = title.kind;
  const related =
    similar.results.length > 0
      ? similar.results
      : primaryTheme
        ? (await search({ theme: primaryTheme, mode: "lexical", limit: 9 }).catch(() => ({ results: [] })))
            .results.filter((t) => t.id !== title.id)
            .slice(0, 8)
        : [];

  const backdrop = backdropUrl(title.backdropKey);

  return (
    <article className="relative isolate">
      {/* The streaming-style header: the backdrop behind the poster and title block, fading
          into the page. Without one, the page starts at the poster as before. */}
      {backdrop && <Backdrop src={backdrop} className="-top-40 h-[600px] sm:h-[680px]" />}
      <div className={`relative grid grid-cols-1 gap-8 sm:grid-cols-[240px_1fr] ${backdrop ? "pt-32 sm:pt-48" : ""}`}>
        <div className="group relative aspect-2/3 w-full overflow-hidden rounded-2xl bg-surface-raised shadow-[var(--shadow-xl)] animate-slide-in-up">
          <Image src={posterUrl(title.posterKey)} alt="" fill sizes="240px" className="object-cover" priority />
        </div>
        <div className="glass-heavy animate-slide-in-up rounded-2xl p-6" style={{ animationDelay: "80ms" }}>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title.title}</h1>
          {title.yearStart >= 2026 && <Badge variant="solid">✨ New to Canon</Badge>}
          {title.oscarWin && <Badge variant="oscar" title={title.oscarWin}>🏆 {title.oscarWin}</Badge>}
          {isShortFilm(title) && <Badge title={`${title.runtime} minutes`}>Short film</Badge>}
        </div>
        <p className="mt-1 text-muted">
          {title.yearStart}
          {title.yearEnd ? `–${title.yearEnd}` : ""} · {isShortFilm(title) ? "short film" : title.kind}
          {countries.primary && ` · ${countries.primary}`}
        </p>
        <WhereToWatch state={watchState(title)} />

        {title.representationHandling && (
          <p className="mt-3 rounded-lg border-l-[3px] border-gold bg-gold/10 px-3 py-2 text-sm">
            {REPRESENTATION_HANDLING_LABELS[title.representationHandling]} —{" "}
            {REPRESENTATION_HANDLING_DEFINITIONS[title.representationHandling]}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {title.tags
            .filter((t) => t.kind === "inclusion_type")
            .map((t) => (
              <Badge key={t.slug} variant="confetti" className={inclusionTone(t.slug)} title={`${Math.round(t.confidence * 100)}% · ${t.source}`}>
                {t.slug === "led_by"
                  ? ledByLabel(directorGender)
                  : (INCLUSION_TYPE_LABELS[t.slug as keyof typeof INCLUSION_TYPE_LABELS] ?? t.label)}
              </Badge>
            ))}
          {title.tags
            .filter((t) => t.kind === "theme")
            .map((t) => (
              <Badge key={t.slug} variant="theme">{THEME_LABELS[t.slug as keyof typeof THEME_LABELS] ?? t.label}</Badge>
            ))}
        </div>

        {(title.credits.length > 0 || Boolean(title.runtime) || Boolean(countries.primary)) && (
          <section className="mt-6 space-y-1.5 text-[0.9rem]">
            {title.credits.filter((c) => c.role === "creator" || c.role === "director").length > 0 && (
              <p>
                <strong>{title.credits.some((c) => c.role === "creator") ? "Created by" : "Directed by"}:</strong>{" "}
                {title.credits
                  .filter((c) => c.role === "creator" || c.role === "director")
                  .map((c) => c.person.name)
                  .join(", ")}
              </p>
            )}
            {title.credits.filter((c) => c.role === "cast").length > 0 && (
              <p>
                <strong>Starring:</strong>{" "}
                {title.credits
                  .filter((c) => c.role === "cast")
                  .slice(0, 6)
                  .map((c) => c.person.name)
                  .join(", ")}
              </p>
            )}
            {title.runtime ? (
              <p>
                <strong>Runtime:</strong> {title.runtime} min
              </p>
            ) : null}
            {/* Spelled out in the page, not a tooltip: a phone has no hover, and "Norway"
                beside "Latino-directed" needs its explanation where the reader sees it. */}
            {countries.primary && (
              <>
                <p>
                  <strong>Produced in:</strong> {countries.primary}
                </p>
                {countries.coProducers && (
                  <p>
                    <strong>Co-produced with:</strong> {countries.coProducers}
                  </p>
                )}
                <p className="text-sm text-muted">
                  {countries.coProducers
                    ? `The countries whose companies made or helped pay for the ${workNoun}, from TMDB. A co-producer shares the funding; ${countries.coProducers} backing it doesn't change whose story or ${workNoun} it is.`
                    : `The countries whose companies made the ${workNoun}, from TMDB.`}
                </p>
              </>
            )}
          </section>
        )}

        {title.blurb && (
          <section className="mt-6">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              Why it matters
              <Badge title={`Generated by ${title.blurb.model}, editor-approved`}>AI-assisted</Badge>
            </h2>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-text/90">
              {/* Inline [s1]/[d0] citations become numbered footnotes; a marker with no
                  matching source is dropped rather than shown raw. */}
              {splitCitations(title.blurb.text).map((part, i) => {
                if ("text" in part) return <span key={i}>{part.text}</span>;
                const n = title.blurb!.sources.findIndex((s) => s.id === part.cite);
                return n < 0 ? null : (
                  <sup key={i}>
                    <a href={`#source-${part.cite}`} className="text-accent hover:underline">
                      {n + 1}
                    </a>
                  </sup>
                );
              })}
            </p>
            {title.blurb.sources.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-muted transition-colors hover:text-text">Sources</summary>
                <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm text-muted">
                  {title.blurb.sources.map((s, i) => (
                    <li key={i} id={s.id ? `source-${s.id}` : undefined}>
                      <strong className="text-text/80">{s.kind}</strong> — {s.text ?? s.quote ?? s.ref}
                      <SourceOrigin link={sourceLink(s, title)} />
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </section>
        )}

        {title.synopsis && (
          <section className="mt-6">
            <h2 className="text-base font-semibold">Synopsis</h2>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-text/90">{title.synopsis}</p>
          </section>
        )}

        {title.contextNotes.length > 0 && (
          <section className="mt-6">
            <h2 className="text-base font-semibold">Representation notes</h2>
            {title.contextNotes.map((note, i) => (
              <div key={i} className="mt-3">
                <Badge title={note.status === "review_required" ? "Still under editorial review" : "Confirmed"}>
                  {CONTEXT_NOTE_CATEGORY_LABELS[note.category]}
                </Badge>
                <p className="mt-1.5 text-[0.95rem] leading-relaxed text-text/90">{note.summary}</p>
                {note.sources.length > 0 && (
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-sm text-muted transition-colors hover:text-text">Sources</summary>
                    <ul className="mt-1.5 space-y-1 text-sm text-muted">
                      {note.sources.map((s, j) => (
                        <li key={j}>
                          <strong className="text-text/80">{s.kind}</strong> — {s.quote ?? s.ref}
                          {/* A quoted source used to hide its URL entirely; the link keeps it checkable. */}
                          <SourceOrigin link={sourceLink(s, title)} />
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ))}
          </section>
        )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-bold tracking-tight">
            {similar.results.length > 0 ? "More like this" : "Related titles"}
          </h2>
          <Rail>
            {related.map((t, i) => (
              <RailItem
                key={t.id}
                className="w-[38vw] sm:w-[180px]"
                style={{ animation: `slide-in-up 0.5s ease-out ${i * 60}ms both` }}
              >
                <TitleCard title={t} />
              </RailItem>
            ))}
          </Rail>
        </section>
      )}
    </article>
  );
}

/** "· TMDB ↗" after a source: the site it came from, linked so the reader can check it. */
/**
 * A link to TMDB's watch page, where the reader picks a country and their services - the
 * site doesn't list offers itself (docs/design/WHERE_TO_WATCH.md). A title TMDB lists no
 * US offers for says so instead of linking to TMDB's "There are no offers".
 */
function WhereToWatch({ state }: { state: WatchState }) {
  if (state.kind === "none") return null;
  const checked = (iso: string) =>
    ` Checked ${new Date(iso).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}.`;
  const tmdbLink = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
      {label}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only"> (opens TMDB in a new tab)</span>
    </a>
  );

  // A title with US offers gets a button, the one action a streaming page leads with
  // (2026-12-17). It was a small text link under the year.
  if (state.kind === "link") {
    return (
      <a
        href={state.href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex items-center rounded-full bg-accent px-5 py-2 text-sm font-semibold text-bg shadow-[var(--shadow-md)] transition-colors hover:bg-accent/90"
      >
        Where to watch
        <span aria-hidden="true">&nbsp;↗</span>
        <span className="sr-only"> (opens TMDB in a new tab)</span>
      </a>
    );
  }

  return (
    <p className="mt-2 text-sm">
      {state.kind === "elsewhere" && (
        <span className="text-muted">
          Not available in the US right now. {tmdbLink(state.href, "See other countries on TMDB")}
          {checked(state.checkedAt)}
        </span>
      )}
      {state.kind === "nowhere" && (
        <span className="text-muted">
          Not available to stream, rent or buy right now.{checked(state.checkedAt)}
        </span>
      )}
    </p>
  );
}

function SourceOrigin({ link }: { link: SourceLink | null }) {
  if (!link) return null;
  return (
    <>
      {" · "}
      <a href={link.href} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
        {link.label}
        <span aria-hidden="true"> ↗</span>
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </>
  );
}
