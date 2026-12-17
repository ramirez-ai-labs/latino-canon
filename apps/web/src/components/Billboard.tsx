import Link from "next/link";
import { isShortFilm, primaryCreativeLead, stripCitations, watchState, type Title } from "@latino-canon/core";
import { Backdrop } from "@/components/Backdrop";
import { formatCountries } from "@/lib/countries";

/**
 * The home page's featured title, streaming-style: full-bleed backdrop, the title large,
 * its sourced note, and two actions. The note is the title's approved blurb - the same
 * grounded text the title page shows - so the billboard says why a title is in the canon,
 * not a marketing line. Rendered only for a title with a cached backdrop.
 */
export function Billboard({ title, backdrop }: { title: Title; backdrop: string }) {
  const lead = primaryCreativeLead(title.credits);
  const country = formatCountries(title.country).primary;
  const watch = watchState(title);
  const kindLabel = isShortFilm(title) ? "Short film" : title.kind === "film" ? "Film" : title.kind === "series" ? "Series" : "Special";
  const meta = [
    `${title.yearStart}${title.yearEnd ? `–${title.yearEnd}` : ""}`,
    kindLabel,
    lead ? `${lead.role === "director" ? "Directed by" : "Created by"} ${lead.person.name}` : null,
    country,
  ].filter(Boolean);

  return (
    <section className="relative isolate flex min-h-[460px] items-end pb-4 pt-40 sm:min-h-[560px] sm:pt-56" aria-labelledby="billboard-title">
      <Backdrop src={backdrop} variant="billboard" className="-top-10 h-[calc(100%+2.5rem)]" />
      <div className="max-w-xl animate-slide-in-up">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">From the Core Canon</p>
        <h2 id="billboard-title" className="mt-3 text-balance text-4xl font-800 leading-[1.05] tracking-tight sm:text-6xl">
          {title.title}
        </h2>
        <p className="mt-3 text-sm font-medium text-text/80">{meta.join(" · ")}</p>
        {/* Approved only: the public api also returns a held blurb, which the site hides. */}
        {title.blurb?.approved && (
          <p className="mt-4 line-clamp-3 text-base leading-relaxed text-text/90 sm:text-lg">{stripCitations(title.blurb.text)}</p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/title/${title.id}`}
            className="inline-flex items-center rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-bg shadow-[var(--shadow-lg)] transition-colors hover:bg-accent/90"
          >
            Why it&rsquo;s in the canon
          </Link>
          {watch.kind === "link" && (
            <a
              href={watch.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-full border border-text/30 bg-bg/40 px-6 py-2.5 text-sm font-semibold text-text backdrop-blur transition-colors hover:border-accent hover:text-accent"
            >
              Where to watch
              <span aria-hidden="true">&nbsp;↗</span>
              <span className="sr-only"> (opens TMDB in a new tab)</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
